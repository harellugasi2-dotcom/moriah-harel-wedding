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
  cue.addEventListener('click', () => scrollBy({ top: innerHeight * .8, behavior: 'smooth' }));
})();
