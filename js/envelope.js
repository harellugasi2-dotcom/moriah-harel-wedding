/* =====================================================================
   envelope.js — מעטפת הסטודיו וחותם השעווה, בהתנהגות פיזיקלית
   - ארבע כנפי נייר פנינה עם שולי חרוזים, סרט וזרים בתבליט מתוך ההזמנה; כל כנף בנויה משני מקטעים
     (בסיס וקצה) עם ציר ביניהם, כך שהנייר מתכופף כשמושכים אותו.
   - ה"יד" מושכת את קצה הכנף, והבסיס עוקב אחריו בקפיץ מרוסן: הנייר מתקמר,
     משתחרר ונוחת שטוח מחוץ למסך. הכנפיים נפתחות לכיוון הצופה, לפי סדר
     השכבות האמיתי של מעטפה (עליונה → תחתונה → צדדיות).
   - ההצללה של כל מקטע מחושבת מהנורמל שלו מול אור עליון; אחרי 90° רואים
     את פנים המעטפה. כל כנף מטילה צל רך על מה שמתחתיה.
   - החותם: לחיצה קלה, רשת סדקים, והחותם מתפורר כלפי מטה לרסיסים ואבקה
   - ההזמנה כבר מוכנה מאחורי המעטפה ונחשפת דרך הכנפיים שנפתחות.
   ===================================================================== */
(function () {
  const SEAL_IMG = 'assets/img/lx-seal.webp';
  const SPLIT = 0.56;                              // מיקום הקיפול בין הבסיס לקצה
  const L = [0, -0.55, 0.835];                     // כיוון האור: מלמעלה ומעט מלפנים
  let opened = false, G = null;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const poly = pts => 'polygon(' + pts.map(p => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(', ') + ')';
  const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  function el(cls, parent, tag) { const d = document.createElement(tag || 'i'); if (cls) d.className = cls; parent && parent.appendChild(d); return d; }

  /* ---------------- תבליט הכנף ----------------
     קו כפול וחרוזים לאורך הקיפולים, ועיטור מההזמנה במרכז הכנף.
     הכנפיים הצדדיות מונחות מתחת, ולכן מקבלות את צל הכנפיים שמעליהן. */
  function decorate(photo, name, g) {
    const { W, H, cx, cy } = g;
    const E = { top: [[0, 0], [W, 0]], bottom: [[0, H], [W, H]], left: [[0, 0], [0, H]], right: [[W, 0], [W, H]] }[name];
    const line = (o, attrs) => {
      // קו מקביל לשולי הכנף, במרחק o פנימה
      const dy = name === 'top' ? -1 : name === 'bottom' ? 1 : 0, dx = name === 'left' ? -1 : name === 'right' ? 1 : 0;
      const L2 = Math.hypot(cx, cy), k = dy ? o * L2 / cx : o * L2 / cy;
      return `<polyline points="${E[0][0] + dx * k},${E[0][1] + dy * k} ${cx + dx * k},${cy + dy * k} ${E[1][0] + dx * k},${E[1][1] + dy * k}" fill="none" ${attrs}/>`;
    };
    const ridge = o => line(o + 1, 'stroke="#544F48" stroke-opacity=".34" stroke-width="1.3"') + line(o - 0.4, 'stroke="#fff" stroke-width="1.5"');
    let svg = '';
    if (name === 'top' || name === 'bottom') {
      const dots = 'stroke-linecap="round" stroke-dasharray="0 8.5"';
      svg = line(0, 'stroke="#fff" stroke-width="3"') + ridge(9) + ridge(25)
        + `<g transform="translate(1.1 1.5)">${line(17, dots + ' stroke="#544F48" stroke-opacity=".36" stroke-width="6.4"')}</g>`
        + line(17, dots + ' stroke="#F3F2EF" stroke-width="6.2"')
        + `<g transform="translate(-.9 -1.1)">${line(17, dots + ' stroke="#fff" stroke-width="3"')}</g>`;
    } else {
      svg = `<g style="filter:blur(9px)">${line(0, 'stroke="#4A463F" stroke-opacity=".34" stroke-width="22"')}</g><g style="filter:blur(2px)">${line(0, 'stroke="#4A463F" stroke-opacity=".3" stroke-width="4"')}</g>`;
    }
    photo.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${svg}</svg>`;
    const orn = (src, w, x, y, flip) => {
      const im = el('env-orn', photo, 'img'); im.src = 'assets/img/' + src; im.alt = '';
      Object.assign(im.style, { width: w + 'px', left: x + 'px', top: y + 'px', transform: `translate(-50%,-50%)${flip ? ' scaleX(-1)' : ''}` });
    };
    const u = Math.min(W, H * 0.62);
    if (name === 'top') orn('lx-bow.webp', u * 0.5, cx, H * 0.125);
    if (name === 'bottom') orn('lx-laurel.webp', u * 0.42, cx, H * 0.885);
    if (name === 'left') orn('lx-drop.webp', u * 0.1, W * 0.09, cy);
    if (name === 'right') orn('lx-drop.webp', u * 0.1, W * 0.91, cy, true);
  }

  /* ---------------- בנייה ---------------- */
  function build() {
    const env = document.getElementById('envelope');
    const W = innerWidth, H = Math.max(innerHeight, document.documentElement.clientHeight);
    const cx = W / 2, cy = H / 2;
    const sw = clamp(Math.min(W * 0.5, H * 0.32), 150, 240);
    const C = [cx, cy];
    env.style.perspective = Math.max(1600, 2.2 * Math.max(W, H)) + 'px';
    // ציר הסיבוב, כיוון הפתיחה (לכיוון הצופה) ומיקום הקיפול
    const defs = {
      left:   { A: [0, -2], B: [0, H + 2], axis: 'Y', sign: -1, origin: '0px 50%',     fold: `${(cx * SPLIT).toFixed(1)}px 50%` },
      right:  { A: [W, -2], B: [W, H + 2], axis: 'Y', sign: 1,  origin: `${W}px 50%`, fold: `${(W - (W - cx) * SPLIT).toFixed(1)}px 50%` },
      bottom: { A: [-2, H], B: [W + 2, H], axis: 'X', sign: -1, origin: `50% ${H}px`, fold: `50% ${(H - (H - cy) * SPLIT).toFixed(1)}px` },
      top:    { A: [-2, 0], B: [W + 2, 0], axis: 'X', sign: 1,  origin: '50% 0px',     fold: `50% ${(cy * SPLIT).toFixed(1)}px` },
    };
    const geo = { W, H, cx, cy, flaps: {} };
    env.querySelectorAll('.flap-cast').forEach(n => n.remove());
    Object.keys(defs).forEach(name => {
      const d = defs[name];
      const wrap = env.querySelector(`[data-flap="${name}"]`);
      wrap.innerHTML = '';
      wrap.style.transformOrigin = d.origin;
      wrap.style.transform = '';
      // צל מוטל — יושב מתחת לכנף, מעל מה שמתחתיה
      const cast = el('flap-cast', null, 'div'); el('', cast).style.clipPath = poly([d.A, d.B, C]);
      cast.style.transformOrigin = d.origin;
      env.insertBefore(cast, wrap);
      // שני מקטעים: בסיס (עד הקיפול, עם חפיפה קטנה) וקצה
      const P1 = lerpP(d.A, C, SPLIT), P2 = lerpP(d.B, C, SPLIT);
      const Q1 = lerpP(d.A, C, SPLIT + 0.012), Q2 = lerpP(d.B, C, SPLIT + 0.012);
      const segs = [];
      [[d.A, d.B, Q2, Q1], [P1, P2, C]].forEach((pts, i) => {
        const seg = el('flap-seg', i === 0 ? wrap : segs[0].node, 'div');
        if (i === 1) seg.style.transformOrigin = d.fold;
        const cp = poly(pts);
        const front = el('flap-face flap-front', seg, 'div');
        const photo = el('flap-photo', front);
        decorate(photo, name, geo);
        const shade = el('flap-shade', front), glow = el('flap-glow', front);
        const back = el('flap-face flap-back', seg, 'div');
        const liner = el('flap-liner', back);
        const bshade = el('flap-shade', back);
        [photo, shade, glow, liner, bshade].forEach(n => { n.style.clipPath = cp; n.style.webkitClipPath = cp; });
        segs.push({ node: seg, front, back, shade, glow, bshade, isBack: null, last: '' });
      });
      geo.flaps[name] = { ...d, wrap, cast, segs, len: Math.hypot(C[0] - (d.A[0] + d.B[0]) / 2, C[1] - (d.A[1] + d.B[1]) / 2),
        h: 0, a: 0, v: 0, lastCast: '' };
    });
    const seal = document.getElementById('seal');
    seal.style.width = sw + 'px'; seal.style.height = sw + 'px';
    seal.style.left = cx + 'px'; seal.style.top = cy + 'px';
    document.getElementById('sealHint').style.top = (cy + sw * 0.5 + 20) + 'px';
    geo.sw = sw;
    G = geo;
  }

  /* ---------------- הצללה לפי זווית ---------------- */
  function rotN(axis, deg) {
    const r = deg * Math.PI / 180;
    return axis === 'X' ? [0, -Math.sin(r), Math.cos(r)] : [Math.sin(r), 0, Math.cos(r)];
  }
  function shadeSeg(f, seg, deg) {
    let n = rotN(f.axis, deg);
    const isBack = n[2] < 0;
    if (isBack) n = n.map(v => -v);
    const b = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
    const delta = b - L[2];
    if (isBack !== seg.isBack) {
      seg.front.style.visibility = isBack ? 'hidden' : 'visible';
      seg.back.style.visibility = isBack ? 'visible' : 'hidden';
      seg.isBack = isBack;
    }
    const key = (delta * 1000 | 0);
    if (key === seg.last) return;
    seg.last = key;
    if (isBack) { seg.bshade.style.opacity = clamp(0.08 - delta * 0.4).toFixed(3); }
    else {
      seg.shade.style.opacity = clamp(-delta * 0.42).toFixed(3);
      seg.glow.style.opacity = clamp(delta * 0.55).toFixed(3);
    }
  }

  function renderFlap(f) {
    const bend = clamp(f.h - f.a, -38, 38);       // הקצה מקדים את הבסיס — הנייר מתקמר
    const ra = f.sign * f.a, rb = f.sign * bend;
    f.wrap.style.transform = `rotate${f.axis}(${ra.toFixed(2)}deg)`;
    f.segs[1].node.style.transform = `rotate${f.axis}(${rb.toFixed(2)}deg)`;
    shadeSeg(f, f.segs[0], ra);
    shadeSeg(f, f.segs[1], ra + rb);
    // צל מוטל: ההיטל של הכנף מתקצר לפי cos, ומתרחק מהאור ככל שהכנף גבוהה יותר
    const th = clamp((f.a + bend * 0.5) / 180, 0, 1) * Math.PI;
    const lift = Math.sin(th);
    const op = th < Math.PI * 0.62 ? 0.36 * Math.pow(lift, 0.6) * (1 - clamp((th - 1.3) / 0.65)) : 0;
    const sc = Math.max(0.02, Math.cos(th));
    const off = lift * f.len * 0.22;
    const tr = f.axis === 'X' ? `translate3d(0,${off.toFixed(1)}px,0) scaleY(${sc.toFixed(3)})`
                              : `translate3d(0,${(off * 0.6).toFixed(1)}px,0) scaleX(${sc.toFixed(3)})`;
    const k = tr + op.toFixed(3);
    if (k !== f.lastCast) { f.cast.style.transform = tr; f.cast.style.opacity = op.toFixed(3); f.lastCast = k; }
  }

  /* ---------------- התפוררות החותם ----------------
     החותם נסדק לרשת סדקים, ואז מתפורר כלפי מטה: השורות התחתונות נושרות
     ראשונות והסדק "מטפס" למעלה. כל רסיס נושא את הטקסטורה האמיתית של
     השעווה מהמקום שלו בחותם, נופל בכוח המשיכה, מסתחרר במרחב ומשאיר אבקה. */
  const frags = [];
  function buildFrags(r) {
    const env = document.getElementById('envelope');
    const N = 9, cell = r.width / N;
    const jit = () => (Math.random() - 0.5) * 0.7 * cell;
    // סריג קודקודים משותפים — כך הרסיסים משתלבים זה בזה בלי חורים
    const V = [];
    for (let j = 0; j <= N; j++) { V[j] = []; for (let i = 0; i <= N; i++) V[j][i] = [i * cell + (i > 0 && i < N ? jit() : 0), j * cell + (j > 0 && j < N ? jit() : 0)]; }
    const box = el('seal-frags', env, 'div');
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const R = r.width * 0.43, c0 = r.width / 2;
    const edges = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = [V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]];
      const mx = q.reduce((s, p) => s + p[0], 0) / 4, my = q.reduce((s, p) => s + p[1], 0) / 4;
      if (Math.hypot(mx - c0, my - c0) > R + cell * 0.55) continue;
      const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
      const x0 = Math.min(...xs) - 0.5, y0 = Math.min(...ys) - 0.5, w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1;
      const f = el('frag', box, 'div');
      Object.assign(f.style, { left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px',
        backgroundImage: `url("${SEAL_IMG}")`, backgroundSize: `${r.width}px ${r.height}px`, backgroundPosition: `${-x0}px ${-y0}px` });
      const cp = 'polygon(' + q.map(p => `${(p[0] - x0).toFixed(1)}px ${(p[1] - y0).toFixed(1)}px`).join(',') + ')';
      f.style.clipPath = cp; f.style.webkitClipPath = cp;
      const yn = my / r.height;
      frags.push({ node: f, cx: mx, cy: my, x: 0, y: 0, z: 0, r: 0, rx: 0, ry: 0,
        // השורות התחתונות משתחררות ראשונות; קצת אקראיות כדי שלא ייראה כמו רשת
        at: 0.1 + (1 - yn) * 0.42 + Math.random() * 0.1,
        vx: (mx - c0) / R * 55 + (Math.random() - 0.5) * 50, vy: 10 + Math.random() * 50, vz: (Math.random() - 0.3) * 120,
        vr: (Math.random() - 0.5) * 420, vrx: (Math.random() - 0.5) * 700, vry: (Math.random() - 0.5) * 500, live: true, free: false });
      if (Math.random() < 0.55) edges.push([q[0], q[1]]);
      if (Math.random() < 0.55) edges.push([q[1], q[2]]);
    }
    // רשת הסדקים (מצוירת מעל הרסיסים לפני שהם נושרים)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'seal-crack');
    svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    Object.assign(svg.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const inside = p => Math.hypot(p[0] - c0, p[1] - c0) < R * 0.98;
    svg.innerHTML = edges.filter(e => inside(e[0]) && inside(e[1]))
      .map(e => `<path class="ck-lite" d="M${e[0][0].toFixed(1)} ${(e[0][1] + 0.8).toFixed(1)}L${e[1][0].toFixed(1)} ${(e[1][1] + 0.8).toFixed(1)}"/><path class="ck-dark" d="M${e[0][0].toFixed(1)} ${e[0][1].toFixed(1)}L${e[1][0].toFixed(1)} ${e[1][1].toFixed(1)}"/>`).join('');
    env.appendChild(svg);
    svg.querySelectorAll('path').forEach(pth => {
      pth.style.strokeDasharray = '40'; pth.style.strokeDashoffset = '40';
      // הסדקים מתפשטים מהמרכז החוצה
      const m = pth.getAttribute('d').match(/M([\d.]+) ([\d.]+)/);
      const dd = Math.hypot(+m[1] - c0, +m[2] - c0) / R;
      gsap.to(pth, { strokeDashoffset: 0, duration: 0.06, delay: dd * 0.08, ease: 'none' });
    });
    return { box, svg };
  }
  function dust(x, y, n) {
    const env = document.getElementById('envelope');
    for (let i = 0; i < n; i++) {
      const d = el('wax-dust', env, 'div');
      d.style.left = x + 'px'; d.style.top = y + 'px';
      const s = 1 + Math.random() * 2.2; d.style.width = d.style.height = s + 'px';
      frags.push({ node: d, dust: true, x: 0, y: 0, vx: (Math.random() - 0.5) * 90, vy: Math.random() * 40, life: 0, ttl: 0.7 + Math.random() * 0.6, live: true });
    }
  }
  let crumbleT = -1, crumbleRect = null, crackSvg = null;
  function stepFrags(dt) {
    if (crumbleT < 0) return;
    crumbleT += dt;
    frags.forEach(f => {
      if (!f.live) return;
      if (f.dust) {
        f.vy += 420 * dt; f.vx *= 0.97; f.x += f.vx * dt; f.y += f.vy * dt; f.life += dt;
        f.node.style.transform = `translate3d(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px,0)`;
        f.node.style.opacity = clamp(1 - f.life / f.ttl).toFixed(3);
        if (f.life > f.ttl) { f.live = false; f.node.remove(); }
        return;
      }
      if (!f.free) {
        if (crumbleT < f.at) return;
        f.free = true;
        dust(crumbleRect.left + f.cx, crumbleRect.top + f.cy, 2 + (Math.random() * 3 | 0));
      }
      f.vy += 2000 * dt; f.vx *= 0.995;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.r += f.vr * dt; f.rx += f.vrx * dt; f.ry += f.vry * dt;
      f.node.style.transform = `translate3d(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px,${f.z.toFixed(1)}px) rotateZ(${f.r.toFixed(1)}deg) rotateX(${f.rx.toFixed(1)}deg) rotateY(${f.ry.toFixed(1)}deg)`;
      if (crumbleRect.top + f.cy + f.y > G.H + 60) { f.live = false; f.node.style.visibility = 'hidden'; }
    });
    if (crackSvg && crumbleT > 0.2) { crackSvg.remove(); crackSvg = null; }
  }

  function crumbleSeal() {
    const seal = document.getElementById('seal');
    const r = seal.getBoundingClientRect();
    crumbleRect = r;
    const { svg } = buildFrags(r);
    crackSvg = svg;
    seal.style.visibility = 'hidden';
    crumbleT = 0;
  }

  /* ---------------- פתיחה ---------------- */
  function open() {
    if (opened) return;
    opened = true;
    const env = document.getElementById('envelope');
    const seal = document.getElementById('seal');
    const hint = document.getElementById('sealHint');
    hint.style.opacity = getComputedStyle(hint).opacity; hint.style.animation = 'none';
    gsap.set(seal, { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 1 });
    document.dispatchEvent(new CustomEvent('envelope:opening'));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.to(env, { opacity: 0, duration: 0.6, onComplete: finish });
      return;
    }
    const F = G.flaps, list = Object.values(F);
    // מנוע פיזיקלי: קפיץ מרוסן בין ה"יד" (h) לבסיס הכנף (a)
    const K = 150, Cd = 2 * Math.sqrt(K) * 0.52;
    let last = performance.now(), done = false;
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
      for (let i = 0; i < steps; i++) list.forEach(f => { const acc = K * (f.h - f.a) - Cd * f.v; f.v += acc * h; f.a += f.v * h; });
      list.forEach(renderFlap);
      stepFrags(dt);
      if (done) gsap.ticker.remove(tick);
    };
    gsap.ticker.add(tick);

    gsap.timeline({ onComplete() { done = true; finish(); } })
      .to(hint, { autoAlpha: 0, duration: 0.25 }, 0)
      // אגודל לוחץ על השעווה, היא נכנעת מעט — ואז נסדקת
      .to(seal, { scale: 0.972, duration: 0.09, ease: 'power2.in' }, 0)
      .add(() => { try { navigator.vibrate && navigator.vibrate([18, 30, 12]); } catch (e) {} window.WeddingAudio && WeddingAudio.waxBreak(); crumbleSeal(); }, 0.09)
      // הרקע מתחת לכנפיים שקוף: ההזמנה מוכנה מאחור ונחשפת דרך הפתחים
      .add(() => { env.style.background = 'transparent'; }, 0.5)
      // הכנף העליונה: קילוף קטן נגד ההדבקה, רגע של התנגדות, ופתיחה מלאה
      .to(F.top, { h: 16, duration: 0.3, ease: 'power2.out' }, 0.55)
      .to(F.top, { h: 182, duration: 1.15, ease: 'power2.inOut' }, 0.85)
      // הכנף התחתונה (מעל הצדדיות במעטפה אמיתית)
      .to(F.bottom, { h: 10, duration: 0.25, ease: 'power2.out' }, 1.3)
      .to(F.bottom, { h: 181, duration: 1.05, ease: 'power2.inOut' }, 1.48)
      // הצדדיות
      .to(F.left, { h: 181, duration: 1.0, ease: 'power2.inOut' }, 1.74)
      .to(F.right, { h: 181, duration: 1.0, ease: 'power2.inOut' }, 1.82)
      .add(() => { env.style.pointerEvents = 'none'; document.body.classList.remove('is-locked'); }, 1.82)
      .to({}, { duration: 0.55 }, 2.82);
  }

  function finish() {
    const env = document.getElementById('envelope');
    env && env.remove();
    frags.length = 0;
    document.body.classList.remove('is-locked');
    document.dispatchEvent(new CustomEvent('envelope:opened'));
  }

  function init() {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    build();
    const env = document.getElementById('envelope');
    env.addEventListener('click', () => { window.WeddingAudio && WeddingAudio.unlock(); open(); });
    env.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    env.addEventListener('wheel', e => { e.preventDefault(); if (e.deltaY > 4) open(); }, { passive: false });
    let ty = null;
    env.addEventListener('touchstart', e => { ty = e.touches[0].clientY; window.WeddingAudio && WeddingAudio.unlock(); }, { passive: true });
    env.addEventListener('touchmove', e => { e.preventDefault(); if (ty !== null && ty - e.touches[0].clientY > 18) open(); }, { passive: false });
    addEventListener('resize', () => { if (!opened) build(); });
    if (/[?&]open=1/.test(location.search)) setTimeout(open, 300);
  }

  window.Envelope = { open };
  document.addEventListener('DOMContentLoaded', init);
})();
