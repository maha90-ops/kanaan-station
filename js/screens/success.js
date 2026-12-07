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
          el('span.achievement-check', { 'aria-label': it.done ? 'تم' : 'لم يكتمل' }, it.done ? '✔' : '…')))));

    return {
      node,
      onEnter() {
        Kanaan.Sound.sfx('built');
        Kanaan.UI.nav.set('إلى الاستوديو', next);
        const said = Kanaan.Sound.say(ep.script.success, { who: 'kanaan', cue: Kanaan.AudioLib.lineCue(ep, 'script.success') });
        // اكتملت محطات الحرف السبع لأول مرة: تهنئة بفتح قريته في عالم المغامر (مرة واحدة، دون انتقال تلقائي)
        if (Kanaan.Adventure && Kanaan.Adventure.congratulate) {
          Promise.resolve(said).then(() => Kanaan.UI.wait(300)).then(() => {
            if (alive && !alive()) return;
            Kanaan.Adventure.congratulate(ep.id);
          });
        }
      }
    };
  }
});
