/* =====================================================================
   ring3d.js — טבעת יהלום תלת-ממדית אמיתית (WebGL / three.js)
   - טבעת זהב צהוב (חומר מתכתי פיזיקלי עם השתקפויות סטודיו)
   - יהלום בחיתוך עגול-מבריק (שבירת אור, IOR 2.42, פיזור צבעים)
   - תושבת קתדרלה עם 6 ציפורניים
   - תאורה בזמן אמת לפי אלומת האור, צל רך על הנייר, ונצנוצים
   הקנבס קטן וזז עם הטבעת (transform), כך שה-GPU מצייר רק את הנחוץ.
   scene.js קובע בכל פריים את התנוחה דרך Ring3D.render(pose).
   ===================================================================== */
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';

const BOX = 560;                    // גודל הקנבס (פיקסלים לוגיים)
const DPR = Math.min(window.devicePixelRatio || 1, matchMedia('(max-width: 700px)').matches ? 1.75 : 2);

function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function init() {
  if (!supported()) return;
  const canvas = document.getElementById('ring3d');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(DPR);
  renderer.setSize(BOX, BOX, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;

  const camera = new THREE.PerspectiveCamera(20, 1, 10, 20000);

  /* ---------- חומרים ---------- */
  const gold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E9C77F'), metalness: 1, roughness: 0.17,
    clearcoat: 0.35, clearcoatRoughness: 0.12, envMapIntensity: 1.25,
  });
  // היהלום: פאות מבריקות עם ניגוד משלהן, כדי שיבלוט גם על נייר פנינה בהיר (שקיפות מלאה נעלמת עליו)
  const diamondMat = new THREE.MeshPhysicalMaterial({
    metalness: 0.92, roughness: 0.03, envMapIntensity: 1.15, flatShading: true, vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color('#F2F5F8'),
    clearcoat: 1, clearcoatRoughness: 0,
  });

  /* ---------- גיאומטריה (רדיוס חיצוני = 1) ---------- */
  const ring = new THREE.Group();

  // פס הטבעת: חתך "comfort fit" מעוגל, מסובב סביב ציר
  const prof = [];
  const rc = 0.925, a = 0.075, b = 0.125, n = 3.2, N = 56;
  for (let i = 0; i <= N; i++) {
    const t = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    const x = rc + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (c > 0 ? 1 : 0.9);
    const y = b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    prof.push(new THREE.Vector2(x, y));
  }
  const bandGeo = new THREE.LatheGeometry(prof, 180);
  bandGeo.rotateX(Math.PI / 2);          // ציר הטבעת לכיוון המצלמה, היהלום למעלה (+Y)
  const band = new THREE.Mesh(bandGeo, gold);
  ring.add(band);

  // יהלום בחיתוך עגול: פביליון, חגורה, כתר, שולחן
  const g = 0.29;
  const dProf = [
    new THREE.Vector2(0.0001, -0.25),
    new THREE.Vector2(g, 0),
    new THREE.Vector2(g, 0.022),
    new THREE.Vector2(g * 0.78, 0.075),
    new THREE.Vector2(g * 0.56, 0.12),
    new THREE.Vector2(0.0001, 0.12),
  ];
  // כל טבעת קודקודים מוסטת בחצי צעד — פאות משולשות כמו בחיתוך בריליאנט
  function brilliant(prof, seg) {
    const P = (k, i) => { const a = (i + (k % 2) / 2) / seg * Math.PI * 2; return [Math.cos(a) * prof[k].x, prof[k].y, Math.sin(a) * prof[k].x]; };
    const v = [];
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) {
      const o = k % 2;
      const A = P(k, i), B = P(k, i + 1), C = P(k + 1, i + o), D = P(k + 1, i + 1), E = P(k + 1, i);
      if (o) v.push(...A, ...C, ...B, ...A, ...E, ...C); else v.push(...A, ...E, ...B, ...B, ...E, ...D);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    // לכל פאה בהירות משלה: כך האבן נוצצת ומנוגדת גם על רקע בהיר
    const c = [], tone = [1.25, 0.5, 0.95, 0.34, 1.15, 0.7, 0.42, 1.05];
    for (let t = 0; t < v.length / 9; t++) { const k = tone[(t * 5 + (t >> 3)) % 8]; for (let j = 0; j < 3; j++) c.push(k, k, k * 1.03); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const diamond = new THREE.Mesh(brilliant(dProf, 16), diamondMat);
  const headY = 1.30;
  diamond.position.y = headY;
  ring.add(diamond);

  // סל ותושבת
  const basket = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 12, 48), gold);
  basket.rotation.x = Math.PI / 2; basket.position.y = 1.08;
  ring.add(basket);
  const basket2 = basket.clone(); basket2.scale.setScalar(1.55); basket2.position.y = 1.2;
  ring.add(basket2);
  // קתדרלה: שני "כתפיים" שמחברים את הפס לתושבת
  [-1, 1].forEach(sd => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sd * 0.42, 0.9, 0), new THREE.Vector3(sd * 0.25, 1.02, 0), new THREE.Vector3(sd * 0.16, 1.1, 0),
    ]);
    ring.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.045, 10, false), gold));
  });
  // 6 ציפורניים
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const base = new THREE.Vector3(Math.cos(ang) * 0.12, 1.05, Math.sin(ang) * 0.12);
    const tip = new THREE.Vector3(Math.cos(ang) * (g * 0.93), headY + 0.06, Math.sin(ang) * (g * 0.93));
    const dir = tip.clone().sub(base); const len = dir.length();
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.026, len, 10), gold);
    prong.position.copy(base).add(tip).multiplyScalar(0.5);
    prong.quaternion.setFromUnitVectors(up, dir.normalize());
    ring.add(prong);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), gold);
    bead.position.copy(tip); ring.add(bead);
  }
  scene.add(ring);

  /* ---------- אור ---------- */
  const key = new THREE.DirectionalLight(0xfff1d6, 2.6);
  scene.add(key); scene.add(key.target);
  const rim = new THREE.DirectionalLight(0xffffff, 0.8);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0xfff6e8, 0.25));

  /* ---------- צל רך על הנייר ---------- */
  function radialTex(annulus) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    if (annulus) {
      x.filter = 'blur(10px)';
      x.strokeStyle = 'rgba(74,68,58,1)'; x.lineWidth = 22;
      x.beginPath(); x.arc(128, 128, 96, 0, Math.PI * 2); x.stroke();
    } else {
      const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(74,68,58,1)'); gr.addColorStop(0.5, 'rgba(80,58,20,.45)'); gr.addColorStop(1, 'rgba(80,58,20,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const shadowMat = new THREE.MeshBasicMaterial({ map: radialTex(false), transparent: true, depthWrite: false, opacity: 0.3 });
  const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
  const ringShadowMat = new THREE.MeshBasicMaterial({ map: radialTex(true), transparent: true, depthWrite: false, opacity: 0 });
  const ringShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringShadowMat);
  scene.add(floorShadow); scene.add(ringShadow);

  /* ---------- נצנוצים ---------- */
  function starTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 30);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,248,230,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineCap = 'round';
    [[0, 62], [Math.PI / 2, 62], [Math.PI / 4, 26], [-Math.PI / 4, 26]].forEach(([r, L], i) => {
      x.lineWidth = i < 2 ? 2.2 : 1.2;
      x.beginPath(); x.moveTo(64 - Math.cos(r) * L, 64 - Math.sin(r) * L); x.lineTo(64 + Math.cos(r) * L, 64 + Math.sin(r) * L); x.stroke();
    });
    return new THREE.CanvasTexture(c);
  }
  const st = starTex();
  const glints = [0, 1].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    scene.add(s); return s;
  });

  /* ---------- רינדור לפי תנוחה ---------- */
  // הקנבס ממוקם בקואורדינטות המסמך (נגלל יחד עם הדף, בלי ריצוד), והמצלמה תמיד ממורכזת על הטבעת.
  const dist = (BOX / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, 0, dist);
  camera.updateProjectionMatrix();
  const tmp = new THREE.Vector3();
  let lastT = '';
  function render(p) {
    // p: {x, y (מרכז במסמך), vx, vy (מרכז במסך), size, yaw, pitch, roll, opacity, frame, lx, t, flare}
    if (!p || p.opacity <= 0.005) { if (canvas.style.opacity !== '0') canvas.style.opacity = '0'; return; }
    const W = innerWidth;

    const sc = p.size / 2;
    ring.scale.setScalar(sc);
    ring.position.set(0, 0, 0);
    ring.rotation.set(p.pitch, p.yaw, p.roll);

    // תאורה: האור מגיע מלמעלה, מהמיקום האופקי של האלומה
    key.position.set((p.lx - 0.5) * W * 1.6 - (p.vx - W / 2), p.vy + 260, 900);
    key.target.position.set(0, 0, 0);
    rim.position.set(-(p.lx - 0.5) * W, -innerHeight * 0.3, -600);

    // צלליות: על הנייר כשהטבעת עומדת, וטבעת צל מאחוריה כשהיא מסגרת
    const shx = (0.5 - p.lx) * p.size * 0.22;
    floorShadow.position.set(shx, -p.size * 0.6, -p.size);
    floorShadow.scale.set(p.size * 1.25, p.size * 0.28, 1);
    shadowMat.opacity = 0.32 * (1 - p.frame);
    ringShadow.position.set(shx * 0.6, -p.size * 0.045, -p.size * 0.6);
    ringShadow.scale.set(p.size * 1.32, p.size * 1.32, 1);
    ringShadowMat.opacity = 0.24 * p.frame;

    // נצנוצים על היהלום
    diamond.getWorldPosition(tmp);
    const facing = 1 - Math.min(1, Math.abs(p.lx - 0.5) * 1.8);
    const tw = Math.max(0, Math.sin(p.t * 2.1) * Math.sin(p.t * 3.3 + 1));
    const g1 = Math.min(1, 0.25 + facing * 0.35 + tw * 0.55 + p.flare);
    glints[0].position.set(tmp.x + p.size * 0.05, tmp.y + p.size * 0.06, tmp.z + p.size * 0.3);
    const gs = Math.min(p.size, 150);              // הנצנוץ בגודל היהלום, לא בגודל הטבעת
    glints[0].scale.setScalar(gs * (0.22 + g1 * 0.26));
    glints[0].material.opacity = g1 * 0.75;
    glints[0].material.rotation = p.t * 0.25;
    glints[1].position.set(tmp.x - p.size * 0.08, tmp.y - p.size * 0.02, tmp.z + p.size * 0.3);
    glints[1].scale.setScalar(gs * 0.16 * (0.4 + tw));
    glints[1].material.opacity = tw * 0.75;

    const tr = `translate3d(${(p.x - BOX / 2).toFixed(1)}px,${(p.y - BOX / 2).toFixed(1)}px,0)`;
    if (tr !== lastT) { canvas.style.transform = tr; lastT = tr; }
    const op = p.opacity.toFixed(3);
    if (canvas.style.opacity !== op) canvas.style.opacity = op;
    // בלי נקודת אור לבנה שרופה על היהלום
    glints[0].visible = glints[1].visible = false;
    renderer.render(scene, camera);
  }

  window.Ring3D = { render, ok: true };
  document.documentElement.classList.add('has-3d');
  document.dispatchEvent(new CustomEvent('ring3d:ready'));
}

try { init(); } catch (e) { console.warn('3D ring unavailable, using image fallback', e); }
