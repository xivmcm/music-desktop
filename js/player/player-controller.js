/**
 * GlassPlayer - Core Player & Queue Controller Module
 * Namespace: window.GP.Player
 * Manages playlist queue, playback control, seek timeline, media session, volume, shuffle/repeat.
 */

(function (window) {
  'use strict';

  function escapeHTML(str) {
    if (typeof window !== 'undefined' && typeof window.escapeHTML === 'function') {
      return window.escapeHTML(str);
    }
    return String(str || '').replace(/[&<>'"]/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag));
  }

  // --- Queue & Playback State ---
  let playlist = [];
  let currentTrackIndex = -1;
  let activePlayingTrack = null;
  let isSeeking = false;
  let isRepeat = false;
  let repeatMode = 'off'; // 'off' | 'all' | 'one'
  let isShuffle = false;
  let currentPlayPromise = null;
  let currentSeekOffset = 0;
  let currentTrackDuration = 0;
  let trackLoadTimeout = null;
  let lastProgressUpdateTime = 0;
  let nativeMediaControlsListenerAttached = false;
  let statsIntervalTimer = null;
  let currentHlsInstance = null;

  function destroyCurrentHls() {
    if (currentHlsInstance) {
      try {
        currentHlsInstance.destroy();
      } catch (e) {}
      currentHlsInstance = null;
    }
  }

  let playCountSession = {
    trackId: null,
    continuousSeconds: 0,
    counted: false
  };

  const DEFAULT_TRACK_COVER_SVG = 'data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'100\' height=\'100\' viewBox=\'0 0 100 100\'><rect width=\'100\' height=\'100\' fill=\'%23222\'/><path d=\'M30 30 L70 50 L30 70 Z\' fill=\'%23444\'/></svg>';

  // --- Helper Functions ---
  function getAudioPlayer() {
    if (typeof window !== 'undefined' && window.audioPlayer) return window.audioPlayer;
    if (typeof document !== 'undefined') {
      const el = document.getElementById('audio-player');
      if (el) return el;
    }
    return null;
  }

  function getBackendUrl() {
    return (typeof window !== 'undefined' && window.BACKEND_URL) ||
      (typeof window !== 'undefined' && window.API_URL ? `${window.API_URL}/api` : 'https://music-backend-iyni.onrender.com/api');
  }

  function getFetchWithTimeout() {
    return (typeof window !== 'undefined' && window.fetchWithTimeout) ||
      (window.GP && window.GP.Utils && window.GP.Utils.fetchWithTimeout) ||
      (typeof window !== 'undefined' && window.fetch) ||
      (typeof fetch !== 'undefined' ? fetch : (() => Promise.resolve({ status: 200, json: async () => ({}) })));
  }

  function _formatTime(sec) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.formatTime) ||
      (typeof window !== 'undefined' && window.formatTime);
    if (typeof fn === 'function') return fn(sec);
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function _parseDurationToSeconds(duration) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.parseDurationToSeconds) ||
      (typeof window !== 'undefined' && window.parseDurationToSeconds);
    if (typeof fn === 'function') return fn(duration);
    if (typeof duration === 'number') return duration;
    if (!duration) return 0;
    const parts = String(duration).split(':').map(Number);
    if (parts.length === 2) return (parts[0] * 60) + parts[1];
    if (parts.length === 3) return (parts[0] * 3600) + (parts[1] * 60) + parts[2];
    return 0;
  }

  function showToast(msg, type = 'info', title = null) {
    const fn = typeof window !== 'undefined' && window.showToastNotification;
    if (typeof fn === 'function') fn(msg, type, title);
  }

  function getOptimalCoverUrl(rawUrl, source = 'soundcloud') {
    if (!rawUrl) return DEFAULT_TRACK_COVER_SVG;
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('assets/')) return rawUrl;

    let directUrl = rawUrl;
    if (directUrl.includes('-large.')) {
      directUrl = directUrl.replace('-large.', '-t500x500.');
    }
    return `https://external-content.duckduckgo.com/iu/?u=${encodeURIComponent(directUrl)}`;
  }

  function getFallbackCoverUrl(rawUrl) {
    if (!rawUrl || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
      return DEFAULT_TRACK_COVER_SVG;
    }
    return `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=300&output=webp`;
  }

  function getAudioStreamUrl(track, seekTime) {
    if (!track) return '';
    if (track.source === 'local' || track.blobUrl) {
      return track.blobUrl || track.streamUrl;
    }
    let streamUrl = `${getBackendUrl()}/stream?id=${encodeURIComponent(track.id)}&source=${track.source}&artist=${encodeURIComponent(track.artist)}&title=${encodeURIComponent(track.title)}`;
    if (seekTime !== undefined) {
      streamUrl += `&seek=${seekTime}`;
    }
    return streamUrl;
  }

  // --- Native Media Controls & MediaSession ---
  function getGlassMediaPlugin() {
    if (typeof window === 'undefined' || !window.Capacitor) return null;
    if (!window._glassMediaPluginInstance) {
      if (typeof window.Capacitor.registerPlugin === 'function') {
        try {
          window._glassMediaPluginInstance = window.Capacitor.registerPlugin('GlassMedia');
        } catch (e) {
          window._glassMediaPluginInstance = window.Capacitor.Plugins?.GlassMedia;
        }
      } else {
        window._glassMediaPluginInstance = window.Capacitor.Plugins?.GlassMedia;
      }
    }
    return window._glassMediaPluginInstance || null;
  }

  function setupMediaSession(track) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !track) return;

    try {
      const artworkSrc = track.thumbnail || track.cover || 'assets/icon.png';
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Название трека',
        artist: track.artist || 'Исполнитель',
        album: 'GlassPlayer',
        artwork: [
          { src: artworkSrc, sizes: '96x96', type: 'image/png' },
          { src: artworkSrc, sizes: '128x128', type: 'image/png' },
          { src: artworkSrc, sizes: '192x192', type: 'image/png' },
          { src: artworkSrc, sizes: '256x256', type: 'image/png' },
          { src: artworkSrc, sizes: '512x512', type: 'image/png' }
        ]
      });

      if ('setActionHandler' in navigator.mediaSession) {
        navigator.mediaSession.setActionHandler('play', () => { togglePlay(true); });
        navigator.mediaSession.setActionHandler('pause', () => { togglePlay(false); });
        navigator.mediaSession.setActionHandler('previoustrack', () => { playPrev(); });
        navigator.mediaSession.setActionHandler('nexttrack', () => { playNext(); });
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details && details.seekTime !== undefined) {
            seekToSeconds(details.seekTime);
          }
        });
      }
    } catch (err) {
      console.warn('[MediaSession] Setup failed:', err.message);
    }
  }

  function updateMediaSessionPositionState() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const player = getAudioPlayer();
    if (!player || !player.duration || isNaN(player.duration)) return;
    if ('setPositionState' in navigator.mediaSession) {
      try {
        navigator.mediaSession.setPositionState({
          duration: Math.max(0, player.duration),
          playbackRate: player.playbackRate || 1,
          position: Math.min(Math.max(0, player.currentTime || 0), player.duration)
        });
      } catch (e) {}
    }
  }

  function setupNativeMediaControlsListener() {
    const glassMedia = getGlassMediaPlugin();
    if (!glassMedia || nativeMediaControlsListenerAttached) return;

    nativeMediaControlsListenerAttached = true;
    glassMedia.addListener('mediaAction', (data) => {
      if (!data) return;
      const { action, position, positionMs } = data;
      if (action === 'play') togglePlay(true);
      if (action === 'pause') togglePlay(false);
      if (action === 'previous') playPrev();
      if (action === 'next') playNext();
      if (action === 'seek') {
        if (typeof position === 'number') {
          seekToSeconds(position);
        } else if (typeof positionMs === 'number') {
          seekToSeconds(positionMs / 1000.0);
        }
      }
    });
  }

  function updateNativeMediaControls(track, isPlaying) {
    const glassMedia = getGlassMediaPlugin();
    if (!glassMedia) return;

    setupNativeMediaControlsListener();
    if (!track) {
      glassMedia.hide?.().catch(() => {});
      return;
    }

    const player = getAudioPlayer();
    const durationSec = currentTrackDuration || (player && player.duration && !isNaN(player.duration) ? player.duration : 0) || 0;
    const currentSec = (currentSeekOffset + (player ? player.currentTime : 0)) || 0;
    const durationMs = Math.round(durationSec * 1000);
    const positionMs = Math.round(currentSec * 1000);

    glassMedia.update({
      title: track.title || 'GlassPlayer',
      artist: track.artist || 'Ready to play',
      artwork: track.thumbnail || track.cover || 'assets/icon.png',
      isPlaying: Boolean(isPlaying),
      duration: durationMs,
      position: positionMs
    }).catch((err) => {
      console.warn('[GlassMedia] Native notification update failed:', err.message);
    });
  }

  function updateMediaSessionPlaybackState(isPlaying) {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
  }

  // --- Play Count & Enhanced Listening Statistics Tracker (v1.20.5) ---
  const STATS_STORAGE_KEY = 'listening_stats_v2';
  let lastPlaybackTimestamp = 0;
  let statsCloudSyncTimer = null;

  function getUnifiedListeningStats() {
    if (typeof localStorage === 'undefined') {
      return { totalSeconds: 0, totalPlays: 0, tracks: {}, artists: {}, hourlyDistribution: new Array(24).fill(0), history: [] };
    }
    const getKey = (typeof window !== 'undefined' && window.getStorageKey) || ((k) => `gp_${k}`);
    const key = getKey(STATS_STORAGE_KEY);
    let stats = null;
    try {
      const raw = localStorage.getItem(key);
      if (raw) stats = JSON.parse(raw);
    } catch (e) {}

    if (!stats || typeof stats !== 'object') {
      stats = {
        totalSeconds: 0,
        totalPlays: 0,
        tracks: {},
        artists: {},
        hourlyDistribution: new Array(24).fill(0),
        history: []
      };
    }

    if (!stats.tracks || typeof stats.tracks !== 'object') stats.tracks = {};
    if (!stats.artists || typeof stats.artists !== 'object') stats.artists = {};
    if (!Array.isArray(stats.hourlyDistribution) || stats.hourlyDistribution.length !== 24) {
      stats.hourlyDistribution = new Array(24).fill(0);
    }
    if (!Array.isArray(stats.history)) stats.history = [];

    // --- MIGRATION SAFEGUARD: Preserve 100% of existing accumulated hours & plays ---
    // 1. Recover legacy seconds from gp_stats_total_seconds
    const legacySeconds = parseFloat(localStorage.getItem('gp_stats_total_seconds')) || 0;
    if (legacySeconds > (stats.totalSeconds || 0)) {
      stats.totalSeconds = legacySeconds;
    }

    // 2. Recover legacy track counts from stats_counts or gp_stats_counts
    const legacyCountsRaw = localStorage.getItem(getKey('stats_counts')) || localStorage.getItem('gp_stats_counts');
    if (legacyCountsRaw) {
      try {
        const legacyCounts = JSON.parse(legacyCountsRaw);
        let playsSum = 0;
        for (const [id, item] of Object.entries(legacyCounts)) {
          if (!item) continue;
          const count = Number(item.count) || 1;
          playsSum += count;
          if (!stats.tracks[id]) {
            stats.tracks[id] = {
              id: item.id || id,
              title: item.title || 'Unknown Track',
              artist: item.artist || 'Unknown Artist',
              thumbnail: item.thumbnail || '',
              source: item.source || 'soundcloud',
              count: count,
              seconds: count * 180,
              lastPlayedAt: item.lastPlayedAt || Date.now()
            };
          } else {
            stats.tracks[id].count = Math.max(stats.tracks[id].count || 0, count);
            if (item.thumbnail && !stats.tracks[id].thumbnail) stats.tracks[id].thumbnail = item.thumbnail;
          }

          const aName = (item.artist || 'Unknown Artist').trim();
          if (aName) {
            if (!stats.artists[aName]) {
              stats.artists[aName] = {
                name: aName,
                count: count,
                seconds: count * 180,
                avatar: item.thumbnail || ''
              };
            } else {
              stats.artists[aName].count = Math.max(stats.artists[aName].count || 0, count);
              if (item.thumbnail && !stats.artists[aName].avatar) stats.artists[aName].avatar = item.thumbnail;
            }
          }
        }
        if (playsSum > (stats.totalPlays || 0)) {
          stats.totalPlays = playsSum;
        }
      } catch (e) {}
    }

    return stats;
  }

  function saveUnifiedListeningStats(stats) {
    if (!stats || typeof localStorage === 'undefined') return;
    try {
      const getKey = (typeof window !== 'undefined' && window.getStorageKey) || ((k) => `gp_${k}`);
      localStorage.setItem(getKey(STATS_STORAGE_KEY), JSON.stringify(stats));
      // Keep legacy keys updated for 100% backward compatibility
      localStorage.setItem('gp_stats_total_seconds', stats.totalSeconds);
      localStorage.setItem(getKey('stats_counts'), JSON.stringify(stats.tracks));
    } catch (e) {}
  }

  function getProfilePlayStats() {
    return getUnifiedListeningStats().tracks;
  }

  function recordListeningSeconds(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const stats = getUnifiedListeningStats();
    stats.totalSeconds = (stats.totalSeconds || 0) + seconds;

    const hour = new Date().getHours();
    stats.hourlyDistribution[hour] = (stats.hourlyDistribution[hour] || 0) + seconds;

    const curTrack = playlist[currentTrackIndex];
    if (curTrack && curTrack.id) {
      if (!stats.tracks[curTrack.id]) {
        stats.tracks[curTrack.id] = {
          id: curTrack.id,
          title: curTrack.title || 'Unknown Track',
          artist: curTrack.artist || 'Unknown Artist',
          thumbnail: curTrack.thumbnail || '',
          source: curTrack.source || 'soundcloud',
          count: 0,
          seconds: 0,
          lastPlayedAt: Date.now()
        };
      }
      stats.tracks[curTrack.id].seconds = (stats.tracks[curTrack.id].seconds || 0) + seconds;

      const aName = (curTrack.artist || 'Unknown Artist').trim();
      if (aName) {
        if (!stats.artists[aName]) {
          stats.artists[aName] = {
            name: aName,
            count: 0,
            seconds: 0,
            avatar: curTrack.thumbnail || ''
          };
        }
        stats.artists[aName].seconds = (stats.artists[aName].seconds || 0) + seconds;
      }

      // Also record precise seconds played to the most recent history item if it matches the current track
      if (Array.isArray(stats.history) && stats.history.length > 0) {
        const topHistory = stats.history[0];
        if (topHistory && topHistory.id === curTrack.id) {
          topHistory.playedSeconds = (topHistory.playedSeconds || 0) + seconds;
        }
      }
    }

    saveUnifiedListeningStats(stats);
  }

  function incrementPlayCount(track) {
    if (!track) return;
    const stats = getUnifiedListeningStats();
    stats.totalPlays = (stats.totalPlays || 0) + 1;

    if (!stats.tracks[track.id]) {
      stats.tracks[track.id] = {
        id: track.id,
        title: track.title,
        artist: track.artist,
        thumbnail: track.thumbnail,
        source: track.source,
        count: 0,
        seconds: 0,
        lastPlayedAt: Date.now()
      };
    }
    stats.tracks[track.id].count = (stats.tracks[track.id].count || 0) + 1;
    stats.tracks[track.id].lastPlayedAt = Date.now();
    if (track.thumbnail) stats.tracks[track.id].thumbnail = track.thumbnail;

    const aName = (track.artist || 'Unknown Artist').trim();
    if (aName) {
      if (!stats.artists[aName]) {
        stats.artists[aName] = {
          name: aName,
          count: 0,
          seconds: 0,
          avatar: track.thumbnail || ''
        };
      }
      stats.artists[aName].count = (stats.artists[aName].count || 0) + 1;
      if (track.thumbnail && !stats.artists[aName].avatar) {
        stats.artists[aName].avatar = track.thumbnail;
      }
    }

    // Append to period history log (capped at 200 items)
    if (!Array.isArray(stats.history)) stats.history = [];
    const trackDuration = _parseDurationToSeconds(track.duration);
    stats.history.unshift({
      id: track.id,
      title: track.title,
      artist: track.artist,
      thumbnail: track.thumbnail,
      duration: trackDuration > 0 ? trackDuration : 0,
      playedSeconds: 0,
      timestamp: Date.now()
    });
    if (stats.history.length > 200) {
      stats.history = stats.history.slice(0, 200);
    }

    saveUnifiedListeningStats(stats);

    if (typeof window !== 'undefined' && typeof window.invalidateHomeRecommendations === 'function') {
      window.invalidateHomeRecommendations();
    }

    scheduleStatsCloudSync();
  }

  function resetPlayCountSession(track) {
    playCountSession = {
      trackId: track?.id || null,
      continuousSeconds: 0,
      counted: false,
      engagedNotified: false
    };
  }

  function maybeCommitQualifiedPlay() {
    const track = activePlayingTrack || playlist[currentTrackIndex];
    const player = getAudioPlayer();
    if (!track || playCountSession.trackId !== track.id) return;

    const duration = currentTrackDuration || (player ? player.duration : 0) || 0;

    // 20s+ engaged listening signal for My Wave 3.0 live steering
    if (!playCountSession.engagedNotified) {
      const engagedThreshold = (duration > 0 && duration < 55) ? Math.max(12, duration * 0.35) : 20;
      if (playCountSession.continuousSeconds >= engagedThreshold) {
        playCountSession.engagedNotified = true;
        if (typeof window !== 'undefined' && window.GP?.Wave?.onTrackEngaged) {
          try { window.GP.Wave.onTrackEngaged(track, playCountSession.continuousSeconds, duration); } catch (_) {}
        }
      }
    }

    if (playCountSession.counted) return;

    const listenedEnough = playCountSession.continuousSeconds >= 30;
    const passedHalf = duration > 0 && playCountSession.continuousSeconds >= duration * 0.5;

    if (listenedEnough || passedHalf) {
      incrementPlayCount(track);
      playCountSession.counted = true;
      if (typeof window !== 'undefined' && window.GP?.Wave?.onTrackCompleted) {
        try { window.GP.Wave.onTrackCompleted(track); } catch (_) {}
      }
    }
  }

  function scheduleStatsCloudSync() {
    if (statsCloudSyncTimer) return;
    statsCloudSyncTimer = setTimeout(() => {
      statsCloudSyncTimer = null;
      syncStatsWithCloud();
    }, 45000);
  }

  async function syncStatsWithCloud() {
    if (typeof window === 'undefined') return;
    const token = (typeof localStorage !== 'undefined' && (localStorage.getItem('auth_token') || localStorage.getItem('token'))) ||
      window.token ||
      (window.currentUser && window.currentUser.token);
    if (!token) return;

    try {
      const stats = getUnifiedListeningStats();
      const backendUrl = (window.API_URL || (typeof window.getBackendUrl === 'function' && window.getBackendUrl())) || 'https://music-backend-iyni.onrender.com';
      const cleanUrl = backendUrl.replace(/\/api$/, '');
      const res = await fetch(`${cleanUrl}/api/users/stats/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(stats)
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.stats) {
          mergeCloudStats(data.stats);
        }
      }
    } catch (e) {}
  }

  function mergeCloudStats(cloudStats) {
    if (!cloudStats || typeof cloudStats !== 'object') return;
    const stats = getUnifiedListeningStats();
    stats.totalSeconds = Math.max(stats.totalSeconds || 0, Number(cloudStats.totalSeconds) || 0);
    stats.totalPlays = Math.max(stats.totalPlays || 0, Number(cloudStats.totalPlays) || 0);

    if (cloudStats.tracks && typeof cloudStats.tracks === 'object') {
      for (const [id, t] of Object.entries(cloudStats.tracks)) {
        if (!t) continue;
        if (!stats.tracks[id]) {
          stats.tracks[id] = t;
        } else {
          stats.tracks[id].count = Math.max(stats.tracks[id].count || 0, Number(t.count) || 0);
          stats.tracks[id].seconds = Math.max(stats.tracks[id].seconds || 0, Number(t.seconds) || 0);
          if (t.thumbnail && !stats.tracks[id].thumbnail) stats.tracks[id].thumbnail = t.thumbnail;
        }
      }
    }

    if (cloudStats.artists && typeof cloudStats.artists === 'object') {
      for (const [name, a] of Object.entries(cloudStats.artists)) {
        if (!a) continue;
        if (!stats.artists[name]) {
          stats.artists[name] = a;
        } else {
          stats.artists[name].count = Math.max(stats.artists[name].count || 0, Number(a.count) || 0);
          stats.artists[name].seconds = Math.max(stats.artists[name].seconds || 0, Number(a.seconds) || 0);
          if (a.avatar && !stats.artists[name].avatar) stats.artists[name].avatar = a.avatar;
        }
      }
    }

    if (Array.isArray(cloudStats.hourlyDistribution)) {
      for (let h = 0; h < 24; h++) {
        stats.hourlyDistribution[h] = Math.max(stats.hourlyDistribution[h] || 0, Number(cloudStats.hourlyDistribution[h]) || 0);
      }
    }

    saveUnifiedListeningStats(stats);
  }

  // --- UI Updates ---
  function emitPlayerEvent(name, detail) {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent(name, { detail }));
      } catch (_) {}
    }
  }

  function setPlayState(isPlaying) {
    if (typeof document === 'undefined') return;

    if (document.body && document.body.classList) {
      if (typeof document.body.classList.toggle === 'function') {
        document.body.classList.toggle('is-playing', Boolean(isPlaying));
      } else if (isPlaying) {
        document.body.classList.add('is-playing');
      } else {
        document.body.classList.remove('is-playing');
      }
    }

    const playIcon = document.getElementById('play-icon');
    const pauseIcon = document.getElementById('pause-icon');
    const miniPlayIcon = document.getElementById('mini-play-icon');
    const miniPauseIcon = document.getElementById('mini-pause-icon');
    const currentCover = document.getElementById('current-cover');
    const miniCurrentCover = document.getElementById('mini-current-cover');

    const container = document.querySelector('.container');
    const playerBarEl = document.querySelector('.player-bar');

    if (isPlaying) {
      if (playIcon) playIcon.classList.add('hidden');
      if (pauseIcon) pauseIcon.classList.remove('hidden');
      if (miniPlayIcon) miniPlayIcon.classList.add('hidden');
      if (miniPauseIcon) miniPauseIcon.classList.remove('hidden');
      if (currentCover) currentCover.classList.add('playing');
      if (miniCurrentCover) miniCurrentCover.classList.add('playing');

      if (container) container.classList.add('player-active');
      if (playerBarEl) {
        playerBarEl.classList.remove('dismissed');
        playerBarEl.classList.add('active');
        playerBarEl.style.opacity = '';
        playerBarEl.style.visibility = '';
        playerBarEl.style.pointerEvents = '';
        playerBarEl.style.transform = 'translate3d(0, 0, 0)';
      }
    } else {
      if (playIcon) playIcon.classList.remove('hidden');
      if (pauseIcon) pauseIcon.classList.add('hidden');
      if (miniPlayIcon) miniPlayIcon.classList.remove('hidden');
      if (miniPauseIcon) miniPauseIcon.classList.add('hidden');
      if (currentCover) currentCover.classList.remove('playing');
      if (miniCurrentCover) miniCurrentCover.classList.remove('playing');
    }

    updateMediaSessionPlaybackState(isPlaying);
    updateNativeMediaControls(activePlayingTrack || playlist[currentTrackIndex], isPlaying);
    updateCoverPlayButtons();
    emitPlayerEvent('gp:playstate-changed', { isPlaying: Boolean(isPlaying), track: activePlayingTrack || playlist[currentTrackIndex] || null });
  }

  function updateCoverPlayButtons() {
    if (typeof document === 'undefined') return;
    const player = getAudioPlayer();
    const isPlaying = player ? !player.paused : false;
    const currentTrack = playlist[currentTrackIndex];

    document.querySelectorAll('.track-card').forEach(card => {
      const trackId = card.dataset.trackId;
      const playBtn = card.querySelector('.cover-play-btn');
      if (!playBtn) return;

      const isCurrent = currentTrack && trackId === currentTrack.id;
      if (isCurrent && isPlaying) {
        playBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
      } else {
        playBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left: 2px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
      }
    });

    document.querySelectorAll('.track-card-horizontal').forEach(card => {
      const trackId = card.dataset.trackId;
      const playBtn = card.querySelector('.card-play-btn-horizontal');
      if (!playBtn) return;

      const isCurrent = currentTrack && trackId === currentTrack.id;
      if (isCurrent && isPlaying) {
        playBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
      } else {
        playBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left: 2px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
      }
    });
  }

  // --- Core Playback Execution ---
  function playTrack(index) {
    if (index < 0 || index >= playlist.length) return;

    currentTrackIndex = index;
    const track = playlist[index];
    activePlayingTrack = track;
    const player = getAudioPlayer();
    if (!player) return;

    // Slide up bottom player bar
    if (typeof document !== 'undefined') {
      const mainContainer = document.querySelector('.container');
      if (mainContainer) {
        mainContainer.classList.add('player-active');
      }

      // Update Active Card UI State
      const cards = document.querySelectorAll('.track-card, .track-card-horizontal');
      cards.forEach(card => card.classList.remove('active'));
      const activeCards = document.querySelectorAll(`.track-card[data-track-id="${track.id}"], .track-card-horizontal[data-track-id="${track.id}"]`);
      activeCards.forEach(card => card.classList.add('active'));

      // Update Player Meta Info
      const currentTitle = document.getElementById('current-title');
      const miniCurrentTitle = document.getElementById('mini-current-title');
      const currentArtist = document.getElementById('current-artist');
      const miniCurrentArtist = document.getElementById('mini-current-artist');
      const currentCover = document.getElementById('current-cover');
      const miniCurrentCover = document.getElementById('mini-current-cover');

      if (currentTitle) currentTitle.textContent = track.title;
      if (miniCurrentTitle) {
        miniCurrentTitle.textContent = track.title;
        if (track.title.length > 22) {
          miniCurrentTitle.classList.add('marquee-scroll');
        } else {
          miniCurrentTitle.classList.remove('marquee-scroll');
        }
      }

      if (currentArtist) {
        currentArtist.innerHTML = `<span class="artist-link" title="Открыть профиль артиста">${escapeHTML(track.artist)}</span>`;
        const artistLink = currentArtist.querySelector('.artist-link');
        if (artistLink) {
          artistLink.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetArtistId = track.artistId || track.artist;
            if (targetArtistId) {
              if (typeof window.loadArtistView === 'function') {
                window.loadArtistView(targetArtistId, track.artist);
              } else if (window.GP?.Views?.Artist?.loadArtistView) {
                window.GP.Views.Artist.loadArtistView(targetArtistId, track.artist);
              }
            }
          });
        }
      }
      if (miniCurrentArtist) {
        miniCurrentArtist.innerHTML = `<span class="artist-link" title="Открыть профиль артиста">${escapeHTML(track.artist)}</span>`;
        const miniArtistLink = miniCurrentArtist.querySelector('.artist-link');
        if (miniArtistLink) {
          miniArtistLink.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetArtistId = track.artistId || track.artist;
            if (targetArtistId) {
              if (typeof window.loadArtistView === 'function') {
                window.loadArtistView(targetArtistId, track.artist);
              } else if (window.GP?.Views?.Artist?.loadArtistView) {
                window.GP.Views.Artist.loadArtistView(targetArtistId, track.artist);
              }
            }
          });
        }
      }

      const coverUrl = getOptimalCoverUrl(track.thumbnail, track.source);
      const fallbackCoverUrl = getFallbackCoverUrl(track.thumbnail);

      if (currentCover) {
        currentCover.crossOrigin = 'anonymous';
        currentCover.onerror = () => { currentCover.onerror = null; currentCover.src = fallbackCoverUrl; };
        currentCover.onload = () => {
          if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyDynamicCoverColor === 'function') {
            window.GP.Theme.applyDynamicCoverColor();
          } else if (typeof window.applyDynamicCoverColor === 'function') {
            window.applyDynamicCoverColor();
          }
        };
        currentCover.src = coverUrl;
      }

      if (miniCurrentCover) {
        miniCurrentCover.crossOrigin = 'anonymous';
        miniCurrentCover.onerror = () => { miniCurrentCover.onerror = null; miniCurrentCover.src = fallbackCoverUrl; };
        miniCurrentCover.src = coverUrl;
      }

      if (document.documentElement && document.documentElement.style && typeof document.documentElement.style.setProperty === 'function') {
        if (coverUrl && !coverUrl.startsWith('data:image/svg')) {
          document.documentElement.style.setProperty('--mini-track-cover-image', `url("${coverUrl}")`);
        } else {
          document.documentElement.style.setProperty('--mini-track-cover-image', 'none');
        }
      }
    }

    // Add to playback history
    if (typeof window !== 'undefined' && typeof window.addToHistory === 'function') {
      window.addToHistory(track);
    }

    resetPlayCountSession(track);

    if (typeof window !== 'undefined' && typeof window.updateLikeUI === 'function') {
      window.updateLikeUI(track.id);
    }

    currentTrackDuration = _parseDurationToSeconds(track.duration);
    currentSeekOffset = 0;

    // Load stream with full audio player reset for local MP3 switching
    destroyCurrentHls();
    player.pause();
    player.removeAttribute('src');
    player.crossOrigin = 'anonymous';
    const rawStreamUrl = getAudioStreamUrl(track);

    // Initialize and apply Audio Effects
    const initEffects = (window.GP && window.GP.Audio && window.GP.Audio.initAudioEffects) || window.initAudioEffects;
    if (typeof initEffects === 'function') initEffects();

    const resumeCtx = (window.GP && window.GP.Audio && window.GP.Audio.resumeAudioContext) || window.resumeAudioContext;
    if (typeof resumeCtx === 'function') resumeCtx();

    const applyEffects = (window.GP && window.GP.Audio && window.GP.Audio.applyAudioEffectsState) || window.applyAudioEffectsState;
    if (typeof applyEffects === 'function') applyEffects();

    setupMediaSession(track);
    setupNativeMediaControlsListener();
    emitPlayerEvent('gp:track-changed', { track, index, playlist });

    if (typeof window !== 'undefined' && window.GP?.Wave?.isActive?.() && typeof window.GP.Wave.ensureBuffer === 'function') {
      try { window.GP.Wave.ensureBuffer(); } catch (_) {}
    }

    // Trigger lyrics load if Lyrics module exists
    if (window.GP && window.GP.Lyrics && typeof window.GP.Lyrics.loadLyrics === 'function') {
      try {
        const p = window.GP.Lyrics.loadLyrics(track);
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    } else if (typeof window.loadLyrics === 'function') {
      try {
        const p = window.loadLyrics(track);
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    }

    // Clear any previous loading timeout before starting a new track
    clearTimeout(trackLoadTimeout);

    const startPlaybackWithUrl = (targetUrl, isFallback = false) => {
      destroyCurrentHls();

      const isHlsUrl = typeof targetUrl === 'string' && (targetUrl.includes('.m3u8') || targetUrl.includes('/hls'));

      const onPlaybackSuccess = (playPromise) => {
        currentPlayPromise = playPromise;
        const loadTimeoutMs = (!isFallback && targetUrl !== rawStreamUrl) ? 3500 : 12000;

        trackLoadTimeout = setTimeout(() => {
          if (currentPlayPromise === playPromise) {
            if (!isFallback && targetUrl !== rawStreamUrl) {
              console.log('[Stream Resolution] Direct stream timed out, falling back to backend stream proxy...');
              startPlaybackWithUrl(rawStreamUrl, true);
            } else {
              handleTrackLoadError("Track loading timed out (12 seconds limit)");
            }
          }
        }, loadTimeoutMs);

        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              clearTimeout(trackLoadTimeout);
              if (currentPlayPromise === playPromise) {
                setPlayState(true);
              }
            })
            .catch(err => {
              clearTimeout(trackLoadTimeout);
              if (err.name === 'AbortError') return;
              console.error('Playback failed:', err);

              if (!isFallback && targetUrl !== rawStreamUrl) {
                console.log('[Stream Resolution] Direct stream failed, falling back to backend stream proxy...');
                startPlaybackWithUrl(rawStreamUrl, true);
              } else if (currentPlayPromise === playPromise) {
                handleTrackLoadError(err.message || 'Media playback error');
              }
            });
        }
      };

      if (isHlsUrl && typeof window !== 'undefined' && window.Hls && window.Hls.isSupported()) {
        try {
          console.log('[Player Controller] Initializing Hls.js for HLS stream...');
          const hls = new window.Hls({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 90
          });
          currentHlsInstance = hls;
          hls.loadSource(targetUrl);
          hls.attachMedia(player);

          hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
            const pendingSeek = typeof window !== 'undefined' ? window._gpPendingResumeSeek : null;
            if (pendingSeek && String(pendingSeek.trackId) === String(track.id) && pendingSeek.currentTime > 1) {
              window._gpPendingResumeSeek = null;
              try {
                player.currentTime = Math.min(pendingSeek.currentTime, Number.isFinite(player.duration) && player.duration > 0 ? Math.max(0, player.duration - 1) : pendingSeek.currentTime);
              } catch (_) {}
            }
            const playPromise = player.play();
            onPlaybackSuccess(playPromise);
          });

          hls.on(window.Hls.Events.ERROR, (event, data) => {
            if (data.fatal) {
              console.warn('[Player Controller] Fatal Hls.js error:', data.type, data.details);
              destroyCurrentHls();
              if (!isFallback && targetUrl !== rawStreamUrl) {
                console.log('[Player Controller] Falling back to backend stream proxy...');
                startPlaybackWithUrl(rawStreamUrl, true);
              } else {
                handleTrackLoadError(`HLS stream error: ${data.details}`);
              }
            }
          });
          return;
        } catch (hlsErr) {
          console.warn('[Player Controller] Hls.js setup error, falling back to direct src:', hlsErr.message);
        }
      }

      player.src = targetUrl;
      const pendingSeek = typeof window !== 'undefined' ? window._gpPendingResumeSeek : null;
      if (pendingSeek && String(pendingSeek.trackId) === String(track.id) && pendingSeek.currentTime > 1 && typeof player.addEventListener === 'function') {
        const resumeSec = Number(pendingSeek.currentTime) || 0;
        const applyResumeOnce = () => {
          const curPending = typeof window !== 'undefined' ? window._gpPendingResumeSeek : null;
          if (!curPending || String(curPending.trackId) !== String(track.id)) return;
          window._gpPendingResumeSeek = null;
          try {
            const maxDur = Number.isFinite(player.duration) && player.duration > 0 ? Math.max(0, player.duration - 1) : resumeSec;
            player.currentTime = Math.min(resumeSec, maxDur);
          } catch (_) {}
        };
        player.addEventListener('loadedmetadata', applyResumeOnce, { once: true });
        player.addEventListener('playing', applyResumeOnce, { once: true });
      }
      const playPromise = player.play();
      onPlaybackSuccess(playPromise);
    };

    // For SoundCloud tracks: first try direct CDN resolution via DirectSoundCloudEngine
    const scEngine = (typeof window !== 'undefined' && (window.DirectSoundCloudEngine || window.GP?.DirectSoundCloudEngine));
    if (track.source === 'soundcloud' && !track.blobUrl && scEngine && typeof scEngine.resolveStreamUrl === 'function') {
      scEngine.resolveStreamUrl(track)
        .then(directCdnUrl => {
          if (directCdnUrl) {
            console.log('[PlayTrack] Direct CDN stream resolved successfully');
            startPlaybackWithUrl(directCdnUrl, false);
          } else {
            const fetchFn = getFetchWithTimeout();
            fetchFn(`${rawStreamUrl}&direct=true`, {}, 8000)
              .then(r => r.json())
              .then(data => {
                if (data && data.status === 'success' && data.directUrl) {
                  startPlaybackWithUrl(data.directUrl, false);
                } else {
                  startPlaybackWithUrl(rawStreamUrl, true);
                }
              })
              .catch(() => {
                startPlaybackWithUrl(rawStreamUrl, true);
              });
          }
        })
        .catch(() => {
          startPlaybackWithUrl(rawStreamUrl, true);
        });
    } else {
      // Local audio, Spotify translation, or proxy stream
      if (track.source === 'local' || track.blobUrl) {
        startPlaybackWithUrl(rawStreamUrl, false);
      } else {
        const fetchFn = getFetchWithTimeout();
        fetchFn(`${rawStreamUrl}&direct=true`, {}, 8000)
          .then(r => r.json())
          .then(data => {
            if (data && data.status === 'success' && data.directUrl) {
              startPlaybackWithUrl(data.directUrl, false);
            } else {
              startPlaybackWithUrl(rawStreamUrl, true);
            }
          })
          .catch(() => {
            startPlaybackWithUrl(rawStreamUrl, true);
          });
      }
    }
  }

  async function handleTrackLoadError(reason) {
    console.warn('[Track Load Error]:', reason);
    clearTimeout(trackLoadTimeout);

    const player = getAudioPlayer();
    if (player) player.pause();
    setPlayState(false);

    let detailedMessage = "Этот трек недоступен";
    let is404Error = false;

    if (player && player.src) {
      try {
        const response = await fetch(player.src, {
          headers: { 'Range': 'bytes=0-0' }
        });
        if (response.status === 404) {
          is404Error = true;
        }
        if (!response.ok) {
          const errData = await response.json().catch(() => null);
          if (errData && errData.message) {
            if (errData.message.includes('not found') || response.status === 404) {
              is404Error = true;
            }
            detailedMessage = `Ошибка загрузки: ${errData.message}`;
          } else {
            detailedMessage = `Ошибка сервера (HTTP ${response.status})`;
          }
        }
      } catch (e) {
        console.error('[Error Resolver] Failed to fetch error details:', e);
        detailedMessage = `Сетевая ошибка: ${reason}`;
      }
    }

    if (is404Error) {
      detailedMessage = "Аудиопоток не найден в базе SoundCloud";
    }

    showToast(detailedMessage, 'error', 'Ошибка загрузки');

    if (is404Error) {
      setTimeout(() => {
        const p = getAudioPlayer();
        if (playlist.length > 0 && (!p || p.paused)) {
          playNext();
        }
      }, 1800);
    }
  }

  function togglePlay(forcePlay) {
    if (currentTrackIndex === -1 && playlist.length > 0) {
      playTrack(0);
      return;
    }

    const player = getAudioPlayer();
    if (!player) return;

    const shouldPlay = typeof forcePlay === 'boolean' ? forcePlay : player.paused;

    if (shouldPlay) {
      const initEffects = (window.GP && window.GP.Audio && window.GP.Audio.initAudioEffects) || window.initAudioEffects;
      if (typeof initEffects === 'function') initEffects();

      const resumeCtx = (window.GP && window.GP.Audio && window.GP.Audio.resumeAudioContext) || window.resumeAudioContext;
      if (typeof resumeCtx === 'function') resumeCtx();

      const playPromise = player.play();
      currentPlayPromise = playPromise;
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (currentPlayPromise === playPromise) {
              setPlayState(true);
            }
          })
          .catch(err => {
            if (err.name !== 'AbortError') {
              console.error('Play failed:', err);
            }
          });
      }
    } else if (!player.paused) {
      player.pause();
      setPlayState(false);
    }
  }

  function playNext(options = {}) {
    if (playlist.length === 0) return;

    const prevTrack = activePlayingTrack || playlist[currentTrackIndex] || null;
    const isAutoEnded = Boolean(options && options.fromEnded);
    const waveApi = typeof window !== 'undefined' ? window.GP?.Wave : null;
    if (waveApi && typeof waveApi.isActive === 'function' && waveApi.isActive() && prevTrack && !isAutoEnded) {
      const listenedSec = playCountSession.trackId === prevTrack.id ? playCountSession.continuousSeconds : 0;
      const playerEl = getAudioPlayer();
      const durSec = currentTrackDuration || (playerEl && Number.isFinite(playerEl.duration) ? playerEl.duration : 0) || 0;
      if (listenedSec < 20 && typeof waveApi.onTrackSkipped === 'function') {
        try { waveApi.onTrackSkipped(prevTrack, listenedSec, durSec); } catch (_) {}
      }
    }

    let nextIndex;
    if (isShuffle && !(waveApi && waveApi.isActive && waveApi.isActive())) {
      if (playlist.length === 1) {
        nextIndex = 0;
      } else {
        do {
          nextIndex = Math.floor(Math.random() * playlist.length);
        } while (nextIndex === currentTrackIndex);
      }
    } else {
      nextIndex = currentTrackIndex + 1;
      if (nextIndex >= playlist.length) {
        if (waveApi && typeof waveApi.isActive === 'function' && waveApi.isActive() && typeof waveApi.ensureBuffer === 'function') {
          waveApi.ensureBuffer({ force: true }).then(() => {
            if (currentTrackIndex + 1 < playlist.length) {
              playTrack(currentTrackIndex + 1);
            } else {
              playTrack(0);
            }
          }).catch(() => playTrack(0));
          return;
        }
        nextIndex = 0; // Loop back
      }
    }
    playTrack(nextIndex);
  }

  function playPrev() {
    if (playlist.length === 0) return;

    let prevIndex;
    if (isShuffle) {
      if (playlist.length === 1) {
        prevIndex = 0;
      } else {
        do {
          prevIndex = Math.floor(Math.random() * playlist.length);
        } while (prevIndex === currentTrackIndex);
      }
    } else {
      prevIndex = currentTrackIndex - 1;
      if (prevIndex < 0) {
        prevIndex = playlist.length - 1; // Go to last
      }
    }
    playTrack(prevIndex);
  }

  function seekToPercent(percent) {
    const player = getAudioPlayer();
    if (!player) return;

    const duration = currentTrackDuration || player.duration || 0;
    const track = playlist[currentTrackIndex];
    if (duration > 0 && track) {
      const seekTime = Math.min(Math.max(0, (parseFloat(percent) / 100) * duration), duration);
      const wasPaused = player.paused;

      currentSeekOffset = 0;
      try {
        player.currentTime = seekTime;
      } catch (seekErr) {
        console.warn('[Player Controller] Direct currentTime seek error:', seekErr);
      }

      if (!wasPaused) {
        const playPromise = player.play();
        currentPlayPromise = playPromise;
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (currentPlayPromise === playPromise) {
                setPlayState(true);
                updateNativeMediaControls(track, true);
              }
            })
            .catch(err => {
              if (err.name !== 'AbortError') {
                console.error('Playback failed after seek:', err);
              }
            });
        }
      } else {
        updateNativeMediaControls(track, false);
      }
    }
  }

  function seekToSeconds(seconds) {
    const player = getAudioPlayer();
    if (!player) return;
    const duration = currentTrackDuration || player.duration || 0;
    if (duration > 0) {
      const clamped = Math.min(Math.max(0, seconds), duration);
      seekToPercent((clamped / duration) * 100);
    } else if (player.duration && !isNaN(player.duration)) {
      player.currentTime = Math.min(Math.max(0, seconds), player.duration);
    }
  }

  function toggleShuffle(force) {
    isShuffle = typeof force === 'boolean' ? force : !isShuffle;
    if (typeof document !== 'undefined') {
      const shuffleBtn = document.getElementById('shuffle-button');
      const miniShuffleBtn = document.getElementById('mini-shuffle-button');
      if (shuffleBtn) {
        shuffleBtn.classList.toggle('active', isShuffle);
        shuffleBtn.setAttribute('aria-pressed', String(isShuffle));
      }
      if (miniShuffleBtn) {
        miniShuffleBtn.classList.toggle('active', isShuffle);
        miniShuffleBtn.setAttribute('aria-pressed', String(isShuffle));
      }
    }
    return isShuffle;
  }

  function syncRepeatButtonsUI() {
    if (typeof document === 'undefined') return;
    const title = repeatMode === 'one' ? 'Повтор трека' : (repeatMode === 'all' ? 'Повтор очереди' : 'Повтор выключен');
    ['repeat-button', 'mini-repeat-button', 'expanded-repeat-btn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.classList.toggle('active', repeatMode !== 'off');
      if (btn.dataset) btn.dataset.repeatMode = repeatMode;
      btn.setAttribute('aria-pressed', String(repeatMode !== 'off'));
      btn.title = title;
    });
  }

  function toggleRepeat(force) {
    if (force === false || force === 'off') {
      repeatMode = 'off';
    } else if (force === true || force === 'one') {
      repeatMode = 'one';
    } else if (force === 'all') {
      repeatMode = 'all';
    } else {
      repeatMode = repeatMode === 'off' ? 'all' : (repeatMode === 'all' ? 'one' : 'off');
    }
    isRepeat = repeatMode !== 'off';
    syncRepeatButtonsUI();
    emitPlayerEvent('gp:repeat-changed', { mode: repeatMode, isRepeat });
    return isRepeat;
  }

  function playNextInQueue(track) {
    if (!track || !track.id) return false;
    const copy = { ...track };
    const existingAfterIdx = playlist.findIndex((t, i) => i > currentTrackIndex && t && String(t.id) === String(copy.id));
    if (existingAfterIdx >= 0) {
      playlist.splice(existingAfterIdx, 1);
    }
    const insertIdx = currentTrackIndex >= 0 ? Math.min(playlist.length, currentTrackIndex + 1) : playlist.length;
    playlist.splice(insertIdx, 0, copy);
    emitPlayerEvent('gp:queue-changed', { playlist, index: currentTrackIndex });
    showToast(`«${copy.title || 'Трек'}» прозвучит следующим`, 'success', 'Очередь');
    return true;
  }

  function addToQueue(track) {
    if (!track || !track.id) return false;
    playlist.push({ ...track });
    emitPlayerEvent('gp:queue-changed', { playlist, index: currentTrackIndex });
    showToast(`«${track.title || 'Трек'}» добавлен в очередь`, 'success', 'Очередь');
    return true;
  }

  function removeFromQueue(index) {
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= playlist.length) return false;
    playlist.splice(idx, 1);
    if (idx < currentTrackIndex) currentTrackIndex -= 1;
    else if (idx === currentTrackIndex && currentTrackIndex >= playlist.length) currentTrackIndex = playlist.length - 1;
    emitPlayerEvent('gp:queue-changed', { playlist, index: currentTrackIndex });
    return true;
  }

  function clearUpcomingQueue() {
    if (currentTrackIndex >= 0) {
      playlist = playlist.slice(0, currentTrackIndex + 1);
    } else {
      playlist = [];
    }
    emitPlayerEvent('gp:queue-changed', { playlist, index: currentTrackIndex });
    showToast('Очередь очищена', 'info', 'Очередь');
    return true;
  }

  // --- Event Bindings ---
  let playerListenersAttached = false;
  function initPlayerEventListeners() {
    if (typeof document === 'undefined' || playerListenersAttached) return;
    playerListenersAttached = true;

    const playBtn = document.getElementById('play-button');
    const nextBtn = document.getElementById('next-button');
    const prevBtn = document.getElementById('prev-button');
    const miniPlayBtn = document.getElementById('mini-play-button');
    const miniNextBtn = document.getElementById('mini-next-button');
    const miniPrevBtn = document.getElementById('mini-prev-button');

    if (playBtn) playBtn.addEventListener('click', () => togglePlay());
    if (nextBtn) nextBtn.addEventListener('click', () => playNext());
    if (prevBtn) prevBtn.addEventListener('click', () => playPrev());

    if (miniPlayBtn) miniPlayBtn.addEventListener('click', () => togglePlay());
    if (miniNextBtn) miniNextBtn.addEventListener('click', () => playNext());
    if (miniPrevBtn) miniPrevBtn.addEventListener('click', () => playPrev());

    // Like Buttons (Player Bar & Mini Player)
    const playerLikeBtn = document.getElementById('player-like-btn');
    const miniLikeBtn = document.getElementById('mini-like-button') || document.getElementById('mini-like-btn');

    function handleCurrentTrackLike(e) {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }
      const track = activePlayingTrack || playlist[currentTrackIndex];
      if (!track) return;
      const targetBtn = e?.currentTarget;
      if (targetBtn && targetBtn.classList) {
        targetBtn.classList.remove('like-pop');
        void targetBtn.offsetWidth;
        targetBtn.classList.add('like-pop');
      }
      if (typeof window !== 'undefined' && typeof window.toggleLike === 'function') {
        window.toggleLike(e, track);
      } else if (window.GP?.Views?.Library?.toggleLike) {
        window.GP.Views.Library.toggleLike(e, track);
      }
    }

    if (playerLikeBtn && !playerLikeBtn.dataset.gpLikeBound) {
      playerLikeBtn.dataset.gpLikeBound = '1';
      playerLikeBtn.addEventListener('click', handleCurrentTrackLike);
    }
    if (miniLikeBtn && !miniLikeBtn.dataset.gpLikeBound) {
      miniLikeBtn.dataset.gpLikeBound = '1';
      miniLikeBtn.addEventListener('click', handleCurrentTrackLike);
    }

    const progressSlider = document.getElementById('progress-slider');
    const currentTimeText = document.getElementById('current-time');
    const totalTimeText = document.getElementById('total-time');
    const miniProgressBar = document.getElementById('mini-progress-bar');
    const miniProgressSlider = document.getElementById('mini-progress-slider');
    const volumeSlider = document.getElementById('volume-slider');

    if (progressSlider) {
      const commitSeek = () => {
        seekToPercent(progressSlider.value);
        isSeeking = false;
      };

      progressSlider.addEventListener('input', () => {
        isSeeking = true;
        const pct = Math.max(0, Math.min(100, parseFloat(progressSlider.value) || 0));
        if (progressSlider.style && typeof progressSlider.style.setProperty === 'function') {
          progressSlider.style.setProperty('--range-progress', `${pct}%`);
        }
        const player = getAudioPlayer();
        const duration = currentTrackDuration || (player ? player.duration : 0) || 0;
        if (currentTimeText) {
          currentTimeText.textContent = _formatTime((pct / 100) * duration);
        }
      });

      progressSlider.addEventListener('change', commitSeek);
      progressSlider.addEventListener('pointerup', commitSeek);
      progressSlider.addEventListener('mouseup', commitSeek);
      progressSlider.addEventListener('touchend', commitSeek);
    }

    if (miniProgressSlider) {
      const commitMiniSeek = () => {
        seekToPercent(miniProgressSlider.value);
        isSeeking = false;
      };

      miniProgressSlider.addEventListener('input', () => {
        isSeeking = true;
        if (miniProgressBar) {
          miniProgressBar.style.width = `${miniProgressSlider.value}%`;
        }
      });

      miniProgressSlider.addEventListener('change', commitMiniSeek);
      miniProgressSlider.addEventListener('pointerup', commitMiniSeek);
      miniProgressSlider.addEventListener('mouseup', commitMiniSeek);
      miniProgressSlider.addEventListener('touchend', commitMiniSeek);
    }

    if (volumeSlider) {
      const syncVolumeVisual = () => {
        const pct = Math.max(0, Math.min(100, parseFloat(volumeSlider.value) || 0));
        if (volumeSlider.style && typeof volumeSlider.style.setProperty === 'function') {
          volumeSlider.style.setProperty('--range-progress', `${pct}%`);
        }
      };
      syncVolumeVisual();
      volumeSlider.addEventListener('input', () => {
        const player = getAudioPlayer();
        const vol = volumeSlider.value / 100;
        if (player) player.volume = vol;
        syncVolumeVisual();
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('gp_volume', vol);
        }
      });
    }

    const shuffleBtn = document.getElementById('shuffle-button');
    const repeatBtn = document.getElementById('repeat-button');
    const miniShuffleBtn = document.getElementById('mini-shuffle-button');
    const miniRepeatBtn = document.getElementById('mini-repeat-button');

    if (shuffleBtn) shuffleBtn.addEventListener('click', () => toggleShuffle());
    if (repeatBtn) repeatBtn.addEventListener('click', () => toggleRepeat());
    if (miniShuffleBtn) miniShuffleBtn.addEventListener('click', () => toggleShuffle());
    if (miniRepeatBtn) miniRepeatBtn.addEventListener('click', () => toggleRepeat());

    // Audio Element Event Listeners
    const player = getAudioPlayer();
    if (player) {
      player.crossOrigin = 'anonymous';

      player.addEventListener('loadedmetadata', () => {
        clearTimeout(trackLoadTimeout);
        if (progressSlider) progressSlider.max = 100;
        const curTrack = activePlayingTrack || playlist[currentTrackIndex];
        if (curTrack) {
          updateNativeMediaControls(curTrack, !player.paused);
        }
        const applyEffects = (window.GP && window.GP.Audio && window.GP.Audio.applyAudioEffectsState) || window.applyAudioEffectsState;
        if (typeof applyEffects === 'function') applyEffects();
      });

      player.addEventListener('error', () => {
        handleTrackLoadError("Audio element fired error event");
      });

      player.addEventListener('timeupdate', () => {
        if (isSeeking) return;
        const now = Date.now();
        if (now - lastProgressUpdateTime < 250) return;
        lastProgressUpdateTime = now;

        const current = currentSeekOffset + player.currentTime;
        const duration = currentTrackDuration || player.duration || 0;

        if (!(typeof window !== 'undefined' && window.__gpIsCapsuleMode)) {
          if (currentTimeText) currentTimeText.textContent = _formatTime(current);

          if (duration > 0) {
            const pct = Math.max(0, Math.min(100, (current / duration) * 100));
            if (totalTimeText) totalTimeText.textContent = _formatTime(duration);
            if (progressSlider) {
              progressSlider.max = 100;
              progressSlider.value = pct;
              if (progressSlider.style && typeof progressSlider.style.setProperty === 'function') {
                progressSlider.style.setProperty('--range-progress', `${pct}%`);
              }
            }
            if (miniProgressBar) {
              miniProgressBar.style.width = `${pct}%`;
            }
            const mobileProgressFill = document.getElementById('mobile-mini-progress-fill');
            if (mobileProgressFill) {
              mobileProgressFill.style.width = `${pct}%`;
            }
            if (miniProgressSlider && (!miniProgressSlider.matches || !miniProgressSlider.matches(':active'))) {
              miniProgressSlider.value = pct;
            }
          } else {
            if (progressSlider) {
              progressSlider.value = 0;
              if (progressSlider.style && typeof progressSlider.style.setProperty === 'function') {
                progressSlider.style.setProperty('--range-progress', '0%');
              }
            }
            if (miniProgressBar) miniProgressBar.style.width = '0%';
            const mobileProgressFill = document.getElementById('mobile-mini-progress-fill');
            if (mobileProgressFill) mobileProgressFill.style.width = '0%';
            if (miniProgressSlider) miniProgressSlider.value = 0;
          }
        }

        // Accurate playback time & play qualification tracker
        if (!player.paused && !isSeeking) {
          const perfNow = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (lastPlaybackTimestamp > 0) {
            const deltaSec = (perfNow - lastPlaybackTimestamp) / 1000;
            lastPlaybackTimestamp = perfNow;
            if (deltaSec > 0 && deltaSec < 2) {
              recordListeningSeconds(deltaSec);
              const track = activePlayingTrack || playlist[currentTrackIndex];
              if (track) {
                if (playCountSession.trackId !== track.id) {
                  resetPlayCountSession(track);
                }
                playCountSession.continuousSeconds += deltaSec;
                maybeCommitQualifiedPlay();
              }
            }
          } else {
            lastPlaybackTimestamp = perfNow;
          }
        }

        // Synchronize karaoke/lyrics
        if (window.GP && window.GP.Lyrics && typeof window.GP.Lyrics.syncLyricsToTime === 'function') {
          window.GP.Lyrics.syncLyricsToTime(current);
        } else if (typeof window.syncLyricsToTime === 'function') {
          window.syncLyricsToTime(current);
        }

        const pctNow = duration > 0 ? Math.max(0, Math.min(100, (current / duration) * 100)) : 0;
        emitPlayerEvent('gp:time-updated', { current, duration, pct: pctNow });
      });

      player.addEventListener('ended', () => {
        const curTrackEnded = activePlayingTrack || playlist[currentTrackIndex];
        if (curTrackEnded && typeof window !== 'undefined' && window.GP?.Wave?.onTrackCompleted) {
          try { window.GP.Wave.onTrackCompleted(curTrackEnded); } catch (_) {}
        }
        if (repeatMode === 'one') {
          currentSeekOffset = 0;
          player.currentTime = 0;
          const curTrack = activePlayingTrack || playlist[currentTrackIndex];
          if (curTrack) {
            // Crucial: reset session so every repeat loop qualifies and counts as a new play!
            resetPlayCountSession(curTrack);
          }
          const playPromise = player.play();
          currentPlayPromise = playPromise;
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => {
                if (currentPlayPromise === playPromise) {
                  setPlayState(true);
                  updateCoverPlayButtons();
                }
              })
              .catch(err => {
                if (err.name !== 'AbortError') {
                  console.warn('Repeat replay failed, reloading track:', err);
                  playTrack(currentTrackIndex);
                }
              });
          }
        } else if (typeof window !== 'undefined' && window.GP?.Essentials?.consumeEndOfTrackSleep?.()) {
          setPlayState(false);
        } else if (repeatMode === 'off' && !isShuffle && currentTrackIndex >= playlist.length - 1 && !(typeof window !== 'undefined' && window.GP?.Wave?.isActive?.())) {
          setPlayState(false);
        } else {
          playNext({ fromEnded: true });
        }
      });

      player.addEventListener('seeking', () => {
        lastPlaybackTimestamp = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      });

      player.addEventListener('play', () => {
        lastPlaybackTimestamp = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const curTrack = activePlayingTrack || playlist[currentTrackIndex];
        updateMediaSessionPlaybackState(true);
        updateMediaSessionPositionState();
        if (curTrack) {
          updateNativeMediaControls(curTrack, true);
        }

        if (typeof window.sendDiscordPresence === 'function') window.sendDiscordPresence();
        if (typeof window.startPresenceInterval === 'function') window.startPresenceInterval();

        if (window.GP && window.GP.Social && typeof window.GP.Social.broadcastPlayerStatus === 'function') {
          window.GP.Social.broadcastPlayerStatus();
        } else if (typeof window.broadcastPlayerStatus === 'function') {
          window.broadcastPlayerStatus();
        }

        const isEcoOrHidden = typeof document !== 'undefined' && (
          document.hidden ||
          document.body?.classList?.contains('gp-gaming-eco') ||
          document.body?.classList?.contains('mini-player-active')
        );
        if (!isEcoOrHidden) {
          if (window.GP && window.GP.Visualizer && typeof window.GP.Visualizer.startVisualizer === 'function') {
            window.GP.Visualizer.startVisualizer();
          } else if (typeof window.startVisualizer === 'function') {
            window.startVisualizer();
          }
        }
      });

      player.addEventListener('pause', () => {
        lastPlaybackTimestamp = 0;
        const curTrack = activePlayingTrack || playlist[currentTrackIndex];
        updateMediaSessionPlaybackState(false);
        updateMediaSessionPositionState();
        if (curTrack) {
          updateNativeMediaControls(curTrack, false);
        }

        if (typeof window.rpcInterval !== 'undefined' && window.rpcInterval) {
          clearInterval(window.rpcInterval);
          window.rpcInterval = null;
        }

        if (typeof window.sendDiscordPresence === 'function') window.sendDiscordPresence();

        if (window.GP && window.GP.Social && typeof window.GP.Social.broadcastPlayerStatus === 'function') {
          window.GP.Social.broadcastPlayerStatus();
        } else if (typeof window.broadcastPlayerStatus === 'function') {
          window.broadcastPlayerStatus();
        }

        if (window.GP && window.GP.Visualizer && typeof window.GP.Visualizer.stopVisualizer === 'function') {
          window.GP.Visualizer.stopVisualizer();
        } else if (typeof window.stopVisualizer === 'function') {
          window.stopVisualizer();
        }
      });
    }

    // --- Mobile Mini-Player & Fullscreen Sheet Interactions ---
    const playerBar = document.querySelector('.player-bar');
    const playerTrackInfo = document.getElementById('player-track-info') || document.querySelector('.player-track-info');
    const mobileCollapseBtn = document.getElementById('mobile-collapse-player-btn');
    const mobileSheetLyricsBtn = document.getElementById('mobile-sheet-lyrics-btn');
    const mobileMiniProgress = document.getElementById('mobile-mini-progress') || document.querySelector('.mobile-mini-progress');

    function openMobileFullscreen() {
      if (!playerBar) return;
      playerBar.classList.add('mobile-fullscreen');
      if (typeof document !== 'undefined') {
        document.body.classList.add('mobile-fullscreen-active');
      }
    }

    function closeMobileFullscreen() {
      if (!playerBar) return;
      playerBar.classList.remove('mobile-fullscreen');
      playerBar.style.transform = 'translate3d(0, 0, 0)';
      if (typeof document !== 'undefined') {
        document.body.classList.remove('mobile-fullscreen-active');
      }
    }

    // Interactive Seeking on Mobile Mini-Player
    if (mobileMiniProgress) {
      const handleMiniSeek = (clientX) => {
        const rect = mobileMiniProgress.getBoundingClientRect();
        if (!rect.width) return;
        const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
        const fill = document.getElementById('mobile-mini-progress-fill') || mobileMiniProgress.querySelector('.mobile-mini-progress-fill');
        if (fill) fill.style.width = `${pct}%`;
        seekToPercent(pct);
      };

      let isMiniScrubbing = false;

      mobileMiniProgress.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        isMiniScrubbing = true;
        if (e.touches && e.touches[0]) {
          handleMiniSeek(e.touches[0].clientX);
        }
      }, { passive: false });

      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('touchmove', (e) => {
          if (!isMiniScrubbing) return;
          if (e.touches && e.touches[0]) {
            handleMiniSeek(e.touches[0].clientX);
          }
        }, { passive: true });

        window.addEventListener('touchend', (e) => {
          if (!isMiniScrubbing) return;
          isMiniScrubbing = false;
        }, { passive: true });
      }

      mobileMiniProgress.addEventListener('click', (e) => {
        e.stopPropagation();
        handleMiniSeek(e.clientX);
      });
    }

    if (playerBar) {
      if (playerTrackInfo) {
        playerTrackInfo.addEventListener('click', (e) => {
          // If on mobile view, expand player into fullscreen sheet (unless clicking like, link, or mini-progress)
          if (typeof window !== 'undefined' && window.innerWidth <= 768) {
            if (document.body.classList.contains('mobile-style-classic')) return;
            if (e.target.closest('#player-like-btn') || e.target.closest('.artist-link') || e.target.closest('#mobile-mini-progress')) return;
            openMobileFullscreen();
          }
        });
      }

      if (mobileCollapseBtn) {
        mobileCollapseBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeMobileFullscreen();
        });
      }

      if (mobileSheetLyricsBtn) {
        mobileSheetLyricsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const lyricsBtn = document.getElementById('lyrics-btn');
          if (lyricsBtn) lyricsBtn.click();
        });
      }

      // Mobile Touch Gestures in Fullscreen Player Sheet:
      // - Swipe Down: collapse back to mini-player without pausing
      // - Swipe Left: next track
      // - Swipe Right: previous track
      let touchStartX = 0;
      let touchStartY = 0;
      let touchStartTime = 0;

      playerBar.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
          touchStartTime = Date.now();
        }
      }, { passive: true });

      playerBar.addEventListener('touchend', (e) => {
        if (!playerBar.classList.contains('mobile-fullscreen')) return;
        if (e.changedTouches && e.changedTouches[0]) {
          const deltaX = e.changedTouches[0].clientX - touchStartX;
          const deltaY = e.changedTouches[0].clientY - touchStartY;
          const elapsed = Date.now() - touchStartTime;

          // Ignore swipe if touch began or ended on interactive elements
          if (e.target.closest('input[type="range"], button, a')) return;

          // Vertical swipe down to collapse
          if (deltaY > 60 && Math.abs(deltaY) > Math.abs(deltaX) * 1.2) {
            closeMobileFullscreen();
            return;
          }

          // Horizontal swipe gestures (left: next, right: prev)
          if (elapsed < 650 && Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
            if (deltaX < 0) {
              playNext();
            } else {
              playPrev();
            }
          }
        }
      }, { passive: true });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initPlayerEventListeners);
    } else {
      initPlayerEventListeners();
    }
  }

  // --- Namespace & Export ---
  window.GP = window.GP || {};
  window.GP.Player = {
    playTrack,
    togglePlay,
    togglePlayPause: togglePlay,
    playNext,
    playNextTrack: playNext,
    playPrev,
    playPrevTrack: playPrev,
    seekToPercent,
    seekToSeconds,
    seek: seekToSeconds,
    toggleShuffle,
    toggleRepeat,
    setPlayState,
    updateCoverPlayButtons,
    handleTrackLoadError,
    getAudioStreamUrl,
    getOptimalCoverUrl,
    getFallbackCoverUrl,
    setupMediaSession,
    updateMediaSessionPlaybackState,
    updateMediaSessionPositionState,
    updateNativeMediaControls,
    incrementPlayCount,
    resetPlayCountSession,
    maybeCommitQualifiedPlay,
    getUnifiedListeningStats,
    getListeningStats: getUnifiedListeningStats,
    recordListeningSeconds,
    syncStatsWithCloud,
    mergeCloudStats,
    initPlayerEventListeners,
    getAudioPlayer,
    getPlaylist: () => playlist,
    setPlaylist: (pl) => {
      const next = Array.isArray(pl) ? pl : [];
      if (typeof window !== 'undefined' && window.GP?.Wave?.onExternalPlaylistChange) {
        try { window.GP.Wave.onExternalPlaylistChange(next); } catch (_) {}
      }
      playlist = next;
      emitPlayerEvent('gp:queue-changed', { playlist, index: currentTrackIndex });
    },
    getCurrentTrackIndex: () => currentTrackIndex,
    setCurrentTrackIndex: (idx) => { currentTrackIndex = idx; },
    getActivePlayingTrack: () => activePlayingTrack,
    getIsShuffle: () => isShuffle,
    getIsRepeat: () => isRepeat,
    getRepeatMode: () => repeatMode,
    playNextInQueue,
    addToQueue,
    removeFromQueue,
    clearUpcomingQueue,
    getIsSeeking: () => isSeeking
  };

  // Backward compatibility global exports
  window.playTrack = playTrack;
  window.togglePlay = togglePlay;
  window.togglePlayPause = togglePlay;
  window.playNext = playNext;
  window.playNextTrack = playNext;
  window.playPrev = playPrev;
  window.playPrevTrack = playPrev;
  window.seekToPercent = seekToPercent;
  window.seekToSeconds = seekToSeconds;
  window.seek = seekToSeconds;
  window.toggleShuffle = toggleShuffle;
  window.toggleRepeat = toggleRepeat;
  window.setPlayState = setPlayState;
  window.updateCoverPlayButtons = updateCoverPlayButtons;
  window.handleTrackLoadError = handleTrackLoadError;
  window.getAudioStreamUrl = getAudioStreamUrl;
  window.getOptimalCoverUrl = getOptimalCoverUrl;
  window.getFallbackCoverUrl = getFallbackCoverUrl;
  window.setupMediaSession = setupMediaSession;
  window.updateMediaSessionPlaybackState = updateMediaSessionPlaybackState;
  window.updateMediaSessionPositionState = updateMediaSessionPositionState;
  window.updateNativeMediaControls = updateNativeMediaControls;
  window.incrementPlayCount = incrementPlayCount;
  window.resetPlayCountSession = resetPlayCountSession;
  window.maybeCommitQualifiedPlay = maybeCommitQualifiedPlay;
  window.getUnifiedListeningStats = getUnifiedListeningStats;
  window.getListeningStats = getUnifiedListeningStats;
  window.syncStatsWithCloud = syncStatsWithCloud;
  window.mergeCloudStats = mergeCloudStats;
  window.recordListeningSeconds = recordListeningSeconds;

  Object.defineProperty(window, 'playlist', {
    get: () => playlist,
    set: (val) => {
      const next = Array.isArray(val) ? val : [];
      if (typeof window !== 'undefined' && window.GP?.Wave?.onExternalPlaylistChange) {
        try { window.GP.Wave.onExternalPlaylistChange(next); } catch (_) {}
      }
      playlist = next;
      emitPlayerEvent('gp:queue-changed', { playlist, index: currentTrackIndex });
    },
    configurable: true
  });

  Object.defineProperty(window, 'currentTrackIndex', {
    get: () => currentTrackIndex,
    set: (val) => { currentTrackIndex = typeof val === 'number' ? val : -1; },
    configurable: true
  });

  Object.defineProperty(window, 'activePlayingTrack', {
    get: () => activePlayingTrack,
    set: (val) => { activePlayingTrack = val; },
    configurable: true
  });

  Object.defineProperty(window, 'isSeeking', {
    get: () => isSeeking,
    set: (val) => { isSeeking = Boolean(val); },
    configurable: true
  });

  Object.defineProperty(window, 'isRepeat', {
    get: () => isRepeat,
    set: (val) => {
      repeatMode = val ? 'one' : 'off';
      isRepeat = Boolean(val);
      syncRepeatButtonsUI();
    },
    configurable: true
  });

  Object.defineProperty(window, 'isShuffle', {
    get: () => isShuffle,
    set: (val) => { isShuffle = Boolean(val); },
    configurable: true
  });

  Object.defineProperty(window, 'currentPlayPromise', {
    get: () => currentPlayPromise,
    set: (val) => { currentPlayPromise = val; },
    configurable: true
  });

  Object.defineProperty(window, 'currentSeekOffset', {
    get: () => currentSeekOffset,
    set: (val) => { currentSeekOffset = typeof val === 'number' ? val : 0; },
    configurable: true
  });

  Object.defineProperty(window, 'currentTrackDuration', {
    get: () => currentTrackDuration,
    set: (val) => { currentTrackDuration = typeof val === 'number' ? val : 0; },
    configurable: true
  });

  Object.defineProperty(window, 'playCountSession', {
    get: () => playCountSession,
    set: (val) => { playCountSession = val; },
    configurable: true
  });

  Object.defineProperty(window, 'trackLoadTimeout', {
    get: () => trackLoadTimeout,
    set: (val) => { trackLoadTimeout = val; },
    configurable: true
  });

})(typeof window !== 'undefined' ? window : global);
