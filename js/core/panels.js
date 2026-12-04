/**
 * لوحات الاستوديو (أزرار المكتب الأربعة) — نوافذ حوار بسيطة:
 *   إنجازاتي ..... لوحة الترددات: كل حرف مكتشف محطة يستمع إليها الطفل مع صوته
 *   تقدمي ........ الحروف وما أُنجز في كل منها + الرسالة الغامضة
 *   دليل المعلم ... المنطق التربوي، طريقة الاستخدام، بيانات الطلبة على هذا الجهاز
 *   عن محطة كنعان .... رسالة المشروع وفريقه العلمي
 */
Kanaan.Panels = (function () {
  const { el, digits } = Kanaan.UI;

  /** نافذة حوار: عنوان ثابت، متن واحد يُمرَّر (لا تمرير داخلي متداخل)، وتذييل ثابت
   *  تبقى فيه أزرار الإجراءات و«إغلاق» ظاهرة دائمًا على الهاتف والحاسوب.
   *  الاستخدام: open(id, title, ...content) أو open(id, title, { actions: [...] }, ...content) */
  function open(id, title, ...content) {
    const opts = content[0] && content[0].actions ? content.shift() : {};
    let d = document.getElementById('panel-dialog');
    if (!d) {
      d = el('dialog.dial-dialog.panel', { id: 'panel-dialog', 'aria-labelledby': 'panel-title' });
      document.body.append(d);
      d.addEventListener('close', () => Kanaan.Sound.stop());
      d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // نقرة خارج النافذة
    }
    Kanaan.Sound.stop();
    Kanaan.Host.hide();
    d.dataset.panel = id;
    d.replaceChildren(
      el('h2.screen-title.panel-head', { id: 'panel-title', tabindex: '-1' }, title),
      el('div.panel-body', null, ...content),
      el('form.panel-foot', { method: 'dialog' },
        ...(opts.actions || []),
        el('button.btn.btn--secondary', { type: 'submit' }, 'إغلاق')));
    d.showModal();
    d.querySelector('.panel-body').scrollTop = 0;
    d.querySelector('.panel-head').focus();   // قارئ الشاشة يبدأ من العنوان، لا من منطقة التمرير
    return d;
  }

  const STAGE_ICONS = Kanaan.UI.STAGES.map((s) => [s.key, s.icon, s.label]);

  function achievements() {
    const eps = Kanaan.Episodes.list();
    const n = eps.filter((e) => Kanaan.Progress.isDone(e.id)).length;
    open('achievements', '🏆 إنجازاتي',
      el('p.instruction', null, n ? `اكتشفتَ ${digits(n)} من ${digits(eps.length)} حروف. كل حرف صار محطة: استمع إليه، وإلى صوتك، وإلى الكلمة التي اكتشفتَها.` : 'لم تكتشف أي حرف بعد. ابدأ الاستماع، وكل حرف تكتشفه يصير محطة هنا!'),
      Kanaan.Dial.create().node);
  }

  function progress() {
    const eps = Kanaan.Episodes.list();
    const firstOpen = eps.find((e) => !Kanaan.Progress.isDone(e.id));
    const rows = eps.map((ep, i) => {
      const done = Kanaan.Progress.isDone(ep.id);
      const stages = Kanaan.Progress.stagesDone(ep.id);
      const isNext = firstOpen && firstOpen.id === ep.id;
      const current = Kanaan.App && Kanaan.App.current() === ep.id;
      return el('li', null, el(`button.prog-row${done ? '.is-done' : ''}${isNext ? '.is-next' : ''}${current ? '.is-current' : ''}`, {
        type: 'button',
        'aria-current': current ? 'true' : null,
        'aria-label': `الرسالة ${digits(i + 1)}: حرف ${ep.letterName}${done ? '، مكتملة' : isNext ? '، التالية' : ''}. اضغط للانتقال إليها`,
        onclick: () => goTo(ep.id)
      },
        el('span.prog-letter', { 'aria-hidden': 'true' }, done || isNext ? ep.letter : '؟'),
        el('span.prog-name', null, `الرسالة ${digits(i + 1)}`, done ? ` — حرف ${ep.letterName}` : isNext ? ' — التالية' : ''),
        el('span.prog-stages', { 'aria-label': done ? 'مكتملة' : `${digits(stages.length)} من ${digits(STAGE_ICONS.length)} مراحل` },
          STAGE_ICONS.map(([k, icon, label]) => el(`span.prog-stage${done || stages.includes(k) ? '.on' : ''}`, { title: label, 'aria-hidden': 'true' }, icon)))));
    });
    // مقسّمة حسب مجموعات المنهج، داخل منطقة تمرير
    const byGroup = Kanaan.Curriculum.groups.map((g) => el('section.prog-group', null,
      el('h3.prog-group-title', null, g.title,
        Kanaan.Certificate && Kanaan.Certificate.isGroupDone(g.id)
          ? el('button.prog-cert', { type: 'button', onclick: () => Kanaan.Certificate.open(g.id) }, '🎓 الشهادة') : null),
      el('ol.prog-list', null, rows.filter((_, i) => g.letters.includes(eps[i].id)))));
    open('progress', '📊 تقدمي',
      el('p.instruction', null, 'اضغط على أي رسالة للانتقال إليها.'),
      el('div.prog-scroll', null, byGroup),
      firstOpen ? el('p.footnote', null, `ستبدأ المحطة من الرسالة ${digits(eps.indexOf(firstOpen) + 1)}.`) : el('p.footnote', null, 'أنهيتَ كل الرسائل! 🎉'));
  }

  /** الانتقال إلى حرف: يغلق النافذة ويبدأ حلقته (التقدّم محفوظ كما هو) */
  function goTo(id) {
    const d = document.getElementById('panel-dialog');
    if (d && d.open) d.close();
    Kanaan.App.goEpisode(id);
  }

  /** منتقي الحروف: كل حروف المنهج مجمّعة، مع حالة كل حرف. لا حاجة لتعديل ?ep يدويًا */
  function letters() {
    const eps = Kanaan.Episodes.list();
    const cur = Kanaan.App && Kanaan.App.current();
    const groups = Kanaan.Curriculum.groups.map((g) => el('section.letters-group', null,
      el('h3.prog-group-title', null, g.title,
        Kanaan.Certificate && Kanaan.Certificate.isGroupDone(g.id)
          ? el('button.prog-cert', { type: 'button', onclick: () => Kanaan.Certificate.open(g.id) }, '🎓 الشهادة') : null),
      el('div.letters-grid', { role: 'list' }, eps.filter((ep) => g.letters.includes(ep.id)).map((ep) => {
        const n = eps.indexOf(ep) + 1;
        const done = Kanaan.Progress.isDone(ep.id);
        const started = Kanaan.Progress.stagesDone(ep.id).length > 0;
        const state = ep.id === cur ? 'أنت هنا' : done ? 'مكتملة ✓' : started ? 'بدأتَها' : '';
        return el('div', { role: 'listitem' }, el(`button.letter-pick${ep.id === cur ? '.is-current' : ''}${done ? '.is-done' : ''}`, {
          type: 'button',
          'aria-current': ep.id === cur ? 'true' : null,
          'aria-label': `الرسالة ${digits(n)}: حرف ${ep.letterName}${state ? '، ' + state : ''}`,
          onclick: () => goTo(ep.id)
        },
          el('span.letter-pick-glyph', { 'aria-hidden': 'true' }, ep.letter),
          el('span.letter-pick-num', { 'aria-hidden': 'true' }, `الرسالة ${digits(n)}`),
          el('span.letter-pick-state', { 'aria-hidden': 'true' }, state)));
      }))));
    open('letters', '🔤 اختر حرفًا', el('p.instruction', null, 'اختر الحرف الذي تريد أن تتعلّمه أو تراجعه. تقدّمك في كل حرف محفوظ.'), ...groups);
  }

  /** تثبيت المحطة كتطبيق + حالة جاهزيتها دون إنترنت على هذا الجهاز */
  function appSection() {
    const P = Kanaan.PWA;
    if (!P || !P.supported) return null;
    const state = el('p.footnote.app-status', { 'aria-live': 'polite' });
    const actions = el('div.row.row--center');
    const how = el('p.footnote');
    async function paint() {
      actions.replaceChildren();
      if (P.isInstalled()) {
        how.textContent = '✔ المحطة مثبّتة كتطبيق على هذا الجهاز.';
      } else if (P.canInstall) {
        how.textContent = 'ثبّت المحطة على هذا الجهاز لتظهر أيقونتها على الشاشة الرئيسية وتفتح بشاشة كاملة.';
        actions.append(Kanaan.UI.button('ثبّت التطبيق', { icon: '📲', onClick: () => P.install() }));
      } else if (P.isIOS()) {
        how.textContent = 'على الآيفون والآيباد: افتح المحطة في Safari، ثم زر المشاركة ⬆️، ثم «إضافة إلى الشاشة الرئيسية».';
      } else {
        how.textContent = 'على أندرويد: افتح المحطة في Chrome، ثم القائمة ⋮، ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
      }
      const st = await P.status();
      if (!st) return;
      const done = st.ready >= st.total;
      state.textContent = done
        ? `✔ جاهزة للعمل دون إنترنت على هذا الجهاز (${digits(st.audioReady)} تسجيلًا محفوظًا).`
        : `جاهزة للعمل دون إنترنت: ${digits(st.ready)} من ${digits(st.total)} ملفًا (${digits(st.audioReady)} من ${digits(st.audioTotal)} تسجيلًا).`;
      if (!done) actions.append(Kanaan.UI.button('جهّزها الآن للعمل دون إنترنت', {
        variant: 'secondary', icon: '⬇',
        onClick: async (e) => {
          e.currentTarget.setAttribute('disabled', '');
          await P.sync((r, t) => { state.textContent = `جارٍ الحفظ على الجهاز… ${digits(r)} من ${digits(t)}`; });
          paint();
        }
      }));
    }
    P.onChange(() => { if (document.body.contains(state)) paint(); });
    paint();
    return el('div.app-install', null, el('h3', null, '📲 المحطة كتطبيق'), how, actions, state);
  }

  /** تنزيل المحطة كملف HTML واحد يعمل دون إنترنت (يُخفى داخل النسخة المنزَّلة نفسها) */
  /** نقطة الاستراحة بعد «أكتب»: متى تظهر؟ */
  function restSection() {
    const OPTS = [
      ['auto', 'تلقائي', 'تظهر فقط إن قضى الطفل في المحطة أكثر من ٨ دقائق تقريبًا.'],
      ['always', 'دائمًا', 'تظهر لكل طفل بعد الكتابة.'],
      ['never', 'أبدًا', 'لا تظهر. موضع الطفل يُحفظ تلقائيًا على أي حال.']
    ];
    const cur = Kanaan.Progress.setting('rest', 'auto');
    const note = el('p.footnote', { 'aria-live': 'polite' }, OPTS.find((o) => o[0] === cur)[2]);
    const group = el('div.seg', { role: 'radiogroup', 'aria-label': 'نقطة الاستراحة' },
      OPTS.map(([val, label, desc]) => {
        const b = el('button.seg-btn', { type: 'button', role: 'radio', 'aria-checked': String(val === cur),
          onclick: () => {
            Kanaan.Progress.setSetting('rest', val);
            group.querySelectorAll('.seg-btn').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
            note.textContent = desc;
          } }, label);
        return b;
      }));
    return el('div.rest-setting', null,
      el('h3', null, 'نقطة الاستراحة'),
      el('p', null, 'بعد نشاط الكتابة يقترح كنعان على الطفل أن يرتاح، أو يكمل الآن.'),
      group, note);
  }

  function offlineSection() {
    const isCopy = location.protocol === 'file:' || (Kanaan.AudioManifest && Kanaan.AudioManifest.data);
    if (isCopy) return el('p.footnote', null, '📦 هذه نسخة المحطة المنزَّلة، تعمل دون إنترنت.');
    const status = el('p.footnote.offline-status', { 'aria-live': 'polite' });
    const btn = Kanaan.UI.button('تنزيل المحطة (ملف HTML واحد)', {
      variant: 'secondary', icon: '📦',
      async onClick() {
        btn.setAttribute('disabled', '');
        try {
          const r = await Kanaan.Offline.download((p, what) => { status.textContent = `جارٍ التجهيز (${what})… ${digits(Math.round(p * 100))}٪`; });
          status.textContent = `✔ تمّ التنزيل: ${digits((r.bytes / 1048576).toFixed(1))} ميغابايت، فيه ${digits(r.audio)} تسجيلًا و${digits(r.images)} صورة.`;
        } catch (e) {
          status.textContent = '⚠ تعذّر التجهيز. تأكد من اتصال الإنترنت وحاول مرة أخرى.';
          console.error(e);
        }
        btn.removeAttribute('disabled');
      }
    });
    return el('div.offline', null,
      el('h3', null, 'استخدام المحطة دون إنترنت'),
      el('p', null, 'نزّل المحطة كاملة في ملف واحد (الحروف والصور والتسجيلات)، ثم افتحه بنقرة مزدوجة على أي حاسوب أو جهاز لوحي، حتى دون اتصال. تقدّم كل طفل يُحفظ على الجهاز الذي يفتح الملف.'),
      el('div.row.row--center', null, btn),
      status);
  }

  /* ---------- شارك المحطة: رمز QR ورابط (للعرض على شاشة كبيرة؛ على الهاتف: الرابط فقط) ---------- */
  const SHARE_URL = 'https://maha90-ops.github.io/kanaan-station/';
  // الرمز مرسوم داخل الشيفرة (لا ملف ولا خدمة خارجية): يعمل دون إنترنت
  const QR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37"><path fill="#fffbf2" d="M0 0h37v37h-37z"/><path stroke="#1f3b2c" d="M2 2.5h7m1 0h1m2 0h3m5 0h1m3 0h2m1 0h7m-33 1h1m5 0h1m1 0h2m7 0h1m1 0h2m2 0h2m1 0h1m5 0h1m-33 1h1m1 0h3m1 0h1m1 0h1m1 0h3m1 0h3m1 0h1m1 0h1m3 0h1m1 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m1 0h3m2 0h2m2 0h1m4 0h1m1 0h1m1 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m1 0h3m1 0h5m1 0h1m1 0h1m2 0h1m2 0h1m1 0h3m1 0h1m-33 1h1m5 0h1m2 0h4m1 0h8m1 0h2m1 0h1m5 0h1m-33 1h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7m-25 1h1m1 0h2m4 0h2m2 0h2m1 0h2m-24 1h2m1 0h1m1 0h2m3 0h3m3 0h1m1 0h5m2 0h1m1 0h5m-33 1h1m2 0h3m1 0h3m3 0h4m3 0h2m3 0h3m3 0h2m-31 1h2m1 0h4m2 0h1m2 0h1m2 0h1m8 0h2m2 0h1m1 0h1m-33 1h4m4 0h8m4 0h2m1 0h1m4 0h1m2 0h2m-33 1h1m2 0h1m1 0h3m1 0h3m2 0h1m1 0h1m3 0h2m2 0h3m2 0h1m2 0h1m-33 1h1m2 0h1m1 0h1m2 0h2m4 0h1m10 0h2m3 0h1m1 0h1m-33 1h1m1 0h1m1 0h1m1 0h2m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m2 0h1m3 0h2m1 0h1m3 0h2m-33 1h1m2 0h3m1 0h1m3 0h4m1 0h1m3 0h3m1 0h1m1 0h3m2 0h1m-31 1h1m1 0h1m2 0h5m1 0h1m1 0h1m1 0h6m1 0h4m-27 1h1m1 0h4m2 0h2m3 0h3m1 0h1m2 0h2m2 0h4m3 0h2m-27 1h1m1 0h2m1 0h1m1 0h1m1 0h2m3 0h1m1 0h1m1 0h2m4 0h3m-33 1h3m1 0h2m1 0h1m2 0h1m3 0h3m3 0h4m1 0h4m-27 1h2m1 0h2m2 0h1m2 0h1m1 0h1m1 0h1m1 0h4m1 0h4m2 0h1m1 0h2m-30 1h2m3 0h3m1 0h1m2 0h1m1 0h1m2 0h1m1 0h1m1 0h3m2 0h4m-33 1h1m1 0h1m3 0h5m2 0h2m2 0h2m2 0h1m3 0h1m1 0h1m1 0h4m-32 1h1m1 0h3m2 0h1m1 0h2m2 0h5m1 0h4m4 0h1m2 0h1m-32 1h1m2 0h2m1 0h1m1 0h7m2 0h5m2 0h5m2 0h1m-24 1h2m1 0h1m1 0h4m4 0h4m3 0h2m2 0h1m-33 1h7m1 0h5m1 0h5m4 0h2m1 0h1m1 0h1m1 0h3m-33 1h1m5 0h1m4 0h3m2 0h3m2 0h1m2 0h1m3 0h1m2 0h1m-32 1h1m1 0h3m1 0h1m1 0h2m2 0h1m2 0h1m1 0h1m2 0h2m2 0h6m-30 1h1m1 0h3m1 0h1m2 0h2m1 0h3m3 0h1m1 0h2m6 0h1m1 0h3m-33 1h1m1 0h3m1 0h1m1 0h3m1 0h3m2 0h1m4 0h1m1 0h1m3 0h2m2 0h1m-33 1h1m5 0h1m1 0h1m1 0h3m1 0h2m1 0h1m1 0h1m1 0h1m1 0h3m2 0h2m1 0h1m-32 1h7m3 0h1m2 0h4m1 0h2m1 0h1m1 0h4m1 0h1m2 0h2"/></svg>';

  function shareBlock() {
    const qr = el('div.share-qr', { role: 'img', 'aria-label': 'رمز QR لفتح محطة كنعان على الهاتف' });
    qr.innerHTML = QR_SVG;
    const status = el('span.share-status', { 'aria-live': 'polite' });
    const copy = Kanaan.UI.button('انسخ الرابط', { variant: 'secondary', icon: '📋', onClick: async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(SHARE_URL); ok = true; } catch (e) {
        const t = el('textarea', { readonly: true, style: 'position:fixed;opacity:0' }, SHARE_URL);
        document.body.append(t); t.select();
        try { ok = document.execCommand('copy'); } catch (e2) { /* تجاهل */ }
        t.remove();
      }
      status.textContent = ok ? '✓ نُسخ الرابط' : 'انسخ الرابط يدويًا من الأعلى';
    } });
    return el('div.share', null,
      qr,
      el('p.share-hint', null, 'امسح الرمز بكاميرا الهاتف لتفتح المحطة.'),
      el('p.share-url', { dir: 'ltr' }, SHARE_URL.replace(/^https:\/\//, '').replace(/\/$/, '')),
      el('div.row.row--center', null, copy, status));
  }

  function share() {
    open('share', '📲 شارك المحطة', shareBlock());
  }

  /** أدوات الكبار: ما لا يحتاجه الطفل أثناء التعلّم، في مكان واحد خارج طريقه */
  function tools() {
    const item = (icon, label, hint, onClick) => el('button.a11y-toggle.tools-item', { type: 'button', onclick: onClick },
      el('span.a11y-icon', { 'aria-hidden': 'true' }, icon),
      el('span.a11y-label', null, el('b', null, label), el('small', null, hint)),
      el('span.tools-go', { 'aria-hidden': 'true' }, '‹'));
    const S = Kanaan.Sound;
    const sfx = el('button.a11y-toggle', { type: 'button' });
    const paintSfx = () => {
      sfx.setAttribute('aria-pressed', String(S.sfxOn));
      sfx.replaceChildren(el('span.a11y-icon', { 'aria-hidden': 'true' }, S.sfxOn ? '🔔' : '🔕'),
        el('span.a11y-label', null, el('b', null, 'المؤثرات الصوتية'), el('small', null, 'أصوات النقر والنجاح القصيرة. إيقافها لا يوقف صوت كنعان.')),
        el('span.a11y-state', null, S.sfxOn ? '✓ تعمل' : 'متوقفة'));
    };
    sfx.onclick = () => { S.setSfx(!S.sfxOn); paintSfx(); };
    paintSfx();
    open('tools', '⚙️ أدوات الكبار',
      el('div.a11y-panel.tools-panel', null,
        item('♿', 'إمكانية الوصول', 'كبّروا النص ووضّحوا الألوان وأوقفوا الحركة لراحة عين الطفل.', () => Kanaan.A11y.open()),
        sfx,
        item('📖', 'دليل المعلم', 'تابعوا تقدّم الطفل، واستمعوا إلى تسجيلات نطقه، واعرفوا خطوات كل حرف.', () => teacher()),
        item('ℹ️', 'عن محطة كنعان', 'رسالة المشروع، وكيف يتعلّم الطفل فيه، وفريقه العلمي.', () => about()),
        item('📲', 'شارك المحطة', 'رمز QR ورابط لفتح المحطة على هاتف آخر أو عرضها على زملائكم.', () => share())));
  }

  /** تفاصيل حرف واحد للمعلّم (كانت في شاشة النجاح؛ صارت هنا بعيدًا عن شاشة الطفل) */
  function letterDetails(ep) {
    const rec = Kanaan.Progress.get(ep.id).activities;
    const yesNo = (v) => (v ? 'نعم' : 'لا');
    const p = rec.pronunciation;
    const pronNote = () => {
      if (!p) return '';
      if (p.mode === 'self-report') return 'نطق أمام الكبير (دون ميكروفون)';
      const self = (p.self || []).slice(-1)[0];
      const R = Kanaan.Progress.reviewOf(ep.id);
      const rv = R?.verdict ? ` · المعلّم: ${R.verdict === 'ok' ? '✓ نطق صحيح' : '🔄 يحتاج إلى تدريب'}` : '';
      return `سُجّل الصوت${self ? ` · رأي الطفل: ${self === 'yes' ? 'مثل النموذج' : 'أعاد المحاولة'}` : ''}${rv}`;
    };
    const row = (label, a, extra = '') => el('tr', null,
      el('th', { scope: 'row' }, label),
      el('td', null, a ? yesNo(a.success || a.completed) : '—'),
      el('td', null, a && a.attempts != null ? digits(a.attempts) : '—'),
      el('td', null, a && a.firstTry != null ? yesNo(a.firstTry) : '—'),
      el('td', null, extra));
    if (!Object.keys(rec).length) return null;
    return el('details.teacher', null,
      el('summary', null, `تفاصيل حرف ${ep.letter}`),
      el('div.table-wrap', null, el('table', null,
        el('thead', null, el('tr', null, ['النشاط', 'أنجز؟', 'المحاولات', 'من أول مرة؟', 'ملاحظة'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', null,
          row('التمييز السمعي', rec.discrimination),
          row('النطق', p, pronNote()),
          row('تركيب الكلمة', rec.wordBuilding),
          row('موضع الصوت', rec.meaning),
          row('الكتابة', rec.writing, rec.writing?.levels ? Object.entries(rec.writing.levels).map(([k, v]) => `${({ trace: 'أتتبّع', complete: 'أُكمل', free: 'أكتب' })[k]} ${v.pass ? '✔' : '↻'}`).join(' · ') : ''),
          row('نقل التعلم', rec.transfer, rec.transfer ? `قنوات مسموعة: ${digits(rec.transfer.channelsHeard || 0)}` : ''),
          rec.review ? row('مراجعة الأرشيف', rec.review, `الحرف ${rec.review.letter}`) : null))));
  }

  function teacher() {
    const eps = Kanaan.Episodes.list();
    const reviewAr = { ok: '✓', practice: '🔄' };
    const yes = (a) => (a ? (a.success || a.completed ? '✔' : '…') : '—');
    const tries = (a) => (a ? digits(a.attempts) : '—');
    const table = el('table', null,
      el('thead', null, el('tr', null, ['الحرف', 'تمييز', 'نطق', 'بناء', 'نقل', 'مراجعة النطق'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', null, eps.map((ep) => {
        const a = Kanaan.Progress.get(ep.id).activities;
        const cell = (x) => el('td', null, `${yes(x)} ${x ? `(${tries(x)})` : ''}`);
        return el('tr', null, el('th', { scope: 'row' }, ep.letter),
          cell(a.discrimination), cell(a.pronunciation), cell(a.wordBuilding), cell(a.transfer),
          el('td', null, Kanaan.Progress.reviewOf(ep.id)?.verdict ? reviewAr[Kanaan.Progress.reviewOf(ep.id).verdict] : '—'));
      })));

    const resetBtn = Kanaan.UI.button('مسح تقدّم هذا الجهاز', {
      variant: 'ghost', icon: '🗑',
      onClick() {
        if (confirm('سيُمسح التقدّم وتسجيلات الطفل من هذا الجهاز. هل أنت متأكد؟')) { Kanaan.Progress.reset(); location.reload(); }
      }
    });

    open('teacher', '📖 دليل المعلم', { actions: [resetBtn] },
      el('div.guide', null,
        el('h3', null, 'مسار كل رسالة (٧ مراحل)'),
        el('ol', null,
          el('li', null, el('b', null, 'أستمع: '), 'يسمع الطفل الصوت المختبئ («بَ بَ بَ») قبل أي رمز أو صورة.'),
          el('li', null, el('b', null, 'أميّز: '), 'يستمع إلى أصوات متقاربة (دون حروف) ويختار الصوت الذي سمعه.'),
          el('li', null, el('b', null, 'أكتشف: '), 'يظهر الحرف تدريجيًا من الراديو: الصوت أولًا ثم الرمز.'),
          el('li', null, el('b', null, 'أنطق: '), 'يسجّل صوته، ثم يستمع إلى النموذج وإلى صوته ويقارن بنفسه. الجهاز يتأكد فقط من وصول الصوت ولا يحكم على صحة النطق؛ راجع التسجيلات في «تسجيلات النطق» أدناه.'),
          el('li', null, el('b', null, 'أبني: '), 'يركّب الكلمة من حروفها، ثم تظهر صورتها (الصورة مكافأة معنى، لا تلميح).'),
          el('li', null, el('b', null, 'أكتب: '), 'ثلاثة مستويات: أتتبّع (مسار منقّط ونقطة بداية وسهم) ← أُكمل (نقاط أقل) ← أكتب (دون مسار).'),
          el('li', null, el('b', null, 'أوظّف: '), 'يحدد موضع الصوت في الكلمة، ثم يميّزه في كلمات جديدة تُسمع قبل أن تُرى.')),
        el('h3', null, 'نصائح للاستخدام'),
        el('ul', null,
          el('li', null, 'استخدم سماعات أو مكانًا هادئًا: التمييز السمعي يتأثر بالضجيج.'),
          el('li', null, 'إن لم يعمل الميكروفون، يستطيع الطفل النطق أمامك ثم الضغط على «نطقتُ الصوت».'),
          el('li', null, 'زر «أوقف الحركة» في الصفحة الرئيسية يوقف الحركة المستمرة للأطفال سريعي التشتت.'),
          el('li', null, 'البيانات والتسجيلات محفوظة على هذا الجهاز فقط ولا تُرسل إلى أي مكان.')),
        voiceSection(),
        restSection(),
        appSection(),
        offlineSection(),
        el('h3', null, 'بيانات هذا الجهاز'),
        el('p.footnote', null, '✔ أُنجز · … بدأ ولم ينجح بعد · الرقم = عدد المحاولات'),
        el('div.table-wrap', null, table),
        ...eps.map(letterDetails).filter(Boolean),
        el('p.footnote', null, 'زر «مسح التقدّم» في أسفل هذه النافذة دائمًا.')));
  }

  /**
   * «تسجيلات النطق»: يسمع المعلّم آخر تسجيل للطفل في كل حرف ويقيّمه بأذنه.
   * التسجيلات على هذا الجهاز فقط (IndexedDB)، والمراجعة في سجل التقدّم المحلي.
   */
  function voiceSection() {
    const list = el('div.voice-reviews', null, el('p.footnote', null, '…'));
    const date = (t) => (t ? digits(new Date(t).toLocaleDateString('ar', { day: 'numeric', month: 'numeric', year: 'numeric' })) : '');
    (async () => {
      const rows = [];
      for (const ep of Kanaan.Episodes.list()) {
        const r = await Kanaan.Archive.get(`voice:${ep.id}`);
        if (!r) continue;
        const p = Kanaan.Progress.get(ep.id).activities.pronunciation || {};
        const rv = Kanaan.Progress.reviewOf(ep.id) || {};
        const self = (p.self || []).slice(-1)[0];
        const stale = rv.verdict && rv.at && r.at > rv.at;
        const verdictBtn = (v, label) => {
          const b = el(`button.btn.btn--ghost.voice-verdict.voice-verdict--${v}`, { type: 'button', 'aria-pressed': String(rv.verdict === v) }, label);
          b.onclick = () => {
            const on = b.getAttribute('aria-pressed') !== 'true';
            Kanaan.Progress.review(ep.id, { verdict: on ? v : null });
            b.parentNode.querySelectorAll('.voice-verdict').forEach((x) => x.setAttribute('aria-pressed', String(x === b && on)));
            staleTag.hidden = true;
          };
          return b;
        };
        const note = el('input.voice-note', { type: 'text', value: rv.note || '', placeholder: 'ملاحظة (اختياري)', 'aria-label': `ملاحظة المعلّم على نطق ${ep.letter}` });
        note.onchange = () => Kanaan.Progress.review(ep.id, { note: note.value.trim() });
        const staleTag = el('span.voice-stale', { hidden: !stale }, 'تسجيل أحدث من مراجعتك');
        rows.push(el('div.voice-row', null,
          el('div.voice-head', null,
            el('span.voice-letter', null, ep.letter),
            el('span.footnote', null, date(r.at)),
            self ? el('span.footnote', null, `رأي الطفل: ${self === 'yes' ? 'مثل النموذج' : 'أراد المحاولة مجددًا'}`) : null,
            staleTag),
          el('div.row', null,
            Kanaan.UI.button('التسجيل', { variant: 'secondary', icon: '▶', onClick: () => { Kanaan.Sound.stop(); Kanaan.Archive.play(`voice:${ep.id}`); } }),
            Kanaan.UI.button('النموذج', { variant: 'ghost', icon: '🔊', onClick: () => { Kanaan.Sound.stop(); Kanaan.Sound.phoneme(ep.sound); } })),
          el('div.row', null, verdictBtn('ok', '✓ نطق صحيح'), verdictBtn('practice', '🔄 يحتاج إلى تدريب')),
          note));
      }
      list.replaceChildren(...(rows.length ? rows : [el('p.footnote', null, 'لا توجد تسجيلات بعد. تظهر هنا بعد أن يسجّل الطفل صوته في مرحلة «أنطق».')]));
    })();
    return el('div', null,
      el('h3', null, 'تسجيلات النطق'),
      el('p.footnote', null, 'ⓘ يُحلّل الجهاز خصائص التسجيل للتأكد من وصول الصوت ووضوحه، ولا يحكم آليًا على صحة نطق الحرف. ويمكن للمتعلم مقارنة صوته بالنموذج، وللمعلم مراجعة التسجيل.'),
      el('p.footnote', null, 'آخر تسجيل للطفل في كل حرف. استمع إليه وإلى النموذج، ثم حدّد تقييمك. الجهاز لا يحكم على صحة النطق؛ هذا التقييم لك وحدك. التسجيلات محفوظة على هذا الجهاز فقط وتعمل دون إنترنت.'),
      list);
  }

  function about() {
    open('about', 'ℹ️ عن محطة كنعان',
      el('div.guide.about-card', null,
        el('h3', null, 'رسالة المشروع'),
        el('p.about-mission', null, 'أن يحبّ الطفل حروف لغته وهو يكتشفها بأذنه أولًا، في قصة قريبة من بيته وهويته، وبخطوات صغيرة تبني ثقته بنفسه.'),
        el('h3', null, 'كيف يتعلّم الطفل في المحطة؟'),
        el('p', null, 'محطة كنعان للحروف بيئة تعلّم سمعية للمرحلة الأساسية المبكرة. يقودها كنعان، طفل فلسطيني يعمل مذيعًا في محطة إذاعية صغيرة.'),
        el('p', null, 'في كل حلقة تصل «رسالة غامضة» ينقصها حرف. يكتشفه الطفل بأذنه أولًا، ثم يراه، ثم ينطقه، ثم يبني به كلمة، ثم يستخدمه في كلمات جديدة. وكل حرف يكتشفه يعود إلى مكانه في الرسالة.'),
        el('p', null, 'الكلمات والمشاهد مستوحاة من البيت والقرية الفلسطينية: البيت والتين والثوب المطرّز والخبز والرمّان والزيت.'),
        el('p.footnote', null, 'لا تحكم المحطة آليًا على صحة النطق: يتأكد الجهاز من وصول الصوت فقط، ويقارن الطفل صوته بالنموذج، ويراجع المعلم التسجيل بأذنه.'),
        el('h3', null, 'الفريق العلمي'),
        credit()),
      shareBlock());
  }

  /** الاعتماد الأكاديمي: من ذيل الصفحة نفسه (مصدر واحد) */
  function credit() {
    const src = document.getElementById('site-credit');
    if (!src) return null;
    const c = src.cloneNode(true);
    c.removeAttribute('id');
    c.hidden = false;
    c.classList.add('site-credit--about');
    return c;
  }

  return { open, achievements, progress, letters, teacher, about, tools, share };
})();
