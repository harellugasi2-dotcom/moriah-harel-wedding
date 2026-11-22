/* =====================================================================
   sparkle.js — שובל עדין של אבקת זהב ונצנוצים סביב העכבר / האצבע
   שכבת Canvas עליונה עם pointer-events: none — לא חוסמת גלילה או לחיצות.
   ===================================================================== */
(function () {
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let canvas, ctx, W = 0, H = 0;
  const parts = [];
  const MAX = 160;
  let last = null;
  const GOLDS = [[232, 211, 150], [212, 182, 112], [200, 169, 98], [246, 232, 190], [180, 146, 72]];

  function resize() {
    W = innerWidth; H = Math.max(innerHeight, document.documentElement.clientHeight);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function emit(x, y, vx, vy, n) {
    for (let i = 0; i < n && parts.length < MAX; i++) {
      const star = Math.random() < 0.16;
      parts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: vx * 0.05 + (Math.random() - 0.5) * 0.6,
        vy: vy * 0.05 + (Math.random() - 0.5) * 0.6 + 0.15,
        r: star ? 2.2 + Math.random() * 2.6 : 0.6 + Math.random() * 1.5,
        star,
        life: 0,
        max: 55 + Math.random() * 60,       // פריימים (כשנייה עד שתיים)
        c: GOLDS[(Math.random() * GOLDS.length) | 0],
        rot: Math.random() * Math.PI,
        tw: Math.random() * Math.PI * 2,
      });
    }
  }

  function onMove(x, y) {
    const now = performance.now();
    if (last) {
      const dx = x - last.x, dy = y - last.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 3) return;
      const n = Math.min(5, 1 + Math.floor(dist / 14));
      emit(x, y, dx, dy, n);
    } else emit(x, y, 0, 0, 2);
    last = { x, y, t: now };
  }

  function drawStar(p, a) {
    const r = p.r * (0.7 + 0.3 * Math.sin(p.tw + p.life * 0.25));
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
    g.addColorStop(0, `rgba(255,250,232,${0.9 * a})`);
    g.addColorStop(1, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,248,225,${0.85 * a})`; ctx.lineWidth = 0.7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 2.6, 0); ctx.lineTo(r * 2.6, 0); ctx.moveTo(0, -r * 2.6); ctx.lineTo(0, r * 2.6); ctx.stroke();
    ctx.restore();
  }

  let dirty = false;
  function tick() {
    if (!parts.length) { if (dirty) { ctx.clearRect(0, 0, W, H); dirty = false; } return; }   // בלי חלקיקים — בלי עבודה
    ctx.clearRect(0, 0, W, H); dirty = true;
    const dt = gsap.ticker.deltaRatio();
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.vx *= Math.pow(0.97, dt); p.vy = p.vy * Math.pow(0.97, dt) + 0.012 * dt; // אבקה שוקעת לאט
      p.x += p.vx * dt; p.y += p.vy * dt;
      const k = p.life / p.max;
      const a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
      if (p.star) drawStar(p, a);
      else {
        ctx.fillStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${(0.85 * a).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function init() {
    if (reduce) return;
    canvas = document.getElementById('sparkleCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
    addEventListener('resize', resize);
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') onMove(e.clientX, e.clientY); }, { passive: true });
    addEventListener('touchstart', e => { const t = e.touches[0]; if (t) { last = null; onMove(t.clientX, t.clientY); } }, { passive: true });
    addEventListener('touchmove', e => { const t = e.touches[0]; if (t) onMove(t.clientX, t.clientY); }, { passive: true });
    addEventListener('touchend', () => { last = null; }, { passive: true });
    gsap.ticker.add(tick);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
