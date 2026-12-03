/**
 * فحص التسجيل في شاشة «أنطق» — ما يستطيع الجهاز قياسه فعلًا، لا أكثر.
 *
 * يقيس: هل وصل صوت؟ (مدة الإطارات التي تعلو ضجيج الغرفة بوضوح)، وهل كان خافتًا جدًا؟
 * لا يحكم على صحة نطق الحرف: التمييز بين «بَ» و«دَ» و«مَ» مثلًا يحتاج نموذجًا مدرَّبًا
 * على أصوات أطفال حقيقية، وهو غير متاح. لذلك يقارن الطفل صوته بالنموذج بنفسه،
 * ويراجع المعلّم التسجيل في «دليل المعلم».
 *
 * النتيجة: { mode: 'mic', level: 'recorded' | 'silent', metrics }
 * كل شيء على الجهاز؛ لا يُرسل أي صوت إلى خادم.
 */
Kanaan.Pronunciation = (function () {
  function percentile(arr, p) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(p * s.length))];
  }
  const ms = (frames) => frames.reduce((s, f) => s + f.dt, 0);

  /** الإطارات النشطة: فوق عتبة متكيّفة مع ضجيج الغرفة */
  function activeFrames(frames) {
    const floor = percentile(frames.map((f) => f.rms), 0.15);
    const gate = Math.max(floor * 2.5, 0.006);
    return frames.filter((f) => f.rms > gate);
  }

  /** هل وصل صوت واضح؟ (١٥٠ م.ث على الأقل فوق ضجيج المكان) */
  function evaluate(recording) {
    const active = activeFrames(recording.frames || []);
    const activeMs = ms(active);
    const peak = active.reduce((m, f) => Math.max(m, f.rms), 0);
    return {
      mode: 'mic',
      level: activeMs >= 150 ? 'recorded' : 'silent',
      metrics: { activeMs: Math.round(activeMs), peak: +peak.toFixed(3) }
    };
  }

  return { evaluate };
})();
