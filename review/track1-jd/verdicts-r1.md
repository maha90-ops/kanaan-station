# أحكام الاستماع — الجولة ١ (2026-12-05)

## يبقى التسجيل الحالي كما هو (24)
الحكم «مقبول» مع ملاحظة «بدي الحالي مش الجديد» أو ما يشبهها. لا يتغيّر الصوت، فلا يتغيّر نص الشاشة.

- الدال: script.speak، script.build، feedback.build.retry، meaningActivity.prompt، feedback.meaning.correct، feedback.meaning.retry، script.transfer، feedback.transfer.correct، script.mission، script.missionAsk، script.missionSaved، script.onairIntro (ملاحظة «الحالي ممتاز» بلا حكم)، script.reviewCorrect.
- الجيم: script.speak، feedback.build.retry (ملاحظة بلا حكم)، meaningActivity.prompt، feedback.meaning.correct، feedback.meaning.retry، script.transfer، feedback.transfer.correct، script.missionAsk، script.onairIntro، script.onairNoVoice، script.reviewCorrect.

## غير محسوم
- الدال script.onairNoVoice: «مقبول» بلا ملاحظة، ولم يُحدَّد الحالي أم الجديد.

## يحتاج جولة ثانية (5) — في `audio-r2/`
| التسجيل | الحكم | الملاحظة |
|---|---|---|
| jeem pronunciationActivity.guide | يُرفض | نهاية الجملة حرف ال ج مش مزبوط |
| daal pronunciationActivity.guide | يُرفض | بيحكي اسم الحرف مش صوته |
| jeem script.build | يُعاد | حاكي اسم الحرف مش صوته |
| jeem script.mission | يُعاد | الحالي منيح بس بيحكي اسم الحرف |
| jeem script.missionSaved | يُعاد | بدي صوت الحرف مش اسمه |

الجولة ٢: جملة مولّدة تنتهي بـ«…هٰكَذا:» أو «…بِهٰذا الصَّوْتِ:» بلا مقطع، ثم 0.35 ث صمت، ثم نموذج الموقع `phonemes/j.mp3` أو `phonemes/d.mp3`.

## التسجيلات التي تبقى (أسماء الحروف)
- مقبول: الجيم (write، paperWrite، revealHint، messageBack، reviewRetry)، الدال (messageBack، reviewRetry).
- «بيحكي اسم الحرف مش صوته»: الدال script.write، script.paperWrite، script.revealHint. لم يُتَّخذ قرار بعد.
