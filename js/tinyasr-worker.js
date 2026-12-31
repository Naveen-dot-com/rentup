// RentUp TinyASR Web Worker — single-threaded SIMD128 WASM (no SharedArrayBuffer/COOP required)
// Uses dkaraush/tinyasr runtime (Apache 2.0) on device so no audio leaves the browser.
const BEAM = 1;
const decoder = new TextDecoder();
const encoder = new TextEncoder();

let compiledMod = null;
let x = null;
let MEM = null;
let vad = null;
let para = null;
const models = {};
let S = 0;
let M = 0;

let lidEx = null;
let lidMem = null;
let lidH = 0;
let lidN = 0;

function readCString(memory, ptr) {
  if (!ptr) return null;
  const view = new Uint8Array(memory.buffer);
  let end = ptr;
  while (end < view.length && view[end] !== 0) end++;
  return decoder.decode(view.subarray(ptr, end));
}

function putBytes(ex, memory, bytes) {
  const ptr = ex.tinyasr_alloc(bytes.length);
  new Uint8Array(memory.buffer).set(bytes, ptr);
  return [ptr, bytes.length];
}

function putCString(ex, memory, s) {
  return putBytes(ex, memory, encoder.encode(String(s || '') + '\0'));
}

function freeBytes(ex, pair) {
  ex.tinyasr_dealloc(pair[0], pair[1]);
}

function withPcm(samples, fn) {
  const ptr = x.tinyasr_alloc(samples.length * 4);
  new Float32Array(MEM.buffer, ptr, samples.length).set(samples);
  try {
    return fn(ptr);
  } finally {
    x.tinyasr_dealloc(ptr, samples.length * 4);
  }
}

function parseEvents(ptr) {
  const raw = readCString(MEM, ptr);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadModel(file, buf) {
  if (models[file]) return;
  const modelBytes = putBytes(x, MEM, new Uint8Array(buf));
  const vadBytes = putBytes(x, MEM, vad);
  const errPtr = x.tinyasr_alloc(256);
  new Uint8Array(MEM.buffer)[errPtr] = 0;
  const handle = x.tinyasr_load(modelBytes[0], modelBytes[1], vadBytes[0], vadBytes[1], errPtr, 256);
  freeBytes(x, modelBytes);
  freeBytes(x, vadBytes);
  const errMsg = readCString(MEM, errPtr);
  x.tinyasr_dealloc(errPtr, 256);
  if (!handle) throw new Error(errMsg || `Could not load speech model: ${file}`);
  if (para) {
    const paraBytes = putBytes(x, MEM, para);
    const paraErr = x.tinyasr_alloc(256);
    new Uint8Array(MEM.buffer)[paraErr] = 0;
    x.tinyasr_set_para(handle, paraBytes[0], paraBytes[1], paraErr, 256);
    freeBytes(x, paraBytes);
    x.tinyasr_dealloc(paraErr, 256);
  }
  models[file] = handle;
}

function createSession(modelHandle, lang) {
  const langBytes = putCString(x, MEM, lang);
  const errPtr = x.tinyasr_alloc(512);
  new Uint8Array(MEM.buffer)[errPtr] = 0;
  const ptr = x.tinyasr_session_new(modelHandle, langBytes[0], x.tinyasr_clock(), BEAM, 0, errPtr, 512);
  const errMsg = readCString(MEM, errPtr);
  freeBytes(x, langBytes);
  x.tinyasr_dealloc(errPtr, 512);
  if (!ptr) throw new Error(errMsg || `Could not start session for language "${lang}"`);
  return ptr;
}

function stopSession() {
  if (!S) return;
  const ev = parseEvents(x.tinyasr_session_finish(S));
  x.tinyasr_session_free(S);
  S = 0;
  if (ev.length) postMessage({ type: 'events', ev });
}

onmessage = (ev) => {
  const m = ev.data;
  try {
    if (m.type === 'init') {
      vad = new Uint8Array(m.vad);
      para = m.para ? new Uint8Array(m.para) : null;
      compiledMod = new WebAssembly.Module(m.wasm);
      const now = () => performance.now() / 1000;
      x = new WebAssembly.Instance(compiledMod, { env: { now } }).exports;
      MEM = x.memory;
      postMessage({ type: 'ready' });
    } else if (m.type === 'model') {
      loadModel(m.file, m.buf);
      postMessage({ type: 'loaded', file: m.file });
    } else if (m.type === 'lid_init') {
      if (!compiledMod) throw new Error('Engine not initialized');
      if (!lidH) {
        const now = () => performance.now() / 1000;
        lidEx = new WebAssembly.Instance(compiledMod, { env: { now } }).exports;
        lidMem = lidEx.memory;
        const b = new Uint8Array(m.model);
        const p = lidEx.tinylid_alloc(b.length);
        new Uint8Array(lidMem.buffer).set(b, p);
        lidH = lidEx.tinylid_load(p, b.length);
        lidEx.tinylid_dealloc(p, b.length);
        if (!lidH) throw new Error('Could not initialize language detector');
        lidN = lidEx.tinylid_num_languages(lidH);
      }
      const langs = [];
      for (let i = 0; i < lidN; i++) langs.push(readCString(lidMem, lidEx.tinylid_language(lidH, i)));
      postMessage({ type: 'lid_ready', langs });
    } else if (m.type === 'lid_predict') {
      if (!lidH || !lidN) {
        postMessage({ type: 'lid_probs', id: m.id, probs: null });
        return;
      }
      const a = lidEx.tinylid_alloc(m.x.length * 4);
      const o = lidEx.tinylid_alloc(lidN * 4);
      new Float32Array(lidMem.buffer, a, m.x.length).set(m.x);
      const rc = lidEx.tinylid_predict(lidH, a, m.x.length, 16000, 0, o);
      const probs = new Float32Array(lidMem.buffer, o, lidN).slice();
      lidEx.tinylid_dealloc(a, m.x.length * 4);
      lidEx.tinylid_dealloc(o, lidN * 4);
      postMessage({ type: 'lid_probs', id: m.id, probs: rc === 0 ? probs : null });
    } else if (m.type === 'start') {
      stopSession();
      M = models[m.file];
      if (!M) throw new Error(`Model not loaded: ${m.file}`);
      S = createSession(M, m.lang);
      postMessage({ type: 'started', lang: m.lang });
    } else if (m.type === 'audio') {
      if (!S) return;
      const ev = parseEvents(withPcm(m.x, (p) => x.tinyasr_session_push(S, p, m.x.length)));
      if (ev.length) postMessage({ type: 'events', ev });
    } else if (m.type === 'replay') {
      if (S) {
        x.tinyasr_session_free(S);
        S = 0;
      }
      M = models[m.file];
      if (!M) throw new Error(`Model not loaded: ${m.file}`);
      S = createSession(M, m.lang);
      const combined = [];
      for (const chunk of m.chunks || []) {
        combined.push(...parseEvents(withPcm(chunk, (p) => x.tinyasr_session_push(S, p, chunk.length))));
      }
      postMessage({ type: 'events', reset: true, ev: combined });
      if (m.finish) {
        stopSession();
        postMessage({ type: 'stopped' });
      }
    } else if (m.type === 'stop') {
      stopSession();
      postMessage({ type: 'stopped' });
    }
  } catch (err) {
    postMessage({ type: 'error', text: String((err && err.message) || err) });
  }
};
