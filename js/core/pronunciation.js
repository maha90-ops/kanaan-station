/**
 * تقييم نطق تقريبي (احتمالي) — وليس حكمًا قاطعًا.
 *
 * لكل فئة صوتية مقيِّم خاص، تختاره الحلقة عبر pronunciationActivity.evaluator:
 *
 *  fricative        (ش) هواء مهموس مستمر؛ نقيس مدته ونطاق طاقته (ش أدنى من س).
 *  voicedFricative  (ز) هواء عالي التردد + اهتزاز الحنجرة معًا؛ غياب الاهتزاز = «س».
 *  nasal            (م) طنين منخفض بشفتين مغلقتين؛ طاقة شبه معدومة فوق ١ ك.هـ.
 *  cv               (ب ت ث ج ح خ د) مقطع «صامت + فتحة»: يحلّل التسجيل نفسه (Kanaan.Phonetics)
 *                   ويكشف أخطاء شائعة نستطيع تمييزها بثقة (ح←هـ/خ، ث←ت/س، خ←ح/غ/ك…).
 *  clarity          (ع وغيرها) أصوات انفجارية/حلقية لا يمكن تمييزها آليًا بثقة من
 *                   شكل الصوت؛ نتحقق فقط أن الطفل أصدر صوتًا واضحًا، ونحيله إلى
 *                   المقارنة الذاتية مع النموذج. لا ندّعي حكمًا على صحة المخرج.
 *
 * المستويات: excellent | close | retry | clear (للوضوح فقط).
 * حدود معروفة: جودة الميكروفون، الضجيج، نطق اسم الحرف بدل صوته.
 * لذلك: إعادة المحاولة متاحة دائمًا، والمتابعة لا تتوقف على النتيجة.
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

  const EVALUATORS = {
    fricative(active, p) {
      const fric = active.filter((f) => (f.target + f.competitor) > 2 * f.low);
      const fricMs = ms(fric);
      const share = fric.length ? fric.filter((f) => f.target > f.competitor * 0.9).length / fric.length : 0;
      const confidence = 0.45 * Math.min(1, fricMs / (p.minFricativeMs * 1.6)) + 0.55 * share;
      const metrics = { fricativeMs: Math.round(fricMs), targetShare: +share.toFixed(2), centroidHz: Math.round(percentile(fric.map((f) => f.centroid), 0.5)) };
      if (fricMs < p.shortFricativeMs) return { level: 'retry', reason: ms(active) >= 300 ? 'voiced' : 'short', confidence, metrics };
      if (fricMs >= p.minFricativeMs && share >= 0.6) return { level: 'excellent', reason: 'ok', confidence, metrics };
      return { level: 'close', reason: share < 0.35 || fricMs >= p.minFricativeMs ? 'competitor' : 'short', confidence, metrics };
    },

    voicedFricative(active, p) {
      // مجهور + هواء: طاقة منخفضة واضحة، وطاقة عالية لا تُهمل
      const zLike = active.filter((f) => f.low > 0.15 * (f.low + f.target + f.competitor) && f.target > 0.012 * f.low);
      const sLike = active.filter((f) => f.target > 2 * f.low);         // هواء بلا اهتزاز
      const voiceOnly = active.filter((f) => f.target <= 0.012 * f.low); // اهتزاز بلا هواء
      const zMs = ms(zLike), sMs = ms(sLike), vMs = ms(voiceOnly);
      const confidence = Math.min(1, zMs / (p.minFricativeMs * 1.6));
      const metrics = { voicedFricativeMs: Math.round(zMs), voicelessMs: Math.round(sMs), voiceOnlyMs: Math.round(vMs) };
      if (zMs >= p.minFricativeMs && zMs >= sMs) return { level: 'excellent', reason: 'ok', confidence, metrics };
      if (sMs >= p.shortFricativeMs && sMs > zMs) return { level: 'close', reason: 'voiceless', confidence, metrics };
      if (zMs >= p.shortFricativeMs) return { level: 'close', reason: 'short', confidence, metrics };
      return { level: 'retry', reason: vMs >= 300 ? 'noHiss' : 'short', confidence, metrics };
    },

    nasal(active, p) {
      // طنين: الطاقة تحت ١ ك.هـ تفوق ما فوقها بكثير (الفم مغلق)
      const hum = active.filter((f) => f.low > 15 * (f.target + f.competitor));
      const humMs = ms(hum), actMs = ms(active);
      const confidence = Math.min(1, humMs / (p.minHumMs * 1.6));
      const metrics = { humMs: Math.round(humMs), activeMs: Math.round(actMs) };
      if (humMs >= p.minHumMs) return { level: 'excellent', reason: 'ok', confidence, metrics };
      if (humMs >= p.shortHumMs) return { level: 'close', reason: 'short', confidence, metrics };
      return { level: actMs >= 300 ? 'close' : 'retry', reason: actMs >= 300 ? 'open' : 'short', confidence, metrics };
    },

    clarity(active) {
      return { level: 'clear', reason: 'ok', confidence: null, metrics: {} };
    }
  };

  /**
   * حكم المقطع «صامت + فتحة» من وصف Kanaan.Phonetics.describe.
   * لكل حرف: ما الذي يجب أن نسمعه قبل الحركة، وما الأخطاء الشائعة التي نستطيع كشفها بثقة:
   *   ب، ت، د   انفجاري: انغلاق ثم انفتاح سريع، بلا هواء طويل (ب، د مجهوران)
   *   ث، ح، خ   احتكاكي مهموس: هواء مستمر قبل الحركة
   *   ذ          احتكاكي مجهور
   *   ج          مرن: «دج» أو «ج» الشامية أو «گ» — كلها مقبولة، المهم أن يكون مجهورًا
   * ما لا نستطيع تمييزه بثقة (ث/ف مثلًا) لا نحكم عليه.
   */
  const CV = {
    'ب': (d) => {
      if (d.noiseMs >= 100 && d.noiseRelDb < -12) return ['close', 'fricative'];   // ف
      if (d.voiceBarMs < 30) return ['close', 'voiceless'];                       // م، ت، أو حركة فقط
      return ['excellent', 'ok'];
    },
    'ت': (d) => {
      if (d.noiseMs >= 100 && d.noiseV > 0.85) return ['close', 'sibilant'];      // تس / س
      if (d.noiseMs >= 120) return ['close', 'fricative'];                         // ث
      if (d.voiceBarMs >= 50 && d.noiseMs < 30) return ['close', 'voiced'];        // د
      if (d.noiseMs >= 60 && d.burst < 3 && d.noiseH < 0.1) return ['close', 'fricative'];  // خ: هواء بلا انفجار
      if (d.murmurMs >= 40 && d.noiseMs < 30) return ['close', 'voiced'];        // م / ن: طنين لا انفجار
      if (d.noiseMs < 20 && d.burst < 2.5) return ['close', 'noBlast'];          // م / حركة فقط
      return ['excellent', 'ok'];
    },
    'د': (d) => {
      if (d.noiseMs + d.voicedNoiseMs >= 110) return ['close', 'fricative'];       // ذ / ز
      if (d.voiceBarMs < 20 && d.noiseMs >= 20) return ['close', 'voiceless'];     // ت
      return ['excellent', 'ok'];
    },
    'ث': (d) => {
      if (d.noiseMs < 70) return d.voicedNoiseMs + d.voiceBarMs >= 60 ? ['close', 'voiced'] : ['close', 'stop'];  // ذ / ت
      if (d.noiseV > 0.85 || d.noiseRelDb > -14) return ['close', 'sibilant'];    // س / ش
      if (d.noiseV < 0.3) return ['close', 'back'];                                // ح / خ / هـ
      return ['excellent', 'ok'];
    },
    'ذ': (d) => {
      if (d.voicedNoiseMs + d.voiceBarMs < 40) return d.noiseMs >= 70 ? ['close', 'voiceless'] : ['close', 'stop'];
      if (d.noiseMs + d.voicedNoiseMs < 50) return ['close', 'stop'];             // د
      if (d.vNoiseV > 0.9 || (d.noiseMs >= 40 && d.noiseRelDb > -10)) return ['close', 'sibilant'];  // ز / ج
      return ['excellent', 'ok'];
    },
    'ح': (d) => {
      if (d.noiseMs < 40) return d.voiceBarMs + d.voicedNoiseMs >= 60 ? ['close', 'voiced'] : ['retry', 'noCons'];  // ع / حركة فقط
      if (d.noiseMs + d.voicedNoiseMs < 75) return ['close', 'weak'];             // هـ
      if (d.noiseH < 0.1) return d.noiseL >= 0.25 ? ['close', 'rough'] : ['close', 'weak'];  // خ (خشخشة) أو هـ
      if (d.noiseV > 0.45 || d.noiseCentroid > 4000) return ['close', 'front'];    // س / ش / ث
      return ['excellent', 'ok'];
    },
    'خ': (d) => {
      const fric = d.noiseMs + d.voicedNoiseMs;
      if (fric < 50) return d.voiceBarMs >= 60 ? ['close', 'voiced'] : d.burst >= 4 ? ['close', 'stop'] : ['retry', 'noCons'];  // غ / ك
      if (d.noiseMs < 40 && d.voicedNoiseMs + d.voiceBarMs >= 60) return ['close', 'voiced'];
      if (d.noiseH >= 0.12) return ['close', 'smooth'];                            // ح
      if (d.noiseV > 0.3 || d.noiseCentroid > 3500) return ['close', 'front'];
      return ['excellent', 'ok'];
    },
    'ج': (d) => {
      const voiced = d.voiceBarMs + d.voicedNoiseMs;
      if (voiced < 30) return d.noiseMs >= 100 ? ['close', 'voiceless'] : d.noiseMs < 20 && d.burst < 3 ? ['retry', 'noCons'] : ['close', 'voiceless'];  // ش / ت
      return ['excellent', 'ok'];
    }
  };
  // ذ لم تُعايَر بعد على تسجيلات حقيقية: تبقى على «الوضوح» حتى تُسجَّل محطتها
  const cvLetters = Object.keys(CV).filter((l) => l !== 'ذ');

  function judgeCV(d, letter) {
    if (!d || d.noVowel) return { level: 'retry', reason: d ? 'noVowel' : 'silent' };
    const [level, reason] = CV[letter](d);
    // ضجيج الغرفة يغطّي الأصوات الضعيفة (ث خاصة): لا نحكم بالخطأ على ما لم نسمعه جيدًا
    const weakSound = letter === 'ث' || letter === 'ح' || letter === 'خ';
    if (level !== 'excellent' && (d.snrDb < 30 || (weakSound && d.snrDb < 42 && d.noiseMs < 70)))
      return { level: 'clear', reason: 'noisy' };
    return { level, reason };
  }

  function evaluate(recording, activity) {
    const active = activeFrames(recording.frames);
    const activeMs = ms(active);
    const p = activity.profile || {};
    let r;
    if (activeMs < 150) r = { level: 'retry', reason: 'silent', confidence: 0, metrics: {} };
    else if (activity.evaluator === 'cv' && recording.pcm && cvLetters.includes(activity.letter)) {
      const d = Kanaan.Phonetics.describe(recording.pcm);
      r = { ...judgeCV(d, activity.letter), confidence: null, metrics: d && !d.noVowel ? {
        consMs: d.consMs, noiseMs: d.noiseMs, voicedNoiseMs: d.voicedNoiseMs, voiceBarMs: d.voiceBarMs, burst: d.burst, snrDb: Math.round(d.snrDb) } : {} };
      if (r.reason === 'silent') r.reason = 'noVowel';
    }
    else r = (EVALUATORS[activity.evaluator] || EVALUATORS.clarity)(active, p);
    r.metrics = { activeMs: Math.round(activeMs), ...r.metrics };
    if (r.confidence != null) r.confidence = +r.confidence.toFixed(2);
    return { mode: 'mic', evaluator: activity.evaluator, ...r };
  }

  return { evaluate, judgeCV, cvLetters, evaluators: Object.keys(EVALUATORS) };
})();
