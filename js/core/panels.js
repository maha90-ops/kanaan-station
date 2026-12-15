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
      d.addEventListener('close', () => { Kanaan.Sound.stop(); d.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch (e) { /* تجاهل */ } }); });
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
        item('🤝', 'دليل المساندة التربوية', 'كيف تساندون الطفل في كل مرحلة دون أن تأخذوا مكانه، ومتى تسحبون المساعدة.', () => support()),
        item('💾', 'نقل التقدّم بين الأجهزة', 'احفظوا تقدّم الطفل في ملف، واستعيدوه على هاتف أو حاسوب آخر. التسجيلات لا تنتقل.', () => transfer()),
        item('ℹ️', 'عن محطة كنعان', 'رسالة المشروع، وكيف يتعلّم الطفل فيه، وفريقه العلمي.', () => about()),
        item('📲', 'شارك المحطة', 'رمز QR ورابط لفتح المحطة على هاتف آخر أو عرضها على زملائكم.', () => share()),
        Kanaan.PWA && Kanaan.PWA.canInstall
          ? item('⬇️', 'ثبّت التطبيق', 'أيقونة على الشاشة الرئيسية، ويعمل بلا إنترنت بعد أول تحميل.', () => Kanaan.PWA.install())
          : null));
  }


  /* ---------- دليل المساندة التربوية (محتواه في js/data/support-guide.js) ---------- */
  function support() {
    const G = Kanaan.SupportGuide;
    const { button } = Kanaan.UI;
    const block = (title, items, tag = 'ul') => el('div.sg-block', null, el('h5', null, title), el(tag, null, items.map((t) => el('li', null, t))));
    const stage = (s) => el('details.sg-item', { id: `sg-stage-${s.key}` },
      el('summary', null, el('span.sg-num', { 'aria-hidden': 'true' }, `${s.icon} ${digits(s.n)}`), el('span.sr-only', null, `المرحلة ${digits(s.n)}: `), ` ${s.label}`),
      el('div.sg-body', null,
        el('p.sg-where', null, el('b', null, '📍 في الشاشة: '), s.where),
        el('div.sg-block', null, el('h5', null, 'المهارة المستهدفة'), el('p', null, s.skill)),
        block('ما قد تلاحظه', s.observe),
        block('أسباب تعليمية محتملة', s.causes),
        block('المساندة المتدرجة (ابدأ بالأولى)', s.support, 'ol'),
        block('سحب المساعدة تدريجيًا', s.fade)));
    const situation = (x) => el('details.sg-item', { id: `sg-case-${x.id}` },
      el('summary', null, el('span.sg-num', { 'aria-hidden': 'true' }, x.icon), ` ${x.title}`),
      el('div.sg-body', null,
        el('div.sg-block', null, el('h5', null, 'ما قد تلاحظه'), el('p', null, x.observe)),
        block('ماذا تفعل', x.do, 'ol'),
        el('p.sg-avoid', null, el('b', null, 'تجنّب: '), x.avoid)));
    open('support', '🤝 دليل المساندة التربوية', { actions: [button('دليل المعلم', { variant: 'secondary', icon: '📖', onClick: () => teacher() })] },
      el('div.guide.sg', null,
        ...G.intro.map((t) => el('p', null, t)),
        el('h3', null, 'قبل أن تساعد'),
        el('ul.sg-principles', null, G.principles.map((x) => el('li', null, el('b', null, `${x.title}: `), x.text))),
        el('h3', null, 'درجات المساندة'),
        el('p', null, 'ابدأ من الدرجة الأولى، ولا تنتقل إلى التالية إلا إذا احتاج الطفل. وعند سحب المساعدة ارجع بالترتيب العكسي.'),
        el('ol.sg-ladder', null, G.ladder.map((t) => el('li', null, t))),
        el('h3', null, 'المراحل السبع'),
        el('p.footnote', null, 'اضغط على المرحلة لفتحها. الأسماء كما يراها الطفل في شريط «رحلتي».'),
        ...G.stages.map(stage),
        el('h3', null, 'حالات خاصة'),
        ...G.situations.map(situation),
        el('p.sg-closing', null, '🌱 ', G.closing)));
  }

  /* ---------- نقل التقدّم بين الأجهزة (ملف منقّى؛ التسجيلات لا تنتقل) ---------- */
  const TRANSFER_FLAG = 'kanaan:transfer-result';
  const countWord = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : `${digits(n)} ${n >= 3 && n <= 10 ? few : many}`);
  const lettersN = (n) => countWord(n, 'حرف واحد', 'حرفان', 'حروف', 'حرفًا');
  const recsN = (n) => countWord(n, 'تسجيل واحد', 'تسجيلان', 'تسجيلات', 'تسجيلًا');
  const dateAr = (t) => (t ? digits(new Date(t).toLocaleDateString('ar', { day: 'numeric', month: 'long', year: 'numeric' })) : '—');
  const timeAr = (t) => (t ? `${dateAr(t)}، ${digits(new Date(t).toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' }))}` : '—');

  /** وصف مختصر لتقدّم (من ProgressFile.summarize) */
  function describe(s) {
    const n = s.letters.length;
    const adj = n === 1 ? 'مكتمل' : n === 2 ? 'مكتملان' : n <= 10 ? 'مكتملة' : 'مكتملًا';
    const done = n ? `${lettersN(n)} ${adj}: ${s.letters.join('، ')}` : 'لا حروف مكتملة';
    const learning = s.learning.length ? s.learning.map((x) => `${x.letter} (${digits(x.stages)} من ٧ مراحل)`).join('، ') : 'لا شيء';
    return { done, learning };
  }

  function transferNote() {
    return el('div.transfer-note', { role: 'note' },
      el('p', null, el('span', { 'aria-hidden': 'true' }, '🎙️ '), el('b', null, 'التسجيلات الصوتية لا تنتقل مع الملف؛ تبقى على الجهاز الأصلي.')),
      el('p', null, 'تبقى تسجيلات كل جهاز عليه كما هي، ولا يُحذف أي تسجيل تلقائيًا.'),
      el('p.footnote', null, 'ولا يحتوي الملف على اسم الطفل ولا ملاحظات المعلّم المكتوبة.'));
  }

  function transfer({ result } = {}) {
    const PF = Kanaan.ProgressFile, P = Kanaan.Progress;
    const { button } = Kanaan.UI;
    const curSum = PF.summarize(P.export());
    const cur = describe(curSum);
    const status = (kind, ...msg) => el(`div.transfer-msg.is-${kind}`, { role: kind === 'error' ? 'alert' : 'status' }, ...msg);

    /* ١) الحفظ */
    const saveStatus = el('div', { 'aria-live': 'polite' });
    const saveFile = () => {
      try {
        const text = PF.build(), name = PF.fileName();
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const a = el('a', { href: url, download: name, hidden: true });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        saveStatus.replaceChildren(status('ok', '✔ حُفظ الملف ', el('bdi', null, `«${name}»`), ' في مجلد التنزيلات. انقله إلى الجهاز الآخر (بالبريد أو تطبيق رسائل أو ذاكرة USB)، ثم افتح هذه النافذة هناك واختر «اختر ملف التقدّم».'));
      } catch (e) {
        saveStatus.replaceChildren(status('error', '⚠ تعذّر حفظ الملف على هذا الجهاز. حاول مرة أخرى.'));
      }
    };

    /* ٢) الاستعادة: اختيار ملف ← تحقق ← مقارنة ← تأكيد */
    const input = el('input.transfer-file', { type: 'file', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true' });
    const chooseBtn = button('اختر ملف التقدّم', { variant: 'secondary', icon: '📂', onClick: () => { input.value = ''; input.click(); } });
    const preview = el('div.transfer-preview-wrap', { 'aria-live': 'polite' });
    const cancel = () => {
      input.value = '';
      preview.replaceChildren(status('info', 'أُلغيت الاستعادة. لم يتغيّر شيء على هذا الجهاز.'));
      chooseBtn.focus();
    };
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      preview.replaceChildren(el('p.footnote', null, 'جارٍ فحص الملف…'));
      let v;
      if (f.size > PF.MAX_BYTES) v = { ok: false, message: 'الملف أكبر من أن يكون ملف تقدّم لمحطة كنعان.' };
      else {
        let text = '';
        try { text = await f.text(); } catch (e) { text = ''; }
        v = PF.validate(text);
      }
      if (!v.ok) {
        preview.replaceChildren(status('error', el('b', null, '⚠ لا يمكن استعادة هذا الملف: '), v.message, el('br'), 'لم يتغيّر شيء على هذا الجهاز.'));
        chooseBtn.focus();
        return;
      }
      const c = PF.compare(P.export(), v.data);
      const inc = describe(c.incoming);
      const recs = await Kanaan.Archive.count();
      const doneEither = new Set([...c.current.letters, ...c.incoming.letters]);
      const stageRows = c.stageChanges.filter((x) => !doneEither.has(x.letter));
      const changes = [
        ...(c.gained.length ? [el('li.is-gain', null, el('span', { 'aria-hidden': 'true' }, '➕ '), el('b', null, 'سيُضاف: '), `${c.gained.join('، ')}`)] : []),
        ...(c.lost.length ? [el('li.is-loss', null, el('span', { 'aria-hidden': 'true' }, '➖ '), el('b', null, 'سيُفقد من هذا الجهاز: '), `${c.lost.join('، ')}`)] : []),
        ...stageRows.map((x) => el(`li.${x.to < x.from ? 'is-loss' : 'is-gain'}`, null, el('span', { 'aria-hidden': 'true' }, x.to < x.from ? '➖ ' : '➕ '),
          el('b', null, `حرف ${x.letter}: `), `المراحل المنجزة من ${digits(x.from)} إلى ${digits(x.to)} (من أصل ٧)`))
      ];
      if (!changes.length) {
        changes.push(el('li', null, c.relation === 'same'
          ? 'التقدّم في الملف مطابق لما على هذا الجهاز؛ لا حاجة إلى الاستبدال.'
          : 'لا فرق في الحروف المكتملة ولا في المراحل؛ تختلف تفاصيل المحاولات فقط.'));
      }
      const hadName = !!(P.export().settings || {}).childName;
      const replaceBtn = button('استبدل التقدّم', {
        icon: '✔',
        onClick() {
          const r = P.restore(v.data, { exportedAt: v.exportedAt });
          if (!r.ok) {
            preview.replaceChildren(status('error', r.reason === 'locked'
              ? '⚠ تغيّر التقدّم في هذه الصفحة. أعد تحميلها ثم حاول مرة أخرى. لم يتغيّر شيء.'
              : '⚠ تعذّر الحفظ على هذا الجهاز (قد تكون مساحة التخزين ممتلئة أو التصفّح خاصًا). لم يتغيّر شيء.'));
            return;
          }
          try { sessionStorage.setItem(TRANSFER_FLAG, 'restored'); } catch (e) { /* تجاهل */ }
          location.reload();
        }
      });
      preview.replaceChildren(el('section.transfer-preview', { 'aria-labelledby': 'transfer-preview-title' },
        el('h4', { id: 'transfer-preview-title', tabindex: '-1' }, 'راجِع الفرق قبل الاستبدال'),
        el('div.table-wrap', null, el('table.transfer-compare', null,
          el('thead', null, el('tr', null, el('td'), el('th', { scope: 'col' }, 'على هذا الجهاز الآن'), el('th', { scope: 'col' }, 'في الملف'))),
          el('tbody', null,
            el('tr', null, el('th', { scope: 'row' }, 'الحروف المكتملة'), el('td', null, cur.done), el('td', null, inc.done)),
            el('tr', null, el('th', { scope: 'row' }, 'قيد التعلّم'), el('td', null, cur.learning), el('td', null, inc.learning)),
            el('tr', null, el('th', { scope: 'row' }, 'جولات سابقة مؤرشفة'), el('td', null, digits(c.current.archived)), el('td', null, digits(c.incoming.archived))),
            el('tr', null, el('th', { scope: 'row' }, 'آخر نشاط'), el('td', null, timeAr(c.current.last)), el('td', null, timeAr(c.incoming.last)))))),
        el('p.footnote', null, `حُفظ الملف في: ${timeAr(Date.parse(v.exportedAt))}`),
        el('h5', null, 'ماذا سيتغيّر؟'),
        el('ul.transfer-changes', null, changes),
        c.older ? el('p.transfer-warn', null, '⚠ هذا الملف أقدم من آخر نشاط على هذا الجهاز.') : null,
        c.current.archived > c.incoming.archived ? el('p.transfer-warn', null, `⚠ على هذا الجهاز ${digits(c.current.archived)} جولة سابقة مؤرشفة، وفي الملف ${digits(c.incoming.archived)}. ما ليس في الملف يبقى في النسخة الاحتياطية، ويمكنك التراجع بعد الاستبدال.`) : null,
        el('p.transfer-warn', null, el('span', { 'aria-hidden': 'true' }, '🎙️ '),
          recs > 0 ? `على هذا الجهاز ${recsN(recs)} بصوت طفل. التسجيلات تبقى كما هي بعد الاستبدال، وقد تكون لطفل آخر. يمكنك حذفها منفصلةً من قسم «تسجيلات هذا الجهاز» أدناه.`
            : 'التسجيلات الصوتية لا تنتقل مع الملف؛ سيسجّل الطفل صوته من جديد على هذا الجهاز.'),
        hadName ? el('p.footnote', null, 'سيُمسح اسم الطفل المحفوظ للشهادة على هذا الجهاز، ويُكتب من جديد عند طباعتها.') : null,
        el('p', null, 'سيُستبدل تقدّم هذا الجهاز كاملًا بما في الملف (لا دمج). تُحفظ نسخة من التقدّم الحالي، ويمكنك التراجع بعد الاستبدال.'),
        el('div.row.transfer-actions', null, replaceBtn, button('إلغاء', { variant: 'secondary', onClick: cancel }))));
      preview.querySelector('#transfer-preview-title').focus();
    };

    /* ٣) التراجع عن آخر استعادة (مرة واحدة) */
    const info = P.backupInfo();
    let undoSection = null;
    if (info) {
      const prev = info.doneIds.map((id) => Kanaan.Episodes.get(id)?.letter).filter(Boolean);
      const confirmBox = el('div.transfer-confirm', { hidden: true, role: 'group', 'aria-labelledby': 'undo-q' },
        el('p', { id: 'undo-q' }, el('b', null, 'هل تريد إعادة تقدّم هذا الجهاز كما كان قبل الاستعادة؟'), ' ما أنجزه الطفل بعد الاستعادة سيُلغى.'),
        el('div.row', null,
          button('نعم، تراجع', { onClick() {
            const r = P.undoRestore();
            if (!r.ok) {
              confirmBox.replaceChildren(status('error', r.reason === 'no-backup' ? '⚠ لا توجد نسخة سابقة للتراجع إليها.' : '⚠ تعذّر التراجع. أعد تحميل الصفحة ثم حاول مرة أخرى. لم يتغيّر شيء.'));
              return;
            }
            try { sessionStorage.setItem(TRANSFER_FLAG, 'undone'); } catch (e) { /* تجاهل */ }
            location.reload();
          } }),
          button('إلغاء', { variant: 'secondary', onClick: () => { confirmBox.hidden = true; undoBtn.hidden = false; undoBtn.focus(); } })));
      const undoBtn = button('تراجع عن الاستعادة', { variant: 'secondary', icon: '↩', onClick: () => {
        undoBtn.hidden = true; confirmBox.hidden = false; confirmBox.querySelector('.btn').focus();
      } });
      undoSection = el('section.transfer-step', null,
        el('h3', null, 'التراجع عن آخر استعادة'),
        el('p', null, `استُعيد التقدّم من ملف في ${timeAr(info.savedAt)}. التقدّم الذي كان على هذا الجهاز قبلها محفوظ (${prev.length ? `${lettersN(prev.length)}: ${prev.join('، ')}` : 'لم يكن فيه حروف مكتملة'}).`),
        el('p.footnote', null, 'التراجع يعيد كل شيء كما كان قبل الاستعادة (المراحل والمحاولات والمهام والمراجعات والملاحظات). يمكن التراجع مرة واحدة فقط.'),
        el('div.row', null, undoBtn), confirmBox);
    }

    /* ٤) تسجيلات هذا الجهاز: حذف منفصل بتأكيد صريح */
    const recBox = el('div.transfer-recs', null, el('p.footnote', null, '…'));
    const paintRecs = async (msg) => {
      const n = await Kanaan.Archive.count();
      const parts = [msg || null];
      if (n == null) parts.push(el('p', null, 'تعذّر الوصول إلى التسجيلات على هذا الجهاز.'));
      else if (n === 0) parts.push(el('p', null, 'لا توجد تسجيلات صوتية على هذا الجهاز.'));
      else {
        const confirmBox = el('div.transfer-confirm.is-danger', { hidden: true, role: 'group', 'aria-labelledby': 'rec-q' },
          el('p', { id: 'rec-q' }, el('b', null, `⚠ سيُحذف ${recsN(n)} نهائيًا من هذا الجهاز. لا يمكن استرجاع التسجيلات بعد حذفها.`), ' لن يتغيّر تقدّم الطفل.'),
          el('div.row', null,
            button('نعم، احذف التسجيلات نهائيًا', { variant: 'danger', icon: '🗑', async onClick() {
              await Kanaan.Archive.clear();
              const left = await Kanaan.Archive.count();
              await paintRecs(left === 0 ? status('ok', '✔ حُذفت التسجيلات من هذا الجهاز.') : status('error', '⚠ تعذّر حذف التسجيلات. حاول مرة أخرى.'));
              recBox.querySelector('.transfer-msg')?.setAttribute('tabindex', '-1');
              recBox.querySelector('.transfer-msg')?.focus();
            } }),
            button('إلغاء', { variant: 'secondary', onClick: () => { confirmBox.hidden = true; delBtn.hidden = false; delBtn.focus(); } })));
        const delBtn = button('حذف تسجيلات هذا الجهاز…', { variant: 'ghost', icon: '🗑', onClick: () => {
          delBtn.hidden = true; confirmBox.hidden = false; confirmBox.querySelector('.btn--secondary').focus();
        } });
        parts.push(el('p', null, `على هذا الجهاز ${recsN(n)} بصوت الطفل (نطق الحروف والمهام). التسجيلات محفوظة هنا فقط، ولا تنتقل مع ملف التقدّم، ولا تُحذف عند الاستعادة.`),
          el('div.row', null, delBtn), confirmBox);
      }
      recBox.replaceChildren(...parts.filter(Boolean));
    };
    paintRecs();

    const top = result === 'restored' ? status('ok', '✔ استُعيد التقدّم من الملف. يستطيع الطفل المتابعة الآن من حيث توقّف.')
      : result === 'undone' ? status('ok', '✔ عاد تقدّم هذا الجهاز كما كان قبل الاستعادة.') : null;

    const d = open('transfer', '💾 نقل التقدّم بين الأجهزة',
      el('div.guide.transfer', null,
        top,
        el('p', null, 'احفظ تقدّم الطفل في ملف صغير، ثم افتحه على جهاز آخر (هاتف أو حاسوب) ليكمل الطفل من حيث توقّف.'),
        transferNote(),
        el('section.transfer-step', null,
          el('h3', null, '١. احفظ تقدّم هذا الجهاز'),
          el('p', null, el('b', null, 'على هذا الجهاز: '), `${cur.done}. قيد التعلّم: ${cur.learning}.`),
          el('div.row', null, button('حفظ ملف التقدّم', { icon: '💾', onClick: saveFile })),
          saveStatus),
        el('section.transfer-step', null,
          el('h3', null, '٢. استعد التقدّم من ملف'),
          el('p', null, 'على الجهاز الذي سيكمل عليه الطفل: اختر ملف التقدّم. ستظهر مقارنة واضحة قبل أي تغيير.'),
          el('div.row', null, chooseBtn), input, preview),
        undoSection,
        el('section.transfer-step', null, el('h3', null, 'تسجيلات هذا الجهاز'), recBox)));
    return d;
  }

  // بعد الاستعادة أو التراجع تُعاد الصفحة: نفتح النافذة نفسها بنتيجة العملية وزر التراجع
  window.addEventListener('load', () => {
    let r = null;
    try { r = sessionStorage.getItem(TRANSFER_FLAG); sessionStorage.removeItem(TRANSFER_FLAG); } catch (e) { /* تجاهل */ }
    if (r === 'restored' || r === 'undone') setTimeout(() => transfer({ result: r }), 300);
  });
  // استعادة أو تراجع من نافذة أخرى: هذه الصفحة قديمة ومقفلة عن الحفظ — نطلب إعادة تحميلها
  document.addEventListener('kanaan:progress-replaced', () => {
    open('stale', '🔄 تغيّر تقدّم الطفل', { actions: [Kanaan.UI.button('أعد تحميل الصفحة', { icon: '🔄', onClick: () => location.reload() })] },
      el('div.guide', null,
        el('p', null, 'استُعيد تقدّم الطفل (أو أُعيد كما كان) في نافذة أخرى من المحطة على هذا الجهاز.'),
        el('p', null, 'أعد تحميل هذه الصفحة حتى يظهر التقدّم الجديد. لن يُحفظ شيء من هذه الصفحة قبل إعادة تحميلها.')));
  });

  /** تفاصيل حرف واحد للمعلّم (كانت في شاشة النجاح؛ صارت هنا بعيدًا عن شاشة الطفل) */
  const STAGE_AR = { listen: 'أستمع', discriminate: 'أميّز', discover: 'أكتشف', speak: 'أنطق', build: 'أبني', write: 'أكتب', apply: 'أوظّف' };

  /** جدول جولة واحدة (الحالية أو مؤرشفة). withReview: حكم المعلّم يخصّ التسجيل الحالي فقط */
  function runTable(rec, epId, withReview) {
    const yesNo = (v) => (v ? 'نعم' : 'لا');
    const p = rec.pronunciation;
    const pronNote = () => {
      if (!p) return '';
      if (p.mode === 'self-report') return 'نطق أمام الكبير (دون ميكروفون)';
      const selfs = (p.self || []).map((x) => (x === 'yes' ? 'مثل النموذج' : 'أعاد')).join('، ');
      const R = withReview ? Kanaan.Progress.reviewOf(epId) : null;
      const rv = R?.verdict ? ` — المعلّم: ${R.verdict === 'ok' ? '✓ نطق صحيح' : '🔄 يحتاج إلى تدريب'}` : '';
      const silent = (p.levels || []).filter((l) => l === 'silent').length;
      return `${p.completed ? 'سُجّل الصوت' : 'لم يصل صوت'}${silent ? ` — صامت ${digits(silent)}` : ''}${selfs ? ` — رأي الطفل: ${selfs}` : ''}${rv}`;
    };
    const row = (label, a, extra = '') => el('tr', null,
      el('th', { scope: 'row' }, label),
      el('td', null, a ? yesNo(a.success || a.completed) : '—'),
      el('td', null, a && a.attempts != null ? digits(a.attempts) : '—'),
      el('td', null, a && a.firstTry != null ? yesNo(a.firstTry) : '—'),
      el('td', null, extra));
    const w = rec.writing;
    const writeNote = [
      w?.levels ? Object.entries(w.levels).map(([k, v]) => `${({ trace: 'أتتبّع', complete: 'أُكمل', free: 'أكتب' })[k]} ${v.pass ? '✔' : '↻'}`).join(' — ') : '',
      w?.mode === 'paper' ? 'على الورقة' : ''
    ].filter(Boolean).join(' — ');
    return el('div.table-wrap', null, el('table', null,
      el('thead', null, el('tr', null, ['النشاط', 'أنجز؟', 'المحاولات', 'من أول مرة؟', 'ملاحظة'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', null,
        row('الاستماع', rec.listened, rec.listened ? `مرات الاستماع: ${digits(rec.listened.times || 0)}` : ''),
        row('التمييز السمعي', rec.discrimination),
        row('اكتشاف الحرف', rec.revealed),
        row('النطق', p, pronNote()),
        row('تركيب الكلمة', rec.wordBuilding),
        row('الكتابة', w, writeNote),
        row('أشكال الحرف', rec.forms),
        row('موضع الصوت', rec.meaning),
        row('نقل التعلم', rec.transfer, rec.transfer ? `قنوات مسموعة: ${digits(rec.transfer.channelsHeard || 0)}` : ''),
        rec.review ? row('مراجعة الأرشيف', rec.review, `الحرف ${rec.review.letter}`) : null)));
  }
  const stagesLine = (stages) => `المراحل: ${digits(stages.length)} من ٧${stages.length ? ` (${stages.map((s) => STAGE_AR[s]).join('، ')})` : ''}`;

  function letterDetails(ep) {
    const P = Kanaan.Progress;
    const e = P.get(ep.id);
    const rec = e.activities || {};
    const hist = P.history(ep.id);
    if (!Object.keys(rec).length && !hist.length) return null;
    const opened = P.isOpened(ep.id);
    const runNo = e.run || e.runs || 1;
    const head = opened
      ? `آخر جولة (رقم ${digits(runNo)}${e.completedAt ? '، مكتملة' : ''}). فُتح الحرف من جديد ولم تبدأ جولة جديدة بعد.`
      : `الجولة الحالية (رقم ${digits(runNo)})${e.completedAt ? '، مكتملة' : ''}`;
    const past = hist.slice().reverse().map((h) => el('details.teacher-run', null,
      el('summary', null, `الجولة ${digits(h.run)} — ${h.status === 'completed' ? 'مكتملة' : 'لم تكتمل'} — ${dateAr(h.startedAt)}${h.endedAt ? ` ← ${dateAr(h.endedAt)}` : ''}`),
      el('p.footnote', null, stagesLine(h.stages || [])),
      runTable(h.activities || {}, ep.id, false)));
    return el('details.teacher', null,
      el('summary', null, `تفاصيل حرف ${ep.letter}${hist.length ? ` — ${digits(hist.length + 1)} جولات` : ''}`),
      el('h4', null, head),
      el('p.footnote', null, `${e.startedAt ? `بدأت: ${dateAr(e.startedAt)} — ` : ''}${stagesLine(P.stagesDone(ep.id))}`),
      Object.keys(rec).length ? runTable(rec, ep.id, true) : el('p', null, 'لا محاولات في هذه الجولة.'),
      hist.length ? el('details.teacher-past', null,
        el('summary', null, `الجولات السابقة (${digits(hist.length)})`),
        ...past) : null);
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
        el('div.row', null, Kanaan.UI.button('دليل المساندة التربوية', { variant: 'secondary', icon: '🤝', onClick: () => support() })),
        el('p.footnote', null, 'كيف تساند الطفل في كل مرحلة دون أن تأخذ مكانه: ما قد تلاحظه، وخطوات المساندة، ومتى تسحبها.'),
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
        el('div.row', null, Kanaan.UI.button('نقل التقدّم إلى جهاز آخر', { variant: 'secondary', icon: '💾', onClick: () => transfer() })),
        Kanaan.Progress.storageError() ? el('p.transfer-warn', { role: 'alert' }, '⚠ تعذّر حفظ آخر تقدّم على هذا الجهاز (قد تكون مساحة التخزين ممتلئة أو التصفّح خاصًا). احفظوا نسخة بزر «نقل التقدّم» ثم حرّروا مساحة في المتصفح.') : null,
        el('p.footnote', null, '✔ أُنجز — … بدأ ولم ينجح بعد — الرقم = عدد المحاولات — الجدول لآخر جولة؛ الجولات السابقة في تفاصيل كل حرف'),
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
    const verdictAr = { ok: '✓ نطق صحيح', practice: '🔄 يحتاج إلى تدريب' };
    (async () => {
      await Kanaan.Archive.migrate();
      const rows = [];
      for (const ep of Kanaan.Episodes.list()) {
        const recs = Kanaan.Progress.recordings(ep.id);
        if (!recs.length) continue;
        const cards = [];
        for (const r of recs.slice().reverse()) {
          const rv = r.review || {};
          const blob = r.audio === 'here' && r.key ? await Kanaan.Archive.get(r.key) : null;
          const kept = 'بيانات التسجيل وحكم المعلّم محفوظة.';
          const where = r.audio === 'removed' ? (r.key ? `🔇 الصوت لم يعد متاحًا للاستماع: حُذف تلقائيًا لأن الجهاز يحفظ صوت آخر تسجيلين فقط. ${kept}` : `🔇 مراجعة لتسجيل سابق لم يعد صوته محفوظًا. ${kept}`)
            : r.audio === 'none' ? `🔇 الصوت غير متاح: تعذّر حفظه على هذا الجهاز. ${kept}`
            : !blob ? `🔇 الصوت غير متاح هنا: هو على جهاز آخر (التسجيلات لا تنتقل مع الملف). ${kept}` : '';
          const meta = [
            r.run ? `الجولة ${digits(r.run)}` : null,
            r.attempt ? `المحاولة ${digits(r.attempt)}` : null,
            r.at ? date(r.at) : null,
            r.self ? `رأي الطفل: ${r.self === 'yes' ? 'مثل النموذج' : 'أعاد المحاولة'}` : null
          ].filter(Boolean).join(' — ');
          const label = `${ep.letter}${r.run ? `، الجولة ${digits(r.run)}` : ''}${r.at ? `، ${date(r.at)}` : ''}`;
          const verdictBtn = (v) => {
            const b = el(`button.btn.btn--ghost.voice-verdict.voice-verdict--${v}`, { type: 'button', 'aria-pressed': String(rv.verdict === v), 'aria-label': `${verdictAr[v]}: تسجيل ${label}` }, verdictAr[v]);
            b.onclick = () => {
              const on = b.getAttribute('aria-pressed') !== 'true';
              Kanaan.Progress.review(ep.id, { verdict: on ? v : null }, r.id);
              b.parentNode.querySelectorAll('.voice-verdict').forEach((x) => x.setAttribute('aria-pressed', String(x === b && on)));
            };
            return b;
          };
          const live = !!blob;
          let note = null;
          if (live) {
            note = el('input.voice-note', { type: 'text', value: rv.note || '', placeholder: 'ملاحظة (اختياري)', 'aria-label': `ملاحظة المعلّم على تسجيل ${label}` });
            note.onchange = () => Kanaan.Progress.review(ep.id, { note: note.value.trim() }, r.id);
          }
          cards.push(el(`div.voice-rec${live ? '' : '.is-gone'}`, null,
            el('p.footnote', null, meta || 'تسجيل سابق'),
            where ? el('p.footnote.voice-gone', null, where) : null,
            live ? el('div.row', null,
              Kanaan.UI.button('التسجيل', { variant: 'secondary', icon: '▶', ariaLabel: `شغّل تسجيل ${label}`, onClick: () => { Kanaan.Sound.stop(); Kanaan.Archive.play(r.key); } }),
              Kanaan.UI.button('النموذج', { variant: 'ghost', icon: '🔊', onClick: () => { Kanaan.Sound.stop(); Kanaan.Sound.phoneme(ep.sound); } })) : null,
            live ? el('div.row', null, verdictBtn('ok'), verdictBtn('practice'))
              : el('p', null, `حكم المعلّم: ${rv.verdict ? verdictAr[rv.verdict] : 'لم يُراجَع'}${rv.note ? ` — ${rv.note}` : ''}`),
            note));
        }
        rows.push(el('div.voice-row', null, el('div.voice-head', null, el('span.voice-letter', null, ep.letter)), ...cards));
      }
      list.replaceChildren(...(rows.length ? rows : [el('p.footnote', null, 'لا توجد تسجيلات بعد. تظهر هنا بعد أن يسجّل الطفل صوته في مرحلة «أنطق».')]));
    })();
    return el('div', null,
      el('h3', null, 'تسجيلات النطق'),
      el('p.footnote', null, 'ⓘ يتأكد الجهاز من وصول الصوت فقط، ولا يحكم آليًا على صحة نطق الحرف. يقارن المتعلم صوته بالنموذج، ويراجع المعلم التسجيل بأذنه.'),
      // الحكم على النطق للمعلّم وحده: ثلاثة أسئلة قصيرة تجعل هذا الدور واضحًا وعمليًا
      el('details.voice-howto', null,
        el('summary', null, 'كيف أحكم على التسجيل بأذني؟'),
        el('ol', null,
          el('li', null, el('b', null, 'الصوت لا الاسم: '), 'هل نطق صوت الحرف (بَ) أم اسمه (باء)؟ المطلوب هنا الصوت.'),
          el('li', null, el('b', null, 'المخرج: '), 'شغّل «النموذج» ثم «التسجيل». هل خرج الصوت من المكان نفسه (الشفتان، طرف اللسان، الحلق…)؟'),
          el('li', null, el('b', null, 'القرار: '), 'إن كان قريبًا من النموذج فاختر «نطق صحيح». وإلا فاختر «يحتاج إلى تدريب»، واكتب ما سمعته، وارجعا معًا إلى «دليل النطق» في مرحلة «أنطق».')),
        el('p.footnote', null, 'لا تقل للطفل إنه أخطأ؛ يكفي أن تنطقا الصوت معًا مرة أخرى.')),
      el('p.footnote', null, 'يُحفظ صوت آخر تسجيلين لكل حرف، مع الجولة والمحاولة والتاريخ ورأي الطفل. حكمك مرتبط بالتسجيل نفسه، ويبقى ظاهرًا حتى بعد حذف صوت التسجيل الأقدم. التسجيلات على هذا الجهاز فقط وتعمل دون إنترنت.'),
      list);
  }

  /** خطوات تثبيت المحطة على هذا الجهاز (من زر «ثبّت التطبيق» في الاستوديو حين لا يتيح المتصفح التثبيت المباشر) */
  function install() {
    open('install', '📲 ثبّت المحطة كتطبيق', appSection());
  }

  function about() {
    open('about', 'ℹ️ عن محطة كنعان',
      el('div.guide.about-card', null,
        aboutFilm(),
        el('h3', null, 'رسالة المشروع'),
        el('p.about-mission', null, 'أن يحبّ الطفل حروف لغته وهو يكتشفها بأذنه أولًا، في قصة قريبة من بيته وهويته، وبخطوات صغيرة تبني ثقته بنفسه.'),
        el('h3', null, 'كيف يتعلّم الطفل في المحطة؟'),
        el('p', null, 'محطة كنعان للحروف بيئة تعلّم سمعية للمرحلة الأساسية المبكرة. يقودها كنعان، طفل فلسطيني يعمل مذيعًا في محطة إذاعية صغيرة.'),
        el('p', null, 'في كل حلقة تصل «رسالة غامضة» ينقصها حرف. يكتشفه الطفل بأذنه أولًا، ثم يراه، ثم ينطقه، ثم يبني به كلمة، ثم يستخدمه في كلمات جديدة. وكل حرف يكتشفه يعود إلى مكانه في الرسالة.'),
        el('p', null, 'الكلمات والمشاهد مستوحاة من البيت والقرية الفلسطينية: البيت والتين والثوب المطرّز والخبز والرمّان والزيت.'),
        el('p.footnote', null, 'لا تحكم المحطة آليًا على صحة النطق: يتأكد الجهاز من وصول الصوت فقط، ويقارن الطفل صوته بالنموذج، ويراجع المعلم التسجيل بأذنه.'),
        el('h3', null, 'أهداف المحطة'),
        el('p', null, 'يُنتظر من الطفل، بعد أن يمرّ بمراحل كل حرف، أن:'),
        el('ul.about-goals', null,
          el('li', null, el('b', null, 'يميّز '), 'صوت الحرف بأذنه من بين أصوات قريبة منه، قبل أن يراه.'),
          el('li', null, el('b', null, 'يتعرّف '), 'شكل الحرف في أول الكلمة ووسطها وآخرها، ويفرّق بين الحروف التي تتصل بما بعدها وتلك التي لا تتصل.'),
          el('li', null, el('b', null, 'ينطق '), 'صوت الحرف بمخرجه الصحيح، ويقارن صوته بالنموذج.'),
          el('li', null, el('b', null, 'يبني '), 'كلمات بسيطة من الحروف التي تعلّمها، ويحدّد موضع الحرف في الكلمة.'),
          el('li', null, el('b', null, 'يكتب '), 'الحرف بتتبّع مساره، ثم يوظّفه في كلمات جديدة لم يرها من قبل.'),
          el('li', null, el('b', null, 'يربط '), 'ما يتعلّمه ببيئته الفلسطينية: بيته وقريته وأكله وثوبه وأغانيه، فيشعر أن لغته قريبة منه.'),
          el('li', null, el('b', null, 'يثق '), 'بنفسه: يتقدّم بخطوات صغيرة بحسب سرعته، وتأتيه مساعدة لطيفة عند التعثّر دون أن يشعر بالخطأ.')),
        el('p', null, 'وللمعلم وولي الأمر: أن يجدا أدوات تساعدهما على المتابعة، وهي دليل المعلم، ودليل النطق، وسجلّ التقدّم، وتسجيلات الطفل التي تبقى على جهازه، والعمل دون إنترنت.'),
        el('h3', null, 'الفريق العلمي'),
        credit()),
      shareBlock());
  }

  /** فيلم قصير عن المحطة: يُحمَّل عند التشغيل فقط، ويُحفظ على الجهاز بعدها ليعمل دون إنترنت.
   *  نسخة «ملف HTML واحد» لا تحمله (حجمه كبير)، فلا يظهر فيها. */
  function aboutFilm() {
    const J = Kanaan.Journey;
    if (!J || !J.enabled()) return null;
    const note = el('p.film-note', { role: 'status', hidden: true });
    const video = el('video.about-film-video', { controls: true, playsinline: true, preload: 'none', poster: J.ABOUT_POSTER, src: J.ABOUT_VIDEO, 'aria-label': 'فيلم قصير عن محطة كنعان للحروف' });
    video.setAttribute('controlslist', 'nodownload noremoteplayback');
    J.addCaptions(video, J.ABOUT_CAPTIONS);
    video.addEventListener('play', () => { Kanaan.Sound.stop(); J.keepOffline(J.ABOUT_VIDEO); });
    video.addEventListener('error', () => {
      note.hidden = false;
      note.textContent = navigator.onLine ? 'تعذّر تشغيل الفيلم الآن. جرّب مرة أخرى بعد قليل.' : 'يحتاج الفيلم اتصالًا بالإنترنت أول مرة، ثم يعمل دونه.';
    });
    return el('figure.about-film', null,
      el('div.film-frame', null, video),
      el('figcaption', null, '🎬 المحطة في دقيقة'),
      note);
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

  return { open, achievements, progress, letters, teacher, about, tools, share, transfer, support, install };
})();
