/**
 * GlassPlayer - Adaptive Infinite "My Wave 2.0" Engine
 * Namespace: window.GP.Wave
 *
 * Real multi-pool radio engine:
 *  - Pool A: SoundCloud /tracks/:id/related graph from taste & momentum seeds
 *  - Pool B: Top tracks from followed & high-affinity artists
 *  - Pool C: Vibe-targeted discovery searches (energy, chill, dark, discovery, mix)
 *  - Pool D: Familiar liked/top anchors calibrated by familiarity setting
 *
 * Features:
 *  - Live feedback learning (like +3, complete +1.5, fast skip -1.5, dislike -4 + suppress, dismiss -1)
 *  - Quality gate (filters short memes < 25s, long DJ sets > 12m, disliked IDs, duplicates)
 *  - Artist diversity spacing (avoids back-to-back same-artist clustering)
 *  - Infinite rolling buffer with automatic trimming so memory stays bounded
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
      searchQueries: ['underground trap melodic', 'chill hip hop wave', 'electronic synth vibe']
    },
    {
      id: 'energy',
      label: 'Энергия',
      shortLabel: 'Энергия',
      description: 'Драйв, плотный бас и быстрый ритм',
      keywords: ['rage', 'phonk', 'drill', 'trap', 'bass', 'hard', 'hyper', 'remix', 'club', 'energetic', 'jerk', '808', 'boost', 'speed', 'drift'],
      searchQueries: ['rage trap hard bass', 'phonk drift energy', 'underground jerk trap', 'hyperpop electronic bass']
    },
    {
      id: 'chill',
      label: 'Спокойно',
      shortLabel: 'Спокойно',
      description: 'Мягкая атмосфера, мелодии и фоновый грув',
      keywords: ['chill', 'lofi', 'lo-fi', 'ambient', 'calm', 'soft', 'melodic', 'acoustic', 'slow', 'sleep', 'dream', 'r&b', 'rnb', 'soul', 'cloud', 'piano'],
      searchQueries: ['chill lofi beats melodic', 'late night r&b cloud', 'ambient dreamwave soft', 'melodic plugg chill']
    },
    {
      id: 'dark',
      label: 'Тёмный',
      shortLabel: 'Тёмный',
      description: 'Ночной андеграунд, архив и мрачный саунд',
      keywords: ['dark', 'night', 'archive', 'plugg', 'pluggn', 'witch', 'goth', 'shadow', 'void', 'evil', 'hell', 'ghost', 'underground', 'opium', 'sigil', 'crypt'],
      searchQueries: ['dark plugg archive underground', 'dark wave witch house', 'opium underground dark', 'night archive trap']
    },
    {
      id: 'discovery',
      label: 'Открытия',
      shortLabel: 'Открытия',
      description: 'Свежие и редкие треки вне чартов',
      keywords: ['demo', 'unreleased', 'flip', 'archive', 'underground', 'type', 'rare', 'new'],
      searchQueries: ['underground archive rare', 'new indie electronic', 'fresh plugg underground', 'hidden gem beats']
    }
  ];

  const FAMILIARITY_OPTIONS = [
    { id: 'new', label: 'Новое', familiarRatio: 0.05 },
    { id: 'balanced', label: 'Баланс', familiarRatio: 0.22 },
    { id: 'familiar', label: 'Знакомое', familiarRatio: 0.58 }
  ];

  const MIN_DURATION_SEC = 25;
  const MAX_DURATION_SEC = 720; // 12 minutes
  const BUFFER_LOW_WATERMARK = 5;
  const BATCH_TARGET_SIZE = 10;
  const MAX_HISTORY_BEHIND = 24;
  const MAX_RECENT_WAVE_IDS = 80;
  const MAX_DISLIKED_IDS = 300;

  let _active = false;
  let _waveQueueRef = null;
  let _isInternalPlaylistWrite = false;
  let _isFetching = false;
  let _fetchPromise = null;
  let _sessionVersion = 0;
  let _momentumSeeds = []; // Recent loved/completed tracks in current Wave session
  let _sessionExcludedIds = new Set();
  let _listeners = new Set();
  let _lastError = null;
  let _statusText = '';
  let _fetchCycle = 0;

  // --- Storage Helpers ---
  function getOwnerSuffix() {
    if (typeof root.getStorageOwnerSuffix === 'function') {
      return root.getStorageOwnerSuffix();
    }
    if (root.currentUser) {
      const id = root.currentUser.id || root.currentUser._id || root.currentUser.username;
      return `account_${String(id || 'unknown').replace(/[^a-z0-9_-]/gi, '_')}`;
    }
    return root.currentProfile || 'Default';
  }

  function getStateKey() {
    return `gp_wave_state_${getOwnerSuffix()}`;
  }

  function createDefaultPersistedState() {
    return {
      vibe: 'mix',
      familiarity: 'balanced',
      dislikedIds: [],
      artistDelta: {},
      recentWaveIds: []
    };
  }

  function loadPersistedState() {
    const fallback = createDefaultPersistedState();
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const raw = localStorage.getItem(getStateKey());
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        vibe: VIBE_OPTIONS.some(v => v.id === parsed?.vibe) ? parsed.vibe : 'mix',
        familiarity: FAMILIARITY_OPTIONS.some(f => f.id === parsed?.familiarity) ? parsed.familiarity : 'balanced',
        dislikedIds: Array.isArray(parsed?.dislikedIds) ? parsed.dislikedIds.map(String).slice(-MAX_DISLIKED_IDS) : [],
        artistDelta: (parsed?.artistDelta && typeof parsed.artistDelta === 'object') ? parsed.artistDelta : {},
        recentWaveIds: Array.isArray(parsed?.recentWaveIds) ? parsed.recentWaveIds.map(String).slice(-MAX_RECENT_WAVE_IDS) : []
      };
    } catch (_) {
      return fallback;
    }
  }

  let _state = loadPersistedState();

  function savePersistedState() {
    try {
      if (typeof localStorage === 'undefined') return;
      _state.dislikedIds = _state.dislikedIds.slice(-MAX_DISLIKED_IDS);
      _state.recentWaveIds = _state.recentWaveIds.slice(-MAX_RECENT_WAVE_IDS);
      localStorage.setItem(getStateKey(), JSON.stringify(_state));
    } catch (_) {}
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

  // --- Normalization & Utility Helpers ---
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
    return Math.max(-10, Math.min(12, Number(val) || 0));
  }

  function nudgeArtistAffinity(artistName, delta) {
    const key = normalizeArtistKey(artistName);
    if (!key || key === 'unknown') return;
    const prev = Number(_state.artistDelta[key]) || 0;
    _state.artistDelta[key] = clampArtistDelta(prev + delta);
    savePersistedState();
  }

  function rememberRecentWaveId(trackId) {
    const id = String(trackId || '');
    if (!id) return;
    _state.recentWaveIds = _state.recentWaveIds.filter(x => x !== id);
    _state.recentWaveIds.push(id);
    if (_state.recentWaveIds.length > MAX_RECENT_WAVE_IDS) {
      _state.recentWaveIds = _state.recentWaveIds.slice(-MAX_RECENT_WAVE_IDS);
    }
  }

  function isTrackDisliked(trackId) {
    return _state.dislikedIds.includes(String(trackId || ''));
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

  // --- Taste Profile Builder ---
  function buildTasteProfile() {
    const artistScores = new Map();
    const seedTracks = [];
    const seenSeedIds = new Set();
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

    // 1. Live session momentum seeds (tracks user liked/completed during Wave!)
    _momentumSeeds.slice(0, 4).forEach((t, idx) => {
      addSeed(t, 120 - idx * 6, t.title);
      bumpArtist(t.artist, 4.5 - idx * 0.5);
    });

    // 2. Listening stats with exponential recency decay
    const now = Date.now();
    Object.values(stats.tracks || {})
      .map(t => {
        const ageDays = t.lastPlayedAt ? Math.max(0, (now - t.lastPlayedAt) / 86400000) : 60;
        const recency = 0.4 + 0.6 * Math.exp(-ageDays / 24);
        const secondsBonus = Math.min(4, (t.seconds || 0) / 600);
        return { ...t, score: ((t.count || 0) + secondsBonus) * recency };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .forEach((t, idx) => {
        bumpArtist(t.artist, Math.min(6, t.score * 0.8));
        if (idx < 8) addSeed(t, 95 - idx * 3, t.title);
      });

    // 3. Liked tracks
    likedTracks.slice(0, 20).forEach((t, idx) => {
      bumpArtist(t.artist, 3.2);
      if (idx < 10) addSeed(t, 90 - idx * 2, t.title);
    });

    // 4. Followed artists
    followedArtists.slice(0, 10).forEach(art => {
      bumpArtist(art?.name, 5.0);
    });

    // 5. Recent play history
    historyTracks.slice(0, 15).forEach((t, idx) => {
      bumpArtist(t.artist, 1.5);
      if (idx < 6) addSeed(t, 65 - idx * 2, t.title);
    });

    // 6. Apply live user feedback deltas
    Object.entries(_state.artistDelta).forEach(([artistKey, delta]) => {
      artistScores.set(artistKey, (artistScores.get(artistKey) || 0) + Number(delta || 0));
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
      .filter(([, score]) => score > 2.5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .forEach(([key, score]) => {
        if (!topArtists.some(a => normalizeArtistKey(a.name) === key)) {
          topArtists.push({ id: null, name: key, score });
        }
      });
    topArtists.sort((a, b) => b.score - a.score);

    return {
      seedTracks,
      topArtists,
      artistScores,
      likedTracks,
      historyTracks,
      followedArtists,
      searchHistory
    };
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

  function rankAndSequenceCandidates(candidates, profile, options = {}) {
    const vibeId = options.vibe || _state.vibe;
    const famDef = getFamiliarityDef(options.familiarity || _state.familiarity);
    const excludedIds = new Set(options.excludedIds || []);
    const excludedIdentities = new Set(options.excludedIdentities || []);
    const maxCount = options.maxCount || BATCH_TARGET_SIZE;

    const poolBase = {
      related: 42,
      artist: 34,
      vibe: 28,
      trending: 20,
      familiar: famDef.id === 'new' ? -18 : famDef.id === 'familiar' ? 54 : 24
    };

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

      const durSec = parseDurationSec(track.duration);
      // Quality gate: filter 2-second memes & 40-minute DJ sets/podcasts (allow unknown dur=0 if from trusted source)
      if (durSec > 0 && (durSec < MIN_DURATION_SEC || durSec > MAX_DURATION_SEC)) continue;

      const artistKey = normalizeArtistKey(track.artist);
      const artistAffinity = Number(profile.artistScores.get(artistKey)) || 0;
      const artistDelta = Number(_state.artistDelta[artistKey]) || 0;

      // Hard suppress heavily disliked artists unless pool is desperate
      if (artistDelta <= -6) continue;

      const poolKey = item.pool || 'vibe';
      let score = poolBase[poolKey] ?? 24;
      score += Math.min(20, Math.max(-18, artistAffinity * 2.8));
      score += artistDelta * 3.5;
      score += matchesVibeScore(track, vibeId);

      // Gentle stochastic jitter so each launch feels fresh & organic
      const jitter = (typeof options.jitterFn === 'function' ? options.jitterFn() : Math.random()) * 12 - 6;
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
  async function fetchWaveBatch(options = {}) {
    const profile = buildTasteProfile();
    const vibeId = options.vibe || _state.vibe;
    const vibeDef = getVibeDef(vibeId);
    const famId = options.familiarity || _state.familiarity;
    const targetCount = options.count || BATCH_TARGET_SIZE;
    const sc = getDirectSC();
    const cycle = _fetchCycle++;

    const currentQueue = getPlaylist();
    const excludedIds = new Set([
      ..._state.recentWaveIds.slice(-36),
      ...currentQueue.map(t => String(t?.id || '')),
      ...Array.from(_sessionExcludedIds)
    ]);
    const excludedIdentities = new Set(currentQueue.map(getTrackIdentityKey));

    const poolItems = [];
    const tasks = [];

    // Helper: pick rotated seeds so consecutive batches explore fresh branches
    const scSeeds = profile.seedTracks.filter(s => s.isScNumeric);
    const chosenSeeds = [];
    if (options.seedTrack && /^\d+$/.test(String(options.seedTrack.id))) {
      chosenSeeds.push({ id: String(options.seedTrack.id), track: options.seedTrack, reasonTag: options.seedTrack.title });
    }
    if (scSeeds.length > 0) {
      const start = (cycle * 2) % scSeeds.length;
      for (let i = 0; i < scSeeds.length && chosenSeeds.length < 3; i++) {
        const s = scSeeds[(start + i) % scSeeds.length];
        if (!chosenSeeds.some(x => x.id === s.id)) chosenSeeds.push(s);
      }
    }

    // Pool A: SoundCloud /tracks/:id/related graph (primary intelligence!)
    chosenSeeds.forEach(seed => {
      tasks.push((async () => {
        let related = [];
        if (sc && typeof sc.getRelatedTracks === 'function') {
          related = await sc.getRelatedTracks(seed.id, 14);
        } else {
          try {
            const res = await fetch(`${getBackendUrl()}/search/related?trackId=${encodeURIComponent(seed.id)}`);
            if (res.ok) {
              const d = await res.json();
              if (Array.isArray(d?.results)) related = d.results;
            }
          } catch (_) {}
        }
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

    // Pool B: Artist deep cuts (followed or high-affinity artists)
    if (profile.topArtists.length > 0 && sc && typeof sc.getArtistTracks === 'function') {
      const artStart = cycle % profile.topArtists.length;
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

    // Pool C: Vibe-targeted SoundCloud discovery (run 2 queries on cold-start for rich artist diversity)
    if (sc && typeof sc.search === 'function') {
      const qList = vibeDef.searchQueries || ['underground trap'];
      const queryCount = (chosenSeeds.length === 0 || profile.topArtists.length === 0) ? Math.min(2, qList.length) : 1;
      for (let qi = 0; qi < queryCount; qi++) {
        let query = qList[(cycle + qi) % qList.length];
        if (qi === 0 && vibeId === 'mix' && profile.searchHistory.length > 0 && cycle % 2 === 1) {
          query = profile.searchHistory[cycle % profile.searchHistory.length];
        } else if (qi === 0 && vibeId === 'discovery' && profile.topArtists.length > 0 && cycle % 2 === 0) {
          query = `${profile.topArtists[0].name} underground`;
        }
        tasks.push((async () => {
          const found = await sc.search(query, 14, ((cycle + qi) % 3) * 8);
          found.forEach(track => {
            poolItems.push({
              track,
              pool: 'vibe',
              reason: vibeId === 'mix' ? 'Под ваш вкус' : `Вайб: ${vibeDef.label}`
            });
          });
        })());
      }
    }

    // Pool D: Familiar liked/top anchors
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

    // Rank using strict exclusions first; if pool exhausted, allow relaxing recentWaveIds (but never current queue or dislikes)
    let ranked = rankAndSequenceCandidates(poolItems, profile, {
      vibe: vibeId,
      familiarity: famId,
      excludedIds,
      excludedIdentities,
      maxCount: targetCount
    });

    if (ranked.length < Math.min(4, targetCount)) {
      const relaxedExcluded = new Set([
        ...currentQueue.map(t => String(t?.id || '')),
        ...Array.from(_sessionExcludedIds)
      ]);
      ranked = rankAndSequenceCandidates(poolItems, profile, {
        vibe: vibeId,
        familiarity: famId,
        excludedIds: relaxedExcluded,
        excludedIdentities,
        maxCount: targetCount
      });
    }

    return ranked;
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
    savePersistedState();

    _sessionVersion++;
    const myVersion = _sessionVersion;
    _active = true;
    _sessionExcludedIds.clear();
    _momentumSeeds = seedTrack ? [seedTrack] : [];
    _isFetching = true;
    _lastError = null;
    _statusText = 'Собираем персональную волну...';

    // Open Wave stage immediately so the user sees live animated feedback while tracks load!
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

  async function refreshUpcoming() {
    if (!_active) {
      return startWave({ openOverlay: false });
    }
    const versionAtStart = _sessionVersion;
    _isFetching = true;
    _statusText = 'Обновляем поток под настроение...';
    emitUpdate();

    try {
      const curTrack = getCurrentTrack();
      const idx = getCurrentIndex();
      const pl = getPlaylist();
      const keptHistory = idx >= 0 ? pl.slice(0, idx + 1) : (curTrack ? [curTrack] : []);

      // Temporarily update queue reference so fetchWaveBatch doesn't collide with old upcoming
      const nextTracks = await fetchWaveBatch({
        count: BATCH_TARGET_SIZE + 2,
        vibe: _state.vibe,
        familiarity: _state.familiarity,
        seedTrack: curTrack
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
    savePersistedState();
    emitUpdate();
    if (_active) refreshUpcoming();
  }

  function setFamiliarity(famId) {
    if (!FAMILIARITY_OPTIONS.some(f => f.id === famId)) return;
    if (_state.familiarity === famId && _active) return;
    _state.familiarity = famId;
    savePersistedState();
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
    if (removed?.artist) nudgeArtistAffinity(removed.artist, -1.0);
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
    nudgeArtistAffinity(track.artist, -4.0);
    savePersistedState();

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
    nudgeArtistAffinity(track.artist, 3.0);
    _momentumSeeds = [track, ..._momentumSeeds.filter(t => String(t?.id) !== String(track.id))].slice(0, 4);
    if (_active) emitUpdate();
  }

  function onTrackCompleted(track) {
    if (!track || !track.id) return;
    if (!_active) return;
    nudgeArtistAffinity(track.artist, 1.5);
    _momentumSeeds = [track, ..._momentumSeeds.filter(t => String(t?.id) !== String(track.id))].slice(0, 4);
    ensureBuffer();
  }

  function onTrackSkipped(track, listenedSec = 0) {
    if (!track || !track.id || !_active) return;
    if (listenedSec < 15) {
      nudgeArtistAffinity(track.artist, -1.5);
    }
  }

  function stopWave() {
    if (!_active) return;
    _active = false;
    _waveQueueRef = null;
    _sessionVersion++;
    _isFetching = false;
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

  // Export
  GP.Wave = {
    VIBE_OPTIONS,
    FAMILIARITY_OPTIONS,
    isActive: () => _active,
    isFetching: () => _isFetching,
    getSettings: () => ({ vibe: _state.vibe, familiarity: _state.familiarity }),
    getState: () => ({ ..._state, dislikedIds: [..._state.dislikedIds], recentWaveIds: [..._state.recentWaveIds] }),
    getVibeDef,
    getFamiliarityDef,
    getUpcomingTracks,
    buildTasteProfile,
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
    onTrackCompleted,
    onTrackSkipped,
    onExternalPlaylistChange,
    onChange,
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
      _state = createDefaultPersistedState();
      _fetchCycle = 0;
      _statusText = '';
      _lastError = null;
    }
  };

})(typeof window !== 'undefined' ? window : global);
