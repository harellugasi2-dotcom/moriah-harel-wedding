/* =====================================================================
   gypsophila.js — ענני גיבסניות על Canvas עם פיזיקת אינרציה ורוח
   - מהירות הגלילה (scrollVelocity) ותנועת המגע/עכבר דוחפות את הפרחים
   - כשהתנועה נעצרת הם ממשיכים לרחף באותו כיוון ומאטים בהדרגה ברוח רכה
   - רוב הפרחים בשוליים, כדי לא להפריע לקריאה
   ===================================================================== */
(function () {
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  let canvas, ctx, W, H, sprites = [], flowers = [];
  let lastScroll = 0, scrollV = 0;
  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, t: 0 };
  let visible = 0; // שקיפות כללית (נדלק אחרי פתיחת המעטפה)

  function rand(a, b) { return a + Math.random() * (b - a); }

  // ---------- ספרייטים מתמונת הגיבסניות (חד + מטושטש לעומק) ----------
  function makeSprite(img, px, blurPx, flip) {
    const ratio = img.height / img.width;
    const c = document.createElement('canvas');
    c.width = Math.round(px * DPR); c.height = Math.round(px * ratio * DPR);
    const g = c.getContext('2d');
    if (blurPx) g.filter = `blur(${blurPx * DPR}px)`;
    if (flip) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(img, 0, 0, c.width, c.height);
    c.ratio = ratio;
    return c;
  }

  // צל רך של הענף (צללית חומה-חמימה מטושטשת) — מוטל על הנייר לפי כיוון האלומה
  function makeShadow(img, px, flip) {
    const c = makeSprite(img, px, 5, flip);
    const g = c.getContext('2d');
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgb(84,80,74)'; g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // הגיבסניות מוגבלות לשוליים הצרים (8.5% בטלפון, 11% במחשב) מכל צד — אזור הטקסט נשאר נקי לגמרי
  const BAND = innerWidth < 700 ? 0.085 : 0.11;
  let mask = null, n = 0;
  function edgeX(f) {
    if (f.side == null) f.side = (n++) % 2;   // לסירוגין: ימין, שמאל
    const d = Math.pow(Math.random(), 1.4) * W * BAND * 0.55;
    return f.side ? W - d : d;
  }
  function keepInBand(f) {
    const lim = W * BAND * 0.55;
    if (f.side) { if (f.x < W - lim) { f.x = W - lim; f.vx = Math.abs(f.vx) * 0.3; } if (f.x > W + f.size * 0.35) f.x = W + f.size * 0.35; }
    else { if (f.x > lim) { f.x = lim; f.vx = -Math.abs(f.vx) * 0.3; } if (f.x < -f.size * 0.35) f.x = -f.size * 0.35; }
  }

  function spawn(f, initial, k, count) {
    f.depth = rand(0.35, 1);                     // עומק: קרוב = גדול, מהיר וחד
    f.size = (W < 700 ? 92 : 140) * (0.55 + f.depth * 0.75);
    f.sprite = sprites[Math.floor(Math.random() * sprites.length)][f.depth < 0.55 ? 1 : 0];
    f.x = edgeX(f);
    f.y = initial ? (k + rand(0.25, 0.75)) / count * H : (f.vy < 0 ? H + f.size : -f.size);
    f.vx = rand(-0.1, 0.1); f.vy = f.vy || 0;
    f.rot = rand(-0.9, 0.9); f.vr = 0;
    f.phase = rand(0, Math.PI * 2);
    f.alpha = rand(0.6, 0.95) * (0.55 + f.depth * 0.45);
  }

  function resize() {
    W = innerWidth; H = Math.max(innerHeight, document.documentElement.clientHeight);
    canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // מסכה רכה: מלא בשוליים, נמוג לאפס בגבול הרצועה
    const b = W * BAND;
    mask = ctx.createLinearGradient(0, 0, W, 0);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop((b * 0.5) / W, 'rgba(0,0,0,1)');
    mask.addColorStop(b / W, 'rgba(0,0,0,0)');
    mask.addColorStop(1 - b / W, 'rgba(0,0,0,0)');
    mask.addColorStop(1 - (b * 0.5) / W, 'rgba(0,0,0,1)');
    mask.addColorStop(1, 'rgba(0,0,0,1)');
  }

  function init() {
    canvas = document.getElementById('gypsCanvas');
    ctx = canvas.getContext('2d');
    resize();
    // ענפי גיבסניות מצולמים (שני ענפים שונים, כל אחד גם בהיפוך) — חד וקרוב, ומטושטש ורחוק
    const srcs = ['assets/img/gyps-pearl-1.webp', 'assets/img/gyps-pearl-2.webp'];
    let loaded = 0;
    srcs.forEach(src => {
      const img = new Image();
      img.onload = () => {
        for (let i = 0; i < 2; i++) { const sh = makeShadow(img, 160, i); sprites.push([makeSprite(img, 300, 0, i), makeSprite(img, 220, 2.2, i)].map(sp => (sp.shadow = sh, sp))); }
        if (++loaded === srcs.length) {
          const count = W < 700 ? 3 : 5;               // ענפים בודדים בלבד, כמו נגיעה על הנייר
          for (let k = 0; k < count; k++) { const f = {}; spawn(f, true, k, count); flowers.push(f); }
        }
      };
      img.src = src;
    });
    lastScroll = scrollY;
    addEventListener('resize', resize);
    addEventListener('pointermove', onPointer, { passive: true });
    addEventListener('touchmove', e => { const t = e.touches[0]; t && onPointer({ clientX: t.clientX, clientY: t.clientY }); }, { passive: true });
    gsap.ticker.add(tick);
  }

  function onPointer(e) {
    const now = performance.now();
    const dt = Math.max(16, now - pointer.t);
    if (pointer.t) {
      pointer.vx = (e.clientX - pointer.x) / dt * 16;
      pointer.vy = (e.clientY - pointer.y) / dt * 16;
    }
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
  }

  // דחיפה חיצונית (למשל בפתיחת המעטפה)
  function gust(vx, vy) { flowers.forEach(f => { f.vx += vx * f.depth * rand(0.6, 1.2); f.vy += vy * f.depth * rand(0.6, 1.2); }); }

  function tick(time, deltaMs) {
    const dt = Math.min(deltaMs || 16, 50) / 16.67;
    // מהירות גלילה מוחלקת (פיקסלים לפריים)
    const sy = scrollY;
    const raw = (sy - lastScroll) / dt;
    lastScroll = sy;
    scrollV += (raw - scrollV) * 0.35;

    pointer.vx *= 0.9; pointer.vy *= 0.9;
    const t = time; // שניות
    ctx.clearRect(0, 0, W, H);
    if (visible <= 0.001) return;

    const shX = (0.5 - ((window.Light && Light.x) || 0.5)) * 34;
    for (const f of flowers) {
      // הגלילה מזיזה את הפרחים יחד עם התוכן (למעלה כשגוללים למטה)
      f.vy += -scrollV * 0.045 * f.depth * dt;
      // מגע/עכבר — משיכה עדינה בכיוון התנועה בקרבת האצבע
      const dx = f.x - pointer.x, dy = f.y - pointer.y;
      const d2 = dx * dx + dy * dy, R = 170;
      if (d2 < R * R) {
        const k = (1 - Math.sqrt(d2) / R) * 0.05 * f.depth;
        f.vx += pointer.vx * k * dt; f.vy += pointer.vy * k * dt;
        f.vr += pointer.vx * k * 0.004;
      }
      // רוח רכה
      f.vx += Math.sin(t * 0.35 + f.phase) * 0.006 * dt;
      f.vy += Math.cos(t * 0.27 + f.phase * 1.3) * 0.004 * dt - 0.002 * dt;
      // חיכוך אוויר — אינרציה שמאטה בהדרגה
      const damp = Math.pow(0.965, dt);
      f.vx *= damp; f.vy *= damp; f.vr *= Math.pow(0.95, dt);
      // הגבלת מהירות
      f.vy = Math.max(-26, Math.min(26, f.vy)); f.vx = Math.max(-8, Math.min(8, f.vx));
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.rot += (f.vr + f.vx * 0.002 + Math.sin(t * 0.5 + f.phase) * 0.0012) * dt;

      if (f.y < -f.size * 1.2 || f.y > H + f.size * 1.2) { spawn(f, false); }
      keepInBand(f);

      const s = f.size;
      // הצל: רחוק יותר מהנייר = מוסט ורך יותר
      if (f.sprite.shadow) {
        ctx.save();
        ctx.globalAlpha = f.alpha * visible * 0.2;
        ctx.translate(f.x + shX * f.depth, f.y + 10 + 12 * f.depth);
        ctx.rotate(f.rot);
        ctx.drawImage(f.sprite.shadow, -s / 2, -s * f.sprite.ratio / 2, s, s * f.sprite.ratio);
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = f.alpha * visible;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.drawImage(f.sprite, -s / 2, -s * f.sprite.ratio / 2, s, s * f.sprite.ratio);
      ctx.restore();
    }
    // חיתוך רך: שום ענף לא נכנס לאזור הטקסט
    if (mask) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = mask; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  window.Gyps = {
    init, gust,
    set visible(v) { visible = v; }, get visible() { return visible; },
    get scrollVelocity() { return scrollV; },
  };
  document.addEventListener('DOMContentLoaded', init);
})();
