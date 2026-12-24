/**
 * GlassPlayer - Adaptive Infinite "My Wave 3.0" Engine
 * Namespace: window.GP.Wave
 *
 * Real multi-pool adaptive radio engine:
 *  - Pool A: SoundCloud /tracks/:id/related graph from weighted stochastic & momentum seeds
 *  - Pool B: Deep cuts from followed & high-affinity artists
 *  - Pool C: Dynamic taste-derived discovery queries (learned tags, artists, searches + vibe modifiers)
 *  - Pool D: Familiar liked/top anchors calibrated by familiarity setting
 *
 * Features:
 *  - Account-safe persistence (resolves logged-in user before auth init & reloads on login/logout/profile switch)
 *  - Cloud sync with MongoDB (/api/users/wave/sync) alongside localStorage
 *  - Timestamped track exposure cooldowns (up to 350 tracks / 14-day decay curve) so sessions stay fresh
 *  - Multi-tier real-time listening analysis:
 *      * 20s+ engaged listen -> boosts artist & style tags + live similarity steering into upcoming queue
 *      * 30s+/50%+ complete -> strong momentum seed & taste reinforcement
 *      * <10s fast skip -> strong negative signal + 2-consecutive-skip immediate queue pivot
 *      * 10-19s soft skip -> mild negative nudge
 *      * Like -> strong anchor; Dislike -> permanent suppress + artist purge
 *  - Strict "Новое" (new) enforcement across ALL pools (filters known likes, history, stats & recent exposures)
 */
(function (root) {
  'use strict';

  const GP = root.GP = root.GP || {};

  const VIBE_OPTIONS = [
    {
      id: 'mix',
      label: 'Мой микс',
      shortLabel: 'Микс',
      description: 'Баланс вкуса, новинок и похожих треков',
      keywords: [],
      modifiers: ['', 'mix', 'vibe', 'alt'],
      searchQueries: ['underground trap melodic', 'chill hip hop wave', 'electronic synth vibe']
    },
    {
      id: 'energy',
      label: 'Энергия',
      shortLabel: 'Энергия',
      description: 'Драйв, плотный бас и быстрый ритм',
      keywords: ['rage', 'phonk', 'drill', 'trap', 'bass', 'hard', 'hyper', 'remix', 'club', 'energetic', 'jerk', '808', 'boost', 'speed', 'drift'],
      modifiers: ['hard', 'bass', 'rage', 'club', 'fast'],
      searchQueries: ['rage trap hard bass', 'phonk drift energy', 'underground jerk trap', 'hyperpop electronic bass']
    },
    {
      id: 'chill',
      label: 'Спокойно',
      shortLabel: 'Спокойно',
      description: 'Мягкая атмосфера, мелодии и фоновый грув',
      keywords: ['chill', 'lofi', 'lo-fi', 'ambient', 'calm', 'soft', 'melodic', 'acoustic', 'slow', 'sleep', 'dream', 'r&b', 'rnb', 'soul', 'cloud', 'piano'],
      modifiers: ['chill', 'melodic', 'soft', 'ambient', 'night'],
      searchQueries: ['chill lofi beats melodic', 'late night r&b cloud', 'ambient dreamwave soft', 'melodic plugg chill']
    },
    {
      id: 'dark',
      label: 'Тёмный',
      shortLabel: 'Тёмный',
      description: 'Ночной андеграунд, архив и мрачный саунд',
      keywords: ['dark', 'night', 'archive', 'plugg', 'pluggn', 'witch', 'goth', 'shadow', 'void', 'evil', 'hell', 'ghost', 'underground', 'opium', 'sigil', 'crypt'],
      modifiers: ['dark', 'underground', 'night', 'archive', 'shadow'],
      searchQueries: ['dark plugg archive underground', 'dark wave witch house', 'opium underground dark', 'night archive trap']
    },
    {
      id: 'discovery',
      label: 'Открытия',
      shortLabel: 'Открытия',
      description: 'Свежие и редкие треки вне чартов',
      keywords: ['demo', 'unreleased', 'flip', 'archive', 'underground', 'type', 'rare', 'new'],
      modifiers: ['underground', 'rare', 'unreleased', 'indie', 'demo'],
      searchQueries: ['underground archive rare', 'new indie electronic', 'fresh plugg underground', 'hidden gem beats']
    }
  ];

  const FAMILIARITY_OPTIONS = [
    { id: 'new', label: 'Новое', familiarRatio: 0.0 },
    { id: 'balanced', label: 'Баланс', familiarRatio: 0.22 },
    { id: 'familiar', label: 'Знакомое', familiarRatio: 0.58 }
  ];

  const TOKEN_STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'from', 'this', 'that', 'you', 'your', 'feat', 'ft',
    'prod', 'official', 'audio', 'video', 'music', 'track', 'song', 'mix', 'full',
    'version', 'edit', 'free', 'type', 'beat', 'beats', 'original', 'master', 'hq',
    'mp3', 'wav', 'new', 'out', 'now', 'vol', 'part', 'pt', 'the', 'прод', 'трек',
    'песня', 'клип', 'звук', 'бит', 'микс', 'при', 'для', 'или', 'это', 'как'
  ]);

  const MIN_DURATION_SEC = 25;
  const MAX_DURATION_SEC = 720; // 12 minutes
  const BUFFER_LOW_WATERMARK = 5;
  const BATCH_TARGET_SIZE = 10;
  const MAX_HISTORY_BEHIND = 24;
  const MAX_RECENT_EXPOSURES = 350;
  const MAX_DISLIKED_IDS = 400;
  const MAX_WEIGHT_KEYS = 250;
  const HOUR_MS = 60 * 60 * 1000;
  const DAY_MS = 24 * HOUR_MS;
  const EXPOSURE_TTL_MS = 30 * DAY_MS;

  let _active = false;
  let _waveQueueRef = null;
  let _isInternalPlaylistWrite = false;
  let _isFetching = false;
  let _fetchPromise = null;
  let _sessionVersion = 0;
  let _momentumSeeds = []; // Recent loved/engaged/completed tracks in current Wave session
  let _sessionExcludedIds = new Set();
  let _consecutiveSkips = 0;
  let _isSteering = false;
  let _listeners = new Set();
  let _lastError = null;
  let _statusText = '';
  let _fetchCycle = 0;
  let _cloudSyncTimer = null;

  // --- Storage Helpers ---
  function getOwnerSuffix() {
    if (typeof root.getStorageOwnerSuffix === 'function') {
      const s = root.getStorageOwnerSuffix();
      if (s && s !== 'Default') return s;
    }
    if (root.currentUser) {
      const id = root.currentUser.id || root.currentUser._id || root.currentUser.username;
      return `account_${String(id || 'unknown').replace(/[^a-z0-9_-]/gi, '_')}`;
    }
    // Cold-start race fix: resolve cached logged-in user before auth.js finishes initAuth()
    try {
      if (typeof localStorage !== 'undefined') {
        const hasToken = localStorage.getItem('auth_token') || localStorage.getItem('token');
        const rawUser = hasToken ? localStorage.getItem('auth_user') : null;
        if (rawUser) {
          const parsed = JSON.parse(rawUser);
          const id = parsed?.id || parsed?._id || parsed?.username;
          if (id) return `account_${String(id).replace(/[^a-z0-9_-]/gi, '_')}`;
        }
        const savedProfile = localStorage.getItem('gp_active_profile');
        if (savedProfile) return savedProfile;
      }
    } catch (_) {}
    return root.currentProfile || 'Default';
  }

  function getStateKey() {
    return `gp_wave_state_${getOwnerSuffix()}`;
  }

  function createDefaultPersistedState() {
    return {
      version: 3,
      vibe: 'mix',
      familiarity: 'balanced',
      dislikedIds: [],
      artistDelta: {},
      tagWeights: {},
      recentExposures: {},
      sessionNonce: 0,
      updatedAt: 0
    };
  }

  function pruneWeightMap(mapObj, minVal, maxVal, maxKeys = MAX_WEIGHT_KEYS) {
    if (!mapObj || typeof mapObj !== 'object') return {};
    const entries = Object.entries(mapObj)
      .map(([k, v]) => [String(k), Math.max(minVal, Math.min(maxVal, Number(v) || 0))])
      .filter(([k, v]) => k && Math.abs(v) >= 0.05)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, maxKeys);
    const out = {};
    entries.forEach(([k, v]) => { out[k] = Number(v.toFixed(2)); });
    return out;
  }

  function pruneExposures(expObj, legacyIds = []) {
    const now = Date.now();
    const map = new Map();
    if (Array.isArray(legacyIds)) {
      // Migrate legacy recentWaveIds with staggered timestamps within the last 3 days
      const len = legacyIds.length;
      legacyIds.forEach((id, idx) => {
        const s = String(id || '');
        if (s) map.set(s, now - (len - idx) * 60000);
      });
    }
    if (expObj && typeof expObj === 'object') {
      for (const [id, ts] of Object.entries(expObj)) {
        const num = Number(ts) || 0;
        if (!id || num <= 0 || (now - num) > EXPOSURE_TTL_MS) continue;
        const prev = map.get(String(id)) || 0;
        if (num > prev) map.set(String(id), num);
      }
    }
    const out = {};
    Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_RECENT_EXPOSURES)
      .forEach(([id, ts]) => { out[id] = ts; });
    return out;
  }

  function normalizePersistedState(parsed) {
    const fallback = createDefaultPersistedState();
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      version: 3,
      vibe: VIBE_OPTIONS.some(v => v.id === parsed.vibe) ? parsed.vibe : 'mix',
      familiarity: FAMILIARITY_OPTIONS.some(f => f.id === parsed.familiarity) ? parsed.familiarity : 'balanced',
      dislikedIds: Array.isArray(parsed.dislikedIds) ? Array.from(new Set(parsed.dislikedIds.map(String))).slice(-MAX_DISLIKED_IDS) : [],
      artistDelta: pruneWeightMap(parsed.artistDelta, -12, 15, MAX_WEIGHT_KEYS),
      tagWeights: pruneWeightMap(parsed.tagWeights, -10, 15, MAX_WEIGHT_KEYS),
      recentExposures: pruneExposures(parsed.recentExposures, parsed.recentWaveIds),
      sessionNonce: Math.max(0, Math.floor(Number(parsed.sessionNonce) || 0)),
      updatedAt: Number(parsed.updatedAt) || 0
    };
  }

  function loadPersistedState() {
    const fallback = createDefaultPersistedState();
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const raw = localStorage.getItem(getStateKey());
      if (!raw) return fallback;
      return normalizePersistedState(JSON.parse(raw));
    } catch (_) {
      return fallback;
    }
  }

  let _state = loadPersistedState();

  function getDerivedRecentWaveIds() {
    return Object.entries(_state.recentExposures || {})
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);
  }

  function savePersistedState({ syncCloud = true, immediateCloud = false } = {}) {
    try {
      _state.version = 3;
      _state.dislikedIds = Array.from(new Set(_state.dislikedIds.map(String))).slice(-MAX_DISLIKED_IDS);
      _state.artistDelta = pruneWeightMap(_state.artistDelta, -12, 15, MAX_WEIGHT_KEYS);
      _state.tagWeights = pruneWeightMap(_state.tagWeights, -10, 15, MAX_WEIGHT_KEYS);
      _state.recentExposures = pruneExposures(_state.recentExposures);
      _state.updatedAt = Date.now();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(getStateKey(), JSON.stringify(_state));
      }
    } catch (_) {}
    if (syncCloud) {
      scheduleWaveCloudSync(immediateCloud ? 400 : 8000);
    }
  }

  function reloadForCurrentOwner() {
    _state = loadPersistedState();
    emitUpdate();
    return getState();
  }

  function getAuthToken() {
    try {
      if (typeof localStorage !== 'undefined') {
        const t = localStorage.getItem('auth_token') || localStorage.getItem('token');
        if (t) return t;
      }
    } catch (_) {}
    return root.token || (root.currentUser && root.currentUser.token) || null;
  }

  function getCloudBaseUrl() {
    const raw = root.API_URL || (typeof root.getBackendUrl === 'function' ? root.getBackendUrl() : null) || 'https://music-backend-iyni.onrender.com';
    return String(raw).replace(/\/api\/?$/, '');
  }

  function scheduleWaveCloudSync(delayMs = 8000) {
    if (typeof fetch !== 'function' || !getAuthToken()) return;
    if (_cloudSyncTimer) clearTimeout(_cloudSyncTimer);
    _cloudSyncTimer = setTimeout(() => {
      _cloudSyncTimer = null;
      syncWaveProfileWithCloud();
    }, delayMs);
  }

  function mergeCloudWaveProfile(cloudProfile) {
    if (!cloudProfile || typeof cloudProfile !== 'object') return getState();
    const incoming = normalizePersistedState(cloudProfile);
    const localUpdated = Number(_state.updatedAt) || 0;
    const cloudUpdated = Number(incoming.updatedAt) || 0;

    if (cloudUpdated > localUpdated) {
      _state.vibe = incoming.vibe;
      _state.familiarity = incoming.familiarity;
    }

    _state.dislikedIds = Array.from(new Set([..._state.dislikedIds, ...incoming.dislikedIds])).slice(-MAX_DISLIKED_IDS);

    const mergedExp = { ..._state.recentExposures };
    for (const [id, ts] of Object.entries(incoming.recentExposures)) {
      if (!mergedExp[id] || ts > mergedExp[id]) mergedExp[id] = ts;
    }
    _state.recentExposures = pruneExposures(mergedExp);

    const mergeWeights = (localMap, cloudMap, minV, maxV) => {
      const out = { ...localMap };
      for (const [k, v] of Object.entries(cloudMap)) {
        if (out[k] === undefined) out[k] = v;
        else out[k] = (out[k] * 0.55 + v * 0.45);
      }
      return pruneWeightMap(out, minV, maxV, MAX_WEIGHT_KEYS);
    };

    _state.artistDelta = mergeWeights(_state.artistDelta, incoming.artistDelta, -12, 15);
    _state.tagWeights = mergeWeights(_state.tagWeights, incoming.tagWeights, -10, 15);
    _state.sessionNonce = Math.max(_state.sessionNonce || 0, incoming.sessionNonce || 0);
    _state.updatedAt = Math.max(localUpdated, cloudUpdated);

    savePersistedState({ syncCloud: false });
    emitUpdate();
    return getState();
  }

  async function syncWaveProfileWithCloud() {
    if (typeof fetch !== 'function') return null;
    const token = getAuthToken();
    if (!token) return null;
    try {
      const res = await fetch(`${getCloudBaseUrl()}/api/users/wave/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(_state)
      });
      if (res && res.ok) {
        const data = await res.json();
        if (data?.waveProfile) {
          return mergeCloudWaveProfile(data.waveProfile);
        }
      }
    } catch (_) {}
    return null;
  }

  function emitUpdate(extra = {}) {
    const payload = {
      active: _active,
      fetching: _isFetching,
      vibe: _state.vibe,
      familiarity: _state.familiarity,
      statusText: _statusText,
      error: _lastError,
      upcoming: getUpcomingTracks(8),
      currentTrack: getCurrentTrack(),
      ...extra
    };
    _listeners.forEach(fn => {
      try { fn(payload); } catch (_) {}
    });
    if (typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        root.dispatchEvent(new CustomEvent('gp:wave-updated', { detail: payload }));
      } catch (_) {}
    }
  }

  // --- Normalization & Token Extraction Helpers ---
  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\(.*?(slowed|reverb|speed|nightcore|remix|reupload|prod\.|feat\.|ft\.).*?\)/gi, ' ')
      .replace(/\[.*?\]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeArtistKey(artist) {
    return normalizeText(artist) || 'unknown';
  }

  function getTrackIdentityKey(track) {
    const artist = normalizeArtistKey(track?.artist);
    const title = normalizeText(track?.title);
    if (!title) return `id:${String(track?.id || '')}`;
    return `${artist}::${title}`;
  }

  function extractTrackTokens(track) {
    if (!track || typeof track !== 'object') return [];
    const raw = `${track.genre || ''} ${track.tagList || ''} ${track.tags || ''}`.toLowerCase();
    const cleaned = raw
      .replace(/["'#]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
      .trim();
    const tokens = new Set();
    if (cleaned) {
      cleaned.split(/\s+/).forEach(tok => {
        const t = tok.replace(/^-+|-+$/g, '');
        if (t.length >= 3 && t.length <= 24 && !TOKEN_STOPWORDS.has(t) && !/^\d+$/.test(t)) {
          tokens.add(t);
        }
      });
    }
    // Also extract vibe keywords present in title if metadata tags are sparse
    const titleHay = String(track.title || '').toLowerCase();
    for (const v of VIBE_OPTIONS) {
      for (const kw of v.keywords) {
        if (titleHay.includes(kw)) tokens.add(kw);
      }
    }
    return Array.from(tokens).slice(0, 8);
  }

  function parseDurationSec(duration) {
    if (typeof duration === 'number' && Number.isFinite(duration)) {
      return duration > 2000 ? Math.round(duration / 1000) : Math.round(duration);
    }
    if (!duration) return 0;
    const parts = String(duration).trim().split(':').map(n => Number(n));
    if (parts.some(n => !Number.isFinite(n))) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  function getVibeDef(vibeId) {
    return VIBE_OPTIONS.find(v => v.id === vibeId) || VIBE_OPTIONS[0];
  }

  function getFamiliarityDef(famId) {
    return FAMILIARITY_OPTIONS.find(f => f.id === famId) || FAMILIARITY_OPTIONS[1];
  }

  function getDirectSC() {
    return root.DirectSoundCloudEngine || root.GP?.DirectSoundCloudEngine || null;
  }

  function getBackendUrl() {
    return root.BACKEND_URL || (root.API_URL ? `${root.API_URL}/api` : 'https://music-backend-iyni.onrender.com/api');
  }

  function getPlaylist() {
    if (root.GP?.Player?.getPlaylist) return root.GP.Player.getPlaylist();
    return Array.isArray(root.playlist) ? root.playlist : [];
  }

  function getCurrentIndex() {
    if (root.GP?.Player?.getCurrentTrackIndex) return root.GP.Player.getCurrentTrackIndex();
    return typeof root.currentTrackIndex === 'number' ? root.currentTrackIndex : -1;
  }

  function getCurrentTrack() {
    if (root.GP?.Player?.getActivePlayingTrack) {
      return root.GP.Player.getActivePlayingTrack() || getPlaylist()[getCurrentIndex()] || null;
    }
    return root.activePlayingTrack || getPlaylist()[getCurrentIndex()] || null;
  }

  function setWavePlaylist(nextArray) {
    _isInternalPlaylistWrite = true;
    _waveQueueRef = nextArray;
    try {
      if (root.GP?.Player?.setPlaylist) {
        root.GP.Player.setPlaylist(nextArray);
      } else {
        root.playlist = nextArray;
      }
    } finally {
      _isInternalPlaylistWrite = false;
    }
  }

  function clampArtistDelta(val) {
    return Math.max(-12, Math.min(15, Number(val) || 0));
  }

  function nudgeArtistAffinity(artistName, delta, { save = true } = {}) {
    const key = normalizeArtistKey(artistName);
    if (!key || key === 'unknown') return;
    const prev = Number(_state.artistDelta[key]) || 0;
    _state.artistDelta[key] = Number(clampArtistDelta(prev + delta).toFixed(2));
    if (save) savePersistedState();
  }

  function nudgeTrackTags(track, delta, { save = false } = {}) {
    const tokens = extractTrackTokens(track);
    if (!tokens.length) return;
    tokens.forEach(tok => {
      const prev = Number(_state.tagWeights[tok]) || 0;
      _state.tagWeights[tok] = Number(Math.max(-10, Math.min(15, prev + delta)).toFixed(2));
    });
    if (save) savePersistedState();
  }

  function rememberRecentWaveId(trackId, ts = Date.now()) {
    const id = String(trackId || '');
    if (!id) return;
    _state.recentExposures[id] = ts;
  }

  function isTrackDisliked(trackId) {
    return _state.dislikedIds.includes(String(trackId || ''));
  }

  function getExposurePenalty(trackId, familiarity = _state.familiarity, now = Date.now()) {
    const ts = Number(_state.recentExposures?.[String(trackId || '')]) || 0;
    if (!ts) return 0;
    const ageMs = Math.max(0, now - ts);
    if (ageMs < 6 * HOUR_MS) return -55;
    if (ageMs < DAY_MS) {
      return familiarity === 'new' ? -44 : familiarity === 'familiar' ? -20 : -32;
    }
    if (ageMs < 7 * DAY_MS) {
      return familiarity === 'new' ? -36 : familiarity === 'familiar' ? -6 : -20;
    }
    if (ageMs < 14 * DAY_MS) {
      return familiarity === 'new' ? -22 : familiarity === 'familiar' ? 0 : -10;
    }
    return 0;
  }

  function getSafeLikedTracks() {
    try {
      if (typeof root.getLikedTracks === 'function') return root.getLikedTracks() || [];
      if (root.GP?.Views?.Library?.getLikedTracks) return root.GP.Views.Library.getLikedTracks() || [];
    } catch (_) {}
    return [];
  }

  function getSafePlayHistory() {
    try {
      if (typeof root.getPlayHistory === 'function') return root.getPlayHistory() || [];
      if (root.GP?.Views?.Library?.getPlayHistory) return root.GP.Views.Library.getPlayHistory() || [];
    } catch (_) {}
    return [];
  }

  function getSafeFollowedArtists() {
    try {
      if (typeof root.getFollowedArtists === 'function') return root.getFollowedArtists() || [];
      if (root.GP?.Views?.Artist?.getFollowedArtists) return root.GP.Views.Artist.getFollowedArtists() || [];
    } catch (_) {}
    return [];
  }

  function getSafeSearchHistory() {
    try {
      if (typeof root.getSearchHistory === 'function') return root.getSearchHistory() || [];
    } catch (_) {}
    return [];
  }

  function getSafePlayStats() {
    try {
      if (root.GP?.Player?.getUnifiedListeningStats) return root.GP.Player.getUnifiedListeningStats() || {};
      if (typeof root.getProfilePlayStats === 'function') return { tracks: root.getProfilePlayStats() || {} };
    } catch (_) {}
    return {};
  }

  // Weighted stochastic sampling without replacement (prevents identical top-3 seeds every restart)
  function sampleWeightedSeeds(items, count, randFn = Math.random) {
    const pool = items.map(item => ({ item, weight: Math.max(1, Number(item.weight) || 1) }));
    const picked = [];
    while (picked.length < count && pool.length > 0) {
      const total = pool.reduce((sum, x) => sum + x.weight, 0);
      let r = randFn() * total;
      let chosenIdx = 0;
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i].weight;
        if (r <= 0) {
          chosenIdx = i;
          break;
        }
      }
      picked.push(pool.splice(chosenIdx, 1)[0].item);
    }
    return picked;
  }

  // --- Taste Profile Builder ---
  function buildTasteProfile() {
    const artistScores = new Map();
    const tagScores = new Map();
    const seedTracks = [];
    const seenSeedIds = new Set();
    const knownIds = new Set();
    const knownIdentities = new Set();

    const likedTracks = getSafeLikedTracks();
    const historyTracks = getSafePlayHistory();
    const followedArtists = getSafeFollowedArtists();
    const searchHistory = getSafeSearchHistory();
    const stats = getSafePlayStats();

    const bumpArtist = (name, weight) => {
      const key = normalizeArtistKey(name);
      if (!key || key === 'unknown') return;
      artistScores.set(key, (artistScores.get(key) || 0) + weight);
    };

    const bumpTags = (track, weight) => {
      extractTrackTokens(track).forEach(tok => {
        tagScores.set(tok, (tagScores.get(tok) || 0) + weight);
      });
    };

    const markKnown = (track) => {
      if (!track || !track.id) return;
      knownIds.add(String(track.id));
      knownIdentities.add(getTrackIdentityKey(track));
    };

    const addSeed = (track, weight, reasonTag) => {
      if (!track || !track.id) return;
      const idStr = String(track.id);
      if (isTrackDisliked(idStr)) return;
      if (seenSeedIds.has(idStr)) return;
      seenSeedIds.add(idStr);
      const isScNumeric = (track.source === 'soundcloud' || !track.source) && /^\d+$/.test(idStr);
      seedTracks.push({
        track,
        id: idStr,
        isScNumeric,
        weight,
        reasonTag: reasonTag || track.title || ''
      });
    };

    // 1. Live session momentum seeds (tracks user liked / engaged 20s+ / completed)
    _momentumSeeds.slice(0, 6).forEach((t, idx) => {
      addSeed(t, 125 - idx * 8, t.title);
      bumpArtist(t.artist, 4.5 - idx * 0.4);
      bumpTags(t, 2.5 - idx * 0.25);
    });

    // 2. Listening stats with exponential recency decay
    const now = Date.now();
    Object.values(stats.tracks || {})
      .map(t => {
        markKnown(t);
        const ageDays = t.lastPlayedAt ? Math.max(0, (now - t.lastPlayedAt) / DAY_MS) : 60;
        const recency = 0.4 + 0.6 * Math.exp(-ageDays / 24);
        const secondsBonus = Math.min(4, (t.seconds || 0) / 600);
        return { ...t, score: ((t.count || 0) + secondsBonus) * recency };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 18)
      .forEach((t, idx) => {
        bumpArtist(t.artist, Math.min(6, t.score * 0.8));
        bumpTags(t, Math.min(3, t.score * 0.4));
        if (idx < 12) addSeed(t, 92 - idx * 2.5, t.title);
      });

    // 3. Liked tracks
    likedTracks.slice(0, 35).forEach((t, idx) => {
      markKnown(t);
      bumpArtist(t.artist, 3.2);
      bumpTags(t, 1.4);
      if (idx < 16) addSeed(t, 88 - idx * 1.8, t.title);
    });

    // 4. Followed artists
    followedArtists.slice(0, 14).forEach(art => {
      bumpArtist(art?.name, 5.0);
    });

    // 5. Recent play history
    historyTracks.slice(0, 30).forEach((t, idx) => {
      markKnown(t);
      bumpArtist(t.artist, 1.5);
      bumpTags(t, 0.8);
      if (idx < 10) addSeed(t, 68 - idx * 2, t.title);
    });

    // 6. Apply live user feedback deltas & learned tag weights
    Object.entries(_state.artistDelta || {}).forEach(([artistKey, delta]) => {
      artistScores.set(artistKey, (artistScores.get(artistKey) || 0) + Number(delta || 0));
    });
    Object.entries(_state.tagWeights || {}).forEach(([tok, w]) => {
      tagScores.set(tok, (tagScores.get(tok) || 0) + Number(w || 0));
    });

    // Sort seeds prioritizing numeric SoundCloud IDs for /related graph
    seedTracks.sort((a, b) => {
      if (a.isScNumeric !== b.isScNumeric) return a.isScNumeric ? -1 : 1;
      return b.weight - a.weight;
    });

    // Top positive artists
    const topArtists = [];
    followedArtists.forEach(art => {
      if (!art?.name) return;
      const key = normalizeArtistKey(art.name);
      const score = artistScores.get(key) || 5;
      if (score > -2) topArtists.push({ id: art.id, name: art.name, score });
    });
    Array.from(artistScores.entries())
      .filter(([, score]) => score > 2.2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .forEach(([key, score]) => {
        if (!topArtists.some(a => normalizeArtistKey(a.name) === key)) {
          topArtists.push({ id: null, name: key, score });
        }
      });
    topArtists.sort((a, b) => b.score - a.score);

    const topTags = Array.from(tagScores.entries())
      .filter(([, score]) => score > 0.8)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag, score]) => ({ tag, score }));

    return {
      seedTracks,
      topArtists,
      topTags,
      artistScores,
      tagScores,
      knownIds,
      knownIdentities,
      likedTracks,
      historyTracks,
      followedArtists,
      searchHistory
    };
  }

  // Build dynamic, non-hardcoded discovery queries from the user's real listening profile + vibe
  function buildDynamicDiscoveryQueries(profile, vibeDef, cycle) {
    const queries = [];
    const mods = vibeDef.modifiers && vibeDef.modifiers.length ? vibeDef.modifiers : [''];
    const mod = mods[(cycle + (_state.sessionNonce || 0)) % mods.length];

    // 1. Learned tags + active vibe modifier
    if (profile.topTags.length > 0) {
      const tagA = profile.topTags[(cycle + (_state.sessionNonce || 0)) % profile.topTags.length].tag;
      const tagB = profile.topTags.length > 1
        ? profile.topTags[(cycle + (_state.sessionNonce || 0) + 1) % profile.topTags.length].tag
        : '';
      const q = [tagA, mod || tagB].filter(Boolean).join(' ').trim();
      if (q) queries.push(q);
    }

    // 2. Top artist style discovery (not just their own tracks)
    if (profile.topArtists.length > 0) {
      const art = profile.topArtists[(cycle + (_state.sessionNonce || 0)) % profile.topArtists.length].name;
      const suffix = mod || (vibeDef.id === 'discovery' ? 'underground' : 'type');
      if (art) queries.push(`${art} ${suffix}`.trim());
    }

    // 3. User's own search history combined with vibe modifier
    if (profile.searchHistory.length > 0) {
      const sh = String(profile.searchHistory[(cycle + (_state.sessionNonce || 0)) % profile.searchHistory.length] || '').trim();
      if (sh) queries.push(mod ? `${sh} ${mod}` : sh);
    }

    // 4. Cold-start fallback ONLY if user has no tags/artists/searches yet
    if (queries.length === 0) {
      const fallbackList = vibeDef.searchQueries || ['underground trap melodic'];
      queries.push(fallbackList[(cycle + (_state.sessionNonce || 0)) % fallbackList.length]);
      if (fallbackList.length > 1) {
        queries.push(fallbackList[(cycle + (_state.sessionNonce || 0) + 1) % fallbackList.length]);
      }
    }

    return Array.from(new Set(queries.filter(Boolean)));
  }

  // --- Scoring, Quality Gate & Diversity Sequencer ---
  function matchesVibeScore(track, vibeId) {
    if (vibeId === 'mix') return 0;
    const def = getVibeDef(vibeId);
    const haystack = `${track.title || ''} ${track.artist || ''} ${track.genre || ''} ${track.tagList || ''}`.toLowerCase();
    let score = 0;

    if (vibeId === 'discovery') {
      const plays = Number(track.playbackCount ?? track.playback_count ?? 0);
      if (plays >= 1500 && plays <= 250000) score += 18;
      else if (plays > 0 && plays < 1500) score += 8;
      else if (plays > 5000000) score -= 12;
    }

    let keywordHits = 0;
    for (const kw of def.keywords) {
      if (haystack.includes(kw)) {
        keywordHits++;
        if (keywordHits >= 3) break;
      }
    }
    score += keywordHits * 8;
    return score;
  }

  function scoreLearnedTagMatch(track, profile) {
    if (!profile?.tagScores || profile.tagScores.size === 0) return 0;
    const tokens = extractTrackTokens(track);
    if (!tokens.length) return 0;
    let total = 0;
    for (const tok of tokens) {
      const w = Number(profile.tagScores.get(tok)) || 0;
      total += w * 1.8;
    }
    return Math.max(-16, Math.min(20, total));
  }

  function rankAndSequenceCandidates(candidates, profile, options = {}) {
    const vibeId = options.vibe || _state.vibe;
    const famDef = getFamiliarityDef(options.familiarity || _state.familiarity);
    const strictNew = famDef.id === 'new' && options.strictNew !== false;
    const excludedIds = new Set(options.excludedIds || []);
    const excludedIdentities = new Set(options.excludedIdentities || []);
    const pivotAwayArtist = options.pivotAwayFrom ? normalizeArtistKey(options.pivotAwayFrom.artist) : null;
    const maxCount = options.maxCount || BATCH_TARGET_SIZE;
    const now = Date.now();

    const poolBase = {
      related: 42,
      artist: famDef.id === 'new' ? 28 : 34,
      vibe: famDef.id === 'new' ? 34 : 28,
      trending: 20,
      familiar: famDef.id === 'new' ? -40 : famDef.id === 'familiar' ? 54 : 24
    };

    const jitterAmplitude = (famDef.id === 'new' || vibeId === 'discovery') ? 18 : famDef.id === 'familiar' ? 10 : 14;

    const scored = [];
    const seenIds = new Set(excludedIds);
    const seenIdentities = new Set(excludedIdentities);

    for (const item of candidates) {
      const track = item.track || item;
      if (!track || !track.id) continue;
      const idStr = String(track.id);
      if (seenIds.has(idStr) || isTrackDisliked(idStr) || _sessionExcludedIds.has(idStr)) continue;

      const identity = getTrackIdentityKey(track);
      if (seenIdentities.has(identity)) continue;

      // Strict "Новое" enforcement across ALL pools (Pool A/B/C included!)
      const isKnownTrack = Boolean(profile?.knownIds?.has(idStr) || profile?.knownIdentities?.has(identity));
      if (strictNew && isKnownTrack) continue;

      const durSec = parseDurationSec(track.duration);
      // Quality gate: filter short clips (<25s) & long DJ sets (>12m)
      if (durSec > 0 && (durSec < MIN_DURATION_SEC || durSec > MAX_DURATION_SEC)) continue;

      const artistKey = normalizeArtistKey(track.artist);
      if (pivotAwayArtist && artistKey === pivotAwayArtist) continue;

      const artistAffinity = Number(profile.artistScores.get(artistKey)) || 0;
      const artistDelta = Number(_state.artistDelta[artistKey]) || 0;

      // Hard suppress heavily disliked artists
      if (artistDelta <= -6) continue;

      const poolKey = item.pool || 'vibe';
      let score = poolBase[poolKey] ?? 24;
      score += Math.min(20, Math.max(-18, artistAffinity * 2.5));
      score += artistDelta * 3.5;
      score += matchesVibeScore(track, vibeId);
      score += scoreLearnedTagMatch(track, profile);

      // Exposure cooldown penalty so recently played Wave tracks don't resurface across restarts
      score += getExposurePenalty(idStr, famDef.id, now);

      // In "Новое" mode, reward unfamiliar artists and penalize known tracks if relaxed pass runs
      if (famDef.id === 'new') {
        if (isKnownTrack) score -= 50;
        if (artistAffinity <= 0.5) score += 10;
      }

      // Organic exploration temperature so every launch feels fresh
      const randVal = typeof options.jitterFn === 'function' ? options.jitterFn() : Math.random();
      const jitter = (randVal * 2 - 1) * jitterAmplitude;
      score += jitter;

      seenIds.add(idStr);
      seenIdentities.add(identity);

      scored.push({
        track: {
          ...track,
          id: idStr,
          source: track.source || 'soundcloud',
          _waveReason: item.reason || track._waveReason || 'Подобрано для вас',
          _wavePool: poolKey
        },
        artistKey,
        pool: poolKey,
        score
      });
    }

    scored.sort((a, b) => b.score - a.score);

    // Diversity-aware greedy sequencer: cap max tracks per artist per batch & prevent clustering
    const result = [];
    const remaining = [...scored];
    const recentArtists = [];
    const artistBatchCounts = new Map();
    const maxPerArtist = options.maxPerArtist || 2;

    const maxFamiliarSlots = Math.max(
      famDef.id === 'familiar' ? 1 : 0,
      Math.round(maxCount * famDef.familiarRatio)
    );
    let familiarUsed = 0;

    while (result.length < maxCount && remaining.length > 0) {
      let pickIdx = -1;

      // First pass: respect 3-slot artist spacing, per-artist cap, and familiarity cap
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        if (cand.pool === 'familiar' && familiarUsed >= maxFamiliarSlots) continue;
        if ((artistBatchCounts.get(cand.artistKey) || 0) >= maxPerArtist) continue;
        if (recentArtists.slice(-3).includes(cand.artistKey)) continue;
        pickIdx = i;
        break;
      }

      // Second pass: relax spacing to 1 slot, keep per-artist cap
      if (pickIdx === -1) {
        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          if (cand.pool === 'familiar' && familiarUsed >= maxFamiliarSlots && remaining.some(r => r.pool !== 'familiar')) continue;
          if ((artistBatchCounts.get(cand.artistKey) || 0) >= maxPerArtist) continue;
          if (recentArtists.length > 0 && recentArtists[recentArtists.length - 1] === cand.artistKey) continue;
          pickIdx = i;
          break;
        }
      }

      // Third pass: relax cap only if pool is too narrow to fill remaining slots
      if (pickIdx === -1) {
        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          if (recentArtists.length > 0 && recentArtists[recentArtists.length - 1] === cand.artistKey) continue;
          pickIdx = i;
          break;
        }
      }

      // Final pass: take best remaining
      if (pickIdx === -1) pickIdx = 0;

      const [chosen] = remaining.splice(pickIdx, 1);
      if (chosen.pool === 'familiar') familiarUsed++;
      artistBatchCounts.set(chosen.artistKey, (artistBatchCounts.get(chosen.artistKey) || 0) + 1);
      result.push(chosen.track);
      recentArtists.push(chosen.artistKey);
    }

    return result;
  }

  // --- Multi-Pool Real Network Fetcher ---
  async function fetchRelatedForTrack(seedId, limit = 14) {
    const sc = getDirectSC();
    if (sc && typeof sc.getRelatedTracks === 'function') {
      try {
        const res = await sc.getRelatedTracks(seedId, limit);
        if (Array.isArray(res) && res.length) return res;
      } catch (_) {}
    }
    try {
      const res = await fetch(`${getBackendUrl()}/search/related?trackId=${encodeURIComponent(seedId)}`);
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d?.results)) return d.results;
      }
    } catch (_) {}
    return [];
  }

  async function fetchWaveBatch(options = {}) {
    const profile = buildTasteProfile();
    const vibeId = options.vibe || _state.vibe;
    const vibeDef = getVibeDef(vibeId);
    const famId = options.familiarity || _state.familiarity;
    const targetCount = options.count || BATCH_TARGET_SIZE;
    const sc = getDirectSC();
    const cycle = _fetchCycle++;
    const now = Date.now();

    const currentQueue = getPlaylist();
    const recentHardWindowMs = famId === 'new' ? 14 * DAY_MS : famId === 'familiar' ? 6 * HOUR_MS : 2 * DAY_MS;
    const recentExcluded = Object.entries(_state.recentExposures || {})
      .filter(([, ts]) => (now - ts) < recentHardWindowMs)
      .map(([id]) => id);

    const excludedIds = new Set([
      ...recentExcluded,
      ...currentQueue.map(t => String(t?.id || '')),
      ...Array.from(_sessionExcludedIds)
    ]);
    const excludedIdentities = new Set(currentQueue.map(getTrackIdentityKey));

    const poolItems = [];
    const tasks = [];

    // Helper: pick weighted stochastic seeds (never identical top-3 on restart!)
    const scSeeds = profile.seedTracks.filter(s => s.isScNumeric);
    const chosenSeeds = [];
    if (options.seedTrack && /^\d+$/.test(String(options.seedTrack.id))) {
      chosenSeeds.push({ id: String(options.seedTrack.id), track: options.seedTrack, reasonTag: options.seedTrack.title });
    }
    if (scSeeds.length > 0) {
      const remainingSeeds = scSeeds.filter(s => !chosenSeeds.some(x => x.id === s.id));
      const sampled = sampleWeightedSeeds(remainingSeeds, Math.max(0, 3 - chosenSeeds.length));
      sampled.forEach(s => chosenSeeds.push(s));
    }

    // Pool A: SoundCloud /tracks/:id/related graph (primary intelligence!)
    chosenSeeds.forEach(seed => {
      tasks.push((async () => {
        const related = await fetchRelatedForTrack(seed.id, 14);
        const shortSeed = String(seed.reasonTag || '').slice(0, 26);
        related.forEach(track => {
          poolItems.push({
            track,
            pool: 'related',
            reason: shortSeed ? `Похоже на «${shortSeed}»` : 'Из графа похожих'
          });
        });
      })());
    });

    // Pool B: Artist deep cuts (rotated using sessionNonce + cycle)
    if (profile.topArtists.length > 0 && sc && typeof sc.getArtistTracks === 'function') {
      const artStart = (cycle + (_state.sessionNonce || 0)) % profile.topArtists.length;
      const pickedArtists = [];
      for (let i = 0; i < profile.topArtists.length && pickedArtists.length < 2; i++) {
        pickedArtists.push(profile.topArtists[(artStart + i) % profile.topArtists.length]);
      }
      pickedArtists.forEach(art => {
        tasks.push((async () => {
          const tracks = await sc.getArtistTracks(art.id || art.name, 10);
          tracks.forEach(track => {
            poolItems.push({
              track,
              pool: 'artist',
              reason: `В стиле ${track.artist || art.name}`
            });
          });
        })());
      });
    }

    // Pool C: Dynamic taste-derived discovery searches (no hardcoded repetition!)
    if (sc && typeof sc.search === 'function') {
      const dynamicQueries = buildDynamicDiscoveryQueries(profile, vibeDef, cycle);
      const queryCount = (chosenSeeds.length === 0 || famId === 'new' || vibeId === 'discovery')
        ? Math.min(2, dynamicQueries.length)
        : 1;
      for (let qi = 0; qi < queryCount; qi++) {
        const query = dynamicQueries[qi % dynamicQueries.length];
        const offset = (((_state.sessionNonce || 0) + cycle + qi) % 5) * 8;
        tasks.push((async () => {
          const found = await sc.search(query, 14, offset);
          found.forEach(track => {
            poolItems.push({
              track,
              pool: 'vibe',
              reason: vibeId === 'mix' ? 'Открытия под ваш вкус' : `Вайб: ${vibeDef.label}`
            });
          });
        })());
      }
    }

    // Pool D: Familiar liked/top anchors (never added in 'new' mode)
    if (famId !== 'new' && profile.likedTracks.length > 0) {
      profile.likedTracks.forEach(track => {
        if (!track?.id) return;
        poolItems.push({
          track,
          pool: 'familiar',
          reason: 'Из любимого'
        });
      });
    }

    await Promise.allSettled(tasks);

    // Cold-start / offline fallback from cached home trending tracks
    if (poolItems.length < 6) {
      const homeData = root.originalHomeData || root.GP?.Views?.Home?.getOriginalHomeData?.();
      const trending = [...(homeData?.trending || []), ...(homeData?.top || [])];
      trending.forEach(track => {
        if (!track?.id) return;
        poolItems.push({
          track,
          pool: 'trending',
          reason: 'Популярное сейчас'
        });
      });
    }

    // Pass 1: Strict exclusions (cooldowns + strictNew in 'new' mode)
    let ranked = rankAndSequenceCandidates(poolItems, profile, {
      vibe: vibeId,
      familiarity: famId,
      strictNew: famId === 'new',
      pivotAwayFrom: options.pivotAwayFrom || null,
      excludedIds,
      excludedIdentities,
      maxCount: targetCount
    });

    // Pass 2: Relax recentExposures/strictNew only if pool starved (< 4 tracks), never current queue or dislikes
    if (ranked.length < Math.min(4, targetCount)) {
      const relaxedExcluded = new Set([
        ...currentQueue.map(t => String(t?.id || '')),
        ...Array.from(_sessionExcludedIds)
      ]);
      ranked = rankAndSequenceCandidates(poolItems, profile, {
        vibe: vibeId,
        familiarity: famId,
        strictNew: false,
        pivotAwayFrom: options.pivotAwayFrom || null,
        excludedIds: relaxedExcluded,
        excludedIdentities,
        maxCount: targetCount
      });
    }

    return ranked;
  }

  // Live similarity steering: when user listens 20s+ to a track, weave 1-2 fresh related tracks ahead
  async function steerUpcomingTowardsTrack(track) {
    if (!_active || _isSteering || !track || !track.id) return;
    const idStr = String(track.id);
    if (!/^\d+$/.test(idStr)) return;
    _isSteering = true;
    const versionAtStart = _sessionVersion;

    try {
      const related = await fetchRelatedForTrack(idStr, 10);
      if (!_active || versionAtStart !== _sessionVersion || !related.length) return;

      const profile = buildTasteProfile();
      const currentPl = getPlaylist();
      const idx = getCurrentIndex();
      const excludedIds = new Set([
        ...currentPl.map(t => String(t?.id || '')),
        ...Array.from(_sessionExcludedIds)
      ]);
      const excludedIdentities = new Set(currentPl.map(getTrackIdentityKey));

      const shortTitle = String(track.title || '').slice(0, 24);
      const candidates = related.map(t => ({
        track: t,
        pool: 'related',
        reason: shortTitle ? `В духе «${shortTitle}»` : 'Под ваш текущий вайб'
      }));

      const picks = rankAndSequenceCandidates(candidates, profile, {
        vibe: _state.vibe,
        familiarity: _state.familiarity,
        strictNew: _state.familiarity === 'new',
        excludedIds,
        excludedIdentities,
        maxCount: 2
      });

      if (!picks.length || !_active || versionAtStart !== _sessionVersion) return;

      const latestPl = getPlaylist();
      const latestIdx = getCurrentIndex();
      const insertAt = Math.min(latestPl.length, Math.max(0, latestIdx + 2));
      const updated = latestPl.slice();
      updated.splice(insertAt, 0, ...picks);
      setWavePlaylist(updated);
      picks.forEach(t => rememberRecentWaveId(t.id));
      savePersistedState();
      emitUpdate();
    } catch (_) {
    } finally {
      _isSteering = false;
    }
  }

  // --- Public Queue Operations ---
  function getUpcomingTracks(limit = 8) {
    if (!_active) return [];
    const pl = getPlaylist();
    const idx = getCurrentIndex();
    if (!Array.isArray(pl) || pl.length === 0) return [];
    const start = idx >= 0 ? idx + 1 : 0;
    return pl.slice(start, start + limit);
  }

  function trimOldHistoryIfNeeded() {
    const pl = getPlaylist();
    const idx = getCurrentIndex();
    if (idx > MAX_HISTORY_BEHIND) {
      const drop = idx - MAX_HISTORY_BEHIND;
      const trimmed = pl.slice(drop);
      setWavePlaylist(trimmed);
      if (root.GP?.Player?.setCurrentTrackIndex) {
        root.GP.Player.setCurrentTrackIndex(idx - drop);
      } else {
        root.currentTrackIndex = idx - drop;
      }
    }
  }

  async function ensureBuffer({ force = false } = {}) {
    if (!_active) return [];
    if (_isFetching && _fetchPromise) return _fetchPromise;

    const pl = getPlaylist();
    const idx = getCurrentIndex();
    const remaining = pl.length - (idx + 1);
    if (!force && remaining >= BUFFER_LOW_WATERMARK) return [];

    const versionAtStart = _sessionVersion;
    _isFetching = true;
    _statusText = 'Подбираем следующие треки...';
    emitUpdate();

    _fetchPromise = (async () => {
      try {
        const nextTracks = await fetchWaveBatch({
          count: BATCH_TARGET_SIZE,
          seedTrack: getCurrentTrack()
        });
        if (!_active || versionAtStart !== _sessionVersion) return [];
        if (nextTracks.length > 0) {
          const currentPl = getPlaylist();
          const combined = currentPl.concat(nextTracks);
          setWavePlaylist(combined);
          nextTracks.forEach(t => rememberRecentWaveId(t.id));
          savePersistedState();
          trimOldHistoryIfNeeded();
        }
        _statusText = 'Бесконечный поток • автообновление';
        _lastError = null;
        return nextTracks;
      } catch (err) {
        _lastError = err?.message || 'Ошибка подбора треков';
        return [];
      } finally {
        _isFetching = false;
        _fetchPromise = null;
        emitUpdate();
      }
    })();

    return _fetchPromise;
  }

  async function startWave(options = {}) {
    const {
      openOverlay = true,
      vibe,
      familiarity,
      seedTrack = null
    } = options;

    if (vibe && VIBE_OPTIONS.some(v => v.id === vibe)) _state.vibe = vibe;
    if (familiarity && FAMILIARITY_OPTIONS.some(f => f.id === familiarity)) _state.familiarity = familiarity;
    _state.sessionNonce = (_state.sessionNonce || 0) + 1;
    savePersistedState({ immediateCloud: false });

    _sessionVersion++;
    const myVersion = _sessionVersion;
    _active = true;
    _consecutiveSkips = 0;
    _sessionExcludedIds.clear();
    _momentumSeeds = seedTrack ? [seedTrack] : [];
    _isFetching = true;
    _lastError = null;
    _statusText = 'Собираем персональную волну...';

    if (openOverlay && root.GP?.ExpandedPlayer?.open) {
      root.GP.ExpandedPlayer.open({ mode: 'wave' });
    }
    emitUpdate();

    try {
      const initialTracks = await fetchWaveBatch({
        count: 14,
        vibe: _state.vibe,
        familiarity: _state.familiarity,
        seedTrack
      });

      if (myVersion !== _sessionVersion) return [];

      if (initialTracks.length === 0) {
        _active = false;
        _isFetching = false;
        _lastError = 'Не удалось собрать волну. Проверьте соединение.';
        _statusText = '';
        emitUpdate();
        if (typeof root.showToastNotification === 'function') {
          root.showToastNotification('Не удалось собрать волну. Проверьте соединение.', 'warning', 'Моя волна');
        }
        return [];
      }

      setWavePlaylist(initialTracks);
      initialTracks.forEach(t => rememberRecentWaveId(t.id));
      savePersistedState();

      _isFetching = false;
      _statusText = 'Бесконечный поток • автообновление';

      if (root.GP?.Player?.playTrack) {
        root.GP.Player.playTrack(0);
      } else if (typeof root.playTrack === 'function') {
        root.playTrack(0);
      }

      emitUpdate();
      return initialTracks;
    } catch (err) {
      if (myVersion === _sessionVersion) {
        _active = false;
        _isFetching = false;
        _lastError = err?.message || 'Ошибка запуска волны';
        emitUpdate();
      }
      return [];
    }
  }

  async function refreshUpcoming(options = {}) {
    if (!_active) {
      return startWave({ openOverlay: false });
    }
    const versionAtStart = _sessionVersion;
    _isFetching = true;
    _statusText = options.pivotAwayFrom
      ? 'Меняем направление волны...'
      : 'Обновляем поток под настроение...';
    emitUpdate();

    try {
      const curTrack = getCurrentTrack();
      const idx = getCurrentIndex();
      const pl = getPlaylist();
      const keptHistory = idx >= 0 ? pl.slice(0, idx + 1) : (curTrack ? [curTrack] : []);

      const nextTracks = await fetchWaveBatch({
        count: BATCH_TARGET_SIZE + 2,
        vibe: _state.vibe,
        familiarity: _state.familiarity,
        seedTrack: options.pivotAwayFrom ? null : curTrack,
        pivotAwayFrom: options.pivotAwayFrom || null
      });

      if (!_active || versionAtStart !== _sessionVersion) return [];
      const curId = curTrack ? String(curTrack.id) : null;
      const filtered = nextTracks.filter(t => String(t.id) !== curId);
      const merged = keptHistory.concat(filtered);
      setWavePlaylist(merged);
      filtered.forEach(t => rememberRecentWaveId(t.id));
      savePersistedState();
      _statusText = 'Бесконечный поток • автообновление';
      return filtered;
    } finally {
      _isFetching = false;
      emitUpdate();
    }
  }

  function setVibe(vibeId) {
    if (!VIBE_OPTIONS.some(v => v.id === vibeId)) return;
    if (_state.vibe === vibeId && _active) return;
    _state.vibe = vibeId;
    savePersistedState({ immediateCloud: true });
    emitUpdate();
    if (_active) refreshUpcoming();
  }

  function setFamiliarity(famId) {
    if (!FAMILIARITY_OPTIONS.some(f => f.id === famId)) return;
    if (_state.familiarity === famId && _active) return;
    _state.familiarity = famId;
    savePersistedState({ immediateCloud: true });
    emitUpdate();
    if (_active) refreshUpcoming();
  }

  function jumpToUpcoming(trackId) {
    if (!_active) return false;
    const pl = getPlaylist();
    const targetIdx = pl.findIndex((t, i) => i > getCurrentIndex() && String(t?.id) === String(trackId));
    if (targetIdx === -1) return false;
    if (root.GP?.Player?.playTrack) {
      root.GP.Player.playTrack(targetIdx);
    } else if (typeof root.playTrack === 'function') {
      root.playTrack(targetIdx);
    }
    ensureBuffer();
    emitUpdate();
    return true;
  }

  function dismissUpcoming(trackId) {
    if (!_active) return false;
    const pl = getPlaylist();
    const idx = getCurrentIndex();
    const targetIdx = pl.findIndex((t, i) => i > idx && String(t?.id) === String(trackId));
    if (targetIdx === -1) return false;
    const [removed] = pl.splice(targetIdx, 1);
    _sessionExcludedIds.add(String(trackId));
    if (removed?.artist) nudgeArtistAffinity(removed.artist, -1.0, { save: false });
    if (removed) nudgeTrackTags(removed, -0.6, { save: false });
    savePersistedState();
    setWavePlaylist(pl);
    ensureBuffer();
    emitUpdate();
    return true;
  }

  function dislikeCurrentTrack() {
    const track = getCurrentTrack();
    if (!track || !track.id) return false;
    const idStr = String(track.id);
    if (!_state.dislikedIds.includes(idStr)) {
      _state.dislikedIds.push(idStr);
    }
    _sessionExcludedIds.add(idStr);
    _momentumSeeds = _momentumSeeds.filter(t => String(t?.id) !== idStr);
    nudgeArtistAffinity(track.artist, -4.0, { save: false });
    nudgeTrackTags(track, -1.8, { save: false });
    savePersistedState({ immediateCloud: true });

    // Remove other upcoming tracks from the exact same artist if disliked
    if (_active && track.artist) {
      const badArtist = normalizeArtistKey(track.artist);
      const pl = getPlaylist();
      const idx = getCurrentIndex();
      const kept = pl.filter((t, i) => i <= idx || normalizeArtistKey(t?.artist) !== badArtist);
      setWavePlaylist(kept);
    }

    if (typeof root.showToastNotification === 'function') {
      root.showToastNotification('Скрыли трек — подстраиваем волну', 'info', 'Моя волна');
    }

    if (_active) {
      if (root.GP?.Player?.playNext) root.GP.Player.playNext({ fromEnded: true });
      else if (typeof root.playNext === 'function') root.playNext();
      ensureBuffer();
    }
    emitUpdate();
    return true;
  }

  function onTrackLiked(track) {
    if (!track || !track.id) return;
    _consecutiveSkips = 0;
    nudgeArtistAffinity(track.artist, 3.5, { save: false });
    nudgeTrackTags(track, 2.5, { save: false });
    rememberRecentWaveId(track.id);
    savePersistedState();
    _momentumSeeds = [track, ..._momentumSeeds.filter(t => String(t?.id) !== String(track.id))].slice(0, 6);
    if (_active) emitUpdate();
  }

  function onTrackEngaged(track, listenedSec = 20, duration = 0) {
    if (!track || !track.id) return;
    _consecutiveSkips = 0;
    nudgeArtistAffinity(track.artist, 1.2, { save: false });
    nudgeTrackTags(track, 1.0, { save: false });
    rememberRecentWaveId(track.id);
    savePersistedState();
    _momentumSeeds = [track, ..._momentumSeeds.filter(t => String(t?.id) !== String(track.id))].slice(0, 6);
    if (_active) {
      steerUpcomingTowardsTrack(track);
    }
  }

  function onTrackCompleted(track) {
    if (!track || !track.id) return;
    _consecutiveSkips = 0;
    nudgeArtistAffinity(track.artist, 2.0, { save: false });
    nudgeTrackTags(track, 1.6, { save: false });
    rememberRecentWaveId(track.id);
    savePersistedState();
    _momentumSeeds = [track, ..._momentumSeeds.filter(t => String(t?.id) !== String(track.id))].slice(0, 6);
    if (_active) ensureBuffer();
  }

  function onTrackSkipped(track, listenedSec = 0, duration = 0) {
    if (!track || !track.id || !_active) return;
    rememberRecentWaveId(track.id);
    if (listenedSec < 10) {
      nudgeArtistAffinity(track.artist, -2.2, { save: false });
      nudgeTrackTags(track, -1.2, { save: false });
      savePersistedState();
      _consecutiveSkips++;
      if (_consecutiveSkips >= 2) {
        _consecutiveSkips = 0;
        refreshUpcoming({ pivotAwayFrom: track });
      }
    } else if (listenedSec < 20) {
      nudgeArtistAffinity(track.artist, -0.6, { save: false });
      nudgeTrackTags(track, -0.4, { save: false });
      savePersistedState();
    }
  }

  function stopWave() {
    if (!_active) return;
    _active = false;
    _waveQueueRef = null;
    _sessionVersion++;
    _isFetching = false;
    _consecutiveSkips = 0;
    _statusText = '';
    emitUpdate();
  }

  function onExternalPlaylistChange(nextPlaylist) {
    if (_isInternalPlaylistWrite) return;
    if (!_active) return;
    if (nextPlaylist === _waveQueueRef) return;
    stopWave();
  }

  function onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    _listeners.add(listener);
    return () => _listeners.delete(listener);
  }

  function getState() {
    return {
      ..._state,
      dislikedIds: [..._state.dislikedIds],
      artistDelta: { ..._state.artistDelta },
      tagWeights: { ..._state.tagWeights },
      recentExposures: { ..._state.recentExposures },
      recentWaveIds: getDerivedRecentWaveIds()
    };
  }

  // Export
  GP.Wave = {
    VIBE_OPTIONS,
    FAMILIARITY_OPTIONS,
    isActive: () => _active,
    isFetching: () => _isFetching,
    getSettings: () => ({ vibe: _state.vibe, familiarity: _state.familiarity }),
    getState,
    getVibeDef,
    getFamiliarityDef,
    getUpcomingTracks,
    extractTrackTokens,
    getExposurePenalty,
    buildTasteProfile,
    buildDynamicDiscoveryQueries,
    rankAndSequenceCandidates,
    fetchWaveBatch,
    startWave,
    stopWave,
    ensureBuffer,
    refreshUpcoming,
    setVibe,
    setFamiliarity,
    jumpToUpcoming,
    dismissUpcoming,
    dislikeCurrentTrack,
    onTrackLiked,
    onTrackEngaged,
    onTrackCompleted,
    onTrackSkipped,
    onExternalPlaylistChange,
    onChange,
    reloadForCurrentOwner,
    mergeCloudWaveProfile,
    syncWaveProfileWithCloud,
    // For tests & diagnostics
    _resetForTests: () => {
      _active = false;
      _waveQueueRef = null;
      _isInternalPlaylistWrite = false;
      _isFetching = false;
      _fetchPromise = null;
      _sessionVersion = 0;
      _momentumSeeds = [];
      _sessionExcludedIds.clear();
      _consecutiveSkips = 0;
      _isSteering = false;
      _state = createDefaultPersistedState();
      _fetchCycle = 0;
      _statusText = '';
      _lastError = null;
      if (_cloudSyncTimer) {
        clearTimeout(_cloudSyncTimer);
        _cloudSyncTimer = null;
      }
    }
  };

})(typeof window !== 'undefined' ? window : global);
