/**
 * الاستوديو — الصفحة الرئيسية الحيّة.
 * الرسم المرجعي مقسّم إلى طبقات، وفوق كل عنصر مرسوم عنصر حقيقي في موضعه نفسه:
 *
 *   العنوان واللافتة ......... نص حقيقي (h1) فوق لوح الخشب
 *   فقاعة الكلام ............. نص حقيقي تُظلَّل كلماته أثناء الكلام (ربط المنطوق بالمكتوب)
 *   موجات الهوائي ............ SVG: تتنفس بهدوء، وتنشط مع الصوت
 *   شاشة الراديو ............. خط هادئ، وموجة صوتية حيّة أثناء الصوت
 *   الميكروفون ............... توهّج ينبض مع مستوى صوت كنعان
 *   الساعة ................... الساعة المطرّزة نفسها، بعقارب حقيقية تتبع الوقت
 *   ابدأ الاستماع ............ زر حقيقي؛ أشعة الانتباه تظهر بعد انتهاء الترحيب فقط
 *   أزرار المكتب ............. عالم المغامر · إنجازاتي · تقدمي · للكبار (أدوات الكبار: دليل المعلم، عن المحطة، الوصول…)
 *                              («عالم المغامر» يظهر فقط إن كانت الميزة مفعّلة: Kanaan.Adventure.enabled())
 *
 * الإحداثيات بوحدات الرسم الأصلي (1672×941). على الهاتف تُقصّ اللقطة على كنعان والراديو،
 * وتنتقل اللافتة والساعة والأزرار والنص إلى أعلى/أسفل المشهد بحجم مقروء.
 */
Kanaan.Studio = (function () {
  const { el } = Kanaan.UI;
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1672, H = 941;
  const MOBILE_VIEW = { x: 135, y: 212, w: 840, h: 560 };
  const CLOCK = { x: 1290, y: 100, size: 280 }; // أصغر من الرسم الأصلي حتى لا تنافس كنعان

  const pos = (x, y, w, h) => `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;

  /* ---------- عقارب الساعة بأسلوب الرسم: سوداء مدبّبة مع ورقتي زيتون، ومركز مطرّز ---------- */
  function clockHands() {
    const hand = (cls, len, w) => `<g class="${cls}">
      <path d="M${-w} 10 L0 ${-len} L${w} 10 Z" fill="#1E1410"/>
      <ellipse cx="-9" cy="${-len * 0.55}" rx="9" ry="3.6" fill="#5E7A35" transform="rotate(-35 -9 ${-len * 0.55})"/>
      <ellipse cx="9" cy="${-len * 0.62}" rx="9" ry="3.6" fill="#6F8A44" transform="rotate(35 9 ${-len * 0.62})"/></g>`;
    let stitch = '';
    for (let i = 0; i < 16; i++) {
      stitch += `<rect x="-2.4" y="-2.4" width="4.8" height="4.8" fill="${i % 2 ? '#A4161A' : '#2F6B3A'}" transform="rotate(${i * 22.5}) translate(0 -27) rotate(45)"/>`;
    }
    return `<svg class="st-hands" viewBox="-195 -195 390 390" aria-hidden="true">
      <circle r="36" fill="#F7EEDC"/>${stitch}
      ${hand('clk-h', 104, 7)}${hand('clk-m', 140, 5.5)}
      <circle r="14" fill="url(#clkGold)"/>
      <defs><radialGradient id="clkGold" cx=".35" cy=".35"><stop offset="0" stop-color="#FFF0A8"/><stop offset=".6" stop-color="#E7B333"/><stop offset="1" stop-color="#A9740F"/></radialGradient></defs>
    </svg>`;
  }

  function antennaSVG() {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 140 130');
    s.setAttribute('aria-hidden', 'true');
    s.classList.add('st-waves');
    let arcs = '';
    [20, 34, 48].forEach((r, i) => {
      // قوس عمودي على كل جانب من رأس الهوائي
      const d = (side) => `M${70 + side * r * 0.62} ${62 - r * 0.78} Q${70 + side * r * 1.12} 62 ${70 + side * r * 0.62} ${62 + r * 0.78}`;
      arcs += `<path class="st-arc" style="--i:${i}" d="${d(-1)}"/><path class="st-arc" style="--i:${i}" d="${d(1)}"/>`;
    });
    s.innerHTML = `${arcs}<circle class="st-tip" cx="70" cy="62" r="10"/>`;
    return s;
  }

  const ICONS = {
    about: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#4A2A12"/><circle cx="24" cy="14" r="3.6" fill="#FFE7A3"/><rect x="20.5" y="20" width="7" height="17" rx="3" fill="#FFE7A3"/></svg>',
    teacher: '<svg viewBox="0 0 48 48"><path d="M4 11c7-2 14-1 20 4v26c-6-5-13-6-20-4z" fill="#F2B233" stroke="#4A2A12" stroke-width="3" stroke-linejoin="round"/><path d="M44 11c-7-2-14-1-20 4v26c6-5 13-6 20-4z" fill="#F2B233" stroke="#4A2A12" stroke-width="3" stroke-linejoin="round"/><path d="M9 18c4-1 8 0 11 2M9 24c4-1 8 0 11 2M39 18c-4-1-8 0-11 2M39 24c-4-1-8 0-11 2" stroke="#4A2A12" stroke-width="2" fill="none"/></svg>',
    progress: '<svg viewBox="0 0 48 48"><rect x="6" y="28" width="9" height="14" rx="2" fill="#4A2A12"/><rect x="19.5" y="19" width="9" height="23" rx="2" fill="#4A2A12"/><rect x="33" y="8" width="9" height="34" rx="2" fill="#4A2A12"/></svg>',
    tools: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="13" fill="none" stroke="#4A2A12" stroke-width="7" stroke-dasharray="6 4.2"/><circle cx="24" cy="24" r="10" fill="#F2B233" stroke="#4A2A12" stroke-width="3"/><circle cx="24" cy="24" r="3.5" fill="#4A2A12"/></svg>',
    achievements: '<svg viewBox="0 0 48 48"><path d="M14 6h20v12a10 10 0 0 1-20 0z" fill="#F2B233" stroke="#4A2A12" stroke-width="3"/><path d="M14 10H6c0 8 4 12 9 12M34 10h8c0 8-4 12-9 12" fill="none" stroke="#4A2A12" stroke-width="3"/><path d="M24 28v7M16 42h16l-2-7H18z" fill="#4A2A12" stroke="#4A2A12" stroke-width="3" stroke-linejoin="round"/><path d="M24 10l1.8 3.7 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" fill="#4A2A12"/></svg>'
  };

  // غصن زيتون بأسلوب لافتة الهوية: ساق ذهبية وأوراق عريضة بتدرّج أخضر فاتح (الغصن الأيسر؛ الأيمن معكوس)
  const SPRIG = '<svg viewBox="0 0 110 70"><defs><linearGradient id="olvG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DDE873"/><stop offset=".5" stop-color="#A6C23F"/><stop offset="1" stop-color="#6F9026"/></linearGradient></defs><path d="M98 52 Q56.0 27.0 18 24" fill="none" stroke="#B9822E" stroke-width="2.8" stroke-linecap="round"/><g transform="translate(82.9 43.9) rotate(-108)"><path d="M0 0 C7.2 -9.0 18.0 -9.0 24 0 C18.0 8.1 7.2 8.1 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q12.0 -.8 20 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g><g transform="translate(72.8 39.0) rotate(-206)"><path d="M0 0 C8.4 -10.0 21.0 -10.0 28 0 C21.0 9.0 8.4 9.0 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q14.0 -.8 24 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g><g transform="translate(60.2 33.6) rotate(-116)"><path d="M0 0 C9.3 -11.0 23.2 -11.0 31 0 C23.2 9.9 9.3 9.9 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q15.5 -.8 27 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g><g transform="translate(49.3 29.8) rotate(-200)"><path d="M0 0 C9.9 -11.5 24.8 -11.5 33 0 C24.8 10.3 9.9 10.3 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q16.5 -.8 29 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g><g transform="translate(37.5 26.5) rotate(-124)"><path d="M0 0 C9.9 -11.5 24.8 -11.5 33 0 C24.8 10.3 9.9 10.3 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q16.5 -.8 29 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g><g transform="translate(27.4 24.4) rotate(-192)"><path d="M0 0 C9.3 -11.0 23.2 -11.0 31 0 C23.2 9.9 9.3 9.9 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q15.5 -.8 27 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g><g transform="translate(15.7 22.3) rotate(-160)"><path d="M0 0 C9.0 -10.5 22.5 -10.5 30 0 C22.5 9.5 9.0 9.5 0 0Z" fill="url(#olvG)" stroke="#5F7F1E" stroke-width=".6"/><path d="M2 0 Q15.0 -.8 26 0" fill="none" stroke="#F1F6B8" stroke-width="1" opacity=".7"/></g></svg>';

  function create({ ep, onStart }) {
    const text = ep.script.welcome;
    const canvas = el('div.kp-canvas.st-canvas');
    const puppet = Kanaan.Puppet.mount(canvas);

    // كلمات الفقاعة مع مواقعها في النص (لتظليل الكلمة المنطوقة)
    const words = [];
    let idx = 0;
    const bubbleText = el('p.st-bubble-text', { id: 'st-greeting' });
    text.split(/(\s+)/).forEach((tok) => {
      if (/^\s+$/.test(tok)) {
        // سطر جديد بعد كل جملة (كما في الرسم المرجعي)
        const prev = words[words.length - 1];
        bubbleText.append(prev && /[!.…؟]$/.test(prev.s.textContent) ? el('br') : tok);
        idx += tok.length;
        return;
      }
      const s = el('span.st-w', null, tok);
      words.push({ s, from: idx, to: idx + tok.length });
      bubbleText.append(s);
      idx += tok.length;
    });

    const title = el('h1.st-title', { id: 'welcome-title', tabindex: '-1' }, el('span', null, 'محطة كنعان'), el('span', null, 'للحروف'));
    const ribbon = el('p.st-ribbon', null, 'اسمع … اكتشف … انطق … ابنِ الكلمة');
    const sign = el('div.st-sign', null, title, ribbon);

    const radioScreen = el('canvas.st-radio-screen', { width: 384, height: 146, 'aria-hidden': 'true', style: pos(700, 563, 192, 73) });
    const wave = Kanaan.UI.waveView(radioScreen);
    const waves = antennaSVG();
    waves.setAttribute('style', pos(780, 388, 140, 130));
    const micGlow = el('div.st-mic-glow', { 'aria-hidden': 'true', style: pos(437, 515, 150, 150) });

    /* ---------- الساعة ---------- */
    const tip = el('span.st-clock-tip', { role: 'status' });
    const clock = el('button.st-clock', { type: 'button', 'aria-label': 'ساعة المحطة' },
      el('img', { src: 'assets/scene/clock.webp', alt: '', draggable: 'false' }));
    clock.insertAdjacentHTML('beforeend', clockHands());
    // «● على الهواء الآن»: جزء من الساعة، يفتح الرسالة نفسها عند الضغط
    const onAir = el('button.st-onair', { type: 'button', 'aria-describedby': 'st-clock-tip' },
      el('span.st-onair-dot', { 'aria-hidden': 'true' }), 'على الهواء الآن');
    tip.id = 'st-clock-tip';
    const clockWrap = el('div.st-clock-wrap', null, clock, onAir, tip);
    let tipTimer = 0;
    const showTip = (sticky) => {
      tip.textContent = 'أنت الآن على الهواء مع كنعان';
      clockWrap.classList.add('show-tip');
      clearTimeout(tipTimer);
      if (sticky) tipTimer = setTimeout(() => clockWrap.classList.remove('show-tip'), 3200);
    };
    const hideTip = () => clockWrap.classList.remove('show-tip');
    clock.addEventListener('mouseenter', () => showTip(false));
    clock.addEventListener('mouseleave', hideTip);
    clock.addEventListener('focus', () => showTip(false));
    clock.addEventListener('blur', hideTip);
    clock.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); showTip(true); });
    onAir.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); showTip(true); });

    function tickClock() {
      const d = new Date();
      const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
      const set = (c, deg) => clock.querySelector(c).setAttribute('transform', `rotate(${deg.toFixed(2)})`);
      set('.clk-h', h * 30); set('.clk-m', m * 6); // دون عقرب ثوانٍ: حركة مستمرة لا تخدم التعلّم
      clock.setAttribute('aria-label', `ساعة المحطة، الوقت الآن ${d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}`);
    }
    tickClock();
    const clockTimer = setInterval(tickClock, 15000);

    /* ---------- زر البدء + أشعة الانتباه (بعد الترحيب فقط) ---------- */
    let starting = false;
    async function begin() {
      if (starting) return;
      starting = true;
      journey && journey.cancel();
      dismissHint();
      dropWaiter();
      Kanaan.Sound.unlock();
      Kanaan.Sound.stop();
      // فكّ ترميز تسجيلات هذه الرسالة فقط (لا كل المحطة: على الهاتف يخنق الاتصال والذاكرة)،
      // بالروابط نفسها التي تُشغَّل (مع ?v=) حتى يُعاد استخدامها مباشرة
      const M = Kanaan.AudioManifest || { files: [] };
      const lt = [ep.letter].concat((ep.phonemeActivity && ep.phonemeActivity.options) || [])
        .map((l) => Kanaan.AudioLib.fileKey(l));
      const mine = M.files.filter((f) => f.startsWith(`letters/${ep.id}/`) || f.startsWith('common/')
        || lt.some((k) => f === `phonemes/${k}.mp3` || f === `listen/${k}.mp3`));
      Kanaan.Sound.preload(mine.map((f) => M.base + f + (M.ver && M.ver[f] ? '?v=' + M.ver[f] : '')));
      startWrap.classList.add('is-pressed');
      // كنعان يبدأ الكلام هنا في الاستوديو: تتحرك شفتاه وموجات الراديو، ثم ينطلق المسار
      await Promise.race([
        Kanaan.Sound.say(ep.script.go, { who: 'kanaan', cue: Kanaan.AudioLib.lineCue(ep, 'script.go') }),
        Kanaan.UI.wait(2600)
      ]);
      onStart();
    }
    const start = el('button.st-start', { type: 'button', onclick: begin },
      el('span.st-start-play', { 'aria-hidden': 'true' }), el('span.st-start-label', null, 'ابدأ الاستماع'));
    const rays = el('div.st-rays', { 'aria-hidden': 'true', html:
      '<svg viewBox="0 0 150 75"><g stroke="#FFC94A" stroke-width="9" stroke-linecap="round"><line x1="75" y1="8" x2="75" y2="34"/><line x1="40" y1="16" x2="51" y2="40"/><line x1="110" y1="16" x2="99" y2="40"/><line x1="8" y1="44" x2="28" y2="54"/><line x1="142" y1="44" x2="122" y2="54"/></g></svg>' });
    const startWrap = el('div.st-start-wrap', null, rays, start);

    /* ---------- ترحيب الزيارة الأولى (مرة واحدة على هذا الجهاز) ----------
       بطاقة صغيرة بجانب زر البدء لا فوقه، وحلقة ضوء هادئة حول الزر.
       لا صوت إضافي: ترحيب كنعان المسجَّل يكفي. تُغلق بـ ✕ أو بالضغط على «ابدأ الاستماع». */
    const ONBOARD_KEY = 'kanaan:onboarded';
    let firstVisit = false;
    try {
      firstVisit = !localStorage.getItem(ONBOARD_KEY);
      if (firstVisit) localStorage.setItem(ONBOARD_KEY, '1');
    } catch (e) { /* تخزين غير متاح: لا ترحيب أول */ }
    let hint = null, hintFace = null;
    const hintArrow = el('span.st-hint-arrow', { 'aria-hidden': 'true' });
    function dismissHint() {
      if (!hint) return;
      hint.remove();
      hint = null;
      if (hintFace && hintFace._puppet) hintFace._puppet.destroy();
      startWrap.classList.remove('is-onboarding');
    }
    if (firstVisit) {
      hintFace = Kanaan.Puppet.avatar(64);
      hint = el('div.st-hint', { role: 'note', 'aria-label': 'ترحيب من كنعان' },
        el('span.st-hint-face', { 'aria-hidden': 'true' }, hintFace),
        el('p.st-hint-text', null, el('b', null, 'أهلًا يا صديقي! 👋'), el('br'), 'اضغط ', el('b', null, '«ابدأ الاستماع»'), ' لنبدأ.'),
        hintArrow,
        el('button.st-hint-close', { type: 'button', 'aria-label': 'إغلاق ترحيب كنعان', title: 'إغلاق', onclick: () => { Kanaan.Sound.sfx('tap'); dismissHint(); } }, '✕'));
      startWrap.classList.add('is-onboarding');
    }

    /* ---------- أزرار المكتب ---------- */
    // أزرار ثانوية هادئة وأصغر: لا تنافس «ابدأ الاستماع»
    // للطفل زرّان فقط (إنجازاتي، تقدمي). كل ما يخصّ الكبار (دليل المعلم، عن المحطة، الوصول،
    // الحركة، التثبيت…) في زر واحد «للكبار» يفتح «أدوات الكبار»: أقل تشتيتًا لطفل لا يقرأ بعد.
    // «عالم المغامر» (إن كانت الميزة مفعّلة): أيقونة مستقلة أول الصف، والأزرار الثلاثة كما هي بعده
    const adventure = !!(Kanaan.Adventure && Kanaan.Adventure.enabled());
    const navDefs = adventure ? [ // ترتيب DOM من اليمين إلى اليسار
      ['adventure', 'عالم المغامر', 1106, 240], ['achievements', 'إنجازاتي', 871, 220], ['progress', 'تقدمي', 636, 220], ['tools', 'للكبار', 401, 220]
    ] : [
      ['achievements', 'إنجازاتي', 978, 220], ['progress', 'تقدمي', 743, 220], ['tools', 'للكبار', 508, 220]
    ];
    const advBadge = el('span.st-nav-badge', { hidden: true }, 'جديد');
    const paintAdvBadge = () => { advBadge.hidden = !(adventure && Kanaan.Adventure.hasNews()); };
    const navBtns = navDefs.map(([id, label, x, w]) => el(`button.st-nav${id === 'tools' ? '.st-nav--adults' : ''}${id === 'adventure' ? '.st-nav--adventure' : ''}`, {
      type: 'button', 'data-x': x, 'data-w': w,
      onclick: () => {
        Kanaan.Sound.sfx('tap');
        if (id === 'adventure') Kanaan.Adventure.open({ onClose: paintAdvBadge });
        else Kanaan.Panels[id]();
      }
    }, el('span.st-nav-icon', { 'aria-hidden': 'true', html: id === 'adventure' ? Kanaan.Adventure.ICON : ICONS[id] }), el('span.st-nav-label', null, label),
      id === 'adventure' ? advBadge : null));
    paintAdvBadge();
    const nav = el('nav.st-navbar', { 'aria-label': 'أقسام المحطة' }, navBtns);

    /* ---------- التحكم: تشغيل/إيقاف صوت كنعان (إيقاف الحركة في «للكبار» ← إمكانية الوصول) ---------- */
    const voiceBtn = el('button.st-ctl.st-voice', { type: 'button', 'aria-controls': 'st-greeting' });

    let talking = false, needsTap = false;
    const paintVoice = () => {
      voiceBtn.replaceChildren(el('span', { 'aria-hidden': 'true' }, talking ? '⏹' : '🔊'), talking ? 'أوقف الصوت' : 'اسمع كنعان');
      voiceBtn.classList.toggle('attention-pulse', needsTap && !talking);
    };

    function highlight(charIndex) {
      words.forEach((w) => {
        w.s.classList.toggle('is-now', charIndex >= w.from && charIndex < w.to + 1);
        if (charIndex >= w.to) w.s.classList.add('is-said');
      });
    }
    const clearHighlight = () => words.forEach((w) => w.s.classList.remove('is-now', 'is-said'));

    // مستمع «أول لمسة تشغّل الترحيب» — يُزال عند البدء أو مغادرة الاستوديو
    let waiter = null;
    function dropWaiter() {
      if (!waiter) return;
      document.removeEventListener('pointerdown', waiter, true);
      document.removeEventListener('keydown', waiter, true);
      waiter = null;
    }

    let seq = 0;   // كل ترحيب جديد (زر «اسمع كنعان») يُبطل ما ينتظره الترحيب السابق
    async function greet() {
      if (talking || starting || !root.isConnected) return;   // بدأ الطفل المسار: لا ترحيب بعد الآن
      const mySeq = ++seq;
      journey && journey.cancel();
      needsTap = false;
      talking = true; paintVoice();
      clearHighlight();
      // تظليل تقديري إن لم يرسل المتصفح مواضع الكلمات
      let gotBoundary = false, est = null, t0 = 0;
      const onVoice = ({ detail }) => {
        if (detail.state !== 'start' || detail.who !== 'kanaan') return;
        t0 = performance.now();
        setTimeout(() => {
          if (gotBoundary || !talking) return;
          est = setInterval(() => highlight(Math.floor((performance.now() - t0) / 78)), 120);
        }, 700);
      };
      window.addEventListener('kanaan:voice', onVoice);
      const r = await Kanaan.Sound.say(text, {
        who: 'kanaan',
        cue: 'common/script.welcome', // assets/audio/common/script.welcome.mp3 إن وُجد
        onWord: (ci) => { gotBoundary = true; highlight(ci); }
      });
      window.removeEventListener('kanaan:voice', onVoice);
      clearInterval(est);
      talking = false;
      if (r === 'blocked') {
        // المتصفح يمنع الصوت قبل أول لمسة: أول لمسة على المشهد تشغّل الترحيب
        needsTap = true;
        dropWaiter();
        waiter = (e) => {
          if (e.target.closest && e.target.closest('button, a, dialog')) return;
          dropWaiter();
          if (!root.isConnected) return;   // غادرنا الاستوديو: لا ترحيب في مكان آخر
          Kanaan.Sound.unlock();
          greet();
        };
        document.addEventListener('pointerdown', waiter, true);
        document.addEventListener('keydown', waiter, true);
      } else {
        words.forEach((w) => { w.s.classList.remove('is-now'); w.s.classList.add('is-said'); });
        const here = () => !starting && root.isConnected && seq === mySeq;
        // ١) دعوة «رحلتي» بعد الترحيب مباشرة (مرة في كل فتح للموقع، وإن لم يوقف الطفل الترحيب)،
        //    ثم انتظار اختياره: يشاهد الفيلم ويغلقه، أو تمضي ٨ ثوانٍ دون أن يفتحه
        let quiet = false;
        if (journey && r !== 'stopped' && here() && journey.shouldInvite()) {
          talking = true; paintVoice();
          const ri = await journey.invite({ still: here });
          talking = false; paintVoice();
          if (ri === 'stopped') quiet = true;   // أوقف الطفل الصوت: لا كلام بعده
          else if (here()) {
            const wait = journey.waitChoice(8000);
            // رابط العرض (‎?demo): يُفتح الفيلم وحده بعد ثانية من ظهور الفقاعة
            if (journey.demo) setTimeout(() => { if (here()) journey.openFilm(); }, 1200);
            await wait;
          }
        }
        // ٢) ثم يدعو كنعان الطفل إلى زر البدء (في كل زيارة؛ النص يطابق بطاقة الزيارة الأولى)، مع أشعة الانتباه
        if (here()) {
          startWrap.classList.add('call-attention');
          if (!quiet) {
            talking = true; paintVoice();
            await Kanaan.Sound.say('أهلًا يا صديقي! اضغط «ابدأ الاستماع» لنبدأ.', { who: 'kanaan', cue: 'common/ui.onboard' });
            talking = false;
          }
        }
      }
      paintVoice();
    }
    voiceBtn.addEventListener('click', () => {
      if (talking) { Kanaan.Sound.stop(); return; }
      Kanaan.Sound.unlock();
      greet();
    });
    paintVoice();

    /* ---------- استجابة المشهد للصوت ---------- */
    let raf = 0, live = null;
    function frame() {
      raf = requestAnimationFrame(frame);
      const V = Kanaan.Voice.state;
      waves.style.setProperty('--lv', V.level.toFixed(3));
      micGlow.style.opacity = V.kanaan ? (0.25 + V.level * 0.75).toFixed(3) : '0';
      if (V.any !== live) {
        live = V.any;
        waves.classList.toggle('is-live', live);
        radioScreen.classList.toggle('is-live', live);
        if (live) (V.analyser ? wave.live(V.analyser) : wave.speech()); else wave.idle();
      }
    }
    raf = requestAnimationFrame(frame);

    /* ---------- التخطيط ---------- */
    const bubbleBtn = el('button.st-bubble-btn', { type: 'button', 'aria-label': 'اسمع كنعان', onclick: () => voiceBtn.click() }, '🔊');
    const bubble = el('div.st-bubble', { style: pos(462, 280, 326, 196) }, bubbleText, bubbleBtn);
    canvas.append(radioScreen, waves, micGlow, bubble);
    const frameEl = el('div.st-frame', null, canvas);
    // 🎬 «شاهد رحلتي»: فقاعة صغيرة بجانب كنعان (Kanaan.Journey)؛ لا تغطي الأزرار ولا تحرّك كنعان
    const journey = Kanaan.Journey && Kanaan.Journey.studioEntry ? Kanaan.Journey.studioEntry() : null;
    const top = el('div.st-top');
    const bottom = el('div.st-bottom');
    // «ثبّت التطبيق» يظهر هنا فقط حين يتيحه المتصفح (أندرويد/حاسوب)، بهدوء بين أزرار التحكم
    // الحركة والوصول انتقلت إلى «للكبار»؛ يبقى هنا زر صوت كنعان، و«ثبّت التطبيق» ما دامت المحطة غير مثبّتة
    // «ثبّت التطبيق»: بجانب زر صوت كنعان، يظهر فقط حين لا تكون المحطة مثبّتة بعد (Kanaan.PWA.studioButton)
    const installBtn = Kanaan.PWA && Kanaan.PWA.studioButton ? Kanaan.PWA.studioButton() : null;
    const controls = el('div.st-controls', null, voiceBtn, installBtn);
    // شعار المحطة: رسالة الهوية بنص حقيقي (يقرؤه قارئ الشاشة ويكبر مع النص)
    // لافتة كريمية بإطار ذهبي، وغصنا زيتون على الطرفين (زخرفة فقط: مخفية عن قارئ الشاشة)
    const sprig = (flip) => el('span.st-slogan-sprig' + (flip ? '.is-flip' : ''), { 'aria-hidden': 'true', html: SPRIG });
    const slogan = el('div.st-slogan-wrap', null,
      sprig(true),
      el('p.st-slogan', null, 'بِصَوْتِنا نَتَعَلَّمُ حُروفَ لُغَتِنا… وَنُحافِظُ عَلى هُوِيَّتِنا الفِلَسْطينِيَّةِ'),
      sprig(false));
    // الاعتماد الأكاديمي: نسخة من ذيل الصفحة، بألوان الخلفية الداكنة
    const src = document.getElementById('site-credit');
    const credit = src ? src.cloneNode(true) : null;
    if (credit) { credit.removeAttribute('id'); credit.hidden = false; credit.classList.add('site-credit--studio'); }
    const root = el('div.studio', { role: 'region', 'aria-label': 'استوديو محطة كنعان' }, top, frameEl, bottom);

    let mobile = null;
    function layout() {
      const m = window.innerWidth < 760;
      const avail = root.clientWidth || window.innerWidth;
      if (m !== mobile) {
        mobile = m;
        root.classList.toggle('is-mobile', m);
        if (journey) {
          journey.node.classList.toggle('is-mobile', m);
          if (m) { journey.node.removeAttribute('style'); frameEl.append(journey.node); }
          else { journey.node.setAttribute('style', pos(22, 64, 300, 110)); canvas.append(journey.node); }
        }
        if (m) {
          top.append(sign, clockWrap);
          if (hint) { hintArrow.textContent = '👇'; bottom.append(bubbleText, hint, startWrap, nav, controls); } else bottom.append(bubbleText, startWrap, nav, controls);
          bottom.append(slogan);
          if (credit) bottom.append(credit);
          navBtns.forEach((b) => b.removeAttribute('style'));
        } else {
          canvas.append(sign, clockWrap, startWrap, nav);
          if (hint) { hintArrow.textContent = '☝️'; hint.setAttribute('style', `left:940px;top:694px;width:600px`); canvas.append(hint); }
          bubble.prepend(bubbleText);
          navBtns.forEach((b) => b.setAttribute('style', pos(+b.dataset.x, 806, +b.dataset.w, 76)));
          top.replaceChildren();
          bottom.replaceChildren(controls, slogan);
          if (credit) bottom.append(credit);
        }
      }
      if (m) {
        const v = MOBILE_VIEW, k = avail / v.w;
        canvas.style.transform = `scale(${k}) translate(${-v.x}px, ${-v.y}px)`;
        canvas.style.setProperty('--k', k);   // تستخدمه CSS لإبقاء مناطق اللمس ≥ 44px بعد التصغير
        frameEl.style.width = `${avail}px`;
        frameEl.style.height = `${v.h * k}px`;
      } else {
        const k = Math.min(avail / W, (window.innerHeight - 128) / H);
        canvas.style.transform = `scale(${k})`;
        canvas.style.setProperty('--k', k);
        frameEl.style.width = `${W * k}px`;
        frameEl.style.height = `${H * k}px`;
      }
    }
    window.addEventListener('resize', layout);

    return {
      node: root,
      title,
      mounted() { layout(); puppet.enter(); },
      greet,
      destroy() {
        dismissHint();
        dropWaiter();
        cancelAnimationFrame(raf);
        clearInterval(clockTimer);
        clearTimeout(tipTimer);
        window.removeEventListener('resize', layout);
        wave.destroy();
        puppet.destroy();
      }
    };
  }

  return { create, CLOCK };
})();
