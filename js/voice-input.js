// ============================================================
// RentUp — Live Streaming Voice Input (Whisper Large v3 Turbo)
// Zero client downloads; auto-detects 99+ languages (EN, HI, Hinglish, etc.)
// Streams rolling 16 kHz mono WAV snapshots to rentup-api while speaking,
// displaying live text right inside the chat AND input box before Stop.
// ============================================================
(function () {
  const TARGET_RATE = 16000;
  const MAX_RECORD_MS = 60000;
  const SEGMENT_ROLL_SAMPLES = 22 * TARGET_RATE; // Keep each request well inside Whisper's 30s window (~700 KB)
  const PAD_SILENCE_SAMPLES = 4800;              // 300ms leading & trailing silence prevents Whisper edge clipping
  const MIN_FIRST_SPEECH_SAMPLES = 16000;        // ~1.0s speech context before nonstop live guess
  const MIN_PAUSE_SPEECH_SAMPLES = 8000;         // ~0.5s speech ok once user hits a brief pause
  const PAUSE_SILENCE_SAMPLES = 2880;            // ~180ms pause between words/phrases
  const MIN_NEW_SPEECH_SAMPLES = 6400;           // ~0.4s new speech energy for nonstop live update
  const PAUSE_MIN_GAP_MS = 650;
  const LIVE_INTERVAL_MS = 1650;
  const RMS_SPEECH = 0.008;
  const RMS_PAUSE = 0.007;
  const RMS_SOFT = 0.004;
  const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

  const translate = (key, fallback) => {
    try {
      if (typeof t === 'function') {
        const val = t(key);
        if (val && val !== key) return val;
      }
    } catch {}
    return fallback;
  };

  const isSupported = () => {
    return Boolean(
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      (typeof AudioContext === 'function' || typeof webkitAudioContext === 'function')
    );
  };

  const formatDuration = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  };

  // Downsample Float32 input block from device sampleRate (e.g. 48 kHz / 44.1 kHz) to 16 kHz mono
  function downsampleTo16k(input, inputRate, state) {
    const ratio = inputRate / TARGET_RATE;
    const n = input.length;
    if (!n) return new Float32Array(0);
    const filtered = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = i > 0 ? input[i - 1] : state.prevRaw;
      const b = input[i];
      const c = i + 1 < n ? input[i + 1] : input[i];
      filtered[i] = ratio >= 2 ? (a + b + c) / 3 : b;
    }
    const out = [];
    let t = state.phase;
    while (t < n - 1) {
      const k = Math.floor(t);
      const frac = t - k;
      const a = k < 0 ? state.prevFiltered : filtered[k];
      out.push(a + (filtered[k + 1] - a) * frac);
      t += ratio;
    }
    state.phase = t - n;
    state.prevRaw = input[n - 1];
    state.prevFiltered = filtered[n - 1];
    return Float32Array.from(out);
  }

  function computeRms(samples) {
    if (!samples.length) return 0;
    let sum = 0;
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / samples.length);
  }

  function encodeWavFromChunks16k(chunks, totalSamples) {
    if (!totalSamples || !chunks.length) return new Blob([], { type: 'audio/wav' });
    // Add 300ms zero-silence margin on both ends so Whisper/VAD never chops leading/trailing syllables
    const paddedSamples = PAD_SILENCE_SAMPLES + totalSamples + PAD_SILENCE_SAMPLES;
    const buf = new ArrayBuffer(44 + paddedSamples * 2);
    const view = new DataView(buf);
    const writeStr = (pos, str) => { for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + paddedSamples * 2, true);
    writeStr(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, TARGET_RATE, true);
    view.setUint32(28, TARGET_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, paddedSamples * 2, true);

    const pcm = new Int16Array(buf, 44);
    let offset = PAD_SILENCE_SAMPLES;
    const endOffset = PAD_SILENCE_SAMPLES + totalSamples;
    for (let c = 0; c < chunks.length; c++) {
      const arr = chunks[c];
      for (let i = 0; i < arr.length && offset < endOffset; i++) {
        const s = Math.max(-1, Math.min(1, arr[i]));
        pcm[offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  function createController(opts) {
    const {
      inputEl,
      micBtn,
      voiceBar,
      statusEl,
      messagesEl,
      onScrollToBottom,
      onToast,
      onSubmitRequested,
      transcribe,
    } = opts;

    let activeState = 'idle'; // idle | recording | finalizing
    let micStream = null;
    let audioCtx = null;
    let sourceNode = null;
    let scriptNode = null;
    let zeroGainNode = null;
    let resampleState = { phase: 0, prevRaw: 0, prevFiltered: 0 };

    let segChunks = [];
    let segSamples = 0;
    let speechSamples = 0;
    let softSamples = 0;
    let trailingSilenceSamples = 0;
    let lastSentSpeechSamples = 0;
    let lastAppliedSpeechSamples = 0;
    let lastSentAt = 0;
    let liveInFlight = false;
    let liveAbort = null;
    let reqSeq = 0;
    let startedAt = 0;
    let tickTimer = null;
    let maxStopTimer = null;

    let baseText = '';
    let committedPrefix = '';
    let currentSegmentText = '';
    let lastDetectedLang = null;
    let lastLangProb = 0;
    let liveBubble = null;
    let liveBubbleText = null;
    let liveBubbleMeta = null;
    let liveBubbleDots = null;

    const dotEl = document.createElement('span');
    dotEl.className = 'assistant-voice-dot';
    dotEl.setAttribute('aria-hidden', 'true');

    const textEl = document.createElement('span');
    textEl.className = 'assistant-voice-text';
    textEl.setAttribute('role', 'status');
    textEl.setAttribute('aria-live', 'polite');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'assistant-voice-cancel';
    closeBtn.setAttribute('aria-label', translate('voice_cancel', 'Cancel voice input'));
    closeBtn.textContent = '×';

    const topRow = document.createElement('div');
    topRow.className = 'assistant-voice-row';
    topRow.append(dotEl, textEl, closeBtn);

    const progressEl = document.createElement('progress');
    progressEl.className = 'assistant-voice-progress';
    progressEl.hidden = true;
    progressEl.setAttribute('aria-label', translate('voice_processing', 'Transcribing audio'));

    voiceBar.replaceChildren(topRow, progressEl);
    closeBtn.addEventListener('click', () => cancel());

    const toast = (msg, type = 'info') => {
      if (typeof onToast === 'function') onToast(msg, type);
    };

    const scrollChat = () => {
      if (typeof onScrollToBottom === 'function') onScrollToBottom();
      else if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
    };

    const ensureLiveBubble = () => {
      if (!messagesEl || liveBubble) return;
      const bubble = document.createElement('div');
      bubble.className = 'assistant-msg assistant-msg-user assistant-msg-live';
      bubble.setAttribute('role', 'status');
      bubble.setAttribute('aria-live', 'polite');

      const meta = document.createElement('div');
      meta.className = 'assistant-live-meta';

      const metaLeft = document.createElement('span');
      metaLeft.className = 'assistant-live-meta-left';

      const dot = document.createElement('span');
      dot.className = 'assistant-live-dot';
      dot.setAttribute('aria-hidden', 'true');

      const metaLabel = document.createElement('span');
      metaLabel.textContent = translate('voice_listening', 'Listening...');
      metaLeft.append(dot, metaLabel);

      const bubbleCancel = document.createElement('button');
      bubbleCancel.type = 'button';
      bubbleCancel.className = 'assistant-live-cancel';
      bubbleCancel.setAttribute('aria-label', translate('voice_cancel', 'Cancel voice input'));
      bubbleCancel.textContent = '×';
      bubbleCancel.addEventListener('click', () => cancel());

      meta.append(metaLeft, bubbleCancel);

      const content = document.createElement('div');
      content.className = 'assistant-live-text';

      const dots = document.createElement('span');
      dots.className = 'assistant-live-bars';
      dots.setAttribute('aria-hidden', 'true');
      dots.append(
        document.createElement('span'),
        document.createElement('span'),
        document.createElement('span')
      );
      content.appendChild(dots);

      bubble.append(meta, content);
      messagesEl.appendChild(bubble);
      liveBubble = bubble;
      liveBubbleText = content;
      liveBubbleMeta = metaLabel;
      liveBubbleDots = dots;
      scrollChat();
    };

    const removeLiveBubble = () => {
      if (liveBubble) {
        try { liveBubble.remove(); } catch {}
      }
      liveBubble = null;
      liveBubbleText = null;
      liveBubbleMeta = null;
      liveBubbleDots = null;
    };

    const getCombinedSpoken = () => {
      return [committedPrefix, currentSegmentText].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    };

    const renderTranscript = () => {
      const spoken = getCombinedSpoken();
      const fullInput = [baseText, spoken].filter(Boolean).join(' ').trim();
      inputEl.value = fullInput;
      inputEl.scrollLeft = inputEl.scrollWidth;

      if (liveBubble && liveBubbleText) {
        if (spoken) {
          liveBubbleText.textContent = spoken;
          if (liveBubbleMeta) {
            const elapsed = startedAt ? formatDuration((Date.now() - startedAt) / 1000) : '0:00';
            const langTag = lastDetectedLang ? ` · ${lastDetectedLang.toUpperCase()}` : '';
            liveBubbleMeta.textContent = activeState === 'finalizing'
              ? translate('voice_processing', 'Transcribing...')
              : `${translate('voice_live_label', 'Live')}${langTag} · ${elapsed}`;
          }
        } else if (liveBubbleDots && !liveBubbleText.contains(liveBubbleDots)) {
          liveBubbleText.replaceChildren(liveBubbleDots);
        }
        scrollChat();
      }
    };

    const setStatus = (msg, { hideBar = true, showProgress = false, drawerStatus = '' } = {}) => {
      textEl.textContent = msg;
      voiceBar.classList.toggle('is-recording', activeState === 'recording');
      voiceBar.classList.toggle('is-loading', activeState === 'finalizing');
      topRow.hidden = hideBar;
      voiceBar.hidden = hideBar && !showProgress;
      progressEl.hidden = !showProgress;
      if (statusEl) {
        statusEl.textContent = drawerStatus || (
          activeState === 'finalizing'
            ? translate('voice_processing', 'Transcribing...')
            : 'Ready'
        );
      }
      if (liveBubbleMeta) {
        const elapsed = startedAt ? formatDuration((Date.now() - startedAt) / 1000) : '0:00';
        const langTag = lastDetectedLang ? ` · ${lastDetectedLang.toUpperCase()}` : '';
        if (activeState === 'finalizing') {
          liveBubbleMeta.textContent = translate('voice_processing', 'Transcribing...');
        } else if (activeState === 'recording') {
          liveBubbleMeta.textContent = getCombinedSpoken()
            ? `${translate('voice_live_label', 'Live')}${langTag} · ${elapsed}`
            : `${translate('voice_listening', 'Listening...')} ${elapsed}`;
        }
      }
    };

    const updateMicButton = () => {
      const recording = activeState === 'recording';
      const busy = activeState === 'finalizing';
      micBtn.classList.toggle('is-recording', recording);
      micBtn.classList.toggle('is-loading', busy);
      micBtn.setAttribute('aria-pressed', String(recording));
      micBtn.setAttribute(
        'aria-label',
        recording
          ? translate('voice_mic_stop', 'Stop recording')
          : translate('voice_mic_start', 'Voice input')
      );
      micBtn.disabled = busy;
      micBtn.replaceChildren();
      const iconName = recording ? 'square' : busy ? 'loader-circle' : 'mic';
      const iconEl = document.createElement('i');
      iconEl.setAttribute('data-lucide', iconName);
      micBtn.appendChild(iconEl);
      if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
        lucide.createIcons({ nodes: [iconEl] });
      }
    };

    const clearTimers = () => {
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
      if (maxStopTimer) { clearTimeout(maxStopTimer); maxStopTimer = null; }
    };

    const closeAudio = () => {
      clearTimers();
      if (scriptNode) {
        try { scriptNode.onaudioprocess = null; scriptNode.disconnect(); } catch {}
        scriptNode = null;
      }
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch {}
        sourceNode = null;
      }
      if (zeroGainNode) {
        try { zeroGainNode.disconnect(); } catch {}
        zeroGainNode = null;
      }
      if (audioCtx) {
        const ctx = audioCtx;
        audioCtx = null;
        try { ctx.close(); } catch {}
      }
      if (micStream) {
        try { micStream.getTracks().forEach((tr) => tr.stop()); } catch {}
        micStream = null;
      }
    };

    const resetState = () => {
      reqSeq++;
      if (liveAbort) {
        try { liveAbort.abort(); } catch {}
        liveAbort = null;
      }
      liveInFlight = false;
      closeAudio();
      removeLiveBubble();
      segChunks = [];
      segSamples = 0;
      speechSamples = 0;
      softSamples = 0;
      trailingSilenceSamples = 0;
      lastSentSpeechSamples = 0;
      lastAppliedSpeechSamples = 0;
      lastSentAt = 0;
      committedPrefix = '';
      currentSegmentText = '';
      lastDetectedLang = null;
      lastLangProb = 0;
      activeState = 'idle';
      updateMicButton();
      setStatus('', { hideBar: true, showProgress: false });
    };

    const sendLiveSnapshot = async () => {
      if (activeState !== 'recording' || liveInFlight || segSamples < MIN_PAUSE_SPEECH_SAMPLES) return;
      const now = Date.now();
      const gap = now - lastSentAt;

      const hasNewSpeech = speechSamples > lastSentSpeechSamples + 1600 || lastAppliedSpeechSamples === 0;
      const atPauseBoundary =
        hasNewSpeech &&
        speechSamples >= MIN_PAUSE_SPEECH_SAMPLES &&
        trailingSilenceSamples >= PAUSE_SILENCE_SAMPLES &&
        gap >= PAUSE_MIN_GAP_MS;
      const atNonstopInterval =
        speechSamples >= MIN_FIRST_SPEECH_SAMPLES &&
        (speechSamples - lastSentSpeechSamples >= MIN_NEW_SPEECH_SAMPLES || lastAppliedSpeechSamples === 0) &&
        gap >= LIVE_INTERVAL_MS;
      const hasSoftFallback =
        speechSamples < MIN_PAUSE_SPEECH_SAMPLES &&
        softSamples >= TARGET_RATE * 1.2 &&
        gap >= 2000;

      if (!atPauseBoundary && !atNonstopInterval && !hasSoftFallback) return;

      const blob = encodeWavFromChunks16k(segChunks, segSamples);
      if (blob.size < 256 || blob.size > MAX_AUDIO_BYTES) return;

      const mySeq = ++reqSeq;
      const snapSpeechSamples = speechSamples;
      const rollingAfterThis = segSamples >= SEGMENT_ROLL_SAMPLES;
      liveInFlight = true;
      lastSentAt = now;
      lastSentSpeechSamples = snapSpeechSamples;
      const controller = new AbortController();
      liveAbort = controller;

      try {
        const res = await transcribe(blob, controller.signal);
        if (mySeq !== reqSeq || activeState !== 'recording') return;
        const text = res && typeof res.text === 'string' ? res.text.trim() : '';
        const lang = typeof res?.language === 'string' && res.language ? res.language : null;
        const prob = typeof res?.languageProbability === 'number' ? res.languageProbability : 1;

        // Guard against flaky low-confidence language flips on short mid-sentence clips
        const isFlakyFlip =
          Boolean(lastDetectedLang) &&
          lastLangProb >= 0.78 &&
          Boolean(lang) &&
          lang !== lastDetectedLang &&
          prob < 0.65;

        if (!isFlakyFlip) {
          if (lang && (prob >= 0.72 || !lastDetectedLang)) {
            lastDetectedLang = lang;
            lastLangProb = prob;
          }
          if (text) {
            currentSegmentText = text;
            lastAppliedSpeechSamples = snapSpeechSamples;
            renderTranscript();
          }
        }
        // Roll buffer seamlessly past 22s so requests stay tiny & inside Whisper's 30s context
        if (rollingAfterThis) {
          if (currentSegmentText) {
            committedPrefix = [committedPrefix, currentSegmentText].filter(Boolean).join(' ').trim();
            currentSegmentText = '';
          }
          segChunks = [];
          segSamples = 0;
          speechSamples = 0;
          softSamples = 0;
          trailingSilenceSamples = 0;
          lastSentSpeechSamples = 0;
          lastAppliedSpeechSamples = 0;
          lastLangProb = 0;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Keep recording smoothly on transient partial error; only notify on fatal 404/429
        if (err && (err.status === 404 || err.status === 429)) {
          toast(err.message || translate('voice_error_generic', 'Voice limit reached.'), 'error');
          if (activeState === 'recording') stop(false);
        }
      } finally {
        if (liveAbort === controller) liveAbort = null;
        if (mySeq === reqSeq) liveInFlight = false;
      }
    };

    const start = async () => {
      if (activeState !== 'idle') return;
      if (!isSupported()) {
        toast(translate('voice_error_unsupported', 'Voice input requires a browser with microphone support.'), 'error');
        return;
      }

      // Create/resume AudioContext inside click gesture for reliable iOS Safari capture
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

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        closeAudio();
        const isPerm = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        toast(
          isPerm
            ? translate('voice_error_perm', 'Microphone access was denied. Please allow mic permission in browser settings.')
            : translate('voice_error_generic', 'Could not access microphone.'),
          'error'
        );
        return;
      }

      micStream = stream;
      baseText = inputEl.value.trim();
      committedPrefix = '';
      currentSegmentText = '';
      lastDetectedLang = null;
      lastLangProb = 0;
      segChunks = [];
      segSamples = 0;
      speechSamples = 0;
      softSamples = 0;
      trailingSilenceSamples = 0;
      lastSentSpeechSamples = 0;
      lastAppliedSpeechSamples = 0;
      lastSentAt = 0;
      liveInFlight = false;
      resampleState = { phase: 0, prevRaw: 0, prevFiltered: 0 };

      try {
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        const gain = ctx.createGain();
        gain.gain.value = 0; // Mute monitor feedback while keeping ScriptProcessor active in Safari/Chrome
        sourceNode = src;
        scriptNode = proc;
        zeroGainNode = gain;

        proc.onaudioprocess = (ev) => {
          if (activeState !== 'recording') return;
          const ch = ev.inputBuffer.getChannelData(0);
          const down = downsampleTo16k(ch, ctx.sampleRate, resampleState);
          if (!down.length) return;
          segChunks.push(down);
          segSamples += down.length;
          const rms = computeRms(down);
          if (rms >= RMS_SPEECH) {
            speechSamples += down.length;
            softSamples += down.length;
            trailingSilenceSamples = 0;
          } else {
            if (rms >= RMS_SOFT) softSamples += down.length;
            if (rms < RMS_PAUSE && speechSamples > 0) trailingSilenceSamples += down.length;
          }
          // Cap absolute segment memory at 28s even if network is slow
          if (segSamples > 28 * TARGET_RATE && !liveInFlight) {
            if (currentSegmentText) {
              committedPrefix = [committedPrefix, currentSegmentText].filter(Boolean).join(' ').trim();
              currentSegmentText = '';
            }
            segChunks = segChunks.slice(-40);
            segSamples = segChunks.reduce((s, c) => s + c.length, 0);
            speechSamples = Math.min(speechSamples, segSamples);
            lastSentSpeechSamples = 0;
            lastAppliedSpeechSamples = 0;
          }
        };

        src.connect(proc);
        proc.connect(gain);
        gain.connect(ctx.destination);
        if (ctx.state === 'suspended') await ctx.resume();
      } catch {
        closeAudio();
        toast(translate('voice_error_generic', 'Could not start voice recording.'), 'error');
        return;
      }

      activeState = 'recording';
      startedAt = Date.now();
      ensureLiveBubble();
      updateMicButton();

      const updateTick = () => {
        if (activeState !== 'recording') return;
        // Single live indicator lives inside the chat bubble (no duplicate strip above input)
        setStatus('', { hideBar: true, showProgress: false });
        sendLiveSnapshot();
      };
      updateTick();
      tickTimer = setInterval(updateTick, 250);
      maxStopTimer = setTimeout(() => {
        if (activeState === 'recording') stop(false);
      }, MAX_RECORD_MS);
    };

    const stop = async (autoSubmit = false) => {
      if (activeState !== 'recording') return;

      // Snapshot audio BEFORE stopping media tracks
      const finalChunks = segChunks.slice();
      const finalSamples = segSamples;
      const hadNewSpeech =
        (speechSamples > lastAppliedSpeechSamples + 1600) ||
        (!getCombinedSpoken() && softSamples >= 4000);
      const mySeq = ++reqSeq;
      if (liveAbort) {
        try { liveAbort.abort(); } catch {}
        liveAbort = null;
      }
      liveInFlight = false;
      closeAudio();

      activeState = 'finalizing';
      updateMicButton();

      if (hadNewSpeech && finalSamples >= 3200) {
        setStatus('', { hideBar: true, showProgress: true });
        renderTranscript();
        const blob = encodeWavFromChunks16k(finalChunks, finalSamples);
        const finalCtrl = new AbortController();
        liveAbort = finalCtrl;
        try {
          const res = await transcribe(blob, finalCtrl.signal);
          if (mySeq !== reqSeq) return;
          const text = res && typeof res.text === 'string' ? res.text.trim() : '';
          if (typeof res?.language === 'string' && res.language) lastDetectedLang = res.language;
          if (text) currentSegmentText = text;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          if (!getCombinedSpoken()) {
            resetState();
            toast((err && err.message) || translate('voice_error_generic', 'Could not transcribe audio right now.'), 'error');
            return;
          }
        } finally {
          if (liveAbort === finalCtrl) liveAbort = null;
        }
      }

      const finalSpoken = getCombinedSpoken();
      const finalValue = [baseText, finalSpoken].filter(Boolean).join(' ').trim();
      resetState();
      inputEl.value = finalValue;
      inputEl.scrollLeft = inputEl.scrollWidth;

      if (!finalSpoken && !autoSubmit) {
        toast(translate('voice_empty', "Didn't catch that — please try speaking again."), 'info');
        return;
      }
      if (autoSubmit && finalValue && typeof onSubmitRequested === 'function') {
        onSubmitRequested();
      } else if (window.innerWidth > 768) {
        inputEl.focus();
      }
    };

    const cancel = () => {
      const restore = baseText;
      resetState();
      inputEl.value = restore;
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
    setStatus('', { hideBar: true, showProgress: false });

    return {
      toggle,
      start,
      stop,
      cancel,
      isActive: () => activeState !== 'idle',
      isRecording: () => activeState === 'recording',
    };
  }

  window.RentUpVoice = {
    createController,
    isSupported,
  };
})();
