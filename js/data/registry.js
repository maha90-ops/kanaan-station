/**
 * سجل الحروف (Letters registry)
 * --------------------------------
 * كل حرف = ملف بيانات صغير في js/data/letters/ (لا أنشطة مكتوبة يدويًا لكل حرف).
 * هذا الملف يحوّل بيانات الحرف إلى «حلقة» كاملة يقرؤها قالب الأنشطة الواحد:
 *   أستمع → أميّز → أكتشف → أنطق → أبني → أكتب → أوظّف
 *
 * ما لا يحدده ملف الحرف يُؤخذ من فهرس الحروف (alphabet.js) أو يُولَّد هنا:
 * الاسم، الصوت، أصوات الخيارات، طريقة تقييم النطق، ترتيب البطاقات المبعثرة،
 * الحرف الأول من كلمات النقل، وكل عبارات كنعان والتغذية الراجعة.
 * ترتيب الحروف ومجموعاتها في js/data/curriculum.js (يُعدَّل دون لمس الحروف).
 *
 * شكل ملف الحرف:
 *   Kanaan.Letters.add({
 *     id: 'baa', letter: 'ب',
 *     word: { text: 'بَيْت', letters: ['ب','ي','ت'], scene: 'stone-house', alt: '…' },
 *     options: ['ت','ب','م'],                       // تمييز سمعي (أصوات)
 *     transfer: [['بَاب', true], ['مَاء', false], ['دَار', false]],
 *     writing: { strokes: ['M…'], dots: [[x,y]] },   // اختياري: بدونه يُتتبَّع شكل الخط نفسه
 *     revealHint: 'انظر: تحت الحرف ب نقطة واحدة.',
 *     shapes: [['بَيْت','start'], ['حَبْل','middle'], ['كَلْب','end']]  // أشكال الحرف في كلمات
 *   });
 */
window.Kanaan = window.Kanaan || {};

Kanaan.Episodes = (function () {
  const store = new Map();

  const FLOW = ['welcome', 'listen', 'signal', 'reveal', 'speak', 'build', 'write', 'rest', 'forms', 'position', 'transfer', 'success', 'onair', 'message'];
  // رابط الصورة مع بصمتها (من audio-manifest.js): الصورة المستبدلة لا تبقى قديمة في ذاكرة التطبيق
  const versioned = (src) => {
    if (!src) return null;
    const v = Kanaan.AudioManifest && Kanaan.AudioManifest.images && Kanaan.AudioManifest.images[src];
    return v ? `${src}?v=${v}` : src;
  };
  const POS_AR = { start: 'بداية', middle: 'وسط', end: 'نهاية' };
  const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة',
    'الحادية عشرة', 'الثانية عشرة', 'الثالثة عشرة', 'الرابعة عشرة', 'الخامسة عشرة', 'السادسة عشرة', 'السابعة عشرة',
    'الثامنة عشرة', 'التاسعة عشرة', 'العشرون', 'الحادية والعشرون', 'الثانية والعشرون', 'الثالثة والعشرون',
    'الرابعة والعشرون', 'الخامسة والعشرون', 'السادسة والعشرون', 'السابعة والعشرون', 'الثامنة والعشرون'];

  const strip = (t) => String(t).replace(/[ً-ْٰ]/g, '');

  /** بطاقات مبعثرة: إزاحة دائرية لا تترك أي حرف في مكانه الصحيح */
  function scramble(letters) {
    if (letters.length < 2) return letters.slice();
    for (let k = 1; k < letters.length; k++) {
      const t = letters.map((_, i) => letters[(i + k) % letters.length]);
      if (t.every((l, i) => l !== letters[i])) return t;
    }
    return letters.slice().reverse();
  }

  /** عبارات كنعان والتغذية الراجعة — كلها مبنية من بيانات الحرف */
  function defaults(ep) {
    const L = ep.letter, W = ep.exampleWord, S = ep.sound.label;
    const correct = ep.transferActivity.channels.find((c) => c.startsWithTarget) || {};
    return {
      script: {
        welcome: 'مرحبًا يا أصدقاء! أنا كنعان، مذيع محطة الحروف. وصلتني اليوم رسالة غامضة… لكن أحد الحروف اختفى منها! هل تساعدني في اكتشافه؟',
        go: 'هيا نستمع!',
        listenIntro: 'استمع جيدًا… هناك صوت يختبئ في محطة الحروف.',
        listenAfter: 'هل سمعته؟ لنكتشف أيّ صوت هو.',
        signal: 'اضغط على كل صوت لتسمعه، ثم اختر الصوت الذي سمعته.',
        discoverAsk: 'هذا الصوت يُكتب بأحد هذه الحروف. استمع إلى التلميح، واختر الحرف.',
        discoverRetry: 'انظر جيدًا إلى شكل الحرف ونقاطه، وحاول مرة أخرى.',
        reveal: 'أحسنت! لقد اكتشفت الحرف.',
        speak: `الآن دورك! انطق صوت الحرف ${L}.`,
        build: 'لنَبْنِ كلمة! رتّب الحروف لتبدأ الكلمة بصوت ' + L + '.',
        built: `رائع! لقد بنيت كلمة ${W.text}.`,
        write: `لنكتب حرف ${L}! ابدأ من النقطة الخضراء واتبع السهم.`,
        write2: 'الآن أكمل الحرف. النقاط أقل هذه المرة.',
        write3: 'والآن اكتب الحرف بنفسك.',
        restMsg: 'أحسنت! ارتح قليلًا، ثم نُكمل رحلتنا.',
        restBack: 'أهلًا بعودتك! هيا نُكمل رحلتنا.',
        paperWrite: `خذ ورقة وقلمًا، واكتب الحرف ${L} ثلاث مرات، ثم أرِ ورقتك لمعلّمك.`,
        paperDone: 'أحسنت! الكتابة على الورقة تدريب رائع لليد.',
        formsIntro: 'الحرف يغيّر شكله حسب مكانه في الكلمة. انظر إلى الحرف الملوّن، واختر شكله.',
        formsDone: 'رائع! عرفتَ أشكال الحرف في أول الكلمة ووسطها وآخرها.',
        formsNonJoining: 'لاحظ: هذا الحرف لا يتصل بما بعده، لذلك شكله في وسط الكلمة وآخرها واحد.',
        transfer: `وصلتنا ثلاث قنوات جديدة! استمع إليها، واكتشف أيّ كلمة تبدأ بصوت ${L}.`,
        success: `رائع يا مستكشف الحروف! لقد فككتَ ${ep.title}.`,
        onairStart: 'حان وقت البث! سيسمع الجميع صوتك على محطة كنعان.',
        onairIntro: `معنا اليوم مذيع جديد في محطة كنعان! استمعوا إلى صوت الحرف ${L}:`,
        onairNoVoice: `نطق مذيعنا الصغير صوت ${L} بصوت واضح!`,
        onairWord: `وهذه كلمة اليوم: ${W.text}`,
        messageBack: `عاد الحرف ${L} إلى مكانه في الرسالة!`,
        messageComplete: `عاد الحرف ${L} إلى الرسالة… واكتملت الرسالة كلها! استمع إليها:`,
        mission: `مهمتك حتى الرسالة القادمة: ابحث في بيتك عن شيء يبدأ بصوت ${L}.`,
        nextAsk: 'هل أنت مستعد للرسالة التالية؟',
        allDone: 'أنهيتَ كل رسائل المحطة! أحسنت يا بطل.',
        missionAsk: `أهلًا بعودتك! في الرسالة السابقة كانت مهمتك أن تبحث عن شيء يبدأ بصوت ${L}. هل وجدتَ شيئًا؟ قل اسمه!`,
        missionSaved: `رائع! حفظتُ اكتشافك في أرشيف المحطة. هل يبدأ بصوت ${L}؟ استمع وتأكّد.`,
        missionLater: 'لا بأس! الأصوات حولنا في كل مكان، ستجدها.',
        reviewAsk: 'وصلتنا إشارة قديمة من أرشيف المحطة… أيّ حرف هذا؟',
        reviewCorrect: `أحسنت! ما زلتَ تتذكّر صوت ${L}.`,
        reviewRetry: `هذه إشارة الحرف ${L}. استمع إليها مرة أخرى.`
      },
      feedback: {
        discrimination: { correct: 'أحسنت! لقد ميّزت الصوت.', retry: 'استمع مرة أخرى وحاول.' },
        discriminationScaffold: ep.phonemeActivity.contrast
          ? `استمع إلى الفرق: هذا صوت «${ep.phonemeActivity.contrast.letter}»… وهذا الصوت الذي سمعته.` : '',
        pronunciation: {
          heard: 'استمعتُ إلى نطقك.',
          excellent: 'رائع! نطقك واضح.',
          close: 'محاولة جميلة! استمع إلى النموذج وحاول مرة أخرى.',
          retry: 'لنحاول معًا. استمع جيدًا ثم أعد النطق.',
          clear: 'سمعتُ صوتك بوضوح! استمع لصوتك وقارنه بالنموذج.'
        },
        build: { correct: `رائع! لقد بنيت كلمة ${W.text}.`, retry: `اقتربت! ابدأ بالحرف الذي صوته ${S}.` },
        writing: { excellent: 'ممتاز! لقد كتبت الحرف بنفسك.', traced: 'أحسنت! تتبّعت الحرف جيدًا.', retry: 'محاولة جميلة، لنحاول مرة أخرى.' },
        forms: {
          start: 'صحيح! هذا شكله في أول الكلمة.',
          middle: 'صحيح! هذا شكله في وسط الكلمة.',
          end: 'صحيح! هذا شكله في آخر الكلمة.',
          retry: 'انظر جيدًا: هل يتصل الحرف الملوّن بما قبله؟ وهل يتصل بما بعده؟'
        },
        meaning: { correct: `نعم! نسمع صوت ${L} في ${POS_AR[W.position]} كلمة ${W.text}.`, retry: `استمع إلى الكلمة ببطء… أين تسمع صوت ${L}؟` },
        transfer: { correct: `أحسنت! «${correct.word}» تبدأ بصوت ${L}.`, retry: 'هذه كلمة تبدأ بصوت آخر. استمع للقنوات مرة أخرى.' }
      },
      prompts: {
        phoneme: 'أيُّ صوت سمعت؟',
        pronunciation: `انطق صوت الحرف ${L}`,
        build: `رتّب الحروف لتبني كلمة تبدأ بصوت ${L}.`,
        meaning: `أين تسمع صوت ${L} في كلمة ${W.text}؟`,
        transfer: `أيّ قناة تبدأ كلمتها بصوت ${L}؟`
      }
    };
  }

  /** شكل الحرف في كلمة حسب موضعه: يُحسب من قواعد الاتصال لا يُكتب يدويًا،
   *  فإن اختيرت كلمة لا يطابق شكلُ الحرف فيها موضعَه نُبّه إلى ذلك. */
  function shapeItem(letter, word, pos) {
    const chars = [...strip(word)];
    const idx = pos === 'start' ? 0 : pos === 'end' ? chars.length - 1
      : chars.findIndex((c, i) => c === letter && i > 0 && i < chars.length - 1);
    const A = Kanaan.Alphabet, F = A.forms(letter);
    if (idx < 0 || chars[idx] !== letter) { console.error('[Kanaan] الحرف ليس في موضعه:', letter, word, pos); return null; }
    const prevJoins = idx > 0 && A.joinsNext(chars[idx - 1]);
    const nextJoins = idx < chars.length - 1 && A.joinsNext(letter);
    const form = prevJoins ? (nextJoins ? F.medial : F.final) : (nextJoins ? F.initial : F.isolated);
    const expected = { start: F.initial, middle: F.medial, end: F.final }[pos];
    if (form !== expected) console.error('[Kanaan] شكل الحرف لا يطابق موضعه:', word, pos, form);
    return { word, plain: strip(word), cue: `words/${strip(word)}`, pos, index: idx, form };
  }

  /** بيانات الحرف المختصرة → حلقة كاملة */
  function build(src, index) {
    const A = Kanaan.Alphabet.get(src.letter) || {};
    const wordLetter = src.wordLetter || src.letter;          // الألف: الحرف «ا» وفي الكلمة «أ»
    const phon = (l) => ({ ...Kanaan.Alphabet.soundOf(l), cue: `phonemes/${l}` });
    const sound = { ...phon(wordLetter), ...(src.sound || {}), cue: `phonemes/${wordLetter}`, listenCue: `listen/${wordLetter}` };
    const W = src.word;
    const i = W.letters.indexOf(wordLetter);
    const position = W.position || (i <= 0 ? 'start' : i === W.letters.length - 1 ? 'end' : 'middle');
    const contrastLetter = src.contrast || A.contrast;
    const contrast = contrastLetter ? { letter: contrastLetter, ...phon(contrastLetter) } : null;
    const options = src.options;
    const sounds = {};
    options.forEach((l) => { sounds[l] = l === wordLetter ? sound : phon(l); });

    const ep = {
      id: src.id,
      order: index + 1,
      title: `الرسالة ${ORD[index] || index + 1}`,
      letter: src.letter,
      wordLetter,
      letterName: src.letterName || A.name,
      forms: Kanaan.Alphabet.forms(src.letter),
      sound,
      exampleWord: {
        text: W.text, plain: strip(W.text), letters: W.letters, position,
        cue: `words/${strip(W.text)}`,
        image: { scene: W.scene, src: versioned(W.image), alt: W.alt, shape: W.imageShape || null }
      },
      phonemeActivity: { options, correct: wordLetter, contrast, sounds },
      // «أكتشف»: الحرف + حرفان يشبهانه شكلًا؛ يختاره الطفل بالتلميح البصري (النقاط)
      discoverActivity: { options: src.discover || [src.letter, ...Kanaan.Alphabet.lookalikes(src.letter)] },
      pronunciationActivity: {
        maxRecordMs: 4000,
        evaluator: src.evaluator || Kanaan.Alphabet.evaluatorOf(wordLetter),
        profile: src.profile || Kanaan.Alphabet.profileOf(wordLetter),
        letter: wordLetter,
        tips: {
          silent: `لم يصلني صوتك. اقترب من الميكروفون وانطق: ${sound.label}`,
          noVowel: `انطق الصوت مع فتحة واضحة: ${sound.label}`,
          noisy: 'المكان فيه ضجيج، فلم أتأكد من نطقك. استمع لصوتك وقارنه بالنموذج.',
          ...Kanaan.Alphabet.tipsOf(wordLetter), ...(src.tips || {})
        }
      },
      wordBuildingActivity: { target: W.letters, tiles: src.tiles || scramble(W.letters) },
      writingActivity: { ...(src.writing || {}) },
      formsActivity: (() => {
        const F = Kanaan.Alphabet.forms(src.letter);
        const items = (src.shapes || []).map(([w, p]) => shapeItem(src.letter, w, p)).filter(Boolean);
        return { items, choices: [...new Set([F.initial, F.medial, F.final])], joins: Kanaan.Alphabet.joinsNext(src.letter) };
      })(),
      meaningActivity: {},
      transferActivity: {
        channels: src.transfer.map(([word, starts]) => ({ word, startsWithTarget: starts, startSound: strip(word)[0], cue: `words/${strip(word)}` }))
      },
      flow: src.shapes ? FLOW : FLOW.filter((s) => s !== 'forms')
    };
    const d = defaults(ep);
    ep.script = { ...d.script, revealHint: src.revealHint || '', ...(src.script || {}) };
    ep.feedback = d.feedback;
    ep.phonemeActivity.prompt = d.prompts.phoneme;
    ep.pronunciationActivity.prompt = d.prompts.pronunciation;
    ep.wordBuildingActivity.prompt = d.prompts.build;
    ep.meaningActivity.prompt = d.prompts.meaning;
    ep.transferActivity.prompt = d.prompts.transfer;
    return ep;
  }

  const pending = [];
  /** يسجّل ملف حرف؛ تُبنى الحلقات بترتيب المنهج عند أول استخدام */
  function add(src) {
    const okWord = src.word && src.word.letters.join('') === strip(src.word.text);
    if (!okWord) console.error('[Kanaan] حروف الكلمة لا تطابق نصها:', src.id, src.word && src.word.text);
    pending.push(src);
    store.clear();
  }

  function ensure() {
    if (store.size || !pending.length) return;
    const order = Kanaan.Curriculum.order();
    const sorted = pending.slice().sort((a, b) => {
      const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    }).filter((s) => order.includes(s.id));
    sorted.forEach((src, i) => store.set(src.id, Object.freeze(build(src, i))));
  }

  return {
    add,
    register: add,
    get(id) { ensure(); return store.get(id); },
    list() { ensure(); return [...store.values()]; },
    next(id) {
      const all = this.list();
      const i = all.findIndex((e) => e.id === id);
      return i >= 0 ? all[i + 1] || null : null;
    }
  };
})();
Kanaan.Letters = Kanaan.Episodes;
