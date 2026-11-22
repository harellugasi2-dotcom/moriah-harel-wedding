/* =====================================================================
   google-apps-script.js — צד השרת של אתר החתונה (חינמי, על חשבון הגוגל שלכם)

   מה הוא עושה:
   - בקשות שירים      → טאב "שירים ל-DJ" בגיליון
   - ברכות טקסט        → טאב "ברכות"
   - הקלטות וחתימות    → קבצים בתיקייה "ברכות מהחתונה" ב-Google Drive,
                          והקישור לקובץ נרשם בשורה של האורח בטאב "ברכות"
   - על כל ברכה או שיר נשלח אליכם מייל קצר (לחשבון הגוגל שהתקין את הסקריפט).
     אפשר לכבות ב-NOTIFY_BY_EMAIL = false. הגיליון עצמו יורד לאקסל דרך
     קובץ ← הורדה ← Microsoft Excel (.xlsx).

   התקנה (פעם אחת, כ-5 דקות):
   1. צרו Google Sheet חדש (למשל "חתונה – מוריה והראל").
   2. בתפריט: הרחבות (Extensions) ← Apps Script.
   3. מחקו את מה שכתוב שם, הדביקו את כל הקובץ הזה ושמרו.
   4. בחרו בפונקציה setup בסרגל העליון ולחצו "הפעלה" (Run). אשרו את ההרשאות.
   5. פריסה (Deploy) ← פריסה חדשה (New deployment) ← סוג: אפליקציית אינטרנט (Web app)
        - Execute as / הפעלה בתור: אני (Me)
        - Who has access / למי יש גישה: כל אחד (Anyone)
   6. העתיקו את כתובת ה-Web app שמתקבלת (מסתיימת ב-/exec)
      והדביקו אותה ב-config.js בשדה googleWebAppUrl.
   ===================================================================== */

const SHEET_SONGS = 'שירים ל-DJ';
const SHEET_WISHES = 'ברכות';
const DRIVE_FOLDER = 'ברכות מהחתונה';
const MAX_FILE_BYTES = 12 * 1024 * 1024; // הגבלת גודל לקובץ בודד
const NOTIFY_BY_EMAIL = true;             // מייל על כל ברכה/שיר חדש

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet_(ss, SHEET_SONGS, ['תאריך ושעה', 'שם האורח', 'שם השיר', 'אמן']);
  ensureSheet_(ss, SHEET_WISHES, ['תאריך ושעה', 'שם האורח', 'סוג', 'ברכה', 'קישור לקובץ']);
  getFolder_();
  // בדיקה שהרשאת המייל אושרה — שולח לכם מייל אחד שהכול מחובר
  if (NOTIFY_BY_EMAIL) notify_('האתר מחובר', 'מעכשיו כל ברכה ושיר מהאתר יגיעו לגיליון ולמייל הזה.', '');
  return 'מוכן';
}

function doGet() {
  return json_({ ok: true, service: 'wedding', time: new Date().toISOString() });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const now = new Date();
    const name = clean_(body.name, 80);
    if (!name) return json_({ ok: false, error: 'missing name' });

    if (body.type === 'song') {
      const song = clean_(body.song, 120);
      if (!song) return json_({ ok: false, error: 'missing song' });
      ensureSheet_(ss, SHEET_SONGS, ['תאריך ושעה', 'שם האורח', 'שם השיר', 'אמן'])
        .appendRow([now, name, song, clean_(body.artist, 120)]);
      notify_('שיר חדש ל-DJ מ' + name, song + (body.artist ? ' — ' + clean_(body.artist, 120) : ''), '');
      return json_({ ok: true });
    }

    if (body.type === 'wish') {
      const sheet = ensureSheet_(ss, SHEET_WISHES, ['תאריך ושעה', 'שם האורח', 'סוג', 'ברכה', 'קישור לקובץ']);
      if (body.kind === 'text') {
        const msg = clean_(body.message, 1500);
        if (!msg) return json_({ ok: false, error: 'empty message' });
        sheet.appendRow([now, name, 'טקסט', msg, '']);
        notify_('ברכה חדשה מ' + name, msg, '');
        return json_({ ok: true });
      }
      if (body.kind === 'voice' || body.kind === 'drawing') {
        const bytes = Utilities.base64Decode(String(body.file || ''));
        if (!bytes.length) return json_({ ok: false, error: 'empty file' });
        if (bytes.length > MAX_FILE_BYTES) return json_({ ok: false, error: 'file too large' });
        const mime = body.kind === 'drawing' ? 'image/png' : safeAudioMime_(body.mime);
        const ext = body.kind === 'drawing' ? 'png' : extFor_(mime);
        const stamp = Utilities.formatDate(now, 'Asia/Jerusalem', 'yyyy-MM-dd_HH-mm-ss');
        const label = body.kind === 'drawing' ? 'חתימה' : 'הקלטה';
        const file = getFolder_().createFile(Utilities.newBlob(bytes, mime, `${label}_${name}_${stamp}.${ext}`));
        sheet.appendRow([now, name, label, '', file.getUrl()]);
        notify_(label + ' חדשה מ' + name, name + ' השאיר/ה ' + label + '.', file.getUrl());
        return json_({ ok: true });
      }
    }
    return json_({ ok: false, error: 'unknown type' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/* ---------- עזרים ---------- */
// מייל קצר לבעלי האתר (החשבון שהתקין את הסקריפט). כשל במייל לא עוצר את השמירה בגיליון.
function notify_(subject, text, link) {
  if (!NOTIFY_BY_EMAIL) return;
  try {
    const to = Session.getEffectiveUser().getEmail();
    if (!to) return;
    const sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();
    const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">'
      + '<p>' + esc(text).replace(/\n/g, '<br>') + '</p>'
      + (link ? '<p><a href="' + link + '">לפתיחת הקובץ</a></p>' : '')
      + '<p style="color:#888"><a href="' + sheetUrl + '">כל הברכות בגיליון</a></p></div>';
    MailApp.sendEmail({ to: to, subject: '💍 ' + subject, htmlBody: html, name: 'אתר החתונה' });
  } catch (e) {}
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#F4EFE6');
    sh.setRightToLeft(true);
  }
  return sh;
}

function getFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(DRIVE_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(DRIVE_FOLDER);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

function clean_(v, max) {
  // מנקה רווחים ומונע נוסחאות בגיליון (תווים בתחילת התא כמו = + - @)
  let s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function safeAudioMime_(m) {
  const ok = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav'];
  const base = String(m || '').split(';')[0];
  return ok.indexOf(base) >= 0 ? base : 'audio/webm';
}

function extFor_(mime) {
  return { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }[mime] || 'webm';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
