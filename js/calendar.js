/* =====================================================================
   calendar.js — "הוספה ליומן"
   הקובץ משמש גם בדפדפן וגם בסקריפט tools/make-ics.js שמייצר את wedding.ics.
   אייפון: פותח את wedding.ics (מוגש מהאתר) → ספארי מציג "הוסף ללוח השנה".
   אנדרואיד: פותח את Google Calendar עם האירוע ממולא → "שמירה".
   מחשב: מוריד קובץ ‎.ics שנפתח ב-Outlook / Apple Calendar / Google.
   ===================================================================== */
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const utc = d => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  // שורות ארוכות מקופלות ל-75 בתים לפי התקן (חשוב לטקסט בעברית)
  function fold(line) {
    const enc = new TextEncoder(); const out = []; let cur = '', n = 0;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }

  function details(cfg, siteUrl) {
    const e = cfg.event || {}, v = cfg.venue || {}, c = cfg.couple || {};
    const start = new Date(e.receptionStart || e.start), end = e.end ? new Date(e.end) : new Date(start.getTime() + 5 * 3600e3);
    return {
      start, end,
      title: `החתונה של ${c.bride} & ${c.groom}`,
      location: [v.name, v.hall, v.address].filter(Boolean).join(', '),
      text: [`${e.receptionLabel} ${e.receptionTime} · ${e.chuppahLabel} ${e.chuppahTime} ${e.chuppahNote}`, siteUrl].filter(Boolean).join('\n'),
      reminder: `מחר החתונה של ${c.bride} & ${c.groom}`,
      geo: v.lat && v.lng ? `${v.lat};${v.lng}` : '',
    };
  }

  function buildICS(cfg, siteUrl) {
    const d = details(cfg, siteUrl);
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Invitation//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:wedding-${utc(d.start)}@invitation`,
      `DTSTAMP:${utc(new Date())}`,
      `DTSTART:${utc(d.start)}`,
      `DTEND:${utc(d.end)}`,
      `SUMMARY:${esc(d.title)}`,
      `LOCATION:${esc(d.location)}`,
      `DESCRIPTION:${esc(d.text)}`,
      d.geo ? `GEO:${d.geo}` : null,
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${esc(d.reminder)}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].filter(Boolean).map(fold).join('\r\n') + '\r\n';
  }

  function googleUrl(cfg, siteUrl) {
    const d = details(cfg, siteUrl);
    const p = new URLSearchParams({ action: 'TEMPLATE', text: d.title, dates: `${utc(d.start)}/${utc(d.end)}`, location: d.location, details: d.text, ctz: 'Asia/Jerusalem' });
    return 'https://calendar.google.com/calendar/render?' + p.toString();
  }

  const api = { buildICS, googleUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  root.WeddingCalendar = api;

  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  api.add = function () {
    const cfg = window.WEDDING_CONFIG || {};
    const siteUrl = location.protocol.startsWith('http') ? location.href.split(/[?#]/)[0] : '';
    if (isAndroid) { location.href = googleUrl(cfg, siteUrl); return; }
    if (isIOS && location.protocol.startsWith('http')) { location.href = new URL('wedding.ics', location.href).href; return; }
    const blob = new Blob([buildICS(cfg, siteUrl)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'moria-harel-wedding.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
})(typeof window !== 'undefined' ? window : globalThis);
