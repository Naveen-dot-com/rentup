// RentUp TinyASR AudioWorklet — resamples device microphone audio to 16 kHz mono 40 ms chunks
// Adapted from dkaraush/tinyasr (Apache 2.0) as a same-origin module for strict CSP.
class RentUpTinyAsrResampler extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.phase = 0;
    this.prevRaw = 0;
    this.prevFiltered = 0;
    this.out = [];
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;

    const r = this.ratio;
    const n = channel.length;
    const filtered = new Float32Array(n);

    for (let j = 0; j < n; j++) {
      const a = j > 0 ? channel[j - 1] : this.prevRaw;
      const b = channel[j];
      const d = j + 1 < n ? channel[j + 1] : channel[j];
      filtered[j] = r >= 2 ? (a + b + d) / 3 : b;
    }

    let t = this.phase;
    while (t < n - 1) {
      const k = Math.floor(t);
      const frac = t - k;
      const a = k < 0 ? this.prevFiltered : filtered[k];
      this.out.push(a + (filtered[k + 1] - a) * frac);
      t += r;
    }

    this.phase = t - n;
    this.prevRaw = channel[n - 1];
    this.prevFiltered = filtered[n - 1];

    if (this.out.length >= 640) {
      const chunk = Float32Array.from(this.out);
      this.out = [];
      this.port.postMessage(chunk, [chunk.buffer]);
    }
    return true;
  }
}

registerProcessor('rentup-tinyasr-resampler', RentUpTinyAsrResampler);
