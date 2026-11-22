/* =====================================================================
   light.js — אלומת אור עליונה + פיצול לשלוש קרניים
   כל הקרניים הן אלמנטים מטושטשים קבועים שזזים רק דרך transform,
   כך שהדפדפן מרכיב אותם על ה-GPU בלי לצייר מחדש — חלק גם ב-120Hz.
   מקור האלומה תמיד בקצה העליון של המסך; רק המיקום האופקי זז.
   ===================================================================== */
(function () {
  const Light = {
    x: 0.2,          // 0 = שמאל … 1 = ימין
    intensity: 0,    // נדלקת אחרי פתיחת המעטפה
    split: 0,        // 0 = אלומה אחת, 1 = שלוש קרניים
    targets: [],     // [{x, y, w}] מרכזי הכפתורים במסך
  };
  const root = document.documentElement;
  let layer, main, splits = [], W = innerWidth, H = innerHeight, bw = 1;
  const splitW = [0, 0, 0];
  let lastLx = -1, lastSh = '', lastMain = '', lastMainOp = '';

  function build() {
    layer = document.getElementById('lightLayer');
    main = document.createElement('div'); main.className = 'beam beam-main'; layer.appendChild(main);
    for (let i = 0; i < 3; i++) { const s = document.createElement('div'); s.className = 'beam beam-split'; layer.appendChild(s); splits.push(s); }
    resize();
  }
  function resize() { W = innerWidth; H = Math.max(innerHeight, document.documentElement.clientHeight); if (main) bw = main.offsetWidth || 1; }

  function render() {
    if (!layer) return;
    const I = Light.intensity, s = Light.split;
    // אלומה ראשית: נוטה מעט למרכז
    const ox = Light.x * W;
    const t = `translate3d(${(ox - bw / 2).toFixed(1)}px,0,0) skewX(${((0.5 - Light.x) * 14).toFixed(2)}deg)`;
    if (t !== lastMain) { main.style.transform = t; lastMain = t; }
    const mo = (I * (1 - s)).toFixed(3);
    if (mo !== lastMainOp) { main.style.opacity = mo; lastMainOp = mo; }

    // שלוש קרניים מאותה נקודת מוצא אל הכפתורים
    if (s > 0.002 && Light.targets.length === 3) {
      Light.targets.forEach((tg, i) => {
        const o = ox + (i - 1) * Math.min(W * 0.05, 36) * s;
        const dx = tg.x - o, dy = tg.y + 10;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(-dx, dy) * 180 / Math.PI;
        const el = splits[i];
        const w = Math.round(tg.w * 1.35);
        if (w !== splitW[i]) { el.style.width = w + 'px'; splitW[i] = w; }
        el.style.transform = `translate3d(${(o - tg.w * 0.675).toFixed(1)}px,0,0) rotate(${ang.toFixed(2)}deg) scaleY(${(len / 100).toFixed(3)})`;
        el.style.opacity = (I * s).toFixed(3);
      });
    } else if (splits[0].style.opacity !== '0') splits.forEach(el => { el.style.opacity = '0'; });

    // משתני תאורה ל-CSS — מעודכנים רק כשיש שינוי מורגש, כדי לא לחשב מחדש את כל הדף בכל פריים
    const q = Math.round(Light.x * 100) / 100;
    if (q !== lastLx) {
      lastLx = q;
      root.style.setProperty('--lx', q.toFixed(2));
      const sh = ((q - 0.5) * 3).toFixed(1) + 'px';
      if (sh !== lastSh) { root.style.setProperty('--sh-x', sh); lastSh = sh; }
    }
  }

  Light.render = render;
  window.Light = Light;
  document.addEventListener('DOMContentLoaded', () => {
    build();
    addEventListener('resize', resize);
    gsap.ticker.add(render);
  });
})();
