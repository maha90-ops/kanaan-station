/**
 * الشاشة ٨ — رسالة النجاح
 * لماذا؟ تأمّل بسيط فيما أنجزه الطفل (ما وراء المعرفة) بلغة «أنا فعلتُ» لا بالدرجات،
 * التفاصيل الرقمية للمعلم في «دليل المعلم» (أدوات الكبار)، لا هنا. بعدها: على الهواء ← الرسالة الغامضة.
 */
Kanaan.UI.registerScreen({
  id: 'success',
  stage: null,
  render({ ep, next, alive }) {
    const { el } = Kanaan.UI;
    Kanaan.Progress.complete(ep.id);

    // ما أنجزه الطفل بلغة «أنا فعلتُ»: مراحل الرحلة السبع
    const done = Kanaan.Progress.stagesDone(ep.id);
    const items = Kanaan.UI.STAGES.map((st) => ({ icon: st.icon, text: done.includes(st.key) ? st.done : st.label, done: done.includes(st.key) }));

    const node = el('section.screen.screen--success', { 'aria-labelledby': 'success-title' },
      el('div.success-host', null,
        el('div.success-avatar', { 'aria-hidden': 'true' }, Kanaan.Puppet.avatar(140)),
        el('h2.screen-title', { id: 'success-title', tabindex: '-1' }, ep.script.success)),
      el('ul.achievements', { 'aria-label': 'ما أنجزتُه' },
        items.map((it) => el(`li.achievement${it.done ? '.is-done' : ''}`, null,
          el('span.achievement-icon', { 'aria-hidden': 'true' }, it.icon),
          el('span', null, it.text),
          el('span.achievement-check', { 'aria-label': it.done ? 'تم' : 'لم يكتمل' }, it.done ? '✔' : '…')))),
      // 🎵 مكافأة: أغنية الحرف (إن وُجدت)
      Kanaan.Song && Kanaan.Song.has(ep)
        ? el('div.row.row--center.success-song', null,
          Kanaan.UI.button(`غنِّ مع كنعان: ${ep.song.title}`, { variant: 'secondary', icon: '🎵', onClick: () => { Kanaan.Sound.sfx('tap'); Kanaan.Song.open(ep); } }))
        : null);

    return {
      node,
      onEnter() {
        Kanaan.Sound.sfx('built');
        // اكتملت محطات الحرف السبع لأول مرة: تهنئة بفتح قريته في عالم المغامر (مرة واحدة، دون انتقال تلقائي).
        // تظهر بعد كلمة «أحسنت»، أو فورًا إن ضغط الطفل «إلى الاستوديو» قبل انتهائها (فلا تضيع التهنئة).
        const adv = Kanaan.Adventure && Kanaan.Adventure.congratulate ? Kanaan.Adventure : null;
        let tried = !adv;
        const cheer = () => { tried = true; return adv.congratulate(ep.id); };
        Kanaan.UI.nav.set('إلى الاستوديو', () => {
          if (tried) return next();
          cheer().then((shown) => { if (!shown && (!alive || alive())) next(); });
        });
        const said = Kanaan.Sound.say(ep.script.success, { who: 'kanaan', cue: Kanaan.AudioLib.lineCue(ep, 'script.success') });
        if (adv) {
          Promise.resolve(said).then(() => Kanaan.UI.wait(300)).then(() => {
            if (tried || (alive && !alive())) return;
            cheer();
          });
        }
      }
    };
  }
});
