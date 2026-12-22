/**
 * عامل الخدمة — يجعل المحطة تطبيقًا يعمل دون إنترنت بعد أول فتح.
 *  - الصفحة نفسها: من الشبكة أولًا (لتصل التحديثات)، ومن الجهاز إن لم يوجد اتصال.
 *  - الشيفرة والصور والتسجيلات: روابطها تحمل رقم إصدار (?v=)، فتُخدم من الجهاز
 *    مباشرة، وأي تحديث يأتي برابط جديد فيُنزَّل تلقائيًا.
 *  - الخط العربي من Google: يُحفظ بعد أول استخدام ليعمل دون اتصال أيضًا.
 * تنزيل كل الملفات مسبقًا تتولاه الصفحة (js/core/pwa.js) بعد أن تهدأ.
 */
const CACHE = 'kanaan-station';
const PAGE = './index.html';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([PAGE, './manifest.webmanifest', './assets/icon-192.png'])).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !FONT_HOSTS.includes(url.hostname)) return;

  // الصفحة: الشبكة أولًا، ثم النسخة المحفوظة (أي ?ep=… تعرض الصفحة نفسها)
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        // no-cache: نسأل الخادم دائمًا (رد 304 سريع) حتى لا تبقى صفحة قديمة بعد تحديث
        const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
        if (res.ok && !url.pathname.includes('/assets/') && url.pathname.match(/\/(index\.html)?$/)) cache.put(PAGE, res.clone());   // صفحات assets/ (أغاني، عرض الورشة) لا تحلّ محلّ صفحة المحطة
        return res;
      } catch (err) {
        // صفحة أغنية حرف (assets/songs/…) تُفتح داخل نافذة: نعرض نسختها المحفوظة لا صفحة المحطة
        if (url.pathname.includes('/assets/songs/') || url.pathname.includes('/assets/workshop/')) {
          const song = await cache.match(url.origin + url.pathname, { ignoreSearch: true, ignoreVary: true });
          if (song) return song;
        }
        return (await cache.match(PAGE)) || Response.error();
      }
    })());
    return;
  }

  // الفيلم التعريفي (assets/video/) وصوت أغاني الحروف (assets/songs/*.mp3): من الجهاز إن حُفظ، مقطّعًا حسب الطلب (206) كما يحتاج مشغّل الفيديو،
  // وإلا من الشبكة مباشرة (بثّ). الصفحة تحفظه على الجهاز بعد أول طلب (js/core/journey.js)
  if (same && (url.pathname.includes('/assets/video/') || (url.pathname.includes('/assets/songs/') && url.pathname.endsWith('.mp3'))) && req.headers.has('range')) {
    e.respondWith((async () => {
      const hit = await caches.match(url.href, { ignoreSearch: true, ignoreVary: true });
      if (!hit) return fetch(req).catch(() => Response.error());
      const buf = await hit.arrayBuffer();
      const size = buf.byteLength;
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
      let start = m && m[1] ? +m[1] : 0;
      let end = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
      if (m && !m[1] && m[2]) { start = Math.max(0, size - +m[2]); end = size - 1; }
      if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      return new Response(buf.slice(start, end + 1), {
        status: 206,
        headers: {
          'Content-Type': hit.headers.get('Content-Type') || (url.pathname.endsWith('.mp3') ? 'audio/mpeg' : 'video/mp4'),
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': String(end - start + 1),
          'Accept-Ranges': 'bytes'
        }
      });
    })());
    return;
  }

  // طلبات المقاطع الجزئية للصوت (Range): من الشبكة إن أمكن، وإلا الملف كاملًا من الجهاز
  if (req.headers.has('range')) {
    e.respondWith(fetch(req).catch(async () => (await caches.match(url.href, { ignoreVary: true })) || Response.error()));
    return;
  }

  // كل ما عداه: من الجهاز أولًا، وإلا من الشبكة ثم يُحفظ
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    } catch (err) {
      return Response.error();
    }
  })());
});
