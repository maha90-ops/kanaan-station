/**
 * 🗺️ عالم المغامر — «سرّ بيت كنعان القديم»
 * ------------------------------------------
 * عالم مستقل يُفتح من أيقونته في الاستوديو: خريطة قرية فيها عشرة أماكن، لكل حرف مكان.
 *
 * قواعد ملزمة في هذا الملف:
 *   • لا يغيّر أي محطة تعليمية ولا ترتيبها ولا أي بيانات تعلّم. يقرأ التقدّم قراءة فقط.
 *   • فتح المكان = إكمال محطات حرفه السبع (أستمع … أوظّف)، محسوبًا من سجل التقدّم نفسه:
 *     الجولة الحالية + الجولات المؤرشفة. فلا ينطفئ مكان إذا أعاد الطفل الحرف من أوله،
 *     ولا يُحفظ «فتح» مستقل قد يتعارض مع التقدّم، وينتقل مع ملف نقل التقدّم تلقائيًا.
 *   • ما يُحفظ للمغامرة نفسها (رأى المقدمة، احتُفل بالمكان، أخذ الكنز) في آلية التخزين الحالية
 *     (Kanaan.Progress.setSetting('adventure')) داخل سجل التقدّم على هذا الجهاز.
 *     يُمسح مع «مسح التقدّم»، ولا يُصدَّر في ملف النقل (إن ضاع: يعود المكان «مفتوحًا» ويأخذ الطفل كنزه مرة أخرى).
 *   • لا ألغاز إلزامية ولا خطأ ولا فشل: المهمة ضغطة على كنز مخبّأ في الصورة.
 *   • صور الأماكن هي صور كلمات الحروف الموجودة في المشروع (محفوظة دون إنترنت وفي النسخة المستقلة).
 *   • الحكايات تُقرأ بتسجيلها إن وُجد (common/adv.<id>) فقط؛ دونه تُعرض نصًّا (لا صوت آلي).
 *     التسجيلات (سارة): intro، الحكاية+المهمة لكل حرف (<ep>)، الدليل بعد الكنز (clue.<ep>)،
 *     unlock (فتح مكان)، locked (مكان مغلق)، finale-locked، finale.
 *
 * الإيقاف الكامل: localStorage 'kanaan:adventure' = 'off' (تختفي الأيقونة، ولا يتغير شيء آخر).
 */
Kanaan.Adventure = (function () {
  const D = Kanaan.AdventureData;
  const { el, digits } = Kanaan.UI;
  const STAGES = Kanaan.UI.STAGES;

  function enabled() {
    try { return localStorage.getItem('kanaan:adventure') !== 'off'; } catch (e) { return true; }
  }

  /* ---------- الحالة ---------- */

  /** ما يُحفظ للمغامرة (نسخة قابلة للتعديل): في سجل التقدّم نفسه (memory.adventure)،
   *  فينتقل مع ملف نقل التقدّم بين الأجهزة */
  function memo() {
    const s = Kanaan.Progress.adventure() || {};
    return {
      seen: !!s.seen,
      announced: Array.isArray(s.announced) ? s.announced.slice() : [],
      collected: Array.isArray(s.collected) ? s.collected.slice() : [],
      finaleSeen: !!s.finaleSeen,
      // الأماكن التي هُنّئ الطفل بفتحها داخل المحطة (لا يُضاف الحقل إلا بعد أول ضبط، انظر congratsBaseline)
      ...(Array.isArray(s.congratulated) ? { congratulated: s.congratulated.slice() } : {})
    };
  }
  const saveMemo = (m) => Kanaan.Progress.setAdventure(m);

  /** المحطات السبع التي أكملها الطفل في هذا الحرف في أي جولة (الحالية والمؤرشفة) */
  function stagesEver(rec) {
    const P = Kanaan.Progress;
    const s = new Set();
    if (!rec) return s;
    P.stagesFrom(rec.activities).forEach((k) => s.add(k));
    P.stagesFrom(rec.pending).forEach((k) => s.add(k));
    (rec.history || []).forEach((h) => (Array.isArray(h.stages) ? h.stages : P.stagesFrom(h.activities)).forEach((k) => s.add(k)));
    return s;
  }

  /** صورة المكان: صورته الخاصة (assets/adventure/) إن وُجدت، وإلا صورة كلمة الحرف مؤقتًا.
   *  في النسخة المستقلة تصير صورة الكلمة data: وتلتصق بها بصمة الإصدار (?v=) فلا تُقرأ؛ نزيل البصمة هنا فقط. */
  function imageOf(ep, place) {
    if (place && place.image) return place.image;
    const src = ep.exampleWord.image && ep.exampleWord.image.src;
    return src && src.startsWith('data:') ? src.replace(/\?v=[\w-]+$/, '') : src;
  }

  /** حالة كل الأماكن الآن */
  function status() {
    const snap = Kanaan.Progress.export();   // نسخة عميقة: قراءة فقط، لا يُنشأ أي سجل جديد
    const m = memo();
    const places = D.places.map((p, i) => {
      const ep = Kanaan.Episodes.get(p.ep);
      if (!ep) return null;
      const stages = stagesEver((snap.episodes || {})[p.ep]);
      const unlocked = STAGES.every((s) => stages.has(s.key));
      const collected = unlocked && m.collected.includes(p.ep);
      return {
        ...p, index: i, ep, stages, unlocked, collected,
        state: !unlocked ? 'locked' : collected ? 'done' : 'open',
        fresh: unlocked && !m.announced.includes(p.ep),
        image: imageOf(ep, p), wide: !!p.image
      };
    }).filter(Boolean);
    const opened = places.filter((p) => p.unlocked).length;
    const collected = places.filter((p) => p.collected).length;
    return { places, opened, collected, total: places.length, finaleOpen: collected === places.length && places.length > 0, memo: m };
  }

  /** هل في العالم جديد ينتظر الطفل؟ (مكان فُتح ولم يُحتفل به بعد) — لشارة الأيقونة */
  function hasNews() {
    try { return enabled() && status().places.some((p) => p.fresh); } catch (e) { return false; }
  }

  /* ---------- الصوت: تسجيل معتمد فقط ---------- */
  function cueOf(id) { return `common/adv.${id}`; }
  function canHear(id) { return !!(Kanaan.AudioLib && Kanaan.AudioLib.url(cueOf(id))); }
  function hear(id, text) {
    if (!canHear(id)) return Promise.resolve();
    Kanaan.Sound.stop();
    return Kanaan.Sound.say(text, { who: 'kanaan', cue: cueOf(id) });
  }
  function hearButton(id, text, label = 'اسمع الحكاية') {
    if (!canHear(id)) return null;
    return el('button.btn.btn--ghost.adv-hear', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); hear(id, text); } },
      el('span.btn-icon', { 'aria-hidden': 'true' }, '🔊'), el('span', null, label));
  }

  /* ---------- الخريطة (SVG) ---------- */
  const SHAPES = { wide: { w: 1000, h: 560 }, tall: { w: 600, h: 1300 } };

  /** نقطة المكان بإحداثيات الرسم. x في البيانات من اليمين (اتجاه القراءة العربية) */
  function pt(pos, shape) {
    const S = SHAPES[shape];
    return [(1 - pos[0] / 100) * S.w, (pos[1] / 100) * S.h];
  }

  /** منحنى ناعم يمرّ بالنقاط (Catmull-Rom → Bezier) */
  function smooth(pts) {
    if (pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }

  function tree(x, y, s = 1) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="6" width="8" height="22" rx="3" fill="#7A5230"/>
      <ellipse cx="0" cy="0" rx="22" ry="16" fill="#8FA14A"/><ellipse cx="-9" cy="-5" rx="11" ry="9" fill="#A6B85A"/>
      <ellipse cx="10" cy="3" rx="10" ry="7" fill="#6F8A3A"/></g>`;
  }

  function mapSVG(shape, st) {
    const S = SHAPES[shape];
    const pts = st.places.map((p) => pt(p.map[shape], shape));
    const all = pts.concat([pt(D.finale.map[shape], shape)]);
    // الطريق المقطوع حتى آخر مكان مفتوح (ذهبي)
    let reach = -1;
    st.places.forEach((p, i) => { if (p.unlocked) reach = Math.max(reach, i); });
    const done = reach >= 1 ? smooth(pts.slice(0, reach + 1)) : '';
    // زينة الخريطة: تلال وأشجار زيتون ووردة اتجاهات — ثابتة (لا عشوائية) لتبقى الصورة نفسها كل مرة
    const trees = shape === 'wide'
      ? [[120, 140], [230, 520], [420, 110], [520, 470], [640, 150], [760, 500], [900, 130], [330, 330], [700, 300]]
      : [[60, 160], [540, 250], [80, 520], [520, 610], [60, 860], [540, 980], [300, 420], [300, 760], [520, 1150]];
    const hills = shape === 'wide'
      ? '<path d="M0 470 Q160 400 320 460 T640 450 T1000 430 V560 H0Z" fill="#E3CC95" opacity=".55"/>'
      : '<path d="M0 1180 Q150 1110 300 1170 T600 1150 V1300 H0Z" fill="#E3CC95" opacity=".55"/>';
    const rose = shape === 'wide' ? [70, 80] : [84, 1215];
    return `<svg class="adv-map-svg" viewBox="0 0 ${S.w} ${S.h}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="advPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBF0D6"/><stop offset=".55" stop-color="#F3E1B6"/><stop offset="1" stop-color="#E8CF98"/></linearGradient>
        <radialGradient id="advVig" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#7A4E1E" stop-opacity=".28"/></radialGradient>
        <clipPath id="advClip${shape}"><rect x="6" y="6" width="${S.w - 12}" height="${S.h - 12}" rx="24"/></clipPath>
        <pattern id="advStitch" width="24" height="12" patternUnits="userSpaceOnUse">
          <rect x="3" y="2" width="7" height="7" transform="rotate(45 6.5 5.5)" fill="#A4161A"/><rect x="15" y="2" width="7" height="7" transform="rotate(45 18.5 5.5)" fill="#2F6B3A"/>
        </pattern>
      </defs>
      <rect x="4" y="4" width="${S.w - 8}" height="${S.h - 8}" rx="26" fill="url(#advPaper)" stroke="#B48A4E" stroke-width="5"/>
      <g clip-path="url(#advClip${shape})">${hills}
      ${trees.map(([x, y], i) => tree(x, y, 0.9 + (i % 3) * 0.15)).join('')}</g>
      <rect x="40" y="16" width="${S.w - 80}" height="12" fill="url(#advStitch)" opacity=".75"/>
      <rect x="40" y="${S.h - 28}" width="${S.w - 80}" height="12" fill="url(#advStitch)" opacity=".75"/>
      <path d="${smooth(all)}" fill="none" stroke="#9C6B32" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 16" opacity=".8"/>
      ${done ? `<path class="adv-road-done" d="${done}" fill="none" stroke="#F2B233" stroke-width="9" stroke-linecap="round" opacity=".9"/>` : ''}
      <g transform="translate(${rose[0]} ${rose[1]})" opacity=".85">
        <circle r="34" fill="#FBF0D6" stroke="#9C6B32" stroke-width="3"/>
        <path d="M0 -30 L7 0 L0 30 L-7 0Z" fill="#A4161A"/><path d="M-30 0 L0 -7 L30 0 L0 7Z" fill="#2F6B3A"/>
        <circle r="5" fill="#F2B233" stroke="#4A2A12" stroke-width="2"/>
      </g>
      <rect x="4" y="4" width="${S.w - 8}" height="${S.h - 8}" rx="26" fill="url(#advVig)"/>
    </svg>`;
  }

  /* ---------- النافذة ---------- */
  let dlg = null, view = null, avatars = [], onCloseCb = null, focusEp = null;

  function dropAvatars() {
    avatars.forEach((a) => { try { a._puppet && a._puppet.destroy(); } catch (e) { /* تجاهل */ } });
    avatars = [];
  }
  function avatar(size) { const a = Kanaan.Puppet.avatar(size); avatars.push(a); return a; }

  function header(st) {
    const bar = el('div.adv-meter', { role: 'img', 'aria-label': `اكتشفت ${digits(st.opened)} من ${digits(st.total)} أماكن` },
      st.places.map((p) => el(`span.adv-meter-seg${p.unlocked ? '.is-on' : ''}`)));
    return el('header.adv-head', null,
      el('button.adv-home', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); close(); } },
        el('span', { 'aria-hidden': 'true' }, '🏠'), el('span', null, 'الاستوديو')),
      el('div.adv-titles', null,
        el('h2.adv-title', { id: 'adv-title', tabindex: '-1' }, 'عالم المغامر'),
        el('p.adv-sub', null, D.title)),
      el('div.adv-progress', null,
        el('p.adv-count', null, el('span', { 'aria-hidden': 'true' }, '🧭 '), `اكتشفت ${digits(st.opened)} من ${digits(st.total)}`),
        bar));
  }

  function render(fn) {
    if (!dlg) return;
    dropAvatars();
    const st = status();
    view.replaceChildren(header(st), fn(st));
    dlg.scrollTop = 0;
    view.scrollTop = 0;
    const t = view.querySelector('[data-focus]') || view.querySelector('#adv-title');
    t && t.focus({ preventScroll: true });
  }

  /* --- المقدمة: الرسالة الغامضة (أول مرة فقط) --- */
  function introView() {
    hear('intro', `${D.intro.letter} ${D.intro.text}`);
    return el('section.adv-intro', { 'aria-labelledby': 'adv-intro-title' },
      D.intro.image ? el('div.adv-scene.is-wide.adv-intro-scene', null,
        el('img', { src: D.intro.image, alt: 'قرية كنعان القديمة: بيوت حجرية وبئر وطابون وبساتين', draggable: 'false' }),
        el('span.adv-intro-glint', { 'aria-hidden': 'true' })) : null,
      el('div.adv-scroll', null,
        el('span.adv-seal', { 'aria-hidden': 'true' }, '✉️'),
        el('h3.adv-intro-title', { id: 'adv-intro-title', tabindex: '-1', 'data-focus': '' }, D.title),
        el('p.adv-letter', null, D.intro.letter)),
      el('div.adv-story', null, el('span.adv-face', { 'aria-hidden': 'true' }, avatar(72)), el('p', null, D.intro.text)),
      hearButton('intro', `${D.intro.letter} ${D.intro.text}`),
      el('div.row.row--center', null,
        el('button.btn.btn--primary.btn--big', { type: 'button', onclick: () => {
          Kanaan.Sound.sfx('whoosh');
          const m = memo(); m.seen = true; saveMemo(m);
          render(mapView);
        } }, el('span.btn-icon', { 'aria-hidden': 'true' }, '🧭'), el('span', null, 'لنبدأ المغامرة!'))));
  }

  /* --- الخريطة --- */
  function nodeLabel(p) {
    const n = `المكان ${digits(p.index + 1)}: ${p.name}، حرف ${p.ep.letterName}`;
    if (p.state === 'locked') return `${n}. ينتظرك: أكملتَ ${digits(p.stages.size)} من ${digits(STAGES.length)} محطات`;
    return p.state === 'open' ? `${n}. مفتوح، وفيه كنز ينتظرك` : `${n}. مكتمل، أخذتَ ${p.treasure.name}`;
  }
  const finaleState = (st) => st.finaleOpen ? (st.memo.finaleSeen ? 'done' : 'open') : 'locked';
  const finaleLabel = (st) => `${D.finale.name}${st.finaleOpen ? '، مفتوحة' : `، مقفلة: جمعتَ ${digits(st.collected)} من ${digits(st.total)} كنوز`}`;
  const openPlace = (p) => () => { Kanaan.Sound.sfx('tap'); render(() => placeView(p.ep.id)); };
  const openFinale = () => { Kanaan.Sound.sfx('tap'); render(finaleView); };

  /** الخريطة + سطر الإرشاد + الاحتفال بالأماكن المفتوحة حديثًا */
  function worldSection(st, wrap, hint) {
    const toast = el('p.adv-toast', { role: 'status', hidden: true });
    const sec = el('section.adv-world', { 'aria-label': 'خريطة القرية' },
      el('p.adv-hint', null, hint || (st.opened ? 'اضغط على أي مكان لتدخله.' : 'كل حرف تُكمل محطاته السبع يفتح مكانًا على الخريطة.')),
      wrap, toast);
    // الاحتفال بالأماكن التي فُتحت حديثًا: مرة واحدة لكل مكان
    const fresh = st.places.filter((p) => p.fresh);
    // قادم من تهنئة المحطة: قريته الجديدة أولًا، وتُقرَّب إلى مجال النظر
    const focus = focusEp; focusEp = null;
    if (focus) fresh.sort((a, b) => (b.ep.id === focus) - (a.ep.id === focus));
    if (fresh.length) setTimeout(() => celebrate(fresh, wrap, toast, focus), 350);
    return sec;
  }

  /** خريطة القرية المرسومة: الأسماء والحروف في الصورة نفسها، وفوق كل مكان منطقة ضغط تُظهر حالته.
   *  على الهاتف تبقى الخريطة بحجم مقروء ويُسحب عرضها، وتبدأ من وسطها. */
  function photoMapView(st, narrow) {
    const M = D.mapImage;
    const canvas = el('div.adv-map-canvas', { style: `aspect-ratio:${M.w} / ${M.h}` },
      el('img.adv-map-photo', { src: M.src, alt: '', draggable: 'false' }));
    const dot = (p) => el('span.adv-node-dots', { 'aria-hidden': 'true' }, STAGES.map((s) => el(`i${p.stages.has(s.key) ? '.on' : ''}`)));
    st.places.forEach((p) => {
      const [x, y, w, h] = p.map.photo;
      canvas.append(el(`button.adv-node.adv-pin.is-${p.state}`, {
        type: 'button', style: `left:${x}%;top:${y}%${w ? `;width:${w}%;height:${h}%` : ''}`, 'aria-label': nodeLabel(p), 'data-ep': p.ep.id, onclick: openPlace(p)
      },
        el('span.adv-pin-area', { 'aria-hidden': 'true' }),
        el('span.adv-pin-badge', { 'aria-hidden': 'true' },
          p.state === 'locked' ? [el('span.adv-pin-lock', null, '🔒'), dot(p)]
            : p.state === 'open' ? el('span.adv-node-new', null, 'كنز!')
              : el('span.adv-node-prize', null, p.treasure.icon))));
    });
    const [fx, fy] = D.finale.map.photo;
    const fs = finaleState(st);
    canvas.append(el(`button.adv-node.adv-node--finale.adv-pin.is-${fs}`, {
      type: 'button', style: `left:${fx}%;top:${fy}%`, 'aria-label': finaleLabel(st), onclick: openFinale
    },
      el('span.adv-pin-area', { 'aria-hidden': 'true' }),
      el('span.adv-pin-badge', { 'aria-hidden': 'true' },
        fs === 'locked' ? el('span.adv-pin-count', null, `🗝️ ${digits(st.collected)}/${digits(st.total)}`) : el('span.adv-node-new', null, 'افتح!'))));

    const wrap = el(`div.adv-map.adv-map--photo${narrow ? '.is-scroll' : ''}`, { dir: 'ltr' }, canvas);
    if (narrow) requestAnimationFrame(() => { wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2; });
    return worldSection(st, wrap, narrow ? 'اسحب الخريطة يمينًا ويسارًا، واضغط على أي مكان مفتوح.' : null);
  }

  function mapView(st) {
    const narrow = !!(dlg && dlg.clientWidth < 720);
    if (D.mapImage && D.mapImage.src) return photoMapView(st, narrow);
    const shape = narrow ? 'tall' : 'wide';
    const wrap = el(`div.adv-map.adv-map--${shape}`);
    wrap.innerHTML = mapSVG(shape, st);
    st.places.forEach((p) => {
      const [x, y] = p.map[shape];
      const node = el(`button.adv-node.is-${p.state}`, {
        type: 'button', style: `right:${x}%;top:${y}%`, 'aria-label': nodeLabel(p), 'data-ep': p.ep.id,
        onclick: openPlace(p)
      },
        el('span.adv-node-pic', { 'aria-hidden': 'true' },
          p.image ? el('img', { src: p.image, alt: '', draggable: 'false' }) : null,
          p.state === 'locked' ? el('span.adv-node-fog') : null),
        el('span.adv-node-letter', { 'aria-hidden': 'true' }, p.ep.letter),
        p.state === 'done' ? el('span.adv-node-prize', { 'aria-hidden': 'true' }, p.treasure.icon) : null,
        p.state === 'open' ? el('span.adv-node-new', { 'aria-hidden': 'true' }, 'كنز!') : null,
        el('span.adv-node-name', { 'aria-hidden': 'true' }, p.name),
        p.state === 'locked' && p.stages.size
          ? el('span.adv-node-dots', { 'aria-hidden': 'true' }, STAGES.map((s) => el(`i${p.stages.has(s.key) ? '.on' : ''}`)))
          : null);
      wrap.append(node);
    });
    const [fx, fy] = D.finale.map[shape];
    wrap.append(el(`button.adv-node.adv-node--finale.is-${finaleState(st)}`, {
      type: 'button', style: `right:${fx}%;top:${fy}%`, 'aria-label': finaleLabel(st), onclick: openFinale
    },
      el('span.adv-node-pic.adv-door', { 'aria-hidden': 'true', html: DOOR }),
      el('span.adv-node-name', { 'aria-hidden': 'true' }, D.finale.name)));
    return worldSection(st, wrap);
  }

  async function celebrate(fresh, wrap, toast, focus) {
    const m = memo();
    for (const p of fresh) {
      if (!dlg || !dlg.open || !wrap.isConnected) return;
      const node = wrap.querySelector(`[data-ep="${p.ep.id}"]`);
      node && node.classList.add('is-unlocking');
      if (node && p.ep.id === focus) node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      if (!m.announced.includes(p.ep.id)) m.announced.push(p.ep.id);
      saveMemo(m);
      Kanaan.Sound.sfx('built');
      if (p === fresh[0]) setTimeout(() => { if (wrap.isConnected) hear('unlock', 'يا سلام! فُتح مكان جديد على الخريطة!'); }, 500);
      toast.hidden = false;
      toast.textContent = `✨ فُتح مكان جديد: ${p.name}!`;
      Kanaan.UI.announce(toast.textContent);
      await Kanaan.UI.wait(1600);
      node && node.classList.remove('is-unlocking');
    }
    await Kanaan.UI.wait(1200);
    if (toast.isConnected) toast.hidden = true;
  }

  /* --- المكان --- */
  function placeView(epId) {
    const st = status();
    const p = st.places.find((x) => x.ep.id === epId);
    if (!p) return mapView(st);
    const back = el('button.btn.btn--ghost.adv-back', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); Kanaan.Sound.stop(); render(mapView); } },
      el('span.btn-icon', { 'aria-hidden': 'true' }, '🗺️'), el('span', null, 'إلى الخريطة'));
    const head = el('div.adv-place-head', null,
      el('span.adv-letter-badge', { 'aria-hidden': 'true' }, p.ep.letter),
      el('h3.adv-place-title', { id: 'adv-place-title', tabindex: '-1', 'data-focus': '' }, p.name),
      el('span.adv-place-sub', null, `مكان حرف ${p.ep.letterName}`));
    const scene = el(`div.adv-scene.is-${p.state}${p.wide ? '.is-wide' : ''}`, null,
      p.image ? el('img', { src: p.image, alt: p.ep.exampleWord.image.alt || p.name, draggable: 'false' }) : null);

    if (p.state === 'locked') {
      scene.append(el('span.adv-scene-fog', { 'aria-hidden': 'true' }));
      const left = STAGES.length - p.stages.size;
      hear('locked', `هذا المكان ينتظرك! أكمل محطات حرفه السبع لتفتحه.`);
      return el('section.adv-place', { 'aria-labelledby': 'adv-place-title' }, back, head, scene,
        el('div.adv-story', null, el('span.adv-face', { 'aria-hidden': 'true' }, avatar(64)),
          el('p', null, `هذا المكان ينتظرك! أكمل محطات حرف «${p.ep.letter}» السبع لتفتحه.`)),
        el('ul.adv-stages', { 'aria-label': `أكملتَ ${digits(p.stages.size)} من ${digits(STAGES.length)} محطات، بقيت ${digits(left)}` },
          STAGES.map((s) => el(`li.adv-stage${p.stages.has(s.key) ? '.is-done' : ''}`, { 'aria-hidden': 'true' },
            el('span', null, s.icon), el('b', null, p.stages.has(s.key) ? s.done : s.label)))),
        el('div.row.row--center', null,
          el('button.btn.btn--primary', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); close(); Kanaan.App.goEpisode(p.ep.id); } },
            el('span.btn-icon', { 'aria-hidden': 'true' }, '📻'), el('span', null, `اذهب إلى حرف ${p.ep.letter}`))));
    }

    const reward = el('div.adv-reward', { 'aria-live': 'polite' });
    const clue = el('p.adv-clue', { hidden: !p.collected }, el('span', { 'aria-hidden': 'true' }, '🧭 '), p.clue);
    // «همسة الكنز»: معلومة قصيرة عن المكان تظهر مع الكنز. لا سؤال ولا شرط؛ الحركة والصوت لحظة الاكتشاف فقط،
    // وعند العودة تبقى ظاهرة بهدوء (حالتها من «collected» نفسها، بلا حفظ جديد)
    const whisper = p.whisper ? el('div.adv-whisper', { hidden: !p.collected },
      el('span.adv-whisper-icon', { 'aria-hidden': 'true' }, '🌟'),
      el('div.adv-whisper-body', null,
        el('b.adv-whisper-title', null, 'همسة الكنز'),
        el('p', null, p.whisper),
        hearButton(`whisper.${p.ep.id}`, p.whisper, 'اسمع الهمسة'))) : null;
    const paintReward = (got) => reward.replaceChildren(
      el('span.adv-reward-icon', { 'aria-hidden': 'true' }, got ? p.treasure.icon : '🎁'),
      el('span', null, got ? el('b', null, `حصلتَ على: ${p.treasure.name}`) : 'المكافأة: كنز مخبّأ في الصورة'));
    paintReward(p.collected);
    if (p.collected) {
      scene.append(el('span.adv-found', { 'aria-hidden': 'true', style: `left:${p.spot.x}%;top:${p.spot.y}%` }, p.treasure.icon));
    } else {
      const spot = el('button.adv-spot', {
        type: 'button', style: `left:${p.spot.x}%;top:${p.spot.y}%`, 'aria-label': `الكنز المخبّأ: ${p.treasure.name}. اضغط لتأخذه`,
        onclick: () => {
          const m = memo();
          if (!m.collected.includes(p.ep.id)) m.collected.push(p.ep.id);
          if (!m.announced.includes(p.ep.id)) m.announced.push(p.ep.id);
          saveMemo(m);
          Kanaan.Sound.sfx('reveal');
          spot.replaceWith(el('span.adv-found.is-new', { 'aria-hidden': 'true', style: `left:${p.spot.x}%;top:${p.spot.y}%` }, p.treasure.icon));
          reward.classList.add('is-new');
          paintReward(true);
          clue.hidden = false;
          if (whisper) {
            whisper.hidden = false; whisper.classList.add('is-new');
            // على الشاشات الصغيرة تقع البطاقة تحت الصورة: نُنزلها إلى مجال النظر بهدوء بعد لحظة الكنز
            setTimeout(() => {
              if (!whisper.isConnected) return;
              const r = whisper.getBoundingClientRect();
              if (r.bottom > innerHeight) whisper.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            }, 1100);
          }
          mission.classList.add('is-done');
          Kanaan.UI.announce(`أحسنت! حصلتَ على ${p.treasure.name}. ${p.clue}${p.whisper ? ` همسة الكنز: ${p.whisper}` : ''}`);
          setTimeout(async () => {
            if (!scene.isConnected) return;
            const r = await hear(`clue.${p.ep.id}`, `أحسنت! حصلتَ على ${p.treasure.name}. ${p.clue}`);
            // الهمسة بعد الدليل مباشرة، ما لم يغادر الطفل المكان أو يوقف الصوت
            if (p.whisper && scene.isConnected && r !== 'stopped' && r !== 'blocked') hear(`whisper.${p.ep.id}`, p.whisper);
          }, 450);
        }
      }, el('span.adv-spot-glow', { 'aria-hidden': 'true' }), el('span.adv-spot-icon', { 'aria-hidden': 'true' }, '✨'));
      scene.append(spot);
    }
    const mission = el(`div.adv-mission${p.collected ? '.is-done' : ''}`, null,
      el('span.adv-card-icon', { 'aria-hidden': 'true' }, '🎯'), el('p', null, el('b', null, 'مهمتك: '), p.mission));

    hear(p.ep.id, `${p.story} ${p.mission}`);
    return el('section.adv-place', { 'aria-labelledby': 'adv-place-title' }, back, head,
      el('div.adv-place-body', null,
        scene,
        el('div.adv-place-text', null,
          el('div.adv-story', null, el('span.adv-face', { 'aria-hidden': 'true' }, avatar(64)), el('p', null, p.story)),
          hearButton(p.ep.id, `${p.story} ${p.mission}`),
          mission, reward, clue, whisper)));
  }

  /* --- غرفة الحكايات --- */
  function finaleView(st) {
    const back = el('button.btn.btn--ghost.adv-back', { type: 'button', onclick: () => { Kanaan.Sound.sfx('tap'); Kanaan.Sound.stop(); render(mapView); } },
      el('span.btn-icon', { 'aria-hidden': 'true' }, '🗺️'), el('span', null, 'إلى الخريطة'));
    const title = el('h3.adv-place-title', { id: 'adv-place-title', tabindex: '-1', 'data-focus': '' }, D.finale.name);
    if (!st.finaleOpen) {
      hear('finale-locked', D.finale.locked);
      return el('section.adv-place.adv-finale', { 'aria-labelledby': 'adv-place-title' }, back,
        el('div.adv-place-head', null, el('span.adv-letter-badge', { 'aria-hidden': 'true' }, '🔑'), title),
        el('div.adv-door-big', { 'aria-hidden': 'true', html: DOOR }),
        el('div.adv-story', null, el('span.adv-face', { 'aria-hidden': 'true' }, avatar(64)), el('p', null, D.finale.locked)),
        el('p.adv-count.adv-count--center', null, `جمعتَ ${digits(st.collected)} من ${digits(st.total)} كنوز`),
        shelf(st));
    }
    const m = memo();
    if (!m.finaleSeen) { m.finaleSeen = true; saveMemo(m); Kanaan.Sound.sfx('built'); }
    hear('finale', `${D.finale.story} ${D.finale.badge}`);
    return el('section.adv-place.adv-finale.is-open', { 'aria-labelledby': 'adv-place-title' }, back,
      el('div.adv-place-head', null, el('span.adv-letter-badge', { 'aria-hidden': 'true' }, '⭐'), title),
      el('div.adv-story', null, el('span.adv-face', { 'aria-hidden': 'true' }, avatar(72)), el('p', null, D.finale.story)),
      hearButton('finale', `${D.finale.story} ${D.finale.badge}`),
      el('p.adv-badge', null, D.finale.badge),
      shelf(st),
      el('h4.adv-words-title', null, 'الكلمات المحفوظة في الغرفة'),
      el('ul.adv-words', null, st.places.map((p) => el('li', null,
        Kanaan.UI.highlightLetter(p.ep.exampleWord.text, p.ep.letter, { firstOnly: true })))));
  }

  /** رفّ الكنوز: ما جُمع يظهر، وما لم يُجمع مكان فارغ (دون إحساس بالفشل) */
  function shelf(st) {
    return el('ul.adv-shelf', { 'aria-label': 'رفّ الكنوز' }, st.places.map((p) => el(`li.adv-shelf-item${p.collected ? '.is-got' : ''}`,
      { 'aria-label': p.collected ? p.treasure.name : `كنز ${p.name} لم يُجمع بعد` },
      el('span', { 'aria-hidden': 'true' }, p.collected ? p.treasure.icon : '·'))));
  }

  const DOOR = '<svg viewBox="0 0 100 110"><path d="M10 105V45a40 40 0 0 1 80 0v60z" fill="#E9DDC4" stroke="#B48A4E" stroke-width="4"/><path d="M24 105V50a26 26 0 0 1 52 0v55z" fill="#2E6FA3" stroke="#1C4A6E" stroke-width="3"/><path d="M50 26v79" stroke="#1C4A6E" stroke-width="3"/><circle cx="43" cy="72" r="3.5" fill="#F2B233"/><circle cx="57" cy="72" r="3.5" fill="#F2B233"/><path d="M34 44h32" stroke="#F2B233" stroke-width="3" stroke-dasharray="3 4"/></svg>';

  /* ---------- فتح وإغلاق ---------- */
  /* ---------- تهنئة فتح مكان جديد (داخل محطة الحروف) ----------
   * تظهر مرة واحدة لكل مكان، لحظة إكمال محطات حرفه السبع (في شاشة «أحسنت!» بعد آخر مرحلة).
   * الحفظ في سجل المغامرة نفسه (congratulated). الأماكن المفتوحة قبل هذه الميزة، أو الآتية من ملف نقل
   * أقدم بلا هذا الحقل، تُعدّ مُهنَّأة سلفًا (congratsBaseline) فلا تظهر رسائل قديمة. */
  function congratsBaseline() {
    const raw = Kanaan.Progress.adventure() || {};
    if (Array.isArray(raw.congratulated)) return;
    const m = memo();
    m.congratulated = status().places.filter((p) => p.unlocked).map((p) => p.ep.id);
    saveMemo(m);
  }

  let cdlg = null;
  /** يعرض التهنئة إن فُتح مكان هذا الحرف الآن ولم يُهنَّأ به بعد. يعيد Promise تُحلّ عند الإغلاق (true إن ظهرت) */
  function congratulate(epId) {
    if (!enabled()) return Promise.resolve(false);
    let p;
    try {
      congratsBaseline();
      p = status().places.find((x) => x.ep.id === epId);
    } catch (e) { return Promise.resolve(false); }
    const m = memo();
    if (!p || !p.unlocked || m.congratulated.includes(epId)) return Promise.resolve(false);
    m.congratulated.push(epId);
    saveMemo(m);
    // رآه على الخريطة قبل الآن (مثلًا أكمل الحرف ثم فتح العالم قبل شاشة «أحسنت!»): يعرف، فلا داعي للرسالة
    if (m.announced.includes(epId)) return Promise.resolve(false);

    const ep = p.ep;
    const text = `${p.cheer || 'أحسنت!'} 🎉 لقد فتحتَ قرية ${p.name} في عالم المغامر!`;
    const sparks = el('div.unlock-sparks', { 'aria-hidden': 'true' },
      ['✨', '⭐', '✨', '🌟', '✨', '⭐', '✨', '🌟'].map((s, i) => el(`span.unlock-spark.s${i + 1}`, null, s)));
    const puppet = Kanaan.Puppet.avatar(104);
    const goBtn = el('button.btn.btn--primary.btn--big', { type: 'button' },
      el('span.btn-icon', { 'aria-hidden': 'true' }, '🗺️'), el('span', null, 'اكتشف قريتك الجديدة'));
    const stayBtn = el('button.btn.btn--ghost', { type: 'button' },
      el('span.btn-icon', { 'aria-hidden': 'true' }, '📻'), el('span', null, 'تابع تعلّم الحروف'));
    cdlg = el('dialog.unlock-dialog', { 'aria-labelledby': 'unlock-title', 'aria-describedby': 'unlock-text' },
      el('div.unlock-card', null, sparks,
        el('div.unlock-host', null, puppet,
          el('span.unlock-letter', { 'aria-hidden': 'true' }, ep.letter)),
        el('h2.unlock-title', { id: 'unlock-title', tabindex: '-1' }, `قرية جديدة لحرف ${ep.letterName}!`),
        p.image ? el('img.unlock-scene', { src: p.image, alt: p.name, draggable: 'false' }) : null,
        el('p.unlock-text', { id: 'unlock-text' }, text),
        el('p.unlock-sub', null, `أكملتَ محطات حرف «${ep.letter}» السبع، فانفتح لك مكان جديد على الخريطة.`),
        el('div.unlock-actions', null, goBtn, stayBtn)));
    document.body.append(cdlg);
    const d = cdlg;
    return new Promise((resolve) => {
      let explore = false;
      d.addEventListener('close', () => {
        Kanaan.Sound.stop();
        try { puppet._puppet && puppet._puppet.destroy(); } catch (e) { /* تجاهل */ }
        d.remove(); if (cdlg === d) cdlg = null;
        // الخريطة تحتفل بالمكان بنفسها (لمعة + «فُتح مكان جديد») لأنه لم يُعلَن عليها بعد
        if (explore) open({ focus: ep.id });
        resolve(true);
      });
      goBtn.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); explore = true; d.close(); });
      stayBtn.addEventListener('click', () => { Kanaan.Sound.sfx('tap'); d.close(); });
      Kanaan.Sound.stop();
      Kanaan.Host && Kanaan.Host.hide();
      d.showModal();
      d.querySelector('#unlock-title').focus();
      Kanaan.Sound.sfx('built');
      Kanaan.UI.announce(text);
      setTimeout(() => {
        if (!d.open) return;
        // تسجيل خاص بهذه القرية إن وُجد، وإلا تسجيل «فُتح مكان جديد» العام
        if (canHear(`congrats.${ep.id}`)) hear(`congrats.${ep.id}`, text);
        else hear('unlock', 'يا سلام! فُتح مكان جديد على الخريطة!');
      }, 450);
    });
  }

  function open({ onClose, focus } = {}) {
    if (!enabled()) return;
    focusEp = focus || null;
    onCloseCb = onClose || null;
    Kanaan.Sound.stop();
    Kanaan.Host && Kanaan.Host.hide();
    if (!dlg) {
      view = el('div.adv-view');
      dlg = el('dialog.adv', { id: 'adv-dialog', 'aria-labelledby': 'adv-title' }, view);
      dlg.addEventListener('close', () => {
        Kanaan.Sound.stop();
        dropAvatars();
        view.replaceChildren();
        const cb = onCloseCb; onCloseCb = null;
        cb && cb();
      });
      document.body.append(dlg);
    }
    dlg.showModal();
    render(memo().seen ? mapView : introView);
  }
  function close() { if (dlg && dlg.open) dlg.close(); }

  /** أيقونة الاستوديو: خريطة قديمة وبوصلة صغيرة */
  const ICON = '<svg viewBox="0 0 48 48"><path d="M5 11l12-4 14 4 12-4v30l-12 4-14-4-12 4z" fill="#F3E1B6" stroke="#4A2A12" stroke-width="2.6" stroke-linejoin="round"/><path d="M17 7v30M31 11v30" stroke="#B48A4E" stroke-width="2"/><path d="M9 30q6-8 12-3t12-6" fill="none" stroke="#A4161A" stroke-width="2.2" stroke-dasharray="2.5 3" stroke-linecap="round"/><path d="M35 17l2 3.5 3.5 2-3.5 2-2 3.5-2-3.5-3.5-2 3.5-2z" fill="#A4161A"/><circle cx="35" cy="34" r="8" fill="#F2B233" stroke="#4A2A12" stroke-width="2.4"/><path d="M35 28.5l2 5.5-2 5.5-2-5.5z" fill="#4A2A12"/><path d="M35 28.5l2 5.5h-4z" fill="#A4161A"/></svg>';

  // ضبط التهنئات مرة عند التشغيل، قبل أي تقدّم جديد: ما فُتح سابقًا لا يُهنَّأ به من جديد
  try { if (enabled()) congratsBaseline(); } catch (e) { /* تجاهل: يُعاد عند أول تهنئة */ }

  return { open, close, status, hasNews, enabled, congratulate, ICON, get isOpen() { return !!(dlg && dlg.open); } };
})();
