/**
 * المحطة كتطبيق (PWA): تثبيت على الشاشة الرئيسية + عمل دون إنترنت.
 *  - يسجّل عامل الخدمة (sw.js).
 *  - بعد أن تهدأ الصفحة، ينزّل كل ما تحتاجه المحطة (الشيفرة، الصور، التسجيلات)
 *    إلى ذاكرة الجهاز، فتعمل لاحقًا دون اتصال. إن كان «توفير البيانات» مفعّلًا لا ينزّل
 *    تلقائيًا، ويترك ذلك لزر في دليل المعلم.
 *  - ينظّف النسخ القديمة من الجهاز (روابطها تتغير مع كل تحديث).
 *  - يلتقط عرض التثبيت ليظهر زر «ثبّت التطبيق» في الاستوديو ودليل المعلم.
 * لا يعمل داخل نسخة «ملف HTML واحد» (هي أصلًا تعمل دون إنترنت).
 */
Kanaan.PWA = (function () {
  const CACHE = 'kanaan-station';
  const supported = 'serviceWorker' in navigator && 'caches' in window && /^https?:$/.test(location.protocol)
    && !(Kanaan.AudioManifest && Kanaan.AudioManifest.data);
  let installEvent = null;
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* تجاهل */ } });

  const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; notify(); });
  window.addEventListener('appinstalled', () => { installEvent = null; notify(); });

  async function install() {
    if (!installEvent) return false;
    installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    installEvent = null;
    notify();
    return outcome === 'accepted';
  }

  /** كل ما تحتاجه المحطة لتعمل كاملة دون اتصال (روابط مطلقة كما تطلبها الصفحة) */
  function wanted() {
    const abs = (u) => new URL(u, location.href).href;
    const urls = new Set([abs('./index.html'), abs('./manifest.webmanifest')]);
    document.querySelectorAll('script[src]').forEach((s) => urls.add(s.src));
    document.querySelectorAll('link[rel="stylesheet"][href], link[rel~="icon"][href], link[rel="apple-touch-icon"][href]').forEach((l) => urls.add(l.href));
    ['clock.webp', 'hand.webp', 'head.webp', 'head-face.webp', 'brow-l.webp', 'brow-r.webp', 'mouth.webp', 'plate.webp', 'plate.jpg'].forEach((f) => urls.add(abs('assets/scene/' + f)));
    ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'].forEach((f) => urls.add(abs('assets/' + f)));
    Kanaan.Episodes.list().forEach((ep) => { if (ep.exampleWord.image.src) urls.add(abs(ep.exampleWord.image.src)); });
    // عرض الورشة (صفحة وخمس شرائح ~٠.٥ م.ب): يُفتح فورًا ودون إنترنت
    ['index.html', 'slide-1.webp', 'slide-2.webp', 'slide-3.webp', 'slide-4.webp', 'slide-5.webp'].forEach((f) => urls.add(abs('assets/workshop/' + f)));
    // أغاني الحروف: الصفحة وملفاتها (Kanaan.Song.files)
    if (Kanaan.Song) Kanaan.Episodes.list().forEach((ep) => Kanaan.Song.files(ep).forEach((u) => urls.add(abs(u))));
    const AD = Kanaan.AdventureData;
    if (AD) [AD.intro, AD.mapImage, ...AD.places].forEach((p) => { if (p && (p.image || p.src)) urls.add(abs(p.image || p.src)); });
    const M = Kanaan.AudioManifest || { base: 'assets/audio/', files: [] };
    const audio = M.files.map((f) => abs(M.base + f + (M.ver && M.ver[f] ? '?v=' + M.ver[f] : '')));
    audio.forEach((u) => urls.add(u));
    // فيلم «رحلتي» (~٥ م.ب): يُنزَّل في الخلفية آخرًا لكل المستخدمين، فيبدأ فورًا ويعمل دون إنترنت قبل أول مشاهدة.
    // فيلم «عن المحطة» (~٣٠ م.ب): في المتصفح يُحفظ عند أول مشاهدة فقط؛ التطبيق المثبّت ينزّله في الخلفية
    const J = Kanaan.Journey;
    const journeyFiles = J && J.enabled() ? [J.VIDEO, J.POSTER, J.CAPTIONS].map(abs) : [];
    const aboutFiles = J && J.enabled() ? [J.ABOUT_VIDEO, J.ABOUT_POSTER, J.ABOUT_CAPTIONS].map(abs) : [];
    const film = [...journeyFiles, ...aboutFiles];
    journeyFiles.forEach((u) => urls.add(u));
    if (isInstalled()) aboutFiles.forEach((u) => urls.add(u));
    return { all: [...urls], audio, film };
  }

  let syncing = null;
  /** تنزيل الناقص إلى الجهاز وحذف القديم. onProgress(جاهز، الكل) */
  function sync(onProgress = () => {}, { background = false } = {}) {
    if (!supported) return Promise.resolve(null);
    if (syncing) return syncing;
    syncing = (async () => {
      const { all, film } = wanted();
      const cache = await caches.open(CACHE);
      const have = new Set((await cache.keys()).map((r) => r.url));
      const missing = all.filter((u) => !have.has(u));
      let ready = all.length - missing.length;
      onProgress(ready, all.length);
      const queue = missing.slice();
      const worker = async () => {
        while (queue.length) {
          // في الخلفية: لا ننزّل شيئًا ما دام الدرس ينتظر تسجيلًا ليُشغّله
          while (background && Kanaan.Sound && Kanaan.Sound.loading) await new Promise((r) => setTimeout(r, 300));
          const u = queue.shift();
          try {
            const res = await fetch(u, { cache: 'no-cache' });
            if (res.ok || res.type === 'opaque') await cache.put(u, res);
            ready++;
          } catch (e) { /* بلا اتصال الآن: يُكمل في المرة القادمة */ }
          onProgress(ready, all.length);
        }
      };
      await Promise.all(background ? [worker()] : [worker(), worker(), worker()]);
      // تنظيف: نسخ قديمة من ملفات الموقع لم تعد مستخدمة (الخطوط لا تُمسّ)
      const keep = new Set([...all, ...film]);   // الفيلم المحفوظ عند المشاهدة لا يُحذف
      for (const r of await cache.keys()) {
        const u = new URL(r.url);
        if (u.origin === location.origin && !keep.has(r.url) && !/\/(index\.html)?$/.test(u.pathname)) await cache.delete(r);
      }
      notify();
      return { ready, total: all.length };
    })().finally(() => { syncing = null; });
    return syncing;
  }

  /** حالة الجاهزية دون إنترنت: كم تسجيلًا وملفًا محفوظًا على الجهاز */
  async function status() {
    if (!supported) return null;
    const { all, audio } = wanted();
    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map((r) => r.url));
    return {
      ready: all.filter((u) => have.has(u)).length, total: all.length,
      audioReady: audio.filter((u) => have.has(u)).length, audioTotal: audio.length
    };
  }

  if (supported) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(() => {
      const saveData = navigator.connection && navigator.connection.saveData;
      // بعد أن تهدأ الصفحة؛ لا يزاحم تسجيلات الدرس الأولى
      if (!saveData && navigator.onLine) setTimeout(() => sync(undefined, { background: true }), 6000);
    }).catch((e) => console.warn('[Kanaan] تعذّر تسجيل عامل الخدمة', e));
  }

  /** زر «ثبّت التطبيق» في الاستوديو: يظهر ما دامت المحطة غير مثبّتة.
   *  إن أتاح المتصفح التثبيت (أندرويد/حاسوب) يفتح نافذة التثبيت مباشرة، وإلا (آيفون، متصفحات أخرى)
   *  يفتح خطوات التثبيت اليدوية. لا يظهر في نسخة «ملف HTML واحد» ولا داخل التطبيق المثبّت. */
  function studioButton() {
    const b = Kanaan.UI.el('button.st-ctl.st-install', { type: 'button', hidden: true, onclick: () => {
      Kanaan.Sound.sfx('tap');
      if (installEvent) install(); else if (Kanaan.Panels && Kanaan.Panels.install) Kanaan.Panels.install();
    } }, Kanaan.UI.el('span', { 'aria-hidden': 'true' }, '📲'), ' ثبّت التطبيق');
    const paint = () => { b.hidden = !supported || isInstalled(); };
    listeners.add(paint); paint();
    return b;
  }

  return {
    supported, install, sync, status, studioButton, isInstalled, isIOS,
    get canInstall() { return !!installEvent && !isInstalled(); },
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }
  };
})();
