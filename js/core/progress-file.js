/**
 * ملف التقدّم — نقل تقدّم الطفل بين الأجهزة بملف JSON منقّى وبإصدار محدد.
 *
 *   build()            → نص الملف (بيانات التعلّم فقط: لا تسجيلات، لا اسم، لا ملاحظات المعلّمة)
 *   validate(text)     → { ok, data, exportedAt, ignored } أو { ok:false, reason, message }
 *                        لا يلمس التخزين أبدًا؛ يبني نسخة نظيفة جديدة من الحقول المعروفة فقط
 *   summarize(data)    → ملخص: الحروف المكتملة، الحروف قيد التعلّم ومراحلها، آخر نشاط
 *   compare(cur, inc)  → ما سيُضاف وما سيُفقد وما يتغيّر، وأيّهما أحدث
 *
 * أي حقل معروف بنوع خاطئ يرفض الملف كله؛ الحقول غير المعروفة تُتجاهل (وتُعدّ في ignored).
 * استثناء: سجل عالم المغامر (adventure) اختياري؛ إن كان تالفًا يُتجاهل وحده ولا يُرفض التقدّم.
 */
Kanaan.ProgressFile = (function () {
  const FORMAT = 'kanaan-station-progress';
  // الإصدار ٢: يضيف أرشيف الجولات (history) ورقم الجولة. ملفات الإصدار ١ تُقبل كما هي (بلا أرشيف).
  const VERSION = 2;
  const MAX_BYTES = 1024 * 1024;   // الحدّ نفسه في الواجهة (panels.js تقرأه من هنا)
  const MIN_T = Date.UTC(2024, 0, 1), MAX_T = Date.UTC(2100, 0, 1);

  /* ---------- أنواع الحقول ---------- */
  const T = {
    n: (v) => Number.isInteger(v) && v >= 0 && v <= 100000,
    b: (v) => typeof v === 'boolean',
    bn: (v) => v === null || typeof v === 'boolean',
    t: (v) => Number.isFinite(v) && v >= MIN_T && v <= MAX_T,
    tn: (v) => v === null || (Number.isFinite(v) && v >= MIN_T && v <= MAX_T),
    iso: (v) => v === null || (typeof v === 'string' && v.length <= 40 && !isNaN(Date.parse(v)) && Date.parse(v) >= MIN_T && Date.parse(v) <= MAX_T),
    f01: (v) => Number.isFinite(v) && v >= 0 && v <= 1,
    s40: (v) => typeof v === 'string' && v.length <= 40,
    s4: (v) => typeof v === 'string' && v.length <= 4,
    oneOf: (...xs) => (v) => xs.includes(v),
    listOf: (check, max = 500) => (v) => Array.isArray(v) && v.length <= max && v.every(check)
  };
  const POS = T.oneOf('start', 'middle', 'end');
  const BASE = { attempts: T.n, success: T.b, firstTry: T.bn };
  const WRITING_LEVEL = { pass: T.b, coverage: T.f01, precision: T.f01 };
  const ACTIVITIES = {
    listened: { ...BASE, times: T.n },
    discrimination: { ...BASE },
    revealed: { ...BASE, tries: T.n },
    pronunciation: {
      ...BASE, completed: T.b, mode: T.oneOf('mic', 'self-report'), recordedAt: T.t,
      levels: T.listOf(T.oneOf('recorded', 'silent', 'self-report')), self: T.listOf(T.oneOf('yes', 'retry'))
    },
    wordBuilding: { ...BASE },
    writing: { ...BASE, completed: T.b, mode: T.oneOf('paper'), levels: 'writingLevels' },
    forms: { ...BASE, pos: POS, word: T.s40, tries: T.n },
    meaning: { ...BASE, seen: T.b, position: POS },
    transfer: { ...BASE, channelsHeard: T.n },
    review: { ...BASE, letter: T.s4 }
  };
  const EPISODE = { startedAt: T.iso, completedAt: T.iso, runs: T.n, everCompleted: T.b, run: T.n, opened: T.b };
  const STAGES = T.oneOf('listen', 'discriminate', 'discover', 'speak', 'build', 'write', 'apply');
  const RUN = {
    run: T.n, startedAt: T.iso, endedAt: T.iso, completedAt: T.iso,
    status: T.oneOf('completed', 'incomplete'), stages: T.listOf(STAGES, 7)
  };

  class Invalid extends Error { constructor(reason, message) { super(message); this.reason = reason; } }
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  /** يأخذ الحقول المعروفة فقط بعد التحقق من نوعها */
  function pick(src, spec, where, ignored) {
    if (!isObj(src)) throw new Invalid('shape', `بيانات غير سليمة في ${where}`);
    const out = {};
    for (const [k, v] of Object.entries(src)) {
      const check = spec[k];
      if (!check) { ignored.n++; continue; }
      if (check === 'writingLevels') {
        if (!isObj(v)) throw new Invalid('type', `بيانات غير سليمة في ${where}.${k}`);
        out[k] = {};
        for (const [lk, lv] of Object.entries(v)) {
          if (!['trace', 'complete', 'free'].includes(lk)) { ignored.n++; continue; }
          out[k][lk] = pick(lv, WRITING_LEVEL, `${where}.${k}.${lk}`, ignored);
        }
        continue;
      }
      if (!check(v)) throw new Invalid('type', `قيمة غير صالحة في ${where}.${k}`);
      out[k] = Array.isArray(v) ? v.slice() : v;
    }
    return out;
  }

  /* ---------- بصمة لكشف التلف (ليست حماية من التلاعب) ---------- */
  function fnv1a(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'fnv1a:' + h.toString(16).padStart(8, '0');
  }

  const knownIds = () => new Set(Kanaan.Episodes.list().map((e) => e.id));
  const knownScreens = () => new Set(Kanaan.Episodes.list().flatMap((e) => e.flow).concat(['mission', 'review']));
  const appVersion = () => {
    const l = document.querySelector('link[href*="station.css"]');
    const m = l && l.getAttribute('href').match(/v=(\d+)/);
    return m ? m[1] : null;
  };

  /* ---------- التصدير ---------- */
  function build() {
    const data = Kanaan.Progress.snapshot();
    // التصدير نفسه يمرّ بالتحقق: لا نُخرج ملفًا لا نستطيع استيراده
    const clean = sanitize(data, { n: 0 });
    const body = JSON.stringify(clean);
    const file = {
      format: FORMAT, formatVersion: VERSION, exportedAt: new Date().toISOString(), app: appVersion(),
      note: 'تقدّم الطفل في محطة كنعان للحروف. لا يحتوي على تسجيلات صوتية ولا اسم الطفل.',
      checksum: fnv1a(body), data: clean
    };
    return JSON.stringify(file, null, 1);
  }
  function fileName(d = new Date()) {
    const p = (x) => String(x).padStart(2, '0');
    return `kanaan-progress-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  }

  /* ---------- التحقق ---------- */
  function sanitize(data, ignored) {
    if (!isObj(data)) throw new Invalid('shape', 'لا توجد بيانات تقدّم في الملف.');
    if (!isObj(data.episodes)) throw new Invalid('shape', 'الملف لا يحتوي على سجل الحروف.');
    const ids = knownIds();
    const checkId = (id) => { if (!ids.has(id)) throw new Invalid('unknown-letter', 'الملف يحتوي على حرف غير موجود في هذه النسخة من المحطة.'); };
    const out = { episodes: {}, resume: {}, missions: {}, reviewedAt: {}, reviews: {}, recordings: {} };

    const sanActs = (acts, where) => {
      if (acts === undefined) return {};
      if (!isObj(acts)) throw new Invalid('shape', `بيانات غير سليمة في أنشطة ${where}`);
      const res = {};
      for (const [name, a] of Object.entries(acts)) {
        if (!ACTIVITIES[name]) { ignored.n++; continue; }
        // نفس الشكل الذي ينشئه التطبيق لأي نشاط (attempts/success/firstTry موجودة دائمًا)
        res[name] = { attempts: 0, success: false, firstTry: null, ...pick(a, ACTIVITIES[name], `${where}.${name}`, ignored) };
      }
      return res;
    };
    for (const [id, ep] of Object.entries(data.episodes)) {
      checkId(id);
      const e = pick(ep, { ...EPISODE, activities: () => true, pending: () => true, history: () => true }, `episodes.${id}`, ignored);
      e.activities = sanActs(ep.activities, id);
      if (ep.pending !== undefined) e.pending = sanActs(ep.pending, `${id}.pending`);
      const hist = ep.history === undefined ? [] : ep.history;
      if (!Array.isArray(hist) || hist.length > 5000) throw new Invalid('shape', `أرشيف جولات غير سليم في ${id}`);
      e.history = hist.map((h, i) => {
        const r = pick(h, { ...RUN, activities: () => true }, `${id}.history.${i}`, ignored);
        r.activities = sanActs(h.activities, `${id}.history.${i}`);
        return r;
      });
      out.episodes[id] = { startedAt: null, completedAt: null, runs: 0, ...e };
      if (!Number.isInteger(out.episodes[id].run)) out.episodes[id].run = out.episodes[id].runs;
    }
    const screens = knownScreens();
    const section = (name, fn) => {
      const v = data[name];
      if (v === undefined) return;
      if (!isObj(v)) throw new Invalid('shape', `بيانات غير سليمة في ${name}`);
      for (const [id, x] of Object.entries(v)) { checkId(id); out[name][id] = fn(x, id); }
    };
    section('resume', (x, id) => { if (typeof x !== 'string' || !screens.has(x)) throw new Invalid('type', `موضع متابعة غير صالح في ${id}`); return x; });
    section('missions', (x, id) => pick(x, { assignedAt: T.t, reportedAt: T.tn, found: T.bn }, `missions.${id}`, ignored));
    section('reviewedAt', (x, id) => { if (!T.t(x)) throw new Invalid('type', `تاريخ مراجعة غير صالح في ${id}`); return x; });
    // مراجعة المعلّمة: الحكم وتاريخه فقط؛ الملاحظة النصية لا تُنقل في هذا الإصدار
    section('reviews', (x, id) => pick(x, { verdict: T.oneOf('ok', 'practice', null), at: T.t }, `reviews.${id}`, { n: 0 }));
    // الإصدار ٢: بيانات تسجيلات النطق وأحكام المعلّم عليها (الصوت نفسه لا يُنقل)
    const recordings = data.recordings === undefined ? {} : data.recordings;
    if (!isObj(recordings)) throw new Invalid('shape', 'بيانات غير سليمة في recordings');
    for (const [id, list] of Object.entries(recordings)) {
      checkId(id);
      if (!Array.isArray(list) || list.length > 5000) throw new Invalid('shape', `بيانات تسجيلات غير سليمة في ${id}`);
      out.recordings[id] = list.map((r, i) => {
        const x = pick(r, {
          id: T.s40, key: (v) => v === null || (typeof v === 'string' && v.length <= 80 && v.startsWith(`voice:${id}`)),
          run: (v) => v === null || T.n(v), attempt: (v) => v === null || T.n(v), at: T.tn, removedAt: T.tn,
          self: T.oneOf('yes', 'retry', null), audio: T.oneOf('here', 'removed', 'none'), legacy: T.b, review: () => true
        }, `recordings.${id}.${i}`, ignored);
        x.review = r.review == null ? null : pick(r.review, { verdict: T.oneOf('ok', 'practice', null), at: T.t, note: () => true }, `recordings.${id}.${i}.review`, { n: 0 });
        if (x.review) delete x.review.note;   // الملاحظة النصية لا تُنقل
        return x;
      });
    }
    // عالم المغامر (اختياري): ما رآه الطفل وما جمعه من كنوز. حرف غير معروف في القوائم يُتجاهل ولا يرفض الملف
    // (هذا الجزء وحده: إن كان تالفًا يُتجاهل، ويبقى تقدّم التعلّم مقبولًا)
    if (data.adventure !== undefined) try {
      const ids10 = T.listOf((v) => typeof v === 'string' && v.length <= 20, 50);
      const a = pick(data.adventure, { seen: T.b, finaleSeen: T.b, announced: ids10, collected: ids10, congratulated: ids10 }, 'adventure', ignored);
      for (const k of ['announced', 'collected', 'congratulated']) {
        if (k === 'congratulated' && a[k] === undefined) continue;   // ملف أقدم: يُضبط على الجهاز عند التحميل
        const list = a[k] || [];
        a[k] = [...new Set(list.filter((id) => ids.has(id)))];
        ignored.n += list.length - a[k].length;
      }
      out.adventure = { seen: !!a.seen, announced: a.announced, collected: a.collected, finaleSeen: !!a.finaleSeen };
      if (a.congratulated) out.adventure.congratulated = a.congratulated;
    } catch (e) { if (!(e instanceof Invalid)) throw e; ignored.n++; }
    for (const id of Object.keys(out.missions)) if (out.missions[id].assignedAt === undefined) throw new Invalid('type', `مهمة بلا تاريخ في ${id}`);
    for (const k of Object.keys(data)) if (!(k in out)) ignored.n++;
    return out;
  }

  function validate(text) {
    try {
      if (typeof text !== 'string' || !text.trim()) throw new Invalid('empty', 'الملف فارغ.');
      if (text.length > MAX_BYTES) throw new Invalid('too-big', 'الملف أكبر من أن يكون ملف تقدّم لمحطة كنعان.');
      let f;
      try { f = JSON.parse(text); } catch (e) { throw new Invalid('not-json', 'هذا ليس ملف تقدّم صالحًا (تعذّرت قراءته).'); }
      if (!isObj(f) || f.format !== FORMAT) throw new Invalid('format', 'هذا الملف ليس ملف تقدّم لمحطة كنعان.');
      if (!Number.isInteger(f.formatVersion)) throw new Invalid('format', 'إصدار الملف غير معروف.');
      if (f.formatVersion > VERSION) throw new Invalid('newer', 'هذا الملف من نسخة أحدث من المحطة. حدّث الصفحة ثم حاول مرة أخرى.');
      if (f.formatVersion < 1) throw new Invalid('format', 'إصدار الملف غير مدعوم.');
      if (typeof f.checksum !== 'string' || !isObj(f.data) || fnv1a(JSON.stringify(f.data)) !== f.checksum) {
        throw new Invalid('checksum', 'الملف تالف أو عُدِّل بعد حفظه، ولا يمكن استعادته.');
      }
      if (!T.iso(f.exportedAt) || f.exportedAt === null) throw new Invalid('type', 'تاريخ حفظ الملف غير صالح.');
      const ignored = { n: 0 };
      const data = sanitize(f.data, ignored);
      return { ok: true, data, exportedAt: f.exportedAt, ignored: ignored.n };
    } catch (e) {
      if (e instanceof Invalid) return { ok: false, reason: e.reason, message: e.message };
      return { ok: false, reason: 'error', message: 'تعذّر فحص الملف.' };
    }
  }

  /* ---------- الملخص والمقارنة ---------- */
  function lastActivity(d) {
    let t = 0;
    const iso = (v) => { const x = v ? Date.parse(v) : 0; if (x > t) t = x; };
    const num = (v) => { if (Number.isFinite(v) && v > t) t = v; };
    Object.values(d.episodes || {}).forEach((e) => {
      iso(e.startedAt); iso(e.completedAt);
      Object.values(e.activities || {}).forEach((a) => num(a.recordedAt));
    });
    Object.values(d.missions || {}).forEach((m) => { num(m.assignedAt); num(m.reportedAt); });
    Object.values(d.reviewedAt || {}).forEach(num);
    Object.values(d.reviews || {}).forEach((r) => num(r.at));
    Object.values(d.recordings || {}).forEach((l) => (l || []).forEach((r) => { num(r.at); num(r.review && r.review.at); }));
    return t || null;
  }

  function summarize(d) {
    const eps = Kanaan.Episodes.list();
    const done = [], learning = [];
    let archived = 0;
    Object.values(d.episodes || {}).forEach((e) => { archived += (e.history || []).length; });
    eps.forEach((ep) => {
      const e = (d.episodes || {})[ep.id];
      if (!e) return;
      const stages = Kanaan.Progress.stagesFrom(e.activities).length;
      if (e.everCompleted) done.push(ep.id);
      if (!e.completedAt && (stages > 0 || (d.resume || {})[ep.id])) learning.push({ id: ep.id, letter: ep.letter, stages });
    });
    const groups = Kanaan.Curriculum.groups.filter((g) => g.letters.length && g.letters.every((id) => done.includes(id))).map((g) => g.id);
    return { done, letters: done.map((id) => Kanaan.Episodes.get(id).letter), learning, groups, last: lastActivity(d), archived };
  }

  function compare(cur, inc) {
    const a = summarize(cur), b = summarize(inc);
    const letter = (id) => Kanaan.Episodes.get(id).letter;
    const gained = b.done.filter((id) => !a.done.includes(id)).map(letter);
    const lost = a.done.filter((id) => !b.done.includes(id)).map(letter);
    const stageChanges = [];
    Kanaan.Episodes.list().forEach((ep) => {
      const sa = Kanaan.Progress.stagesFrom((cur.episodes[ep.id] || {}).activities).length;
      const sb = Kanaan.Progress.stagesFrom((inc.episodes[ep.id] || {}).activities).length;
      if (sa !== sb) stageChanges.push({ letter: ep.letter, from: sa, to: sb });
    });
    let relation = 'same';
    if (gained.length && !lost.length) relation = 'more';
    else if (lost.length && !gained.length) relation = 'fewer';
    else if (gained.length && lost.length) relation = 'mixed';
    else if (stageChanges.length) relation = 'different';
    const older = a.last && b.last ? b.last < a.last : false;
    return { current: a, incoming: b, gained, lost, stageChanges, relation, older };
  }

  return { FORMAT, VERSION, MAX_BYTES, build, fileName, validate, summarize, compare, fnv1a };
})();
