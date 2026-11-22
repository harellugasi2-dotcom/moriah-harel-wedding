// יוצר את wedding.ics מתוך config.js (לאייפון). להריץ אחרי כל שינוי בתאריך/מקום:
//   node tools/make-ics.js [כתובת האתר]
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), ctx);
const { buildICS } = require(path.join(root, 'js/calendar.js'));
const site = process.argv[2] || ctx.window.WEDDING_CONFIG.siteUrl || '';
fs.writeFileSync(path.join(root, 'wedding.ics'), buildICS(ctx.window.WEDDING_CONFIG, site));
console.log('wedding.ics נוצר');
