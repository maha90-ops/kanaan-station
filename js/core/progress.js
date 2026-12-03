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
  let memory = { version: 1, episodes: {} }; // نسخة في الذاكرة إن تعذر التخزين

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) memory = JSON.parse(raw);
    } catch (e) { /* تخزين غير متاح: نعمل من الذاكرة */ }
    return memory;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch (e) { /* تجاهل */ }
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
    stagesDone(epId) {
      const a = episode(epId).activities;
      const done = [];
      if (a.listened?.success) done.push('listen');
      if (a.discrimination?.success) done.push('discriminate');
      if (a.revealed?.success) done.push('discover');
      if (a.pronunciation?.completed) done.push('speak');
      if (a.wordBuilding?.success) done.push('build');
      if (a.writing?.completed) done.push('write');
      if (a.transfer?.success) done.push('apply');
      return done;
    },

    export: () => JSON.parse(JSON.stringify(memory)),
    reset() { memory = { version: 1, episodes: {} }; save(); if (Kanaan.Archive) Kanaan.Archive.clear(); }
  };
})();
