// ============================================================
// RentUp — Cloud Auto-Detect Voice Input (Whisper Large v3 Turbo)
// Zero client model downloads; auto-detects 99+ languages (EN, HI, Hinglish, etc.)
// Uses Cloudflare Workers AI via rentup-api (/api/assistant/transcribe or /api/tenant/:token/transcribe)
// ============================================================
(function () {
  const MAX_RECORD_MS = 60000;
  const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
  const MIME_CANDIDATES = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];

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
      (typeof MediaRecorder === 'function' || typeof AudioContext === 'function' || typeof webkitAudioContext === 'function')
    );
  };

  const pickMimeType = () => {
    if (typeof MediaRecorder !== 'function' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    for (const mime of MIME_CANDIDATES) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch {}
    }
    return '';
  };

  const formatDuration = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  };

  // Encode Float32 PCM chunks into a 16 kHz mono 16-bit WAV blob (fallback if MediaRecorder unavailable)
  function encodeWav16k(chunks, inputRate) {
    const total = chunks.reduce((s, c) => s + c.length, 0);
    if (!total) return new Blob([], { type: 'audio/wav' });
    const merged = new Float32Array(total);
    let offset = 0;
    for (const c of chunks) { merged.set(c, offset); offset += c.length; }

    const ratio = inputRate / 16000;
    const outLen = Math.max(1, Math.floor(total / ratio));
    const pcm = new Int16Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const idx = i * ratio;
      const k = Math.floor(idx);
      const frac = idx - k;
      const a = merged[k] || 0;
      const b = merged[Math.min(k + 1, total - 1)] || a;
      const sample = Math.max(-1, Math.min(1, a + (b - a) * frac));
      pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }

    const buf = new ArrayBuffer(44 + pcm.length * 2);
    const view = new DataView(buf);
    const writeStr = (pos, str) => { for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + pcm.length * 2, true);
    writeStr(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true);
    view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, pcm.length * 2, true);
    new Int16Array(buf, 44).set(pcm);
    return new Blob([buf], { type: 'audio/wav' });
  }

  function createController(opts) {
    const {
      inputEl,
      micBtn,
      voiceBar,
      statusEl,
      onToast,
      onSubmitRequested,
      transcribe,
    } = opts;

    let activeState = 'idle'; // idle | recording | transcribing
    let micStream = null;
    let recorder = null;
    let recChunks = [];
    let audioCtx = null;
    let scriptNode = null;
    let sourceNode = null;
    let pcmChunks = [];
    let recordTimer = null;
    let maxStopTimer = null;
    let startedAt = 0;
    let activeAbort = null;
    let discarded = false;
    let submitWhenDone = false;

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

    const setStatus = (msg, { hideBar = false, showProgress = false, drawerStatus = '' } = {}) => {
      textEl.textContent = msg;
      voiceBar.classList.toggle('is-recording', activeState === 'recording');
      voiceBar.classList.toggle('is-loading', activeState === 'transcribing');
      voiceBar.hidden = hideBar;
      progressEl.hidden = !showProgress;
      if (statusEl) {
        statusEl.textContent = drawerStatus || (
          activeState === 'recording'
            ? translate('voice_listening', 'Listening...')
            : activeState === 'transcribing'
              ? translate('voice_processing', 'Transcribing...')
              : 'Ready'
        );
      }
    };

    const updateMicButton = () => {
      const recording = activeState === 'recording';
      const busy = activeState === 'transcribing';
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
      if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
      if (maxStopTimer) { clearTimeout(maxStopTimer); maxStopTimer = null; }
    };

    const stopMedia = () => {
      clearTimers();
      if (scriptNode) {
        try { scriptNode.onaudioprocess = null; scriptNode.disconnect(); } catch {}
        scriptNode = null;
      }
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch {}
        sourceNode = null;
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

    const resetIdle = () => {
      recorder = null;
      recChunks = [];
      pcmChunks = [];
      activeAbort = null;
      submitWhenDone = false;
      activeState = 'idle';
      updateMicButton();
      setStatus('', { hideBar: true, showProgress: false });
    };

    const processAudioBlob = async (blob, shouldSubmit) => {
      if (discarded) {
        resetIdle();
        return;
      }
      if (!blob || blob.size < 256) {
        resetIdle();
        toast(translate('voice_empty', "Didn't catch that — please try speaking again."), 'info');
        return;
      }
      if (blob.size > MAX_AUDIO_BYTES) {
        resetIdle();
        toast(translate('voice_too_large', 'Recording is too long. Please keep it under 60 seconds.'), 'error');
        return;
      }

      activeState = 'transcribing';
      activeAbort = new AbortController();
      updateMicButton();
      setStatus(translate('voice_processing', 'Transcribing...'), { showProgress: true });

      try {
        if (typeof transcribe !== 'function') {
          throw new Error('Transcription service is unavailable.');
        }
        const res = await transcribe(blob, activeAbort.signal);
        if (discarded) {
          resetIdle();
          return;
        }
        const text = res && typeof res.text === 'string' ? res.text.trim() : '';
        if (!text) {
          resetIdle();
          toast(translate('voice_empty', "Didn't catch that — please try speaking again."), 'info');
          return;
        }
        const existing = inputEl.value.trim();
        inputEl.value = existing ? `${existing} ${text}` : text;
        inputEl.scrollLeft = inputEl.scrollWidth;
        resetIdle();
        if (shouldSubmit && typeof onSubmitRequested === 'function') {
          onSubmitRequested();
        } else if (window.innerWidth > 768) {
          inputEl.focus();
        }
      } catch (err) {
        const aborted = err && err.name === 'AbortError';
        resetIdle();
        if (!aborted) {
          toast((err && err.message) || translate('voice_error_generic', 'Could not transcribe audio right now.'), 'error');
        }
      }
    };

    const start = async () => {
      if (activeState !== 'idle') return;
      if (!isSupported()) {
        toast(translate('voice_error_unsupported', 'Voice input requires a browser with microphone support.'), 'error');
        return;
      }

      discarded = false;
      submitWhenDone = false;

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
        const isPerm = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        const msg = isPerm
          ? translate('voice_error_perm', 'Microphone access was denied. Please allow mic permission in browser settings.')
          : translate('voice_error_generic', 'Could not access microphone.');
        toast(msg, 'error');
        return;
      }

      micStream = stream;
      startedAt = Date.now();
      activeState = 'recording';
      updateMicButton();

      const updateTimerLabel = () => {
        const elapsed = (Date.now() - startedAt) / 1000;
        setStatus(`${translate('voice_listening', 'Listening...')} ${formatDuration(elapsed)}`);
      };
      updateTimerLabel();
      recordTimer = setInterval(updateTimerLabel, 500);
      maxStopTimer = setTimeout(() => {
        if (activeState === 'recording') stop(false);
      }, MAX_RECORD_MS);

      try {
        if (typeof MediaRecorder === 'function') {
          recChunks = [];
          const mimeType = pickMimeType();
          const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
          recorder = mr;
          mr.addEventListener('dataavailable', (ev) => {
            if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
          });
          mr.addEventListener('stop', () => {
            const shouldSub = submitWhenDone;
            const rawType = (mr.mimeType || mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
            const blob = new Blob(recChunks, { type: rawType });
            recChunks = [];
            stopMedia();
            processAudioBlob(blob, shouldSub);
          });
          mr.addEventListener('error', () => {
            stopMedia();
            resetIdle();
            toast(translate('voice_error_generic', 'Microphone recording failed.'), 'error');
          });
          mr.start();
          return;
        }
      } catch {
        recorder = null;
        recChunks = [];
      }

      // Fallback: 16 kHz mono WAV recorder via AudioContext
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtx = ctx;
        const src = ctx.createMediaStreamSource(stream);
        sourceNode = src;
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        scriptNode = proc;
        pcmChunks = [];
        proc.onaudioprocess = (ev) => {
          if (activeState !== 'recording') return;
          const ch = ev.inputBuffer.getChannelData(0);
          pcmChunks.push(new Float32Array(ch));
        };
        src.connect(proc);
        proc.connect(ctx.destination);
        if (ctx.state === 'suspended') await ctx.resume();
      } catch {
        stopMedia();
        resetIdle();
        toast(translate('voice_error_generic', 'Could not start voice recording.'), 'error');
      }
    };

    const stop = (autoSubmit = false) => {
      if (activeState !== 'recording') return;
      submitWhenDone = Boolean(autoSubmit);
      clearTimers();

      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
          return;
        } catch {}
      }

      const rate = audioCtx ? audioCtx.sampleRate : 48000;
      const chunks = pcmChunks;
      pcmChunks = [];
      stopMedia();
      processAudioBlob(encodeWav16k(chunks, rate), submitWhenDone);
    };

    const cancel = () => {
      discarded = true;
      submitWhenDone = false;
      clearTimers();
      if (activeAbort) {
        try { activeAbort.abort(); } catch {}
        activeAbort = null;
      }
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch {}
      }
      stopMedia();
      resetIdle();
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
