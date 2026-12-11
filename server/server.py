"""polarpdf server: POST /api/extract plus the built SPA. Run: python server/server.py"""

import os
import re
from pathlib import Path

os.environ.setdefault("PYDANTIC_DISABLE_PLUGINS", "1")

import uvicorn
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

try:
    from . import extractor
except ImportError:  # run as a script
    import extractor

MAX_BYTES = 50 * 1024 * 1024
DIST = Path(__file__).resolve().parent.parent / "dist"

app = FastAPI(title="polarpdf", redirect_slashes=False)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "polarpdf"}


@app.post("/api/extract")
def extract(file: UploadFile = File(...)):
    # plain `def`: FastAPI runs it in a worker thread, so CPU-bound PyMuPDF never blocks the event loop
    name = re.split(r"[\\/]", file.filename or "")[-1]
    if not name.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are supported.")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"File exceeds the {MAX_BYTES >> 20} MB limit.")
    try:
        return extractor.parse_pdf(data, name)
    except RuntimeError as e:  # PyMuPDF: corrupt, encrypted or non-PDF input
        raise HTTPException(422, f"Could not read PDF: {e}")


class SPAFiles(StaticFiles):
    """Static files with index.html fallback for client-side routes."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as e:
            if e.status_code != 404:
                raise
            return await super().get_response("index.html", scope)


if (DIST / "index.html").exists():  # absent on dev (Vite serves) and on Vercel (CDN serves)
    app.mount("/", SPAFiles(directory=DIST, html=True), name="spa")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
