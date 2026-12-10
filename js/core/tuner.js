/**
 * 📻 موجة كنعان الحية — توليف الراديو داخل مرحلة «أستمع».
 * لماذا؟ يتحول الاستماع الأول من «صوت يُشغَّل وحده» إلى «إشارة يبحث عنها الطفل بنفسه»:
 * فضول + انتباه سمعي قبل أن يسمع الصوت الهدف. التوليف تمهيد فقط؛ ما يُسمع عند الالتقاط
 * هو التسجيل البشري الأصلي للحرف (عبر Kanaan.Sound.phoneme في شاشة «أستمع» نفسها).
 *
 * قواعد ملزمة في هذا الملف:
 *   • أصوات التوليف (تشويش خفيف) تُولَّد هنا ولها سلسلة عُقد مستقلة تمامًا على AudioContext المشتركة:
 *     إيقافها وتنظيفها لا يلمس Kanaan.Sound.stop() ولا أي صوت آخر في المحطة. ولا تُغلق AudioContext.
 *   • لا صوت قبل أن يحرّك الطفل المؤشر، ولا تشويش أثناء كلام كنعان أو أي تسجيل (يُكتم فورًا).
 *   • قوة الإشارة بصرية فقط (لمبة + أعمدة)؛ صوت واحد قصير عند الالتقاط.
 *   • الالتقاط قيمة برمجية: بُعد المؤشر عن تردد الحرف ≤ tol لمدة hold م.ث، لا نهاية الشريط.
 *
 * الإيقاف الكامل للميزة: localStorage 'kanaan:liveTuning' = 'off' (تعود «أستمع» كما كانت).
 * مستوى الصعوبة: localStorage 'kanaan:tuningLevel' = easy (افتراضي) | medium | hard.
 * التوليف أول مرة فقط لكل حرف: الحروف التي التقط الطفل إشارتها تُحفظ في localStorage 'kanaan:tunedLetters'
 *   (على هذا الجهاز فقط، خارج بيانات التقدم وملفات النقل). في المرات التالية يبدأ الراديو مضبوطًا
 *   ويُشغَّل الصوت مباشرة، ويبقى زر «أعد التوليف» لمن يحب أن يلعب.
 */
Kanaan.Features = Kanaan.Features || {};
(function () {
  let on = true;
  try { on = localStorage.getItem('kanaan:liveTuning') !== 'off'; } catch (e) { /* تخزين غير متاح */ }
  Kanaan.Features.liveTuning = on;
})();

Kanaan.Tuner = (function () {
  const { el, digits } = Kanaan.UI;

  /* مستويات الصعوبة. easy مناسب لطفل صغير: نافذة ضيقة (١ ميغاهرتز ≈ عُشر الشريط)،
   * ويبدأ المؤشر قريبًا من الهدف (١٫٦–٢٫٦)، ومنطقة التقاط واسعة. */
  const LEVELS = {
    easy:   { span: 10, startMin: 1.6, startMax: 2.6, tol: 0.45, hold: 450 },
    medium: { span: 14, startMin: 2.5, startMax: 4.5, tol: 0.32, hold: 600 },
    hard:   { span: 20, startMin: 4,   startMax: 7,   tol: 0.22, hold: 800 }
  };
  const BAND_MIN = 87.5;
  const STEP = 0.1;
  const MAX_GAIN = 0.06;   // أعلى مستوى للتشويش (هادئ)

  /** نص الجملتين (معتمد). تُنطقان بالتسجيل فقط إن وُجد ملفه؛ وإلا تُعرضان نصًّا دون صوت آلي */
  const LINES = {
    prompt: { text: 'حرّك المؤشر وابحث عن إشارة محطة كنعان!', cue: 'common/tuner.prompt' },
    found:  { text: 'أحسنت! وجدنا الإشارة! استمع إلى صوت الحرف.', cue: 'common/tuner.found' }
  };

  const targetOf = (ep) => Math.round((88.1 + ((ep.order || 1) - 1) * 2.4) * 10) / 10;
  const fmt = (f) => digits(f.toFixed(1)).replace('.', '٫');
  const level = () => {
    let k = 'easy';
    try { k = localStorage.getItem('kanaan:tuningLevel') || 'easy'; } catch (e) { /* تجاهل */ }
    return LEVELS[k] || LEVELS.easy;
  };

  /** هل يتكلم كنعان أو يُشغَّل تسجيل الآن؟ (التشويش يُكتم حينها) */
  const busyVoice = () => !!(Kanaan.Sound.speaking || (Kanaan.Voice && Kanaan.Voice.state.any));

  /* ---------------- صوت التوليف: سلسلة مستقلة ---------------- */
  function noiseFx() {
    let c = null, src = null, bp = null, hiss = null, master = null, stopTimer = 0;
    const live = () => !!master;

    function start() {
      if (live()) { clearTimeout(stopTimer); return true; }
      if (!Kanaan.Sound.sfxOn) return false;                 // المؤثرات مطفأة: توليف صامت
      c = Kanaan.Sound.unlock ? Kanaan.Sound.unlock() : null;
      if (!c || !c.createBiquadFilter) return false;          // لا Web Audio: توليف بصري فقط
      try {
        const len = Math.floor(c.sampleRate * 1.5);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        // تشويش «وردي» تقريبي + طقطقات متفرقة خفيفة (أنعم للأذن من الأبيض)
        let b0 = 0, b1 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.97 * b0 + w * 0.15; b1 = 0.6 * b1 + w * 0.4;
          d[i] = (b0 + b1) * 0.6 + (Math.random() < 0.0008 ? (Math.random() - 0.5) * 1.6 : 0);
        }
        src = c.createBufferSource(); src.buffer = buf; src.loop = true;
        bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.value = 1200;
        hiss = c.createBiquadFilter(); hiss.type = 'lowpass'; hiss.frequency.value = 5000;
        master = c.createGain(); master.gain.value = 0.0001;
        src.connect(bp); bp.connect(hiss); hiss.connect(master); master.connect(c.destination);
        src.start();
        return true;
      } catch (e) { kill(); return false; }
    }

    /** strength 0..1 (قوة الإشارة)، pos 0..1 (موضع المؤشر في النافذة) */
    function update(strength, pos) {
      if (!live()) return;
      const t = c.currentTime;
      const g = busyVoice() ? 0.0001 : Math.max(0.0001, MAX_GAIN * Math.pow(1 - strength, 1.4));
      master.gain.setTargetAtTime(g, t, 0.05);
      bp.frequency.setTargetAtTime(500 + pos * 2600, t, 0.06);   // لون التشويش يتغير مع الحركة
      hiss.frequency.setTargetAtTime(2200 + (1 - strength) * 3800, t, 0.08);
    }

    /** إيقاف ناعم سريع (≈ ١٢٠ م.ث) ثم فصل كل العقد */
    function stop(fadeMs = 120) {
      if (!live()) return;
      try { master.gain.cancelScheduledValues(c.currentTime); master.gain.setTargetAtTime(0.0001, c.currentTime, fadeMs / 4000); } catch (e) { /* تجاهل */ }
      clearTimeout(stopTimer);
      stopTimer = setTimeout(kill, fadeMs + 30);
    }

    function kill() {
      clearTimeout(stopTimer);
      [src, bp, hiss, master].forEach((n) => { try { n && n.disconnect(); } catch (e) { /* تجاهل */ } });
      try { src && src.stop(); } catch (e) { /* لم يبدأ أو انتهى */ }
      src = bp = hiss = master = null;
    }

    return { start, update, stop, kill, get live() { return live(); }, get gain() { return live() ? master.gain.value : 0; } };
  }

  /** نغمة التقاط واحدة قصيرة (مستقلة أيضًا) */
  function lockChime() {
    if (!Kanaan.Sound.sfxOn) return;
    const c = Kanaan.Sound.unlock ? Kanaan.Sound.unlock() : null;
    if (!c) return;
    try {
      const t = c.currentTime + 0.01;
      [659, 988].forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.06, t + i * 0.12 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.35);
        o.connect(g); g.connect(c.destination);
        o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.4);
        o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (e) { /* تجاهل */ } };
      });
    } catch (e) { /* تجاهل */ }
  }

  /**
   * ينشئ لوحة التوليف ويضيف لمبة الإشارة إلى الراديو.
   * @param {object} o  ep · radio (من Kanaan.UI.radio) · onLock(): يُستدعى مرة عند الالتقاط · alive()
   */
  /* --- الحروف التي سبق توليفها (أول مرة فقط) --- */
  const TUNED_KEY = 'kanaan:tunedLetters';
  function tunedList() {
    try { const a = JSON.parse(localStorage.getItem(TUNED_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  /** هل التقط الطفل إشارة هذا الحرف من قبل على هذا الجهاز؟ */
  const wasTuned = (ep) => tunedList().includes(ep.id);
  function markTuned(ep) {
    const a = tunedList();
    if (a.includes(ep.id)) return;
    a.push(ep.id);
    try { localStorage.setItem(TUNED_KEY, JSON.stringify(a)); } catch (e) { /* تخزين غير متاح: يعود التوليف في المرة القادمة فقط */ }
  }

  function create({ ep, radio, onLock, alive = () => true, preLocked = false }) {
    const L = level();
    const target = targetOf(ep);
    // نافذة التدريج حول الهدف (داخل حدود الموجة)
    // (ترددات المحطة تتجاوز ١٠٨ مع ترتيب الحروف المتأخرة، فلا نقصّ من الأعلى كي يبقى الهدف داخل النافذة دائمًا)
    const lo = Math.max(BAND_MIN, target - L.span / 2);
    const hi = lo + L.span;

    let value = target, locked = false, inZoneSince = 0, raf = 0, dragging = false, keyTimer = 0, idleTimer = 0, destroyed = false;
    const fx = noiseFx();
    const calm = () => Kanaan.Motion && Kanaan.Motion.calm;

    /* --- لمبة الإشارة وأعمدة القوة داخل جسم الراديو --- */
    const bars = [0, 1, 2, 3, 4].map((i) => el('i', { style: `--h:${30 + i * 17}%` }));
    const lamp = el('span.tuner-lamp');
    const meter = el('div.tuner-meter', { 'aria-hidden': 'true' }, lamp, el('span.tuner-bars', null, bars));
    const staticCv = el('canvas.tuner-static', { width: 260, height: 60, 'aria-hidden': 'true' });
    const body = radio.node.querySelector('.radio-body');
    const display = radio.node.querySelector('.radio-display');
    body && body.prepend(meter);
    display && display.append(staticCv);
    radio.node.classList.add('is-tuning');

    /* --- التدريج والمؤشر --- */
    const ticks = el('div.tuner-ticks', { 'aria-hidden': 'true' });
    for (let f = Math.ceil(lo * 2) / 2; f <= hi + 1e-6; f += 0.5) {
      const major = Math.abs(f - Math.round(f)) < 1e-6 && Math.round(f) % 2 === 0;
      const p = (f - lo) / (hi - lo);
      ticks.append(el(`span.tuner-tick${major ? '.is-major' : ''}`, { style: `inset-inline-start:${(p * 100).toFixed(2)}%` },
        major ? el('b', null, digits(String(Math.round(f)))) : null));
    }
    const needle = el('span.tuner-needle', { 'aria-hidden': 'true' });
    const hand = el('span.tuner-hand', { 'aria-hidden': 'true' }, '👆');
    const scale = el('div.tuner-scale', {
      role: 'slider', tabindex: '0', 'aria-label': 'مؤشر التوليف: حرّكه لتبحث عن إشارة المحطة',
      'aria-valuemin': lo.toFixed(1), 'aria-valuemax': hi.toFixed(1), 'aria-orientation': 'horizontal'
    }, ticks, needle, hand);
    const readout = el('p.tuner-readout', { 'aria-hidden': 'true' });
    const node = el('div.tuner', { 'data-state': 'idle' },
      scale, readout);

    function strength() {
      const d = Math.abs(value - target);
      return Math.max(0, 1 - d / 2.2);     // قوة 0..1 (تبدأ بالارتفاع ضمن ٢٫٢ ميغاهرتز)
    }

    function paint() {
      const p = (value - lo) / (hi - lo);
      // التدريج يتجه من اليمين (الأصغر) إلى اليسار في الواجهة العربية؟ نُبقيه كمقياس راديو حقيقي: يسار → يمين
      needle.style.left = `${(p * 100).toFixed(2)}%`;
      hand.style.left = `${(p * 100).toFixed(2)}%`;
      const s = locked ? 1 : strength();
      bars.forEach((b, i) => b.classList.toggle('is-on', s >= (i + 1) / 5 - 0.08));
      lamp.style.setProperty('--glow', s.toFixed(3));
      node.style.setProperty('--sig', s.toFixed(3));
      readout.textContent = `📻 ${fmt(value)}`;
      scale.setAttribute('aria-valuenow', value.toFixed(1));
      scale.setAttribute('aria-valuetext', `التردد ${fmt(value)}${locked ? '، وجدتَ الإشارة' : ''}`);
      node.dataset.freq = value.toFixed(1);
      fx.update(s, p);
    }

    /* --- رسم التشويش على شاشة الراديو (فقط أثناء التحريك) --- */
    const g2 = staticCv.getContext('2d');
    function drawStatic() {
      raf = 0;
      if (destroyed) return;
      const s = locked ? 1 : strength();
      const { width: w, height: h } = staticCv;
      g2.clearRect(0, 0, w, h);
      if (!locked && (dragging || keyTimer)) {
        fx.update(s, (value - lo) / (hi - lo));   // كتم فوري إن بدأ كنعان يتكلم والمؤشر ساكن تحت الإصبع
        const n = Math.round((1 - s) * 260) + 20;
        g2.fillStyle = 'rgba(255,236,190,.55)';
        for (let i = 0; i < n; i++) g2.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        // موجة تتضح كلما اقترب
        g2.strokeStyle = `rgba(255,200,87,${(0.15 + s * 0.85).toFixed(2)})`; g2.lineWidth = 3;
        g2.beginPath();
        const ph = performance.now() / 120;
        for (let x = 0; x < w; x += 3) {
          const y = h / 2 + Math.sin(x * 0.08 + ph) * h * 0.32 * s + (Math.random() - 0.5) * h * 0.5 * (1 - s);
          x ? g2.lineTo(x, y) : g2.moveTo(x, y);
        }
        g2.stroke();
        raf = requestAnimationFrame(drawStatic);
      }
      checkLock();
    }
    const kick = () => { if (!raf && !destroyed) raf = requestAnimationFrame(drawStatic); };

    /* --- الالتقاط: قيمة برمجية محددة --- */
    function checkLock() {
      if (locked || destroyed) return;
      const inZone = Math.abs(value - target) <= L.tol;
      const now = performance.now();
      if (!inZone) { inZoneSince = 0; return; }
      if (!inZoneSince) inZoneSince = now;
      if (now - inZoneSince >= L.hold) lock();
      else setTimeout(checkLock, L.hold - (now - inZoneSince) + 10);
    }

    async function lock() {
      if (locked || destroyed) return;
      locked = true;
      markTuned(ep);
      clearTimeout(idleTimer);
      dragging = false; clearTimeout(keyTimer); keyTimer = 0;
      fx.stop(250);
      value = target;
      node.dataset.state = 'locked';
      radio.node.classList.add('is-locked', 'is-on');
      scale.setAttribute('aria-disabled', 'true');
      paint();
      g2.clearRect(0, 0, staticCv.width, staticCv.height);
      // لا تداخل: إن كان كنعان يتكلم (مثل التعليمة) ننتظره حتى ينهي جملته، دون قطعها
      for (let i = 0; i < 100 && busyVoice() && alive() && !destroyed; i++) await Kanaan.UI.wait(100);
      if (!alive() || destroyed) return;
      lockChime();
      // جملة كنعان: بالتسجيل المعتمد فقط؛ دونه تُعرض نصًّا (لا صوت آلي)
      await say(LINES.found);
      if (!alive() || destroyed) return;
      radio.node.classList.remove('is-on');
      onLock && onLock();
    }

    /* --- الإدخال: لمس/فأرة --- */
    const setFromX = (clientX) => {
      const r = scale.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      value = Math.round((lo + p * (hi - lo)) / STEP) * STEP;
      paint();
    };
    function down(e) {
      if (locked) return;
      dragging = true;
      node.dataset.state = 'tuning';
      hand.hidden = true;
      clearTimeout(idleTimer);
      try { scale.setPointerCapture(e.pointerId); } catch (err) { /* تجاهل */ }
      fx.start();
      setFromX(e.clientX);
      kick();
      e.preventDefault();
    }
    function move(e) { if (dragging && !locked) { setFromX(e.clientX); kick(); } }
    function up() {
      if (!dragging) return;
      dragging = false;
      fx.stop();                   // يتوقف التشويش فور ترك المؤشر
      if (!locked) { node.dataset.state = 'idle'; armIdle(); }
      checkLock();
    }
    scale.addEventListener('pointerdown', down);
    scale.addEventListener('pointermove', move);
    scale.addEventListener('pointerup', up);
    scale.addEventListener('pointercancel', up);
    scale.addEventListener('lostpointercapture', up);

    /* --- لوحة المفاتيح --- */
    scale.addEventListener('keydown', (e) => {
      if (locked) return;
      const k = e.key;
      // الأسهم: يمين/أعلى = تردد أعلى، يسار/أسفل = أقل (كالمقياس المرسوم)
      const d = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP, PageUp: 1, PageDown: -1 }[k];
      if (k === 'Home') value = lo; else if (k === 'End') value = hi;
      else if (d == null) return;
      else value = Math.min(hi, Math.max(lo, Math.round((value + d) / STEP) * STEP));
      e.preventDefault();
      hand.hidden = true;
      node.dataset.state = 'tuning';
      fx.start();
      paint();
      clearTimeout(keyTimer);
      keyTimer = setTimeout(() => { keyTimer = 0; fx.stop(); if (!locked) node.dataset.state = 'idle'; armIdle(); checkLock(); }, 400);
      kick();
    });

    /* --- زر يشغّل الإشارة مباشرة: ظاهر من البداية لمن لا يستطيع تحريك المؤشر --- */
    const direct = el('button.btn.btn--ghost.tuner-direct', { type: 'button', onclick: () => lock() },
      el('span.btn-icon', { 'aria-hidden': 'true' }, '📡'), 'شغّل الإشارة مباشرة');
    node.append(direct);
    function armIdle() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (!locked && !destroyed) direct.hidden = false; }, 20000);
    }

    function startAt() {
      const d = L.startMin + Math.random() * (L.startMax - L.startMin);
      let v = target + (Math.random() < 0.5 ? -d : d);
      if (v < lo + 0.3 || v > hi - 0.3) v = target + (v < target ? d : -d);   // ابقَ داخل النافذة
      return Math.round(Math.min(hi - 0.3, Math.max(lo + 0.3, v)) * 10) / 10;
    }

    /** يبدأ (أو يعيد) جولة توليف جديدة */
    function reset() {
      locked = false; inZoneSince = 0; dragging = false;
      fx.kill();
      value = startAt();
      node.dataset.state = 'idle';
      radio.node.classList.remove('is-locked', 'is-on');
      scale.removeAttribute('aria-disabled');
      direct.hidden = false;
      hand.hidden = false;
      g2.clearRect(0, 0, staticCv.width, staticCv.height);
      paint();
      armIdle();
    }

    /** التعليمة المسموعة (عند دخول الشاشة) */
    function prompt() { return locked || destroyed ? Promise.resolve() : say(LINES.prompt); }   // لا تعليمة بعد الالتقاط

    /** تنظيف كامل لأصوات التوليف ومؤقتاته فقط — لا يلمس أي صوت آخر */
    function destroy() {
      destroyed = true;
      fx.kill();
      cancelAnimationFrame(raf); raf = 0;
      clearTimeout(keyTimer); clearTimeout(idleTimer);
      radio.node.classList.remove('is-tuning', 'is-locked');
      meter.remove(); staticCv.remove();
    }

    /** إيقاف تشويش التوليف وحده (زر «أوقف الصوت» يستدعيه مع إيقاف بقية الأصوات) */
    function silence() { fx.kill(); dragging = false; clearTimeout(keyTimer); keyTimer = 0; if (!locked) node.dataset.state = 'idle'; }

    reset();
    // سبق توليف هذا الحرف: الراديو مضبوط على المحطة من البداية — بلا تعليمة ولا جرس ولا تشويش
    if (preLocked) {
      locked = true;
      clearTimeout(idleTimer);
      value = target;
      node.dataset.state = 'locked';
      radio.node.classList.add('is-locked');
      scale.setAttribute('aria-disabled', 'true');
      hand.hidden = true;
      paint();
    }
    // للاختبارات: حالة قابلة للقراءة
    node._tuner = { get value() { return value; }, target, lo, hi, level: L, get locked() { return locked; }, get noise() { return fx.live; }, get gain() { return fx.gain; } };
    return { node, reset, prompt, destroy, silence, get locked() { return locked; } };
  }

  /** كنعان يقول الجملة بتسجيلها المعتمد إن وُجد؛ وإلا تظهر نصًّا قصيرًا دون صوت آلي */
  async function say(line) {
    if (Kanaan.AudioLib.url(line.cue)) {
      await Kanaan.Host.say(line.text, { cue: line.cue });
      return;
    }
    const h = document.getElementById('host-text');
    const host = document.getElementById('host');
    if (h && host) {
      h.textContent = line.text;
      host.hidden = false;
      host.classList.remove('is-folded', 'is-leaving');
    }
    await Kanaan.UI.wait(1200);
  }

  return { create, wasTuned, LEVELS, LINES, targetOf };
})();
