/**
 * التقييم التكويني — سجل محلي (localStorage) لكل حلقة.
 * لا يُعرض للطفل إلا كمؤشر «رحلتي»؛ التفاصيل للمعلم فقط.
 *
 * episodes[id].activities = {
 *   discrimination: { attempts, success, firstTry }
 *   pronunciation:  { attempts, completed, mode: 'mic'|'self-report', levels: ['recorded'|'silent'],
 *                     recordedAt, self: ['yes'|'retry'] }
 * reviews[id] = { verdict: 'ok'|'practice', note, at }   (مراجعة المعلّم — تبقى بين الجولات)
 *   wordBuilding:   { attempts, success, firstTry }
 *   meaning:        { attempts, success, firstTry }
 *   transfer:       { attempts, success, firstTry, channelsHeard }
 *   listened:       { success, times }        (المرحلة ١)
 *   writing:        { completed, levels: {trace, complete, free}, best }  (المرحلة ٦)
 * }
 */
Kanaan.Progress = (function () {
  const KEY = 'kanaan-station:v1';
  const BACKUP_KEY = 'kanaan-station:backup';   // نسخة التقدّم قبل آخر استعادة من ملف (للتراجع مرة واحدة)
  let memory = { version: 1, episodes: {} }; // نسخة في الذاكرة إن تعذر التخزين
  // بعد الاستعادة أو التراجع: لا حفظ من هذه النسخة القديمة من الصفحة حتى يُعاد تحميلها
  let locked = false;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) memory = JSON.parse(raw);
    } catch (e) { /* تخزين غير متاح: نعمل من الذاكرة */ }
    return memory;
  }
  // استعادة أو تراجع في نافذة أخرى من المحطة (تكتبان النسخة الاحتياطية): تُقفل هذه النافذة عن الحفظ
  // حتى يُعاد تحميلها، وإلا كتبت تقدّمها القديم فوق التقدّم الجديد
  window.addEventListener('storage', (e) => {
    if (e.key !== BACKUP_KEY || locked) return;
    locked = true;
    document.dispatchEvent(new CustomEvent('kanaan:progress-replaced'));
  });
  function save() {
    if (locked) return;
    try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch (e) { /* تجاهل */ }
  }
  const clone = (x) => JSON.parse(JSON.stringify(x));

  /** المراحل السبع المكتملة من سجل أنشطة حلقة (دالة صرفة: تستعملها أيضًا معاينة ملف التقدّم) */
  function stagesFrom(a) {
    a = a || {};
    const done = [];
    if (a.listened?.success) done.push('listen');
    if (a.discrimination?.success) done.push('discriminate');
    if (a.revealed?.success) done.push('discover');
    if (a.pronunciation?.completed) done.push('speak');
    if (a.wordBuilding?.success) done.push('build');
    if (a.writing?.completed) done.push('write');
    if (a.transfer?.success) done.push('apply');
    return done;
  }
  load();

  function episode(id) {
    if (!memory.episodes[id]) {
      memory.episodes[id] = { startedAt: null, completedAt: null, runs: 0, activities: {} };
    }
    return memory.episodes[id];
  }

  function activity(epId, name) {
    const ep = episode(epId);
    if (!ep.activities[name]) ep.activities[name] = { attempts: 0, success: false, firstTry: null };
    return ep.activities[name];
  }

  return {
    /* ---------- إعدادات المعلم (على هذا الجهاز) ---------- */
    setting(key, fallback = null) { return (memory.settings || {})[key] ?? fallback; },
    setSetting(key, value) { memory.settings = memory.settings || {}; memory.settings[key] = value; save(); },

    /* ---------- موضع المتابعة ----------
     * آخر شاشة وصلها الطفل في كل حلقة، محفوظ خارج سجل الأنشطة (فلا يمسحه start).
     * إن خرج الطفل ثم عاد، تبدأ الحلقة من هنا لا من أولها. يُمسح عند إكمال الحلقة. */
    resumeAt(epId) { return (memory.resume || {})[epId] || null; },
    setResume(epId, screenId) {
      memory.resume = memory.resume || {};
      if (memory.resume[epId] === screenId) return;
      memory.resume[epId] = screenId; save();
    },
    clearResume(epId) {
      if (!memory.resume || !(epId in memory.resume)) return;
      delete memory.resume[epId]; save();
    },

    /** بداية جولة جديدة في الحلقة (تصفير المحاولات مع الإبقاء على عدد الجولات) */
    start(epId) {
      const ep = episode(epId);
      ep.runs += 1;
      ep.startedAt = new Date().toISOString();
      ep.completedAt = null;
      ep.activities = {};
      save();
    },

    /** تسجيل محاولة في نشاط اختيار/تركيب */
    attempt(epId, name, success, extra) {
      const a = activity(epId, name);
      a.attempts += 1;
      if (a.firstTry === null) a.firstTry = !!success;
      if (success) a.success = true;
      if (extra) Object.assign(a, extra);
      save();
      return a;
    },

    /** محاولة نطق: هل وصل الصوت فقط — لا حكم على صحة النطق */
    pronunciation(epId, result) {
      const a = activity(epId, 'pronunciation');
      a.attempts += 1;
      a.mode = result.mode;
      a.levels = (a.levels || []).concat(result.level || 'self-report');
      if (result.level !== 'silent') { a.completed = true; a.recordedAt = Date.now(); }
      if (result.metrics) a.lastMetrics = result.metrics;
      save();
      return a;
    },

    /** المقارنة الذاتية: هل نطق الطفل الصوت مثل النموذج؟ ('yes' | 'retry') — رأي الطفل نفسه */
    selfCheck(epId, answer) {
      const a = activity(epId, 'pronunciation');
      a.self = (a.self || []).concat(answer);
      save();
      return a;
    },

    /**
     * مراجعة المعلّم لتسجيل النطق: { verdict: 'ok' | 'practice' | null, note, at }
     * تُحفظ خارج «جولة» الحلقة، فلا تُمسح حين يعيد الطفل الحرف.
     */
    review(epId, data) {
      memory.reviews = memory.reviews || {};
      memory.reviews[epId] = { ...(memory.reviews[epId] || {}), ...data, at: Date.now() };
      save();
      return memory.reviews[epId];
    },
    reviewOf: (epId) => (memory.reviews || {})[epId] || null,

    patch(epId, name, data) { Object.assign(activity(epId, name), data); save(); },

    complete(epId) {
      const ep = episode(epId);
      ep.completedAt = new Date().toISOString();
      ep.everCompleted = true; // لا يُمسح عند إعادة الحلقة
      save();
    },

    isDone(epId) { return !!memory.episodes[epId]?.everCompleted; },

    /* ---- مهمة خارج الشاشة ---- */
    assignMission(epId) {
      memory.missions = memory.missions || {};
      const m = memory.missions[epId];
      if (!m || m.reportedAt) memory.missions[epId] = { assignedAt: Date.now(), reportedAt: null, found: null };
      save();
    },
    /** مهمة تنتظر التقرير: أُعطيت قبل ٢٠ دقيقة على الأقل (أي في جلسة سابقة) */
    pendingMission(currentId, minAgeMs = 20 * 60 * 1000) {
      const ms = memory.missions || {};
      const open = Object.entries(ms)
        .filter(([id, m]) => id !== currentId && !m.reportedAt && Date.now() - m.assignedAt >= minAgeMs)
        .sort((a, b) => b[1].assignedAt - a[1].assignedAt);
      return open.length ? open[0][0] : null;
    },
    reportMission(epId, found) {
      const m = (memory.missions || {})[epId];
      if (m) { m.reportedAt = Date.now(); m.found = found; save(); }
    },

    /* ---- مراجعة متباعدة ---- */
    reviewed(epId) { memory.reviewedAt = memory.reviewedAt || {}; memory.reviewedAt[epId] = Date.now(); save(); },
    /** أقدم حرف مكتمل لم يُراجَع مؤخرًا (عدا المستبعَدين) */
    reviewCandidate(excludeIds) {
      const r = memory.reviewedAt || {};
      const done = Object.keys(memory.episodes).filter((id) => memory.episodes[id].everCompleted && !excludeIds.includes(id));
      done.sort((a, b) => (r[a] || 0) - (r[b] || 0));
      return done[0] || null;
    },

    get(epId) { return episode(epId); },

    /** مراحل رحلة التعلم المكتملة (٧ مراحل) */
    stagesDone(epId) { return stagesFrom(episode(epId).activities); },
    stagesFrom,

    /* ---------- نقل التقدّم بين الأجهزة ----------
     * snapshot: بيانات التعلّم فقط، دون: اسم الطفل وصيغة الشهادة (settings)، وملاحظات المعلّمة النصية،
     * وقياسات الصوت (lastMetrics)، والتسجيلات (ليست هنا أصلًا: في IndexedDB). */
    snapshot() {
      const m = clone(memory);
      Object.values(m.episodes || {}).forEach((e) => {
        if (e.activities && e.activities.pronunciation) delete e.activities.pronunciation.lastMetrics;
      });
      const reviews = {};
      Object.entries(m.reviews || {}).forEach(([id, r]) => { reviews[id] = { verdict: r.verdict ?? null, at: r.at }; });
      return { episodes: m.episodes || {}, resume: m.resume || {}, missions: m.missions || {}, reviewedAt: m.reviewedAt || {}, reviews };
    },

    /**
     * يستبدل التقدّم ببيانات نظيفة (تحقّق منها Kanaan.ProgressFile مسبقًا).
     * يحفظ أولًا نسخة كاملة من التقدّم الحالي للتراجع؛ إن تعذّر حفظها لا يتغيّر شيء.
     * تبقى إعدادات الجهاز (نقطة الاستراحة)، ويُمسح اسم الطفل وصيغة الشهادة لأنهما يخصّان الطفل السابق
     * (محفوظان في النسخة الاحتياطية). بعدها تُقفل الصفحة عن الحفظ حتى يُعاد تحميلها.
     */
    restore(clean, info = {}) {
      if (locked) return { ok: false, reason: 'locked' };
      const backup = { format: 'kanaan-station-backup', savedAt: Date.now(), fileExportedAt: info.exportedAt || null, data: clone(memory) };
      const next = {
        version: 1,
        episodes: clone(clean.episodes || {}), resume: clone(clean.resume || {}), missions: clone(clean.missions || {}),
        reviewedAt: clone(clean.reviewedAt || {}), reviews: clone(clean.reviews || {})
      };
      const rest = memory.settings && memory.settings.rest;
      if (rest != null) next.settings = { rest };
      let prevBackup = null;
      try { prevBackup = localStorage.getItem(BACKUP_KEY); } catch (e) { return { ok: false, reason: 'storage' }; }
      try {
        localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
        if (localStorage.getItem(BACKUP_KEY) !== JSON.stringify(backup)) throw new Error('backup');
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch (e) {
        // تعذّر الحفظ: التقدّم لم يُلمس (setItem ذرّية)، ونعيد النسخة الاحتياطية السابقة كما كانت
        try {
          if (prevBackup === null) localStorage.removeItem(BACKUP_KEY);
          else localStorage.setItem(BACKUP_KEY, prevBackup);
        } catch (e2) { /* تجاهل */ }
        return { ok: false, reason: 'storage' };
      }
      memory = next;
      locked = true;
      return { ok: true };
    },

    /** النسخة الاحتياطية من آخر استعادة (إن وُجدت): { savedAt, fileExportedAt, summary } */
    backupInfo() {
      try {
        const b = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
        if (!b || b.format !== 'kanaan-station-backup' || !b.data || typeof b.data.episodes !== 'object') return null;
        const done = Object.keys(b.data.episodes).filter((id) => b.data.episodes[id] && b.data.episodes[id].everCompleted);
        return { savedAt: b.savedAt, fileExportedAt: b.fileExportedAt, doneIds: done };
      } catch (e) { return null; }
    },

    /**
     * يتراجع عن آخر استعادة: يعيد التقدّم كاملًا كما كان (المراحل والمحاولات والمهام والمراجعات والإعدادات)،
     * ثم يحذف النسخة الاحتياطية، فلا يمكن التراجع مرتين عن النسخة نفسها.
     */
    undoRestore() {
      if (locked) return { ok: false, reason: 'locked' };
      let b = null;
      try { b = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'); } catch (e) { b = null; }
      if (!b || b.format !== 'kanaan-station-backup' || !b.data || typeof b.data.episodes !== 'object') return { ok: false, reason: 'no-backup' };
      try {
        localStorage.setItem(KEY, JSON.stringify(b.data));
        localStorage.removeItem(BACKUP_KEY);
      } catch (e) { return { ok: false, reason: 'storage' }; }
      memory = b.data;
      locked = true;
      return { ok: true };
    },
    isLocked: () => locked,

    export: () => JSON.parse(JSON.stringify(memory)),
    reset() { memory = { version: 1, episodes: {} }; save(); if (Kanaan.Archive) Kanaan.Archive.clear(); }
  };
})();
