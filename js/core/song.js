/**
 * 🎵 أغنية الحرف — فيديو غنائي متحرك خاص بحرف (مثل «أغنية حرف الباء»).
 *  - الحرف يعلن أغنيته في بياناته: song: { src: 'assets/songs/<id>/index.html', title, assets: ['studio.webp', …] }
 *  - تُفتح في نافذة داخل المحطة (نمط نافذة الفيلم نفسه) وفيها صفحة الأغنية بمشغّلها الكامل
 *    (تشغيل/إيقاف، شريط زمني، إعادة، كتم). الصفحة تعرف أنها مضمّنة من ?embed=1 فتُخفي ما زاد،
 *    وتخبرنا بارتفاعها (postMessage) لتأخذ النافذة قياسها الصحيح، وتتوقف حين تُغلق النافذة.
 *  - مدخلان: زر «🎵 أغنية الحرف» في شريط المحطة (طوال حلقة الحرف)، وزر في رسالة النجاح.
 *  - كل أغنية مجلد مستقل في assets/songs/<id>/ : index.html + الصور + song.mp3
 *  - لا تعمل في نسخة «ملف HTML واحد» (ملفاتها خارجية)، فلا يظهر الزر هناك.
 */
Kanaan.Song = (function () {
  const { el } = Kanaan.UI;
  const standalone = !!(Kanaan.AudioManifest && Kanaan.AudioManifest.data);
  const has = (ep) => !!(ep && ep.song && ep.song.src) && !standalone;

  /** ملفات الأغنية (لحفظها على الجهاز مع باقي المحطة) */
  function files(ep) {
    if (!has(ep)) return [];
    const dir = ep.song.src.replace(/[^/]*$/, '');
    return [ep.song.src, dir + 'song.mp3', ...(ep.song.assets || []).map((f) => dir + f)];
  }

  let dlg = null;
  function open(ep) {
    if (!has(ep) || dlg) return;
    Kanaan.Sound.stop();
    Kanaan.Host && Kanaan.Host.hide();
    const frame = el('iframe.song-frame', {
      src: ep.song.src + '?embed=1', title: ep.song.title, loading: 'eager',
      allow: 'autoplay; fullscreen'
    });
    frame.setAttribute('allowfullscreen', '');
    const closeBtn = el('button.film-close', { type: 'button', 'aria-label': 'إغلاق الأغنية والعودة', title: 'إغلاق' }, '✕');
    const d = el('dialog.film-dialog.song-dialog', { 'aria-labelledby': 'song-title' },
      el('div.film-card', null,
        el('div.film-head', null,
          el('h2.film-title', { id: 'song-title', tabindex: '-1' }, `🎵 ${ep.song.title}`),
          closeBtn),
        el('div.song-wrap', null, frame),
        el('div.film-actions', null,
          el('button.btn.btn--ghost.film-back', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); d.close(); } },
            el('span.btn-icon', { 'aria-hidden': 'true' }, '🏠'), el('span', null, 'رجوع إلى المحطة')))));
    dlg = d;
    // ارتفاع الصفحة المضمّنة كما تقيسه هي
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.kanaanSong !== 'height') return;
      const h = Math.ceil(+e.data.h || 0);
      if (h > 0) frame.style.height = h + 'px';
    };
    window.addEventListener('message', onMsg);
    closeBtn.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); d.close(); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => {
      try { frame.contentWindow && frame.contentWindow.postMessage({ kanaanSong: 'stop' }, '*'); } catch (e) { /* تجاهل */ }
      window.removeEventListener('message', onMsg);
      frame.src = 'about:blank';
      d.remove(); if (dlg === d) dlg = null;
    });
    document.body.append(d);
    d.showModal();
    d.querySelector('#song-title').focus();
  }

  return { has, open, files };
})();
