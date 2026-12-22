/* =====================================================================
   features.js — בקשת שיר ל-DJ, קיר איחולים מולטימדיה, תמונות אורחים
   כל השליחות עוברות ל-Google Apps Script (כתובת ב-config.js).
   כשהכתובת ריקה האתר עובד במצב תצוגה מקדימה ולא שולח כלום.
   ===================================================================== */
(function () {
  const cfg = window.WEDDING_CONFIG || {};
  const $ = s => document.querySelector(s);

  /* ---------- שליחה לשרת ---------- */
  async function send(payload) {
    const url = (cfg.googleWebAppUrl || '').trim();
    if (!url) {
      await new Promise(r => setTimeout(r, 700));
      return { ok: true, preview: true };
    }
    // text/plain מונע בקשת preflight, ולכן עובד מול Apps Script בלי הגדרות CORS
    const res = await fetch(url, { method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    let data = {};
    try { data = await res.json(); } catch (e) { data = { ok: res.ok }; }
    if (!data.ok) throw new Error(data.error || 'send failed');
    return data;
  }

  function say(el, text, isErr) { el.textContent = text; el.classList.toggle('err', !!isErr); }
  const previewNote = r => (r && r.preview ? ' (מצב תצוגה מקדימה: עדיין לא נשמר)' : '');

  /* ---------- בקשת שיר ---------- */
  function songs() {
    const form = $('#songForm');
    const msg = form.querySelector('.form-msg');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.website.value) return; // מלכודת לבוטים
      const song = form.song.value.trim(), name = form.name.value.trim();
      if (!song) { say(msg, 'כתבו את שם השיר', true); form.song.focus(); return; }
      if (!name) { say(msg, 'כתבו את השם שלכם', true); form.name.focus(); return; }
      const btn = form.querySelector('button');
      btn.disabled = true; say(msg, 'שולחים…');
      try {
        const r = await send({ type: 'song', song, artist: form.artist.value.trim(), name });
        say(msg, 'השיר נשלח ל-DJ. נתראה על הרחבה' + previewNote(r));
        form.song.value = ''; form.artist.value = '';
      } catch (err) {
        say(msg, 'השליחה לא הצליחה. בדקו את החיבור לאינטרנט ונסו שוב', true);
      } finally { btn.disabled = false; }
    });
  }

  /* ---------- קיר איחולים ---------- */
  const wishMsg = () => $('#wishMsg');
  function wishName() {
    const v = $('#wishName').value.trim();
    if (!v) { say(wishMsg(), 'כתבו את השם שלכם', true); $('#wishName').focus(); }
    return v;
  }

  function tabs() {
    const btns = document.querySelectorAll('.tabs [role="tab"]');
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(x => {
        const on = x === b;
        x.setAttribute('aria-selected', String(on));
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      });
      say(wishMsg(), '');
      if (b.id === 'tab-draw') sizePad();
    }));
  }

  // הקלטה קולית
  function voice() {
    const btn = $('#recBtn'), time = $('#recTime'), audio = $('#recAudio'), actions = $('#recActions'), hint = $('#recHint');
    let rec = null, chunks = [], blob = null, t0 = 0, timer = null, stream = null;
    const MAX = 60;
    const fmt = s => `00:${String(Math.floor(s)).padStart(2, '0')}`;

    async function start() {
      if (!navigator.mediaDevices || !window.MediaRecorder) { hint.textContent = 'הדפדפן הזה לא תומך בהקלטה. אפשר לשלוח ברכה כתובה'; return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { hint.textContent = 'כדי להקליט צריך לאשר גישה למיקרופון בדפדפן'; return; }
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks = [];
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        audio.src = URL.createObjectURL(blob); audio.hidden = false; actions.hidden = false;
        hint.textContent = 'אפשר להאזין לפני השליחה';
      };
      rec.start();
      t0 = Date.now();
      btn.classList.add('recording'); btn.setAttribute('aria-label', 'עצירת ההקלטה');
      hint.textContent = 'מקליטים… לחצו שוב כדי לסיים';
      timer = setInterval(() => {
        const s = (Date.now() - t0) / 1000;
        time.textContent = fmt(s);
        if (s >= MAX) stop();
      }, 200);
    }
    function stop() {
      clearInterval(timer);
      btn.classList.remove('recording'); btn.setAttribute('aria-label', 'התחלת הקלטה');
      if (rec && rec.state !== 'inactive') rec.stop();
    }
    function reset() {
      blob = null; audio.hidden = true; actions.hidden = true; audio.removeAttribute('src');
      time.textContent = '00:00'; hint.textContent = 'לחצו על העיגול כדי להתחיל להקליט (עד דקה)';
    }
    btn.addEventListener('click', () => (rec && rec.state === 'recording' ? stop() : (reset(), start())));
    $('#recAgain').addEventListener('click', reset);
    $('#recSend').addEventListener('click', async () => {
      const name = wishName(); if (!name || !blob) return;
      const b = $('#recSend'); b.disabled = true; say(wishMsg(), 'שולחים את ההקלטה…');
      try {
        const data = await toBase64(blob);
        const r = await send({ type: 'wish', kind: 'voice', name, mime: blob.type, file: data });
        say(wishMsg(), 'ההקלטה נשמרה. תודה על הברכה' + previewNote(r)); reset();
      } catch (e) { say(wishMsg(), 'השליחה לא הצליחה. נסו שוב בעוד רגע', true); }
      finally { b.disabled = false; }
    });
  }

  // ציור חתימה בדיו זהב
  let pad, pctx, drawn = false;
  function sizePad() {
    const r = pad.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (pad.width === Math.round(r.width * dpr)) return;
    pad.width = Math.round(r.width * dpr); pad.height = Math.round(r.height * dpr);
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawn = false;
  }
  function inkStyle(x, y) {
    const g = pctx.createLinearGradient(0, 0, pad.clientWidth, pad.clientHeight);
    g.addColorStop(0, '#9A7634'); g.addColorStop(0.5, '#C29A4A'); g.addColorStop(1, '#8A672A');
    return g;
  }
  function draw() {
    pad = $('#signPad'); pctx = pad.getContext('2d');
    let last = null, lastW = 2.2;
    const pos = e => { const r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; };
    pad.addEventListener('pointerdown', e => { sizePad(); pad.setPointerCapture(e.pointerId); last = pos(e); });
    pad.addEventListener('pointermove', e => {
      if (!last) return;
      const p = pos(e);
      const dist = Math.hypot(p.x - last.x, p.y - last.y);
      const v = dist / Math.max(1, p.t - last.t);
      const w = Math.max(1.1, Math.min(3.4, 3.6 - v * 1.4));
      lastW = lastW * 0.6 + w * 0.4;
      pctx.strokeStyle = inkStyle(); pctx.lineCap = 'round'; pctx.lineJoin = 'round'; pctx.lineWidth = lastW;
      pctx.shadowColor = 'rgba(110, 80, 30, .22)'; pctx.shadowBlur = 1.2;
      pctx.beginPath(); pctx.moveTo(last.x, last.y); pctx.lineTo(p.x, p.y); pctx.stroke();
      last = p; drawn = true;
    });
    const end = () => { last = null; };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    $('#signClear').addEventListener('click', () => { pctx.clearRect(0, 0, pad.width, pad.height); drawn = false; });
    $('#signSend').addEventListener('click', async () => {
      const name = wishName(); if (!name) return;
      if (!drawn) { say(wishMsg(), 'ציירו או חתמו קודם על המשטח', true); return; }
      const b = $('#signSend'); b.disabled = true; say(wishMsg(), 'שולחים את החתימה…');
      try {
        // רקע שמנת כדי שהקובץ ייראה טוב גם מחוץ לאתר
        const out = document.createElement('canvas'); out.width = pad.width; out.height = pad.height;
        const o = out.getContext('2d'); o.fillStyle = '#F6F5F2'; o.fillRect(0, 0, out.width, out.height); o.drawImage(pad, 0, 0);
        const data = out.toDataURL('image/png').split(',')[1];
        const r = await send({ type: 'wish', kind: 'drawing', name, mime: 'image/png', file: data });
        say(wishMsg(), 'החתימה נשמרה. תודה' + previewNote(r));
        pctx.clearRect(0, 0, pad.width, pad.height); drawn = false;
      } catch (e) { say(wishMsg(), 'השליחה לא הצליחה. נסו שוב בעוד רגע', true); }
      finally { b.disabled = false; }
    });
    addEventListener('resize', () => { if (!drawn) { pad.width = 0; sizePad(); } });
  }

  // ברכה כתובה
  function text() {
    $('#textSend').addEventListener('click', async () => {
      const name = wishName(); if (!name) return;
      const message = $('#wishText').value.trim();
      if (!message) { say(wishMsg(), 'כתבו כמה מילים לפני השליחה', true); $('#wishText').focus(); return; }
      const b = $('#textSend'); b.disabled = true; say(wishMsg(), 'שולחים…');
      try {
        const r = await send({ type: 'wish', kind: 'text', name, message });
        say(wishMsg(), 'הברכה נשמרה. תודה מכל הלב' + previewNote(r)); $('#wishText').value = '';
      } catch (e) { say(wishMsg(), 'השליחה לא הצליחה. נסו שוב בעוד רגע', true); }
      finally { b.disabled = false; }
    });
  }

  function toBase64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  }

  /* ---------- תמונות אורחים + QR ---------- */
  function photos() {
    if (!cfg.showPhotoCapsule) return;
    const sec = $('#photos'); sec.hidden = false;
    const album = cfg.sharedAlbumUrl || (location.href.split(/[?#]/)[0] + '#photos');
    $('#albumBtn').href = album;
    if (!cfg.sharedAlbumUrl) $('#albumBtn').hidden = true;
    const qr = qrcode(0, 'M'); qr.addData(album); qr.make();
    const c = $('#qrCanvas'), g = c.getContext('2d'), n = qr.getModuleCount();
    const cell = Math.floor(c.width / (n + 8)), off = Math.floor((c.width - cell * n) / 2);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#6B5A44';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(off + k * cell, off + r * cell, cell, cell);
    $('#qrDownload').addEventListener('click', () => {
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'qr-album.png';
      document.body.appendChild(a); a.click(); a.remove();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    songs(); tabs(); voice(); draw(); text(); photos();
  });
})();
