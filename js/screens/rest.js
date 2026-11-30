/**
 * نقطة استراحة — بعد «أكتب» وقبل بقية الرحلة.
 * لماذا؟ المحطة طويلة على طفل في بداية المرحلة الأساسية؛ التوقف المدروس بعد الكتابة
 * (أكثر الأنشطة جهدًا) يحمي الانتباه لما بعدها. ليست نشاطًا ولا تعليمًا جديدًا:
 * كنعان يمدح ويقترح الراحة، والطفل يختار: «أكمل الآن» أو «أعود لاحقًا».
 * الموضع محفوظ؛ إن عاد لاحقًا يجد نفسه هنا، ويرحّب به كنعان ليكمل.
 */
Kanaan.UI.registerScreen({
  id: 'rest',
  stage: 'write',
  render({ ep, next, home, resumed }) {
    const { el, button } = Kanaan.UI;
    const line = resumed ? ep.script.restBack : ep.script.restMsg;
    const key = resumed ? 'script.restBack' : 'script.restMsg';

    const node = el('section.screen.screen--rest', { 'aria-labelledby': 'rest-title' },
      el('div.rest-host', { 'aria-hidden': 'true' }, Kanaan.Puppet.avatar(150)),
      el('h2.screen-title', { id: 'rest-title', tabindex: '-1' }, resumed ? 'أهلًا بعودتك! 🌟' : 'أحسنت! 🌟'),
      // النص المكتوب دون تكرار كلمة العنوان؛ كنعان يقول الجملة كاملة
      el('p.rest-text', null, line.replace(/^(أحسنت|أهلًا بعودتك)!\s*/, '')),
      el('div.row.row--center', null,
        button('أعود لاحقًا', { variant: 'secondary', icon: '🏠', onClick: home })));

    return {
      node,
      onEnter() {
        Kanaan.Puppet.express('happy');
        Kanaan.UI.nav.set('أكمل الآن', next);
        Kanaan.Sound.say(line, { who: 'kanaan', cue: Kanaan.AudioLib.lineCue(ep, key) });
      }
    };
  }
});
