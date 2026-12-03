/**
 * إمكانية الوصول — أيقونة ♿ في شريط المحطة (وفي الاستوديو) تفتح لوحة صغيرة:
 *   🔠/🔤 حجم النص      ثلاثة مستويات؛ يكبّر نصوص الواجهة المهمة فقط (لا الحرف التعليمي ولا الصور)
 *   ◐ تباين أوضح         ألوان المحطة نفسها بدرجات أغمق، وحدود أوضح للأزرار
 *   🔊 قراءة التعليمات    اضغط على أي تعليمة لتُقرأ: بالتسجيل البشري إن وُجد لنصها، وإلا بالصوت الآلي
 *   🎞️ إيقاف الحركة       يعيد استخدام Kanaan.Motion («أوقف الحركة» في الاستوديو) ويوقف بقية الحركات
 *   🔄 إعادة الإعدادات
 * الإعدادات في localStorage على هذا الجهاز (الحركة في مفتاحها الأصلي kanaan:motion).
 */
Kanaan.A11y = (function () {
  const KEY = 'kanaan:a11y';
  const DEFAULTS = { text: 0, contrast: false, read: false };
  const TEXT_LEVELS = ['عادي', 'كبير', 'أكبر'];
  const root = document.documentElement;
  let s = { ...DEFAULTS };
  try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* تجاهل */ }

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* تجاهل */ } };
  const isDefault = () => !s.text && !s.contrast && !s.read && !Kanaan.Motion.paused;

  function apply() {
    if (s.text) root.dataset.text = String(s.text); else delete root.dataset.text;
    root.classList.toggle('a11y-contrast', !!s.contrast);
    root.classList.toggle('a11y-read', !!s.read);
    document.querySelectorAll('.a11y-open').forEach((b) => b.classList.toggle('is-on', !isDefault()));
    markReadable();
    document.dispatchEvent(new Event('kanaan:a11y'));
  }

  /* ---------- قراءة التعليمات ---------- */
  const READABLE = ['.screen-title', '.instruction', '.question-text', '.feedback', '.result-text', '.result-tip',
    '.speak-guide p', '.compare-title', '.footnote', '.letter-name', '.rest-text', '.message-from',
    '.mission-card p', '.panel-body .guide p', '.panel-body .guide li'].join(',');

  /** نص العنصر كما يُقرأ: دون الرموز المخفية عن قارئ الشاشة */
  function textOf(node) {
    const c = node.cloneNode(true);
    c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
    return c.textContent.replace(/[ⓘ💡👂✔✓🔁↺]/gu, '').replace(/\s+/g, ' ').trim();
  }

  // نص → تسجيل بشري: كل جمل كنعان المسجّلة في الحلقات (تُبنى مرة واحدة عند أول قراءة)
  let cueMap = null;
  const norm = (t) => String(t).replace(/[«»"“”:،.!؟?…\s]+/g, ' ').trim();
  function buildCues() {
    cueMap = new Map();
    const A = Kanaan.AudioLib;
    const walk = (ep, o, path) => Object.entries(o || {}).forEach(([k, v]) => {
      const key = path ? `${path}.${k}` : k;
      if (typeof v === 'string') {
        const cue = A.lineCue(ep, key);
        if (A.url(cue) && !cueMap.has(norm(v))) cueMap.set(norm(v), cue);
      } else if (v && typeof v === 'object' && !Array.isArray(v)) walk(ep, v, key);
    });
    Kanaan.Episodes.list().forEach((ep) => {
      walk(ep, ep.script, 'script');
      walk(ep, ep.feedback, 'feedback');
      ['pronunciationActivity.guide', 'phonemeActivity.prompt', 'meaningActivity.prompt'].forEach((key) => {
        const v = A.lineText(ep, key), cue = A.lineCue(ep, key);
        if (typeof v === 'string' && A.url(cue) && !cueMap.has(norm(v))) cueMap.set(norm(v), cue);
      });
    });
  }
  const cueFor = (text) => { if (!cueMap) buildCues(); return cueMap.get(norm(text)) || null; };

  let reading = null;
  async function readNode(node) {
    const text = textOf(node);
    if (!text) return;
    Kanaan.Sound.stop();
    if (reading) reading.classList.remove('is-reading');
    reading = node; node.classList.add('is-reading');
    await Kanaan.Sound.say(text, { who: 'kanaan', cue: cueFor(text) });
    node.classList.remove('is-reading');
    if (reading === node) reading = null;
  }

  // عناصر قابلة للقراءة: تركيز بلوحة المفاتيح (tabindex) ما دام الخيار مفعّلًا
  function markReadable(scope = document) {
    scope.querySelectorAll(READABLE).forEach((n) => {
      if (n.closest('button, a, .host')) return;
      if (s.read) { if (!n.hasAttribute('tabindex')) { n.setAttribute('tabindex', '0'); n.dataset.a11yTab = '1'; } }
      else if (n.dataset.a11yTab) { n.removeAttribute('tabindex'); delete n.dataset.a11yTab; }
    });
  }
  new MutationObserver(() => { if (s.read) markReadable(); }).observe(document.body, { childList: true, subtree: true });

  const readTarget = (e) => {
    if (!s.read) return null;
    const n = e.target.closest && e.target.closest(READABLE);
    return n && !n.closest('button, a, input, .host, .a11y-panel') ? n : null;
  };
  document.addEventListener('click', (e) => { const n = readTarget(e); if (n) readNode(n); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const n = readTarget(e);
    if (n && n === document.activeElement) { e.preventDefault(); readNode(n); }
  });

  /* ---------- اللوحة ---------- */
  function panel() {
    const { el, button } = Kanaan.UI;
    const state = (on) => el('span.a11y-state', null, on ? '✓ مفعّل' : 'غير مفعّل');
    const toggle = (icon, label, hint, get, set) => {
      const b = el('button.a11y-toggle', { type: 'button' });
      const paint = () => {
        const on = get();
        b.setAttribute('aria-pressed', String(on));
        b.replaceChildren(el('span.a11y-icon', { 'aria-hidden': 'true' }, icon),
          el('span.a11y-label', null, el('b', null, label), el('small', null, hint)), state(on));
      };
      b.onclick = () => { set(!get()); paint(); apply(); };
      paint();
      return { node: b, paint };
    };

    const level = el('span.a11y-level', { 'aria-live': 'polite' });
    const bigger = button('تكبير النص', { variant: 'secondary', icon: '🔠', onClick: () => setText(s.text + 1) });
    const smaller = button('تصغير النص', { variant: 'secondary', icon: '🔤', onClick: () => setText(s.text - 1) });
    const paintText = () => {
      level.replaceChildren('حجم النص: ', el('b', null, TEXT_LEVELS[s.text]), ' ',
        el('span.a11y-pips', { 'aria-hidden': 'true' }, TEXT_LEVELS.map((_, i) => el(`span${i <= s.text ? '.is-on' : ''}`))));
      bigger.disabled = s.text >= TEXT_LEVELS.length - 1;
      smaller.disabled = s.text <= 0;
    };
    function setText(n) { s.text = Math.max(0, Math.min(TEXT_LEVELS.length - 1, n)); save(); apply(); paintText(); }
    paintText();

    const contrast = toggle('◐', 'تباين أوضح', 'نصوص وحدود أغمق', () => s.contrast, (v) => { s.contrast = v; save(); });
    const read = toggle('🔊', 'قراءة التعليمات', 'اضغط على أي تعليمة لتسمعها', () => s.read, (v) => { s.read = v; save(); });
    const motion = toggle('🎞️', 'إيقاف الحركة والمؤثرات', 'تتوقف الحركات والزخارف المتحركة', () => Kanaan.Motion.paused, (v) => Kanaan.Motion.setPaused(v));
    const reset = button('إعادة الإعدادات', { variant: 'ghost', icon: '🔄', onClick: () => {
      s = { ...DEFAULTS }; save(); Kanaan.Motion.setPaused(false); apply();
      paintText(); [contrast, read, motion].forEach((t) => t.paint());
      Kanaan.UI.announce('أُعيدت إعدادات إمكانية الوصول إلى الوضع الافتراضي.');
    } });

    Kanaan.Panels.open('a11y', '♿ إمكانية الوصول',
      el('div.a11y-panel', null,
        el('div.a11y-text', null, level, el('div.a11y-text-btns', null, bigger, smaller)),
        contrast.node, read.node, motion.node,
        el('div.a11y-foot', null, reset, el('p.footnote', null, 'تُحفظ اختياراتك على هذا الجهاز.'))));
  }

  /** زر الأيقونة: في شريط المحطة (index.html) وفي ضوابط الاستوديو */
  function wire(btn) { btn.classList.add('a11y-open'); btn.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); panel(); }); }
  const bar = document.getElementById('a11y-open');
  if (bar) wire(bar);
  function studioButton() {
    const b = Kanaan.UI.el('button.st-ctl', { type: 'button', 'aria-haspopup': 'dialog' },
      Kanaan.UI.el('span', { 'aria-hidden': 'true' }, '♿'), 'إمكانية الوصول');
    wire(b); apply();
    return b;
  }

  apply();
  return { open: panel, studioButton, get settings() { return { ...s, motion: Kanaan.Motion.paused }; } };
})();
