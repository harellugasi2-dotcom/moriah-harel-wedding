# מוריה והראל · הזמנה לחתונה

אתר ההזמנה: https://moriah-harel-wedding.vercel.app

- כל הנתונים המשתנים (שמות, תאריך, מקום, קישורים) נמצאים ב-`config.js`.
- אחרי שינוי בתאריך / מקום: `node tools/make-ics.js` (קובץ היומן לאייפון).
- שינוי כתובת האתר: `node tools/set-site-url.js https://...` (תצוגה מקדימה בוואטסאפ, יומן).
- צד-שרת לטפסים: `google-apps-script.js` (Google Apps Script, מחובר דרך `googleWebAppUrl`).
