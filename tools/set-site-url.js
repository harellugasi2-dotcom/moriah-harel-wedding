// אחרי העלייה לאוויר: node tools/set-site-url.js https://moria-harel.vercel.app
// מעדכן את התצוגה המקדימה בוואטסאפ (index.html), את siteUrl ב-config.js, ומייצר מחדש את wedding.ics
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const url = String(process.argv[2] || '').replace(/\/+$/, '');
if (!/^https:\/\/[^\s"<>]+$/.test(url)) { console.error('שימוש: node tools/set-site-url.js https://...'); process.exit(1); }
const idx = path.join(root, 'index.html');
fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace(/content="(SITE_URL|https:\/\/[^"]*?)(\/assets\/img\/og-invitation\.jpg|\/)"/g, (m, _, tail) => `content="${url}${tail}"`));
const cfg = path.join(root, 'config.js');
fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/siteUrl: "[^"]*"/, `siteUrl: "${url}/"`));
execFileSync(process.execPath, [path.join(__dirname, 'make-ics.js')], { stdio: 'inherit' });
console.log('עודכן:', url);
