/**
 * التقييم التكويني — سجل محلي (localStorage) لكل حلقة.
 * لا يُعرض للطفل إلا كمؤشر «رحلتي»؛ التفاصيل للمعلم فقط.
 *
 * episodes[id].activities = {
 *   discrimination: { attempts, success, firstTry }
 *   pronunciation:  { attempts, completed, mode: 'mic'|'self-report', levels: ['recorded'|'silent'],
 *                     recordedAt, self: ['yes'|'retry'] }
 * reviews[id] = { verdict: 'ok'|'practice', note, at }   (قديم: مراجعة على مستوى الحرف؛ صارت داخل كل تسجيل)
 * recordings[id] = [ { id, key, run, attempt, at, self, review: {verdict, note, at}|null, audio: 'here'|'removed'|'none', removedAt } ]
 *   بيانات كل تسجيل نطق. يُحفظ صوت آخر تسجيلين فقط؛ الأقدم يُحذف صوته وتبقى بياناته وحكم المعلّم عليه.
 *   wordBuilding:   { attempts, success, firstTry }
 *   meaning:        { attempts, success, firstTry }
 *   transfer:       { attempts, success, firstTry, channelsHeard }
 *   listened:       { success, times }        (المرحلة ١)
 *   writing:        { completed, levels: {trace, complete, free}, best }  (المرحلة ٦)
 * }
 *
 * الجولات (الإصدار ٢ من التخزين):
 *   activities هي الجولة الحالية، أو آخر جولة إن لم تبدأ جولة جديدة بعد.
 *   فتح الحرف لا يمحو شيئًا: يضع opened فقط. أول تفاعل فعلي (محاولة، تسجيل، بدء الكتابة)
 *   ينقل الجولة السابقة كاملة إلى history ثم يبدأ جولة جديدة رقمها run.
 *   الاستماع وحده لا يبدأ جولة: يُحفظ في pending ويُضمّ إلى الجولة الجديدة حين تبدأ.
 *   history لا يُحذف منه شيء أبدًا.
 */
Kanaan.Progress = (function () {
  const KEY = 'kanaan-station:v1';
  const BACKUP_KEY = 'kanaan-station:backup';   // نسخة التقدّم قبل آخر استعادة من ملف (للتراجع مرة واحدة)
  let memory = { version: 2, episodes: {} }; // نسخة في الذاكرة إن تعذر التخزين
  // بعد الاستعادة أو التراجع: لا حفظ من هذه النسخة القديمة من الصفحة حتى يُعاد تحميلها
  let locked = false;

  const MIGRATE_BACKUP_KEY = 'kanaan-station:pre-v2';  // نسخة التقدّم كما كان قبل ترحيله إلى الإصدار ٢ (لا تُحذف)
  let storageError = null;                               // آخر فشل في الحفظ (امتلاء المساحة مثلًا): يُعرض للمعلّم

  /** ترحيل إلى الإصدار ٢: يضيف رقم الجولة وأرشيفًا فارغًا، دون حذف أو تغيير أي بيانات قائمة */
  function migrate(m) {
    if (!m || typeof m !== 'object') return m;
    m.episodes = m.episodes || {};
    Object.values(m.episodes).forEach((e) => {
      if (!e || typeof e !== 'object') return;
      if (!Array.isArray(e.history)) e.history = [];
      if (!Number.isInteger(e.run)) e.run = e.runs || 0;
    });
    // عالم المغامر: كان في الإعدادات (لا تُنقل)، صار سجلًّا مستقلًّا يُنقل مع التقدّم
    if (m.settings && m.settings.adventure && !m.adventure) m.adventure = m.settings.adventure;
    if (m.settings) delete m.settings.adventure;
    m.version = 2;
    return m;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        memory = JSON.parse(raw);
        if (memory.version !== 2) {
          // نسخة احتياطية مرة واحدة قبل الترحيل، ثم الترحيل
          try { if (localStorage.getItem(MIGRATE_BACKUP_KEY) === null) localStorage.setItem(MIGRATE_BACKUP_KEY, raw); } catch (e) { /* تجاهل */ }
          migrate(memory);
          save();
        } else if (memory.settings && memory.settings.adventure) { migrate(memory); save(); }   // نقل سجل المغامرة من الإعدادات
      } else memory = { version: 2, episodes: {} };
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
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
      if (storageError) { storageError = null; document.dispatchEvent(new CustomEvent('kanaan:storage', { detail: { ok: true } })); }
    } catch (e) {
      // لا نتجاهل الفشل بصمت: يُبلَّغ المعلّم (لوحة التقدّم ودليل المعلّم)
      storageError = { at: Date.now(), name: e && e.name };
      document.dispatchEvent(new CustomEvent('kanaan:storage', { detail: { ok: false, name: e && e.name } }));
    }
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
      memory.episodes[id] = { startedAt: null, completedAt: null, runs: 0, run: 0, activities: {}, history: [] };
    }
    const e = memory.episodes[id];
    if (!Array.isArray(e.history)) e.history = [];
    return e;
  }

  const recordingKey = (epId, at) => `voice:${epId}:r${at}`;
  const KEEP_VOICES = 2;   // عدد التسجيلات التي يُحفظ صوتها لكل حرف
  const hasContent = (e) => !!(e.completedAt || Object.keys(e.activities || {}).length);

  /**
   * أول تفاعل فعلي بعد فتح الحرف: تُؤرشف الجولة السابقة كاملة، ثم تبدأ جولة جديدة.
   * لا يفعل شيئًا إن لم يُفتح الحرف من جديد (الجولة جارية أو استئناف).
   */
  function ensureRun(epId) {
    const e = episode(epId);
    if (!e.opened && e.runs > 0) return e;
    if (e.runs > 0 && hasContent(e)) {
      const now = new Date().toISOString();
      e.history.push({
        run: e.run || e.runs,
        startedAt: e.startedAt || null,
        endedAt: e.completedAt || now,
        completedAt: e.completedAt || null,
        status: e.completedAt ? 'completed' : 'incomplete',
        activities: clone(e.activities || {}),
        stages: stagesFrom(e.activities)
      });
    }
    e.runs = (e.runs || 0) + 1;
    e.run = e.runs;
    e.startedAt = new Date().toISOString();
    e.completedAt = null;
    e.activities = e.pending ? clone(e.pending) : {};
    delete e.pending;
    delete e.opened;
    return e;
  }

  function activity(epId, name) {
    const ep = ensureRun(epId);
    if (!ep.activities[name]) ep.activities[name] = { attempts: 0, success: false, firstTry: null };
    return ep.activities[name];
  }

  return {
    /* ---------- إعدادات المعلم (على هذا الجهاز) ---------- */
    setting(key, fallback = null) { return (memory.settings || {})[key] ?? fallback; },
    setSetting(key, value) { memory.settings = memory.settings || {}; memory.settings[key] = value; save(); },
    /** عالم المغامر: { seen, announced[], collected[], finaleSeen } — قصة فقط، لا يمسّ بيانات التعلّم */
    adventure: () => (memory.adventure ? clone(memory.adventure) : null),
    setAdventure(v) { memory.adventure = clone(v); save(); },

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

    /**
     * فُتح الحرف من البداية (لا استئناف). لا يُمحى شيء: تبقى الجولة السابقة كما هي
     * حتى أول تفاعل فعلي، وعندها تُؤرشف وتبدأ جولة جديدة (ensureRun).
     */
    start(epId) {
      const ep = episode(epId);
      if (ep.opened) return;
      ep.opened = true;
      save();
    },
    /** بدء تفاعل فعلي دون تسجيل محاولة (مثل أول خط في الكتابة) */
    touch(epId) {
      const e = episode(epId);
      if (!e.opened && e.runs > 0) return;
      ensureRun(epId); save();
    },
    /** هل فُتح الحرف ولم تبدأ جولته الجديدة بعد؟ */
    isOpened: (epId) => !!(memory.episodes[epId] && memory.episodes[epId].opened),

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
      // رأي الطفل يخصّ آخر تسجيل في هذه الجولة
      const e = episode(epId);
      const last = (memory.recordings || {})[epId]?.slice().reverse().find((r) => r.run === e.run);
      if (last && last.self == null) last.self = answer;
      save();
      return a;
    },

    /**
     * تسجيل نطق جديد (غير صامت). يعيد { rec, evict }: rec مفتاح حفظ صوته،
     * وevict مفاتيح أصوات أقدم تُحذف (يُبقى صوت آخر KEEP تسجيلات فقط). البيانات والأحكام لا تُحذف أبدًا.
     */
    addRecording(epId, at = Date.now(), { audio = 'here' } = {}) {
      const e = ensureRun(epId);
      memory.recordings = memory.recordings || {};
      const list = memory.recordings[epId] = memory.recordings[epId] || [];
      const id = 'r' + at;
      const rec = { id, key: recordingKey(epId, at), run: e.run, attempt: (e.activities.pronunciation || {}).attempts || null, at, self: null, review: null, audio };
      list.push(rec);
      // لا يُحذف صوت قديم إلا إن وصل صوت هذا التسجيل فعلًا
      const kept = audio === 'here' ? list.filter((r) => r.audio === 'here') : [];
      const gone = kept.slice(0, Math.max(0, kept.length - KEEP_VOICES));
      gone.forEach((r) => { r.audio = 'removed'; r.removedAt = Date.now(); });
      save();
      if (storageError) {
        // لم يُحفظ السجل الجديد على الجهاز: تبقى الأصوات القديمة كما هي ولا يُحذف شيء
        gone.forEach((r) => { r.audio = 'here'; delete r.removedAt; });
        return { rec: clone(rec), evict: [], saved: false };
      }
      return { rec: clone(rec), evict: gone.map((r) => r.key), saved: true };
    },
    recordingKey,
    recordings: (epId) => clone((memory.recordings || {})[epId] || []),
    /** آخر تسجيل بصوت محفوظ: في الجولة الحالية فقط (currentRun) أو في أي جولة */
    latestRecording(epId, { currentRun = false } = {}) {
      const e = memory.episodes[epId];
      const list = ((memory.recordings || {})[epId] || []).filter((r) => r.audio === 'here' && (!currentRun || (e && r.run === e.run && !e.opened)));
      return list.length ? clone(list[list.length - 1]) : null;
    },

    /**
     * مراجعة المعلّم لتسجيل النطق: { verdict: 'ok' | 'practice' | null, note, at }
     * تُحفظ خارج «جولة» الحلقة، فلا تُمسح حين يعيد الطفل الحرف.
     */
    review(epId, data, recId) {
      const r = recId && ((memory.recordings || {})[epId] || []).find((x) => x.id === recId);
      if (r) {
        // الحكم داخل التسجيل نفسه: لا ينفصل عنه أبدًا
        r.review = { ...(r.review || {}), ...data, at: Date.now() };
        save();
        return r.review;
      }
      memory.reviews = memory.reviews || {};
      memory.reviews[epId] = { ...(memory.reviews[epId] || {}), ...data, at: Date.now() };
      save();
      return memory.reviews[epId];
    },
    /** حكم المعلّم على آخر تسجيل محفوظ (أو المراجعة القديمة على مستوى الحرف إن لم توجد تسجيلات بالنظام الجديد) */
    reviewOf(epId) {
      const list = (memory.recordings || {})[epId] || [];
      if (list.length) { const last = list.filter((r) => r.audio === 'here').slice(-1)[0] || list[list.length - 1]; return last.review || null; }
      return (memory.reviews || {})[epId] || null;
    },
    /**
     * ترحيل التسجيل القديم (مفتاح voice:<ep>) إلى سجل التسجيلات، مرة واحدة، دون نسخ الصوت أو حذفه.
     * المراجعة القديمة: إن كانت بعد التسجيل ارتبطت به؛ وإلا فهي لتسجيل لم يعد موجودًا فتُحفظ سجلًا تاريخيًا.
     */
    adoptLegacyVoice(epId, at) {
      memory.recordings = memory.recordings || {};
      if ((memory.recordings[epId] || []).length) return false;
      const e = episode(epId);
      const p = (e.activities || {}).pronunciation || {};
      const rv = (memory.reviews || {})[epId];
      const list = [];
      if (rv && rv.at && at && rv.at < at) list.push({ id: 'legacy-review', key: null, run: null, attempt: null, at: null, self: null, review: clone(rv), audio: 'removed', removedAt: null, legacy: true });
      const near = p.recordedAt && at && Math.abs(p.recordedAt - at) < 120000;
      list.push({ id: 'legacy', key: `voice:${epId}`, run: near ? e.run : null, attempt: near ? p.attempts || null : null, at: at || null,
        self: near ? (p.self || []).slice(-1)[0] || null : null, review: rv && (!at || !rv.at || rv.at >= at) ? clone(rv) : null, audio: 'here', legacy: true });
      memory.recordings[epId] = list;
      save();
      return true;
    },

    /**
     * passive: استماع فقط (لا يبدأ جولة جديدة). إن كان الحرف مفتوحًا ولم تبدأ جولته بعد،
     * يُحفظ في pending ويُضمّ إلى الجولة الجديدة حين تبدأ؛ ولا يلمس الجولة السابقة.
     */
    patch(epId, name, data, opts) {
      const e = episode(epId);
      if (opts && opts.passive && (e.opened || !e.runs)) {
        e.pending = e.pending || {};
        e.pending[name] = Object.assign(e.pending[name] || { attempts: 0, success: false, firstTry: null }, data);
        save();
        return;
      }
      Object.assign(activity(epId, name), data); save();
    },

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

    /** مراحل رحلة التعلم المكتملة (٧ مراحل) في آخر جولة (الحالية، أو السابقة إن لم تبدأ جديدة) */
    stagesDone(epId) { return stagesFrom(episode(epId).activities); },
    /** مراحل الجولة التي يعيشها الطفل الآن: بعد فتح حرف مكتمل تبدأ من الصفر (لا تُعرض مراحل الجولة السابقة) */
    currentStages(epId) {
      const e = episode(epId);
      return stagesFrom(e.opened ? (e.pending || {}) : e.activities);
    },
    /** الجولات السابقة (الأقدم أولًا)، نسخة للقراءة */
    history: (epId) => clone(episode(epId).history || []),
    storageError: () => storageError,
    stagesFrom,

    /* ---------- نقل التقدّم بين الأجهزة ----------
     * snapshot: بيانات التعلّم فقط، دون: اسم الطفل وصيغة الشهادة (settings)، وملاحظات المعلّمة النصية،
     * وقياسات الصوت (lastMetrics)، والتسجيلات (ليست هنا أصلًا: في IndexedDB). */
    snapshot() {
      const m = clone(memory);
      const strip = (acts) => { if (acts && acts.pronunciation) delete acts.pronunciation.lastMetrics; };
      Object.values(m.episodes || {}).forEach((e) => {
        strip(e.activities); strip(e.pending);
        (e.history || []).forEach((h) => strip(h.activities));
      });
      const reviews = {};
      Object.entries(m.reviews || {}).forEach(([id, r]) => { reviews[id] = { verdict: r.verdict ?? null, at: r.at }; });
      // بيانات التسجيلات دون صوت ودون الملاحظة النصية (كما المراجعات)
      const recordings = {};
      Object.entries(m.recordings || {}).forEach(([id, list]) => {
        recordings[id] = list.map((r) => ({ ...r, review: r.review ? { verdict: r.review.verdict ?? null, at: r.review.at } : null }));
      });
      const out = { episodes: m.episodes || {}, resume: m.resume || {}, missions: m.missions || {}, reviewedAt: m.reviewedAt || {}, reviews, recordings };
      if (m.adventure) out.adventure = m.adventure;   // كنوز عالم المغامر (النسخ الأقدم تتجاهل هذا الحقل)
      return out;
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
        version: 2,
        episodes: clone(clean.episodes || {}), resume: clone(clean.resume || {}), missions: clone(clean.missions || {}),
        reviewedAt: clone(clean.reviewedAt || {}), reviews: clone(clean.reviews || {}), recordings: clone(clean.recordings || {})
      };
      if (clean.adventure) next.adventure = clone(clean.adventure);
      const rest = memory.settings && memory.settings.rest;
      if (rest != null) next.settings = { rest };
      let prevBackup = null;
      try { prevBackup = localStorage.getItem(BACKUP_KEY); } catch (e) { return { ok: false, reason: 'storage' }; }
      try {
        localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
        if (localStorage.getItem(BACKUP_KEY) !== JSON.stringify(backup)) throw new Error('backup');
        localStorage.setItem(KEY, JSON.stringify(migrate(next)));
      } catch (e) {
        // تعذّر الحفظ: التقدّم لم يُلمس (setItem ذرّية)، ونعيد النسخة الاحتياطية السابقة كما كانت
        try {
          if (prevBackup === null) localStorage.removeItem(BACKUP_KEY);
          else localStorage.setItem(BACKUP_KEY, prevBackup);
        } catch (e2) { /* تجاهل */ }
        return { ok: false, reason: 'storage' };
      }
      memory = migrate(next);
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
      memory = migrate(b.data);
      locked = true;
      return { ok: true };
    },
    isLocked: () => locked,

    export: () => JSON.parse(JSON.stringify(memory)),
    reset() { memory = { version: 2, episodes: {} }; save(); if (Kanaan.Archive) Kanaan.Archive.clear(); }
  };
})();
