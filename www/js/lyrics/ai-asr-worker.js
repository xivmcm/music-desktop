/**
 * GlassPlayer - Web Worker for Local GigaAM v3 E2E CTC INT8 ONNX Inference
 * Loads onnxruntime-web & model weights from the local anti-CORS model bridge.
 */
'use strict';

const SAMPLE_RATE = 16000;
const N_FFT = 320;
const HOP_LENGTH = 160;
const N_MELS = 64;
const N_FREQ_BINS = 161;
const CLAMP_MIN = 1e-9;
const CLAMP_MAX = 1e9;
const FRAME_SEC = 0.04;

let ortLoaded = false;
let session = null;
let cachedHann = null;
let cachedCos = null;
let cachedSin = null;
let cachedFbank = null;

function getHannWindow() {
  if (cachedHann) return cachedHann;
  cachedHann = new Float32Array(N_FFT);
  for (let n = 0; n < N_FFT; n++) {
    cachedHann[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / N_FFT));
  }
  return cachedHann;
}

function getDftTables() {
  if (cachedCos && cachedSin) return { cos: cachedCos, sin: cachedSin };
  cachedCos = new Float32Array(N_FREQ_BINS * N_FFT);
  cachedSin = new Float32Array(N_FREQ_BINS * N_FFT);
  const twoPiOverN = (2 * Math.PI) / N_FFT;
  for (let k = 0; k < N_FREQ_BINS; k++) {
    const rowOffset = k * N_FFT;
    for (let n = 0; n < N_FFT; n++) {
      const angle = twoPiOverN * k * n;
      cachedCos[rowOffset + n] = Math.cos(angle);
      cachedSin[rowOffset + n] = Math.sin(angle);
    }
  }
  return { cos: cachedCos, sin: cachedSin };
}

function hzToMelHtk(hz) {
  return 2595 * Math.log10(1 + hz / 700);
}

function melToHzHtk(mel) {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

function getHtkMelFilterbank() {
  if (cachedFbank) return cachedFbank;
  const melMin = hzToMelHtk(0);
  const melMax = hzToMelHtk(SAMPLE_RATE / 2);
  const melPoints = new Float32Array(N_MELS + 2);
  for (let i = 0; i < N_MELS + 2; i++) {
    melPoints[i] = melToHzHtk(melMin + ((melMax - melMin) * i) / (N_MELS + 1));
  }
  const fftFreqs = new Float32Array(N_FREQ_BINS);
  for (let k = 0; k < N_FREQ_BINS; k++) {
    fftFreqs[k] = (k * SAMPLE_RATE) / N_FFT;
  }
  cachedFbank = new Float32Array(N_MELS * N_FREQ_BINS);
  for (let m = 0; m < N_MELS; m++) {
    const left = melPoints[m];
    const center = melPoints[m + 1];
    const right = melPoints[m + 2];
    const upDenom = Math.max(1e-9, center - left);
    const downDenom = Math.max(1e-9, right - center);
    const rowOffset = m * N_FREQ_BINS;
    for (let k = 0; k < N_FREQ_BINS; k++) {
      const f = fftFreqs[k];
      if (f >= left && f <= center) cachedFbank[rowOffset + k] = (f - left) / upDenom;
      else if (f > center && f <= right) cachedFbank[rowOffset + k] = (right - f) / downDenom;
    }
  }
  return cachedFbank;
}

function computeGigaamV3LogMel(pcm16k) {
  if (!pcm16k || pcm16k.length < N_FFT) {
    return { features: new Float32Array(N_MELS), numFrames: 1 };
  }
  const numFrames = Math.floor((pcm16k.length - N_FFT) / HOP_LENGTH) + 1;
  const features = new Float32Array(N_MELS * numFrames);
  const hann = getHannWindow();
  const { cos, sin } = getDftTables();
  const fbank = getHtkMelFilterbank();
  const frameBuf = new Float32Array(N_FFT);
  const powerBuf = new Float32Array(N_FREQ_BINS);

  for (let f = 0; f < numFrames; f++) {
    const start = f * HOP_LENGTH;
    for (let n = 0; n < N_FFT; n++) {
      frameBuf[n] = pcm16k[start + n] * hann[n];
    }
    for (let k = 0; k < N_FREQ_BINS; k++) {
      const rowOffset = k * N_FFT;
      let re = 0;
      let im = 0;
      for (let n = 0; n < N_FFT; n++) {
        const v = frameBuf[n];
        re += v * cos[rowOffset + n];
        im -= v * sin[rowOffset + n];
      }
      powerBuf[k] = re * re + im * im;
    }
    for (let m = 0; m < N_MELS; m++) {
      const fbOffset = m * N_FREQ_BINS;
      let energy = 0;
      for (let k = 0; k < N_FREQ_BINS; k++) {
        const w = fbank[fbOffset + k];
        if (w > 0) energy += powerBuf[k] * w;
      }
      const clamped = energy < CLAMP_MIN ? CLAMP_MIN : (energy > CLAMP_MAX ? CLAMP_MAX : energy);
      features[m * numFrames + f] = Math.log(clamped);
    }
  }
  return { features, numFrames };
}

function decodeGigaamCtcToLrc(logProbs, timeSteps, numClasses, vocab, chunkOffsetSec) {
  const blankIdx = numClasses - 1;
  const tokens = [];
  let prevId = -1;

  for (let t = 0; t < timeSteps; t++) {
    const offset = t * numClasses;
    let bestId = 0;
    let bestVal = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      const val = logProbs[offset + c];
      if (val > bestVal) {
        bestVal = val;
        bestId = c;
      }
    }
    if (bestId !== prevId) {
      if (bestId !== blankIdx) {
        const piece = vocab[bestId] || '';
        if (piece && piece !== '<unk>' && piece !== '<blk>') {
          tokens.push({ piece, time: chunkOffsetSec + t * FRAME_SEC });
        }
      }
      prevId = bestId;
    }
  }

  if (!tokens.length) return { lines: [], text: '' };

  const words = [];
  let curWord = '';
  let curStart = tokens[0].time;
  let curEnd = tokens[0].time;

  for (const tk of tokens) {
    const isNewWord = tk.piece.startsWith('▁') || tk.piece.startsWith(' ');
    const cleaned = tk.piece.replace(/^▁+/, '').replace(/▁/g, ' ');
    if (isNewWord && curWord.trim()) {
      words.push({ text: curWord.trim(), start: curStart, end: curEnd });
      curWord = cleaned;
      curStart = tk.time;
      curEnd = tk.time;
    } else {
      if (!curWord) curStart = tk.time;
      curWord += cleaned;
      curEnd = tk.time;
    }
  }
  if (curWord.trim()) {
    words.push({ text: curWord.trim(), start: curStart, end: curEnd });
  }

  const lines = [];
  let lineWords = [];
  let lineStart = 0;
  let lineChars = 0;

  const flush = () => {
    if (!lineWords.length) return;
    const text = lineWords.join(' ').replace(/\s+([,.!?;:])/g, '$1').trim();
    if (text) lines.push({ time: Math.round(lineStart * 100) / 100, text });
    lineWords = [];
    lineChars = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prevW = i > 0 ? words[i - 1] : null;
    if (prevW && w.start - prevW.end > 0.7 && lineWords.length > 0) flush();
    if (!lineWords.length) lineStart = w.start;
    lineWords.push(w.text);
    lineChars += w.text.length + 1;
    if (/[.!?…]$/.test(w.text) || (/[,;:]$/.test(w.text) && lineChars >= 28) || lineChars >= 44) {
      flush();
    }
  }
  flush();

  return { lines, text: lines.map(l => l.text).join('\n') };
}

self.onmessage = async (evt) => {
  const data = evt.data || {};
  const { reqId, type } = data;

  try {
    if (type === 'init') {
      const baseUrl = data.baseUrl;
      if (!ortLoaded) {
        self.importScripts(`${baseUrl}ort.wasm.min.js`);
        ortLoaded = true;
      }
      if (!self.ort) throw new Error('ONNX Runtime Web не загрузился');
      self.ort.env.wasm.numThreads = 1;
      self.ort.env.wasm.simd = true;
      self.ort.env.wasm.proxy = false;
      self.ort.env.wasm.wasmPaths = baseUrl;

      if (!session) {
        session = await self.ort.InferenceSession.create(`${baseUrl}v3_e2e_ctc.int8.onnx`, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'basic'
        });
      }
      self.postMessage({ reqId, ok: true, inputs: session.inputNames, outputs: session.outputNames });
      return;
    }

    if (type === 'transcribe-chunk') {
      if (!session) throw new Error('Сессия GigaAM v3 не инициализирована');
      const { pcm, chunkOffsetSec = 0, vocab = [] } = data;
      const { features, numFrames } = computeGigaamV3LogMel(pcm);

      const featTensor = new self.ort.Tensor('float32', features, [1, N_MELS, numFrames]);
      const lenTensor = new self.ort.Tensor('int64', BigInt64Array.from([BigInt(numFrames)]), [1]);

      const inputMap = {};
      const inputNames = session.inputNames || ['features', 'feature_lengths'];
      inputMap[inputNames[0]] = featTensor;
      if (inputNames[1]) inputMap[inputNames[1]] = lenTensor;

      const outputs = await session.run(inputMap);
      const outName = session.outputNames?.[0] || Object.keys(outputs)[0];
      const logProbsTensor = outputs[outName];
      const dims = logProbsTensor.dims || [1, 0, 257];
      const timeSteps = dims.length === 3 ? dims[1] : dims[0];
      const numClasses = dims.length === 3 ? dims[2] : dims[1];

      const decoded = decodeGigaamCtcToLrc(logProbsTensor.data, timeSteps, numClasses, vocab, chunkOffsetSec);
      self.postMessage({ reqId, ok: true, lines: decoded.lines, text: decoded.text });
      return;
    }

    self.postMessage({ reqId, ok: false, error: `Unknown message type: ${type}` });
  } catch (err) {
    self.postMessage({ reqId, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
