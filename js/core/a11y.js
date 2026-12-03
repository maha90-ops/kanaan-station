/**
 * إمكانية الوصول — من «⚙️ أدوات الكبار» في شريط المحطة (ومن الاستوديو) تُفتح لوحة صغيرة:
 *   🔠/🔤 حجم النص      ثلاثة مستويات؛ يكبّر نصوص الواجهة المهمة فقط (لا الحرف التعليمي ولا الصور)
 *   ◐ تباين أوضح         ألوان المحطة نفسها بدرجات أغمق، وحدود أوضح للأزرار
 *   ↕️ تباعد النص         أسطر وكلمات أوسع في نصوص الواجهة (بلا صوت)
 *   🎞️ إيقاف الحركة       يعيد استخدام Kanaan.Motion («أوقف الحركة» في الاستوديو) ويوقف بقية الحركات
 *   🔄 إعادة الإعدادات
 * الإعدادات في localStorage على هذا الجهاز (الحركة في مفتاحها الأصلي kanaan:motion).
 */
Kanaan.A11y = (function () {
  const KEY = 'kanaan:a11y';
  const DEFAULTS = { text: 0, contrast: false, spacing: false };
  const TEXT_LEVELS = ['عادي', 'كبير', 'أكبر'];
  const root = document.documentElement;
  let s = { ...DEFAULTS };
  try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* تجاهل */ }
  delete s.read; // خيار قديم أُزيل

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* تجاهل */ } };
  const isDefault = () => !s.text && !s.contrast && !s.spacing && !Kanaan.Motion.paused;

  function apply() {
    if (s.text) root.dataset.text = String(s.text); else delete root.dataset.text;
    root.classList.toggle('a11y-contrast', !!s.contrast);
    root.classList.toggle('a11y-spacing', !!s.spacing);
    document.querySelectorAll('.a11y-open, #tools-open').forEach((b) => b.classList.toggle('is-on', !isDefault()));
    document.dispatchEvent(new Event('kanaan:a11y'));
  }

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
    const spacing = toggle('↕️', 'تباعد النص', 'مسافات أوسع بين الأسطر والكلمات', () => s.spacing, (v) => { s.spacing = v; save(); });
    const motion = toggle('🎞️', 'إيقاف الحركة والمؤثرات', 'تتوقف الحركات والزخارف المتحركة', () => Kanaan.Motion.paused, (v) => Kanaan.Motion.setPaused(v));
    const reset = button('إعادة الإعدادات', { variant: 'ghost', icon: '🔄', onClick: () => {
      s = { ...DEFAULTS }; save(); Kanaan.Motion.setPaused(false); apply();
      paintText(); [contrast, spacing, motion].forEach((t) => t.paint());
      Kanaan.UI.announce('أُعيدت إعدادات إمكانية الوصول إلى الوضع الافتراضي.');
    } });

    Kanaan.Panels.open('a11y', '♿ إمكانية الوصول',
      el('div.a11y-panel', null,
        el('div.a11y-text', null, level, el('div.a11y-text-btns', null, bigger, smaller)),
        contrast.node, spacing.node, motion.node,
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
