/**
 * الشاشة ٨ — رسالة النجاح
 * لماذا؟ تأمّل بسيط فيما أنجزه الطفل (ما وراء المعرفة) بلغة «أنا فعلتُ» لا بالدرجات،
 * التفاصيل الرقمية للمعلم فقط وفي قسم مطويّ. بعدها: على الهواء ← الرسالة الغامضة.
 */
Kanaan.UI.registerScreen({
  id: 'success',
  stage: null,
  render({ ep, next }) {
    const { el, button, digits } = Kanaan.UI;
    Kanaan.Progress.complete(ep.id);
    const rec = Kanaan.Progress.get(ep.id).activities;

    // ما أنجزه الطفل بلغة «أنا فعلتُ»: مراحل الرحلة السبع
    const done = Kanaan.Progress.stagesDone(ep.id);
    const items = Kanaan.UI.STAGES.map((st) => ({ icon: st.icon, text: done.includes(st.key) ? st.done : st.label, done: done.includes(st.key) }));

    const pronNote = (p) => {
      if (!p) return '';
      if (p.mode === 'self-report') return 'نطق أمام الكبير (دون ميكروفون)';
      const self = (p.self || []).slice(-1)[0];
      const R = Kanaan.Progress.reviewOf(ep.id);
      const rv = R?.verdict ? ` · المعلّم: ${R.verdict === 'ok' ? '✓ نطق صحيح' : '🔄 يحتاج إلى تدريب'}` : '';
      return `سُجّل الصوت${self ? ` · رأي الطفل: ${self === 'yes' ? 'مثل النموذج' : 'أعاد المحاولة'}` : ''}${rv}`;
    };
    const yesNo = (v) => (v ? 'نعم' : 'لا');
    const row = (label, a, extra = '') => el('tr', null,
      el('th', { scope: 'row' }, label),
      el('td', null, a ? yesNo(a.success || a.completed) : '—'),
      el('td', null, a && a.attempts != null ? digits(a.attempts) : '—'),
      el('td', null, a && a.firstTry != null ? yesNo(a.firstTry) : '—'),
      el('td', null, extra));
    const p = rec.pronunciation;
    const teacher = el('details.teacher', null,
      el('summary', null, 'ملخّص للمعلّم'),
      el('table', null,
        el('thead', null, el('tr', null, ['النشاط', 'أنجز؟', 'المحاولات', 'من أول مرة؟', 'ملاحظة'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', null,
          row('التمييز السمعي', rec.discrimination),
          row('النطق', p, pronNote(p)),
          row('تركيب الكلمة', rec.wordBuilding),
          row('موضع الصوت', rec.meaning),
          row('الكتابة', rec.writing, rec.writing?.levels ? Object.entries(rec.writing.levels).map(([k, v]) => `${({ trace: 'أتتبّع', complete: 'أُكمل', free: 'أكتب' })[k]} ${v.pass ? '✔' : '↻'}`).join(' · ') : ''),
          row('نقل التعلم', rec.transfer, rec.transfer ? `قنوات مسموعة: ${digits(rec.transfer.channelsHeard || 0)}` : ''),
          rec.review ? row('مراجعة الأرشيف', rec.review, `الحرف ${rec.review.letter}`) : null)),
      el('p.footnote', null, 'البيانات محفوظة على هذا الجهاز فقط. الجهاز لا يحكم على صحة النطق؛ استمع إلى التسجيل في «دليل المعلم».'));

    const node = el('section.screen.screen--success', { 'aria-labelledby': 'success-title' },
      el('div.success-host', null,
        el('div.success-avatar', { 'aria-hidden': 'true' }, Kanaan.Puppet.avatar(140)),
        el('h2.screen-title', { id: 'success-title', tabindex: '-1' }, ep.script.success)),
      el('ul.achievements', { 'aria-label': 'ما أنجزتُه' },
        items.map((it) => el(`li.achievement${it.done ? '.is-done' : ''}`, null,
          el('span.achievement-icon', { 'aria-hidden': 'true' }, it.icon),
          el('span', null, it.text),
          el('span.achievement-check', { 'aria-label': it.done ? 'تم' : 'لم يكتمل' }, it.done ? '✔' : '…')))),
      teacher);

    return {
      node,
      onEnter() {
        Kanaan.Sound.sfx('built');
        Kanaan.UI.nav.set('إلى الاستوديو', next);
        Kanaan.Sound.say(ep.script.success, { who: 'kanaan', cue: Kanaan.AudioLib.lineCue(ep, 'script.success') });
      }
    };
  }
});
