/**
 * كنعان الحيّ (Puppet) — الشخصية نفسها من الرسم المرجعي، مقسّمة إلى طبقات متحركة:
 *   الخلفية (plate) · الرأس · الفم · الجفنان (SVG) · اليد
 * كل الإحداثيات بوحدات بكسل الرسم الأصلي (1672×941)، والحاوية تُحجَّم بـ transform.
 *
 * قاعدة الحركة: كنعان ساكن حين يصمت (رمش طبيعي متقطع فقط)، ويتحرك حين يتكلم:
 *   الشفتان مع الصوت ........... تحدد بصريًا «من يتكلم الآن» (تعمل دائمًا)
 *   إيماءة رأس خفيفة ............ مع مقاطع الكلام
 *   إيماءة اليد ................. توجيه الانتباه إلى الراديو أثناء الكلام
 *   تعبيرات قصيرة .............. express('happy') هزّة رأس فرِحة · 'encourage' ميل مشجّع · 'ask' ميل متسائل
 *
 * التزامن: مع الملفات المسجّلة يُقرأ الصوت الحقيقي (AnalyserNode)؛
 * مع الصوت الآلي لا تتوفر بياناته فتُقدَّر حركة الفم بإيقاع مقاطع تقريبي.
 *
 * شكل الفم (Kanaan.Mouth) يُستنتج لحظيًا من طيف الصوت نفسه، دون إرسال أي شيء خارج الجهاز:
 *   قوة الصوت ← فتح الفك · طاقة الترددات العالية (٢–٣٫٥ ك.هـ) ← فم ممدود «ي»
 *   ضعف الترددات الوسطى ← فم مدوّر «و» · الصفير (٣٫٥–٧ ك.هـ) ← أسنان وفتحة صغيرة «س، ش»
 */
Kanaan.Motion = (function () {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  try { paused = localStorage.getItem('kanaan:motion') === 'off'; } catch (e) { /* تجاهل */ }
  const apply = () => document.documentElement.classList.toggle('motion-off', paused || media.matches);
  apply();
  media.addEventListener?.('change', apply);
  return {
    get calm() { return paused || media.matches; },
    get paused() { return paused; },
    setPaused(v) {
      paused = v; apply();
      try { localStorage.setItem('kanaan:motion', v ? 'off' : 'on'); } catch (e) { /* تجاهل */ }
    }
  };
})();

/** مستوى الصوت المشترك (0..1) لكل ما يتفاعل مع الصوت: الفم، الموجات، الميكروفون، شاشة الراديو
 *  + شكل فم كنعان (viseme: o فتح، w عرض) مستنتجًا من طيف صوته */
Kanaan.Voice = (function () {
  const state = { level: 0, any: false, kanaan: false, analyser: null, kanaanAnalyser: null,
    viseme: { o: 0, w: 0 }, onset: 0 };
  let anyCount = 0, kCount = 0;
  const buf = new Float32Array(1024);
  let spec = new Float32Array(512);

  window.addEventListener('kanaan:voice', ({ detail: d }) => {
    const on = d.state === 'start';
    anyCount = Math.max(0, anyCount + (on ? 1 : -1));
    if (d.who === 'kanaan') {
      kCount = Math.max(0, kCount + (on ? 1 : -1));
      state.kanaanAnalyser = on ? d.analyser : null;
    }
    if (on && d.analyser) state.analyser = d.analyser;
    if (!anyCount) state.analyser = null;
    state.any = anyCount > 0;
    state.kanaan = kCount > 0;
    document.documentElement.classList.toggle('voice-live', state.any);
  });

  // إيقاع مقاطع تقريبي للصوت الآلي: ~٤٫٥ مقطع/ث مع تنوّع عشوائي ووقفات قصيرة وأشكال فم متنوعة
  const SHAPES = [{ o: 0.85, w: 0.1 }, { o: 0.6, w: 0 }, { o: 0.4, w: 0.85 }, { o: 0.5, w: -0.8 }, { o: 0.3, w: 0.35 }, { o: 0.7, w: -0.2 }];
  let syl = { t0: 0, len: 220, peak: 0.8, shape: SHAPES[0] };
  function procedural(now) {
    if (now - syl.t0 > syl.len) {
      const pause = Math.random() < 0.12;
      syl = { t0: now, len: pause ? 260 : 150 + Math.random() * 140, peak: pause ? 0.05 : 0.45 + Math.random() * 0.55,
        shape: SHAPES[Math.floor(Math.random() * SHAPES.length)] };
    }
    const p = (now - syl.t0) / syl.len;
    return syl.peak * Math.sin(Math.PI * p);
  }

  function rms(an) {
    const b = buf.length > an.fftSize ? buf.subarray(0, an.fftSize) : buf;
    an.getFloatTimeDomainData(b);
    let s = 0;
    for (let i = 0; i < b.length; i++) s += b[i] * b[i];
    return Math.sqrt(s / b.length);
  }

  /** متوسط القدرة (dB) في نطاق ترددي من بيانات المحلّل */
  function band(an, lo, hi) {
    const hz = an.context.sampleRate / an.fftSize;
    let sum = 0, n = 0;
    for (let i = Math.max(1, Math.floor(lo / hz)); i < Math.min(spec.length, Math.ceil(hi / hz)); i++) {
      sum += Math.pow(10, spec[i] / 10); n++;
    }
    return 10 * Math.log10(sum / Math.max(1, n) + 1e-14);
  }
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /** شكل الفم من الطيف (عتبات معايَرة على تسجيلات المحطة نفسها) */
  function shapeFrom(an, r) {
    if (spec.length !== an.frequencyBinCount) spec = new Float32Array(an.frequencyBinCount);
    an.getFloatFrequencyData(spec);
    let o = Math.pow(clamp((r - 0.015) / 0.15), 0.7);
    if (o < 0.04) return { o: 0, w: 0 };
    const d1 = band(an, 150, 900), f2 = band(an, 900, 1800) - d1, f3 = band(an, 1800, 3500) - d1, f4 = band(an, 3500, 7500) - d1;
    const spread = clamp((f3 + 24) / 12), round = clamp((-25 - f2) / 12) * (1 - spread);
    const fric = clamp((f4 + 20) / 12);
    o *= 1 - 0.55 * fric;
    const w = clamp(spread - round + 0.4 * fric, -1, 1);
    return { o, w };
  }

  let minSince = 1, lastOnset = 0;
  /** يُستدعى كل إطار من المؤقّت المشترك */
  function update(now) {
    let target = 0, vis = { o: 0, w: 0 };
    if (state.any) {
      const an = state.kanaan ? state.kanaanAnalyser : state.analyser;
      if (an) {
        const r = rms(an);
        target = Math.min(1, Math.max(0, (r - 0.01) * 7));
        if (state.kanaan) vis = shapeFrom(an, r);
      } else {
        target = procedural(now);
        if (state.kanaan) vis = { o: target * syl.shape.o / 0.85, w: syl.shape.w };
      }
    }
    // استجابة سريعة للفتح وأبطأ للإغلاق (أطبع للعين)
    state.level += (target - state.level) * (target > state.level ? 0.55 : 0.25);
    if (state.level < 0.002) state.level = 0;
    const V = state.viseme;
    V.o += (vis.o - V.o) * (vis.o > V.o ? 0.6 : 0.35);
    V.w += (vis.w - V.w) * 0.3;
    // بداية مقطع قوي (للإيماءات): صعود واضح بعد هبوط، بفاصل لا يقل عن ٣٢٠ م.ث
    minSince = Math.min(minSince, V.o);
    if (state.kanaan && V.o > 0.5 && minSince < 0.25 && now - lastOnset > 320) { lastOnset = now; state.onset = now; minSince = 1; }
  }

  return { state, update };
})();

/**
 * فم كنعان المرسوم (SVG) بإحداثيات طبقة الرأس، مائل مع ميل الوجه.
 * ثلاثة متغيرات تكفي لأشكال الكلام: o فتح الفك 0..1 · w العرض (+ ممدود كـ«ي»، − مدوّر كـ«و») · s الابتسامة 0..1
 * في الصمت يظهر الفم المرسوم الأصلي (الابتسامة)، ويحلّ هذا محله بتلاشٍ سريع حين يتكلم.
 */
Kanaan.Mouth = (function () {
  const CX = 218.5, CY = 230, TILT = -15;
  const f = (n) => n.toFixed(2);
  function geom({ o = 0, w = 0, s = 0.6 }) {
    const hw = 35 * (1 + 0.08 * Math.max(w, 0) + 0.42 * Math.min(w, 0));
    const gap = o * 33 * (1 - 0.25 * Math.max(w, 0)) + (w < 0 ? -w * o * 5 : 0);
    const eY = CY - (s - 0.6) * 3;        // الزاويتان (ترتفعان مع الابتسامة)
    const uMid = CY + 7 * s - o * 2.5 + (w < 0 ? w * 3 : 0);  // منتصف الشفة العليا
    const lMid = uMid + gap;              // منتصف الشفة السفلى
    const k = (m) => (m - 0.25 * eY) / 0.75;
    const ru = w < 0 ? 0.62 + 0.25 * -w : 0.55;   // الشكل المدوّر: نقاط تحكم أقرب للزوايا
    const L = [CX - hw, eY], R = [CX + hw, eY];
    return { hw, gap, eY, uMid, lMid, L, R, ku: k(uMid), kl: k(lMid), ru };
  }
  function interior(g) {
    const { L, R, ku, kl, hw, ru } = g;
    return `M${f(L[0])} ${f(L[1])} C${f(CX - hw * 0.5)} ${f(ku)} ${f(CX + hw * 0.5)} ${f(ku)} ${f(R[0])} ${f(R[1])} ` +
      `C${f(CX + hw * ru)} ${f(kl)} ${f(CX - hw * ru)} ${f(kl)} ${f(L[0])} ${f(L[1])}Z`;
  }
  function upper(g, dy) {
    const { L, R, ku, hw } = g;
    return `M${f(L[0])} ${f(L[1] + dy)} C${f(CX - hw * 0.5)} ${f(ku + dy)} ${f(CX + hw * 0.5)} ${f(ku + dy)} ${f(R[0])} ${f(R[1] + dy)}`;
  }
  function lowerLine(g, dy, shrink = 1) {
    const { L, R, kl, hw, ru } = g;
    const a = CX - hw * shrink, b = CX + hw * shrink;
    return `M${f(a)} ${f(L[1] + dy)} C${f(CX - hw * ru * shrink)} ${f(kl + dy)} ${f(CX + hw * ru * shrink)} ${f(kl + dy)} ${f(b)} ${f(R[1] + dy)}`;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function create() {
    const id = 'km' + Math.random().toString(36).slice(2, 7);
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('class', 'kp-mouthsvg');
    s.setAttribute('viewBox', '0 0 340 306');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = `
      <defs>
        <linearGradient id="${id}i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A0807"/><stop offset="1" stop-color="#5C1310"/></linearGradient>
        <radialGradient id="${id}t" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#EE7466"/><stop offset="1" stop-color="#C2413A"/></radialGradient>
        <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E9E0DA"/></linearGradient>
        <clipPath id="${id}c"><path class="km-clip"/></clipPath>
        <filter id="${id}b" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="1.3"/></filter>
        <filter id="${id}s" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation=".55"/></filter>
      </defs>
      <g transform="rotate(${TILT} ${CX} ${CY})">
        <path class="km-lowlip" fill="none" stroke="#F3A07E" stroke-width="4.5" stroke-linecap="round" opacity=".55" filter="url(#${id}b)"/>
        <g class="km-open" filter="url(#${id}s)">
          <path class="km-in" fill="url(#${id}i)"/>
          <g clip-path="url(#${id}c)">
            <ellipse class="km-tongue" fill="url(#${id}t)"/>
            <path class="km-teeth" fill="url(#${id}w)"/>
          </g>
          <path class="km-edge" fill="none" stroke="#3E0E0A" stroke-width="2.1" stroke-linejoin="round" opacity=".85"/>
        </g>
        <path class="km-line" fill="none" stroke="#7A2A1F" stroke-width="3" stroke-linecap="round" filter="url(#${id}s)"/>
        <path class="km-corner" fill="none" stroke="#C86A55" stroke-width="2" stroke-linecap="round" opacity=".5" filter="url(#${id}b)"/>
      </g>`;
    const q = (c) => s.querySelector(c);
    const parts = { inn: q('.km-in'), clip: q('.km-clip'), tongue: q('.km-tongue'), teeth: q('.km-teeth'), edge: q('.km-edge'),
      line: q('.km-line'), low: q('.km-lowlip'), open: q('.km-open'), corner: q('.km-corner') };
    return { node: s, set: (p) => draw(parts, p) };
  }
  function draw(P, p) {
    const g = geom(p);
    const shut = g.gap < 1.6;
    const t = Math.min(1, Math.max(0, (g.gap - 1.2) / 2.5)); // انتقال ناعم مغلق ← مفتوح
    P.open.setAttribute('opacity', f(t));
    P.line.setAttribute('opacity', f(1 - t));
    if (t > 0) {
      const d = interior(g);
      P.inn.setAttribute('d', d); P.clip.setAttribute('d', d); P.edge.setAttribute('d', d);
      const th = Math.min(6.5, 1.2 + g.gap * 0.24, g.gap * 0.55);
      // الأسنان العليا: شريط يتبع الشفة العليا
      P.teeth.setAttribute('d', upper(g, -3) + ` L${f(g.R[0])} ${f(g.R[1] + th)} ` +
        `C${f(CX + g.hw * 0.5)} ${f(g.ku + th)} ${f(CX - g.hw * 0.5)} ${f(g.ku + th)} ${f(g.L[0])} ${f(g.L[1] + th)}Z`);
      P.tongue.setAttribute('cx', f(CX + 3)); P.tongue.setAttribute('cy', f(g.lMid + 1));
      P.tongue.setAttribute('rx', f(g.hw * 0.62)); P.tongue.setAttribute('ry', f(Math.max(1, g.gap * 0.45)));
    }
    P.line.setAttribute('d', upper(g, g.gap / 2));
    P.low.setAttribute('d', lowerLine(g, 4.2, 0.62));
    P.corner.setAttribute('d', `M${f(g.L[0] - 2)} ${f(g.L[1] - 2.5)} q2 2 1.5 4 M${f(g.R[0] + 2)} ${f(g.R[1] - 2.5)} q-2 2 -1.5 4`);
    P.corner.setAttribute('opacity', f(0.15 + 0.4 * (p.s || 0)));
  }
  return { create, geom };
})();

Kanaan.Puppet = (function () {
  // المسارات مكتوبة كاملة (لا تُركَّب) كي تجدها أداة «تنزيل المحطة» فتضمّ الصور داخل الملف
  const HEAD = { x: 152, y: 226, w: 340, h: 306, pivot: [178, 334] };
  const MOUTH = { x: 328, y: 438, w: 86, h: 58, originY: 14 };
  const HAND = { x: 558, y: 494, w: 104, h: 110, pivot: [8, 98] };
  // الحاجبان طبقتان منفصلتان (بإحداثيات طبقة الرأس)، وتحتهما بشرة مرمَّمة في head-face.webp
  const BROWS = [
    { src: 'assets/scene/brow-l.webp', x: 106, y: 125, w: 57, h: 52 },
    { src: 'assets/scene/brow-r.webp', x: 214, y: 100, w: 58, h: 37 }
  ];
  // الجفنان بإحداثيات طبقة الرأس (ألوان البشرة مأخوذة من الرسم فوق العين وتحتها)
  const EYES = [
    { cx: 155, cy: 196, rx: 32, ry: 26, top: '#F0915C', bottom: '#F88A5E' },
    { cx: 250, cy: 168, rx: 23, ry: 26, top: '#FA9E68', bottom: '#F9986E' }
  ];

  const instances = new Set();
  let expr = null;
  const NS = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function lids() {
    const s = svg('svg', { class: 'kp-lids', width: HEAD.w, height: HEAD.h, viewBox: `0 0 ${HEAD.w} ${HEAD.h}`, 'aria-hidden': 'true' });
    const defs = svg('defs', {});
    s.append(defs);
    return {
      node: s,
      groups: EYES.map((e, i) => {
        const gid = `kpLid${i}${Math.random().toString(36).slice(2, 7)}`;
        const grad = svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
        grad.append(svg('stop', { offset: 0, 'stop-color': e.top }), svg('stop', { offset: 1, 'stop-color': e.bottom }));
        defs.append(grad);
        const g = svg('g', { class: 'kp-lid', style: `transform-origin:${e.cx}px ${e.cy - e.ry}px` });
        g.append(
          svg('ellipse', { cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry, fill: `url(#${gid})` }),
          // خط الرموش عند إغلاق العين
          svg('path', { d: `M${e.cx - e.rx + 2} ${e.cy + 2} Q${e.cx} ${e.cy + e.ry * 0.95} ${e.cx + e.rx - 2} ${e.cy + 2}`, fill: 'none', stroke: '#2A160C', 'stroke-width': 4, 'stroke-linecap': 'round' }));
        s.append(g);
        return g;
      })
    };
  }

  /** يركّب طبقات كنعان داخل حاوية بإحداثيات الرسم الأصلي */
  function mount(canvas, { hand = true, plate = true } = {}) {
    const el = Kanaan.UI.el;
    if (plate) {
      canvas.append(el('picture', null,
        el('source', { srcset: 'assets/scene/plate.webp', type: 'image/webp' }),
        el('img.kp-plate', { src: 'assets/scene/plate.jpg', alt: '', width: 1672, height: 941, draggable: 'false' })));
    }
    const handEl = hand ? el('img.kp-hand', {
      src: 'assets/scene/hand.webp', alt: '', draggable: 'false',
      style: `left:${HAND.x}px;top:${HAND.y}px;width:${HAND.w}px;height:${HAND.h}px;transform-origin:${HAND.pivot[0]}px ${HAND.pivot[1]}px`
    }) : null;
    // الفم: الابتسامة المرسومة الأصلية في الصمت، والفم المتحرك (SVG) أثناء الكلام
    const mouth = el('div.kp-mouth', {
      style: `left:${MOUTH.x - HEAD.x}px;top:${MOUTH.y - HEAD.y}px;width:${MOUTH.w}px;height:${MOUTH.h}px;transform-origin:50% ${MOUTH.originY}px`
    }, el('img', { src: 'assets/scene/mouth.webp', alt: '', draggable: 'false' }));
    const talkMouth = Kanaan.Mouth.create();
    talkMouth.node.style.opacity = '0';
    const brows = BROWS.map((b) => el('img.kp-brow', {
      src: b.src, alt: '', draggable: 'false', style: `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`
    }));
    const l = lids();
    const head = el('div.kp-head', {
      style: `left:${HEAD.x}px;top:${HEAD.y}px;width:${HEAD.w}px;height:${HEAD.h}px;transform-origin:${HEAD.pivot[0]}px ${HEAD.pivot[1]}px`
    }, el('img', { src: 'assets/scene/head-face.webp', alt: '', draggable: 'false' }), ...brows, mouth, talkMouth.node, l.node);
    if (handEl) canvas.append(handEl);
    canvas.append(head);

    const inst = {
      head, mouth, talkMouth, brows, hand: handEl, lids: l.groups, canvas,
      blinkAt: performance.now() + 1500 + Math.random() * 2000, blinkT: -1,
      T: 0, nod: 0, nodV: 0, brow: 0, browV: 0, handA: 0, handV: 0, present: 0, presentAt: 0, lastOnset: 0, wasTalking: false,
      phase: Math.random() * 1000
    };
    instances.add(inst);
    ensureTicker();
    return {
      destroy() { instances.delete(inst); },
      /** دخول هادئ عند فتح الصفحة */
      enter() { head.classList.add('kp-enter'); handEl && handEl.classList.add('kp-enter'); }
    };
  }

  /** صورة رمزية مقصوصة على الرأس (للمرشد في الشاشات الأخرى) */
  function avatar(size = 88) {
    const el = Kanaan.UI.el;
    const crop = { x: 160, y: 236, size: 310 };
    const canvas = el('div.kp-canvas', { style: `transform: translate(${-crop.x}px, ${-crop.y}px)` });
    // .kp-avatar بحجم القصّ الأصلي ثم يُصغَّر رقميًا إلى الحجم المطلوب
    const inner = el('div.kp-avatar-inner', { style: `transform: scale(${size / crop.size})` }, canvas);
    const wrap = el('div.kp-avatar', { style: `width:${size}px;height:${size}px` }, inner);
    wrap._puppet = mount(canvas, { hand: false });
    return wrap;
  }

  /* ---------- المؤقّت المشترك ---------- */
  let raf = 0, last = 0;
  function ensureTicker() { if (!raf) raf = requestAnimationFrame(tick); }

  /** نابض مخمَّد: يعطي الإيماءات ارتدادًا طبيعيًا بدل الحركة الآلية */
  function spring(p, key, vKey, target, k, damp, dt) {
    const a = (target - p[key]) * k - p[vKey] * damp;
    p[vKey] += a * dt;
    p[key] += p[vKey] * dt;
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    Kanaan.Voice.update(now);
    const V = Kanaan.Voice.state;
    const calm = Kanaan.Motion.calm;
    const talk = V.kanaan;
    const vis = V.viseme;

    for (const p of instances) {
      if (!p.canvas.isConnected) continue;
      const t = (now + p.phase) / 1000;
      // T: غلاف «يتكلم الآن» (يدخل بسرعة ويخرج بهدوء)
      p.T += ((talk ? 1 : 0) - p.T) * (talk ? 0.25 : 0.08);
      const T = p.T;

      // ١) الفم: تلاشٍ متقاطع بين الابتسامة الأصلية والفم المتحرك
      const mT = Math.min(1, T * 1.6);
      p.mouth.style.opacity = (1 - mT).toFixed(3);
      p.talkMouth.node.style.opacity = mT.toFixed(3);
      if (mT > 0.001) {
        // حين يُنهي الجملة يعود الفم تدريجيًا إلى شكل الابتسامة الأصلية فيتطابق التلاشي
        const rest = 1 - Math.min(1, T * 1.25);
        p.talkMouth.set({
          o: vis.o * (1 - rest) + 0.85 * rest,
          w: vis.w * (1 - rest),
          s: 0.55 + 0.45 * rest + (expr && expr.kind === 'happy' ? 0.3 : 0)
        });
      }

      // بداية مقطع قوي ← إيماءة (رأس + حاجب + يد)
      const onset = talk && V.onset !== p.lastOnset;
      if (onset) {
        p.lastOnset = V.onset;
        const strong = Math.random() < 0.45;
        if (!calm) {
          p.nodV += strong ? 9 : 5;
          if (strong) p.browV -= 6;
          p.handV += strong ? -26 : -12;
        }
      }
      if (talk && !p.wasTalking && !calm) { p.browV -= 9; p.present = 1; p.presentAt = now; }  // رفعة حاجبين عند بدء الكلام
      if (!talk && p.wasTalking && !calm) p.nodV += 6;   // إيماءة ختام
      p.wasTalking = talk;

      // ٢) الرأس: تنفّس خفيف في الصمت، وتمايل متغيّر غير دوري أثناء الكلام، وإيماءات نابضية
      spring(p, 'nod', 'nodV', 0, 90, 11, dt);
      let rot = 0, ty = 0;
      if (!calm) {
        ty += 0.7 * Math.sin(t * 2 * Math.PI / 3.8) * (1 - T);                        // تنفّس
        rot += T * (0.9 * Math.sin(t * 1.9) + 0.55 * Math.sin(t * 3.3 + 1.2) + 0.3 * Math.sin(t * 5.1));
        ty += T * (0.6 * Math.sin(t * 2.6 + 0.4) - vis.o * 0.8);
        rot += p.nod * 0.35;
        ty += p.nod * 0.55;
      }
      if (expr) {
        const e = now - expr.t0;
        if (expr.kind === 'happy' && e < 760) ty += 3.2 * Math.abs(Math.sin(Math.PI * e / 380));            // هزّتان فرِحتان
        else if (expr.kind === 'encourage' && e < 1400) rot += 2.6 * Math.sin(Math.PI * Math.min(1, e / 1400)); // ميل مشجّع
        else if (expr.kind === 'ask' && e < 1400) rot -= 2.2 * Math.sin(Math.PI * Math.min(1, e / 1400));
        else if (e > 1400) expr = null;
      }
      p.head.style.transform = `translateY(${ty.toFixed(2)}px) rotate(${rot.toFixed(3)}deg)`;

      // ٣) الحاجبان: يرتفعان قليلًا مع الحماس وبداية الكلام والسؤال
      let browBase = calm ? 0 : -1.2 * T;
      if (expr && (expr.kind === 'ask' || expr.kind === 'happy')) browBase -= 2.5;
      spring(p, 'brow', 'browV', browBase, 120, 14, dt);
      const by = Math.max(-5, Math.min(1.5, p.brow));
      p.brows[0].style.transform = `translateY(${by.toFixed(2)}px)`;
      p.brows[1].style.transform = `translateY(${(by * (expr && expr.kind === 'ask' ? 1.35 : 1)).toFixed(2)}px)`;

      // ٤) اليد: كفّ مفتوحة تقدّم الكلام عند بدايته، ونبضات صغيرة مع المقاطع القوية، ثم تهدأ
      if (p.hand) {
        if (p.present > 0) p.present = Math.max(0, 1 - (now - p.presentAt) / 1600);
        if (talk && !calm && p.present === 0 && Math.random() < dt / 4.5) { p.present = 1; p.presentAt = now; } // كل ٤–٥ ث تقريبًا
        const presentA = -7 * Math.sin(Math.PI * Math.min(1, (1 - p.present)));
        const idle = calm ? 0 : T * 1.2 * Math.sin(t * 1.7);
        spring(p, 'handA', 'handV', (p.present > 0 ? presentA : 0) + idle, 60, 9, dt);
        const a = Math.max(-9, Math.min(3, p.handA));
        p.hand.style.transform = `rotate(${a.toFixed(3)}deg)`;
      }

      // الرمش: كل ٢٫٥–٦ ث، وأحيانًا رمشة مزدوجة؛ يتوقف مع «أوقف الحركة»
      if (!Kanaan.Motion.paused) {
        if (p.blinkT < 0 && now >= p.blinkAt) p.blinkT = now;
        if (p.blinkT >= 0) {
          const bt = (now - p.blinkT) / 170;
          const s = bt >= 1 ? 0 : Math.sin(Math.PI * bt);
          p.lids.forEach((g) => { g.style.transform = `scaleY(${s.toFixed(3)})`; });
          if (bt >= 1) {
            p.blinkT = -1;
            p.blinkAt = now + (Math.random() < 0.18 ? 180 : 2500 + Math.random() * 3500);
          }
        }
      } else p.lids.forEach((g) => { g.style.transform = 'scaleY(0)'; });
    }
  }

  /** تعبير قصير يظهر على كل نسخ كنعان المرئية */
  function express(kind) {
    if (Kanaan.Motion.calm && kind !== 'happy') return;
    expr = { kind, t0: performance.now() };
  }

  return { mount, avatar, express, HEAD, MOUTH, HAND };
})();
