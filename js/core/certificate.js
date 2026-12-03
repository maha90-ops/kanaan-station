/**
 * 🎓 شهادة مذيع محطة كنعان — تظهر حين تكتمل رسالة مجموعة (كل حروفها عادت).
 * لماذا؟ تغلق القصة («الرسالة الغامضة» اكتملت)، وتخرج بالتعلم من الشاشة إلى البيت.
 * احتفال بالإنجاز فقط: لا علامات ولا تقييم نطق.
 * تُرسم على canvas بدقة طباعة، ثم: اطبع / احفظ صورة. الاسم يُكتب ويُحفظ على هذا الجهاز فقط.
 */
Kanaan.Certificate = (function () {
  const W = 1600, H = 1131; // A4 أفقي
  const C = { bg: '#FFFDF8', ink: '#2B2118', soft: '#5E4D3D', studio: '#1F4E35', amber: '#F5A623', amberDeep: '#9A5B00', red: '#A3161E', line: '#E2D2B4' };
  const FONT = '"Baloo Bhaijaan 2", Tahoma, sans-serif';
  const NASKH = '"Noto Naskh Arabic", "Amiri", serif';

  const done = (g) => g.letters.length > 0 && g.letters.every((id) => Kanaan.Progress.isDone(id));
  const completedGroups = () => Kanaan.Curriculum.groups.filter(done);

  const loadImg = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  function tatreezSrc() {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--tatreez-band').trim();
    const m = v.match(/^url\(\s*"(.*)"\s*\)$/s) || v.match(/^url\(\s*(.*?)\s*\)$/s);
    return m ? m[1].replace(/\\"/g, '"') : null;
  }

  function credits() {
    const lines = [...document.querySelectorAll('#site-credit .credit-line')].map((p) => p.textContent.replace('✦', '').replace(/\s+/g, ' ').trim());
    return lines.join('   ·   ');
  }

  /** نص عربي من مقاطع ملوّنة، من اليمين، مع لفّ الأسطر */
  function richLines(ctx, tokens, maxW) {
    const lines = [[]]; let w = 0;
    const space = ctx.measureText(' ').width;
    tokens.forEach((t) => {
      const tw = t.parts.reduce((s, p) => s + ctx.measureText(p.text).width, 0);
      if (w + tw > maxW && lines[lines.length - 1].length) { lines.push([]); w = 0; }
      lines[lines.length - 1].push({ ...t, w: tw });
      w += tw + space;
    });
    return lines.map((l) => ({ tokens: l, w: l.reduce((s, t) => s + t.w, 0) + space * (l.length - 1) }));
  }
  function drawRich(ctx, line, cx, y) {
    const space = ctx.measureText(' ').width;
    let x = cx + line.w / 2; // نبدأ من اليمين
    ctx.textAlign = 'right';
    line.tokens.forEach((t) => {
      t.parts.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, x, y);
        x -= ctx.measureText(p.text).width;
      });
      x -= space;
    });
  }

  async function draw(canvas, { group, name, girl }) {
    await Promise.all([
      document.fonts.load(`800 80px ${FONT}`), document.fonts.load(`600 40px ${FONT}`), document.fonts.load(`700 120px ${NASKH}`)
    ].map((p) => p.catch(() => {})));
    const [plate, head, mouth, hand, band] = await Promise.all([
      loadImg('assets/scene/plate.webp'), loadImg('assets/scene/head.webp'), loadImg('assets/scene/mouth.webp'), loadImg('assets/scene/hand.webp'), loadImg(tatreezSrc())
    ]);
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.direction = 'rtl';
    ctx.textBaseline = 'alphabetic';

    // الورقة والإطار
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    if (band) {
      const pat = ctx.createPattern(band, 'repeat');
      ctx.save(); ctx.scale(2, 2); ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W / 2, 14); ctx.fillRect(0, H / 2 - 14, W / 2, 14);
      ctx.restore();
    }
    ctx.strokeStyle = C.studio; ctx.lineWidth = 6; ctx.strokeRect(40, 58, W - 80, H - 116);
    ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.strokeRect(54, 72, W - 108, H - 144);

    const cx = W / 2;
    ctx.textAlign = 'center';
    // الترويسة
    ctx.fillStyle = C.soft; ctx.font = `600 34px ${FONT}`;
    ctx.fillText('محطة كنعان للحروف', cx, 140);
    ctx.fillStyle = C.studio; ctx.font = `800 78px ${FONT}`;
    ctx.fillText(girl ? 'شهادة مذيعة في محطة كنعان' : 'شهادة مذيع في محطة كنعان', cx, 228);
    ctx.fillStyle = C.red; ctx.font = `700 26px ${FONT}`;
    ctx.fillText('✦   ✦   ✦', cx, 290);

    ctx.fillStyle = C.ink; ctx.font = `600 38px ${FONT}`;
    ctx.fillText('تُمنح هذه الشهادة إلى', cx, 346);
    // الاسم
    ctx.font = `800 70px ${FONT}`;
    if (name) { ctx.fillStyle = C.amberDeep; ctx.fillText(name, cx, 426); }
    ctx.strokeStyle = C.line; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 330, 450); ctx.lineTo(cx + 330, 450); ctx.stroke();

    const eps = group.letters.map((id) => Kanaan.Episodes.get(id)).filter(Boolean);
    ctx.fillStyle = C.ink; ctx.font = `600 36px ${FONT}`;
    ctx.fillText(girl ? 'لأنّها اكتشفت حروف الرسالة الغامضة بأذنها، وأعادتها إلى مكانها:' : 'لأنّه اكتشف حروف الرسالة الغامضة بأذنه، وأعادها إلى مكانها:', cx, 510);

    // الحروف المكتشفة: بلاطات
    const n = eps.length, tile = Math.min(96, (W - 520) / n - 16), gap = 16, TY = 538;
    const rowW = n * tile + (n - 1) * gap;
    let tx = cx + rowW / 2 - tile;
    ctx.font = `700 ${Math.round(tile * 0.62)}px ${NASKH}`;
    eps.forEach((ep) => {
      ctx.fillStyle = '#FFF0D2'; ctx.strokeStyle = C.amber; ctx.lineWidth = 4;
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(tx, TY, tile, tile, 18); else ctx.rect(tx, TY, tile, tile); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.studio; ctx.textAlign = 'center';
      ctx.fillText(ep.letter, tx + tile / 2, TY + tile * 0.72);
      tx -= tile + gap;
    });

    // الرسالة كاملة، والحرف الأول من كل كلمة بالأحمر
    const M = group.message;
    const y0 = TY + tile + 56;
    ctx.fillStyle = C.soft; ctx.font = `600 30px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(`«${M.title}»`, cx, y0);
    const toks = [];
    M.parts.forEach((p) => {
      if (typeof p === 'string') {
        p.split(/\s+/).filter(Boolean).forEach((s) => toks.push({ parts: [{ text: s, color: C.ink }] }));
      } else {
        const m = p.word.match(/^(.[ً-ْ]*)(.*)$/u);
        const last = toks[toks.length - 1];
        // «وَ» ملتصقة بالكلمة التالية
        const lead = last && /^وَ?$/.test(last.parts.map((x) => x.text).join('')) ? toks.pop().parts : [];
        toks.push({ parts: [...lead, { text: m[1] + '‍', color: C.red }, { text: '‍' + m[2], color: C.ink }] });
      }
    });
    // الفواصل تلتصق بما قبلها
    for (let i = toks.length - 1; i > 0; i--) {
      const t = toks[i].parts.map((x) => x.text).join('');
      if (/^[،.:]+$/.test(t)) { toks[i - 1].parts.push(...toks[i].parts); toks.splice(i, 1); }
    }
    ctx.font = `700 42px ${NASKH}`;
    const lines = richLines(ctx, toks, 980);
    lines.forEach((l, i) => drawRich(ctx, l, cx, y0 + 58 + i * 60));

    // كنعان (يسار) والتاريخ والتوقيع (يمين)
    const base = H - 120;
    if (plate && head) {
      // صورة كنعان كما في الاستوديو بالصفحة الرئيسية: على مكتبه مع الميكروفون وكوب فلسطين
      const crop = { x: 140, y: 228, w: 530, h: 500 };
      const bw = 236, bh = Math.round(bw * crop.h / crop.w), bx = 84, by = base - bh + 6, k = bw / crop.w;
      ctx.save();
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 26); else ctx.rect(bx, by, bw, bh); ctx.clip();
      ctx.translate(bx - crop.x * k, by - crop.y * k); ctx.scale(k, k);
      ctx.drawImage(plate, 0, 0);
      const HD = Kanaan.Puppet.HEAD, MO = Kanaan.Puppet.MOUTH, HA = Kanaan.Puppet.HAND;
      if (hand && HA) ctx.drawImage(hand, HA.x, HA.y, HA.w, HA.h);
      ctx.drawImage(head, HD.x, HD.y, HD.w, HD.h);
      if (mouth && MO) ctx.drawImage(mouth, MO.x, MO.y, MO.w, MO.h);
      ctx.restore();
      ctx.strokeStyle = C.amber; ctx.lineWidth = 8;
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 26); else ctx.rect(bx, by, bw, bh); ctx.stroke();
      ctx.fillStyle = C.soft; ctx.font = `600 24px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('كنعان، مذيع المحطة', bx + bw / 2, by + bh + 34);
    }
    const d = new Date();
    const date = Kanaan.UI.digits(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`);
    ctx.textAlign = 'right'; ctx.fillStyle = C.ink; ctx.font = `600 30px ${FONT}`;
    ctx.fillText(`التاريخ: ${date}`, W - 130, base - 130);
    ctx.fillText('توقيع المعلّم / وليّ الأمر:', W - 130, base - 66);
    ctx.strokeStyle = C.soft; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.moveTo(W - 450, base - 62); ctx.lineTo(W - 720, base - 62); ctx.stroke(); ctx.setLineDash([]);

    // الاعتماد الأكاديمي
    ctx.textAlign = 'center'; ctx.fillStyle = C.soft; ctx.font = `600 22px ${FONT}`;
    ctx.fillText(credits(), cx, H - 92);
    return canvas;
  }

  /** نافذة الشهادة: الاسم + ولد/بنت + معاينة + اطبع / احفظ */
  function open(groupId) {
    const { el, button } = Kanaan.UI;
    const done = completedGroups();
    const group = done.find((g) => g.id === groupId) || done[done.length - 1];
    if (!group) return;
    const P = Kanaan.Progress;
    const canvas = el('canvas.cert-canvas', { width: W, height: H, role: 'img', 'aria-label': 'شهادة مذيع محطة كنعان' });
    const nameIn = el('input.cert-name', { type: 'text', maxlength: 40, placeholder: 'اسم الطفل', value: P.setting('childName', '') || '', 'aria-label': 'اسم الطفل' });
    let girl = !!P.setting('childGirl', false);
    const boyBtn = el('button.cert-gender', { type: 'button' }, 'ولد');
    const girlBtn = el('button.cert-gender', { type: 'button' }, 'بنت');
    const paintG = () => { boyBtn.setAttribute('aria-pressed', String(!girl)); girlBtn.setAttribute('aria-pressed', String(girl)); };
    let t = 0;
    const redraw = () => draw(canvas, { group, name: nameIn.value.trim(), girl });
    nameIn.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { P.setSetting('childName', nameIn.value.trim()); redraw(); }, 250); });
    boyBtn.onclick = () => { girl = false; P.setSetting('childGirl', false); paintG(); redraw(); };
    girlBtn.onclick = () => { girl = true; P.setSetting('childGirl', true); paintG(); redraw(); };
    paintG();

    // اسم ملف لاتيني: بعض المتصفحات تتجاهل الأسماء العربية في التنزيل
    const fileName = () => `kanaan-certificate-${group.id}.png`;
    const saveBtn = button('احفظ صورة', { variant: 'secondary', icon: '⬇', onClick: () => canvas.toBlob((b) => {
      const a = el('a', { href: URL.createObjectURL(b), download: fileName() });
      document.body.append(a); a.click(); a.remove();
    }, 'image/png') });
    const printBtn = button('اطبع', { variant: 'secondary', icon: '🖨', onClick: () => {
      const img = el('img', { src: canvas.toDataURL('image/png'), alt: '' });
      const sheet = el('div.cert-print', null, img);
      document.body.append(sheet);
      document.body.classList.add('printing-cert');
      const done = () => { document.body.classList.remove('printing-cert'); sheet.remove(); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      img.decode().catch(() => {}).then(() => window.print());
    } });

    Kanaan.Panels.open('certificate', '🎓 شهادتي', { actions: [printBtn, saveBtn] },
      el('div.cert-form', null,
        el('label.cert-label', null, 'الاسم:', nameIn),
        el('div.cert-genders', { role: 'group', 'aria-label': 'صيغة الشهادة' }, boyBtn, girlBtn)),
      el('div.cert-wrap', null, canvas),
      el('p.footnote', null, 'الاسم محفوظ على هذا الجهاز فقط.'));
    redraw();
    Kanaan.Sound.say('مبروك! هذه شهادتُك من محطة كنعان للحروف. اطبعها، وشاركها مع أهلك.', { who: 'kanaan', cue: 'common/script.certificate' });
  }

  return { open, completedGroups, isGroupDone: (id) => completedGroups().some((g) => g.id === id), draw };
})();
