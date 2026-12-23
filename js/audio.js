/* =====================================================================
   audio.js — צלילי פעולה מסונתזים בזמן אמת (Web Audio API) + מוזיקת רקע של כלי קשת
   ===================================================================== */
(function () {
  const cfg = window.WEDDING_CONFIG || {};
  let ctx = null, master = null;
  let muted = cfg.soundOnByDefault === false;
  try { const s = localStorage.getItem('wedding-muted'); if (s !== null) muted = s === '1'; } catch (e) {}

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // פיצוח קצר אחד של שעווה
  function crack(t, freq, gain, dur) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.02);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  // שבירת חותם שעווה + רשרוש נייר
  function waxBreak() {
    if (muted || !ensure()) return;
    const t = ctx.currentTime + 0.01;
    // "תּוּק" נמוך של השעווה
    const o = ctx.createOscillator(); const og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.35, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(og).connect(master); o.start(t); o.stop(t + 0.14);
    // פיצוחים
    crack(t, 2600, 0.55, 0.035);
    crack(t + 0.018, 1700, 0.4, 0.05);
    crack(t + 0.045, 3400, 0.22, 0.03);
    crack(t + 0.07, 2200, 0.15, 0.03);
    for (let i = 0; i < 5; i++) crack(t + 0.1 + Math.random() * 0.12, 3000 + Math.random() * 2500, 0.05 + Math.random() * 0.05, 0.02);
    // רשרוש נייר של הכנפיים
    paperRustle(t + 0.18, 1.1);
  }

  function paperRustle(t, dur) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // רשרוש לא אחיד
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const env = Math.sin(Math.PI * Math.min(1, k * 1.2)) * (0.6 + Math.random() * 0.4);
      g.gain.linearRampToValueAtTime(0.0001 + env * 0.09, t + k * dur);
    }
    src.connect(hp).connect(lp).connect(g).connect(master);
    src.start(t); src.stop(t + dur);
  }

  // נצנוץ עדין של הטבעת
  function sparkle() {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + 0.02;
    const notes = [2637, 3136, 3951, 4699, 3520, 5274];
    notes.forEach((f, i) => {
      const t = t0 + i * 0.065 + Math.random() * 0.02;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.76;
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g); o2.connect(g2).connect(g); g.connect(master);
      o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1);
    });
  }

  /* ---------- מוזיקת רקע: הרכב כלי קשת עדין (קובץ שמע, בלופ עם מעבר רך) ---------- */
  const MUSIC = 'assets/audio/strings.mp3';
  const MUSIC_VOL = 0.34, XF = 5;                     // עוצמה, ושניות של מעבר בין סבבים
  let musicBuf = null, musicGain = null, musicOn = false, loopTimer = 0;
  function loadMusic() {
    if (musicBuf || !ensure()) return Promise.resolve(musicBuf);
    return fetch(MUSIC).then(r => r.arrayBuffer()).then(a => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej)))
      .then(b => (musicBuf = b)).catch(() => null);
  }
  function playFrom(t) {
    const src = ctx.createBufferSource(); src.buffer = musicBuf;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + XF);
    const end = t + musicBuf.duration;
    g.gain.setValueAtTime(1, end - XF); g.gain.linearRampToValueAtTime(0.0001, end);
    src.connect(g).connect(musicGain); src.start(t); src.stop(end + 0.05);
    // הסבב הבא מתחיל לפני סוף הנוכחי, כך שאין שקט ואין קליק
    const next = end - XF;
    loopTimer = setTimeout(() => { if (musicOn) playFrom(next); }, Math.max(0, (next - ctx.currentTime - 1.5) * 1000));
  }
  function startMusic() {
    if (musicOn || !ensure()) return;
    musicOn = true;
    loadMusic().then(b => {
      if (!b) return;
      if (!musicGain) { musicGain = ctx.createGain(); musicGain.connect(master); }
      const t = ctx.currentTime + 0.1;
      musicGain.gain.setValueAtTime(0.0001, t);
      musicGain.gain.exponentialRampToValueAtTime(MUSIC_VOL, t + 4);   // נכנסת בעדינות
      playFrom(t);
    });
  }
  // המוזיקה נעצרת כשעוברים ללשונית אחרת, וממשיכה כשחוזרים
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else if (musicOn) ctx.resume();
  });

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem('wedding-muted', m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
    const btn = document.getElementById('muteBtn');
    if (btn) { btn.setAttribute('aria-pressed', String(m)); btn.setAttribute('aria-label', m ? 'הפעלת צלילים' : 'השתקת צלילים'); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setMuted(muted);
    const btn = document.getElementById('muteBtn');
    btn && btn.addEventListener('click', (e) => { e.stopPropagation(); ensure(); setMuted(!muted); });
  });

  // המוזיקה מנסה להתחיל כבר בטעינת האתר. דפדפנים בטלפון חוסמים צליל עד המגע הראשון של המבקר,
  // ולכן היא "מחכה" מוכנה ומתחילה ברגע הנגיעה הראשונה (בדרך כלל הנגיעה במעטפה), בלי שום השהיה.
  function kick() {
    if (!ensure()) return;
    startMusic();
    if (ctx.state === 'running') ['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => removeEventListener(ev, kick, true));
  }
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, kick, true));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (!muted) kick(); });
  else if (!muted) kick();
  document.addEventListener('envelope:opening', kick);
  window.WeddingAudio = { unlock: ensure, waxBreak, sparkle, paper(delay, dur) { if (!muted && ensure()) paperRustle(ctx.currentTime + delay, dur); }, setMuted, startMusic, get muted() { return muted; } };
})();
