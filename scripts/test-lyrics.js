/**
 * Unit tests for GlassPlayer Synced Lyrics & Karaoke Engine
 * (js/lyrics/lyrics-engine.js)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    passCount++;
  } else {
    console.error(`[FAIL] ${message}`);
    failCount++;
  }
}

// Mock DOM elements
class MockDOMElement {
  constructor(id = '', tagName = 'div') {
    this.id = id;
    this.tagName = tagName.toUpperCase();
    this.classList = {
      _classes: new Set(),
      add: (...classes) => classes.forEach(c => this.classList._classes.add(c)),
      remove: (...classes) => classes.forEach(c => this.classList._classes.delete(c)),
      contains: (c) => this.classList._classes.has(c),
      toggle: (c, state) => {
        if (state !== undefined) {
          if (state) this.classList._classes.add(c);
          else this.classList._classes.delete(c);
        } else {
          if (this.classList._classes.has(c)) this.classList._classes.delete(c);
          else this.classList._classes.add(c);
        }
      }
    };
    this.children = [];
    this._innerHTML = '';
    this.dataset = {};
    this.style = {};
    this.clientHeight = 400;
    this.offsetTop = 0;
    this.scrollTop = 0;
    this.listeners = {};
  }

  get className() {
    return Array.from(this.classList._classes).join(' ');
  }

  set className(val) {
    this.classList._classes = new Set((val || '').split(/\s+/).filter(Boolean));
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(val) {
    this._innerHTML = val;
    this.children = [];
  }

  appendChild(child) {
    this.children.push(child);
  }

  addEventListener(event, fn) {
    this.listeners[event] = this.listeners[event] || [];
    this.listeners[event].push(fn);
  }

  scrollTo(options) {
    this.scrollTop = options.top;
  }
}

const mockElements = {
  'lyrics-overlay': new MockDOMElement('lyrics-overlay'),
  'lyrics-ambient-bg': new MockDOMElement('lyrics-ambient-bg'),
  'lyrics-content': new MockDOMElement('lyrics-content'),
  'lyrics-track-title': new MockDOMElement('lyrics-track-title'),
  'lyrics-track-artist': new MockDOMElement('lyrics-track-artist'),
  'lyrics-track-cover': new MockDOMElement('lyrics-track-cover', 'img'),
  'lyrics-source-badge': new MockDOMElement('lyrics-source-badge'),
  'lyrics-close-btn': new MockDOMElement('lyrics-close-btn'),
  'lyrics-btn': new MockDOMElement('lyrics-btn'),
  'audio-player': {
    currentTime: 10,
    addEventListener: () => {},
    removeEventListener: () => {}
  }
};

const domEvents = {};
let rafId = 1;

const sandbox = {
  console,
  Math,
  Date,
  Set,
  Map,
  Array,
  Number,
  String,
  Object,
  Boolean,
  Promise,
  setTimeout,
  clearTimeout,
  requestAnimationFrame: (cb) => { cb(); return rafId++; },
  window: null,
  document: {
    readyState: 'complete',
    getElementById: (id) => mockElements[id] || null,
    createElement: (tag) => new MockDOMElement('', tag),
    addEventListener: (evt, fn) => {
      domEvents[evt] = domEvents[evt] || [];
      domEvents[evt].push(fn);
    }
  },
  localStorage: {
    _data: {},
    getItem: function (k) { return this._data[k] || null; },
    setItem: function (k, v) { this._data[k] = String(v); },
    removeItem: function (k) { delete this._data[k]; }
  },
  showToastNotification: () => {},
  playlist: [
    { id: 'track_1', title: 'Test Song', artist: 'Test Artist', thumbnail: 'thumb.jpg' }
  ],
  currentTrackIndex: 0,
  audioPlayer: mockElements['audio-player'],
  GP: {}
};

sandbox.window = sandbox;

console.log('====================================================');
console.log('     GLASSPLAYER JS/LYRICS-ENGINE UNIT TESTS        ');
console.log('====================================================\n');

// 1. Run utils.js first
const utilsCode = fs.readFileSync(path.join(__dirname, '../js/core/utils.js'), 'utf8');
vm.runInNewContext(utilsCode, sandbox);

// 2. Run lyrics-engine.js
const lyricsCode = fs.readFileSync(path.join(__dirname, '../js/lyrics/lyrics-engine.js'), 'utf8');
vm.runInNewContext(lyricsCode, sandbox);

assert(sandbox.GP && sandbox.GP.Lyrics, 'GP.Lyrics namespace exists');
assert(typeof sandbox.cleanLyricsQuery === 'function', 'cleanLyricsQuery function exists');
assert(typeof sandbox.syncLyricsToTime === 'function', 'syncLyricsToTime function exists');
assert(typeof sandbox.renderLRCLines === 'function', 'renderLRCLines function exists');
assert(typeof sandbox.openLyricsOverlay === 'function', 'openLyricsOverlay function exists');
assert(typeof sandbox.closeLyricsOverlay === 'function', 'closeLyricsOverlay function exists');
assert(typeof sandbox.lyricsState === 'object', 'lyricsState object exists');

// 3. Test cleanLyricsQuery
const query1 = sandbox.cleanLyricsQuery('MAYOT - 21 (Official Audio) #rap [HQ]', 'MAYOT');
assert(query1.artist === 'MAYOT', 'Artist parsed correctly from title');
assert(query1.songName === '21', 'Song name cleaned of labels and brackets');
assert(query1.directQuery === 'MAYOT 21', 'Direct query formulated cleanly');

// 4. Test renderLRCLines
const sampleLRC = [
  { time: 5, text: 'First line of the song' },
  { time: 10, text: 'Second line of the song' },
  { time: 15, text: 'Third line of the song' }
];

sandbox.lyricsState.lrcLines = sampleLRC;
sandbox.renderLRCLines(sampleLRC);

const content = mockElements['lyrics-content'];
assert(content.children.length === 3, 'renderLRCLines created 3 line DOM elements');
assert(content.children[0].dataset.time == '5', 'Line dataset time matches LRC');
assert(content.children[0].textContent === 'First line of the song', 'Line text matches LRC');

// 5. Test syncLyricsToTime (time synchronization and zero-overhead guard)
// Current time: 4s (before line 1)
sandbox.syncLyricsToTime(4);
assert(sandbox.lyricsState.lastActiveIdx === -1, 'Time 4s: no line is active');

// Current time: 6s (line 0 active)
sandbox.syncLyricsToTime(6);
assert(sandbox.lyricsState.lastActiveIdx === 0, 'Time 6s: line 0 is active');
assert(content.children[0].classList.contains('active'), 'Line 0 DOM element has "active" class');

// Current time: 8s (still line 0 active -> guard should exit early without mutating DOM)
sandbox.syncLyricsToTime(8);
assert(sandbox.lyricsState.lastActiveIdx === 0, 'Time 8s: line 0 remains active (guard prevents redundant DOM work)');

// Current time: 12s (line 1 active, line 0 becomes past)
sandbox.syncLyricsToTime(12);
assert(sandbox.lyricsState.lastActiveIdx === 1, 'Time 12s: line 1 is active');
assert(content.children[0].classList.contains('past'), 'Line 0 marked as past');
assert(content.children[1].classList.contains('active'), 'Line 1 marked as active');

// 6. Test open & close overlay
sandbox.openLyricsOverlay();
assert(sandbox.lyricsState.isOpen === true, 'openLyricsOverlay sets isOpen to true');
assert(mockElements['lyrics-overlay'].classList.contains('visible'), 'overlay element marked visible');

sandbox.closeLyricsOverlay();
assert(sandbox.lyricsState.isOpen === false, 'closeLyricsOverlay sets isOpen to false');
assert(!mockElements['lyrics-overlay'].classList.contains('visible'), 'overlay element removes visible');

// 7. Test reactive properties
assert(Array.isArray(sandbox.currentLyrics), 'window.currentLyrics returns array');
assert(typeof sandbox.isLyricsModalOpen === 'boolean', 'window.isLyricsModalOpen returns boolean');

// 8. Test isConfidentLrclibMatch
assert(typeof sandbox.isConfidentLrclibMatch === 'function', 'isConfidentLrclibMatch is exported');
const termsTest = {
  artist: 'OG Buda',
  songName: 'Сайфер',
  directQuery: 'OG Buda Сайфер'
};
const goodCandidate = {
  artistName: 'OG Buda',
  trackName: 'Сайфер',
  syncedLyrics: '[00:10.00]Привет'
};
const badCandidateArtist = {
  artistName: 'Linkin Park',
  trackName: 'Numb',
  syncedLyrics: '[00:10.00]I\'ve become so numb'
};
const badCandidateEmpty = {
  artistName: '',
  trackName: '',
  syncedLyrics: ''
};
assert(sandbox.isConfidentLrclibMatch(goodCandidate, termsTest) === true, 'isConfidentLrclibMatch accepts accurate match');
assert(sandbox.isConfidentLrclibMatch(badCandidateArtist, termsTest) === false, 'isConfidentLrclibMatch rejects completely mismatched artist/title');
assert(sandbox.isConfidentLrclibMatch(badCandidateEmpty, termsTest) === false, 'isConfidentLrclibMatch rejects empty candidate');

// 9. Test generateAutoPacedLyrics
assert(typeof sandbox.generateAutoPacedLyrics === 'function', 'generateAutoPacedLyrics is exported');
const sampleGeniusText = `
12 Contributors
Translations
Русский
[Интро]
Yeah, yeah

[Куплет 1: OG Buda]
Первая строка текста
Вторая длинная строка с множеством разнообразных слов и слогов
Третья строка

[Припев]
Это припев песни
Повторяем припев
Embed
`;

const paced = sandbox.generateAutoPacedLyrics(sampleGeniusText, 120); // 2 minutes track
assert(Array.isArray(paced) && paced.length > 0, 'generateAutoPacedLyrics returns array of paced lines');

const sectionHeaders = paced.filter(line => line.isSection);
assert(sectionHeaders.length >= 3, 'Identified section headers ([Интро], [Куплет 1], [Припев])');
assert(sectionHeaders[0].text === '[Интро]', 'First section header is [Интро]');

// Check timestamps are chronological
let isChronological = true;
for (let i = 1; i < paced.length; i++) {
  if (paced[i].time < paced[i - 1].time) {
    isChronological = false;
    break;
  }
}
assert(isChronological, 'All auto-paced line timestamps are in chronological order');
assert(paced[0].time >= 3, 'Intro padding allocated before first lyrics line');
assert(paced[paced.length - 1].time <= 120, 'Last paced line ends before track duration');

// Check rendering with section headers
sandbox.renderLRCLines(paced);
const renderedLines = mockElements['lyrics-content'].children;
assert(renderedLines.length === paced.length, 'renderLRCLines correctly rendered all auto-paced lines');
const hasSectionHeaderClass = Array.from(renderedLines).some(el => el.classList.contains('lyrics-section-header'));
assert(hasSectionHeaderClass, 'DOM element created with .lyrics-section-header class for section title');

console.log('\n----------------------------------------------------');
// 10. Test balanced Genius HTML parser (nested divs + excluded headers)
assert(typeof sandbox.extractGeniusLyricsFromHtml === 'function', 'extractGeniusLyricsFromHtml is exported');
const complexGeniusHtml = `
<div data-lyrics-container="true">
  <div data-exclude-from-selection="true">
    <div class="LyricsHeader__Container">
      <span>12 Contributors</span>
      <h2>всегда буду один (IWABA) Lyrics</h2>
    </div>
  </div>
  <div class="nested-wrapper">
    <span>[Интро: 3g0th2002]</span><br/>
    <span>Е, и я всегда буду один</span><br/>
    <span>Она говорит о любви, но это пустые слова</span>
  </div>
</div>
<div data-lyrics-container="true">
  <span>[Куплет 1: lostheart]</span><br/>
  <span>Это lostheart, и ты услышишь этот трек</span><br/>
  <span>До самого конца без обрывов и мусора</span>
  <div data-exclude-from-selection="true"><div>See lostheart Live</div></div>
</div>
`;
const extractedGenius = sandbox.extractGeniusLyricsFromHtml(complexGeniusHtml);
assert(extractedGenius && extractedGenius.includes('[Интро: 3g0th2002]'), 'Balanced Genius parser captures first section inside nested div');
assert(extractedGenius && extractedGenius.includes('[Куплет 1: lostheart]'), 'Balanced Genius parser captures second data-lyrics-container');
assert(extractedGenius && extractedGenius.includes('До самого конца без обрывов и мусора'), 'Balanced Genius parser does not truncate at nested </div>');
assert(extractedGenius && !extractedGenius.includes('12 Contributors') && !extractedGenius.includes('See lostheart Live'), 'Balanced Genius parser strips data-exclude-from-selection headers/footers');
assert(extractedGenius && !extractedGenius.includes('IWABA) Lyrics'), 'Balanced Genius parser strips duplicate Lyrics title header');

// 11. Test AI ASR pure-JS preprocessor and CTC greedy decoder
const aiAsrCode = fs.readFileSync(path.join(__dirname, '../js/lyrics/ai-asr-engine.js'), 'utf8');
vm.runInNewContext(aiAsrCode, sandbox);
assert(sandbox.GP && sandbox.GP.AiAsr, 'GP.AiAsr namespace exists');
const testPcm = new Float32Array(16000);
for (let i = 0; i < testPcm.length; i++) {
  testPcm[i] = Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.5;
}
const melOut = sandbox.GP.AiAsr.computeGigaamV3LogMel(testPcm);
assert(melOut.nMels === 64 && melOut.numFrames === 99, 'GigaAM v3 Log-Mel produces [64, 99] for 1s 16kHz PCM');
let allFinite = true;
for (let i = 0; i < melOut.features.length; i++) {
  if (!Number.isFinite(melOut.features[i])) { allFinite = false; break; }
}
assert(allFinite, 'GigaAM v3 Log-Mel values are all finite (no NaN/Infinity)');

const sampleVocab = ['<unk>', '▁при', 'вет', '▁мир', '.'];
const numClasses = 6; // blank = 5
const timeSteps = 8;
const logits = new Float32Array(timeSteps * numClasses).fill(-10);
const seq = [5, 1, 1, 2, 5, 3, 4, 5];
seq.forEach((cls, t) => { logits[t * numClasses + cls] = 5; });
const decoded = sandbox.GP.AiAsr.decodeGigaamCtcToLrc(logits, timeSteps, numClasses, sampleVocab, 10);
assert(decoded.lines.length === 1 && decoded.lines[0].text === 'при вет мир.'.replace('при вет', 'привет'), `CTC decoder produces clean SentencePiece text (got: "${decoded.lines[0]?.text}")`);
assert(decoded.lrc.includes('[00:10.'), 'CTC decoder includes accurate chunk offset timestamp in LRC');

// 12. Ensure zero emojis in lyrics HTML overlay
const indexHtmlContent = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const lyricsStart = indexHtmlContent.indexOf('id="lyrics-overlay"');
const lyricsEnd = indexHtmlContent.indexOf('<!-- Modals and Popups -->');
const lyricsHtmlSlice = indexHtmlContent.slice(lyricsStart, lyricsEnd);
assert(!lyricsHtmlSlice.includes('✨') && !lyricsHtmlSlice.includes('🎤'), 'Lyrics overlay HTML contains zero emojis');

// 13. Ensure offset stepper formats 0 -> "0.0с" (regression test for "0.с" bug)
const offsetMock = new MockDOMElement('lyrics-offset-value');
mockElements['lyrics-offset-value'] = offsetMock;
sandbox.lyricsState.offsetSec = 0;
sandbox.openLyricsOverlay();
assert(offsetMock.textContent === '0.0с', `Offset 0 formats cleanly as "0.0с" (got: "${offsetMock.textContent}")`);
sandbox.closeLyricsOverlay();

// 14. Test HLS fMP4 (#EXT-X-MAP), master playlist, MPEG-TS demuxer, and format detection helpers in main.js
const mainJsSrc = fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8');
const extractHelper = (fnName) => {
  const start = mainJsSrc.indexOf(`function ${fnName}(`);
  if (start === -1) return '';
  let depth = 0;
  let started = false;
  for (let i = start; i < mainJsSrc.length; i++) {
    const ch = mainJsSrc[i];
    if (ch === '{') { depth++; started = true; }
    else if (ch === '}') {
      depth--;
      if (started && depth === 0) return mainJsSrc.slice(start, i + 1);
    }
  }
  return '';
};
const hlsSandbox = { URL, Buffer, Set, Map, console };
vm.runInNewContext([
  extractHelper('parseHlsPlaylist'),
  extractHelper('demuxMpegTsAudio'),
  extractHelper('detectAudioFormat')
].join('\n'), hlsSandbox);

const fmp4Playlist = [
  '#EXTM3U',
  '#EXT-X-VERSION:7',
  '#EXT-X-MAP:URI="init.mp4?token=abc"',
  '#EXTINF:10.0,',
  'data000.m4s?token=abc',
  '#EXTINF:10.0,',
  'data001.m4s?token=abc'
].join('\n');
const parsedFmp4 = hlsSandbox.parseHlsPlaylist(fmp4Playlist, 'https://cdn.example.com/aac/playlist.m3u8');
assert(parsedFmp4.isMaster === false, 'fMP4 playlist is not classified as master');
assert(parsedFmp4.initUrl === 'https://cdn.example.com/aac/init.mp4?token=abc', 'HLS parser extracts #EXT-X-MAP init.mp4 URL');
assert(parsedFmp4.segmentUrls.length === 2 && parsedFmp4.segmentUrls[0].includes('data000.m4s'), 'HLS parser extracts ordered .m4s segments');

const masterPlaylist = [
  '#EXTM3U',
  '#EXT-X-STREAM-INF:BANDWIDTH=96000',
  'low/playlist.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=160000',
  'high/playlist.m3u8'
].join('\n');
const parsedMaster = hlsSandbox.parseHlsPlaylist(masterPlaylist, 'https://cdn.example.com/master.m3u8');
assert(parsedMaster.isMaster === true && parsedMaster.variants[0].url === 'https://cdn.example.com/high/playlist.m3u8', 'HLS parser selects highest-bandwidth variant from master playlist');

const fmp4Header = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x6D]);
const fmtMp4 = hlsSandbox.detectAudioFormat(fmp4Header, '');
assert(fmtMp4.mimeType === 'audio/mp4' && fmtMp4.ext === 'm4a', 'detectAudioFormat detects fMP4 header as audio/mp4 (.m4a)');

const id3Header = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
const fmtMp3 = hlsSandbox.detectAudioFormat(id3Header, '');
assert(fmtMp3.mimeType === 'audio/mpeg' && fmtMp3.ext === 'mp3', 'detectAudioFormat detects ID3 header as audio/mpeg (.mp3)');

// Synthetic 2-packet MPEG-TS containing a single audio PES (stream_id 0xC0) payload
const tsBuf = Buffer.alloc(188 * 2, 0x00);
tsBuf[0] = 0x47; tsBuf[1] = 0x41; tsBuf[2] = 0x00; tsBuf[3] = 0x10; // PID 0x100, PUSI=1, payload only
tsBuf[4] = 0x00; tsBuf[5] = 0x00; tsBuf[6] = 0x01; tsBuf[7] = 0xC0; // PES audio stream 0xC0
tsBuf[8] = 0x00; tsBuf[9] = 0x00; tsBuf[10] = 0x80; tsBuf[11] = 0x00; tsBuf[12] = 0x00; // PES header len=0
tsBuf[13] = 0xFF; tsBuf[14] = 0xF1; tsBuf[15] = 0x50; tsBuf[16] = 0x80; // ADTS AAC sync marker
tsBuf[188] = 0x47; tsBuf[189] = 0x01; tsBuf[190] = 0x00; tsBuf[191] = 0x11; // continuation
tsBuf[192] = 0xAA; tsBuf[193] = 0xBB;
const demuxed = hlsSandbox.demuxMpegTsAudio(tsBuf);
assert(demuxed[0] === 0xFF && demuxed[1] === 0xF1 && demuxed[2] === 0x50 && demuxed.length < tsBuf.length, 'demuxMpegTsAudio strips TS/PES headers and preserves elementary ADTS AAC audio');

// 15. Regression tests for legacy v1.22.0 main.js recovery (headless fMP4 detection + inline Blob Worker source)
const rendererJsSrc = fs.readFileSync(path.join(__dirname, '../renderer.js'), 'utf8');
const extractRendererHelper = (fnName) => {
  const start = rendererJsSrc.indexOf(`function ${fnName}(`);
  if (start === -1) return '';
  let depth = 0, started = false;
  for (let i = start; i < rendererJsSrc.length; i++) {
    if (rendererJsSrc[i] === '{') { depth++; started = true; }
    else if (rendererJsSrc[i] === '}') {
      depth--;
      if (started && depth === 0) return rendererJsSrc.slice(start, i + 1);
    }
  }
  return '';
};
const hdrSandbox = { Uint8Array, String };
vm.runInNewContext([
  extractRendererHelper('isHeadlessFmp4'),
  extractRendererHelper('isValidDecodableAudioHeader')
].join('\n'), hdrSandbox);
const moofBytes = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x6D, 0x6F, 0x6F, 0x66, 0x00, 0x00, 0x00, 0x10]);
const ftypBytes = new Uint8Array([0x00, 0x00, 0x00, 0x1C, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x35]);
assert(hdrSandbox.isHeadlessFmp4(moofBytes) === true, 'isHeadlessFmp4 detects moof-only headless fMP4 chunk');
assert(hdrSandbox.isHeadlessFmp4(ftypBytes) === false, 'isHeadlessFmp4 accepts valid ftyp fMP4 stream');
assert(hdrSandbox.isValidDecodableAudioHeader(moofBytes) === false, 'isValidDecodableAudioHeader rejects headless moof chunk');
assert(hdrSandbox.isValidDecodableAudioHeader(ftypBytes) === true, 'isValidDecodableAudioHeader accepts ftyp MP4 header');

assert(typeof sandbox.GP.AiAsr.buildInlineAsrWorkerSource === 'function', 'buildInlineAsrWorkerSource is exported');
const inlineWorkerSrc = sandbox.GP.AiAsr.buildInlineAsrWorkerSource();
assert(inlineWorkerSrc.includes('computeGigaamV3LogMel') && inlineWorkerSrc.includes('v3_e2e_ctc.int8.onnx'), 'Inline worker source includes log-mel preprocessor and model loader');
new vm.Script(inlineWorkerSrc);
assert(true, 'Inline worker source compiles cleanly as valid JS');

// 16. Regression tests for Genius Auto-Rhythm duration parsing, stanza pauses & full seek class updates
assert(sandbox.GP.Lyrics.resolveTrackDurationSec({ duration: '2:45' }, { duration: NaN }) === 165, 'resolveTrackDurationSec parses "2:45" string to 165s');
assert(sandbox.GP.Lyrics.resolveTrackDurationSec({ duration: 165000 }, { duration: NaN }) === 165, 'resolveTrackDurationSec converts ms duration (165000) to 165s');
assert(sandbox.GP.Lyrics.resolveTrackDurationSec({ duration: '2:45' }, { duration: 192 }) === 192, 'resolveTrackDurationSec prefers finite audio.duration over metadata');
sandbox.currentTrackDuration = 140;
assert(sandbox.GP.Lyrics.resolveTrackDurationSec({ duration: '2:45' }, { duration: NaN }) === 140, 'resolveTrackDurationSec falls back to window.currentTrackDuration');
delete sandbox.currentTrackDuration;

const multiStanza = `
[Куплет 1]
Первая строка куплета
Вторая строка куплета

[Припев]
Первая строка припева
Вторая строка припева
`;
const stanzaPaced = sandbox.generateAutoPacedLyrics(multiStanza, 120);
const lineBeforeBreak = stanzaPaced.find(l => l.text === 'Вторая строка куплета');
const chorusHeader = stanzaPaced.find(l => l.text === '[Припев]');
assert(lineBeforeBreak && chorusHeader && (chorusHeader.time - lineBeforeBreak.time) >= 4, 'Auto-Rhythm allocates realistic pause gap across blank stanza breaks');

// Seek forward (0 -> 2) and backward (2 -> 0) must cleanly update ALL lines
sandbox.lyricsState.lrcLines = sampleLRC;
sandbox.lyricsState.lastActiveIdx = -1;
sandbox.renderLRCLines(sampleLRC);
sandbox.syncLyricsToTime(6); // line 0 active
sandbox.syncLyricsToTime(16); // jump straight to line 2
assert(
  content.children[0].classList.contains('past') &&
  content.children[1].classList.contains('past') &&
  content.children[2].classList.contains('active'),
  'syncLyricsToTime marks all earlier lines as .past when jumping forward'
);
sandbox.syncLyricsToTime(6); // seek back to line 0
assert(
  content.children[0].classList.contains('active') &&
  content.children[1].classList.contains('upcoming') &&
  content.children[2].classList.contains('upcoming'),
  'syncLyricsToTime marks all later lines as .upcoming when seeking backward'
);

console.log(`TEST RESULTS: ${passCount} / ${passCount + failCount} PASSED`);
if (failCount === 0) {
  console.log('[ALL TESTS PASSED SUCCESSFULLY]');
} else {
  console.error(`[SOME TESTS FAILED: ${failCount}]`);
  process.exit(1);
}
console.log('====================================================\n');

