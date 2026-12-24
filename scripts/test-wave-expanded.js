/**
 * Unit tests for My Wave 2.0 (js/player/wave-engine.js) and Expanded Player (js/player/expanded-player.js)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
let total = 0;
let passed = 0;

function assert(cond, msg) {
  total++;
  if (!cond) {
    console.error(`[FAIL] ${msg}`);
    process.exitCode = 1;
    throw new Error(`Assertion failed: ${msg}`);
  }
  passed++;
  console.log(`[PASS] ${msg}`);
}

function createStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear()
  };
}

function createMockEl(id = '') {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  return {
    id,
    innerHTML: '',
    textContent: '',
    value: '0',
    dataset: {},
    style: { setProperty: () => {}, backgroundImage: '' },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (typeof force === 'boolean') {
          if (force) classes.add(c); else classes.delete(c);
          return force;
        }
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c); return true;
      }
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => attrs[k] || null,
    addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => ({
      clearRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
      closePath: () => {}, stroke: () => {}, fill: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} })
    }),
    getBoundingClientRect: () => ({ width: 640, height: 420 }),
    clientWidth: 640,
    clientHeight: 420,
    width: 640,
    height: 420
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('  GLASSPLAYER MY WAVE 2.0 & EXPANDED PLAYER TESTS   ');
  console.log('====================================================\n');

  const elements = new Map();
  [
    'expanded-player-overlay', 'expanded-ambient-bg', 'expanded-wave-canvas',
    'expanded-cover-wrap', 'expanded-cover-img', 'expanded-title', 'expanded-artist-btn',
    'expanded-reason-text', 'expanded-progress-slider', 'expanded-current-time',
    'expanded-total-time', 'expanded-play-icon', 'expanded-pause-icon',
    'expanded-like-btn', 'expanded-shuffle-btn', 'expanded-repeat-btn',
    'expanded-wave-head', 'expanded-player-tabs', 'expanded-panel-footer',
    'expanded-panel-list', 'expanded-wave-heading-sub', 'expanded-wave-status',
    'expanded-wave-refresh-btn', 'audio-player'
  ].forEach(id => elements.set(id, createMockEl(id)));
  elements.get('expanded-player-overlay').classList.add('hidden');
  elements.get('audio-player').paused = true;

  let currentPlaylist = [];
  let currentIdx = -1;
  let playCalls = [];
  const likedTracks = [
    { id: '1001', title: 'Midnight Drift', artist: 'AlphaArtist', source: 'soundcloud', duration: '2:40' },
    { id: '1002', title: 'Soft Rain', artist: 'BetaArtist', source: 'soundcloud', duration: '3:10' }
  ];

  const sandbox = {
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    CustomEvent: function (type, opts) { this.type = type; this.detail = opts?.detail; },
    localStorage: createStorage(),
    document: {
      readyState: 'complete',
      hidden: false,
      body: createMockEl('body'),
      documentElement: { classList: createMockEl('root').classList, dataset: { themeTone: 'dark' } },
      getElementById: (id) => elements.get(id) || null,
      querySelector: () => null,
      addEventListener: () => {}
    },
    getComputedStyle: () => ({ getPropertyValue: () => '#58c7f3' }),
    addEventListener: () => {},
    dispatchEvent: () => {},
    showToastNotification: () => {},
    getLikedTracks: () => likedTracks,
    getPlayHistory: () => [{ id: '1003', title: 'Neon Pulse', artist: 'GammaArtist', source: 'soundcloud', duration: '2:15' }],
    getFollowedArtists: () => [{ id: '555', name: 'FollowedOne' }],
    getSearchHistory: () => ['plugg archive'],
    DirectSoundCloudEngine: {
      getRelatedTracks: async (trackId) => [
        { id: `rel_${trackId}_1`, title: 'Deep Night Rage', artist: 'ArtistR1', source: 'soundcloud', duration: '2:30', genre: 'rage', tagList: 'hard 808', playbackCount: 15000 },
        { id: `rel_${trackId}_2`, title: 'Ambient Cloud Soft', artist: 'ArtistR2', source: 'soundcloud', duration: '3:05', genre: 'ambient', tagList: 'chill lofi', playbackCount: 18000 },
        { id: `rel_${trackId}_3`, title: 'Too Short Meme', artist: 'MemeGuy', source: 'soundcloud', duration: '0:08' },
        { id: `rel_${trackId}_4`, title: 'Long DJ Mix Set', artist: 'DJSet', source: 'soundcloud', duration: '45:00' },
        { id: `rel_${trackId}_5`, title: 'Dark Archive', artist: 'ArtistR3', source: 'soundcloud', duration: '2:20', genre: 'plugg', tagList: 'dark underground', playbackCount: 40000 }
      ],
      getArtistTracks: async (artId) => [
        { id: `art_${artId}_1`, title: 'Signature Cut', artist: String(artId), source: 'soundcloud', duration: '2:45', playbackCount: 25000 },
        { id: `art_${artId}_2`, title: 'Signature Cut (slowed)', artist: String(artId), source: 'soundcloud', duration: '3:10', playbackCount: 22000 }
      ],
      search: async (q) => [
        { id: `srch_${q.slice(0, 4)}_1`, title: 'Discovery Gem', artist: 'RareArtist', source: 'soundcloud', duration: '2:50', genre: 'underground', tagList: 'rare', playbackCount: 9500 },
        { id: `srch_${q.slice(0, 4)}_2`, title: 'Mainstream Hit', artist: 'BigStar', source: 'soundcloud', duration: '3:20', genre: 'pop', tagList: 'chart', playbackCount: 15000000 }
      ]
    },
    GP: {
      Player: {
        getPlaylist: () => currentPlaylist,
        setPlaylist: (pl) => {
          const prevActive = sandbox.GP.Wave?.onExternalPlaylistChange;
          if (prevActive) prevActive(pl);
          currentPlaylist = Array.isArray(pl) ? pl : [];
        },
        getCurrentTrackIndex: () => currentIdx,
        setCurrentTrackIndex: (i) => { currentIdx = i; },
        getActivePlayingTrack: () => currentPlaylist[currentIdx] || null,
        playTrack: (i) => { currentIdx = i; playCalls.push(i); },
        playNext: () => { if (currentIdx + 1 < currentPlaylist.length) { currentIdx++; playCalls.push(currentIdx); } },
        getUnifiedListeningStats: () => ({ tracks: { '1001': { id: '1001', title: 'Midnight Drift', artist: 'AlphaArtist', count: 12, seconds: 1800, lastPlayedAt: Date.now() } } }),
        getAudioPlayer: () => elements.get('audio-player'),
        getIsShuffle: () => false,
        getIsRepeat: () => false
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.global = sandbox;
  Object.defineProperty(sandbox, 'playlist', {
    get: () => currentPlaylist,
    set: (pl) => sandbox.GP.Player.setPlaylist(pl)
  });

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(rootDir, 'js/player/wave-engine.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(rootDir, 'js/player/expanded-player.js'), 'utf8'), sandbox);

  const Wave = sandbox.GP.Wave;
  const Expanded = sandbox.GP.ExpandedPlayer;

  // 1. Taste profile test
  const profile = Wave.buildTasteProfile();
  assert(profile.seedTracks.length >= 2, 'Taste profile builds numeric SC seeds from stats & likes');
  assert(profile.topArtists.some(a => a.name === 'FollowedOne'), 'Taste profile includes followed artists');

  // 2. Quality gate & deduplication test
  const rawCands = [
    { track: { id: 'q1', title: 'Good Track', artist: 'One', duration: '2:30' }, pool: 'related', reason: 'test' },
    { track: { id: 'q2', title: 'Good Track (slowed)', artist: 'One', duration: '3:00' }, pool: 'related', reason: 'dup' },
    { track: { id: 'q3', title: 'Tiny Clip', artist: 'Two', duration: '0:09' }, pool: 'related', reason: 'short' },
    { track: { id: 'q4', title: 'DJ Podcast', artist: 'Three', duration: '38:00' }, pool: 'related', reason: 'long' }
  ];
  const filtered = Wave.rankAndSequenceCandidates(rawCands, profile, { jitterFn: () => 0.5, maxCount: 10 });
  assert(filtered.length === 1 && filtered[0].id === 'q1', 'Quality gate rejects dupes (slowed), <25s, and >12m');

  // 3. Artist diversity spacing test
  const cluster = [
    { track: { id: 'a1', title: 'S1', artist: 'SameArt', duration: '2:30' }, pool: 'related' },
    { track: { id: 'a2', title: 'S2', artist: 'SameArt', duration: '2:35' }, pool: 'related' },
    { track: { id: 'a3', title: 'S3', artist: 'SameArt', duration: '2:40' }, pool: 'related' },
    { track: { id: 'b1', title: 'O1', artist: 'OtherArt', duration: '2:30' }, pool: 'vibe' },
    { track: { id: 'c1', title: 'O2', artist: 'ThirdArt', duration: '2:30' }, pool: 'vibe' }
  ];
  const spaced = Wave.rankAndSequenceCandidates(cluster, profile, { jitterFn: () => 0.5, maxCount: 5 });
  assert(spaced[0].artist !== spaced[1].artist, 'Sequencer avoids back-to-back same-artist tracks');

  // 4. Vibe & familiarity scoring test
  const energyRes = Wave.rankAndSequenceCandidates([
    { track: { id: 'e1', title: 'Rage Hard 808', artist: 'E', duration: '2:00', genre: 'rage' }, pool: 'vibe' },
    { track: { id: 'c1', title: 'Ambient Soft Lofi', artist: 'C', duration: '2:00', genre: 'ambient' }, pool: 'vibe' }
  ], profile, { vibe: 'energy', jitterFn: () => 0.5, maxCount: 2 });
  assert(energyRes[0].id === 'e1', 'Energy vibe ranks rage/808 track above ambient track');

  const chillRes = Wave.rankAndSequenceCandidates([
    { track: { id: 'e1', title: 'Rage Hard 808', artist: 'E', duration: '2:00', genre: 'rage' }, pool: 'vibe' },
    { track: { id: 'c1', title: 'Ambient Soft Lofi', artist: 'C', duration: '2:00', genre: 'ambient' }, pool: 'vibe' }
  ], profile, { vibe: 'chill', jitterFn: () => 0.5, maxCount: 2 });
  assert(chillRes[0].id === 'c1', 'Chill vibe ranks ambient/lofi track above rage track');

  // 5. Full async Wave start (multi-pool real fetch contract)
  const started = await Wave.startWave({ openOverlay: true, vibe: 'dark' });
  assert(Wave.isActive(), 'Wave marks itself active after startWave');
  assert(started.length >= 4, 'Wave populates queue from multi-pool sources');
  assert(Expanded.isOpen() && Expanded.getMode() === 'wave', 'startWave opens ExpandedPlayer in wave mode');
  assert(Wave.getUpcomingTracks(6).length >= 3, 'getUpcomingTracks exposes upcoming Wave queue');

  // 6. Dislike suppression & negative artist delta
  const badTrack = currentPlaylist[currentIdx];
  const prevArtist = badTrack.artist;
  Wave.dislikeCurrentTrack();
  assert(Wave.getState().dislikedIds.includes(String(badTrack.id)), 'Dislike permanently suppresses track ID');
  const normBad = prevArtist.toLowerCase().trim();
  assert((Wave.getState().artistDelta[normBad] || 0) < 0, 'Dislike applies negative artist affinity delta');

  // 7. External playlist switch cleanly deactivates Wave
  sandbox.GP.Player.setPlaylist([{ id: 'ext_1', title: 'Album Song', artist: 'AlbumArt', duration: '3:00' }]);
  assert(!Wave.isActive(), 'External playlist replacement cleanly deactivates Wave mode');

  // 8. My Wave 3.0: strict "Новое" filtering, 20s+ engaged tag learning, exposure cooldown, account reload & cloud merge
  const strictNewPool = [
    { track: { id: '1001', title: 'Midnight Drift', artist: 'AlphaArtist', duration: '2:40' }, pool: 'related' }, // already liked
    { track: { id: '1003', title: 'Neon Pulse', artist: 'GammaArtist', duration: '2:15' }, pool: 'artist' },    // already in history
    { track: { id: '9999', title: 'Brand New Gem', artist: 'FreshArtist', duration: '2:55', genre: 'synthwave' }, pool: 'vibe' }
  ];
  const strictNewRes = Wave.rankAndSequenceCandidates(strictNewPool, Wave.buildTasteProfile(), {
    familiarity: 'new',
    strictNew: true,
    jitterFn: () => 0.5,
    maxCount: 5
  });
  assert(strictNewRes.length === 1 && strictNewRes[0].id === '9999', 'Strict "Новое" filters out liked & history tracks across all pools');

  // 20s+ engaged signal learns tags & boosts artist
  Wave.onTrackEngaged({ id: '7777', title: 'Cloudy Synth', artist: 'SynthHero', genre: 'synthwave', tagList: 'dreamwave retrowave' }, 24, 180);
  const afterEngaged = Wave.getState();
  assert((afterEngaged.artistDelta['synthhero'] || 0) > 0, 'onTrackEngaged (20s+) boosts artist affinity');
  assert((afterEngaged.tagWeights['synthwave'] || 0) > 0, 'onTrackEngaged (20s+) learns genre/tag weights');
  assert(Wave.getExposurePenalty('7777', 'new') < -30, 'Recently played track gets strong cooldown penalty in "Новое"');

  // Account reload & cloud merge preserves familiarity='new'
  sandbox.currentUser = { id: 'usr_42', username: 'artem' };
  Wave.setFamiliarity('new');
  Wave.setVibe('chill');
  Wave._resetForTests();
  Wave.reloadForCurrentOwner();
  assert(Wave.getSettings().familiarity === 'new' && Wave.getSettings().vibe === 'chill', 'reloadForCurrentOwner restores per-account familiarity & vibe');

  Wave.mergeCloudWaveProfile({
    version: 3,
    vibe: 'dark',
    familiarity: 'new',
    dislikedIds: ['bad_cloud_1'],
    artistDelta: { cloudartist: 4 },
    tagWeights: { plugg: 3 },
    recentExposures: { cloud_track_1: Date.now() - 1000 },
    sessionNonce: 9,
    updatedAt: Date.now() + 5000
  });
  assert(Wave.getSettings().vibe === 'dark' && Wave.getState().dislikedIds.includes('bad_cloud_1'), 'mergeCloudWaveProfile merges newer cloud vibe & dislikes');
  sandbox.currentUser = null;

  // 9. Expanded Player tabs & queue reorder/remove
  currentPlaylist = [
    { id: 'p1', title: 'T1', artist: 'A1', duration: '2:00' },
    { id: 'p2', title: 'T2', artist: 'A2', duration: '2:10' },
    { id: 'p3', title: 'T3', artist: 'A3', duration: '2:20' }
  ];
  currentIdx = 0;
  Expanded.open({ mode: 'player', tab: 'queue' });
  assert(Expanded.isOpen() && Expanded.getMode() === 'player', 'ExpandedPlayer opens in player mode');
  Expanded.moveTrackToPlayNext(2);
  assert(currentPlaylist[1].id === 'p3', 'moveTrackToPlayNext promotes track to next slot');
  Expanded.removeTrackFromQueue(2);
  assert(currentPlaylist.length === 2, 'removeTrackFromQueue removes item cleanly');
  Expanded.switchTab('related');
  assert(Expanded.getActiveTab() === 'related', 'switchTab changes to related tab');
  Expanded.close({ silent: true });
  assert(!Expanded.isOpen(), 'close hides ExpandedPlayer');

  console.log(`\n----------------------------------------------------`);
  console.log(`TEST RESULTS: ${passed} / ${total} PASSED`);
  console.log('[ALL WAVE 2.0 & EXPANDED PLAYER TESTS PASSED]');
  console.log('====================================================\n');
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
