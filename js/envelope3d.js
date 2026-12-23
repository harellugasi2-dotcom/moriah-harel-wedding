/* =====================================================================
   envelope3d.js — מעטפת הפתיחה (WebGL / three.js)
   מעטפת נייר פנינה מונחת על משטח, סגורה בחותם זהב. בלחיצה או בגלילה:
   1. החותם נלחץ ומשתחרר, והכנף מתקלפת כשהנייר מתעקל (קשת אמיתית, לא ציר קשיח)
   2. נחשפת בטנת זהב עם דוגמת עלי דפנה, והאור נע עליה
   3. ההזמנה נשלפת מתוך הכיס, המעטפה יורדת, והכרטיס מתקרב
   4. הכרטיס נוחת בדיוק על דף האתר: הוא מצויר מתוך הדף עצמו, ולכן המעבר רציף
   יחידה אחת בסצנה = פיקסל אחד במסך (במישור z=0). כל התנוחה נגזרת מ-S,
   ו-gsap רק מזיז את הערכים, כך שכל רגע באנימציה ניתן לשחזור.
   ===================================================================== */
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';

const IMG = 'assets/img/';
const PAPER = '#F1F0ED', TABLE = '#D9D6CF';
const $ = id => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const env = $('envelope'), hint = $('sealHint');
const gsap = window.gsap;

// flap: 0 סגורה … 1 פתוחה · curl: כמה הקצה מקדים את הבסיס · slide: שליפה · out: המעבר לדף
const S = { press: 0, flap: 0, curl: 0, slide: 0, out: 0, tiltX: 0, tiltY: 0 };
let opened = false, done = false, wanted = false, R = null, tl = null;

const load = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = IMG + src; });
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d')]; }

/* ---------------- ציור הטקסטורות ---------------- */
// טשטוש דרך shadowBlur ולא דרך ctx.filter, שאינו נתמך בספארי: הצורה מצוירת מחוץ לקנבס ורק הצל שלה נכנס אליו
function blurred(g, px, color, paint) {
  const far = 10000, m = g.getTransform();
  g.save(); g.shadowColor = color; g.shadowBlur = px * 2; g.shadowOffsetX = far; g.shadowOffsetY = 0;
  g.setTransform(m.a, m.b, m.c, m.d, m.e - far, m.f); paint(g); g.restore();
}
function paperFill(g, w, h, paper, size) {
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  if (paper) { const [t, q] = canvas(size, size); q.drawImage(paper, 0, 0, t.width, t.height); g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, w, h); }
}
// שוליים מובלטים של כנף: שני קווים ושורת חרוזים ביניהם. pts = קו השפה, side = לאיזה צד נכנסים
function rail(g, pts, side, k) {
  const off = o => pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [p[0] - dy / l * o * side, p[1] + dx / l * o * side];
  });
  const stroke = (o, dx, dy, w, c, dash) => {
    g.save(); g.translate(dx * k, dy * k); g.beginPath(); off(o * k).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.lineJoin = 'round'; g.lineCap = dash ? 'round' : 'butt'; g.setLineDash(dash ? [0.01, dash * k] : []); g.lineWidth = w * k; g.strokeStyle = c; g.stroke(); g.restore();
  };
  [7, 19].forEach(o => { stroke(o, .7, .9, 1.2, 'rgba(84,79,72,.36)'); stroke(o, -.3, -.4, 1.3, '#fff'); });
  stroke(13, .8, 1.1, 5, 'rgba(84,79,72,.36)', 6.8); stroke(13, 0, 0, 4.8, '#F2F1EE', 6.8); stroke(13, -.6, -.8, 2.3, '#fff', 6.8);
}
const tex = (c, aniso) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };

// הכרטיס מצויר מתוך הדף: מסגרת, עיטורים וטקסט, באותם מקומות בדיוק (השמות נחשפים אחר כך בדף)
function drawCard(cw, ch, x0, k, paper, art) {
  const [c, g] = canvas(cw * k, ch * k);
  g.scale(k, k); paperFill(g, cw, ch, paper, 540);
  const f = document.querySelector('.lx-frame');
  if (f) {
    const r = f.getBoundingClientRect(), x = r.left - x0, y = r.top, w = r.width;
    const th = w * 414 / 1080, mh = w * 139 / 1080;
    if (art.top) g.drawImage(art.top, x, y, w, th);
    if (art.mid) {
      const mid = f.querySelector('.f-mid').getBoundingClientRect(), n = Math.max(1, Math.round(mid.height / mh)), h = mid.height / n;
      for (let i = 0; i < n && mid.top + i * h < ch; i++) g.drawImage(art.mid, x, mid.top + i * h, w, h);
    }
  }
  // השמות מוטבעים בנייר ללא צבע; הזהב נחשף אחר כך בדף עצמו
  g.globalAlpha = .16;
  document.querySelectorAll('.names img').forEach(im => {
    const b = (im.closest('.nm') || im).getBoundingClientRect(); if (im.naturalWidth) g.drawImage(im, b.left - x0, b.top, b.width, b.height);
  });
  g.globalAlpha = 1;
  const walk = document.createTreeWalker($('inviteText'), NodeFilter.SHOW_TEXT);
  g.direction = 'rtl'; g.textAlign = 'center';
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim()) continue;
    const cs = getComputedStyle(n.parentElement), rg = document.createRange();
    // פיצול לשורות לפי מיקום המילים בפועל
    const lines = []; const re = /\S+/g;
    for (let m; (m = re.exec(n.data));) {
      rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      const b = rg.getBoundingClientRect(), L = lines[lines.length - 1];
      if (L && Math.abs(L.t - b.top) < 4) { L.s += ' ' + m[0]; L.l = Math.min(L.l, b.left); L.r = Math.max(L.r, b.right); }
      else lines.push({ s: m[0], t: b.top, b: b.bottom, l: b.left, r: b.right });
    }
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color;
    if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    lines.forEach(L => {
      const m = g.measureText(L.s), a = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * .8, d = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * .2;
      g.save(); g.translate((L.l + L.r) / 2 - x0, L.t + (L.b - L.t - a - d) / 2 + a);
      if (!('letterSpacing' in g) && m.width) g.scale((L.r - L.l) / m.width, 1);
      g.fillText(L.s, 0, 0); g.restore();
    });
  }
  return c;
}

/* ---------------- בניית הסצנה ---------------- */
async function build() {
  const cv = $('envCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  const phone = innerWidth < 700, dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.localClippingEnabled = true;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const [paper, top, mid, bow, laurel, seal, drop, gyps] = await Promise.all(['lx-paper.webp', 'lx-frame-top.webp', 'lx-frame-mid.webp', 'lx-bow.webp', 'lx-laurel.webp', 'lx-seal.webp', 'lx-drop.webp', 'gyps-pearl-1.webp'].map(load));
  if (document.fonts) await document.fonts.ready;

  const W = innerWidth, H = env.clientHeight || innerHeight;
  renderer.setSize(W, H, false);
  const D = Math.max(1500, H * 2);
  const cam = new THREE.PerspectiveCamera(2 * Math.atan(H / 2 / D) * 180 / Math.PI, W / H, 100, D + 900);
  cam.position.z = D;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); const room = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();

  // מידות: הכרטיס הוא ראש הדף עצמו, והמעטפה נגזרת ממנו
  const cardW = Math.min(W, 554), cardH = H, ratio = Math.min(1.44, H / cardW);
  const EW = Math.min(W * .82, H * (phone ? .66 : .74) / ratio), EH = EW * ratio, cs = EW * .93 / cardW;
  const FL = EH * .56, k = Math.min(dpr * 1.25, 2.5);
  const OS = Math.min(.86, (H - 40) / (EH + FL + EW * .37 * .5));   // קנה המידה כשהכנף פתוחה: הכול נשאר בתוך המסך

  /* אור: מפתח מלמעלה-משמאל עם צל, ומילוי רך. יחד הם נותנים לנייר ישר בדיוק את צבעו */
  const LD = new THREE.Vector3(-.42, .62, 1).normalize();
  const key = new THREE.DirectionalLight(0xffffff, 1), amb = new THREE.AmbientLight(0xffffff, 1);
  key.position.copy(LD).multiplyScalar(1400); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -.0006; key.shadow.normalBias = 1.2;
  const sc = key.shadow.camera, span = Math.max(EH * 1.35, EW * 1.3); sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 100; sc.far = 3200;
  scene.add(key, key.target, amb);

  const mat = (o) => new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, ...o });

  /* המשטח */
  const [tc, tg] = canvas(1024, 1024); tg.fillStyle = '#fff'; tg.fillRect(0, 0, 1024, 1024);
  const gr = tg.createRadialGradient(430, 380, 120, 512, 512, 760); gr.addColorStop(0, 'rgba(120,112,98,0)'); gr.addColorStop(1, 'rgba(120,112,98,.34)'); tg.fillStyle = gr; tg.fillRect(0, 0, 1024, 1024);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.7, H * 1.7), mat({ map: tex(tc, aniso), color: TABLE }));
  table.position.z = -26; table.receiveShadow = true; scene.add(table);

  const G = new THREE.Group(); scene.add(G);
  const X = x => x + EW / 2, Y = y => EH / 2 - y;                // מקואורדינטות הסצנה לקנבס
  const uvPlanar = geo => { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + EW / 2) / EW, (p.getY(i) + EH / 2) / EH); return geo; };

  /* בטנת תחרה: רשת חלת דבש בגוון קרמל, ועליה פרחי נייר-תחרה גדולים בשנהב, מובלטים בצל רך */
  function liner(w, h) {
    const [c, g] = canvas(w * k, h * k); g.scale(k, k);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, '#D6BF9A'); l.addColorStop(.55, '#C9AE85'); l.addColorStop(1, '#B99A6E'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    // רשת משושים עדינה
    const hs = Math.max(3.2, EW * .0105), hx = hs * Math.sqrt(3);
    const net = (dx, dy, col, lw) => {
      g.beginPath();
      for (let r = 0, y = -hs; y < h + hs * 2; y += hs * 1.5, r++) for (let x = (r & 1) ? hx / 2 : 0; x < w + hx; x += hx) {
        for (let i = 0; i < 6; i++) { const t = Math.PI / 6 + i * Math.PI / 3, px = x + dx + Math.cos(t) * hs, py = y + dy + Math.sin(t) * hs; i ? g.lineTo(px, py) : g.moveTo(px, py); }
        g.closePath();
      }
      g.lineWidth = lw; g.strokeStyle = col; g.stroke();
    };
    net(.45, .6, 'rgba(92,66,30,.35)', hs * .2); net(0, 0, 'rgba(250,243,228,.72)', hs * .17);
    // פרח תחרה: טבעות עלי כותרת, לב עם קרניים וטבעת נקודות, ועלים סביבו
    const ivory = '#F3ECDD', line = 'rgba(150,122,80,.55)';
    function petal(x, y, ang, len, wid) {
      g.save(); g.translate(x, y); g.rotate(ang); g.beginPath();
      g.moveTo(0, 0); g.bezierCurveTo(wid * .9, -len * .15, wid * 1.25, -len * 1.02, 0, -len); g.bezierCurveTo(-wid * 1.25, -len * 1.02, -wid * .9, -len * .15, 0, 0);
      g.restore();
    }
    function leaf(x, y, ang, len) {
      g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * .32, -len * .5, 0, -len); g.quadraticCurveTo(-len * .32, -len * .5, 0, 0);
      g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -len * .05); g.lineTo(0, -len * .9);
      for (let i = 1; i < 5; i++) { const yy = -len * i / 5.2; g.moveTo(0, yy); g.lineTo(len * .16, yy - len * .1); g.moveTo(0, yy); g.lineTo(-len * .16, yy - len * .1); }
      g.stroke(); g.restore();
    }
    function flower(x, y, r, rot, n, paint) {
      g.lineWidth = Math.max(.6, r * .022); g.strokeStyle = line; g.fillStyle = ivory;
      for (let i = 0; i < 3; i++) leaf(x, y, rot + i * 2.1 + .5, r * 1.55);
      for (const [rr, ww, off] of [[r, r * .34, 0], [r * .8, r * .3, .5], [r * .6, r * .24, 0], [r * .42, r * .18, .5]]) for (let i = 0; i < n; i++) {
        petal(x, y, rot + (i + off) * Math.PI * 2 / n, rr, ww); g.fill(); g.stroke();
        if (paint && rr === r) { g.save(); g.beginPath(); const t = rot + (i + off) * Math.PI * 2 / n; g.moveTo(x + Math.sin(t) * r * .5, y - Math.cos(t) * r * .5); g.lineTo(x + Math.sin(t) * r * .9, y - Math.cos(t) * r * .9); g.stroke(); g.restore(); }
      }
      g.beginPath(); g.arc(x, y, r * .26, 0, 7); g.fill(); g.stroke();
      if (!paint) return;
      g.beginPath(); for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; g.moveTo(x + Math.cos(t) * r * .05, y + Math.sin(t) * r * .05); g.lineTo(x + Math.cos(t) * r * .22, y + Math.sin(t) * r * .22); } g.stroke();
      g.fillStyle = line; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(t) * r * .3, y + Math.sin(t) * r * .3, r * .018, 0, 7); g.fill(); }
      g.fillStyle = ivory;
    }
    const R0 = EW * .12, pts = [];
    for (let j = 0, y = -R0 * .3; y < h + R0; y += R0 * 2.05, j++) for (let x = (j & 1 ? R0 * 1.15 : -R0 * .1); x < w + R0; x += R0 * 2.5)
      pts.push([x + (rnd() - .5) * R0 * .5, y + (rnd() - .5) * R0 * .5, R0 * (.72 + rnd() * .38), rnd() * 6.28, 9 + Math.floor(rnd() * 3)]);
    // צל: הנייר מורם מעט מעל הרשת
    blurred(g, 3.5 * k, 'rgba(70,48,18,.5)', q => { q.save(); q.translate(1.6, 2.4); pts.forEach(p => flower(...p, false)); q.restore(); });
    pts.forEach(p => flower(...p, true));
    // אור רך מלמעלה-משמאל
    const sh = g.createLinearGradient(0, 0, w, h); sh.addColorStop(0, 'rgba(255,250,236,.14)'); sh.addColorStop(1, 'rgba(60,40,12,.12)'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
    return [c, g];
  }
  const goldMat = (t, side) => new THREE.MeshStandardMaterial({ map: t, metalness: .06, roughness: .78, envMap: room, envMapIntensity: .25, side: side || THREE.FrontSide });

  /* גב המעטפה ופנים הכיס */
  const back = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), mat({ color: PAPER })); back.position.z = -9.5; back.castShadow = back.receiveShadow = true; G.add(back);
  const [ic, ig] = liner(EW, EH); const ao = ig.createLinearGradient(0, 0, 0, EH * .5); ao.addColorStop(0, 'rgba(60,40,8,.08)'); ao.addColorStop(1, 'rgba(50,32,6,.45)'); ig.fillStyle = ao; ig.fillRect(0, 0, EW, EH);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(EW - 6, EH - 6), goldMat(tex(ic, aniso))); inner.position.z = -8; inner.receiveShadow = true; G.add(inner);

  /* חזית הכיס: שתי כנפיים צדדיות ועליהן הכנף התחתונה */
  const apex = -EH * .02, notch = EH * .02;
  const [fc, fg] = canvas(EW * k, EH * k); fg.scale(k, k); paperFill(fg, EW, EH, paper, 420);
  const bl = [[0, EH], [EW / 2, Y(apex)], [EW, EH]];
  const softEdge = (pts, blur, w, a) => blurred(fg, blur * k, `rgba(62,56,46,${a})`, g => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.lineWidth = w; g.strokeStyle = '#000'; g.stroke(); });
  softEdge(bl, 9, 22, .3); softEdge(bl, 2, 4, .34);
  fg.save(); fg.beginPath(); bl.forEach((p, i) => i ? fg.lineTo(...p) : fg.moveTo(...p)); fg.closePath(); fg.clip(); paperFill(fg, EW, EH, paper, 420);
  const lg = fg.createLinearGradient(0, EH / 2, 0, EH); lg.addColorStop(0, 'rgba(255,255,255,.35)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); fg.fillStyle = lg; fg.fillRect(0, 0, EW, EH);
  rail(fg, bl, 1, EW / 330);
  if (laurel) { const w = EW * .42; fg.drawImage(laurel, EW / 2 - w / 2, EH * .8, w, w * laurel.height / laurel.width); }
  fg.restore();
  const ps = new THREE.Shape(); ps.moveTo(-EW / 2, -EH / 2); ps.lineTo(EW / 2, -EH / 2); ps.lineTo(EW / 2, EH / 2); ps.quadraticCurveTo(EW * .06, notch + EH * .05, 0, notch - EH * .015); ps.quadraticCurveTo(-EW * .06, notch + EH * .05, -EW / 2, EH / 2); ps.closePath();
  const lip = [[0, 0]]; ps.getPoints(24).forEach(p => { if (p.y > -EH / 2 + 1) lip.push([X(p.x), Y(p.y)]); }); lip.shift();
  const lipPath = g => { g.beginPath(); lip.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); };
  // שפת הכיס: קצה נייר בהיר, קו צל דק וקיפול עדין לאורכו
  fg.lineJoin = 'round'; lipPath(fg); fg.lineWidth = 9; fg.strokeStyle = 'rgba(96,88,74,.10)'; fg.stroke(); lipPath(fg); fg.lineWidth = 3; fg.strokeStyle = '#fff'; fg.stroke();
  // והצל הרך שהיא מטילה על מה שבתוך הכיס
  const [hc, hg] = canvas(EW * k, EH * k); hg.scale(k, k);
  [[12, 20, .34], [2.5, 5, .5]].forEach(([b, w, a]) => blurred(hg, b * k, `rgba(58,50,38,${a})`, g => { lipPath(g); g.lineWidth = w; g.strokeStyle = '#000'; g.stroke(); }));
  const lipSh = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), new THREE.MeshBasicMaterial({ map: tex(hc, 1), transparent: true, depthWrite: false })); lipSh.position.z = 1.5; G.add(lipSh);
  const front = new THREE.Mesh(uvPlanar(new THREE.ShapeGeometry(ps, 24)), mat({ map: tex(fc, aniso) })); front.position.z = 4; front.castShadow = front.receiveShadow = true; G.add(front);

  /* הכנף העליונה: רשת צפופה שמתעקלת לאורך קשת */
  const NU = 40, NV = 24, HW = EW / 2;
  const prof = u => Math.pow(1 - Math.pow(u, 1.22), .86);
  const fgeo = new THREE.PlaneGeometry(1, 1, NV, NU), fp = fgeo.attributes.position, fuv = fgeo.attributes.uv;
  for (let j = 0, i = 0; j <= NU; j++) for (let v = 0; v <= NV; v++, i++) { const u = j / NU; fuv.setXY(i, .5 + (v / NV - .5) * prof(u), 1 - u); }
  const edge = []; for (let j = 0; j <= 60; j++) edge.push([EW / 2 - HW * prof(j / 60), FL * j / 60]); for (let j = 60; j >= 0; j--) edge.push([EW / 2 + HW * prof(j / 60), FL * j / 60]);
  const [oc, og] = canvas(EW * k, FL * k); og.scale(k, k); paperFill(og, EW, FL, paper, 420);
  rail(og, edge, -1, EW / 330);
  if (bow) { const w = EW * .44; og.drawImage(bow, EW / 2 - w / 2, FL * .13, w, w * bow.height / bow.width); }
  const [nc, ng] = liner(EW, FL);                                 // פנים הכנף: בטנה עם שוליים של נייר
  ng.lineJoin = 'round'; ng.beginPath(); edge.forEach((p, i) => i ? ng.lineTo(...p) : ng.moveTo(...p)); ng.lineWidth = EW * .062; ng.strokeStyle = PAPER; ng.stroke();
  const flapF = new THREE.Mesh(fgeo, mat({ map: tex(oc, aniso), side: THREE.FrontSide })), flapB = new THREE.Mesh(fgeo, goldMat(tex(nc, aniso), THREE.BackSide));
  flapF.castShadow = flapF.receiveShadow = true; flapF.material.shadowSide = THREE.DoubleSide; flapB.receiveShadow = false; flapF.frustumCulled = flapB.frustumCulled = false;
  const flap = new THREE.Group(); flap.position.set(0, EH / 2, 6); flap.add(flapF, flapB); G.add(flap);

  /* החותם: עובי אמיתי משכבות, נע יחד עם קצה הכנף */
  const sealG = new THREE.Group(), ss = EW * .37; flap.add(sealG);
  if (seal) {
    const st = new THREE.Texture(seal); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = aniso; st.needsUpdate = true;
    for (let i = 0; i < 9; i++) {
      const last = i === 8, m = new THREE.Mesh(new THREE.PlaneGeometry(ss, ss), mat({ map: st, alphaTest: .5, color: last ? '#ffffff' : '#B08A4A', roughness: .5, emissive: last ? '#000000' : '#4A3410', alphaToCoverage: !last, side: THREE.DoubleSide, transparent: last }));
      m.position.z = .6 + i * ss * .0072; m.scale.setScalar(last ? 1 : 1 - Math.abs(i - 4) * .0025); m.castShadow = i > 3; sealG.add(m);
    }
  }

  /* ההזמנה */
  const x0 = (W - cardW) / 2;
  const cardC = drawCard(cardW, cardH, x0, Math.min(dpr, 2), paper, { top, mid });
  const cardMat = mat({ map: tex(cardC, aniso) });
  // הכרטיס גבוה מהמעטפה, כגובה המסך: החלק שעוד לא נשלף נחתך בתחתית הכיס
  const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const card = new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, 3), [0, 1, 2, 3].map(() => mat({ color: '#E6E3DC' })).concat(cardMat, mat({ color: PAPER })));
  card.castShadow = card.receiveShadow = true; card.material.forEach(m => { m.clippingPlanes = [clip]; m.clipShadows = true; }); scene.add(card);

  /* צללית רכה של ענף גיפסנית שנופלת על הכול, כמו אור מחלון */
  let leaf = null;
  if (gyps) {
    const [lc, lq] = canvas(256, 256 * gyps.height / gyps.width + 60); blurred(lq, 3, '#4a4436', q => q.drawImage(gyps, 20, 30, 216, 216 * gyps.height / gyps.width));
    const s = Math.min(Math.max(W, H) * .62, W * 1.05); leaf = new THREE.Mesh(new THREE.PlaneGeometry(s, s * lc.height / lc.width), new THREE.MeshBasicMaterial({ map: tex(lc, 1), transparent: true, opacity: .13, depthTest: false, depthWrite: false }));
    leaf.renderOrder = 20; leaf.position.set(-W * .36, H * .3, 60); scene.add(leaf);
  }

  /* ---------------- תנוחה ---------------- */
  const cA = new THREE.Color(TABLE), cB = new THREE.Color(PAPER);
  function bend() {
    // הבסיס מסתובב סביב הקיפול; ההפרש בין הקצה לבסיס מתפזר לאורך הנייר כקשת
    const base = S.flap * Math.PI, c = S.curl;
    flap.position.z = lerp(6, -9, smooth(.45, .85, S.flap));      // פתוחה: הכנף נחה מאחורי ההזמנה
    let y = 0, z = 0, ys, zs, as; const ds = FL / NU, uS = .85;
    for (let j = 0, i = 0; j <= NU; j++) {
      const u = j / NU, a = clamp(base + c * smooth(0, .72, u), 0, Math.PI)   // מתחת לחותם הנייר ישר;
      if (j) { y -= Math.cos(a) * ds; z += Math.sin(a) * ds; }
      if (j === Math.round(uS * NU)) { ys = y; zs = z; as = a; }
      const w = HW * prof(u) * .998;
      for (let v = 0; v <= NV; v++, i++) fp.setXYZ(i, (v / NV - .5) * 2 * w, y, z);
    }
    fp.needsUpdate = true; fgeo.computeVertexNormals();
    sealG.position.set(0, ys, zs); sealG.rotation.x = -as; sealG.scale.setScalar(1 - S.press * .035);
  }
  function pose(time) {
    const o = S.out;
    const dir = lerp(.5, 0, smooth(.45, 1, o));
    key.intensity = Math.PI * dir / LD.z; amb.intensity = Math.PI * (1 - dir);
    // מקום לכנף הפתוחה: המעטפה יורדת ומתרחקת מעט. ביציאה היא ממשיכה לרדת אל מחוץ למסך
    const open = smooth(0, .6, S.flap);   // המעטפה מפנה מקום לכנף כבר בתחילת הפתיחה
    G.scale.setScalar(lerp(1, OS, open));
    const breathe = Math.sin(time * .9) * 1.6 * (1 - S.flap);
    const yOpen = Math.min(-EH * .2, H / 2 - 20 - OS * (EH / 2 + FL + ss * .3));
    G.position.set(0, lerp(H * .02, yOpen, open) - smooth(0, .62, o) * (H * .5 + EH * 1.2) + breathe, 0);
    G.rotation.x = S.tiltX * (1 - o); G.rotation.y = S.tiltY * (1 - o);
    bend();
    front.position.z = 4;
    // הכרטיס נמדד לפי קצהו העליון: בתוך הכיס הוא נע עם המעטפה; ביציאה הוא נשאר והמעטפה יורדת ממנו, ואז הוא מתקרב
    const gs = G.scale.x, tuck = EH * .468, half = cardH / 2;
    const pull = Math.min(EH * .62, (H / 2 - 18 - yOpen) / OS - tuck) * S.slide;
    const csz = lerp(cs * gs, 1, smooth(.4, 1, o)), topY = (o > 0 ? yOpen : G.position.y) + (tuck + pull) * gs;
    card.scale.setScalar(csz);
    card.position.set(0, lerp(topY, H / 2, smooth(.34, 1, o)) - half * csz, lerp(-3 * gs, -1.5, o));
    card.rotation.set(G.rotation.x, G.rotation.y, 0);
    clip.constant = -(G.position.y - EH / 2 * gs + 3);
    table.material.color.copy(cA).lerp(cB, smooth(.35, 1, o));
    if (leaf) { leaf.rotation.z = -.5 + Math.sin(time * .55) * .025; leaf.position.x = -W * .36 + Math.sin(time * .4) * 6; leaf.material.opacity = .13 * (1 - smooth(.2, .8, o)); }
  }
  const draw = time => { renderer.shadowMap.autoUpdate = opened; pose(time); renderer.render(scene, cam); };
  // חימום: קומפילציה והעלאת טקסטורות לפני שהאורח נוגע, כדי שהפתיחה לא תקפוץ
  renderer.compile(scene, cam); draw(0); renderer.shadowMap.needsUpdate = true; draw(0);
  return { draw, renderer, scene, W, H, sealY: H / 2 - (H * .02 + EH / 2 - FL * .86), ss, EB: H / 2 - H * .02 + EH / 2 };
}

/* ---------------- מצב מנוחה ---------------- */
function tick(time) { if (R && !done) R.draw(time); }
function onMove(e) {
  if (opened) return;
  gsap.to(S, { tiltY: (e.clientX / innerWidth - .5) * .16, tiltX: (e.clientY / innerHeight - .5) * .1, duration: .9, ease: 'power2.out', overwrite: 'auto' });
}
function placeHint() { hint.style.top = Math.min(R.EB + 26, R.H - 74) + 'px'; }

/* ---------------- פתיחה ---------------- */
function reveal() { document.dispatchEvent(new CustomEvent('envelope:opening')); document.body.classList.remove('is-locked'); env.style.pointerEvents = 'none'; }
function finish() {
  done = true; gsap.ticker.remove(tick); env.remove(); document.body.classList.remove('is-locked');
  if (R) { R.scene.traverse(o => { o.geometry && o.geometry.dispose(); [].concat(o.material || []).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); }); R.renderer.dispose(); R.renderer.forceContextLoss(); R = null; }
  document.dispatchEvent(new CustomEvent('envelope:opened'));
}
function timeline() {
  return gsap.timeline({ paused: true, onComplete: finish })
    .to(hint, { autoAlpha: 0, duration: .3 }, 0)
    .to(S, { tiltX: 0, tiltY: 0, duration: .5, ease: 'power2.out' }, 0)
    // לחיצה על החותם, ושחרור עם קילוף קטן
    .to(S, { press: 1, duration: .13, ease: 'power2.in' }, 0)
    .to(S, { press: 0, duration: .3, ease: 'power2.out' }, .13)
    .to(S, { curl: .62, duration: .55, ease: 'power2.out' }, .16)
    // הכנף נפתחת: הקצה מוביל, הבסיס עוקב, ובסוף הנייר מתיישר ונח
    .to(S, { flap: 1, duration: 1.75, ease: 'power2.inOut' }, .38)
    .to(S, { curl: 1.05, duration: .6, ease: 'sine.inOut' }, .7)
    .to(S, { curl: -.12, duration: .55, ease: 'sine.inOut' }, 1.3)
    .to(S, { curl: 0, duration: .4, ease: 'sine.out' }, 1.85)
    // ההזמנה נשלפת, ואז מתקרבת אל המסך
    .to(S, { slide: 1, duration: 1.15, ease: 'power2.inOut' }, 2.05)
    .to(S, { out: 1, duration: 1.9, ease: 'sine.inOut' }, 2.95)
    .add(reveal, 4.6)
    .to(env, { opacity: 0, duration: .5, ease: 'power1.inOut' }, 4.85);
}
function open() {
  if (opened) return;
  if (!Envelope.ready) { wanted = true; return; }        // נגעו לפני שהמעטפה נטענה: נפתחת מיד כשהיא מוכנה
  opened = true;
  if (!R || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reveal(); gsap.to(env, { opacity: 0, duration: .7, onComplete: finish }); return;
  }
  gsap.killTweensOf(S);
  try { navigator.vibrate && navigator.vibrate([14, 40, 8]); } catch (e) {}
  if (window.WeddingAudio) { WeddingAudio.waxBreak(); WeddingAudio.startMusic(); WeddingAudio.paper && WeddingAudio.paper(1.8, 1.0); }
  tl = timeline(); tl.play();
}

function bind() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  env.addEventListener('click', () => { window.WeddingAudio && WeddingAudio.unlock(); open(); });
  env.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  env.addEventListener('wheel', e => { e.preventDefault(); if (e.deltaY > 4) open(); }, { passive: false });
  let ty = null;
  env.addEventListener('touchstart', e => { ty = e.touches[0].clientY; window.WeddingAudio && WeddingAudio.unlock(); }, { passive: true });
  env.addEventListener('touchmove', e => { e.preventDefault(); if (ty !== null && ty - e.touches[0].clientY > 18) open(); }, { passive: false });
  env.addEventListener('pointermove', onMove);
}

window.Envelope = { open, ready: false, S, seek(t) { opened = true; tl = tl || timeline(); tl.pause(t); R && R.draw(t); } };
bind();
(async () => {
  try { R = await build(); placeHint(); gsap.ticker.add(tick); }
  catch (e) { console.warn('3D envelope unavailable, using a simple fade', e); R = null; env.classList.add('is-flat'); }
  env.classList.add('is-ready'); Envelope.ready = true;
  if (wanted) setTimeout(open, 500); else if (/[?&]open=1/.test(location.search)) setTimeout(open, 900);
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(async () => { if (opened || !R || innerWidth === R.W) return; const old = R; R = null; old.renderer.dispose(); try { R = await build(); placeHint(); } catch (e) { R = null; } }, 200); });
})();
