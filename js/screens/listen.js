/**
 * ١ أستمع — صوت يختبئ في المحطة
 * لماذا؟ الأذن قبل العين: يسمع الطفل الصوت الهدف («بَ بَ بَ») قبل أي رمز أو صورة،
 * فيُبنى التمثيل الصوتي أولًا. الراديو هو مركز الشاشة: موجاته وشاشته تتحرك مع الصوت فقط.
 *
 * 📻 موجة كنعان الحية (Kanaan.Tuner، تُطفأ بـ Kanaan.Features.liveTuning):
 * بدل أن يُشغَّل الصوت وحده، يحرّك الطفل مؤشر الراديو حتى يلتقط إشارة المحطة،
 * فيُشغَّل التسجيل البشري نفسه (play أدناه دون تغيير). دون الميزة تعمل الشاشة كما كانت.
 * التوليف أول مرة فقط لكل حرف: إن سبق للطفل التقاط إشارة هذا الحرف، يبدأ الراديو مضبوطًا
 * ويُشغَّل الصوت مباشرة كما في المسار الأصلي، ويبقى «أعد التوليف» لمن يريد أن يلعب.
 */
Kanaan.UI.registerScreen({
  id: 'listen',
  stage: 'listen',
  render({ ep, next, alive }) {
    const { el, button, wait } = Kanaan.UI;
    const radio = Kanaan.UI.radio({ big: true });
    const wave = Kanaan.UI.waveView(radio.canvas);
    const status = el('p.signal-status', { 'aria-live': 'polite' }, '📡 المحطة تستقبل…');
    let busy = false, heard = 0;
    const tuner = Kanaan.Features && Kanaan.Features.liveTuning && Kanaan.Tuner && Kanaan.Sound.canPlay(ep.sound)
      ? Kanaan.Tuner.create({ ep, radio, alive, onLock: () => afterLock(), preLocked: Kanaan.Tuner.wasTuned(ep) }) : null;

    async function play() {
      if (busy) return;
      busy = true;
      Kanaan.Host.hide();
      radio.node.classList.add('is-on');
      status.textContent = '👂 استمع…';
      const { analyser, done } = Kanaan.Sound.phoneme(ep.sound, { repeat: 3 });
      analyser ? wave.live(analyser) : wave.speech();
      await done;
      wave.idle();
      radio.node.classList.remove('is-on');
      status.textContent = '📡 انتهى الصوت.';
      busy = false;
      heard++;
      Kanaan.Progress.patch(ep.id, 'listened', { success: true, times: heard }, { passive: true });
      if (!alive()) return;   // غادر الطفل الشاشة أثناء الانتظار: لا نضع زرها على شاشة أخرى
      actions.hidden = false;
      Kanaan.UI.nav.set('ميّز الصوت', next);
    }

    const again = button('اسمعه مرة أخرى', { variant: 'secondary', icon: '🔁', onClick: play });
    const actions = el('div.row.row--center', { hidden: true }, again);

    // بعد التقاط الإشارة: التسجيل البشري للحرف (play) ثم جملة «هل سمعته؟» كما في المسار الأصلي
    let afterLockOnce = false;
    async function afterLock() {
      await play();
      if (!alive() || afterLockOnce) return;
      afterLockOnce = true;
      Kanaan.Host.say(ep.script.listenAfter, { cue: Kanaan.AudioLib.lineCue(ep, 'script.listenAfter'), keep: false });
    }
    if (tuner) {
      actions.append(button('أعد التوليف', { variant: 'ghost', icon: '🎚️', onClick: () => {
        if (busy) return;
        tuner.reset();
        scaleFocus();
      } }));
    }
    const scaleFocus = () => { const s = tuner && tuner.node.querySelector('.tuner-scale'); s && s.focus({ preventScroll: true }); };
    // إيقاف الصوت: تشويش التوليف + أي صوت يعمل الآن (بطلب صريح من الطفل)
    const stopBtn = tuner ? button('أوقف الصوت', { variant: 'ghost', icon: '⏹', onClick: () => {
      tuner.silence();
      Kanaan.Sound.stop();
    } }) : null;
    if (stopBtn) stopBtn.classList.add('tuner-stop');

    const node = el('section.screen.screen--listen', { 'aria-labelledby': 'listen-title' },
      el('h2.screen-title', { id: 'listen-title', tabindex: '-1' }, 'أستمع'),
      radio.node, tuner ? tuner.node : null, stopBtn, status, actions,
      Kanaan.Sound.canPlay(ep.sound) ? null
        : el('p.footnote', null, `ⓘ لا يتوفّر صوت لهذا الحرف على هذا الجهاز بعد؛ اطلب من معلّمك أن ينطق «${ep.sound.label}».`));

    return {
      node,
      async onEnter() {
        await Kanaan.Host.say(ep.script.listenIntro, { cue: Kanaan.AudioLib.lineCue(ep, 'script.listenIntro') });
        if (!alive()) return;
        if (tuner && !tuner.locked) {
          status.textContent = '🎚️ حرّك المؤشر حتى تضيء اللمبة.';
          await tuner.prompt();
          return;   // يكمل afterLock عند التقاط الإشارة
        }
        afterLockOnce = true;   // «هل سمعته؟» تُقال هنا مرة واحدة، لا بعد إعادة التوليف
        await wait(250);
        await play();
        if (!alive()) return;
        Kanaan.Host.say(ep.script.listenAfter, { cue: Kanaan.AudioLib.lineCue(ep, 'script.listenAfter'), keep: false });
      },
      cleanup() { wave.destroy(); tuner && tuner.destroy(); }
    };
  }
});
