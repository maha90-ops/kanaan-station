/**
 * الشاشة ٤ — الآن دورك (النطق)
 * لماذا يسجّل صوته؟ الإنتاج يثبّت التمثيل الصوتي، والاستماع إلى صوته ومقارنته
 * بالنموذج يبني «المراقبة الذاتية». التقييم الآلي تقريبي ولا يحجز الطفل أبدًا.
 */
Kanaan.UI.registerScreen({
  id: 'speak',
  stage: 'speak',
  render({ ep, next, alive }) {
    const { el, button, digits } = Kanaan.UI;
    const act = ep.pronunciationActivity;
    const fb = ep.feedback.pronunciation;
    let rec = null, playbackUrl = null, attempts = 0, silentTries = 0, heardOnce = false;

    const modelBtn = () => button('استمع للنموذج', {
      variant: 'secondary', icon: '🔊',
      onClick: () => Kanaan.Sound.phoneme(ep.sound)
    });

    const panel = el('div.mic-panel');
    const footnote = el('p.footnote', null, act.evaluator === 'clarity'
      ? 'ⓘ يتحقق الجهاز فقط من وصول صوتك بوضوح؛ قارن نطقك بالنموذج، وأذن المعلّم هي الحكم.'
      : 'ⓘ تقدير تقريبي يقدّره الجهاز من شكل الصوت (على الجهاز نفسه، دون إرسال)؛ أذن المعلّم هي الحكم الأدق.');

    /* --- الحالة ١: جاهز للتسجيل --- */
    function ready() {
      Kanaan.UI.nav.clear();   // كما كان: لا «متابعة» أثناء التسجيل من جديد
      panel.replaceChildren(
        el('button.mic-btn', { type: 'button', onclick: startRec },
          el('span.mic-icon', { 'aria-hidden': 'true' }, '🎙️'),
          el('span.mic-label', null, attempts ? 'سجّل مرة أخرى' : 'سجّل نطقك')),
        el('div.row.row--center', null, modelBtn()));
    }

    /* --- الحالة ٢: يسجّل --- */
    async function startRec() {
      Kanaan.Host.hide();
      Kanaan.Sound.stop();
      const bars = Array.from({ length: 7 }, () => el('span.level-bar'));
      const timeLeft = el('span.rec-time');
      const stopBtn = button('إيقاف', { variant: 'stop', icon: '⏹', onClick: () => finish() });
      panel.replaceChildren(
        el('div.rec-indicator', { role: 'status' },
          el('span.rec-dot', { 'aria-hidden': 'true' }), 'أسمعك الآن… ', timeLeft),
        el('div.level', { 'aria-hidden': 'true' }, bars),
        el('div.row.row--center', null, stopBtn));
      stopBtn.focus();

      try {
        rec = await Kanaan.Recorder.start({
          maxMs: act.maxRecordMs,
          profile: act.profile,
          onLevel(v) {
            bars.forEach((b, i) => {
              const k = 1 - Math.abs(i - 3) / 4;
              b.style.transform = `scaleY(${0.15 + Math.min(1, v * 1.6) * k})`;
            });
            if (!rec) return;
            const elapsed = performance.now() - rec.startedAt;
            timeLeft.textContent = `(${digits(Math.max(0, Math.ceil((act.maxRecordMs - elapsed) / 1000)))})`;
            if (elapsed >= act.maxRecordMs) finish();
          }
        });
      } catch (err) {
        noMic(err);
      }
    }

    /* --- الحالة ٣: النتيجة --- */
    let finishing = false;
    async function finish() {
      if (!rec || finishing) return;
      finishing = true;
      const recording = await rec.stop();
      rec = null; finishing = false;
      if (!alive()) return;
      attempts++;
      if (playbackUrl) URL.revokeObjectURL(playbackUrl);
      playbackUrl = recording.playbackUrl;

      // تحليل المقطع يحتاج العيّنات نفسها: نفكّ ملف التسجيل (محليًا). إن تعذّر نكتفي بالوضوح.
      let useAct = act;
      if (act.evaluator === 'cv') {
        try { if (recording.blob) recording.pcm = await Kanaan.Phonetics.decode(recording.blob); } catch (e) { /* متصفح لا يفكّ الصيغة */ }
        if (!recording.pcm) useAct = { ...act, evaluator: 'clarity' };
        if (!alive()) return;
      }
      const result = Kanaan.Pronunciation.evaluate(recording, useAct);
      Kanaan.Progress.pronunciation(ep.id, result);
      if (result.reason !== 'silent') Kanaan.Archive.save(`voice:${ep.id}`, recording.blob);
      showResult(result);
    }

    function showResult(result) {
      const praise = Kanaan.AudioLib.vary(ep, 'feedback.pronunciation.excellent');
      const look = {
        excellent: { icon: '🌟', text: praise.text },
        close: { icon: '👍', text: fb.close },
        retry: { icon: '🔁', text: fb.retry },
        clear: { icon: '👂', text: fb.clear }
      }[result.reason === 'noisy' ? 'close' : result.level];   // ضجيج: لا نقول «سمعتك بوضوح»
      const tip = result.level === 'excellent' || (result.level === 'clear' && result.reason !== 'noisy') ? null : act.tips[result.reason];
      const good = result.level === 'excellent' || (result.level === 'clear' && result.reason !== 'noisy');
      // لم يصل صوت: لا نقول «استمعتُ إلى نطقك»، ولا نعرض «استمع لصوتك» (لا شيء فيه)
      const silent = result.reason === 'silent';
      if (silent) silentTries++; else heardOnce = true;

      const mine = playbackUrl && !silent ? button('استمع لصوتك', {
        variant: 'secondary', icon: '▶',
        onClick: () => { const a = new Audio(playbackUrl); a.play(); }
      }) : null;
      const retry = button('أعد المحاولة', { variant: 'secondary', icon: '🎙️', onClick: startRec });
      if (!alive()) return;   // غادر الطفل الشاشة أثناء الانتظار: لا نضع زرها على شاشة أخرى
      // المتابعة لا تتوقف على صحة النطق، لكنها تنتظر محاولة سُمع فيها صوت
      // (أو محاولتين صامتتين: ميكروفون معطّل لا يحبس الطفل)
      if (heardOnce || silentTries >= 2) Kanaan.UI.nav.set('متابعة', next); else Kanaan.UI.nav.clear();
      const heardLine = silent ? null : fb.heard;

      panel.replaceChildren(
        heardLine ? el('p.heard', null, '👂 ', heardLine) : null,
        el(`div.result.result--${result.level}`, { role: 'status' },
          el('span.result-icon', { 'aria-hidden': 'true' }, look.icon),
          el('div', null,
            el('p.result-text', null, look.text),
            tip ? el('p.result-tip', null, '💡 ', tip) : null)),
        el('div.row.row--center', null, mine, modelBtn(), retry),
        null);
      const spoken = [heardLine, look.text].filter(Boolean).join(' ');
      Kanaan.UI.announce(tip ? `${spoken} ${tip}` : spoken);
      Kanaan.Sound.sfx(good ? 'success' : 'gentle');
      const lvl = result.reason === 'noisy' ? 'close' : result.level;
      Kanaan.Sound.say(spoken, { who: 'kanaan', cue: lvl === 'excellent' ? praise.cue : Kanaan.AudioLib.lineCue(ep, `feedback.pronunciation.${lvl}`) });
      if (good) Kanaan.Puppet.express('happy'); else Kanaan.Puppet.express('encourage');
    }

    /* --- بديل: لا ميكروفون — لا يعلق الطفل --- */
    function noMic(err) {
      rec = null;
      const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      panel.replaceChildren(
        el('div.result.result--close', { role: 'status' },
          el('span.result-icon', { 'aria-hidden': 'true' }, '🎧'),
          el('div', null,
            el('p.result-text', null, denied ? 'لم نحصل على إذن الميكروفون.' : 'الميكروفون غير متاح في هذا الجهاز.'),
            el('p.result-tip', null, `انطق «${ep.sound.label}» بصوت عالٍ أمام معلّمك أو أحد أفراد أسرتك، ثم اضغط الزر.`))),
        el('div.row.row--center', null,
          modelBtn(),
          denied ? button('حاول مرة أخرى', { variant: 'secondary', icon: '🎙️', onClick: startRec }) : null,
          button('نطقتُ الصوت', {
            icon: '✔',
            onClick: () => { Kanaan.Progress.pronunciation(ep.id, { mode: 'self-report', level: null }); next(); }
          })));
    }

    ready();
    const node = el('section.screen.screen--speak', { 'aria-labelledby': 'speak-title' },
      el('h2.screen-title', { id: 'speak-title', tabindex: '-1' }, 'الآن دورك'),
      el('div.model-strip', null,
        el('span.model-letter', { 'aria-hidden': 'true' }, ep.letter),
        el('span.model-sound', null, `صوته: ${ep.sound.label}`)),
      panel, footnote);

    return {
      node,
      onEnter() { Kanaan.Host.say(ep.script.speak, { cue: Kanaan.AudioLib.lineCue(ep, 'script.speak') }); },
      cleanup() {
        if (rec) rec.stop();
        if (playbackUrl) URL.revokeObjectURL(playbackUrl);
      }
    };
  }
});
