"""Smoke test: build a real ruled-table PDF, extract it, and hit the HTTP endpoint. Run: python server/test_extractor.py"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import pymupdf as fitz
from fastapi.testclient import TestClient

import extractor
from server import app

HEADER = ["Sr No", "Unit", "Question", "Answer", "Marks", "Option A", "Option B", "Option C", "Option D"]
ROWS = [
    ["1", "1", "Which fills nulls?", "A", "1", "fillna()", "filled()", "fillnull()", "filler()"],
    ["2", "2", "Explain\nHTTP.", "", "5", "", "", "", ""],
    ["1", "2", "Numbering restarts per unit.", "ok", "2", "", "", "", ""],  # duplicate sr_no in another unit
]


def make_pdf() -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=900, height=400)
    widths, row_h, x0, y0 = [40, 40, 220, 50, 45, 100, 100, 100, 100], 40, 20, 20
    for r, row in enumerate([HEADER] + ROWS):
        x = x0
        for w, text in zip(widths, row):
            rect = fitz.Rect(x, y0 + r * row_h, x + w, y0 + (r + 1) * row_h)
            page.draw_rect(rect)
            page.insert_textbox(rect + (2, 2, -2, -2), text, fontsize=7)
            x += w
    return doc.tobytes()


def test_parse():
    out = extractor.parse_pdf(make_pdf(), "t.pdf")
    m, units = out["metadata"], out["chapters"]
    assert (m["total_questions"], m["total_mcqs"], m["total_descriptive"], m["total_short_answers"]) == (3, 1, 1, 1), m
    assert [c["unit_id"] for c in units] == [1, 2]
    q1 = units[0]["questions"][0]
    assert q1["correct_option"] == "A" and q1["correct_answer_text"] == "fillna()" and q1["options"]["D"] == "filler()"
    assert [q["sr_no"] for q in units[1]["questions"]] == [2, 1]  # duplicate numbers survive, nothing overwritten
    assert "source_path" not in m


def test_http():
    c = TestClient(app)
    assert c.get("/api/health").json()["status"] == "ok"
    ok = c.post("/api/extract", files={"file": ("../../evil.pdf", make_pdf(), "application/pdf")})
    assert ok.status_code == 200 and ok.json()["metadata"]["source_file"] == "evil.pdf"
    assert c.post("/api/extract", files={"file": ("x.txt", b"hi")}).status_code == 400
    assert c.post("/api/extract", files={"file": ("x.pdf", b"not a pdf")}).status_code == 422


if __name__ == "__main__":
    test_parse()
    test_http()
    print("ok")
