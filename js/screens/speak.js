/**
 * الشاشة ٤ — الآن دورك (النطق)
 * لماذا يسجّل صوته؟ الإنتاج يثبّت التمثيل الصوتي، والاستماع إلى صوته ومقارنته
 * بالنموذج يبني «المراقبة الذاتية».
 *
 * الصدق التربوي: الجهاز يتحقق فقط من وصول الصوت (Kanaan.Pronunciation)، ولا يحكم
 * على صحة نطق الحرف. الحكم هنا للطفل (مقارنة ذاتية) وللمعلّم (مراجعة التسجيل).
 * الملاحظة الأكاديمية للكبار في «دليل المعلم» ← تسجيلات النطق، لا على شاشة الطفل.
 *
 * المسار: سجّل ← «تم تسجيل صوتك» ← استمع للنموذج ثم لصوتك ← «هل نطقتَ الصوت مثل النموذج؟»
 *         نعم ← متابعة · سأحاول مرة أخرى ← إرشاد النطق ← تسجيل جديد
 */
Kanaan.UI.registerScreen({
  id: 'speak',
  stage: 'speak',
  render({ ep, next, alive }) {
    const { el, button, digits } = Kanaan.UI;
    const act = ep.pronunciationActivity;
    const fb = ep.feedback.pronunciation;
    const cue = (k) => Kanaan.AudioLib.lineCue(ep, `feedback.pronunciation.${k}`);
    let rec = null, playbackUrl = null, attempts = 0, silentTries = 0;

    const playModel = () => Kanaan.Sound.phoneme(ep.sound).done;
    const playMine = () => (playbackUrl ? Kanaan.Sound.playClip(playbackUrl, { who: 'radio' }) : Promise.resolve());
    const modelBtn = () => button('استمع للنموذج', { variant: 'secondary', icon: '🔊', onClick: () => { Kanaan.Sound.stop(); playModel(); } });

    // إرشاد النطق: ثابت، يصف كيف يُنطق الحرف، ولا يشخّص نطق الطفل
    const guideCue = Kanaan.AudioLib.lineCue(ep, 'pronunciationActivity.guide');
    const sayGuide = () => Kanaan.Host.say(act.guide, { cue: guideCue });
    const guide = el('div.speak-guide', null,
      el('span.speak-guide-icon', { 'aria-hidden': 'true' }, '💡'),
      el('p', null, act.guide),
      el('button.speak-guide-play', { type: 'button', 'aria-label': 'استمع إلى الإرشاد', onclick: () => { Kanaan.Sound.stop(); sayGuide(); } }, '🔊'));

    const panel = el('div.mic-panel');

    /* --- الحالة ١: جاهز للتسجيل --- */
    function ready() {
      Kanaan.UI.nav.clear();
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

    /* --- الحالة ٣: ما بعد التسجيل --- */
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

      const result = Kanaan.Pronunciation.evaluate(recording);
      Kanaan.Progress.pronunciation(ep.id, result);
      if (result.level === 'silent') return silent();
      // التسجيل محفوظ على الجهاز فقط (IndexedDB): يُبثّ «على الهواء» ويراجعه المعلّم
      Kanaan.Archive.save(`voice:${ep.id}`, recording.blob);
      compare();
    }

    /** لم يصل صوت واضح: لا مقارنة (لا شيء فيها)، ونعيده إلى التسجيل */
    function silent() {
      silentTries++;
      panel.replaceChildren(
        el('div.result.result--retry', { role: 'status' },
          el('span.result-icon', { 'aria-hidden': 'true' }, '🎙️'),
          el('p.result-text', null, fb.silent)),
        el('div.row.row--center', null,
          button('سجّل مرة أخرى', { icon: '🎙️', onClick: startRec }), modelBtn()));
      // ميكروفون معطّل لا يحبس الطفل: بعد محاولتين صامتتين تظهر «متابعة»
      if (silentTries >= 2) Kanaan.UI.nav.set('متابعة', next); else Kanaan.UI.nav.clear();
      Kanaan.UI.announce(fb.silent);
      Kanaan.Sound.sfx('gentle');
      Kanaan.Puppet.express('encourage');
      Kanaan.Host.say(fb.silent, { cue: cue('silent') });
    }

    /** تم التسجيل ← مقارنة ذاتية: النموذج ثم صوته ← سؤال */
    async function compare() {
      Kanaan.UI.nav.clear();
      const step = (n, label, icon, play) => {
        const b = el('button.compare-step', { type: 'button' },
          el('span.compare-num', { 'aria-hidden': 'true' }, digits(n)),
          el('span.compare-icon', { 'aria-hidden': 'true' }, icon),
          el('span', null, label));
        b.onclick = async () => { Kanaan.Sound.stop(); b.classList.add('is-reading'); await play(); b.classList.remove('is-reading'); };
        return b;
      };
      const modelStep = step(1, 'نموذج كنعان', '🔊', playModel);
      const mineStep = step(2, 'صوتي', '▶', playMine);
      const ask = el('div.compare-ask', { hidden: true },
        el('p.question-text', null, fb.ask),
        el('div.row.row--center', null,
          button('نعم، سأتابع', { icon: '✓', onClick: () => { Kanaan.Sound.stop(); Kanaan.Progress.selfCheck(ep.id, 'yes'); next(); } }),
          button('سأحاول مرة أخرى', { variant: 'secondary', icon: '🔄', onClick: tryAgain })));

      panel.replaceChildren(
        el('div.result.result--recorded', { role: 'status' },
          el('span.result-icon', { 'aria-hidden': 'true' }, '✓'),
          el('p.result-text', null, fb.recorded)),
        el('div.compare', null,
          el('p.compare-title', null, fb.compare),
          el('div.compare-steps', null, modelStep, mineStep)),
        ask);
      Kanaan.UI.announce(`${fb.recorded} ${fb.compare}`);
      Kanaan.Sound.sfx('success');
      Kanaan.Puppet.express('happy');

      // يسمع الطفل المقارنة كاملة مرة واحدة، ثم يُسأل. الأزرار تبقى ليعيد متى شاء.
      await Kanaan.Host.say(fb.recorded, { cue: cue('recorded') });
      if (!alive()) return;
      await Kanaan.Host.say(fb.compare, { cue: cue('compare') });
      if (!alive()) return;
      Kanaan.Host.hide();
      for (const b of [modelStep, mineStep]) {
        if (!alive()) return;
        b.classList.add('is-reading');
        await (b === modelStep ? playModel() : playMine());
        b.classList.remove('is-reading');
        await new Promise((r) => setTimeout(r, 350));
      }
      if (!alive()) return;
      // يسأل كنعان أولًا، ثم تختفي الفقاعة ويظهر زرّا الجواب (لا تغطّيهما على الهاتف)
      await Kanaan.Host.say(fb.ask, { cue: cue('ask') });
      if (!alive()) return;
      Kanaan.Host.hide();
      ask.hidden = false;
      ask.classList.add('appear');
    }

    /** يريد المحاولة مرة أخرى: نذكّره كيف يُنطق الحرف، ثم يسجّل */
    async function tryAgain() {
      Kanaan.Sound.stop();
      Kanaan.Progress.selfCheck(ep.id, 'retry');
      ready();
      guide.classList.add('is-reading');
      await sayGuide();
      guide.classList.remove('is-reading');
      if (alive()) Kanaan.Host.hide();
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
            el('p.result-tip', null, 'انطق الصوت بصوت عالٍ أمام معلّمك أو أحد أفراد أسرتك، ثم اضغط الزر.'))),
        el('div.row.row--center', null,
          modelBtn(),
          denied ? button('جرّب الميكروفون مرة أخرى', { variant: 'secondary', icon: '🎙️', onClick: startRec }) : null,
          button('نطقتُ الصوت', {
            icon: '✔',
            onClick: () => { Kanaan.Sound.stop(); Kanaan.Progress.pronunciation(ep.id, { mode: 'self-report', level: 'self-report' }); next(); }
          })));
      // بصوت كنعان، ثم صوت الحرف نفسه نموذجًا
      Kanaan.Sound.say('انطق الصوت بصوت عالٍ أمام معلّمك أو أحد أفراد أسرتك، ثم اضغط الزر.', { who: 'kanaan', cue: 'common/ui.speak.nomic' })
        .then((res) => { if (res === 'file' && alive()) playModel(); });
    }

    ready();
    const node = el('section.screen.screen--speak', { 'aria-labelledby': 'speak-title' },
      el('h2.screen-title', { id: 'speak-title', tabindex: '-1' }, 'الآن دورك'),
      el('div.model-strip', null,
        el('span.model-letter', { 'aria-hidden': 'true' }, ep.letter),
        el('span.model-sound', null, `صوته: ${ep.sound.label}`)),
      guide, panel);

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
