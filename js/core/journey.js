/**
 * 🎬 «رحلتي» — الفيلم التعريفي بكنعان، يدعو إليه كنعان نفسه بعد ترحيبه في الاستوديو.
 *
 *  - الدعوة: بعد انتهاء الترحيب الأصلي (وجملة «اضغط ابدأ الاستماع») يقول كنعان:
 *    «بالمناسبة يا أصدقائي! هل شاهدتم رحلتي؟ تعالوا نكتشفها معًا!» ثم تظهر فقاعة «شاهد رحلتي 🎬».
 *    الدعوة في كل فتح للموقع (مرة واحدة في الجلسة)، حتى لمن شاهد الفيلم قبل؛ ولا تُعاد عند العودة
 *    إلى الصفحة الرئيسية بعد مرحلة أو حرف في الجلسة نفسها (تبقى الفقاعة بلا صوت).
 *  - بعد المشاهدة أو الإغلاق: مدخل صغير 🎬 في المكان نفسه لإعادة المشاهدة.
 *  - الفيلم في نافذة داخل الموقع، ويُحمَّل عند الضغط فقط (preload="none")، ويُحفظ على الجهاز
 *    بعد أول فتح ليعمل دون إنترنت (وتنزّله المحطة في الخلفية مع باقي الملفات، فيعمل دون إنترنت حتى قبل أول مشاهدة).
 *  - لا شيء هنا شرط للتعلّم: «ابدأ الاستماع» يعمل في أي لحظة.
 *  - نسخة «ملف HTML واحد» لا تحمل الفيلم (حجمه كبير): لا تظهر الدعوة فيها.
 * الحالة على الجهاز: localStorage 'kanaan:journey' = { seen, invites }
 */
Kanaan.Journey = (function () {
  const { el } = Kanaan.UI;
  const DIR = 'assets/video/';
  const VIDEO = DIR + 'kanaan-journey-720.mp4';   // ٧٢٠p خفيف (~٥ م.ب): يبدأ فورًا ويُحفظ للعمل دون إنترنت
  const POSTER = DIR + 'kanaan-journey' + '-poster.webp';   // مقسوم عمدًا: لا يُدمج في الملف المستقل
  // فيلم «عن المحطة» (في نافذة «عن محطة كنعان»، Kanaan.Panels.about): السلوك نفسه، تحميل عند الطلب وحفظ بعده
  const ABOUT_VIDEO = DIR + 'kanaan-station-about.mp4';
  const ABOUT_POSTER = DIR + 'kanaan-station-about' + '-poster.webp';
  // الترجمة النصية (تظهر تلقائيًا). ?v= يتغيّر عند تعديل النص حتى لا تبقى نسخة قديمة على الجهاز
  const CAPTIONS = DIR + 'kanaan-journey.ar.vtt?v=1';
  const ABOUT_CAPTIONS = DIR + 'kanaan-station-about.ar.vtt?v=1';
  const KEY = 'kanaan:journey';
  const LINE = 'بالمناسبة يا أصدقائي! هل شاهدتم رحلتي؟ تعالوا نكتشفها معًا!';
  const CUE = 'common/ui.journey';
  let invitedThisSession = false, watchedThisSession = false;

  const standalone = !!(Kanaan.AudioManifest && Kanaan.AudioManifest.data);
  const enabled = () => !standalone;

  function read() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { seen: !!s.seen, invites: +s.invites || 0 }; }
    catch (e) { return { seen: false, invites: 0 }; }
  }
  function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* تخزين غير متاح */ } }

  /** هل يدعو كنعان الآن بصوته؟ مرة في كل فتح للموقع (الجلسة)، لا عند كل عودة للصفحة الرئيسية */
  function shouldInvite() {
    return enabled() && !invitedThisSession;
  }

  /** حفظ الفيلم على الجهاز (للعمل دون إنترنت) بعد أن يطلبه الطفل أول مرة */
  function keepOffline(path = VIDEO) {
    try {
      if (!('caches' in window) || !navigator.onLine || !/^https?:$/.test(location.protocol)) return;
      const url = new URL(path, location.href).href;
      caches.open('kanaan-station').then(async (c) => { if (!(await c.match(url))) await c.add(url); }).catch(() => {});
    } catch (e) { /* تجاهل */ }
  }

  /** ترجمة نصية عربية للفيلم، ظاهرة من البداية (ويمكن إخفاؤها من زر CC في المشغّل) */
  function addCaptions(video, src) {
    const track = el('track', { kind: 'captions', srclang: 'ar', label: 'العربية', src });
    track.default = true;
    video.append(track);
    const show = () => { try { track.track.mode = 'showing'; } catch (e) { /* تجاهل */ } };
    show();
    video.addEventListener('loadedmetadata', show, { once: true });
    return track;
  }

  /* ---------- نافذة الفيلم ---------- */
  let dlg = null;
  function play({ onClose } = {}) {
    if (!enabled()) return;
    Kanaan.Sound.stop();
    Kanaan.Host && Kanaan.Host.hide();
    watchedThisSession = true;
    const s = read(); s.seen = true; write(s);
    const video = el('video.film-video', {
      controls: true, playsinline: true, preload: 'none', poster: POSTER,
      controlsList: 'nodownload', 'aria-label': 'فيلم رحلة كنعان'
    });
    video.setAttribute('playsinline', '');
    video.setAttribute('controlslist', 'nodownload noremoteplayback');
    addCaptions(video, CAPTIONS);
    const note = el('p.film-note', { role: 'status', hidden: true });
    const closeBtn = el('button.film-close', { type: 'button', 'aria-label': 'إغلاق الفيلم والعودة', title: 'إغلاق' }, '✕');
    dlg = el('dialog.film-dialog', { 'aria-labelledby': 'film-title' },
      el('div.film-card', null,
        el('div.film-head', null,
          el('h2.film-title', { id: 'film-title', tabindex: '-1' }, 'رحلتي مع كنعان تبدأ هنا!'),
          closeBtn),
        el('div.film-frame', null, video),
        note,
        el('div.film-actions', null,
          el('button.btn.btn--ghost.film-back', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); d.close(); } },
            el('span.btn-icon', { 'aria-hidden': 'true' }, '🏠'), el('span', null, 'رجوع إلى المحطة')))));
    const d = dlg;
    closeBtn.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); d.close(); });
    // الضغط خارج البطاقة يغلق النافذة
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    video.addEventListener('error', () => {
      note.hidden = false;
      note.textContent = navigator.onLine ? 'تعذّر تشغيل الفيلم الآن. جرّب مرة أخرى بعد قليل.' : 'يحتاج الفيلم اتصالًا بالإنترنت أول مرة، ثم يعمل دونه.';
    });
    d.addEventListener('close', () => {
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* تجاهل */ }
      d.remove(); if (dlg === d) dlg = null;
      onClose && onClose();
    });
    document.body.append(d);
    d.showModal();
    d.querySelector('#film-title').focus();
    // التحميل يبدأ الآن فقط (بطلب الطفل)
    video.src = VIDEO;
    const p = video.play();
    if (p && p.catch) p.catch(() => { /* يبدأ الطفل التشغيل بنفسه من أدوات الفيلم */ });
    keepOffline();
  }

  /* ---------- الفقاعة والمدخل الصغير بجانب كنعان ---------- */
  function studioEntry() {
    if (!enabled()) return null;
    const bubble = el('button.film-bubble', { type: 'button', hidden: true, 'aria-label': 'شاهد رحلتي: فيلم قصير عن كنعان' },
      el('span.film-bubble-text', null, 'شاهد رحلتي'), el('span.film-bubble-icon', { 'aria-hidden': 'true' }, '🎬'));
    const mini = el('button.film-mini', { type: 'button', hidden: true, 'aria-label': 'شاهد رحلة كنعان مرة أخرى', title: 'رحلة كنعان' },
      el('span', { 'aria-hidden': 'true' }, '🎬'));
    const node = el('div.film-entry', null, bubble, mini);
    const showMini = () => { bubble.hidden = true; mini.hidden = false; };
    // انتظار اختيار الطفل بعد الدعوة (waitChoice): فتح الفيلم يلغي المهلة، وإغلاقه يُنهي الانتظار
    let pending = null;
    const settle = (why) => { if (!pending) return; const p = pending; pending = null; clearTimeout(p.timer); p.resolve(why); };
    const open = (from) => () => {
      Kanaan.Sound.sfx('tap');
      if (pending) clearTimeout(pending.timer);
      play({ onClose: () => {
        showMini();
        requestAnimationFrame(() => mini.isConnected && mini.focus({ preventScroll: true }));
        settle('watched');
      } });
      if (from === bubble) showMini();
    };
    bubble.addEventListener('click', open(bubble));
    mini.addEventListener('click', open(mini));
    // دُعي في هذه الجلسة: الفقاعة بلا صوت (لا تكرار للعبارة)، أو المدخل الصغير إن شاهد/أغلق في الجلسة نفسها.
    // قبل دعوة هذه الجلسة: المدخل الصغير لمن شاهد الفيلم سابقًا، ولا شيء لغيره.
    if (invitedThisSession) { if (watchedThisSession) mini.hidden = false; else bubble.hidden = false; }
    else if (read().seen) mini.hidden = false;
    return {
      node,
      shouldInvite,
      /** دعوة كنعان الصوتية ثم الفقاعة. الصوت عبر نظام الأصوات نفسه (لا تداخل مع غيره).
       *  تعيد نتيجة الصوت ('stopped' إن أوقفه الطفل)، أو null إن لم تكن دعوة. */
      async invite({ still = () => true } = {}) {
        if (!shouldInvite()) return null;
        invitedThisSession = true;
        const st = read(); st.invites++; write(st);
        mini.hidden = true;
        const r = await Kanaan.Sound.say(LINE, { who: 'kanaan', cue: CUE });
        if (!still() || watchedThisSession) { if (watchedThisSession) showMini(); return r; }
        bubble.hidden = false;
        bubble.classList.add('is-new');
        return r;
      },
      /** بعد الدعوة: ينتظر حتى يغلق الطفل الفيلم ('watched')، أو تمضي المهلة دون أن يفتحه ('timeout').
       *  إن فتح الفيلم قبل انتهاء المهلة تُلغى المهلة وينتظر الإغلاق. */
      waitChoice(ms = 8000) {
        settle('replaced');
        if (watchedThisSession && !document.querySelector('dialog.film-dialog[open]')) return Promise.resolve('watched');
        return new Promise((resolve) => {
          const open = !!document.querySelector('dialog.film-dialog[open]');
          pending = { resolve, timer: open ? 0 : setTimeout(() => settle('timeout'), ms) };
        });
      },
      /** يلغي أي انتظار (عند بدء التعلّم أو مغادرة الاستوديو) */
      cancel() { settle('cancelled'); }
    };
  }

  return { enabled, play, studioEntry, shouldInvite, keepOffline, addCaptions, VIDEO, POSTER, ABOUT_VIDEO, ABOUT_POSTER, CAPTIONS, ABOUT_CAPTIONS, LINE, CUE, _reset: () => { invitedThisSession = watchedThisSession = false; } };
})();
