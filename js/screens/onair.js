/**
 * 🔴 على الهواء — الطفل مذيع.
 * لماذا؟ يتحوّل تسجيل الطفل من «اختبار» إلى «بثّ» يملكه: ملكية + دافعية + مراقبة ذاتية
 * (يسمع صوته في سياق حقيقي). بعد البث يضيء حرفه كمحطة جديدة على لوحة الترددات.
 */
Kanaan.UI.registerScreen({
  id: 'onair',
  stage: null,
  render({ ep, next, alive }) {
    const { el, button, wait } = Kanaan.UI;
    const sign = el('div.onair-sign', { 'aria-hidden': 'true' }, el('span.onair-dot'), 'على الهواء');
    // راديو المحطة: موجته تتحرك وحدها مع كل ما يُبث (صوت الحرف، صوت الطفل، الكلمة)
    const radio = Kanaan.UI.radio({ compact: true });
    const wave = Kanaan.UI.waveView(radio.canvas);
    const dialSlot = el('div.dial-slot');
    const actions = el('div.row.row--center');
    let started = false;
    const noVoiceNote = () => el('p.footnote', null, 'ⓘ لم يُسجَّل صوتك في هذه الجولة، فبثثنا نموذج المحطة لصوت الحرف. سجّل صوتك في «أنطق» لتسمعه هنا في المرة القادمة.');

    async function broadcast() {
      if (started) return;
      started = true;
      actions.replaceChildren();
      Kanaan.UI.nav.clear();   // أثناء البث لا انتقال؛ يعود الزر بعد انتهائه
      sign.classList.add('is-live');
      Kanaan.Sound.sfx('tune');
      await wait(600);
      await Kanaan.Host.say(ep.script.onairIntro, { cue: Kanaan.AudioLib.lineCue(ep, 'script.onairIntro') });
      if (!alive()) return;
      const had = await Kanaan.Archive.playVoice(ep.id, { currentRun: true });
      if (!alive()) return;
      if (!had) {
        // لا تسجيل للطفل في هذه الجولة: لا نمدح صوتًا لم يُسمع. نبثّ نموذج المحطة لصوت الحرف
        // (جملة التقديم قبله «استمعوا إلى صوت الحرف…» تناسبه)، ونقول ذلك بصدق نصًّا.
        dialSlot.replaceChildren(noVoiceNote());
        await Kanaan.Sound.phoneme(ep.sound).done;
        if (!alive()) return;
      }
      await Kanaan.Host.say(ep.script.onairWord, { cue: Kanaan.AudioLib.lineCue(ep, 'script.onairWord') });
      if (!alive()) return;
      await Kanaan.Sound.say(ep.exampleWord.text, { cue: ep.exampleWord.cue, rate: 0.75 });
      if (!alive()) return;   // غادر الطفل الشاشة أثناء الانتظار: لا نضع زرها على شاشة أخرى
      sign.classList.remove('is-live');
      Kanaan.Sound.sfx('built');
      Kanaan.Host.hide();
      // محطة جديدة تضيء
      dialSlot.replaceChildren(
        ...(had ? [] : [noVoiceNote()]),
        el('p.question-text', null, `محطة جديدة على لوحة الترددات: ${ep.letter} ${Kanaan.Dial.freq(ep)}`),
        Kanaan.Dial.create({ fresh: ep.id }).node);
      actions.replaceChildren(
        button('أعد البث', { variant: 'ghost', icon: '🔁', onClick: () => { started = false; broadcast(); } }));
      Kanaan.UI.nav.set('متابعة', next);
    }

    actions.append(button('ابدأ البث', { icon: '🔴', big: true, onClick: broadcast }));

    const node = el('section.screen.screen--onair', { 'aria-labelledby': 'onair-title' },
      el('h2.screen-title', { id: 'onair-title', tabindex: '-1' }, 'أنت مذيع اليوم!'),
      el('div.onair-stage', null, sign, radio.node), actions, dialSlot);

    return {
      node,
      onEnter() { Kanaan.Host.say(ep.script.onairStart, { cue: Kanaan.AudioLib.lineCue(ep, 'script.onairStart') }); },
      cleanup() { wave.destroy(); }
    };
  }
});
