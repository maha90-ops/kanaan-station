/** حرف ر — بيانات فقط؛ الأنشطة يولّدها قالب واحد (انظر registry.js) */
Kanaan.Letters.add({
  id: 'raa',
  letter: 'ر',
  word: {
    text: 'رُمَّان',
    letters: ['ر', 'م', 'ا', 'ن'],
    scene: 'pomegranate',
    image: 'assets/images/words/rumman.webp',  // صورة حقيقية (تتقدّم على الرسمة)
    alt: 'حبّات رمّان حمراء ورمّانة مفتوحة'
  },
  options: ['ل', 'ز', 'ر'],
  contrast: 'ل',
  transfer: [
    ['لَيْمُون', false],
    ['رِيشَة', true],
    ['زَيْت', false]
  ],
  revealHint: 'انظر: الحرف ر بلا نقاط. إذا وضعنا فوقه نقطة يصبح ز.',
  shapes: [['رُمَّان', 'start'], ['بُرْتُقَال', 'middle'], ['قَمَر', 'end']]
});
