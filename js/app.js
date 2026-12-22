/**
 * المحرّك: يقرأ تسلسل الشاشات من الحلقة (ep.flow) ويعرضها واحدة تلو الأخرى.
 * لا يعرف شيئًا عن حرف بعينه.
 * اختيار حلقة: index.html?ep=baa أو ?ep=ب (الافتراضي: أول رسالة لم تكتمل).
 * داخل الواجهة: زر «الرسالة · الحرف» في الشريط، أو «تقدمي» في الاستوديو.
 */
(function () {
  const { UI, Sound, Host, Progress, Episodes } = Kanaan;
  const stageEl = document.getElementById('stage');
  const bar = document.getElementById('station-bar');

  let ep = null, flow = [], index = 0, active = null, token = 0, missionEp = null, reviewEp = null, resumed = false;

  /* شاشات لا تُحفظ موضعًا للمتابعة: الاستوديو، وشاشات التهيئة (تقرير المهمة، المراجعة)،
     وشاشات ختام الحلقة (بعدها تبدأ الحلقة من أولها) */
  const NO_RESUME = ['welcome', 'mission', 'review', 'success', 'onair', 'message'];

  /** أين يبدأ الطفل بعد الاستوديو: موضعه المحفوظ إن وُجد، وإلا أول نشاط */
  function firstActivityIndex() {
    const r = Progress.resumeAt(ep.id);
    const i = r ? flow.indexOf(r) : -1;
    resumed = i > 0;
    return i > 0 ? i : 1;
  }

  /* ---------- وقت الجلسة: دقائق الطفل الفعلية في المحطة (الصفحة ظاهرة فقط) ---------- */
  let sessionMs = 0, visibleSince = null;
  const sessionNow = () => sessionMs + (visibleSince ? performance.now() - visibleSince : 0);
  function sessionStart() { sessionMs = 0; visibleSince = document.hidden ? null : performance.now(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (visibleSince) sessionMs += performance.now() - visibleSince; visibleSince = null; }
    else if (!visibleSince) visibleSince = performance.now();
  });

  /** نقطة الاستراحة: تلقائي (بعد ~٨ دقائق في المحطة) · دائمًا · أبدًا — يختارها المعلم */
  const REST_AFTER_MS = 8 * 60 * 1000;
  function restWanted(isResume) {
    const mode = Progress.setting('rest', 'auto');
    if (mode === 'never') return false;
    if (mode === 'always' || isResume) return true;   // العائد إليها يجد ترحيب «أهلًا بعودتك»
    return sessionNow() >= REST_AFTER_MS;
  }

  function show(i) {
    if (flow[i] === 'rest' && !restWanted(resumed)) i++;
    const id = flow[i];
    const def = UI.screens[id];
    if (!def) { console.error('[Kanaan] شاشة غير معروفة:', id); return; }

    if (active?.cleanup) active.cleanup();
    Sound.stop();
    Host.hide();
    UI.nav.clear();
    UI.answersLock.reset();
    // حفظ موضع المتابعة؛ وإكمال الحلقة (شاشة النجاح) يمسحه فتبدأ الإعادة من أولها
    if (!NO_RESUME.includes(id)) Progress.setResume(ep.id, id);
    if (id === 'success') Progress.clearResume(ep.id);
    const my = ++token;
    index = i;
    const wasResumed = resumed; resumed = false;

    const ctx = {
      ep,
      next: () => {
        if (my !== token || index + 1 >= flow.length) return;
        Sound.sfx('whoosh');
        // من الاستوديو: إلى موضع المتابعة إن كان الطفل قد توقف في منتصف الحلقة
        show(index === 0 ? firstActivityIndex() : index + 1);
      },
      home: () => { if (my === token) { Sound.sfx('whoosh'); show(0); } },
      resumed: wasResumed,   // وصلنا إلى هذه الشاشة بالعودة إلى موضع محفوظ
      restart: () => { Progress.clearResume(ep.id); startEpisode(ep.id); },
      goEpisode: (id) => startEpisode(id),
      alive: () => my === token,
      missionEp,
      reviewEp
    };
    active = def.render(ctx);

    bar.hidden = id === 'welcome';
    paintBarHeight();
    document.body.dataset.screen = id;
    if (id !== 'welcome') UI.renderJourney(def.stage, Progress.currentStages(ep.id));

    active.node.classList.add('screen-enter');
    stageEl.replaceChildren(active.node);
    const focusEl = active.node.querySelector(active.focus || '.screen-title');
    if (focusEl) focusEl.focus({ preventScroll: false });
    window.scrollTo({ top: 0 });

    if (active.onEnter) Promise.resolve(active.onEnter()).catch((e) => console.error(e));
  }

  /** ارتفاع الشريط الفعلي (يتغيّر بين الهاتف والحاسوب) — تحتاجه الشاشات المتوسَّطة عموديًا */
  function paintBarHeight() {
    document.documentElement.style.setProperty('--bar-h', `${bar.hidden ? 0 : bar.offsetHeight + 14}px`);
  }
  window.addEventListener('resize', paintBarHeight);

  /** معرّف الحلقة من ?ep=: يقبل المعرّف (baa) أو الحرف نفسه (ب). يعيد null إن لم يُعرف */
  function resolveEp(raw) {
    const v = String(raw || '').trim();
    if (!v) return null;
    return Episodes.get(v) || Episodes.get(v.toLowerCase())
      || Episodes.list().find((e) => e.letter === v || e.wordLetter === v) || null;
  }

  /** شريط المحطة: اسم الرسالة والحرف (زر يفتح منتقي الحروف) */
  function paintChip() {
    const all = Episodes.list();
    const n = UI.digits(all.indexOf(ep) + 1);
    const chip = document.getElementById('episode-chip');
    chip.replaceChildren(
      UI.el('span.chip-long', { 'aria-hidden': 'true' }, `📬 الرسالة ${n} من ${UI.digits(all.length)} · `),
      UI.el('span.chip-short', { 'aria-hidden': 'true' }, `📬 الرسالة ${n} · `),
      UI.el('span.chip-letter', { 'aria-hidden': 'true' }, `حرف ${ep.letter}`),
      UI.el('span.chip-caret', { 'aria-hidden': 'true' }, ' ▾'));
    chip.setAttribute('aria-label', `الرسالة ${n}: حرف ${ep.letterName}. اضغط لاختيار حرف آخر`);
    document.title = `حرف ${ep.letter} — محطة كنعان للحروف`;
    const songBtn = document.getElementById('song-open');
    const hasSong = !!(Kanaan.Song && Kanaan.Song.has(ep));
    songBtn.hidden = !hasSong;
    if (hasSong) songBtn.setAttribute('aria-label', `${ep.song.title}: شاهد وغنِّ مع كنعان`);
  }

  function startEpisode(id, { skipStudio = false } = {}) {
    ep = Episodes.get(id) || Episodes.list()[0];
    if (!ep) return;
    paintChip();
    // جولة جديدة فقط إن لم يكن للطفل موضع متابعة (العودة لا تمسح ما أنجزه)
    if (!Progress.resumeAt(ep.id)) Progress.start(ep.id);

    /* شاشات التهيئة في بداية الحلقة (فقط عند وجود حروف سابقة):
       تقرير المهمة — عن آخر حرف أُعطيت مهمته في جلسة سابقة
       رسالة من الأرشيف — حرف أقدم لم يُراجَع منذ مدة (مراجعة متباعدة) */
    const mId = Progress.pendingMission(ep.id);
    missionEp = mId ? Episodes.get(mId) : null;
    const rId = Progress.reviewCandidate([ep.id, mId].filter(Boolean));
    reviewEp = rId && Sound.canPlay(Episodes.get(rId)?.sound) ? Episodes.get(rId) : null;
    const warmup = [missionEp && 'mission', reviewEp && 'review'].filter(Boolean);
    flow = [ep.flow[0], ...warmup, ...ep.flow.slice(1)];
    resumed = false;
    sessionStart();
    show(skipStudio ? firstActivityIndex() : 0);
  }

  /** الانتقال إلى حرف من الواجهة (منتقي الحروف، تقدمي): يحدّث الرابط ليصلح للمشاركة.
   *  من داخل نشاط ننتقل مباشرة إلى أول نشاط؛ من الاستوديو يبقى الاستوديو بحرفه الجديد. */
  function goEpisode(id) {
    if (!Episodes.get(id)) return;
    try { history.replaceState(null, '', `${location.pathname}?ep=${encodeURIComponent(id)}`); } catch (e) { /* file:// */ }
    Sound.stop();
    startEpisode(id, { skipStudio: document.body.dataset.screen && document.body.dataset.screen !== 'welcome' });
  }

  /** حرف أو مسار غير موجود: رسالة واضحة بدل الرجوع بصمت إلى أول حرف */
  function showNotFound(raw) {
    const { el, button } = UI;
    const shown = String(raw).slice(0, 24);
    bar.hidden = true;
    document.body.dataset.screen = 'not-found';
    const firstOpen = Episodes.list().find((e) => !Progress.isDone(e.id)) || Episodes.list()[0];
    const node = el('section.screen.screen--notfound', { 'aria-labelledby': 'nf-title' },
      el('p.notfound-icon', { 'aria-hidden': 'true' }, '📻'),
      el('h1.screen-title', { id: 'nf-title', tabindex: '-1' }, 'لم نجد هذه الرسالة'),
      el('p.instruction', null, 'الرابط يطلب حرفًا غير موجود في المحطة: ', el('bdi.notfound-raw', null, `«${shown}»`), '.'),
      el('p.footnote', null, 'اختر حرفًا من القائمة، أو عُد إلى الاستوديو.'),
      el('div.row.row--center', null,
        button('اختر حرفًا', { icon: '🔤', big: true, onClick: () => Kanaan.Panels.letters() }),
        button('العودة إلى الاستوديو', { variant: 'secondary', icon: '🏠', onClick: () => {
          try { history.replaceState(null, '', location.pathname); } catch (e) { /* file:// */ }
          startEpisode(firstOpen.id);
        } })));
    stageEl.replaceChildren(node);
    node.querySelector('.screen-title').focus();
    document.title = 'لم نجد هذه الرسالة — محطة كنعان للحروف';
  }

  /* أدوات الكبار: قائمة واحدة (Kanaan.Panels.tools) */
  document.getElementById('tools-open').addEventListener('click', () => { Sound.sfx('tap'); Kanaan.Panels.tools(); });
  document.getElementById('dial-open').addEventListener('click', () => Kanaan.Panels.achievements());
  document.getElementById('song-open').addEventListener('click', () => { Sound.sfx('tap'); if (ep) Kanaan.Song.open(ep); });
  document.getElementById('episode-chip').addEventListener('click', () => { Sound.sfx('tap'); Kanaan.Panels.letters(); });
  // العودة إلى الاستوديو: تبقى الحلقة الحالية وتقدّمها كما هو، و«ابدأ الاستماع» يعيد الطفل إليها
  document.getElementById('home-btn').addEventListener('click', () => { Sound.stop(); Sound.sfx('whoosh'); show(0); });

  /* عرض الورشة: طبقة كاملة فوق الصفحة نفسها (لا تبويب جديد)، ليبقى العرض ضمن التبويب الذي يُشارَك في اجتماع (Meet/Zoom) */
  function openDeck(trigger) {
    if (document.getElementById('deck-overlay')) return;
    Sound.stop();
    const frame = document.createElement('iframe');
    frame.className = 'deck-frame';
    frame.title = 'عرض الورشة: محطة كنعان للحروف';
    frame.setAttribute('allow', 'fullscreen');
    frame.setAttribute('allowfullscreen', '');
    frame.src = 'assets/workshop/index.html?embed=1';
    const box = document.createElement('div');
    box.id = 'deck-overlay'; box.className = 'deck-overlay';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'عرض الورشة');
    box.append(frame);
    const close = () => {
      window.removeEventListener('message', onMsg); document.removeEventListener('keydown', onKey, true);
      box.remove(); document.documentElement.classList.remove('deck-open');
      if (trigger && trigger.isConnected) trigger.focus();
    };
    const onMsg = (e) => { if (e.origin === location.origin && e.data === 'kanaan-deck-close') close(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('message', onMsg); document.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('deck-open');
    document.body.append(box);
    frame.addEventListener('load', () => { try { frame.contentWindow.focus(); } catch (e) { /* تجاهل */ } });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('.credit-deck-link');
    if (!a) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); openDeck(a);   // ctrl/⌘+نقر أو نقر وسط يفتحه في تبويب جديد كالمعتاد
  });

  Host.init();
  const params = new URLSearchParams(location.search);
  // المتابعة من أول رسالة لم تكتمل (أو اختيار حلقة محددة: ?ep=b)
  const firstOpen = Episodes.list().find((e) => !Progress.isDone(e.id)) || Episodes.list()[0];
  Kanaan.App = { sessionMinutes: () => sessionNow() / 60000, goEpisode, current: () => ep && ep.id };
  if (params.has('ep') && params.get('ep').trim()) {
    const want = resolveEp(params.get('ep'));
    if (want) startEpisode(want.id); else showNotFound(params.get('ep'));
  } else {
    startEpisode(firstOpen.id);
  }

  // للمعلم/المطوّر: Kanaan.debug.export() لتصدير السجل
  Kanaan.debug = { export: Progress.export, reset: Progress.reset, go: (n) => show(n), goTo: (id) => show(Math.max(0, flow.indexOf(id))) };
})();
