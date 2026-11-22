/* =====================================================================
   scene.js — כוריאוגרפיה לאורך ציר הגלילה (GSAP + ScrollTrigger)
   גלילה רציפה ואמיתית: אין נעילת מסך. כל תנועה מחוברת לגלילה (scrub),
   והאלמנטים הדינמיים נעים מאחורי הטקסט ולא מסתירים אותו.
   ===================================================================== */
(function () {
  const cfg = window.WEDDING_CONFIG || {};
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- נתונים מ-config.js ---------- */
  function bindConfig() {
    $$('[data-cfg]').forEach(n => { const v = get(cfg, n.getAttribute('data-cfg')); if (v != null) n.textContent = v; });
    const parents = (cfg.invitation && cfg.invitation.parents) || [];
    $('#parents').innerHTML = parents.map(p => `<div><small>${esc(p.label)}</small><span>${esc(p.names)}</span></div>`).join('');
    const c = cfg.couple || {};
    document.title = `${c.bride} & ${c.groom} · הזמנה לחתונה`;

    const v = cfg.venue || {};
    const ll = v.lat && v.lng ? `${v.lat},${v.lng}` : '';
    const q = [v.name, v.address].filter(Boolean).join(' ');
    $('#actWaze').href = v.wazeUrl || (ll ? `https://waze.com/ul?ll=${ll}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(q)}&navigate=yes`);
    $('#actMaps').href = v.googleMapsUrl || `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ll || q)}`;
    $('#actCal').addEventListener('click', () => window.WeddingCalendar && WeddingCalendar.add());
  }

  /* ---------- טיימר ---------- */
  function startTimer() {
    const target = new Date((cfg.event || {}).start).getTime();
    const cells = { d: $('[data-t="d"]'), h: $('[data-t="h"]'), m: $('[data-t="m"]'), s: $('[data-t="s"]') };
    const pad = n => String(n).padStart(2, '0');
    const tick = () => {
      let diff = Math.max(0, target - Date.now());
      const d = Math.floor(diff / 864e5); diff -= d * 864e5;
      const h = Math.floor(diff / 36e5); diff -= h * 36e5;
      const m = Math.floor(diff / 6e4); diff -= m * 6e4;
      const s = Math.floor(diff / 1e3);
      cells.d.textContent = d; cells.h.textContent = pad(h); cells.m.textContent = pad(m); cells.s.textContent = pad(s);
    };
    tick(); setInterval(tick, 1000);
  }

  /* ---------- פתיחה ----------
     ההזמנה כולה (רקע, אור, גיבסניות, איורים וטקסט) מוכנה מאחורי המעטפה
     כבר מההתחלה, ונחשפת דרך הכנפיים שנפתחות — הכול באותו רגע, יחד.
     רק השמות עולים מתוך המסכה בזמן שהכנף העליונה מתרוממת. */
  function initialState() {
    $$('.names > span[data-cfg]').forEach(n => { const t = n.textContent; n.textContent = ''; const i = document.createElement('span'); i.className = 'nm-in'; i.textContent = t; n.appendChild(i); });
    gsap.set('.names .nm-in', { yPercent: 108, letterSpacing: '0.2em' });
    gsap.set('.names .amp', { opacity: 0, scale: 0.7 });
    if (window.Light) Light.intensity = 1;
    if (window.Gyps) Gyps.visible = 1;
  }
  function intro() {
    gsap.timeline()
      .to('.names .nm-in', { yPercent: 0, letterSpacing: '0.02em', duration: 1.5, ease: 'power3.out', stagger: 0.25 }, 0.35)
      .to('.names .amp', { opacity: 1, scale: 1, duration: 1.1, ease: 'power2.out' }, 0.6);
    window.Gyps && Gyps.gust(0, -4);
  }

  /* =====================================================================
     ציר הגלילה
     כל המדידות נשמרות מראש (measure) ומתעדכנות רק ב-refresh / שינוי גודל.
     בכל פריים נקרא רק scrollY — בלי getBoundingClientRect — כך שהפריים
     קל גם ב-120Hz. הקופסה והטבעת יושבות על "במה" בקואורדינטות המסמך,
     ולכן כשהן נחות במקומן הן נגללות יחד עם הטקסט בדיוק, בלי ריצוד.
     ===================================================================== */
  const ease = t => t * t * (3 - 2 * t);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIn = t => t * t * t;
  const M = { ok: false };
  let stage, holder, faces = {}, actEls = [];

  // כתיבת סגנון רק כשיש שינוי — חוסך עבודה לדפדפן
  const cache = new WeakMap();
  function setS(el, prop, val) {
    let c = cache.get(el); if (!c) { c = {}; cache.set(el, c); }
    if (c[prop] !== val) { c[prop] = val; el.style[prop] = val; }
  }

  function measure() {
    if (!stage) return;
    const sr = stage.getBoundingClientRect();
    const rel = el => { const r = el.getBoundingClientRect(); return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }; };
    const vh = innerHeight;
    M.vw = stage.clientWidth;
    M.vh = vh;
    M.stageTop = sr.top + scrollY;
    M.docMax = Math.max(1, document.documentElement.scrollHeight - vh);

    const inv = rel($('#invite'));
    M.inviteBottom = inv.y + inv.h;
    const br = rel($('#boxRest'));
    M.box = { cx: br.x + br.w / 2, cy: br.y + br.h / 2, w: br.w, h: br.h };
    const rr = rel($('#ringRest'));
    M.rest = { cx: rr.x + rr.w / 2, cy: rr.y + rr.h / 2, size: Math.min(rr.w, rr.h * 0.8) };
    const tf = rel($('#timerFrame'));
    M.timer = { cx: tf.x + tf.w / 2, cy: tf.y + tf.h / 2, size: tf.w * 1.02 };   // הטבעת מתרחבת והופכת למסגרת הטיימר
    M.acts = actEls.map(el => { const r = rel(el); return { x: r.x + r.w / 2, b: r.y + r.h, w: r.w }; });
    const ar = rel($('#actions'));
    M.actsCY = ar.y + ar.h / 2;

    // נקודות מפתח על ציר הגלילה (בערכי "ראש המסך" במערכת הבמה)
    // הקופסה סגורה ומטושטשת ברקע, במרכז המסך, מתחילת ההזמנה. בגלילה היא יורדת
    // מהמרכז כלפי מטה ובאותו זמן נפתחת (רצף פריימים מצולם), עד שהיא נוחתת במקומה פתוחה לגמרי
    M.vy0 = 0.36; M.vy1 = 0.48;                               // גובה הקופסה במסך: התחלה ונחיתה
    M.land = Math.max(vh * 0.3, M.box.cy - vh * M.vy1);
    M.d0 = M.land + vh * 0.12;                                // הטבעת יוצאת, הקופסה עוזבת
    M.d1 = Math.max(M.d0 + vh * 0.4, M.rest.cy - vh * 0.5);   // הטבעת מגיעה למקומה כשהוא במרכז המסך
    M.m0 = Math.max(M.d1 - vh * 0.1, M.timer.cy - vh * 1.12); // הטבעת מתחילה להתרחב למסגרת
    M.m1 = Math.max(M.m0 + vh * 0.2, M.timer.cy - vh * 0.74);   // המסגרת נסגרת עוד לפני שהטיימר במרכז
    M.pivot = clamp((M.land + M.stageTop) / M.docMax, 0.05, 0.9);
    M.ok = true;
  }

  function buildScroll() {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });

    // פרלקסה עדינה לאיורי האקוורל
    $$('.wc[data-speed]').forEach(el => {
      const sp = parseFloat(el.dataset.speed) || 0.2;
      gsap.fromTo(el, { y: () => innerHeight * sp * 0.35 }, {
        y: () => -innerHeight * sp * 0.35, ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
      });
    });

    stage = $('.stage');
    holder = $('#boxHolder');
    faces = { empty: $('#boxHolder .box-empty') };
    BoxSeq.init($('#boxSeq'));
    actEls = $$('.act');
    ScrollTrigger.addEventListener('refresh', measure);
    measure();
    gsap.ticker.add(frame);
  }

  /* ---------- רצף הפריימים של הקופסה ----------
     הפריימים נטענים מראש ומפוענחים לזיכרון, כך שהגלילה לא מחכה לטעינה.
     בין שני פריימים סמוכים יש מעבר שקיפות — התנועה רציפה גם בגלילה איטית מאוד. */
  const BoxSeq = (() => {
    const DIR = 'assets/img/box-seq/', N = 44;
    const imgs = []; let cv, g, W = 0, H = 0, last = '', ready = 0;
    function load(i) {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { imgs[i] = im; ready++; last = ''; }); };
      im.src = DIR + 'f' + String(i).padStart(2, '0') + '.webp';
    }
    function size() {
      if (!cv) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (w && (w !== W || h !== H)) { W = cv.width = w; H = cv.height = h; last = ''; }
    }
    return {
      init(c) {
        cv = c; g = cv.getContext('2d');
        // קודם הפריים הראשון והאחרון, ואז כל השאר
        if (N) { load(0); load(N - 1); for (let i = 1; i < N - 1; i++) load(i); }
        addEventListener('resize', size); size();
      },
      draw(t, blur) {
        if (!cv) return;
        if (!W) size();
        const f = t * (N - 1), i0 = Math.floor(f), i1 = Math.min(N - 1, i0 + 1), a = f - i0;
        const key = f.toFixed(3) + '|' + ready;
        const bl = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
        setS(cv, 'filter', bl);
        if (key === last) return;
        last = key;
        // הפריים הקרוב ביותר שכבר נטען
        const near = j => { for (let k = 0; k < N; k++) { if (imgs[j - k]) return imgs[j - k]; if (imgs[j + k]) return imgs[j + k]; } return null; };
        const A = near(i0), Bm = imgs[i1];
        if (!A) return;
        g.clearRect(0, 0, W, H);
        g.globalAlpha = 1; g.drawImage(A, 0, 0, W, H);
        if (Bm && a > 0.01 && i1 !== i0) { g.globalAlpha = a; g.drawImage(Bm, 0, 0, W, H); g.globalAlpha = 1; }
      },
      hide(h) { if (cv) setS(cv, 'visibility', h ? 'hidden' : 'visible'); },
    };
  })();

  /* ---------- פריים ---------- */
  let boxP = 0, flareT = 0, prevP = 0, spin = 0, lastTime = 0, lastBeam = -1;
  const RATIO = 636 / 508;
  const pose = window.__ringPose = { x: 0, y: 0, vx: 0, vy: 0, size: 100, yaw: 0, pitch: 0, roll: 0, opacity: 0, frame: 0, lx: 0.5, t: 0, flare: 0 };

  function frame(time) {
    if (!M.ok) return;
    const dt = Math.min(0.05, Math.max(0, time - lastTime)); lastTime = time;
    const vh = M.vh, vw = M.vw;
    const top = scrollY - M.stageTop;            // ראש המסך בקואורדינטות הבמה

    /* ---- אור: שמאל → מרכז (בקופסה) → ימין ---- */
    const prog = clamp(scrollY / M.docMax);
    Light.x = prog < M.pivot ? lerp(0.15, 0.5, ease(prog / M.pivot)) : lerp(0.5, 0.86, ease((prog - M.pivot) / (1 - M.pivot)));
    const cy = (M.actsCY - top) / vh;
    const sp = smooth(0.98, 0.72, cy) * smooth(0.06, 0.3, cy);
    Light.split = sp;
    const bq = Math.round(sp * 100) / 100;
    if (bq !== lastBeam) { lastBeam = bq; actEls.forEach(b => b.style.setProperty('--beam', bq.toFixed(2))); }
    if (sp > 0.001) Light.targets = M.acts.map(a => ({ x: a.x, y: a.b - top + 4, w: a.w }));

    /* ---- קופסת הטבעת ---- */
    // המיקום צמוד לגלילה; המראה (חדות, גודל, פתיחה) מוחלק בכשנייה — כמו scrub: 1
    const B = M.box;
    const pT = clamp(top / M.land);                         // 0 = ראש ההזמנה, 1 = הקופסה במקומה
    const kS = 1 - Math.exp(-dt / 0.45);                    // גם בגלילה מהירה הפתיחה נמשכת כשנייה וחצי
    boxP += (pT - boxP) * kS;
    if (Math.abs(pT - boxP) < 1e-4) boxP = pT;
    const p = boxP;
    const open = smooth(0.12, 0.96, p);                     // נפתחת לאורך כל הירידה
    const d = clamp((top - M.d0) / (M.d1 - M.d0));          // יציאה
    const focus = smooth(0, 0.9, p);
    const blur = 8 * (1 - focus);                           // blur(8px) → blur(0)
    const scale = lerp(0.78, 1, focus);                     // 0.78 → 1
    const k = smooth(0.3, 1, d);
    const bx = B.cx + easeIn(k) * (vw * 0.5 + B.w);
    const by = (top < M.land ? top + lerp(M.vy0, M.vy1, ease(clamp(top / M.land))) * vh : B.cy) - Math.sin(k * Math.PI) * vh * 0.03;
    const rot = 9 * easeIn(k);
    const bop = lerp(0.22, 1, focus) * (1 - smooth(0.55, 1, d));   // 0.22 → 1
    const boxVisible = bop > 0.003 && by - top > -B.h && by - top < vh + B.h;
    setS(holder, 'opacity', boxVisible ? bop.toFixed(3) : '0');
    if (boxVisible) {
      setS(holder, 'transform', `translate3d(${(bx - B.w / 2).toFixed(1)}px,${(by - B.h / 2).toFixed(1)}px,0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`);
      BoxSeq.draw(open, blur);
      const lift = smooth(0, 0.05, d);                      // הטבעת התלת-ממדית מחליפה את הטבעת שבצילום
      setS(faces.empty, 'opacity', lift.toFixed(3));
      setS(faces.empty, 'display', lift <= 0 ? 'none' : '');
      BoxSeq.hide(lift >= 1);
    }
    // צליל נצנוץ עדין כשהטבעת נחשפת, רק בגלילה למטה
    if (open >= 0.6 && prevP < 0.6 && d <= 0) { window.WeddingAudio && WeddingAudio.sparkle(); flareT = 0.6; }
    prevP = open;

    /* ---- הטבעת: בקופסה → מעל הכפתורים → מסגרת הטיימר ---- */
    flareT *= Math.exp(-dt * 3);
    const m = smooth(M.m0, M.m1, top), em = ease(m);
    const u = ease(smooth(0, 0.85, d));
    const A = { x: B.cx - B.w / 2 + 0.452 * B.w, y: B.cy - B.h / 2 + 0.562 * B.h, size: 0.203 * B.w };
    const R = M.rest, C = M.timer;
    const t = time;
    // סיבוב: מסתובבת בדרך, ונעצרת בדיוק מול המצלמה בקופסה ובטיימר
    const pull = Math.max(em, 1 - smooth(0, 0.25, d));
    spin += dt * 0.9 * smooth(0, 0.4, d) * (1 - em);
    const target = Math.round(spin / Math.PI) * Math.PI;
    spin += (target - spin) * (1 - Math.exp(-dt * 6 * pull));
    if (Math.abs(spin) > 1e4) spin %= Math.PI * 2;
    const bob = Math.sin(t * 1.3) * 4 * u * (1 - em);
    const ax = lerp(A.x, R.cx, u), ay = lerp(A.y, R.cy, u) - Math.sin(u * Math.PI) * vh * 0.12;   // עולה מהקופסה וגולשת אל בלוק 2
    pose.x = lerp(ax, C.cx, em);
    pose.y = lerp(ay, C.cy, em) + bob;
    pose.size = lerp(lerp(A.size, R.size, u), C.size, em);
    pose.pitch = lerp(lerp(-0.3, -0.14 + Math.sin(t * 0.8) * 0.07, u), 0, em);
    pose.yaw = spin;
    pose.roll = Math.sin(t * 0.6) * 0.05 * u * (1 - em);
    pose.frame = em;
    pose.lx = Light.x; pose.t = t; pose.flare = flareT;
    pose.vx = pose.x; pose.vy = pose.y - top;
    const onScreen = pose.vy > -pose.size * 1.2 && pose.vy < vh + pose.size * 1.2;
    pose.opacity = onScreen ? smooth(0, 0.04, d) : 0;

    if (window.Ring3D && Ring3D.ok) Ring3D.render(pose);
    else fallbackRing(pose, t);
  }

  // גיבוי בלי WebGL: תמונת הטבעת
  let fb;
  function fallbackRing(p, t) {
    if (!fb) fb = { el: $('#ringFloat'), spin: $('#ringSpin'), g1: $('#glint'), g2: $('#glint2') };
    setS(fb.el, 'opacity', p.opacity.toFixed(3));
    if (p.opacity <= 0.003) return;
    const w = p.size;
    setS(fb.el, 'transform', `translate3d(${(p.x - w / 2).toFixed(1)}px,${(p.y - w * RATIO * 0.62).toFixed(1)}px,0) scale(${(w / 200).toFixed(4)})`);
    fb.el.style.transformOrigin = '0 0';
    fb.spin.style.transform = `rotateY(${(Math.sin(t * 0.9) * 24 * (1 - p.frame)).toFixed(2)}deg)`;
    const tw = Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 3.3 + 1));
    const g = clamp(0.3 + tw * 0.5 + p.flare);
    fb.g1.style.opacity = g.toFixed(3);
    fb.g2.style.opacity = (tw * 0.8).toFixed(3);
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindConfig();
    initialState();
    startTimer();
    const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(buildScroll);
    document.addEventListener('envelope:opening', intro);
    document.addEventListener('envelope:opened', () => ScrollTrigger.refresh());
    addEventListener('load', () => { if (window.ScrollTrigger) ScrollTrigger.refresh(); });
  });
})();
