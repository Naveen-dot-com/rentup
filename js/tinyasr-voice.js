// ============================================================
// RentUp — On-Device TinyASR Voice-to-Text (75+ Languages)
// Powered by TelegramMessenger/TinyASR & dkaraush/tinyasr (Apache 2.0)
// Runs 100% locally in WebAssembly; audio never leaves the device.
// ============================================================
(function () {
  const TINYASR_COMMIT = 'c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
  const MODEL_BASE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${TINYASR_COMMIT}/models/`;
  const WASM_BASE = 'vendor/tinyasr/';
  const CACHE_NAME = 'rentup-tinyasr-models-v1';
  const PREF_KEY = 'rentup_voice_lang';
  const LID_LAST_KEY = 'rentup_voice_last_lid';
  const WORKLET_URL = 'js/tinyasr-worklet.js?v=45';
  const WORKER_URL = 'js/tinyasr-worker.js?v=45';

  // Exact model packs from dkaraush/tinyasr at pinned commit
  const MODELS = [
    { file: 'en-ru-uk.tzf', name: 'English / Russian / Ukrainian', langs: ['en', 'ru', 'uk'], mb: 33.4 },
    { file: 'hi-mr-ur.tzf', name: 'Hindi / Marathi / Urdu', langs: ['hi', 'hi-Deva', 'mr', 'mr-Deva', 'ur'], mb: 31.8 },
    { file: 'bn.tzf', name: 'Bengali', langs: ['bn'], mb: 35.8 },
    { file: 'gu-bn-pa-si-or-as.tzf', name: 'Gujarati / Punjabi / Sinhala / Odia / Assamese', langs: ['gu', 'pa', 'si', 'or', 'as'], mb: 38.3 },
    { file: 'ta-te-kn-ml.tzf', name: 'Tamil / Telugu / Kannada / Malayalam', langs: ['ta', 'te', 'kn', 'ml'], mb: 38.7 },
    { file: 'en-es-it-pt.tzf', name: 'Spanish / Italian / Portuguese', langs: ['es', 'it', 'pt'], mb: 32.2 },
    { file: 'fr-de.tzf', name: 'French / German', langs: ['fr', 'de'], mb: 32.3 },
    { file: 'ar.tzf', name: 'Arabic (Standard + Dialects)', langs: ['ar', 'ar-EG', 'ar-Levantine', 'ar-Gulf', 'ar-IQ', 'ar-MA', 'ar-DZ', 'ar-TN', 'ar-LY', 'ar-SD', 'ar-YE', 'ar-MR'], mb: 31.3 },
    { file: 'zh.tzf', name: 'Chinese', langs: ['zh-Hans', 'zh-Hant'], mb: 37.2 },
    { file: 'yue.tzf', name: 'Cantonese', langs: ['yue'], mb: 39.7 },
    { file: 'ja.tzf', name: 'Japanese', langs: ['ja', 'ja-Hira', 'ja-Kana'], mb: 38.8 },
    { file: 'ko.tzf', name: 'Korean', langs: ['ko'], mb: 37.8 },
    { file: 'id-ms.tzf', name: 'Indonesian / Malay', langs: ['id', 'ms'], mb: 31.3 },
    { file: 'vi.tzf', name: 'Vietnamese', langs: ['vi'], mb: 36.8 },
    { file: 'th-lo.tzf', name: 'Thai / Lao', langs: ['th', 'lo'], mb: 36.8 },
    { file: 'my.tzf', name: 'Burmese', langs: ['my'], mb: 35.8 },
    { file: 'en-km.tzf', name: 'Khmer', langs: ['km'], mb: 30.1 },
    { file: 'fa.tzf', name: 'Persian', langs: ['fa'], mb: 35.8 },
    { file: 'tr-az.tzf', name: 'Turkish / Azerbaijani', langs: ['tr', 'az'], mb: 31.3 },
    { file: 'he.tzf', name: 'Hebrew', langs: ['he'], mb: 37.8 },
    { file: 'uz.tzf', name: 'Uzbek', langs: ['uz-Latn', 'uz-Latin-Russian', 'uz-Cyrl'], mb: 34.2 },
    { file: 'kk-ky.tzf', name: 'Kazakh / Kyrgyz', langs: ['kk', 'ky'], mb: 37.8 },
    { file: 'pl-cs-sk.tzf', name: 'Polish / Czech / Slovak', langs: ['pl', 'cs', 'sk'], mb: 31.8 },
    { file: 'bg-sr-hr-bs-sl-mk.tzf', name: 'South Slavic', langs: ['bg', 'sr', 'sr_latn', 'hr', 'bs', 'sl', 'mk'], mb: 36.8 },
    { file: 'nl-sv-no-da-is-af.tzf', name: 'Dutch / Nordic / Afrikaans', langs: ['nl', 'sv', 'no-Bokmål', 'no-Nynorsk', 'da', 'is', 'af'], mb: 38.3 },
    { file: 'hu-fi-et.tzf', name: 'Hungarian / Finnish / Estonian', langs: ['hu', 'fi', 'et'], mb: 37.8 },
    { file: 'ro-sq.tzf', name: 'Romanian / Albanian', langs: ['ro', 'sq'], mb: 36.8 },
    { file: 'el.tzf', name: 'Greek', langs: ['el'], mb: 35.8 },
    { file: 'ka-hy.tzf', name: 'Georgian / Armenian', langs: ['ka', 'hy'], mb: 36.8 },
    { file: 'lt-lv.tzf', name: 'Lithuanian / Latvian', langs: ['lt', 'lv'], mb: 36.8 },
    { file: 'ku.tzf', name: 'Kurdish', langs: ['ku-Kurmanji', 'ku-Sorani'], mb: 36.8 },
    { file: 'tt-ba.tzf', name: 'Tatar / Bashkir', langs: ['tt', 'ba'], mb: 37.8 },
    { file: 'mn.tzf', name: 'Mongolian', langs: ['mn'], mb: 36.7 },
    { file: 'tg.tzf', name: 'Tajik', langs: ['tg'], mb: 36.7 },
    { file: 'tk.tzf', name: 'Turkmen', langs: ['tk'], mb: 36.8 },
    { file: 'am.tzf', name: 'Amharic', langs: ['am'], mb: 36.7 },
    { file: 'be.tzf', name: 'Belarusian', langs: ['be'], mb: 36.8 },
  ];

  const LANG_LABELS = {
    en: 'English',
    hi: 'हिन्दी (Hindi + English)',
    'hi-Deva': 'हिन्दी (Devanagari)',
    mr: 'मराठी (Marathi)',
    'mr-Deva': 'मराठी (Devanagari)',
    ur: 'اردو (Urdu)',
    gu: 'ગુજરાતી (Gujarati)',
    bn: 'বাংলা (Bengali)',
    pa: 'ਪੰਜਾਬੀ (Punjabi)',
    ta: 'தமிழ் (Tamil)',
    te: 'తెలుగు (Telugu)',
    kn: 'ಕನ್ನಡ (Kannada)',
    ml: 'മലയാളം (Malayalam)',
    si: 'සිංහල (Sinhala)',
    or: 'ଓଡ଼ିଆ (Odia)',
    as: 'অসমীয়া (Assamese)',
    ru: 'Русский (Russian)',
    uk: 'Українська (Ukrainian)',
    es: 'Español (Spanish)',
    it: 'Italiano (Italian)',
    pt: 'Português (Portuguese)',
    fr: 'Français (French)',
    de: 'Deutsch (German)',
    ar: 'العربية (Arabic)',
    'ar-EG': 'Arabic (Egypt)',
    'ar-Levantine': 'Arabic (Levantine)',
    'ar-Gulf': 'Arabic (Gulf)',
    'ar-IQ': 'Arabic (Iraq)',
    'ar-MA': 'Arabic (Morocco)',
    'ar-DZ': 'Arabic (Algeria)',
    'ar-TN': 'Arabic (Tunisia)',
    'ar-LY': 'Arabic (Libya)',
    'ar-SD': 'Arabic (Sudan)',
    'ar-YE': 'Arabic (Yemen)',
    'ar-MR': 'Arabic (Mauritania)',
    'zh-Hans': '中文 简体 (Chinese Simplified)',
    'zh-Hant': '中文 繁體 (Chinese Traditional)',
    yue: '廣東話 (Cantonese)',
    ja: '日本語 (Japanese)',
    'ja-Hira': '日本語 (Hiragana)',
    'ja-Kana': '日本語 (Katakana)',
    ko: '한국어 (Korean)',
    id: 'Bahasa Indonesia',
    ms: 'Bahasa Melayu',
    vi: 'Tiếng Việt (Vietnamese)',
    th: 'ไทย (Thai)',
    lo: 'ລາວ (Lao)',
    my: 'မြန်မာ (Burmese)',
    km: 'ខ្មែរ (Khmer)',
    fa: 'فارسی (Persian)',
    tr: 'Türkçe (Turkish)',
    az: 'Azərbaycan (Azerbaijani)',
    he: 'עברית (Hebrew)',
    'uz-Latn': 'Oʻzbekcha (Latin)',
    'uz-Latin-Russian': 'Oʻzbekcha (Latin + Russian)',
    'uz-Cyrl': 'Ўзбекча (Cyrillic)',
    kk: 'Қазақша (Kazakh)',
    ky: 'Кыргызча (Kyrgyz)',
    pl: 'Polski (Polish)',
    cs: 'Čeština (Czech)',
    sk: 'Slovenčina (Slovak)',
    bg: 'Български (Bulgarian)',
    sr: 'Српски (Serbian Cyrillic)',
    sr_latn: 'Srpski (Serbian Latin)',
    hr: 'Hrvatski (Croatian)',
    bs: 'Bosanski (Bosnian)',
    sl: 'Slovenščina (Slovenian)',
    mk: 'Македонски (Macedonian)',
    nl: 'Nederlands (Dutch)',
    sv: 'Svenska (Swedish)',
    'no-Bokmål': 'Norsk Bokmål',
    'no-Nynorsk': 'Norsk Nynorsk',
    da: 'Dansk (Danish)',
    is: 'Íslenska (Icelandic)',
    af: 'Afrikaans',
    hu: 'Magyar (Hungarian)',
    fi: 'Suomi (Finnish)',
    et: 'Eesti (Estonian)',
    ro: 'Română (Romanian)',
    sq: 'Shqip (Albanian)',
    el: 'Ελληνικά (Greek)',
    ka: 'ქართული (Georgian)',
    hy: 'Հայերեն (Armenian)',
    lt: 'Lietuvių (Lithuanian)',
    lv: 'Latviešu (Latvian)',
    'ku-Kurmanji': 'Kurdî (Kurmanji)',
    'ku-Sorani': 'کوردیی ناوەندی (Sorani)',
    tt: 'Татарча (Tatar)',
    ba: 'Башҡортса (Bashkir)',
    mn: 'Монгол (Mongolian)',
    tg: 'Тоҷикӣ (Tajik)',
    tk: 'Türkmençe (Turkmen)',
    am: 'አማርኛ (Amharic)',
    be: 'Беларуская (Belarusian)',
  };

  const FEATURED_LANGS = ['hi', 'en', 'hi-Deva', 'mr', 'ur', 'gu', 'bn', 'pa', 'ta', 'te', 'kn', 'ml', 'or', 'as'];
  const LID_CODES = { nn: 'no-Nynorsk', kmr: 'ku-Kurmanji', ckb: 'ku-Sorani', zh: 'zh-Hans', uz: 'uz-Latn', no: 'no-Bokmål' };
  const LID_AT = [[1, 0.85], [2, 0.75], [5, 0.6], [10, 0.6], [20, 0.6]];
  const LID_MOVE = 0.4;

  // Map every language tag (and its base code) to its model pack
  const LANG_TO_MODEL = Object.create(null);
  for (const m of MODELS) {
    for (const code of m.langs) {
      LANG_TO_MODEL[code] = m;
      const base = code.split('-')[0].toLowerCase();
      if (!LANG_TO_MODEL[base]) LANG_TO_MODEL[base] = m;
    }
  }
  // Ensure dedicated Bengali model is used for 'bn'
  const bnModel = MODELS.find((m) => m.file === 'bn.tzf');
  if (bnModel) LANG_TO_MODEL.bn = bnModel;

  const translate = (key, fallback) => {
    try {
      if (typeof t === 'function') {
        const val = t(key);
        if (val && val !== key) return val;
      }
    } catch {}
    return fallback;
  };

  const getAppLang = () => {
    try {
      if (typeof getLang === 'function') return getLang() === 'hi' ? 'hi' : 'en';
    } catch {}
    return 'en';
  };

  const getSavedVoiceLang = () => {
    try {
      const saved = localStorage.getItem(PREF_KEY);
      if (saved === 'auto' || (saved && LANG_TO_MODEL[saved])) return saved;
    } catch {}
    return getAppLang() === 'hi' ? 'hi' : 'en';
  };

  const saveVoiceLang = (val) => {
    try { localStorage.setItem(PREF_KEY, val); } catch {}
  };

  const getLastLidLang = () => {
    try {
      const saved = localStorage.getItem(LID_LAST_KEY);
      if (saved && LANG_TO_MODEL[saved]) return saved;
    } catch {}
    return getAppLang() === 'hi' ? 'hi' : 'en';
  };

  const saveLastLidLang = (val) => {
    try { localStorage.setItem(LID_LAST_KEY, val); } catch {}
  };

  const resolveLangCode = (lang) => {
    const mapped = LID_CODES[lang] || lang;
    const model = LANG_TO_MODEL[mapped] || LANG_TO_MODEL[String(mapped).split('-')[0].toLowerCase()] || LANG_TO_MODEL.en;
    const actual = model.langs.includes(mapped) ? mapped : model.langs[0];
    return { model, lang: actual };
  };

  const isSupported = () => {
    return Boolean(
      typeof WebAssembly === 'object' &&
      typeof Worker === 'function' &&
      typeof AudioWorkletNode === 'function' &&
      typeof DecompressionStream === 'function' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  };

  async function gunzip(buf) {
    const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }

  async function openModelCache() {
    try {
      if ('caches' in window) return await caches.open(CACHE_NAME);
    } catch {}
    return null;
  }

  async function fetchWithCache(url, expectedBytes, signal, onProgress) {
    const cache = await openModelCache();
    if (cache) {
      try {
        const hit = await cache.match(url);
        if (hit && hit.ok) {
          const buf = await hit.arrayBuffer();
          if (buf.byteLength > 0) return { buf, fromCache: true };
        }
      } catch {}
    }

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);

    const total = Number(res.headers.get('content-length')) || expectedBytes || 0;
    let rawBuf;
    if (res.body && typeof res.body.getReader === 'function' && onProgress) {
      const reader = res.body.getReader();
      const parts = [];
      let got = 0;
      onProgress(0, total);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.byteLength;
        onProgress(got, total);
      }
      rawBuf = await new Blob(parts).arrayBuffer();
    } else {
      rawBuf = await res.arrayBuffer();
    }

    if (cache && rawBuf.byteLength > 0) {
      try {
        await cache.put(
          url,
          new Response(rawBuf.slice(0), {
            headers: { 'Content-Type': 'application/octet-stream' },
          })
        );
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
          navigator.storage.persist().catch(() => {});
        }
      } catch {}
    }
    return { buf: rawBuf, fromCache: false };
  }

  function speechOnly(samples) {
    const hop = 480;
    const nf = Math.floor(samples.length / hop);
    if (!nf) return samples.subarray(0, 0);
    const db = new Float32Array(nf);
    for (let f = 0; f < nf; f++) {
      let e = 0;
      for (let i = f * hop; i < (f + 1) * hop; i++) e += samples[i] * samples[i];
      db[f] = 10 * Math.log10(e / hop + 1e-12);
    }
    const sorted = Array.from(db).sort((a, b) => a - b);
    const floor = sorted[Math.floor(nf * 0.1)];
    const thr = Math.max(floor + 12, -55);
    const pad = Math.round(0.2 / 0.03);
    const keep = new Uint8Array(nf);
    for (let f = 0; f < nf; f++) {
      if (db[f] > thr) {
        for (let g = Math.max(0, f - pad); g <= Math.min(nf - 1, f + pad); g++) keep[g] = 1;
      }
    }
    let count = 0;
    for (let f = 0; f < nf; f++) count += keep[f];
    const out = new Float32Array(count * hop);
    let o = 0;
    for (let f = 0; f < nf; f++) {
      if (keep[f]) {
        out.set(samples.subarray(f * hop, (f + 1) * hop), o);
        o += hop;
      }
    }
    return out;
  }

  function formatWords(words) {
    let out = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!w || !w.text) continue;
      if (w.text === '\n' || w.text === '\n\n') {
        out += out ? ' ' : '';
        continue;
      }
      if (out && !w.join && !out.endsWith(' ')) out += ' ';
      out += w.text;
    }
    return out.trim();
  }

  function createController(opts) {
    const {
      inputEl,
      micBtn,
      voiceBar,
      statusEl,
      onToast,
      onSubmitRequested,
    } = opts;

    let worker = null;
    let engineReadyPromise = null;
    let lidReadyPromise = null;
    let lidLangs = null;
    let lidSeq = 0;
    const lidWaiters = Object.create(null);

    const loadedModels = Object.create(null);
    const modelWaiters = Object.create(null);
    const modelPromises = Object.create(null);

    let activeState = 'idle'; // idle | loading | recording | stopping
    let activeAbort = null;
    let workletLoadedCtx = null;
    let micStream = null;
    let audioCtx = null;
    let micNode = null;
    let micSource = null;
    let stopResolve = null;
    let autoSubmitAfterStop = false;
    let pendingUserLang = getSavedVoiceLang();
    let recInfo = null;
    let recChunks = [];
    let baseText = '';
    let committedWords = [];
    let openWords = [];
    let tailWords = [];

    // Build sleek Apple Liquid Glass bar DOM safely (no untrusted innerHTML)
    const dotEl = document.createElement('span');
    dotEl.className = 'assistant-voice-dot';
    dotEl.setAttribute('aria-hidden', 'true');

    const textEl = document.createElement('span');
    textEl.className = 'assistant-voice-text';
    textEl.setAttribute('role', 'status');
    textEl.setAttribute('aria-live', 'polite');

    const langSelect = document.createElement('select');
    langSelect.className = 'assistant-voice-lang';
    langSelect.setAttribute('aria-label', translate('voice_language', 'Voice language'));

    const autoOpt = new Option(translate('voice_auto_detect', 'Auto (75+ langs)'), 'auto');
    langSelect.appendChild(autoOpt);

    const featuredGroup = document.createElement('optgroup');
    featuredGroup.label = getAppLang() === 'hi' ? 'प्रमुख भाषाएँ' : 'Common';
    for (const code of FEATURED_LANGS) {
      featuredGroup.appendChild(new Option(LANG_LABELS[code] || code, code));
    }
    langSelect.appendChild(featuredGroup);

    const allGroup = document.createElement('optgroup');
    allGroup.label = getAppLang() === 'hi' ? 'अन्य सभी भाषाएँ' : 'All Languages';
    for (const m of MODELS) {
      for (const code of m.langs) {
        if (FEATURED_LANGS.includes(code)) continue;
        allGroup.appendChild(new Option(LANG_LABELS[code] || code, code));
      }
    }
    langSelect.appendChild(allGroup);
    langSelect.value = pendingUserLang;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'assistant-voice-cancel';
    closeBtn.setAttribute('aria-label', translate('voice_cancel', 'Cancel voice input'));
    closeBtn.textContent = '×';

    const topRow = document.createElement('div');
    topRow.className = 'assistant-voice-row';
    topRow.append(dotEl, textEl, langSelect, closeBtn);

    const progressEl = document.createElement('progress');
    progressEl.className = 'assistant-voice-progress';
    progressEl.max = 100;
    progressEl.hidden = true;
    progressEl.setAttribute('aria-label', translate('voice_downloading', 'Downloading voice model'));

    voiceBar.replaceChildren(topRow, progressEl);

    langSelect.addEventListener('change', () => {
      pendingUserLang = langSelect.value;
      saveVoiceLang(pendingUserLang);
    });

    closeBtn.addEventListener('click', () => {
      cancel();
    });

    const setStatus = (msg, opts2 = {}) => {
      textEl.textContent = msg;
      voiceBar.classList.toggle('is-recording', activeState === 'recording');
      voiceBar.classList.toggle('is-loading', activeState === 'loading' || activeState === 'stopping');
      voiceBar.hidden = Boolean(opts2.hideBar);
      if (statusEl) {
        statusEl.textContent = opts2.drawerStatus || (
          activeState === 'recording'
            ? translate('voice_listening', 'Listening...')
            : activeState === 'loading'
              ? translate('voice_loading', 'Preparing voice...')
              : activeState === 'stopping'
                ? translate('voice_processing', 'Finalizing...')
                : 'Ready'
        );
      }
    };

    const setProgress = (got, total) => {
      if (!total || total <= 0) {
        progressEl.removeAttribute('value');
      } else {
        progressEl.max = total;
        progressEl.value = Math.min(got, total);
      }
      progressEl.hidden = false;
    };

    const hideProgress = () => {
      progressEl.hidden = true;
      progressEl.removeAttribute('value');
    };

    const updateMicButton = () => {
      const recording = activeState === 'recording';
      const loading = activeState === 'loading' || activeState === 'stopping';
      micBtn.classList.toggle('is-recording', recording);
      micBtn.classList.toggle('is-loading', loading);
      micBtn.setAttribute('aria-pressed', String(recording));
      micBtn.setAttribute(
        'aria-label',
        recording
          ? translate('voice_mic_stop', 'Stop recording')
          : translate('voice_mic_start', 'Voice input')
      );
      micBtn.disabled = activeState === 'stopping';
      micBtn.replaceChildren();
      const iconName = recording ? 'square' : loading ? 'loader-circle' : 'mic';
      const iconEl = document.createElement('i');
      iconEl.setAttribute('data-lucide', iconName);
      micBtn.appendChild(iconEl);
      if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
        lucide.createIcons({ nodes: [iconEl] });
      }
    };

    const renderTranscript = () => {
      const parts = [...committedWords, ...openWords, ...tailWords];
      const spoken = formatWords(parts);
      const nextVal = baseText ? (spoken ? `${baseText} ${spoken}` : baseText) : spoken;
      inputEl.value = nextVal;
      inputEl.scrollLeft = inputEl.scrollWidth;
    };

    const toast = (msg, type = 'info') => {
      if (typeof onToast === 'function') onToast(msg, type);
    };

    const closeAudio = () => {
      if (micNode) {
        try { micNode.port.onmessage = null; micNode.disconnect(); } catch {}
        micNode = null;
      }
      if (micSource) {
        try { micSource.disconnect(); } catch {}
        micSource = null;
      }
      if (micStream) {
        try { micStream.getTracks().forEach((tr) => tr.stop()); } catch {}
        micStream = null;
      }
      if (audioCtx) {
        const ctx = audioCtx;
        audioCtx = null;
        workletLoadedCtx = null;
        try { ctx.close(); } catch {}
      }
    };

    const finishStopPromise = () => {
      if (stopResolve) {
        const r = stopResolve;
        stopResolve = null;
        r();
      }
    };

    const onWorkerMessage = (ev) => {
      const m = ev.data;
      if (m.type === 'loaded') {
        loadedModels[m.file] = true;
        if (modelWaiters[m.file]) {
          modelWaiters[m.file].resolve();
          delete modelWaiters[m.file];
        }
      } else if (m.type === 'lid_ready') {
        lidLangs = m.langs || [];
      } else if (m.type === 'lid_probs') {
        if (lidWaiters[m.id]) {
          lidWaiters[m.id](m.probs);
          delete lidWaiters[m.id];
        }
      } else if (m.type === 'events') {
        if (m.reset) {
          committedWords = [];
          openWords = [];
          tailWords = [];
        }
        for (const e of m.ev || []) {
          if (e.type === 'commit') {
            committedWords.push(...(e.words || []));
            openWords = [];
            tailWords = [];
          } else if (e.type === 'replace') {
            committedWords = [...(e.words || [])];
            openWords = [];
            tailWords = [];
          } else if (e.type === 'partial') {
            openWords = e.open || [];
            tailWords = e.tail || [];
          }
        }
        renderTranscript();
      } else if (m.type === 'stopped') {
        finishStopPromise();
      } else if (m.type === 'error') {
        console.error('[TinyASR]', m.text);
        Object.keys(modelWaiters).forEach((k) => {
          modelWaiters[k].reject(new Error(m.text));
          delete modelWaiters[k];
        });
        if (activeState === 'recording' || activeState === 'loading') {
          toast(m.text || translate('voice_error_generic', 'Voice input failed.'), 'error');
          cancel();
        } else {
          finishStopPromise();
        }
      }
    };

    const pickWasm = async (signal) => {
      try {
        const relaxedRes = await fetch(`${WASM_BASE}tinyasr-relaxed.wasm`, { signal });
        if (relaxedRes.ok) {
          const buf = await relaxedRes.arrayBuffer();
          if (WebAssembly.validate(buf)) return buf;
        }
      } catch (err) {
        if (signal && signal.aborted) throw err;
        // Fallback to standard SIMD128 build when relaxed SIMD is unsupported or unavailable
      }
      const res = await fetch(`${WASM_BASE}tinyasr.wasm`, { signal });
      if (!res.ok) throw new Error(`Failed to load voice engine (${res.status})`);
      return res.arrayBuffer();
    };

    const ensureEngine = (signal) => {
      if (engineReadyPromise) return engineReadyPromise;
      engineReadyPromise = (async () => {
        setStatus(translate('voice_loading', 'Preparing voice engine...'));
        setProgress(0, 0);
        const [wasm, vadRes, paraRes] = await Promise.all([
          pickWasm(signal),
          fetchWithCache(`${MODEL_BASE}silero_vad.onnx.gz`, 1936861, signal, null),
          fetchWithCache(`${MODEL_BASE}tinypar.tpar.gz`, 714848, signal, null).catch(() => null),
        ]);
        const vad = await gunzip(vadRes.buf);
        const para = paraRes ? await gunzip(paraRes.buf) : null;

        worker = new Worker(WORKER_URL);
        await new Promise((resolve, reject) => {
          const onInitMsg = (ev) => {
            if (ev.data?.type === 'ready') {
              worker.removeEventListener('message', onInitMsg);
              worker.addEventListener('message', onWorkerMessage);
              resolve();
            } else if (ev.data?.type === 'error') {
              worker.removeEventListener('message', onInitMsg);
              reject(new Error(ev.data.text || 'Engine init failed'));
            }
          };
          worker.addEventListener('message', onInitMsg);
          worker.onerror = (e) => reject(new Error(e.message || 'Voice worker error'));
          const transfers = para ? [wasm, vad, para] : [wasm, vad];
          worker.postMessage({ type: 'init', wasm, vad, para }, transfers);
        });
      })().catch((err) => {
        engineReadyPromise = null;
        if (worker) {
          try { worker.terminate(); } catch {}
          worker = null;
        }
        throw err;
      });
      return engineReadyPromise;
    };

    const ensureLid = (signal) => {
      if (lidReadyPromise) return lidReadyPromise;
      lidReadyPromise = (async () => {
        await ensureEngine(signal);
        const res = await fetchWithCache(
          `${MODEL_BASE}tinylid.bin.gz`,
          3878012,
          signal,
          (got, total) => {
            const label = translate('voice_downloading', 'Downloading language detector...');
            setStatus(`${label} ${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`);
            setProgress(got, total);
          }
        );
        const model = await gunzip(res.buf);
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Language detector timed out')), 15000);
          const onMsg = (ev) => {
            if (ev.data?.type === 'lid_ready') {
              clearTimeout(timer);
              worker.removeEventListener('message', onMsg);
              resolve();
            } else if (ev.data?.type === 'error') {
              clearTimeout(timer);
              worker.removeEventListener('message', onMsg);
              reject(new Error(ev.data.text));
            }
          };
          worker.addEventListener('message', onMsg);
          worker.postMessage({ type: 'lid_init', model }, [model]);
        });
      })().catch((err) => {
        lidReadyPromise = null;
        throw err;
      });
      return lidReadyPromise;
    };

    const ensureModel = (model, signal, silentStatus = false) => {
      if (loadedModels[model.file]) return Promise.resolve();
      if (modelPromises[model.file]) return modelPromises[model.file];

      modelPromises[model.file] = (async () => {
        const expected = Math.round(model.mb * 1e6);
        const dlLabel = translate('voice_downloading', 'Downloading voice model');
        const { buf, fromCache } = await fetchWithCache(
          `${MODEL_BASE}${model.file}.gz`,
          expected,
          signal,
          (got, total) => {
            if (!silentStatus) {
              setStatus(`${dlLabel} (${model.mb.toFixed(0)} MB)… ${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`);
              setProgress(got, total);
            }
          }
        );
        if (!silentStatus) {
          setStatus(fromCache ? translate('voice_loading', 'Loading cached model...') : translate('voice_loading', 'Preparing voice model...'));
          setProgress(0, 0);
        }
        const unpacked = await gunzip(buf);
        await new Promise((resolve, reject) => {
          modelWaiters[model.file] = { resolve, reject };
          worker.postMessage({ type: 'model', file: model.file, buf: unpacked }, [unpacked]);
        });
        hideProgress();
      })().finally(() => {
        delete modelPromises[model.file];
      });
      return modelPromises[model.file];
    };

    const detectLanguage = (samples) => {
      if (!worker || !lidLangs || !lidLangs.length) return Promise.resolve(null);
      const id = ++lidSeq;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          delete lidWaiters[id];
          resolve(null);
        }, 5000);
        lidWaiters[id] = (probs) => {
          clearTimeout(timer);
          if (!probs) return resolve(null);
          const top = Array.from(probs)
            .map((p, idx) => ({ lang: lidLangs[idx], p }))
            .sort((a, b) => b.p - a.p)
            .slice(0, 5);
          resolve({ lang: top[0].lang, p: top[0].p, top });
        };
        const copy = samples.slice();
        worker.postMessage({ type: 'lid_predict', id, x: copy }, [copy.buffer]);
      });
    };

    const runLidVerdict = async (samples, sec, minP) => {
      const speech = speechOnly(samples);
      if (speech.length < sec * 16000) return undefined;
      const r = await detectLanguage(speech.subarray(0, Math.floor(sec * 16000)));
      if (r) r.sure = r.p >= minP && r.lang !== 'other';
      return r;
    };

    const switchLanguageMidStream = async (rec, targetLang, finishAfter = false) => {
      const resolved = resolveLangCode(targetLang);
      if (!recInfo || recInfo !== rec) return;
      if (!loadedModels[resolved.model.file]) {
        setStatus(`${translate('voice_loading', 'Loading')} ${LANG_LABELS[resolved.lang] || resolved.lang}…`);
      }
      await ensureModel(resolved.model, activeAbort ? activeAbort.signal : undefined, true);
      if (recInfo !== rec && !finishAfter) return;
      rec.lang = resolved.lang;
      rec.file = resolved.model.file;
      worker.postMessage({
        type: 'replay',
        file: resolved.model.file,
        lang: resolved.lang,
        chunks: recChunks.map((c) => c.slice()),
        finish: finishAfter,
      });
      if (!finishAfter && activeState === 'recording') {
        setStatus(`${translate('voice_listening', 'Listening...')} (${LANG_LABELS[resolved.lang] || resolved.lang})`);
      }
    };

    const autoDetectStep = (rec) => {
      if (!rec.auto || rec.busy || rec.done || rec.step >= LID_AT.length) return;
      const [sec, minP] = LID_AT[rec.step];
      const totalSamples = recChunks.reduce((sum, c) => sum + c.length, 0);
      if (totalSamples < sec * 16000) return;
      rec.busy = true;
      const combined = new Float32Array(totalSamples);
      let off = 0;
      for (const c of recChunks) { combined.set(c, off); off += c.length; }
      runLidVerdict(combined, sec, minP).then((r) => {
        rec.busy = false;
        if (r !== undefined) rec.step++;
        if (!r || !r.sure) return;
        const mapped = LID_CODES[r.lang] || r.lang;
        if (!LANG_TO_MODEL[mapped] && !LANG_TO_MODEL[mapped.split('-')[0].toLowerCase()]) return;
        const resolved = resolveLangCode(mapped);
        if (resolved.lang === rec.lang) {
          rec.confirmed = true;
          saveLastLidLang(r.lang);
          return;
        }
        if (rec.confirmed && r.p < 0.8) return;
        rec.confirmed = true;
        saveLastLidLang(r.lang);
        switchLanguageMidStream(rec, r.lang, false).catch(() => {});
      }).catch(() => { rec.busy = false; });
    };

    const openMicrophone = async (ctx, raw, onChunk) => {
      const constraints = raw
        ? { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }
        : { audio: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (workletLoadedCtx !== ctx) {
        await ctx.audioWorklet.addModule(WORKLET_URL);
        workletLoadedCtx = ctx;
      }
      const source = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, 'rentup-tinyasr-resampler');
      node.port.onmessage = (ev) => onChunk(ev.data);
      source.connect(node);
      if (ctx.state === 'suspended') await ctx.resume();
      return { stream, source, node };
    };

    const start = async () => {
      if (activeState !== 'idle') return;
      if (!isSupported()) {
        toast(translate('voice_error_unsupported', 'Voice input requires a modern browser with WebAssembly and microphone support.'), 'error');
        return;
      }

      // Create AudioContext right inside the user gesture so iOS Safari unlocks audio reliably
      let ctx;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        audioCtx = ctx;
      } catch {
        toast(translate('voice_error_unsupported', 'AudioContext is not available in this browser.'), 'error');
        return;
      }

      activeState = 'loading';
      activeAbort = new AbortController();
      autoSubmitAfterStop = false;
      updateMicButton();
      setStatus(translate('voice_loading', 'Preparing voice...'));

      const useAuto = pendingUserLang === 'auto';
      const initialLang = useAuto ? getLastLidLang() : pendingUserLang;
      const { model, lang } = resolveLangCode(initialLang);

      try {
        await ensureEngine(activeAbort.signal);
        if (useAuto) {
          await ensureLid(activeAbort.signal).catch(() => {});
        }
        await ensureModel(model, activeAbort.signal, false);

        if (activeAbort.signal.aborted) return;

        baseText = inputEl.value.trim();
        committedWords = [];
        openWords = [];
        tailWords = [];
        recChunks = [];

        const rec = {
          auto: useAuto && Boolean(lidLangs && lidLangs.length),
          lang,
          file: model.file,
          step: 0,
          busy: false,
          done: false,
          confirmed: false,
        };
        recInfo = rec;

        let peak = 0;
        let heard = 0;
        let rawMode = true;
        let retriedProcessed = false;

        const onChunk = (chunk) => {
          if (activeState !== 'recording' || recInfo !== rec) return;
          for (let i = 0; i < chunk.length; i++) {
            const v = Math.abs(chunk[i]);
            if (v > peak) peak = v;
          }
          heard += chunk.length;
          // Auto-recover silently if a device outputs silence under raw capture constraints
          if (heard >= 2 * 16000 && peak < 0.001 && rawMode && !retriedProcessed) {
            retriedProcessed = true;
            rawMode = false;
            heard = 0;
            if (micNode) { try { micNode.port.onmessage = null; micNode.disconnect(); } catch {} }
            if (micSource) { try { micSource.disconnect(); } catch {} }
            if (micStream) { try { micStream.getTracks().forEach((tr) => tr.stop()); } catch {} }
            openMicrophone(ctx, false, onChunk).then((m) => {
              if (recInfo === rec && activeState === 'recording') {
                micStream = m.stream;
                micSource = m.source;
                micNode = m.node;
              } else {
                m.stream.getTracks().forEach((tr) => tr.stop());
              }
            }).catch(() => {});
          }
          recChunks.push(chunk.slice());
          worker.postMessage({ type: 'audio', x: chunk }, [chunk.buffer]);
          if (rec.auto) autoDetectStep(rec);
        };

        const mic = await openMicrophone(ctx, true, onChunk);
        if (activeAbort.signal.aborted) {
          mic.stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        micStream = mic.stream;
        micSource = mic.source;
        micNode = mic.node;

        worker.postMessage({ type: 'start', file: model.file, lang });
        activeState = 'recording';
        hideProgress();
        updateMicButton();
        const label = useAuto
          ? translate('voice_auto_detect', 'Auto')
          : (LANG_LABELS[lang] || lang).split(' (')[0];
        setStatus(`${translate('voice_listening', 'Listening...')} · ${label}`);
      } catch (err) {
        const aborted = err && err.name === 'AbortError';
        closeAudio();
        hideProgress();
        recInfo = null;
        activeAbort = null;
        activeState = 'idle';
        updateMicButton();
        setStatus('', { hideBar: true });
        if (!aborted) {
          const isPerm = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
          const msg = isPerm
            ? translate('voice_error_perm', 'Microphone access was denied. Please allow mic permission in browser settings.')
            : (err && err.message) || translate('voice_error_generic', 'Could not start voice input.');
          toast(msg, 'error');
        }
      }
    };

    const stop = async (submitWhenDone = false) => {
      if (activeState === 'loading') {
        cancel();
        return;
      }
      if (activeState !== 'recording') return;

      const rec = recInfo;
      if (rec) rec.done = true;
      activeState = 'stopping';
      autoSubmitAfterStop = Boolean(submitWhenDone);
      updateMicButton();
      setStatus(translate('voice_processing', 'Finalizing...'));
      closeAudio();

      const waitStopped = new Promise((resolve) => {
        stopResolve = resolve;
      });
      let stopTimer = null;
      const armStopTimer = (ms = 4000) => {
        if (stopTimer) clearTimeout(stopTimer);
        stopTimer = setTimeout(() => finishStopPromise(), ms);
      };

      if (rec && rec.auto && !rec.confirmed && recChunks.length) {
        const totalSamples = recChunks.reduce((sum, c) => sum + c.length, 0);
        const combined = new Float32Array(totalSamples);
        let off = 0;
        for (const c of recChunks) { combined.set(c, off); off += c.length; }
        const sec = speechOnly(combined).length / 16000;
        if (sec >= 0.5 && sec <= 30) {
          const r = await runLidVerdict(combined, sec, 0.6).catch(() => null);
          const pick = r && r.sure
            ? r
            : r && r.top ? r.top.find((item) => {
                const m = LID_CODES[item.lang] || item.lang;
                return item.p >= LID_MOVE && Boolean(LANG_TO_MODEL[m] || LANG_TO_MODEL[m.split('-')[0].toLowerCase()]);
              }) : null;
          if (pick) {
            const resolved = resolveLangCode(pick.lang);
            if (resolved.lang !== rec.lang && loadedModels[resolved.model.file]) {
              saveLastLidLang(pick.lang);
              armStopTimer(5000);
              await switchLanguageMidStream(rec, pick.lang, true).catch(() => {
                if (worker) worker.postMessage({ type: 'stop' });
              });
            } else {
              if (resolved.lang !== rec.lang && r && r.sure) saveLastLidLang(pick.lang);
              armStopTimer(4000);
              if (worker) worker.postMessage({ type: 'stop' });
            }
          } else {
            armStopTimer(4000);
            if (worker) worker.postMessage({ type: 'stop' });
          }
        } else {
          armStopTimer(4000);
          if (worker) worker.postMessage({ type: 'stop' });
        }
      } else if (worker) {
        armStopTimer(4000);
        worker.postMessage({ type: 'stop' });
      } else {
        finishStopPromise();
      }

      await waitStopped;
      if (stopTimer) clearTimeout(stopTimer);

      const shouldSubmit = autoSubmitAfterStop && Boolean(inputEl.value.trim());
      autoSubmitAfterStop = false;
      recInfo = null;
      recChunks = [];
      activeAbort = null;
      activeState = 'idle';
      hideProgress();
      updateMicButton();
      setStatus('', { hideBar: true });
      if (shouldSubmit && typeof onSubmitRequested === 'function') {
        onSubmitRequested();
      } else if (window.innerWidth > 768) {
        inputEl.focus();
      }
    };

    const cancel = () => {
      autoSubmitAfterStop = false;
      if (activeAbort) {
        try { activeAbort.abort(); } catch {}
        activeAbort = null;
      }
      closeAudio();
      if (worker && (activeState === 'recording' || activeState === 'stopping')) {
        try { worker.postMessage({ type: 'stop' }); } catch {}
      }
      finishStopPromise();
      recInfo = null;
      recChunks = [];
      activeState = 'idle';
      hideProgress();
      updateMicButton();
      setStatus('', { hideBar: true });
    };

    const toggle = () => {
      if (activeState === 'idle') return start();
      if (activeState === 'recording') return stop(false);
      return cancel();
    };

    window.addEventListener('pagehide', () => {
      if (activeState !== 'idle') cancel();
    });

    updateMicButton();
    setStatus('', { hideBar: true });

    return {
      toggle,
      start,
      stop,
      cancel,
      isActive: () => activeState === 'recording' || activeState === 'loading' || activeState === 'stopping',
      isRecording: () => activeState === 'recording',
    };
  }

  window.RentUpVoice = {
    createController,
    isSupported,
    models: MODELS,
  };
})();
