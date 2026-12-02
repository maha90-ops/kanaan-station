/**
 * تحليل صوتي لمقطع «صامت + فتحة» (بَ، تَ، حَ…) من التسجيل نفسه — داخل المتصفح.
 *
 * يُفكّ ملف التسجيل إلى عيّنات (١٦ ك.هـ)، ثم لكل إطار (٢٥ م.ث، خطوة ١٠ م.ث):
 *   rms      شدة الصوت
 *   voicing  الجهر: ارتباط ذاتي للموجة (اهتزاز الحنجرة يصنع تكرارًا منتظمًا)
 *   bands    توزيع الطاقة: L <900 · M 900–2500 · H 2500–4500 · V 4500–8000 هرتز
 *   centroid مركز الطاقة
 * ثم يجد نواة الحركة (أقوى مقطع مجهور) ويصف ما قبلها: هل فيه هواء احتكاكي؟ كم يطول؟
 * هل هو مجهور؟ أين تتركّز طاقته؟ هل فيه انفجار قصير؟
 *
 * لا شيء يُرسل إلى خادم. الملف خالص (بلا DOM) ليُختبر أيضًا خارج المتصفح.
 */
(function (root) {
  const K = root.Kanaan = root.Kanaan || {};
  const SR = 16000, WIN = 400, HOP = 160, NFFT = 512;

  /* FFT حقيقي بسيط (radix-2) */
  function fftPower(x) {
    const n = NFFT, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < x.length && i < n; i++) re[i] = x[i];
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = re[i + k], ui = im[i + k];
          const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
          const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
    const p = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i];
    return p;
  }

  const HANN = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)));
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

  /** إطارات الخصائص من عيّنات ١٦ ك.هـ */
  function frames(pcm) {
    const out = [];
    const binHz = SR / NFFT;
    const band = (p, lo, hi) => { let s = 0; for (let i = Math.max(1, Math.round(lo / binHz)); i < Math.min(p.length, Math.round(hi / binHz)); i++) s += p[i]; return s; };
    for (let s = 0; s + WIN <= pcm.length; s += HOP) {
      const x = new Float64Array(WIN);
      let mean = 0;
      for (let i = 0; i < WIN; i++) mean += pcm[s + i];
      mean /= WIN;
      let sq = 0;
      for (let i = 0; i < WIN; i++) { x[i] = pcm[s + i] - mean; sq += x[i] * x[i]; }
      const rms = Math.sqrt(sq / WIN);
      // الجهر: ذروة الارتباط الذاتي بين ٦٠ و٥٠٠ هرتز (صوت الأطفال أعلى من الكبار)
      let r0 = 0; for (let i = 0; i < WIN; i++) r0 += x[i] * x[i];
      let best = 0;
      for (let lag = 32; lag <= 266; lag++) {
        let r = 0; for (let i = 0; i + lag < WIN; i++) r += x[i] * x[i + lag];
        r /= (r0 * (WIN - lag) / WIN) || 1;
        if (r > best) best = r;
      }
      const w = new Float64Array(WIN);
      for (let i = 0; i < WIN; i++) w[i] = x[i] * HANN[i];
      const p = fftPower(w);
      const L = band(p, 80, 900), M = band(p, 900, 2500), H = band(p, 2500, 4500), V = band(p, 4500, 8000);
      const tot = L + M + H + V || 1e-12;
      let num = 0, den = 0;
      for (let i = Math.round(300 / binHz); i < p.length; i++) { num += i * binHz * p[i]; den += p[i]; }
      out.push({ t: s / SR, rms, voicing: Math.max(0, best), L: L / tot, M: M / tot, H: H / tot, V: V / tot, centroid: den ? num / den : 0 });
    }
    return out;
  }

  /**
   * وصف المقطع: الحركة + الصامت الذي قبلها.
   * يعيد null إن لم يوجد مقطع مجهور واضح (صمت أو همس فقط).
   */
  function describe(pcm) {
    const F = frames(pcm);
    if (!F.length) return null;
    const peak = Math.max(...F.map((f) => f.rms));
    const floor = pct(F.map((f) => f.rms), 0.1);
    if (peak < 0.004 || peak < floor * 4) return null;
    // عتبة منخفضة: ث وف أصوات هواء ضعيفة جدًا (‎-٣٥ ديسيبل عن الحركة)
    const gate = Math.max(floor * 3, peak * 0.008);

    // نواة الحركة: المقطع المجهور الذي يحوي أعلى شدة، ممتدًا إلى يساره ما دام مجهورًا قويًا
    const strong = (f) => f.voicing > 0.5 && f.rms > peak * 0.3 && f.L + f.M > 0.6;
    // أول مقطع قوي (≥ نصف أعلى شدة): الطفل قد يكرّر «حَ حَ» أو يقول اسم الحرف بعده
    // مقطع بدأ قبل التسجيل (مقطوع الأول) لا يصلح للحكم: نأخذ الذي بعده إن وُجد
    let top = -1, on = -1;
    for (let from = 0; from < F.length;) {
      const t = F.findIndex((f, i) => i >= from && strong(f) && f.rms >= peak * 0.5);
      if (t < 0) break;
      let o = t; while (o > 0 && strong(F[o - 1])) o--;
      if (top < 0 || o > 8) { top = t; on = o; }
      if (o > 8) break;
      let e = t; while (e < F.length && strong(F[e])) e++;
      from = e + 1;
    }
    if (top < 0) return { noVowel: true, peak, frames: F.length };
    let off = top; while (off < F.length && F[off].voicing > 0.4 && F[off].rms > peak * 0.05) off++;
    const vowel = F.slice(on, off);
    const vowelRms = median(vowel.map((f) => f.rms));

    // الصامت: الإطارات النشطة المتصلة قبل الحركة (حتى ٤٠٠ م.ث)
    let s = on - 1, gap = 0;
    while (s >= 0 && on - s <= 40) {
      if (F[s].rms > gate) gap = 0; else if (++gap > 4) break;   // صمت قصير داخل الانغلاق مسموح
      s--;
    }
    const cons = F.slice(s + 1 + gap, on).filter((f) => f.rms > gate);
    const noise = cons.filter((f) => f.voicing < 0.45);
    const vNoise = cons.filter((f) => f.voicing >= 0.45 && f.H + f.V > 0.12);
    const voiceBar = cons.filter((f) => f.voicing >= 0.45 && f.L > 0.8);
    // الانفجار: قفزة شدة مفاجئة قبل الحركة بقليل
    let burst = 0;
    for (let i = Math.max(1, on - 8); i < on + 2 && i < F.length; i++) {
      const prev = Math.max(F[i - 1].rms, gate * 0.3);
      if (F[i].rms / prev > burst && F[i].voicing < 0.5) burst = F[i].rms / prev;
    }
    const share = (arr, k) => median(arr.map((f) => f[k]));
    // الحركة: هل فيها طاقة عالية (فتحة) أم منخفضة (ضمة/كسرة)؟ نكتفي بمركز الطاقة
    return {
      vowelMs: vowel.length * 10,
      consMs: cons.length * 10,
      noiseMs: noise.length * 10,
      voicedNoiseMs: vNoise.length * 10,
      voiceBarMs: voiceBar.length * 10,
      noiseRelDb: noise.length ? 20 * Math.log10(median(noise.map((f) => f.rms)) / vowelRms) : -99,
      noiseCentroid: noise.length ? share(noise, 'centroid') : 0,
      noiseV: noise.length ? share(noise, 'V') : 0,
      noiseH: noise.length ? share(noise, 'H') : 0,
      noiseM: noise.length ? share(noise, 'M') : 0,
      noiseL: noise.length ? share(noise, 'L') : 0,   // خشخشة منخفضة (خ) — الهاء تكاد تخلو منها
      vNoiseV: vNoise.length ? share(vNoise, 'V') + share(vNoise, 'H') : 0,
      burst: +burst.toFixed(1),
      vowelCentroid: share(vowel.slice(0, 8), 'centroid'),
      // طنين أنفي/مجهور في أول الحركة (م، ن): طاقة منخفضة فقط، بلا ترددات الفم
      murmurMs: (() => { let k = on; while (k < off && F[k].L > 0.96 && F[k].M + F[k].H + F[k].V < 0.04) k++; return (k - on) * 10; })(),
      vowelStart: F[on].t,
      snrDb: 20 * Math.log10(peak / Math.max(floor, 1e-6))
    };
  }

  /** يفكّ ملف التسجيل إلى عيّنات ١٦ ك.هـ (في المتصفح) */
  async function decode(blob) {
    const buf = await blob.arrayBuffer();
    const ctx = K.Sound && K.Sound.unlock ? K.Sound.unlock() : new (root.AudioContext || root.webkitAudioContext)();
    const audio = await new Promise((res, rej) => {
      const p = ctx.decodeAudioData(buf.slice(0), res, rej);
      if (p && p.then) p.then(res, rej);
    });
    const off = new (root.OfflineAudioContext || root.webkitOfflineAudioContext)(1, Math.ceil(audio.duration * SR), SR);
    const src = off.createBufferSource();
    src.buffer = audio; src.connect(off.destination); src.start();
    const out = await off.startRendering();
    return out.getChannelData(0);
  }

  K.Phonetics = { SR, frames, describe, decode };
})(typeof window !== 'undefined' ? window : globalThis);
