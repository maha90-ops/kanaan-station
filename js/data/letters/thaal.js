/** حرف ذ — بيانات فقط؛ الأنشطة يولّدها قالب واحد (انظر registry.js) */
Kanaan.Letters.add({
  id: 'thaal',
  letter: 'ذ',
  word: {
    text: 'ذُرَة',
    letters: ['ذ', 'ر', 'ة'],
    scene: 'corn',
    image: 'assets/images/words/thura.webp',   // صورة حقيقية (تتقدّم على الرسمة)
    alt: 'كوز ذرة أصفر بأوراق خضراء'
  },
  options: ['ز', 'ذ', 'د'],
  contrast: 'ز',
  transfer: [
    ['زَيْت', false],
    ['ثَوْب', false],
    ['ذَهَب', true]
  ],
  writing: {
    strokes: [
      'M100 76 C122 96 148 122 156 148 C160 162 150 168 134 168 L82 168'
    ],
    dots: [
      [100, 46]
    ]
  },
  revealHint: 'انظر: فوق الحرف ذ نقطة واحدة.',
  // 🎵 أغنية الحرف (js/core/song.js)
  song: { src: 'assets/songs/thaal/index.html', title: 'أغنية حرف الذال: ذَ', assets: ['studio.webp', 'field.webp'] },
  // النص يطابق التسجيل: الجملة مولّدة، والمقطع في آخرها هو نموذج phonemes نفسه (اعتُمد بالاستماع)
  guide: 'لِنُطْقِ هذا الصَّوْتِ: أَخْرِجْ طَرَفَ لِسانِكَ قَليلًا بَيْنَ أَسْنانِكَ، وَانْطِقْ مَعَ اهْتِزازِ حَنْجَرَتِكَ، هَكَذا: ذَ',
  shapes: [['ذُرَة', 'start'], ['جُذُور', 'middle'], ['تِلْمِيذ', 'end']]
});
