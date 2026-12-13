# PDF Page Merger

Upload several PDFs, choose pages from each (`1,4`, `5-8`, `1,3,5-8`), reorder the files, and download one merged PDF. Flask + pypdf backend, vanilla HTML/CSS/JS frontend.

## Run locally
```bash
cd pdf-page-merger
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py                   # open http://127.0.0.1:5000
```

## Test with the example
Make a 5-page and a 10-page PDF (any documents). Upload both, set PDF 1 to `1,4` and PDF 2 to `5-8`, click **Merge Selected Pages**. The result has 6 pages: PDF 1 pages 1, 4, then PDF 2 pages 5-8. Try `9` on the 5-page file, `8-5`, `abc`, or an empty box to see validation messages.

## Limits (edit constants at the top of `app.py`)
10 files per request, 20 MB per file, 500 pages in the output. Encrypted, damaged or non-PDF files (checked by content, not extension) are rejected with a clear message.

## Privacy and temporary files
PDFs are read and merged in memory and the result is streamed back; the app writes nothing to disk, so there is nothing to clean up. Your host, proxy or logs may still record requests, so do not describe the service as "never stores files" unless you have checked your deployment.

## Deploy
Any Python host (Render, Railway, Fly.io, Heroku, a VPS) works. Start command (already in `Procfile`):
```bash
gunicorn app:app --timeout 60 --workers 2 --max-requests 200
```
Never run with `debug=True` in production and put it behind HTTPS. If you use nginx, set `client_max_body_size 200m;`.

Netlify can host a separate static frontend but cannot run a conventional Flask server, so the Python backend must live elsewhere. You would then change the `fetch` URLs in `static/js/script.js` to the backend's address and enable CORS (e.g. flask-cors) on it.
