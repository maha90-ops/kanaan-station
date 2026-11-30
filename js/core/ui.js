/**
 * أدوات واجهة مشتركة + سجل الشاشات + مكوّن «رحلتي»
 */
Kanaan.UI = (function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** إنشاء عنصر: el('button.btn.primary', {type:'button', onclick}, 'نص', child) */
  function el(spec, attrs, ...children) {
    const [tag, ...classes] = spec.split('.');
    const node = document.createElement(tag || 'div');
    if (classes.length) node.className = classes.join(' ');
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }

  const EASTERN = '٠١٢٣٤٥٦٧٨٩';
  const digits = (n) => String(n).replace(/[0-9]/g, (d) => EASTERN[d]);

  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? Math.min(ms, 150) : ms));

  function announce(text) {
    const a = document.getElementById('announcer');
    a.textContent = '';
    requestAnimationFrame(() => { a.textContent = text; });
  }

  /** شريط تغذية راجعة: لا يعتمد على اللون وحده (أيقونة + نص + شكل) */
  function feedback(kind, text) {
    const icon = { success: '✔', retry: '↺', info: '💡' }[kind] || '';
    announce(text);
    if (Kanaan.Host) Kanaan.Host.hide(); // التغذية الراجعة تحل محل كلام المرشد: مصدر واحد للانتباه
    return el(`p.feedback.feedback--${kind}`, { role: 'status' },
      el('span.feedback-icon', { 'aria-hidden': 'true' }, icon), text);
  }

  /** زر أساسي/ثانوي */
  function button(label, { variant = 'primary', icon, onClick, ariaLabel, big } = {}) {
    return el(`button.btn.btn--${variant}${big ? '.btn--big' : ''}`,
      { type: 'button', onclick: onClick, 'aria-label': ariaLabel },
      icon ? el('span.btn-icon', { 'aria-hidden': 'true' }, icon) : null,
      el('span', null, label));
  }

  /** تمييز الحرف الهدف (مع حركته) داخل كلمة: لون + خط سفلي */
  function highlightLetter(word, letter, { firstOnly = false } = {}) {
    const span = el('span.word');
    const re = new RegExp(`(${letter}[\\u064B-\\u0652]*)`);
    let marked = false;
    word.split(re).forEach((part) => {
      if (!part) return;
      const hit = re.test(part) && !(firstOnly && marked);
      if (hit) marked = true;
      span.append(hit ? el('mark.target', null, part) : part);
    });
    return span;
  }

  /* ---------------- سجل الشاشات ---------------- */
  const screens = {};
  function registerScreen(def) { screens[def.id] = def; }

  /* ---------------- رحلة التعلم (٧ مراحل) ----------------
   * مكتملة: ✓ + الفعل الماضي (استمعت) · الحالية: رقمها مملوء + خط عريض · القادمة: رقم في دائرة فارغة.
   * لا اعتماد على اللون وحده: الشكل (✓ / رقم مملوء / دائرة فارغة) والنص يحملان المعنى. */
  const STAGES = [
    { key: 'listen', label: 'أستمع', done: 'استمعت', icon: '🎙️' },
    { key: 'discriminate', label: 'أميّز', done: 'ميّزت', icon: '👂' },
    { key: 'discover', label: 'أكتشف', done: 'اكتشفت', icon: '🔎' },
    { key: 'speak', label: 'أنطق', done: 'نطقت', icon: '🗣️' },
    { key: 'build', label: 'أبني', done: 'بنيت', icon: '🧩' },
    { key: 'write', label: 'أكتب', done: 'كتبت', icon: '✍️' },
    { key: 'apply', label: 'أوظّف', done: 'وظّفت', icon: '🎯' }
  ];

  function renderJourney(currentKey, doneKeys) {
    const ol = document.getElementById('journey-steps');
    ol.replaceChildren(...STAGES.map((s, i) => {
      const done = doneKeys.includes(s.key) && s.key !== currentKey;
      const current = s.key === currentKey;
      const state = done ? 'مكتملة' : current ? 'الحالية' : 'قادمة';
      return el(`li.journey-step${done ? '.is-done' : ''}${current ? '.is-current' : ''}`,
        { 'aria-current': current ? 'step' : null, 'aria-label': `${digits(i + 1)}. ${s.label} — ${state}` },
        el('span.journey-num', { 'aria-hidden': 'true' }, done ? '✓' : digits(i + 1)),
        el('span.journey-label', { 'aria-hidden': 'true' }, done ? s.done : s.label));
    }));
  }

  /* ---------------- مكوّن الراديو: مركز التجربة الصوتية ----------------
   * موجات بث فوق الهوائي + شاشة موجة صوتية. الاثنتان ساكنتان دون صوت،
   * وتتحركان مع أي صوت (كنعان أو الراديو) ثم تهدآن. */
  function radio({ withCanvas = true, compact = false, big = false } = {}) {
    const canvas = withCanvas ? el('canvas.radio-wave', { width: 520, height: 120, 'aria-hidden': 'true' }) : null;
    const arcs = el('div.radio-arcs', { 'aria-hidden': 'true', html:
      '<svg viewBox="0 0 120 60"><g fill="none" stroke-linecap="round">' +
      [14, 26, 38].map((r, i) => `<path style="--i:${i}" d="M${60 - r * .62} ${30 - r * .78} Q${60 - r * 1.12} 30 ${60 - r * .62} ${30 + r * .78}"/><path style="--i:${i}" d="M${60 + r * .62} ${30 - r * .78} Q${60 + r * 1.12} 30 ${60 + r * .62} ${30 + r * .78}"/>`).join('') +
      '</g></svg>' });
    const node = el(`div.radio${compact ? '.radio--compact' : ''}${big ? '.radio--big' : ''}`, { role: 'img', 'aria-label': 'جهاز راديو المحطة' },
      el('div.radio-antenna', { 'aria-hidden': 'true' }, arcs),
      el('div.radio-body', null,
        el('div.radio-display', null, canvas),
        el('div.radio-bottom', { 'aria-hidden': 'true' },
          el('span.radio-knob'),
          el('div.radio-grille'),
          el('span.radio-knob'))));
    return { node, canvas };
  }

  /* ---------------- مُظهِر الموجة الصوتية ----------------
   * live: بيانات حقيقية من AnalyserNode (تسجيل، صوت مولّد، ميكروفون)
   * speech: موجة تتبع مستوى الصوت المقدَّر (الصوت الآلي لا يتيح بياناته)
   * idle: خط هادئ — لا حركة دون صوت
   * إن لم تتحكم الشاشة بالموجة، تستجيب وحدها لكلام كنعان وأي صوت آخر. */
  function waveView(canvas) {
    const ctx = canvas.getContext('2d');
    let mode = 'idle', analyser = null, raf = 0, t = 0, manual = false;
    const buf = new Float32Array(1024);
    const color = getComputedStyle(document.documentElement).getPropertyValue('--wave').trim() || '#FFC857';

    function draw() {
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.strokeStyle = color;
      ctx.beginPath();
      if (mode === 'live' && analyser) {
        analyser.getFloatTimeDomainData(buf);
        const step = buf.length / w;
        for (let x = 0; x < w; x++) {
          const v = buf[Math.floor(x * step)] || 0;
          const y = h / 2 + Math.max(-1, Math.min(1, v * 2.4)) * (h / 2 - 6);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
      } else if (mode === 'speech') {
        t += 0.12;
        const lv = window.Kanaan.Voice ? 0.25 + Kanaan.Voice.state.level * 0.85 : 0.8;
        for (let x = 0; x < w; x++) {
          const env = Math.sin((x / w) * Math.PI);
          const y = h / 2 + env * lv * (Math.sin(x * 0.09 + t * 3) * 0.6 + Math.sin(x * 0.031 - t) * 0.4) * (h / 2.6);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
      } else {
        ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      }
      ctx.stroke();
      if (mode !== 'idle') raf = requestAnimationFrame(draw);
    }

    const onVoice = ({ detail }) => {
      if (manual || !canvas.isConnected) return;
      if (detail.state === 'start') { analyser = detail.analyser; mode = analyser ? 'live' : 'speech'; cancelAnimationFrame(raf); draw(); }
      else if (!(window.Kanaan.Voice && Kanaan.Voice.state.any)) { mode = 'idle'; cancelAnimationFrame(raf); draw(); }
    };
    window.addEventListener('kanaan:voice', onVoice);
    draw();

    return {
      live(a) { manual = true; analyser = a; mode = 'live'; cancelAnimationFrame(raf); draw(); },
      speech() { manual = true; mode = 'speech'; cancelAnimationFrame(raf); draw(); },
      idle() { manual = false; mode = 'idle'; cancelAnimationFrame(raf); draw(); },
      destroy() { cancelAnimationFrame(raf); window.removeEventListener('kanaan:voice', onVoice); }
    };
  }

  /* ---------------- زر الانتقال الموحَّد ----------------
   * زر واحد للانتقال إلى الخطوة التالية، في المكان نفسه أسفل الشاشة دائمًا،
   * بالشكل والحجم والسهم نفسها. يتغيّر نصه فقط حسب النشاط («أتابع»، «الآن دوري»…).
   * المحرّك يفرّغه عند كل انتقال؛ الشاشة تضعه حين يحين وقت المتابعة. */
  const nav = {
    set(label, onClick, { ariaLabel } = {}) {
      const dock = document.getElementById('nav-dock');
      if (!dock) return null;
      const b = el('button.btn.btn--primary.btn--nav', { type: 'button', 'aria-label': ariaLabel, onclick: onClick },
        el('span', null, label),
        el('span.btn-icon.nav-arrow', { 'aria-hidden': 'true' }, '←'));
      dock.replaceChildren(b);
      dock.hidden = false;
      document.body.classList.add('has-nav');
      return b;
    },
    clear() {
      const dock = document.getElementById('nav-dock');
      if (dock) { dock.replaceChildren(); dock.hidden = true; }
      document.body.classList.remove('has-nav');
    }
  };

  /* ---------------- أستمع ← أفهم السؤال ← أختار ----------------
   * ما دام صوت كنعان يعمل، تبقى الإجابات ظاهرة لكن لا تُختار (أخفّ قليلًا).
   * يعتمد على انتهاء الصوت الفعلي (حدث kanaan:voice)، لا على مهلة ثابتة؛
   * وإعادة السؤال تعيد القفل تلقائيًا. الأصوات الأخرى (صوت الحرف، الكلمات) لا تقفل شيئًا.
   * الشاشة تحدد مناطق الإجابة فقط بالسمة data-answers. */
  let kanaanTalking = 0, talkGuard = null;
  function paintAnswers() {
    const on = kanaanTalking > 0;
    document.body.classList.toggle('kanaan-talking', on);
    document.querySelectorAll('#stage [data-answers]').forEach((g) => {
      if (on) g.setAttribute('aria-disabled', 'true'); else g.removeAttribute('aria-disabled');
    });
  }
  window.addEventListener('kanaan:voice', ({ detail }) => {
    if (!detail || detail.who !== 'kanaan') return;
    kanaanTalking = Math.max(0, kanaanTalking + (detail.state === 'start' ? 1 : -1));
    clearTimeout(talkGuard);
    // أمان: إن لم يصل حدث النهاية لسبب ما، لا تبقى الإجابات مقفلة
    if (kanaanTalking) talkGuard = setTimeout(() => { kanaanTalking = 0; paintAnswers(); }, 30000);
    paintAnswers();
  });
  // يمنع الاختيار باللمس والفأرة ولوحة المفاتيح معًا (كلها تمرّ بحدث click)
  document.addEventListener('click', (e) => {
    if (kanaanTalking > 0 && e.target.closest && e.target.closest('#stage [data-answers]')) {
      e.preventDefault(); e.stopImmediatePropagation();
    }
  }, true);
  const answersLock = { reset() { kanaanTalking = 0; clearTimeout(talkGuard); paintAnswers(); }, get active() { return kanaanTalking > 0; } };

  return { el, digits, highlightLetter, wait, announce, feedback, button, registerScreen, screens, renderJourney, STAGES, radio, waveView, reduceMotion, nav, answersLock };
})();
