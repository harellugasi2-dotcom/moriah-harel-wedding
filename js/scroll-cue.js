/* חץ צף במסך הפתיחה: מופיע אחרי פתיחת המעטפה, נעלם ברגע שמתחילים לגלול, וחוזר אם חוזרים לראש הדף */
(function () {
  const cue = document.getElementById('scrollCue');
  if (!cue) return;
  let ready = false;
  const update = () => cue.classList.toggle('is-on', ready && scrollY < 40);
  document.addEventListener('envelope:opening', () => setTimeout(() => { ready = true; update(); }, 1600));
  addEventListener('scroll', update, { passive: true });
  cue.addEventListener('click', () => scrollBy({ top: innerHeight * .8, behavior: 'smooth' }));
})();
