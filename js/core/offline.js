/**
 * تنزيل المحطة كملف HTML واحد — للاستخدام دون إنترنت (صف بلا اتصال، جهاز مدرسة…).
 * يُجمَّع الملف في متصفح المعلم لحظة الضغط، من النسخة الحالية للموقع:
 *   الشيفرة والتنسيق داخل الصفحة، والصور والتسجيلات داخلها أيضًا (data:)
 * فيُفتح الملف بنقرة مزدوجة ويعمل كاملًا. لا يُخزَّن ملف ثابت في المستودع،
 * فالتنزيل يحمل دائمًا آخر التسجيلات والتعديلات.
 * الخط العربي يُحمَّل من الإنترنت إن وُجد اتصال، وإلا يُستخدم خط الجهاز.
 */
Kanaan.Offline = (function () {
  const toDataURL = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

  async function fetchOk(url, as = 'text') {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return as === 'blob' ? res.blob() : res.text();
  }

  /** داخل <script>: لا يجوز أن يظهر «</script» حرفيًا */
  const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script');

  /**
   * يبني الملف ويطلق تنزيله.
   * onProgress(نسبة 0..1، وصف المرحلة)
   */
  async function download(onProgress = () => {}) {
    const base = new URL('.', location.href);
    const at = (p) => new URL(p, base).href;
    let html = await fetchOk(at('index.html'));

    // ١) الشيفرة والتنسيق داخل الصفحة (بالترتيب نفسه)
    const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)];
    const styles = [...html.matchAll(/<link rel="stylesheet" href="((?:css)\/[^"]+)">/g)];
    const texts = {};
    let done = 0;
    const total = scripts.length + styles.length;
    for (const m of [...scripts, ...styles]) {
      texts[m[1]] = await fetchOk(at(m[1]));
      onProgress(0.15 * (++done / total), 'الشيفرة');
    }

    // ٢) الصور: كل مسار assets/… للصور في الصفحة والشيفرة والتنسيق
    const all = html + Object.values(texts).join('\n');
    const imgRe = /(?<![\w/.-])assets\/[\w/.-]+\.(?:webp|jpg|jpeg|png|svg)/g;
    const images = [...new Set(all.match(imgRe) || [])];
    const imgData = {};
    done = 0;
    for (const p of images) {
      try { imgData[p] = await toDataURL(await fetchOk(at(p), 'blob')); } catch (e) { /* صورة غير موجودة: تبقى كما هي */ }
      onProgress(0.15 + 0.1 * (++done / images.length), 'الصور');
    }
    const inlineImages = (t) => t.replace(imgRe, (p) => imgData[p] || p);

    // ٣) التسجيلات: داخل قائمة التسجيلات نفسها (M.data)
    const M = Kanaan.AudioManifest || { base: 'assets/audio/', files: [] };
    const audio = {};
    done = 0;
    const queue = M.files.slice();
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift();
        try { audio[f] = await toDataURL(await fetchOk(at(M.base + f), 'blob')); } catch (e) { /* تسجيل مفقود: يُستخدم الصوت الآلي */ }
        onProgress(0.25 + 0.7 * (++done / M.files.length), 'التسجيلات');
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);

    // ٤) التجميع
    for (const m of scripts) {
      let code = inlineImages(texts[m[1]]);
      if (/audio-manifest\.js/.test(m[1])) code += `\nKanaan.AudioManifest.data = ${JSON.stringify(audio)};`;
      html = html.replace(m[0], () => `<script>\n${safeScript(code)}\n</script>`);
    }
    for (const m of styles) {
      html = html.replace(m[0], () => `<style>\n${inlineImages(texts[m[1]])}\n</style>`);
    }
    html = inlineImages(html)
      .replace('<html lang="ar" dir="rtl">', '<html lang="ar" dir="rtl">\n<!-- محطة كنعان للحروف — نسخة تعمل دون إنترنت (ملف واحد). أُنشئت: ' + new Date().toISOString().slice(0, 10) + ' -->');
    onProgress(0.98, 'التجهيز');

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'kanaan-station.html';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    onProgress(1, 'تم');
    return { bytes: blob.size, images: Object.keys(imgData).length, audio: Object.keys(audio).length };
  }

  return { download };
})();
