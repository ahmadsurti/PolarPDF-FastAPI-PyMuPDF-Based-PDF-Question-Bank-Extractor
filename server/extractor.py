"""Deterministic question-bank extractor: PyMuPDF text + drawn table rules -> structured JSON. No AI, no disk writes."""

import base64
import re
from bisect import bisect
from datetime import datetime, timezone

import pymupdf as fitz

# ponytail: heuristic tuned to one book's layout; a stray leading blank before these words is a PDF artefact
_LEAD_BLANK = re.compile(
    r"^_______\s+(?=(Which|What|How|If|Why|Who|When|Where|Define|Explain|Describe|Geometric|Radio|The|A\s|An\s|"
    r"Two|Three|Count|In|UDP|TCP|IP|Port|For|User|Routing|Transport|ARQ|Convert|Given|State|Draw|Differentiate|"
    r"Compare|Write|Create))",
    re.I,
)
_UNIT_BANNER = re.compile(r"^Unit\s*[-–—]?\s*(\d+)", re.I)
_COLUMN_RULES = [  # first match wins, order matters
    ("sr", ("sr",)), ("unit", ("unit",)), ("q", ("question",)), ("ans", ("answer", "mcq")), ("marks", ("mark",)),
    ("a", ("option1", "optiona", "(a)")), ("b", ("option2", "optionb", "(b)")),
    ("c", ("option3", "optionc", "(c)")), ("d", ("option4", "optiond", "(d)")),
]


def clean_text(text):
    """Normalise quotes/spaces, collapse soft line wraps (numbered lists keep their breaks)."""
    if not text:
        return ""
    t = text.replace("\xa0", " ").replace("\r", "")
    t = t.translate({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"'})
    t = _LEAD_BLANK.sub("", re.sub(r"_{3,}", "_______", t))
    if re.search(r"\n_______\s*$", t) and re.match(r"^(can|is|does|consists|provides|are)\b", t, re.I):
        t = "_______ " + re.sub(r"\n_______\s*$", "", t)
    t = re.sub(r"\n(?=(\d+\.|\([a-z]\)))", " __NEWLINE__ ", t)
    return re.sub(r"\s+", " ", t).replace(" __NEWLINE__ ", "\n").strip()


def detect_columns(rows):
    """Map column roles to indices from the header row; falls back to the standard layout."""
    idx = dict(sr=0, unit=1, q=2, ans=3, marks=4, a=5, b=6, c=7, d=8)
    for row in rows[:25]:
        if not row or not any(row):
            continue
        raw = [(c or "").lower() for c in row]
        flat = [c.replace("\n", "").replace(" ", "").replace("_", "") for c in raw]
        if any("sr" in c for c in flat) and any("question" in c for c in flat):
            for i, (c, r) in enumerate(zip(flat, raw)):
                for key, words in _COLUMN_RULES:
                    if any(w in c or w in r for w in words):
                        idx[key] = i
                        break
            break
    return idx


def _spill(opts):
    """Options the PDF set side by side inside one wide cell (the cells after it empty) go back to their own letters."""
    for i, o in enumerate(opts):
        parts = o.split("\x1f")
        if 1 < len(parts) <= 4 - i and not any(opts[i + 1:i + len(parts)]):
            opts[i:i + len(parts)] = parts
    return opts


def _question(cells, col, sr_no, unit_id, unit_name, page_no):
    get = lambda k: clean_text(cells[col[k]]) if len(cells) > col[k] else ""
    ans = get("ans")
    key = ans.upper() if ans.upper() in ("A", "B", "C", "D") else None
    options = dict(zip("ABCD", map(clean_text, _spill([cells[col[k]] if len(cells) > col[k] else "" for k in "abcd"]))))
    marks = re.search(r"\d+", cells[col["marks"]]) if len(cells) > col["marks"] else None
    if any(options.values()) or key:
        kind, opts, text = "mcq", options, (options[key] if key else ans)
    elif ans:
        kind, opts, text = "short_answer", {}, ans
    else:
        kind, opts, text = "descriptive", {}, None
    return {
        "sr_no": sr_no, "unit_number": unit_id, "unit_name": unit_name, "type": kind,
        "marks": int(marks.group()) if marks else 1, "question": get("q"), "options": opts,
        "correct_option": key, "correct_answer_text": text, "images": [], "page": page_no,
    }


def _rules(segs, share=0.4):
    """Positions of the long rules. Segments (from, to, pos) at one pos are unioned, so overlapping edges count once
    and short inner-table fragments fall below the cut."""
    groups = []
    for a, b, p in sorted(segs, key=lambda s: s[2]):
        if groups and p - groups[-1][0] <= 1.5:
            groups[-1][1].append((a, b))
        else:
            groups.append((p, [(a, b)]))

    def covered(spans):
        total, end = 0, float("-inf")
        for a, b in sorted(spans):
            total += max(0, b - max(a, end))
            end = max(end, b)
        return total

    sizes = [(p, covered(sp)) for p, sp in groups]
    top = max((c for _, c in sizes), default=0)
    return [p for p, c in sizes if c >= share * top]


def _grid(page):
    """Column and row edges from the rules actually drawn on the page. find_tables drops edges when a border is
    missing (an option column collapses into one tall cell), so only the long rules are trusted."""
    H, V, area = [], [], page.rect.get_area()
    for d in page.get_drawings():
        for it in d["items"]:
            if it[0] == "l":
                (x0, y0), (x1, y1) = it[1], it[2]
                x0, x1, y0, y1 = *sorted((x0, x1)), *sorted((y0, y1))
                if y1 - y0 < 1:
                    H.append((x0, x1, y0))
                elif x1 - x0 < 1:
                    V.append((y0, y1, x0))
            elif it[0] == "re" and it[1].get_area() < 0.9 * area:
                r = it[1]
                H += [(r.x0, r.x1, r.y0), (r.x0, r.x1, r.y1)]
                V += [(r.y0, r.y1, r.x0), (r.y0, r.y1, r.x1)]
    ys = _rules(H)
    ext = [s for s in H if any(abs(s[2] - y) <= 1.5 for y in ys)]
    if len(ys) < 2 or not ext:
        return [], []
    left, right = min(s[0] for s in ext), max(s[1] for s in ext)
    xs = []
    for x in sorted([left, right] + [x for x in _rules(V) if left - 2 <= x <= right + 2]):
        if not xs or x - xs[-1] > 2:
            xs.append(x)
    return xs, ys


def _spans(page):
    """Yield (x_mid, y_mid, x0, x1, baseline, line_id, text) per span. Exponents and subscripts, which a plain text
    dump flattens (n2 for n squared), come out as ^{..} / _{..}; the PDF flags them as raised / lowered smaller text."""
    for lid, line in enumerate(l for b in page.get_text("dict")["blocks"] for l in b.get("lines", ())):
        base = None
        for s in line["spans"]:
            t, ref = re.sub(r"[ \xa0]{8,}(?=\S)", "\x1f", s["text"]), s  # a long run of spaces = a cell gap
            if t.count("\xa0") >= 4 and not t.strip(" \xa0"):  # an underlined run of spaces is a fill-in blank
                t = " _______ "
            elif base and t.strip():
                raised, small = base["origin"][1] - s["origin"][1], s["size"] < 0.85 * base["size"]
                mark = "^" if len(t.strip()) <= 12 and (s["flags"] & 1 or small and raised > 0.5) else "_" if small and raised < -0.5 else ""
                if mark:
                    t, ref = f"{mark}{{{t.strip()}}}" + t[len(t.rstrip()):], base
            if ref is s and t.strip():
                base = s
            x0, _, x1, _ = s["bbox"]
            yield (x0 + x1) / 2, (ref["bbox"][1] + ref["bbox"][3]) / 2, x0, x1, ref["origin"][1], lid, t


def _text(ps):
    """One cell's spans -> lines, top to bottom, left to right. A wide gap inside a line becomes \x1f (see _spill)."""
    lines, y = [], None
    for p in sorted(ps, key=lambda p: p[2]):
        if y is None or p[2] - y > 2:
            lines.append([])
            y = p[2]
        lines[-1].append(p)
    out = []
    for ln in lines:
        s, end, prev = "", 0, None
        for x0, x1, _, lid, t in sorted(ln, key=lambda p: p[0]):
            s += ("\x1f" if prev not in (None, lid) and x0 - end > 15 else " " if prev not in (None, lid) else "") + t
            end, prev = x1, lid
        out.append(s)
    return "\n".join(out)


def _split(ps, sr, y0, y1):
    """[(y0, y1, spans)]. A band holding several serial numbers (the rule between two rows is missing) is cut at
    the biggest vertical gap between neighbouring numbers."""
    labels = sorted(p[3] for p in ps if p[0] == sr and p[5].strip().isdigit())
    lines = sorted({round(p[3], 1) for p in ps})
    cuts = []
    for a, b in zip(labels, labels[1:]):
        between = [y for y in lines if a - 0.5 <= y <= b + 0.5]
        gap = max(zip(between, between[1:]), key=lambda g: g[1] - g[0], default=(a, b))
        cuts.append(sum(gap) / 2)
    edges = [y0, *cuts, y1]
    parts = [[] for _ in edges[1:]]
    for p in ps:
        parts[sum(p[3] > c for c in cuts)].append(p)
    return list(zip(edges, edges[1:], parts))


def _bands(page, sr=0):
    """[(y0, y1, cells)]: the text of every drawn row, one string per column."""
    xs, ys = _grid(page)
    bands = [(a, b, []) for a, b in zip(ys, ys[1:])]
    for x, y, x0, x1, base, lid, t in _spans(page):
        r, c = bisect(ys, y) - 1, bisect(xs, x) - 1
        if 0 <= r < len(bands) and 0 <= c < len(xs) - 1:
            bands[r][2].append((c, x0, x1, base, lid, t))
    out = []
    for y0, y1, ps in bands:
        for lo, hi, part in _split(ps, sr, y0, y1):
            cols = [[] for _ in range(max((p[0] for p in part), default=-1) + 1)]
            for c, *rest in part:
                cols[c].append(tuple(rest))
            out.append((lo, hi, [_text(c) for c in cols]))
    return out


def _attach_images(page, rows):
    """Crop every page image into the question whose row vertically contains it."""
    for img in page.get_images():
        for rect in page.get_image_rects(img[0]):
            y = (rect.y0 + rect.y1) / 2
            for y0, y1, q in rows:
                if y0 <= y <= y1:
                    png = page.get_pixmap(clip=rect, dpi=150).tobytes("png")
                    q["images"].append("data:image/png;base64," + base64.b64encode(png).decode())
                    break


def _renumber(qs):
    """Repair a mistyped serial number (141 between 413 and 415) when its neighbours agree on what it should be."""
    for p, q, n in zip(qs, qs[1:], qs[2:]):
        if q["sr_no"] != p["sr_no"] + 1 and n["sr_no"] == p["sr_no"] + 2:
            q["sr_no"] = p["sr_no"] + 1


def parse_pdf(data: bytes, source_file: str) -> dict:
    """Parse PDF bytes into {metadata, chapters:[{unit_id, unit_title, questions}]}."""
    with fitz.open(stream=data, filetype="pdf") as doc:
        col = detect_columns([r[2] for i in range(min(3, len(doc))) for r in _bands(doc[i])])
        qs, titles, banner = [], {}, None
        for page in doc:
            rows = []
            for y0, y1, cells in _bands(page, col["sr"]):
                first = cells[col["sr"]].strip() if len(cells) > col["sr"] else ""
                if not first.isdigit():  # headers, notes and banners
                    full = " ".join(c for c in cells if c.strip())
                    if m := _UNIT_BANNER.match(full):
                        banner = int(m.group(1))
                        titles[banner] = clean_text(full)
                    continue
                unit_cell = re.search(r"\d+", cells[col["unit"]]) if len(cells) > col["unit"] else None
                unit_id = int(unit_cell.group()) if unit_cell else (banner if banner is not None else 1)
                q = _question(cells, col, int(first), unit_id, "", page.number + 1)
                qs.append(q)
                rows.append((y0, y1, q))
            _attach_images(page, rows)

    _renumber(qs)
    chapters = {}
    for q in qs:
        u = q["unit_number"]
        q["unit_name"] = titles.get(u, f"Unit-{u}")
        chapters.setdefault(u, {"unit_id": u, "unit_title": q["unit_name"], "questions": []})["questions"].append(q)
    ordered = [chapters[u] for u in sorted(chapters)]
    flat = [q for ch in ordered for q in ch["questions"]]
    count = lambda kind: sum(q["type"] == kind for q in flat)
    return {
        "metadata": {
            "source_file": source_file,
            "extracted_at": datetime.now(timezone.utc).isoformat(),
            "total_questions": len(flat), "total_mcqs": count("mcq"),
            "total_short_answers": count("short_answer"), "total_descriptive": count("descriptive"),
            "total_images": sum(len(q["images"]) for q in flat), "total_units": len(ordered),
            "parser": "Universal Deterministic Table & Image Parser (Zero-AI)",
        },
        "chapters": ordered,
    }
