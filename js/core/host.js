/**
 * كنعان المرشد: يظهر عند الحاجة فقط، يتكلم (صوت + نص مكتوب)، ثم يختفي.
 * الصورة الرمزية دمية حيّة (Puppet) تتحرك شفتاها مع الكلام.
 * زر الصوت في الفقاعة يعمل تشغيلًا/إيقافًا.
 * بعد أن ينهي كلامه تنطوي الفقاعة ويبقى وجهه وحده (مع 🔊): لا يغطّي الخيارات والأزرار،
 * والضغط على وجهه يعيد الفقاعة والكلام.
 */
Kanaan.Host = (function () {
  const root = () => document.getElementById('host');
  let lastLine = null, talking = false, foldTimer = 0;
  const FOLD_MS = 1500;

  function paintBtn() {
    const b = document.getElementById('host-replay');
    b.textContent = talking ? '⏹' : '🔊';
    b.setAttribute('aria-label', talking ? 'أوقف كلام كنعان' : 'أعد كلام كنعان');
  }

  async function say(text, { audio, cue, keep = true } = {}) {
    lastLine = { text, audio, cue };
    const h = root();
    document.getElementById('host-text').textContent = text;
    clearTimeout(foldTimer);
    h.hidden = false;
    h.classList.remove('is-leaving');
    setFolded(false);
    requestAnimationFrame(() => requestAnimationFrame(clearView));
    h.classList.add('is-speaking');
    talking = true; paintBtn();
    await Kanaan.Sound.say(text, { audio, cue, who: 'kanaan' });
    talking = false; paintBtn();
    h.classList.remove('is-speaking');
    if (!keep) return hide();
    // جملة تالية تبدأ عادةً فورًا؛ ننتظر قليلًا كي لا ترمش الفقاعة بين الجمل
    if (!talking) foldTimer = setTimeout(() => { if (!talking && !h.hidden) setFolded(true); }, FOLD_MS);
  }

  /** لا تغطّي الفقاعة زرًا أو خيارًا أثناء الكلام: نمرّر الصفحة قليلًا لتظهر الأزرار فوقها
   *  (في المسافة السفلية المحجوزة لكنعان أصلًا). لا شيء إن لم يكن هناك تداخل. */
  function clearView() {
    const h = root();
    if (h.hidden) return;
    const hr = h.getBoundingClientRect();
    let low = 0;
    document.querySelectorAll('.stage :is(button, .choice, input, [role="button"])').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || e.closest('[hidden]')) return;
      if (r.right < hr.left || r.left > hr.right || r.bottom <= hr.top || r.top >= innerHeight) return;
      low = Math.max(low, r.bottom);
    });
    if (!low) return;
    const room = document.documentElement.scrollHeight - innerHeight - scrollY;
    const dy = Math.min(low - hr.top + 12, room);
    if (dy > 0) window.scrollBy({ top: dy, behavior: Kanaan.UI.reduceMotion ? 'auto' : 'smooth' });
  }

  /** الفقاعة مطويّة: الوجه وحده، وهو زر يعيد الكلام */
  function setFolded(on) {
    const h = root(), av = document.getElementById('host-avatar');
    h.classList.toggle('is-folded', on);
    if (on) {
      av.setAttribute('role', 'button'); av.tabIndex = 0;
      av.setAttribute('aria-label', 'كنعان: اضغط لتسمع كلامه مرة أخرى');
    } else {
      av.setAttribute('role', 'img'); av.removeAttribute('tabindex');
      av.setAttribute('aria-label', 'كنعان، مذيع المحطة');
    }
  }

  function hide() {
    const h = root();
    clearTimeout(foldTimer);
    if (h.hidden) return;
    h.classList.add('is-leaving');
    setTimeout(() => { h.hidden = true; h.classList.remove('is-leaving'); setFolded(false); }, Kanaan.UI.reduceMotion ? 0 : 250);
  }

  function init() {
    // الصورة الرمزية: دمية كنعان مقصوصة على الرأس
    const slot = document.getElementById('host-avatar');
    if (slot && Kanaan.Puppet) slot.replaceChildren(Kanaan.Puppet.avatar());
    document.getElementById('host-replay').addEventListener('click', () => {
      if (talking) { Kanaan.Sound.stop(); return; }
      if (lastLine) say(lastLine.text, { audio: lastLine.audio, cue: lastLine.cue });
    });
    // الوجه المطويّ: ضغطة أو Enter/مسافة تعيد الفقاعة والكلام
    const replayFolded = () => {
      if (!root().classList.contains('is-folded') || !lastLine) return;
      Kanaan.Sound.stop();
      say(lastLine.text, { audio: lastLine.audio, cue: lastLine.cue });
    };
    slot.addEventListener('click', replayFolded);
    slot.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); replayFolded(); } });
  }

  return { say, hide, init };
})();
