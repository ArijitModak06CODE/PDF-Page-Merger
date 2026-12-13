"""PDF Page Merger - Flask backend. PDFs are processed in memory and never written to disk."""
import io, json, re
from flask import Flask, jsonify, render_template, request, send_file
from pypdf import PdfReader, PdfWriter
from pypdf.errors import PyPdfError

MAX_FILES = 10
MAX_FILE_MB = 20
MAX_TOTAL_PAGES = 500

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_FILES * MAX_FILE_MB * 1024 * 1024  # whole request cap


class UserError(Exception):
    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


def load_pdf(storage):
    """Read an upload and verify it is a real, readable, unencrypted PDF."""
    data = storage.read()
    if len(data) > MAX_FILE_MB * 1024 * 1024:
        raise UserError(f"File is larger than {MAX_FILE_MB} MB.", 413)
    if not data.lstrip()[:5] == b"%PDF-":
        raise UserError("This is not a valid PDF file.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise UserError("Password-protected PDFs are not supported.")
        n = len(reader.pages)
    except UserError:
        raise
    except (PyPdfError, Exception):
        raise UserError("This PDF is damaged or cannot be read.")
    if n == 0:
        raise UserError("This PDF has no pages.")
    return reader, n, len(data)


def parse_pages(spec, total):
    """'1,3,5-8' -> [1,3,5,6,7,8] (1-based, order preserved). Raises UserError."""
    spec = (spec or "").strip()
    if not spec:
        raise UserError("Enter the pages to keep, for example 1,3,5-8.")
    pages = []
    for part in (p.strip() for p in spec.split(",")):
        m = re.fullmatch(r"(\d{1,6})(?:\s*-\s*(\d{1,6}))?", part)
        if not m:
            raise UserError(f'"{part}" is not valid. Use numbers and ranges like 1,3,5-8.')
        a = int(m.group(1)); b = int(m.group(2) or a)
        if a > b and 1 <= b and a <= total:
            raise UserError(f'Range "{part}" is reversed. Write it as {b}-{a}.')
        if a < 1 or b < 1 or a > total or b > total:
            raise UserError(f'"{part}" is outside this PDF, which has pages 1-{total}.')
        pages.extend(range(a, b + 1))
    return pages


@app.errorhandler(UserError)
def handle_user_error(e):
    return jsonify(error=str(e)), e.status


@app.errorhandler(413)
def too_large(_):
    return jsonify(error=f"Upload too large. Limit is {MAX_FILES} files of {MAX_FILE_MB} MB each."), 413


@app.errorhandler(500)
def server_error(_):
    return jsonify(error="Something went wrong on the server. Please try again."), 500


@app.get("/")
def index():
    return render_template("index.html", max_files=MAX_FILES, max_mb=MAX_FILE_MB)


@app.post("/api/inspect")
def inspect():
    files = request.files.getlist("files")
    if not files:
        raise UserError("No files received.")
    if len(files) > MAX_FILES:
        raise UserError(f"You can upload up to {MAX_FILES} files at once.")
    results = []
    for f in files:
        try:
            _, n, size = load_pdf(f)
            results.append({"name": f.filename or "document.pdf", "pages": n, "size": size})
        except UserError as e:
            results.append({"name": f.filename or "document.pdf", "error": str(e)})
    return jsonify(files=results)


@app.post("/api/merge")
def merge():
    files = request.files.getlist("files")
    try:
        selections = json.loads(request.form.get("selections", "[]"))
    except ValueError:
        raise UserError("Invalid page selections.")
    if not files or len(files) > MAX_FILES or len(files) != len(selections):
        raise UserError("Files and page selections do not match.")
    writer, plan = PdfWriter(), []
    for f, spec in zip(files, selections):
        reader, n, _ = load_pdf(f)  # page count always comes from the real file
        plan.append((reader, parse_pages(str(spec), n)))
    if sum(len(p) for _, p in plan) > MAX_TOTAL_PAGES:
        raise UserError(f"The merged PDF can have at most {MAX_TOTAL_PAGES} pages.")
    for reader, pages in plan:
        for p in pages:
            writer.add_page(reader.pages[p - 1])  # UI is 1-based, pypdf is 0-based
    out = io.BytesIO()
    writer.write(out)
    out.seek(0)
    resp = send_file(out, mimetype="application/pdf", as_attachment=True, download_name="merged.pdf")
    resp.headers["X-Page-Count"] = str(len(writer.pages))
    resp.headers["Cache-Control"] = "no-store"
    return resp


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
