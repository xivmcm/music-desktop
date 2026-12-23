/**
 * GlassPlayer - Local On-Demand AI Lyrics Recognizer (GigaAM v3 E2E CTC INT8 ONNX)
 * Namespace: window.GP.AiAsr
 * Pure-JS HTK 64-bin Log-Mel preprocessor, CTC greedy decoder with LRC timestamps,
 * silence-aware audio chunker, and Web Worker session manager.
 */
(function (window) {
  'use strict';

  const SAMPLE_RATE = 16000;
  const N_FFT = 320;
  const HOP_LENGTH = 160;
  const N_MELS = 64;
  const N_FREQ_BINS = Math.floor(N_FFT / 2) + 1; // 161
  const CLAMP_MIN = 1e-9;
  const CLAMP_MAX = 1e9;
  const SUBSAMPLING_FACTOR = 4;
  const FRAME_SEC = (HOP_LENGTH * SUBSAMPLING_FACTOR) / SAMPLE_RATE; // 0.04s

  let cachedHann = null;
  let cachedCos = null;
  let cachedSin = null;
  let cachedFbank = null;
  let activeWorker = null;
  let activeWorkerBlobUrl = null;
  let activeCancelFlag = false;
  let cachedVocab = null;
  let progressSubscribed = false;
  const downloadProgressListeners = new Set();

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
    const fMin = 0;
    const fMax = SAMPLE_RATE / 2;
    const melMin = hzToMelHtk(fMin);
    const melMax = hzToMelHtk(fMax);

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
        let weight = 0;
        if (f >= left && f <= center) {
          weight = (f - left) / upDenom;
        } else if (f > center && f <= right) {
          weight = (right - f) / downDenom;
        }
        cachedFbank[rowOffset + k] = weight;
      }
    }
    return cachedFbank;
  }

  /**
   * Computes GigaAM v3 log-mel spectrogram matching onnx-asr (center=false, 64 HTK mels, n_fft=320, hop=160).
   * Returns { features: Float32Array ([1, 64, numFrames]), numFrames, nMels }.
   */
  function computeGigaamV3LogMel(pcm16k) {
    if (!pcm16k || pcm16k.length < N_FFT) {
      return { features: new Float32Array(N_MELS), numFrames: 1, nMels: N_MELS };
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

    return { features, numFrames, nMels: N_MELS };
  }

  /**
   * Parses SentencePiece vocab.txt ("<token> <id>" per line) into an array indexed by token ID.
   */
  function parseVocabText(vocabText) {
    const map = [];
    String(vocabText || '').split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const lastSpace = trimmed.lastIndexOf(' ');
      if (lastSpace === -1) return;
      const token = trimmed.slice(0, lastSpace);
      const id = parseInt(trimmed.slice(lastSpace + 1), 10);
      if (Number.isFinite(id) && id >= 0) {
        map[id] = token;
      }
    });
    return map;
  }

  function formatLrcTimestamp(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    const whole = Math.floor(rem);
    const hundredths = Math.floor((rem - whole) * 100);
    return `[${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}]`;
  }

  /**
   * Decodes CTC log-probabilities [1, T, C] with greedy collapse into timestamped lyric lines & LRC.
   */
  function decodeGigaamCtcToLrc(logProbs, timeSteps, numClasses, vocab, chunkOffsetSec = 0) {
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

    if (!tokens.length) return { lines: [], lrc: '', text: '' };

    // Group SentencePiece tokens into words with start time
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

    // Group words into readable lyric lines by punctuation, pause > 0.7s, or length > 44 chars
    const lines = [];
    let lineWords = [];
    let lineStart = 0;
    let lineChars = 0;

    const flushLine = () => {
      if (!lineWords.length) return;
      const lineText = lineWords.join(' ').replace(/\s+([,.!?;:])/g, '$1').trim();
      if (lineText) {
        lines.push({
          time: Math.round(lineStart * 100) / 100,
          text: lineText
        });
      }
      lineWords = [];
      lineChars = 0;
    };

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const prevW = i > 0 ? words[i - 1] : null;
      if (prevW && w.start - prevW.end > 0.7 && lineWords.length > 0) {
        flushLine();
      }
      if (!lineWords.length) lineStart = w.start;
      lineWords.push(w.text);
      lineChars += w.text.length + 1;

      const endsSentence = /[.!?…]$/.test(w.text);
      const endsClause = /[,;:]$/.test(w.text) && lineChars >= 28;
      if (endsSentence || endsClause || lineChars >= 44) {
        flushLine();
      }
    }
    flushLine();

    const lrc = lines.map(l => `${formatLrcTimestamp(l.time)}${l.text}`).join('\n');
    const text = lines.map(l => l.text).join('\n');
    return { lines, lrc, text };
  }

  /**
   * Splits 16kHz PCM into ~22s chunks cutting near local silence (minimum RMS energy).
   */
  function splitPcmIntoChunks(pcm16k, targetSec = 22, searchWindowSec = 2) {
    const targetSamples = targetSec * SAMPLE_RATE;
    const windowSamples = searchWindowSec * SAMPLE_RATE;
    const total = pcm16k.length;
    if (total <= targetSamples + windowSamples) {
      return [{ pcm: pcm16k, offsetSec: 0 }];
    }

    const chunks = [];
    let pos = 0;
    const rmsWin = Math.floor(SAMPLE_RATE * 0.2);

    while (pos < total) {
      if (total - pos <= targetSamples + windowSamples) {
        chunks.push({ pcm: pcm16k.subarray(pos), offsetSec: pos / SAMPLE_RATE });
        break;
      }

      const nominal = pos + targetSamples;
      const searchStart = Math.max(pos + SAMPLE_RATE * 8, nominal - windowSamples);
      const searchEnd = Math.min(total - SAMPLE_RATE * 2, nominal + windowSamples);

      let bestSplit = nominal;
      let bestEnergy = Infinity;
      for (let idx = searchStart; idx < searchEnd; idx += rmsWin) {
        let energy = 0;
        const end = Math.min(searchEnd, idx + rmsWin);
        for (let s = idx; s < end; s += 4) {
          const v = pcm16k[s];
          energy += v * v;
        }
        if (energy < bestEnergy) {
          bestEnergy = energy;
          bestSplit = idx;
        }
      }

      chunks.push({ pcm: pcm16k.subarray(pos, bestSplit), offsetSec: pos / SAMPLE_RATE });
      pos = bestSplit;
    }

    return chunks;
  }

  async function getStatus() {
    if (typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.aiAsrStatus === 'function') {
      return await window.electronAPI.aiAsrStatus();
    }
    return {
      installed: false,
      downloading: false,
      supported: false,
      modelName: 'GigaAM v3 E2E CTC (RU)',
      reason: 'Локальная модель доступна в десктоп-приложении GlassPlayer.'
    };
  }

  function onDownloadProgress(cb) {
    if (typeof cb !== 'function') return () => {};
    downloadProgressListeners.add(cb);
    if (!progressSubscribed && typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.onAiAsrDownloadProgress === 'function') {
      progressSubscribed = true;
      window.electronAPI.onAiAsrDownloadProgress((data) => {
        downloadProgressListeners.forEach((listener) => {
          try { listener(data); } catch (_) {}
        });
      });
    }
    return () => downloadProgressListeners.delete(cb);
  }

  async function downloadModel() {
    if (!window.electronAPI || typeof window.electronAPI.aiAsrDownload !== 'function') {
      return { ok: false, error: 'Недоступно в веб-версии' };
    }
    return await window.electronAPI.aiAsrDownload();
  }

  async function cancelDownload() {
    if (window.electronAPI && typeof window.electronAPI.aiAsrCancelDownload === 'function') {
      return await window.electronAPI.aiAsrCancelDownload();
    }
    return { ok: false };
  }

  async function deleteModel() {
    cancelTranscription();
    if (activeWorker) {
      try { activeWorker.terminate(); } catch (_) {}
      activeWorker = null;
    }
    cachedVocab = null;
    if (window.electronAPI && typeof window.electronAPI.aiAsrDeleteModel === 'function') {
      return await window.electronAPI.aiAsrDeleteModel();
    }
    return { ok: false };
  }

  async function extractTrackPcm16k(track, onStage) {
    if (!track) throw new Error('Трек не выбран');
    if (typeof onStage === 'function') onStage('Загрузка аудиопотока...');

    let arrayBuffer = null;
    if (typeof window !== 'undefined' && typeof window.fetchTrackAudioBuffer === 'function') {
      const audioData = await window.fetchTrackAudioBuffer(track, onStage);
      arrayBuffer = audioData.arrayBuffer;
    } else if (track.blobUrl || track.source === 'local') {
      const url = track.blobUrl || track.streamUrl;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Ошибка чтения локального файла (HTTP ${res.status})`);
      arrayBuffer = await res.arrayBuffer();
    } else {
      let targetUrl = null;
      const scEngine = window.DirectSoundCloudEngine || window.GP?.DirectSoundCloudEngine;
      if (track.source === 'soundcloud' && scEngine && typeof scEngine.resolveStreamUrl === 'function') {
        try {
          targetUrl = await scEngine.resolveStreamUrl(track);
        } catch (_) {}
      }
      if (!targetUrl && typeof window.getAudioStreamUrl === 'function') {
        targetUrl = window.getAudioStreamUrl(track);
      }
      if (!targetUrl) throw new Error('Не удалось получить URL аудиопотока');

      if (window.electronAPI && typeof window.electronAPI.aiAsrFetchAudio === 'function') {
        const res = await window.electronAPI.aiAsrFetchAudio({ url: targetUrl });
        if (!res || !res.ok || !res.data) {
          throw new Error(res?.error || 'Не удалось скачать аудиопоток');
        }
        const bytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data);
        arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      } else {
        const res = await fetch(targetUrl);
        if (!res.ok) throw new Error(`Ошибка загрузки аудио (HTTP ${res.status})`);
        arrayBuffer = await res.arrayBuffer();
      }
    }

    if (typeof onStage === 'function') onStage('Подготовка аудио (16 kHz)...');
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const decodeCtx = new AudioCtx();
    let decoded;
    try {
      try {
        decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
      } catch (decodeErr) {
        const proxyUrl = (track.source !== 'local' && !track.blobUrl && typeof window.getAudioStreamUrl === 'function')
          ? window.getAudioStreamUrl(track)
          : '';
        if (proxyUrl) {
          const pRes = await fetch(proxyUrl);
          if (!pRes.ok) throw decodeErr;
          const pAb = await pRes.arrayBuffer();
          decoded = await decodeCtx.decodeAudioData(pAb);
        } else {
          throw decodeErr;
        }
      }
    } finally {
      try { await decodeCtx.close(); } catch (_) {}
    }

    const offlineLen = Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE));
    const offlineCtx = new OfflineAudioContext(1, offlineLen, SAMPLE_RATE);
    const src = offlineCtx.createBufferSource();
    src.buffer = decoded;
    src.connect(offlineCtx.destination);
    src.start(0);
    const rendered = await offlineCtx.startRendering();
    return rendered.getChannelData(0);
  }

  function buildInlineAsrWorkerSource() {
    return `'use strict';
const SAMPLE_RATE = ${SAMPLE_RATE};
const N_FFT = ${N_FFT};
const HOP_LENGTH = ${HOP_LENGTH};
const N_MELS = ${N_MELS};
const N_FREQ_BINS = ${N_FREQ_BINS};
const CLAMP_MIN = ${CLAMP_MIN};
const CLAMP_MAX = ${CLAMP_MAX};
const FRAME_SEC = ${FRAME_SEC};

let ortLoaded = false;
let session = null;
let cachedHann = null;
let cachedCos = null;
let cachedSin = null;
let cachedFbank = null;

${getHannWindow.toString()}
${getDftTables.toString()}
${hzToMelHtk.toString()}
${melToHzHtk.toString()}
${getHtkMelFilterbank.toString()}
${computeGigaamV3LogMel.toString()}
${formatLrcTimestamp.toString()}
${decodeGigaamCtcToLrc.toString()}

self.onmessage = async (evt) => {
  const data = evt.data || {};
  const { reqId, type } = data;
  try {
    if (type === 'init') {
      const baseUrl = data.baseUrl;
      if (!ortLoaded) {
        self.importScripts(baseUrl + 'ort.wasm.min.js');
        ortLoaded = true;
      }
      if (!self.ort) throw new Error('ONNX Runtime Web не загрузился');
      self.ort.env.wasm.numThreads = 1;
      self.ort.env.wasm.simd = true;
      self.ort.env.wasm.proxy = false;
      self.ort.env.wasm.wasmPaths = baseUrl;
      if (!session) {
        session = await self.ort.InferenceSession.create(baseUrl + 'v3_e2e_ctc.int8.onnx', {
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
    self.postMessage({ reqId, ok: false, error: 'Unknown message type: ' + type });
  } catch (err) {
    self.postMessage({ reqId, ok: false, error: err && err.message ? err.message : String(err) });
  }
};`;
  }

  async function ensureWorker(baseUrl) {
    if (activeWorker) return activeWorker;
    const isFileProto = typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
    const tryBlobWorker = async () => {
      let code = '';
      if (baseUrl) {
        try {
          const wRes = await fetch(`${baseUrl}ai-asr-worker.js`);
          if (wRes.ok) {
            code = await wRes.text();
          }
        } catch (_) {}
      }
      if (!code) {
        // Fallback for legacy main.js that does not yet expose /__gp_ai_models/ai-asr-worker.js
        code = buildInlineAsrWorkerSource();
      }
      const blob = new Blob([code], { type: 'application/javascript' });
      activeWorkerBlobUrl = URL.createObjectURL(blob);
      activeWorker = new Worker(activeWorkerBlobUrl);
      return activeWorker;
    };

    if (isFileProto && baseUrl) {
      return await tryBlobWorker();
    }
    try {
      activeWorker = new Worker('js/lyrics/ai-asr-worker.js');
      return activeWorker;
    } catch (err) {
      return await tryBlobWorker();
    }
  }

  function callWorker(worker, message, transferList = []) {
    return new Promise((resolve, reject) => {
      const reqId = `asr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const onMsg = (evt) => {
        const data = evt.data;
        if (!data || data.reqId !== reqId) return;
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        if (data.ok) resolve(data);
        else reject(new Error(data.error || 'Worker ASR error'));
      };
      const onErr = (err) => {
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        reject(new Error(err.message || 'Ошибка Web Worker'));
      };
      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', onErr);
      worker.postMessage({ ...message, reqId }, transferList);
    });
  }

  function cancelTranscription() {
    activeCancelFlag = true;
    if (activeWorker) {
      try { activeWorker.terminate(); } catch (_) {}
      activeWorker = null;
    }
    if (activeWorkerBlobUrl) {
      try { URL.revokeObjectURL(activeWorkerBlobUrl); } catch (_) {}
      activeWorkerBlobUrl = null;
    }
  }

  /**
   * Runs full local transcription for a track using GigaAM v3 E2E CTC INT8 ONNX.
   */
  async function transcribeTrack(track, { onProgress } = {}) {
    activeCancelFlag = false;
    const status = await getStatus();
    if (!status.installed) {
      throw new Error('Локальная модель GigaAM v3 ещё не скачана');
    }

    const baseUrl = `http://127.0.0.1:${status.bridgePort || 19527}/__gp_ai_models/`;
    if (!cachedVocab) {
      const vocabRes = await fetch(`${baseUrl}v3_e2e_ctc_vocab.txt`);
      if (!vocabRes.ok) throw new Error('Не удалось прочитать словарь модели');
      cachedVocab = parseVocabText(await vocabRes.text());
    }

    const pcm = await extractTrackPcm16k(track, (stage) => {
      if (typeof onProgress === 'function') onProgress({ percent: 5, stage, linesSoFar: [] });
    });
    if (activeCancelFlag) throw new Error('CANCELLED');

    const chunks = splitPcmIntoChunks(pcm, 22, 2);
    const worker = await ensureWorker(baseUrl);

    if (typeof onProgress === 'function') {
      onProgress({ percent: 10, stage: 'Запуск модели GigaAM v3...', linesSoFar: [] });
    }
    await callWorker(worker, { type: 'init', baseUrl });
    if (activeCancelFlag) throw new Error('CANCELLED');

    const allLines = [];
    for (let i = 0; i < chunks.length; i++) {
      if (activeCancelFlag) throw new Error('CANCELLED');
      const chunk = chunks[i];
      const copy = new Float32Array(chunk.pcm);
      const pct = Math.round(12 + ((i / chunks.length) * 84));
      if (typeof onProgress === 'function') {
        onProgress({
          percent: pct,
          stage: `Распознавание фрагмента ${i + 1} из ${chunks.length}...`,
          linesSoFar: allLines.slice()
        });
      }

      const res = await callWorker(worker, {
        type: 'transcribe-chunk',
        pcm: copy,
        chunkOffsetSec: chunk.offsetSec,
        vocab: cachedVocab
      }, [copy.buffer]);

      if (Array.isArray(res.lines) && res.lines.length) {
        allLines.push(...res.lines);
      }
    }

    const lrc = allLines.map(l => `${formatLrcTimestamp(l.time)}${l.text}`).join('\n');
    const plainText = allLines.map(l => l.text).join('\n');

    if (typeof onProgress === 'function') {
      onProgress({ percent: 100, stage: 'Готово', linesSoFar: allLines });
    }

    if (!allLines.length) {
      throw new Error('Вокал не распознан (инструментальный трек или низкая громкость голоса)');
    }

    return {
      format: 'lrc',
      lyrics: lrc,
      plainText,
      source: 'GigaAM v3 AI',
      isAiGenerated: true
    };
  }

  window.GP = window.GP || {};
  window.GP.AiAsr = {
    SAMPLE_RATE,
    N_FFT,
    HOP_LENGTH,
    N_MELS,
    FRAME_SEC,
    computeGigaamV3LogMel,
    parseVocabText,
    formatLrcTimestamp,
    decodeGigaamCtcToLrc,
    splitPcmIntoChunks,
    buildInlineAsrWorkerSource,
    getStatus,
    onDownloadProgress,
    downloadModel,
    cancelDownload,
    deleteModel,
    transcribeTrack,
    cancelTranscription
  };
})(typeof window !== 'undefined' ? window : global);
