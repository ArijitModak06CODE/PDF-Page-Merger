// Copies ./site to ./dist and replaces the placeholder domain with your real site URL.
// Domain order: SITE_URL (your own env var) > Vercel production URL > Netlify URL.
const fs = require('fs'), path = require('path');
const PLACEHOLDER = 'https://YOUR-DOMAIN.com';
const norm = u => u && (/^https?:\/\//.test(u) ? u : 'https://' + u).replace(/\/+$/, '');
const domain = norm(process.env.SITE_URL) || norm(process.env.VERCEL_PROJECT_PRODUCTION_URL) || norm(process.env.URL) || norm(process.env.VERCEL_URL);
fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync('site', 'dist', { recursive: true });
if (!domain) {
  console.warn('WARNING: no site URL found. Set SITE_URL (e.g. https://example.com). Placeholder left in place.');
} else {
  for (const f of ['index.html', 'robots.txt', 'sitemap.xml']) {
    const p = path.join('dist', f);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split(PLACEHOLDER).join(domain));
  }
  console.log('Site URL set to ' + domain);
}
