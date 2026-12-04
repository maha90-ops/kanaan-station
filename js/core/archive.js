/**
 * أرشيف المحطة — تسجيلات الطفل محفوظة على جهازه فقط (IndexedDB).
 *   voice:<ep>:<id> تسجيلات نطق صوت الحرف (آخر تسجيلين؛ بياناتها في Kanaan.Progress.recordings)
 *   voice:<ep>    التسجيل الوحيد في النسخ السابقة (يُرحَّل إلى سجل التسجيلات دون نسخ أو حذف)
 *   mission:<ep>  اسم الشيء الذي وجده الطفل في مهمة خارج الشاشة
 * إن تعذّر التخزين (تصفّح خاص مثلًا) تعمل التجربة كاملة دون أرشيف.
 */
Kanaan.Archive = (function () {
  const DB = 'kanaan-station', STORE = 'voices';
  let dbp = null;

  function db() {
    if (!dbp) {
      dbp = new Promise((resolve) => {
        try {
          const req = indexedDB.open(DB, 1);
          req.onupgradeneeded = () => req.result.createObjectStore(STORE);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    }
    return dbp;
  }

  async function tx(mode, fn) {
    const d = await db();
    if (!d) return null;
    return new Promise((resolve) => {
      try {
        const t = d.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req ? req.result : true);
        t.onerror = () => resolve(null);
        t.onabort = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }

  return {
    save: (key, blob) => (blob ? tx('readwrite', (s) => s.put({ blob, at: Date.now() }, key)) : Promise.resolve(null)),
    async get(key) { const r = await tx('readonly', (s) => s.get(key)); return r || null; },
    /** تشغيل تسجيل محفوظ؛ يعيد false إن لم يوجد */
    async play(key) {
      const r = await this.get(key);
      if (!r) return false;
      const url = URL.createObjectURL(r.blob);
      await Kanaan.Sound.playClip(url, { who: 'radio' }); // يحرّك موجات الراديو
      URL.revokeObjectURL(url);
      return true;
    },
    clear: () => tx('readwrite', (s) => s.clear()),
    remove: (key) => tx('readwrite', (s) => s.delete(key)),
    /** يحفظ تسجيل نطق جديد ويحذف صوت الأقدم (بعد نجاح الحفظ فقط) */
    /**
     * حفظ تسجيل نطق بترتيب آمن:
     * ١) يُكتب الصوت الجديد أولًا؛ إن فشل يُسجَّل التسجيل بلا صوت ولا يُحذف شيء.
     * ٢) ثم تُحفظ بياناته؛ إن فشل حفظها لا يُحذف أي صوت قديم.
     * ٣) بعد نجاح الاثنين فقط يُحذف صوت ما زاد على آخر تسجيلين (بياناته وحكمه تبقى).
     */
    async saveVoice(epId, blob) {
      await this.migrate();
      const P = Kanaan.Progress, at = Date.now();
      const ok = await this.save(P.recordingKey(epId, at), blob);
      if (!ok) { P.addRecording(epId, at, { audio: 'none' }); return null; }
      const { rec, evict } = P.addRecording(epId, at);
      for (const k of evict) await this.remove(k);
      return rec;
    },
    /** تشغيل آخر تسجيل نطق للحرف (currentRun: من الجولة الحالية فقط) */
    async playVoice(epId, opts) {
      await this.migrate();
      const r = Kanaan.Progress.latestRecording(epId, opts);
      return r ? this.play(r.key) : false;
    },
    /** ترحيل التسجيلات القديمة voice:<ep> (مرة واحدة لكل حرف) */
    migrate() {
      if (!this._mig) {
        this._mig = (async () => {
          for (const ep of Kanaan.Episodes.list()) {
            const r = await this.get(`voice:${ep.id}`);
            if (r) Kanaan.Progress.adoptLegacyVoice(ep.id, r.at);
          }
        })();
      }
      return this._mig;
    },
    /** عدد التسجيلات المحفوظة على هذا الجهاز (لا تنتقل مع ملف التقدّم) — null إن تعذّر الوصول */
    count: () => tx('readonly', (s) => s.count())
  };
})();
