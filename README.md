# PDF Page Merger

Pick exact pages (`1,4`, `5-8`, `1,3,5-8`) from several PDFs, reorder the files, and download one merged PDF.

```
pdf-page-merger/
├── site/            Static site (merges PDFs in the browser with pdf-lib)
├── build.js         Copies site/ to dist/ and sets your real domain for SEO
├── vercel.json      Vercel config (build command, output, security headers)
├── netlify.toml     Netlify config (build command, output, security headers)
└── flask-version/   Python + Flask + pypdf version (see its README)
```

## Deploy (Git method, recommended)
1. Push this folder to a GitHub repository.
2. **Vercel:** Add New > Project > import the repo > Deploy. No settings needed.
   **Netlify:** Add new site > Import from Git > pick the repo > Deploy. No settings needed.
3. `build.js` runs automatically and writes your real URL into the canonical link, social tags, `robots.txt` and `sitemap.xml`.
4. Using a custom domain? Add an environment variable `SITE_URL` = `https://your-domain.com` in the project settings, then redeploy.

Do not drag-and-drop the `site` folder alone: that skips `build.js`, so the placeholder `https://YOUR-DOMAIN.com` stays in the SEO tags. If you must drag and drop, run `SITE_URL=https://your-domain.com node build.js` first and upload the `dist` folder.

## After deploy
1. Open Google Search Console, add your site, and submit `/sitemap.xml`.
2. Share the link on WhatsApp or LinkedIn to check the preview card.
3. Run PageSpeed Insights on your live URL for mobile and desktop.

## Notes
- The static site never uploads PDFs: merging runs in the visitor's browser (the PDF engine loads on first use). Limits: 10 files, 50 MB each, 1000 output pages (edit `site/js/script.js` and `site/js/engine.js`).
- Vercel serverless functions reject request bodies over about 4.5 MB, so the Flask version is not suited to Vercel. Netlify cannot run Flask. Use `flask-version/` on Render, Railway, Fly.io or a VPS.
- `site/vendor/pdf-lib-1.17.1.min.js` is pdf-lib (MIT license, included).
