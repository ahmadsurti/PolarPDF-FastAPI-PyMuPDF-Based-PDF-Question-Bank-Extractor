"""Deterministic question-bank extractor: PyMuPDF table parsing -> structured JSON. No AI, no disk writes."""

import base64
import re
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


def _question(cells, col, sr_no, unit_id, unit_name, page_no):
    get = lambda k: clean_text(cells[col[k]]) if len(cells) > col[k] else ""
    ans = get("ans")
    key = ans.upper() if ans.upper() in ("A", "B", "C", "D") else None
    options = {k.upper(): get(k) for k in "abcd"}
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


def _attach_images(page, table, row_map):
    """Crop every page image into the question whose table row vertically contains it."""
    for img in page.get_images():
        for rect in page.get_image_rects(img[0]):
            y = (rect.y0 + rect.y1) / 2
            for i, row in enumerate(table.rows):
                if row.bbox[1] <= y <= row.bbox[3]:
                    if i in row_map:
                        png = page.get_pixmap(clip=rect, dpi=150).tobytes("png")
                        row_map[i]["images"].append("data:image/png;base64," + base64.b64encode(png).decode())
                    break


def parse_pdf(data: bytes, source_file: str) -> dict:
    """Parse PDF bytes into {metadata, chapters:[{unit_id, unit_title, questions}]}."""
    with fitz.open(stream=data, filetype="pdf") as doc:
        tables = [page.find_tables().tables for page in doc]
        col = detect_columns([r for tabs in tables[:3] for t in tabs for r in t.extract()])
        chapters, titles, banner = {}, {}, None

        for page, tabs in zip(doc, tables):
            for table in tabs:
                row_map = {}
                for i, row in enumerate(table.extract()):
                    if not row or not any(row):
                        continue
                    cells = [(c or "").strip() for c in row]
                    first = cells[col["sr"]] if len(cells) > col["sr"] else ""
                    if m := _UNIT_BANNER.match(first):
                        banner = int(m.group(1))
                        titles[banner] = clean_text(first)
                        continue
                    if not first.isdigit():  # headers, notes and banners
                        continue
                    unit_cell = re.search(r"\d+", cells[col["unit"]]) if len(cells) > col["unit"] else None
                    unit_id = int(unit_cell.group()) if unit_cell else (banner if banner is not None else 1)
                    name = titles.setdefault(unit_id, f"Unit-{unit_id}")
                    q = _question(cells, col, int(first), unit_id, name, page.number + 1)
                    chapters.setdefault(unit_id, {"unit_id": unit_id, "unit_title": name, "questions": []})["questions"].append(q)
                    row_map[i] = q
                if row_map:
                    _attach_images(page, table, row_map)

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
