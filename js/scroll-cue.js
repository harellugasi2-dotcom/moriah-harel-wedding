/* חץ צף בתחתית המסך הראשון: מופיע אחרי פתיחת המעטפה, נעלם ברגע שמתחילים לגלול, וחוזר בראש הדף */
(function () {
  const cue = document.getElementById('scrollCue');
  if (!cue) return;
  let ready = false;
  const update = () => cue.classList.toggle('is-on', ready && scrollY < 60);
  const arm = d => setTimeout(() => { ready = true; update(); }, d);
  document.addEventListener('envelope:opening', () => arm(1400));
  document.addEventListener('envelope:opened', () => arm(0));
  // גיבוי: אם המעטפה כבר לא בדף (או שהאירוע הוחמץ), החץ מופיע בכל זאת
  addEventListener('load', () => { const iv = setInterval(() => { if (!document.getElementById('envelope')) { clearInterval(iv); arm(300); } }, 500); });
  addEventListener('scroll', update, { passive: true });
  // לחיצה: גלילה איטית ורכה בדיוק עד שהקופסה נוחתת במקומה פתוחה, כך שרואים את כל פתיחתה עם הטבעת
  let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  ['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, stop, { passive: true }));
  cue.addEventListener('click', () => {
    const M = window.__sceneM || {};
    const from = scrollY, to = M.land ? M.land + 2 : from + innerHeight * .8, dist = to - from;
    if (dist <= 0) return;
    const dur = Math.min(5000, Math.max(3400, dist * 7)), t0 = performance.now();
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    stop();
    const step = now => { const t = Math.min(1, (now - t0) / dur); scrollTo(0, from + dist * ease(t)); raf = t < 1 ? requestAnimationFrame(step) : 0; };
    raf = requestAnimationFrame(step);
  });
})();
