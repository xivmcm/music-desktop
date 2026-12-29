const isElectron = Boolean(window.electronAPI);
const APP_VERSION = '1.26.0';
window.APP_VERSION = APP_VERSION;
if (typeof document !== 'undefined') {
  const syncVersionBadges = () => {
    document.querySelectorAll('.app-version-badge').forEach(badge => {
      badge.textContent = `v${APP_VERSION}`;
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncVersionBadges);
  } else {
    syncVersionBadges();
  }
}
document.documentElement.classList.toggle('electron-runtime', isElectron);
document.documentElement.classList.toggle('web-runtime', !isElectron);
document.body.classList.toggle('electron-runtime', isElectron);
document.body.classList.toggle('web-runtime', !isElectron);

const searchInput = document.getElementById('search-input');
const searchButton = document.getElementById('search-button');
const tracksContainer = document.getElementById('tracks-container');
const welcomeScreen = document.getElementById('welcome-screen');
const loadingIndicator = document.getElementById('loading-indicator');
const favoritesButton = document.getElementById('favorites-button');
// activeSources is managed reactively on window by js/views/search-view.js
// Home, recommendation & vibe state managed by js/views/home-view.js

// Audio Element
const audioPlayer = document.getElementById('audio-player');
if (audioPlayer) {
  audioPlayer.crossOrigin = 'anonymous';
}

// Bottom Player Meta Elements
const currentCover = document.getElementById('current-cover');
const currentTitle = document.getElementById('current-title');
const currentArtist = document.getElementById('current-artist');

// Control Buttons
const playButton = document.getElementById('play-button');
const playIcon = document.getElementById('play-icon');
const pauseIcon = document.getElementById('pause-icon');
const prevButton = document.getElementById('prev-button');
const nextButton = document.getElementById('next-button');

// Sliders
const progressSlider = document.getElementById('progress-slider');
const volumeSlider = document.getElementById('volume-slider');
const currentTimeText = document.getElementById('current-time');
const totalTimeText = document.getElementById('total-time');

// Mini Player DOM Elements
const miniCurrentCover = document.getElementById('mini-current-cover');
const miniCurrentTitle = document.getElementById('mini-current-title');
const miniCurrentArtist = document.getElementById('mini-current-artist');
const miniPlayButton = document.getElementById('mini-play-button');
const miniPlayIcon = document.getElementById('mini-play-icon');
const miniPauseIcon = document.getElementById('mini-pause-icon');
const miniPrevButton = document.getElementById('mini-prev-button');
const miniNextButton = document.getElementById('mini-next-button');
const miniProgressBar = document.getElementById('mini-progress-bar');
const miniProgressSlider = document.getElementById('mini-progress-slider');
const miniLikeButton = document.getElementById('mini-like-button');
const miniShuffleButton = document.getElementById('mini-shuffle-button');
const miniRepeatButton = document.getElementById('mini-repeat-button');

// A single delegated listener prevents window commands from firing twice when
// the titlebar is re-rendered or new mini-player controls are introduced.
let isTogglingMiniPlayer = false;
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-electron-action]');
  if (!button) return;

  const action = button.dataset.electronAction;
  if (action === 'toggleMiniPlayer') {
    if (isTogglingMiniPlayer) return;
    isTogglingMiniPlayer = true;
    setTimeout(() => { isTogglingMiniPlayer = false; }, 300);
  }

  if (isElectron && typeof window.electronAPI?.[action] === 'function') {
    window.electronAPI[action]();
    return;
  }

  // Browser preview fallback used by visual QA and the PWA build.
  if (!isElectron && action === 'toggleMiniPlayer') {
    const nextActive = document.body.classList.toggle('mini-player-active');
    document.documentElement.classList.toggle('mini-player-active', nextActive);
    window.GP?.Eco?.setEcoMode?.(nextActive, nextActive ? 'mini' : 'normal');
  }
  if (!isElectron && action === 'toggleCapsule') {
    const custom = window.GP?.Theme?.getStoredCustomTheme?.() || {};
    const url = `capsule.html?shape=${encodeURIComponent(custom.capsuleShape || 'drop')}&anchor=${encodeURIComponent(custom.capsuleAnchor || 'top-center')}&surface=${encodeURIComponent(custom.capsuleSurface || 'sync')}&state=expanded`;
    window.open?.(url, 'GlassPlayerCapsulePreview', 'width=480,height=240');
  }
});

// Smooth DPI-safe JS window dragging (replaces -webkit-app-region: drag to prevent Win32 transparent DWM shake)
(function initSmoothWindowDrag() {
  if (!isElectron || !window.electronAPI?.startWindowDrag) return;
  const IGNORE_SEL = 'button, .window-controls, .mini-window-controls, input, select, a, [data-electron-action]';

  const attachDrag = (el, { allowDoubleClickMaximize = false } = {}) => {
    if (!el || el.dataset.smoothDragBound === '1') return;
    el.dataset.smoothDragBound = '1';
    let dragging = false;
    let activePointerId = null;
    let rafId = 0;

    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (activePointerId !== null) {
        try { el.releasePointerCapture(activePointerId); } catch (_) {}
        activePointerId = null;
      }
      window.electronAPI.endWindowDrag?.();
    };

    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest(IGNORE_SEL)) return;
      dragging = true;
      activePointerId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      window.electronAPI.startWindowDrag();
    });

    el.addEventListener('pointermove', () => {
      if (!dragging || rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (dragging) window.electronAPI.moveWindowDrag?.();
      });
    });

    el.addEventListener('pointerup', finishDrag);
    el.addEventListener('pointercancel', finishDrag);
    window.addEventListener('blur', finishDrag);

    if (allowDoubleClickMaximize) {
      el.addEventListener('dblclick', (e) => {
        if (e.target.closest(IGNORE_SEL)) return;
        window.electronAPI.maximize?.();
      });
    }
  };

  const bindAll = () => {
    attachDrag(document.querySelector('.titlebar'), { allowDoubleClickMaximize: true });
    attachDrag(document.querySelector('.mini-player-titlebar'), { allowDoubleClickMaximize: false });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAll);
  } else {
    bindAll();
  }
})();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister();
    }
  }).catch(() => {});
  if (typeof caches !== 'undefined') {
    caches.keys().then((keys) => {
      keys.forEach((key) => caches.delete(key));
    }).catch(() => {});
  }
}

// ── Cover Image Anti-Censorship & Zero-Cost CDN Engine ───────────
const DEFAULT_TRACK_COVER_SVG = 'data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'100\' height=\'100\' viewBox=\'0 0 100 100\'><rect width=\'100\' height=\'100\' fill=\'%23222\'/><path d=\'M30 30 L70 50 L30 70 Z\' fill=\'%23444\'/></svg>';

function getOptimalCoverUrl(rawUrl, source = 'soundcloud') {
  if (!rawUrl) return DEFAULT_TRACK_COVER_SVG;
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('assets/')) return rawUrl;

  let directUrl = rawUrl;
  if (directUrl.includes('-large.')) {
    directUrl = directUrl.replace('-large.', '-t500x500.');
  }

  // Primary: DuckDuckGo Image Proxy (extremely fast, stable in RF without VPN, unblocked, 0 bytes on Render)
  return `https://external-content.duckduckgo.com/iu/?u=${encodeURIComponent(directUrl)}`;
}

function getFallbackCoverUrl(rawUrl) {
  if (!rawUrl || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
    return DEFAULT_TRACK_COVER_SVG;
  }
  return `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=300&output=webp`;
}

// App state variables
// likedTrackIds is managed reactively on window by js/views/library-view.js
// activeView is managed reactively on window by js/views/settings-view.js
// activePlaylistId and selectedTrackForPlaylist are managed reactively on window by js/views/playlists-view.js
// activeGenreChip, originalHomeData and cachedForYouData managed reactively on window by js/views/home-view.js
// currentSearchPage is managed reactively on window by js/views/search-view.js
const maxTracksLimit = 80;

// Base Server API URL Configuration
const DEFAULT_MIRRORS = [
  'https://music-backend-iyni.onrender.com' // Primary Render backend
];
let savedBackend = localStorage.getItem('gp_backend_url');
if (savedBackend && (savedBackend.includes('gwga') || (!isElectron && savedBackend.includes('127.0.0.1:19527')))) {
  localStorage.removeItem('gp_backend_url');
  savedBackend = null;
}
let API_URL = savedBackend || DEFAULT_MIRRORS[0];
let BACKEND_URL = `${API_URL}/api`;
window.API_URL = API_URL;
window.BACKEND_URL = BACKEND_URL;
window.DEFAULT_MIRRORS = DEFAULT_MIRRORS;
window.fetchWithTimeout = fetchWithTimeout;
window.getOptimalCoverUrl = getOptimalCoverUrl;
window.getFallbackCoverUrl = getFallbackCoverUrl;

async function fetchWithTimeout(url, options = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const upstreamSignal = options.signal;
  const abortFromUpstream = () => controller.abort();
  upstreamSignal?.addEventListener('abort', abortFromUpstream, { once: true });
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
    upstreamSignal?.removeEventListener('abort', abortFromUpstream);
  }
}

async function initApiFailover() {
  const savedUrl = localStorage.getItem('gp_backend_url');
  const candidateMirrors = isElectron
    ? ['http://127.0.0.1:19527', ...DEFAULT_MIRRORS]
    : [...DEFAULT_MIRRORS];
  if (savedUrl && !candidateMirrors.includes(savedUrl)) {
    console.log('[API Failover] Using custom user-defined API URL:', savedUrl);
    return;
  }
  console.log('[API Failover] Verifying backend mirrors...');
  if (window.DirectSoundCloudEngine && typeof window.DirectSoundCloudEngine.fetchBackendClientId === 'function') {
    window.DirectSoundCloudEngine.fetchBackendClientId();
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  const checkMirror = async (url) => {
    try {
      const response = await fetch(`${url}/api/health`, { 
        signal: controller.signal,
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.status === 'ok') {
          if (data.clientId && window.DirectSoundCloudEngine && typeof window.DirectSoundCloudEngine.setClientId === 'function') {
            window.DirectSoundCloudEngine.setClientId(data.clientId);
          }
          return url;
        }
      }
    } catch (e) {}
    throw new Error('Mirror offline');
  };
  try {
    const fastestMirror = await Promise.any(candidateMirrors.map(url => checkMirror(url)));
    clearTimeout(timeoutId);
    console.log('[API Failover] Auto-selected active mirror:', fastestMirror);
    if (fastestMirror !== API_URL) {
      API_URL = fastestMirror;
      BACKEND_URL = `${API_URL}/api`;
      window.API_URL = API_URL;
      window.BACKEND_URL = BACKEND_URL;
      if (!fastestMirror.includes('127.0.0.1:19527')) {
        localStorage.setItem('gp_backend_url', fastestMirror);
      }
      if (typeof window.connectWS === 'function') window.connectWS();
      if (typeof window.loadMutualFriends === 'function') window.loadMutualFriends();
    }
    // Pull fresh client ID right after establishing backend mirror
    if (window.DirectSoundCloudEngine && typeof window.DirectSoundCloudEngine.fetchBackendClientId === 'function') {
      window.DirectSoundCloudEngine.fetchBackendClientId();
    }
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn('[API Failover] Backend mirror offline/sleeping. DirectSoundCloudEngine will handle search & streams.');
  }
}

// ── Direct SoundCloud Client Engine (Zero-Cost & Anti-Block Fallback) ──────
const SC_CLIENT_IDS = [
  'tHVbSbDP4TaoMbPppngv6Tdry83vNbMQ'
];

if (typeof localStorage !== 'undefined') {
  try {
    const cachedCid = localStorage.getItem('gp_sc_client_id');
    if (cachedCid && typeof cachedCid === 'string' && cachedCid.length >= 16) {
      if (!SC_CLIENT_IDS.includes(cachedCid)) {
        SC_CLIENT_IDS.unshift(cachedCid);
      }
    }
  } catch (e) {}
}

const DirectSoundCloudEngine = {
  clientIndex: 0,
  clientId: SC_CLIENT_IDS[0],

  getClientId() {
    return this.clientId || SC_CLIENT_IDS[this.clientIndex % SC_CLIENT_IDS.length];
  },

  setClientId(newId) {
    if (newId && typeof newId === 'string' && newId.length >= 16) {
      if (!SC_CLIENT_IDS.includes(newId)) {
        SC_CLIENT_IDS.unshift(newId);
      }
      this.clientId = newId;
      this.clientIndex = 0;
      if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem('gp_sc_client_id', newId); } catch (e) {}
      }
      console.log('[Direct SC Engine] Updated active client_id from backend:', newId);
    }
  },

  async fetchBackendClientId() {
    try {
      const bUrl = (typeof window !== 'undefined' && window.BACKEND_URL) || (typeof BACKEND_URL !== 'undefined' ? BACKEND_URL : null);
      if (!bUrl) return null;
      const res = await fetchWithTimeout(`${bUrl}/stream/client-id`, {}, 8000);
      if (res.ok) {
        const data = await res.json();
        if (data && data.status === 'success' && data.clientId) {
          this.setClientId(data.clientId);
          return data.clientId;
        }
      }
    } catch (e) {
      // Quiet failover
    }
    return null;
  },

  rotateClientId() {
    this.clientIndex = (this.clientIndex + 1) % SC_CLIENT_IDS.length;
    this.clientId = SC_CLIENT_IDS[this.clientIndex];
    console.debug('[Direct SC Engine] Rotated to client_id:', this.clientId);
    return this.clientId;
  },

  async search(query, limit = 20, offset = 0) {
    let attempts = 0;
    while (attempts < SC_CLIENT_IDS.length) {
      const clientId = this.getClientId();
      const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${clientId}&limit=${limit}&offset=${offset}`;
      try {
        const res = await fetchWithTimeout(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        }, 5000);
        if (res.status === 401 || res.status === 429) {
          if (attempts === 0 && res.status === 401) {
            const freshId = await this.fetchBackendClientId();
            if (freshId) {
              this.clientId = freshId;
              attempts++;
              continue;
            }
          }
          this.rotateClientId();
          attempts++;
          if (res.status === 429) {
            await new Promise(r => setTimeout(r, 600));
          }
          continue;
        }
        if (!res.ok) throw new Error(`SC Search status: ${res.status}`);
        const data = await res.json();
        if (!data || !data.collection) return [];
        return data.collection.map(track => {
          const durSec = Math.floor((track.duration || 0) / 1000);
          const min = Math.floor(durSec / 60);
          const sec = durSec % 60;
          return {
            id: String(track.id),
            title: track.title || track.display_title || 'Unknown Track',
            artist: track.user?.username || track.user?.name || track.label_name || 'Unknown Artist',
            artistId: String(track.user?.id || ''),
            duration: `${min}:${String(sec).padStart(2, '0')}`,
            source: 'soundcloud',
            thumbnail: track.artwork_url || track.user?.avatar_url || '',
            playbackCount: track.playback_count,
            playback_count: track.playback_count,
            genre: track.genre || '',
            tagList: track.tag_list || '',
            track_authorization: track.track_authorization || '',
            media: track.media
          };
        });
      } catch (err) {
        attempts++;
        if (attempts >= SC_CLIENT_IDS.length) {
          console.warn('[Direct SC Engine] Search failed for query:', query, err.message);
          return [];
        }
        this.rotateClientId();
      }
    }
    return [];
  },

  async resolveStreamUrl(track) {
    let attempts = 0;
    while (attempts < SC_CLIENT_IDS.length + 1) {
      try {
        const clientId = this.getClientId();
        let transcodings = track.media?.transcodings;
        let trackAuth = track.track_authorization || '';

        if (!transcodings || !trackAuth) {
          const detailsRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/tracks/${track.id}?client_id=${clientId}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 6000);
          if (detailsRes.ok) {
            const details = await detailsRes.json();
            transcodings = details.media?.transcodings || transcodings;
            trackAuth = details.track_authorization || trackAuth;
          } else if (detailsRes.status === 401 && attempts === 0) {
            const freshId = await this.fetchBackendClientId();
            if (freshId) {
              this.clientId = freshId;
            } else {
              this.rotateClientId();
            }
            attempts++;
            continue;
          }
        }

        if (transcodings && transcodings.length > 0) {
          const scoreTranscoding = (t) => {
            if (!t || !t.format) return 0;
            const proto = String(t.format.protocol || '').toLowerCase();
            const mime = String(t.format.mime_type || '').toLowerCase();
            const preset = String(t.preset || '').toLowerCase();
            if (proto === 'progressive' && mime.includes('mpeg')) return 100;
            if (proto === 'progressive') return 90;
            if (proto === 'hls' && mime.includes('mpeg') && !mime.includes('mpegurl')) return 85;
            if (proto === 'hls' && mime.includes('mp4') && preset.includes('160')) return 75;
            if (proto === 'hls' && mime.includes('mp4')) return 70;
            if (proto === 'hls' && mime.includes('ogg')) return 50;
            if (preset.includes('abr') || mime.includes('mpegurl')) return 20;
            return 30;
          };
          const candidates = [...transcodings].sort((a, b) => scoreTranscoding(b) - scoreTranscoding(a));

          for (const chosen of candidates) {
            if (!chosen?.url) continue;
            const authParam = trackAuth ? `&track_authorization=${encodeURIComponent(trackAuth)}` : '';
            const streamRes = await fetchWithTimeout(`${chosen.url}?client_id=${clientId}${authParam}`, {
              headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
            }, 6000);

            if (streamRes.status === 401) {
              if (attempts === 0) {
                const freshId = await this.fetchBackendClientId();
                if (freshId) {
                  this.clientId = freshId;
                  attempts++;
                  break;
                }
              }
              this.rotateClientId();
              attempts++;
              break;
            }

            if (streamRes.ok) {
              const streamData = await streamRes.json();
              if (streamData?.url) return streamData.url;
            }
          }
        }
      } catch (err) {
        console.warn('[Direct SC Engine] Direct stream resolution failed:', err.message);
      }
      attempts++;
      this.rotateClientId();
    }
    return null;
  },

  async getHomeSections() {
    const categories = [
      { key: 'trending', q: 'top tracks chart hits' },
      { key: 'top', q: 'popular hits soundcloud' },
      { key: 'electronic', q: 'phonk wave electronic dance' },
      { key: 'rock', q: 'rock indie alternative' },
      { key: 'pop', q: 'pop r&b acoustic chill' }
    ];
    const sections = { trending: [], top: [], electronic: [], rock: [], pop: [] };
    await Promise.allSettled(categories.map(async (cat) => {
      try {
        const tracks = await this.search(cat.q, 14, 0);
        sections[cat.key] = tracks;
      } catch (e) {}
    }));
    return sections;
  },

  async getArtistProfile(artistIdOrName) {
    if (!artistIdOrName) return null;
    let attempts = 0;
    while (attempts < SC_CLIENT_IDS.length + 1) {
      try {
        const clientId = this.getClientId();
        let numericUserId = /^\d+$/.test(String(artistIdOrName).trim()) ? String(artistIdOrName).trim() : null;
        let userData = null;

        if (numericUserId) {
          const userRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericUserId}?client_id=${clientId}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 5000);
          if (userRes.ok) {
            userData = await userRes.json();
          }
        }

        if (!userData) {
          const searchRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(artistIdOrName)}&client_id=${clientId}&limit=1`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 5000);
          if (searchRes.ok) {
            const searchData = await searchRes.json();
            if (searchData && searchData.collection && searchData.collection.length > 0) {
              userData = searchData.collection[0];
              numericUserId = String(userData.id);
            }
          }
        }

        if (!userData || !numericUserId) {
          attempts++;
          this.rotateClientId();
          continue;
        }

        const [topRes, tracksRes, playlistsRes, albumsRes] = await Promise.allSettled([
          fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericUserId}/toptracks?client_id=${clientId}&limit=10`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 5000),
          fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericUserId}/tracks?client_id=${clientId}&limit=50`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 5000),
          fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericUserId}/playlists_without_albums?client_id=${clientId}&limit=10`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 5000),
          fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericUserId}/albums?client_id=${clientId}&limit=10`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          }, 5000)
        ]);

        const mapTrack = (track) => {
          const durSec = Math.floor((track.duration || 0) / 1000);
          const min = Math.floor(durSec / 60);
          const sec = durSec % 60;
          return {
            id: String(track.id),
            title: track.title || track.display_title || 'Unknown Track',
            artist: track.user?.username || track.user?.name || userData.username || 'Unknown Artist',
            artistId: String(track.user?.id || numericUserId),
            duration: `${min}:${String(sec).padStart(2, '0')}`,
            source: 'soundcloud',
            thumbnail: track.artwork_url || track.user?.avatar_url || userData.avatar_url || '',
            playbackCount: track.playback_count,
            playback_count: track.playback_count,
            track_authorization: track.track_authorization || '',
            media: track.media
          };
        };

        let rawTop = [];
        if (topRes.status === 'fulfilled' && topRes.value.ok) {
          const d = await topRes.value.json();
          rawTop = d.collection || [];
        }

        let rawAll = [];
        if (tracksRes.status === 'fulfilled' && tracksRes.value.ok) {
          const d = await tracksRes.value.json();
          rawAll = d.collection || [];
        }

        let popularTracks = rawTop.map(mapTrack);
        const allTracks = rawAll.map(mapTrack);

        if (popularTracks.length === 0 && allTracks.length > 0) {
          popularTracks = [...allTracks]
            .sort((a, b) => (b.playbackCount || 0) - (a.playbackCount || 0))
            .slice(0, 10);
        }

        const seenPlIds = new Set();
        const combinedPls = [];
        if (albumsRes.status === 'fulfilled' && albumsRes.value.ok) {
          const d = await albumsRes.value.json();
          if (Array.isArray(d.collection)) combinedPls.push(...d.collection);
        }
        if (playlistsRes.status === 'fulfilled' && playlistsRes.value.ok) {
          const d = await playlistsRes.value.json();
          if (Array.isArray(d.collection)) combinedPls.push(...d.collection);
        }

        const playlists = [];
        for (const pl of combinedPls) {
          if (!pl || !pl.id || seenPlIds.has(String(pl.id))) continue;
          seenPlIds.add(String(pl.id));
          playlists.push({
            id: String(pl.id),
            name: pl.title || 'Unknown Playlist',
            tracksCount: pl.track_count || pl.tracks?.length || 0,
            thumbnail: pl.artwork_url || (pl.tracks && pl.tracks[0]?.artwork_url) || userData.avatar_url || ''
          });
        }

        return {
          id: String(userData.id),
          name: userData.username || 'Unknown Artist',
          avatar: userData.avatar_url || '',
          followers: userData.followers_count || 0,
          description: userData.description || '',
          popularTracks,
          allTracks,
          tracks: allTracks.length > 0 ? allTracks : popularTracks,
          playlists
        };
      } catch (err) {
        console.warn('[Direct SC Engine] Artist profile fetch attempt failed:', err.message);
      }
      attempts++;
      this.rotateClientId();
    }
    return null;
  },

  async getPlaylist(playlistId) {
    if (!playlistId) return [];
    let attempts = 0;
    while (attempts < SC_CLIENT_IDS.length + 1) {
      try {
        const clientId = this.getClientId();
        const url = `https://api-v2.soundcloud.com/playlists/${playlistId}?client_id=${clientId}`;
        const res = await fetchWithTimeout(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        }, 5000);
        if (res.ok) {
          const data = await res.json();
          if (!data || !Array.isArray(data.tracks)) return [];

          const stubTrackIds = data.tracks
            .filter(t => t && t.id && !t.title)
            .map(t => String(t.id));

          const resolvedMap = new Map();
          if (stubTrackIds.length > 0) {
            for (let i = 0; i < stubTrackIds.length; i += 50) {
              const chunk = stubTrackIds.slice(i, i + 50);
              try {
                const batchUrl = `https://api-v2.soundcloud.com/tracks?ids=${chunk.join(',')}&client_id=${clientId}`;
                const batchRes = await fetchWithTimeout(batchUrl, {
                  headers: { 'User-Agent': 'Mozilla/5.0' }
                }, 5000);
                if (batchRes.ok) {
                  const fullItems = await batchRes.json();
                  if (Array.isArray(fullItems)) {
                    fullItems.forEach(item => {
                      if (item && item.id) resolvedMap.set(String(item.id), item);
                    });
                  }
                }
              } catch (e) {}
            }
          }

          const albumArtwork = data.artwork_url || (data.user && data.user.avatar_url) || '';
          const albumArtist = data.user?.username || data.user?.name || data.label_name || 'SoundCloud Artist';

          return data.tracks.map(rawTrack => {
            if (!rawTrack) return null;
            const track = (rawTrack.title ? rawTrack : resolvedMap.get(String(rawTrack.id))) || rawTrack;
            const durSec = Math.floor((track.duration || 0) / 1000);
            const min = Math.floor(durSec / 60);
            const sec = durSec % 60;
            return {
              id: String(track.id),
              title: track.title || track.display_title || 'Unknown Track',
              artist: track.user?.username || track.user?.name || track.label_name || albumArtist,
              artistId: String(track.user?.id || data.user?.id || ''),
              duration: `${min}:${String(sec).padStart(2, '0')}`,
              source: 'soundcloud',
              thumbnail: track.artwork_url || track.user?.avatar_url || albumArtwork,
              playbackCount: track.playback_count,
              playback_count: track.playback_count,
              track_authorization: track.track_authorization || '',
              media: track.media
            };
          }).filter(Boolean);
        }
      } catch (err) {
        console.warn('[Direct SC Engine] Playlist fetch attempt failed:', err.message);
      }
      attempts++;
      this.rotateClientId();
    }
    return [];
  },

  async getAlbums(query = 'album phonk trap hits', limit = 10) {
    // SoundCloud api-v2 blocks browser CORS in non-Electron web builds; skip cleanly to avoid console errors
    if (!isElectron && typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http')) {
      return [];
    }
    let attempts = 0;
    while (attempts < SC_CLIENT_IDS.length + 1) {
      try {
        const clientId = this.getClientId();
        const url = `https://api-v2.soundcloud.com/search/albums?q=${encodeURIComponent(query)}&client_id=${clientId}&limit=${limit}`;
        const res = await fetchWithTimeout(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        }, 5000);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.collection)) {
            return data.collection.map(pl => ({
              id: String(pl.id),
              name: pl.title || pl.name || 'Альбом',
              title: pl.title || pl.name || 'Альбом',
              author: pl.user?.username || pl.user?.name || 'SoundCloud Artist',
              artist: pl.user?.username || pl.user?.name || 'SoundCloud Artist',
              tracksCount: pl.track_count || pl.tracks?.length || 0,
              thumbnail: pl.artwork_url || (pl.tracks && pl.tracks[0]?.artwork_url) || pl.user?.avatar_url || ''
            }));
          }
        }
      } catch (err) {
        console.warn('[Direct SC Engine] Albums fetch failed:', err.message);
      }
      attempts++;
      this.rotateClientId();
    }
    return [];
  },

  async getFollowedArtistsTracks(artists = [], limitPerArtist = 4) {
    if (!Array.isArray(artists) || artists.length === 0) return [];
    const clientId = this.getClientId();
    const tracks = [];
    const sample = artists.slice(0, 8);

    await Promise.allSettled(sample.map(async (art) => {
      try {
        let numericId = /^\d+$/.test(String(art.id).trim()) ? String(art.id).trim() : null;
        if (!numericId && art.name) {
          const uRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(art.name)}&client_id=${clientId}&limit=1`, {
            headers: { 'User-Agent': 'Mozilla/5.0' }
          }, 4000);
          if (uRes.ok) {
            const uData = await uRes.json();
            if (uData?.collection?.[0]?.id) numericId = String(uData.collection[0].id);
          }
        }
        if (!numericId) return;

        const tRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericId}/tracks?client_id=${clientId}&limit=${limitPerArtist}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' }
        }, 4000);
        if (tRes.ok) {
          const tData = await tRes.json();
          if (tData && Array.isArray(tData.collection)) {
            tData.collection.forEach(track => {
              const durSec = Math.floor((track.duration || 0) / 1000);
              const min = Math.floor(durSec / 60);
              const sec = durSec % 60;
              tracks.push({
                id: String(track.id),
                title: track.title || 'Unknown Track',
                artist: track.user?.username || track.user?.name || art.name,
                artistId: numericId,
                duration: `${min}:${String(sec).padStart(2, '0')}`,
                source: 'soundcloud',
                thumbnail: track.artwork_url || track.user?.avatar_url || art.avatar || '',
                playbackCount: track.playback_count,
                playback_count: track.playback_count,
                created_at: track.created_at,
                isNewRelease: true,
                track_authorization: track.track_authorization || '',
                media: track.media
              });
            });
          }
        }
      } catch (e) {}
    }));

    tracks.sort((a, b) => {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return timeB - timeA;
    });

    return tracks;
  },

  _artistTracksCache: new Map(),

  async getRelatedTracks(trackId, limit = 16) {
    const cleanId = String(trackId || '').trim();
    if (!cleanId || !/^\d+$/.test(cleanId)) return [];

    const mapTrack = (track) => {
      const durSec = Math.floor((track.duration || 0) / 1000);
      const min = Math.floor(durSec / 60);
      const sec = durSec % 60;
      return {
        id: String(track.id),
        title: track.title || track.display_title || 'Unknown Track',
        artist: track.user?.username || track.user?.name || track.label_name || 'Unknown Artist',
        artistId: String(track.user?.id || ''),
        duration: `${min}:${String(sec).padStart(2, '0')}`,
        source: 'soundcloud',
        thumbnail: track.artwork_url || track.user?.avatar_url || '',
        playbackCount: track.playback_count,
        playback_count: track.playback_count,
        genre: track.genre || '',
        tagList: track.tag_list || '',
        track_authorization: track.track_authorization || '',
        media: track.media
      };
    };

    let attempts = 0;
    while (attempts < SC_CLIENT_IDS.length) {
      const clientId = this.getClientId();
      const url = `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(cleanId)}/related?client_id=${clientId}&limit=${limit}`;
      try {
        const res = await fetchWithTimeout(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        }, 5500);
        if (res.status === 401 || res.status === 429) {
          if (attempts === 0 && res.status === 401) {
            const freshId = await this.fetchBackendClientId();
            if (freshId) {
              this.clientId = freshId;
              attempts++;
              continue;
            }
          }
          this.rotateClientId();
          attempts++;
          continue;
        }
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.collection) && data.collection.length > 0) {
            return data.collection.filter(t => t && t.id && t.title).map(mapTrack);
          }
          return [];
        }
      } catch (err) {
        attempts++;
        this.rotateClientId();
      }
    }

    // Fallback to backend proxy if direct API is unreachable
    try {
      const bUrl = (typeof window !== 'undefined' && window.BACKEND_URL) || (typeof BACKEND_URL !== 'undefined' ? BACKEND_URL : null);
      if (bUrl) {
        const res = await fetchWithTimeout(`${bUrl}/search/related?trackId=${encodeURIComponent(cleanId)}`, {}, 5000);
        if (res.ok) {
          const data = await res.json();
          if (data && data.status === 'success' && Array.isArray(data.results)) {
            return data.results;
          }
        }
      }
    } catch (_) {}

    return [];
  },

  async getArtistTracks(artistIdOrName, limit = 15) {
    if (!artistIdOrName) return [];
    const cacheKey = `${String(artistIdOrName).trim().toLowerCase()}:${limit}`;
    const cached = this._artistTracksCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
      return cached.tracks;
    }

    const clientId = this.getClientId();
    try {
      let numericId = /^\d+$/.test(String(artistIdOrName).trim()) ? String(artistIdOrName).trim() : null;
      if (!numericId) {
        const uRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(artistIdOrName)}&client_id=${clientId}&limit=1`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        }, 4500);
        if (uRes.ok) {
          const uData = await uRes.json();
          if (uData?.collection?.[0]?.id) numericId = String(uData.collection[0].id);
        }
      }
      if (!numericId) return [];

      const res = await fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericId}/toptracks?client_id=${clientId}&limit=${limit}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
      }, 4500);
      let items = [];
      if (res.ok) {
        const data = await res.json();
        items = Array.isArray(data?.collection) ? data.collection : [];
      }
      if (items.length === 0) {
        const fallbackRes = await fetchWithTimeout(`https://api-v2.soundcloud.com/users/${numericId}/tracks?client_id=${clientId}&limit=${limit}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        }, 4500);
        if (fallbackRes.ok) {
          const d = await fallbackRes.json();
          items = Array.isArray(d?.collection) ? d.collection : [];
        }
      }

      const mapped = items.filter(t => t && t.id && t.title).map(track => {
        const durSec = Math.floor((track.duration || 0) / 1000);
        const min = Math.floor(durSec / 60);
        const sec = durSec % 60;
        return {
          id: String(track.id),
          title: track.title || 'Unknown Track',
          artist: track.user?.username || track.user?.name || String(artistIdOrName),
          artistId: String(track.user?.id || numericId),
          duration: `${min}:${String(sec).padStart(2, '0')}`,
          source: 'soundcloud',
          thumbnail: track.artwork_url || track.user?.avatar_url || '',
          playbackCount: track.playback_count,
          playback_count: track.playback_count,
          genre: track.genre || '',
          tagList: track.tag_list || '',
          track_authorization: track.track_authorization || '',
          media: track.media
        };
      });

      this._artistTracksCache.set(cacheKey, { at: Date.now(), tracks: mapped });
      return mapped;
    } catch (_) {
      return [];
    }
  }
};
window.DirectSoundCloudEngine = DirectSoundCloudEngine;


// ── Keep-Alive ping ──────────────────────────────────────────────────────────
// Pings the backend every 5 minutes so Render Free Tier never sleeps.
// Eliminates 30-90 second cold-start 502 errors after periods of inactivity.
(function startKeepAlivePing() {
  const PING_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes (well below Render 15 min idle threshold)
  const ping = () => {
    fetch(`${BACKEND_URL}/health`)
      .then(r => r.json())
      .then(d => {
        console.log(`[Keep-Alive] Server awake. Uptime: ${d.uptime}s`);
        if (d.clientId && window.DirectSoundCloudEngine && typeof window.DirectSoundCloudEngine.setClientId === 'function') {
          window.DirectSoundCloudEngine.setClientId(d.clientId);
        }
        if (d.status === 'ok') {
          const hasToken = Boolean((window.GP?.Social?.Auth?.getToken && window.GP.Social.Auth.getToken()) || localStorage.getItem('auth_token'));
          if (hasToken && window.GP?.Social?.Auth?.isAuthSynced && !window.GP.Social.Auth.isAuthSynced()) {
            window.GP.Social.Auth.refreshAuthSession?.({ silent: true });
          }
          if (hasToken && window.GP?.Social?.Socket?.connectWS) {
            window.GP.Social.Socket.connectWS({ force: false });
          }
        }
      })
      .catch(e => console.warn('[Keep-Alive] Ping failed:', e.message));

    if (window.DirectSoundCloudEngine && typeof window.DirectSoundCloudEngine.fetchBackendClientId === 'function') {
      window.DirectSoundCloudEngine.fetchBackendClientId();
    }
  };
  ping(); // immediate ping on app launch
  setInterval(ping, PING_INTERVAL_MS);
})();

// Default Base64-encoded SVG avatars to prevent HTML template quote clash
const DEFAULT_AVATAR_54 = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="54" height="54" viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#333"/><path d="M27 24a6 6 0 1 0 0-12 6 6 0 0 0 0 12zm0 4c-8 0-11 5-11 9v2h22v-2c0-4-3-9-11-9z" fill="#666"/></svg>');
const DEFAULT_AVATAR_90 = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90" viewBox="0 0 90 90"><circle cx="45" cy="45" r="43" fill="#333"/><path d="M45 40a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0 8c-14 0-20 8-20 16v3h40v-3c0-8-6-16-20-16z" fill="#666"/></svg>');
const DEFAULT_AVATAR_100 = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#333"/><path d="M50 44a12 12 0 1 0 0-24 12 12 0 0 0 0 24zm0 8c-16 0-22 10-22 18v4h44v-4c0-8-6-18-22-18z" fill="#666"/></svg>');

// DOM Elements
const homeButton = document.getElementById('home-button');
const historyButton = document.getElementById('history-button');
const playlistsButton = document.getElementById('playlists-button');
const studioButton = document.getElementById('studio-button');
const statsButton = document.getElementById('stats-button');
const settingsButton = document.getElementById('settings-button');
const profileButton = document.getElementById('profile-button');
const profileDropdown = document.getElementById('profile-dropdown');
const profilesList = document.getElementById('profiles-list');
const createProfileBtn = document.getElementById('create-profile-btn');
const activeProfileName = document.getElementById('active-profile-name');
const shuffleButton = document.getElementById('shuffle-button');
const repeatButton = document.getElementById('repeat-button');
const playerLikeBtn = document.getElementById('player-like-btn');

const profileModal = document.getElementById('profile-modal');
const newProfileInput = document.getElementById('new-profile-input');
const cancelProfileBtn = document.getElementById('cancel-profile-btn');
const saveProfileBtn = document.getElementById('save-profile-btn');

const playlistModal = document.getElementById('playlist-modal');
const newPlaylistInput = document.getElementById('new-playlist-input');
const cancelPlaylistBtn = document.getElementById('cancel-playlist-btn');
const savePlaylistBtn = document.getElementById('save-playlist-btn');

const playlistMenu = document.getElementById('playlist-menu');
const playlistMenuList = document.getElementById('playlist-menu-list');
const searchHistoryDropdown = document.getElementById('search-history-dropdown');

// --- Search Functionality & Pagination (Extracted to js/views/search-view.js) ---

// --- Track Card Component (Extracted to js/components/track-card.js) ---
function getProfilePlayStats() {
  const scoped = localStorage.getItem(getStorageKey('stats_counts'));
  const legacy = !currentUser && currentProfile === 'Default' ? localStorage.getItem('gp_stats_counts') : null;
  try {
    return JSON.parse(scoped || legacy || '{}');
  } catch (err) {
    console.warn('[Stats] Ignoring invalid local play statistics:', err.message);
    return {};
  }
}

let splashSafetyTimer = null;

function updateSplashStatus(statusText, progressPct = 50) {
  const statusEl = document.getElementById('splash-status');
  const progressEl = document.getElementById('splash-progress');
  if (statusEl) statusEl.textContent = statusText;
  if (progressEl) progressEl.style.width = `${progressPct}%`;
}

function hideSplashScreen() {
  if (splashSafetyTimer) {
    clearTimeout(splashSafetyTimer);
    splashSafetyTimer = null;
  }
  const splashEl = document.getElementById('app-splash-screen');
  if (splashEl && !splashEl.classList.contains('fade-out')) {
    updateSplashStatus('Готово!', 100);
    setTimeout(() => {
      splashEl.classList.add('fade-out');
      setTimeout(() => {
        splashEl.style.display = 'none';
      }, 600);
    }, 300);
  }
}

function initSplashScreen() {
  const splashEl = document.getElementById('app-splash-screen');
  if (!splashEl) return;

  // Emergency Safety Timeout (10 seconds max)
  splashSafetyTimer = setTimeout(() => {
    if (splashEl && !splashEl.classList.contains('fade-out')) {
      console.warn('[Splash Screen] Emergency safety timeout (10s). Forcing app entry.');
      splashEl.classList.add('fade-out');
      setTimeout(() => splashEl.style.display = 'none', 600);
      showToastNotification('Автономный режим активен', 'info', 'Плеер');
    }
  }, 10000);
}

// --- Toast Notifications & Confirm Dialogs (Extracted to js/components/notifications.js) ---

// 4. Listeners
searchButton.addEventListener('click', performSearch);
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') performSearch();
});

// Search source states are managed dynamically inside showSearchHistory dropdown

// Local Storage Manager Helper functions
function getStorageOwnerSuffix() {
  if (currentUser) {
    const accountId = currentUser.id || currentUser._id || currentUser.username;
    return `account_${String(accountId || 'unknown').replace(/[^a-z0-9_-]/gi, '_')}`;
  }
  return currentProfile || 'Default';
}
window.getStorageOwnerSuffix = getStorageOwnerSuffix;
window.getProfilePlayStats = getProfilePlayStats;
// window.getFollowedArtists and window.getSearchHistory are managed by js/views/artist-view.js and js/views/search-view.js

function getStorageKey(key) {
  return `gp_${key}_${getStorageOwnerSuffix()}`;
}

// --- Follow Artist System (Extracted to js/views/artist-view.js) ---

// --- Home Recommendation Engine & Cache (Extracted to js/views/home-view.js) ---


// --- Library, Favorites & History (Extracted to js/views/library-view.js) ---

// --- Playlists View & Controllers (Extracted to js/views/playlists-view.js) ---

profileButton.addEventListener('click', () => {
  renderProfilesDropdown();
  profileDropdown.classList.toggle('hidden');
});

createProfileBtn.addEventListener('click', () => {
  profileDropdown.classList.add('hidden');
  if (currentUser) {
    handleLogout();
  } else {
    openAuthModal();
  }
});

// Profile Modal Actions
cancelProfileBtn.addEventListener('click', () => {
  profileModal.classList.add('hidden');
  newProfileInput.value = '';
});

saveProfileBtn.addEventListener('click', () => {
  createUserProfile(newProfileInput.value);
  profileModal.classList.add('hidden');
  newProfileInput.value = '';
});

newProfileInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    createUserProfile(newProfileInput.value);
    profileModal.classList.add('hidden');
    newProfileInput.value = '';
  }
});


// Document outside clicks to close dropdowns, search history, and profile dropdowns
document.addEventListener('click', (e) => {
  if (!e.target.closest('.playlist-add-btn') && !e.target.closest('#playlist-menu')) {
    playlistMenu.classList.add('hidden');
  }
  if (!e.target.closest('#profile-button') && !e.target.closest('#profile-dropdown')) {
    profileDropdown.classList.add('hidden');
  }
  if (!e.target.closest('#search-input') && !e.target.closest('#search-history-dropdown')) {
    searchHistoryDropdown.classList.add('hidden');
  }
});

// Navigation Click Event Listeners
homeButton.addEventListener('click', () => { updateActiveTab('home'); loadHomeView(); });
favoritesButton.addEventListener('click', () => { updateActiveTab('library'); loadFavorites(currentLibrarySubTab); });
historyButton.addEventListener('click', () => { updateActiveTab('history'); loadHistoryView(); });
playlistsButton.addEventListener('click', () => { updateActiveTab('playlists'); loadPlaylistsView(); });
settingsButton.addEventListener('click', () => { updateActiveTab('settings'); loadSettingsView(); });
if (studioButton) {
  studioButton.addEventListener('click', () => { updateActiveTab('studio'); loadStudioView('visual'); });
}
if (statsButton) {
  statsButton.addEventListener('click', () => { updateActiveTab('stats'); loadStatsView(); });
}

document.querySelectorAll('.mobile-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.mobileView;
    updateActiveTab(view);
    if (view === 'home') loadHomeView();
    if (view === 'library') loadFavorites(currentLibrarySubTab);
    if (view === 'playlists') loadPlaylistsView();
    if (view === 'studio') loadStudioView('visual');
    if (view === 'stats') loadStatsView();
    if (view === 'settings') loadSettingsView();
  });
});

// Hardware back button support for Android (Capacitor)
if (typeof window !== 'undefined' && window.Capacitor?.Plugins?.App) {
  window.Capacitor.Plugins.App.addListener('backButton', () => {
    const playerBar = document.querySelector('.player-bar');
    if (playerBar && playerBar.classList.contains('mobile-fullscreen')) {
      playerBar.classList.remove('mobile-fullscreen');
      document.body.classList.remove('mobile-fullscreen-active');
      return;
    }
    const friendPanel = document.getElementById('friend-activity-panel');
    if (friendPanel && !friendPanel.classList.contains('hidden')) {
      friendPanel.classList.add('hidden');
      return;
    }
    const lyricsOverlay = document.getElementById('lyrics-overlay');
    if (lyricsOverlay && !lyricsOverlay.classList.contains('hidden')) {
      lyricsOverlay.classList.add('hidden');
      return;
    }
    if (window.GP?.NavigationHistory?.canGoBack?.()) {
      window.GP.NavigationHistory.goBack();
    }
  });
}

// Search input focus/input listeners for autocomplete dropdown
searchInput.addEventListener('focus', showSearchHistory);
searchInput.addEventListener('input', () => {
  if (searchInput.value.trim() === '') {
    showSearchHistory();
  } else {
    searchHistoryDropdown.classList.add('hidden');
  }
});

// --- Home View & Rail Components (Extracted to js/views/home-view.js) ---

// --- Artist Profile & Discography Views (Extracted to js/views/artist-view.js) ---
// --- Search History & Autocomplete Dropdown (Extracted to js/views/search-view.js) ---

// --- Step 3 Settings & Themes Controller (Extracted to js/views/settings-view.js) ---

// Startup Initialization
(async () => {
  initSplashScreen();
  updateSplashStatus('Инициализация интерфейса...', 20);
  try {
    updateSplashStatus('Проверка подключения к серверам...', 45);
    await initApiFailover();
  } catch (e) {
    console.warn('[Startup API Failover Error]:', e.message);
  }
  updateSplashStatus('Загрузка профилей и настроек...', 70);
  loadProfiles();
  initAuth();
  initEditProfileEventListeners();
  updateSplashStatus('Загрузка рекомендаций...', 85);
  await loadHomeView();
  hideSplashScreen();
  window.dispatchEvent(new CustomEvent('gp:app-ready'));
})();

// Apply Saved Theme on Startup
const savedTheme = localStorage.getItem('gp_theme') || 'theme-dark-glass';
applyTheme(savedTheme);

// Apply Saved Mobile Player Style on Startup ('minimal' | 'classic')
const savedMobileStyle = localStorage.getItem('gp_mobile_player_style') || 'minimal';
document.body.classList.toggle('mobile-style-classic', savedMobileStyle === 'classic');
document.body.classList.toggle('mobile-style-minimal', savedMobileStyle !== 'classic');

// Battery & Background Optimization Listener
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    document.body.classList.add('app-backgrounded');
    if (window.GP && window.GP.Visualizer && typeof window.GP.Visualizer.stopVisualizer === 'function') {
      window.GP.Visualizer.stopVisualizer();
    } else if (typeof window.stopVisualizer === 'function') {
      window.stopVisualizer();
    }
  } else {
    document.body.classList.remove('app-backgrounded');
    if (typeof audioPlayer !== 'undefined' && !audioPlayer.paused) {
      if (window.GP && window.GP.Visualizer && typeof window.GP.Visualizer.startVisualizer === 'function') {
        window.GP.Visualizer.startVisualizer();
      } else if (typeof window.startVisualizer === 'function') {
        window.startVisualizer();
      }
    }
  }
});

// Apply Saved Background Media (Image / GIF / Video) & Opacity on Startup
const savedBgImage = localStorage.getItem('gp_bg_image');
const savedBgIsVideo = localStorage.getItem('gp_bg_is_video') === 'true';
if (savedBgImage) {
  applyBackgroundImage(savedBgImage, savedBgIsVideo);
}
const savedBgOpacity = localStorage.getItem('gp_bg_image_opacity') || '0';
document.documentElement.style.setProperty('--bg-image-opacity', parseFloat(savedBgOpacity) / 100);

// Apply Saved Independent Mini-Player Background Image on Startup
const savedMiniBgImage = localStorage.getItem('gp_mini_bg_image');
if (savedMiniBgImage && window.GP?.Theme?.applyMiniBackgroundImage) {
  window.GP.Theme.applyMiniBackgroundImage(savedMiniBgImage);
}

// Apply Saved Capsule Background Image on Startup
const savedCapsuleBgImage = localStorage.getItem('gp_capsule_bg_image');
if (savedCapsuleBgImage && window.GP?.Theme?.applyCapsuleBackgroundImage) {
  window.GP.Theme.applyCapsuleBackgroundImage(savedCapsuleBgImage);
}

// Apply Saved Volume on Startup
const savedVolume = localStorage.getItem('gp_volume');
if (savedVolume !== null) {
  audioPlayer.volume = parseFloat(savedVolume);
  volumeSlider.value = Math.round(parseFloat(savedVolume) * 100);
} else {
  audioPlayer.volume = 0.8;
  volumeSlider.value = 80;
}
if (volumeSlider && volumeSlider.style && typeof volumeSlider.style.setProperty === 'function') {
  volumeSlider.style.setProperty('--range-progress', `${volumeSlider.value}%`);
}

// Auto-Updater UI bindings
const updateBanner = document.getElementById('update-banner');
const bannerLoader = document.getElementById('banner-loader');
const updateBannerText = document.getElementById('update-banner-text');
const updateDownloadBtn = document.getElementById('update-download-btn');
const updateInstallBtn = document.getElementById('update-install-btn');
const updateCloseBtn = document.getElementById('update-close-btn');
const updateProgressBar = document.getElementById('update-progress-bar');
const updateManualBtn = document.getElementById('update-manual-btn');

let currentUpdateInfo = null;

if (isElectron && window.electronAPI && window.electronAPI.onUpdateStatus) {
  window.electronAPI.onUpdateStatus((status, payload) => {
    console.log(`[Auto-Updater] Status changed: ${status}`, payload);
    if (status === 'checking') {
      // Quiet background check
    } else if (status === 'available') {
      currentUpdateInfo = payload;
      const verText = typeof payload === 'object' ? payload.version : payload;
      if (updateBannerText) updateBannerText.textContent = `Доступна новая версия GlassPlayer: v${verText}!`;
      if (updateDownloadBtn) {
        updateDownloadBtn.classList.remove('hidden');
        updateDownloadBtn.textContent = 'Скачать';
        updateDownloadBtn.disabled = false;
      }
      if (updateInstallBtn) updateInstallBtn.classList.add('hidden');
      if (updateManualBtn) updateManualBtn.classList.add('hidden');
      if (bannerLoader) bannerLoader.classList.add('hidden');
      if (updateProgressBar) updateProgressBar.style.width = '0%';
      if (updateBanner) updateBanner.classList.remove('hidden');
    } else if (status === 'not-available') {
      showToastNotification('У вас установлена самая актуальная версия GlassPlayer.', 'success', 'Обновления');
    } else if (status === 'error') {
      console.error('[Auto-Updater Error]:', payload);
      showToastNotification(`Ошибка автообновления: ${payload || 'Сервер недоступен'}`, 'error', 'Обновления');
      if (updateBannerText) updateBannerText.textContent = `Ошибка обновления: ${payload || 'Сервер недоступен'}`;
      if (bannerLoader) bannerLoader.classList.add('hidden');
      if (updateDownloadBtn) updateDownloadBtn.classList.add('hidden');
      if (updateInstallBtn) updateInstallBtn.classList.add('hidden');
      if (updateManualBtn) {
        updateManualBtn.classList.remove('hidden');
        updateManualBtn.href = 'https://github.com/xivmcm/music-desktop/releases/latest';
      }
      if (updateBanner) updateBanner.classList.remove('hidden');
    }
  });

  window.electronAPI.onUpdateProgress((percent) => {
    const rounded = Math.round(percent);
    const ver = currentUpdateInfo?.version ? ` v${currentUpdateInfo.version}` : '';
    if (updateBannerText) updateBannerText.textContent = `Загрузка обновления${ver}: ${rounded}%`;
    if (updateDownloadBtn) updateDownloadBtn.classList.add('hidden');
    if (updateInstallBtn) updateInstallBtn.classList.add('hidden');
    if (updateManualBtn) updateManualBtn.classList.add('hidden');
    if (bannerLoader) bannerLoader.classList.remove('hidden');
    if (updateProgressBar) updateProgressBar.style.width = `${rounded}%`;
    if (updateBanner) updateBanner.classList.remove('hidden');
  });

  window.electronAPI.onUpdateReady((updateData) => {
    const info = updateData || currentUpdateInfo;
    const ver = info?.version ? ` v${info.version}` : '';
    if (updateBannerText) updateBannerText.textContent = `Обновление${ver} готово к установке!`;
    if (updateDownloadBtn) updateDownloadBtn.classList.add('hidden');
    if (updateInstallBtn) {
      updateInstallBtn.classList.remove('hidden');
      updateInstallBtn.textContent = 'Установить';
      updateInstallBtn.disabled = false;
    }
    if (updateManualBtn) updateManualBtn.classList.add('hidden');
    if (bannerLoader) bannerLoader.classList.add('hidden');
    if (updateProgressBar) updateProgressBar.style.width = '100%';
    if (updateBanner) updateBanner.classList.remove('hidden');
  });

  if (updateDownloadBtn) {
    updateDownloadBtn.addEventListener('click', () => {
      updateDownloadBtn.classList.add('hidden');
      if (bannerLoader) bannerLoader.classList.remove('hidden');
      const ver = currentUpdateInfo?.version ? ` v${currentUpdateInfo.version}` : '';
      if (updateBannerText) updateBannerText.textContent = `Подготовка загрузки${ver}...`;
      const downloadUrl = currentUpdateInfo?.downloadUrl || null;
      window.electronAPI.downloadUpdate(downloadUrl);
    });
  }

  if (updateInstallBtn) {
    updateInstallBtn.addEventListener('click', () => {
      updateInstallBtn.disabled = true;
      updateInstallBtn.textContent = 'Установка...';
      const ver = currentUpdateInfo?.version ? ` до v${currentUpdateInfo.version}` : '';
      if (updateBannerText) updateBannerText.textContent = `Применение обновления${ver}...`;
      if (bannerLoader) bannerLoader.classList.remove('hidden');
      setTimeout(() => {
        window.electronAPI.installUpdate();
      }, 300);
    });
  }

  if (updateCloseBtn) {
    updateCloseBtn.addEventListener('click', () => {
      if (updateBanner) updateBanner.classList.add('hidden');
    });
  }
}

// === RELEASE 1.1.0 GLOBAL UPDATES ===

// --- Discord RPC Client ---
let rpcInterval = null;

function sendDiscordPresence() {
  if (!isElectron || !window.electronAPI || !window.electronAPI.updatePresence) return;

  const isRpcEnabled = typeof localStorage !== 'undefined' ? localStorage.getItem('gp_discord_rpc_enabled') !== 'false' : true;
  if (!isRpcEnabled) {
    window.electronAPI.updatePresence({ isCleared: true });
    return;
  }

  const track = window.activePlayingTrack || playlist[currentTrackIndex];
  if (!track) {
    window.electronAPI.updatePresence({
      title: 'Not Playing',
      artist: 'Выберите трек для воспроизведения',
      isPaused: true
    });
    return;
  }

  const isPaused = audioPlayer.paused;
  const position = audioPlayer.currentTime;
  const duration = currentTrackDuration || audioPlayer.duration || 0;

  window.electronAPI.updatePresence({
    title: track.title || 'Not Playing',
    artist: track.artist || 'GlassPlayer',
    isPaused: isPaused,
    position: position,
    duration: duration,
    artwork_url: track.thumbnail || null,
    permalink_url: track.permalink_url || track.url || null
  });
}

function startPresenceInterval() {
  if (rpcInterval) clearInterval(rpcInterval);
  rpcInterval = setInterval(() => {
    if (!audioPlayer.paused) {
      sendDiscordPresence();
    }
  }, 3000);
}

// --- Mini-Player Window Mode listener (2-phase zero-flash transition) ---
let windowModeEnterTimer = null;
function applyMiniPlayerClassState(active) {
  const isMini = Boolean(active);
  document.body.classList.toggle('mini-player-active', isMini);
  document.documentElement.classList.toggle('mini-player-active', isMini);
  if (isMini && window.GP?.ExpandedPlayer?.close) {
    window.GP.ExpandedPlayer.close({ silent: true });
  }
  if (typeof resizeCanvas === 'function') resizeCanvas();
}

if (isElectron && window.electronAPI && window.electronAPI.onMiniPlayerToggled) {
  window.electronAPI.onMiniPlayerToggled((active) => {
    applyMiniPlayerClassState(active);
  });
}

if (isElectron && window.electronAPI && window.electronAPI.onMiniPlayerPhase) {
  window.electronAPI.onMiniPlayerPhase((payload) => {
    const { phase, targetMini, token } = payload || {};
    if (phase === 'exiting') {
      document.body.classList.remove('window-mode-entering');
      document.body.classList.add('window-mode-exiting');
    } else if (phase === 'swap') {
      document.body.classList.remove('window-mode-entering', 'window-mode-exiting');
      applyMiniPlayerClassState(targetMini);
      void document.body.offsetHeight;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (window.electronAPI?.notifyMiniPlayerPhaseAck) {
            window.electronAPI.notifyMiniPlayerPhaseAck(token);
          }
        });
      });
    } else if (phase === 'entering') {
      if (windowModeEnterTimer) clearTimeout(windowModeEnterTimer);
      document.body.classList.remove('window-mode-entering', 'window-mode-exiting');
      void document.body.offsetHeight;
      document.body.classList.add('window-mode-entering');
      windowModeEnterTimer = setTimeout(() => {
        document.body.classList.remove('window-mode-entering');
        windowModeEnterTimer = null;
      }, 280);
    }
  });
}

if (isElectron && window.electronAPI && window.electronAPI.onWindowReveal) {
  let windowRevealTimer = null;
  window.electronAPI.onWindowReveal((payload) => {
    const phase = payload?.phase || 'entering';
    if (windowRevealTimer) clearTimeout(windowRevealTimer);
    if (phase === 'exiting') {
      document.body.classList.remove('window-mode-entering');
      document.body.classList.add('window-mode-exiting');
      windowRevealTimer = setTimeout(() => {
        document.body.classList.remove('window-mode-exiting');
        windowRevealTimer = null;
      }, 240);
    } else {
      document.body.classList.remove('window-mode-exiting', 'window-mode-entering');
      void document.body.offsetHeight;
      document.body.classList.add('window-mode-entering');
      windowRevealTimer = setTimeout(() => {
        document.body.classList.remove('window-mode-entering');
        windowRevealTimer = null;
      }, 280);
    }
  });
}

// --- Window Maximized Status listener ---
if (isElectron && window.electronAPI && window.electronAPI.onWindowMaximizedStatus) {
  window.electronAPI.onWindowMaximizedStatus((maximized) => {
    if (maximized) {
      document.body.classList.add('window-maximized');
    } else {
      document.body.classList.remove('window-maximized');
    }
  });
}


// --- Startup Initializations ---
if (localStorage.getItem('gp_visualizer') === 'true') {
  initAudioEffects();
  startVisualizer();
}

if (localStorage.getItem('gp_dynamic_cover') === 'true') {
  applyDynamicCoverColor();
}

function updateActiveTab(viewName) {
  // Clear home carousel timer if switching away from home
  if (viewName !== 'home') {
    if (window.GP?.Views?.Home?.stopCarouselTimer) {
      window.GP.Views.Home.stopCarouselTimer();
    } else if (typeof window.stopCarouselTimer === 'function') {
      window.stopCarouselTimer();
    }
  }

  // Hide user search results if we switch away from search view
  const usersContainer = document.getElementById('users-search-results');
  if (usersContainer && viewName !== 'search') {
    usersContainer.classList.add('hidden');
  }

  const tabButtons = {
    'home': homeButton || document.getElementById('home-button'),
    'library': favoritesButton || document.getElementById('favorites-button'),
    'history': historyButton || document.getElementById('history-button'),
    'playlists': playlistsButton || document.getElementById('playlists-button'),
    'studio': studioButton || document.getElementById('studio-button'),
    'stats': statsButton || document.getElementById('stats-button'),
    'settings': settingsButton || document.getElementById('settings-button')
  };

  Object.entries(tabButtons).forEach(([name, btn]) => {
    if (btn) {
      if (name === viewName) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  });

  document.querySelectorAll('.mobile-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mobileView === viewName);
  });

  // If view is not home, reset genre chip active variables and styles
  if (viewName !== 'home') {
    activeGenreChip = null;
    const activeChips = document.querySelectorAll('.genre-chip-btn');
    activeChips.forEach(chip => chip.classList.remove('active'));
  }

  // Trigger smooth fade-in
  if (tracksContainer) {
    tracksContainer.classList.remove('fade-in');
    void tracksContainer.offsetWidth; // Force reflow
    tracksContainer.classList.add('fade-in');
  }
}
window.updateActiveTab = updateActiveTab;

// --- Collaborative & Friend Playlists (Extracted to js/views/playlists-view.js) ---

// Left Sliding Sidebar Events & Animations (GPU-accelerated)
(function() {
  const sidebar = document.getElementById('sidebar');
  const sidebarTrigger = document.getElementById('sidebar-trigger');

  if (sidebar && sidebarTrigger) {
    let hideTimeout;
    let showFrame;

    const showSidebar = () => {
      clearTimeout(hideTimeout);
      cancelAnimationFrame(showFrame);
      showFrame = requestAnimationFrame(() => {
        sidebar.classList.add('open');
        sidebarTrigger.classList.add('open');
      });
    };

    const hideSidebar = () => {
      clearTimeout(hideTimeout);
      cancelAnimationFrame(showFrame);
      hideTimeout = setTimeout(() => {
        sidebar.classList.remove('open');
        sidebarTrigger.classList.remove('open');
      }, 190);
    };

    sidebarTrigger.addEventListener('mouseenter', showSidebar);
    sidebar.addEventListener('mouseenter', showSidebar);

    sidebarTrigger.addEventListener('mouseleave', (e) => {
      if (e.relatedTarget !== sidebar && !sidebar.contains(e.relatedTarget)) {
        hideSidebar();
      }
    });

    sidebar.addEventListener('mouseleave', (e) => {
      if (e.relatedTarget !== sidebarTrigger && !sidebarTrigger.contains(e.relatedTarget)) {
        hideSidebar();
      }
    });

    // Close sidebar after clicking navigation buttons
    const sidebarButtons = sidebar.querySelectorAll('.sidebar-btn');
    sidebarButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        sidebar.classList.remove('open');
        sidebarTrigger.classList.remove('open');
      });
    });
  }
})();

// --- Carousel Banner & Spotify/SoundCloud Dynamic Views (Extracted to js/views/home-view.js) ---

// ── RELEASE 1.16.5: Hotfix Engine Additions ───────────────────────────────

// 1. Shared HLS/fMP4-aware Audio Fetcher & Studio Remix Track Download Engine
function parseHlsPlaylistClient(playlistText, baseUrl) {
  const lines = String(playlistText || '').split(/\r?\n/).map(l => l.trim());
  const isMaster = lines.some(l => l.startsWith('#EXT-X-STREAM-INF'));
  if (isMaster) {
    const variants = [];
    let pendingBandwidth = 0;
    for (const line of lines) {
      if (line.startsWith('#EXT-X-STREAM-INF')) {
        const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
        pendingBandwidth = bwMatch ? parseInt(bwMatch[1], 10) : 0;
      } else if (line && !line.startsWith('#')) {
        variants.push({ url: new URL(line, baseUrl).toString(), bandwidth: pendingBandwidth });
        pendingBandwidth = 0;
      }
    }
    variants.sort((a, b) => b.bandwidth - a.bandwidth);
    return { isMaster: true, variants, initUrl: null, segmentUrls: [] };
  }

  let initUrl = null;
  const segmentUrls = [];
  for (const line of lines) {
    if (line.startsWith('#EXT-X-MAP:')) {
      const m = line.match(/URI=(?:"([^"]+)"|([^,\s]+))/i);
      const rawUri = m ? (m[1] || m[2] || '').trim() : '';
      if (rawUri) initUrl = new URL(rawUri, baseUrl).toString();
    } else if (line && !line.startsWith('#')) {
      segmentUrls.push(new URL(line, baseUrl).toString());
    }
  }
  return { isMaster: false, variants: [], initUrl, segmentUrls };
}

function detectClientAudioFormat(bytes, fallbackContentType = '') {
  if (bytes && bytes.length >= 12) {
    const b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3];
    const f4 = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (f4 === 'ftyp' || f4 === 'moov' || f4 === 'moof' || f4 === 'styp') {
      return { mimeType: 'audio/mp4', ext: 'm4a' };
    }
    if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) {
      return { mimeType: 'audio/wav', ext: 'wav' };
    }
    if (b0 === 0x4F && b1 === 0x67 && b2 === 0x67 && b3 === 0x53) {
      return { mimeType: 'audio/ogg', ext: 'ogg' };
    }
    if (b0 === 0x66 && b1 === 0x4C && b2 === 0x61 && b3 === 0x43) {
      return { mimeType: 'audio/flac', ext: 'flac' };
    }
    if (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) {
      return { mimeType: 'audio/mpeg', ext: 'mp3' };
    }
    if (b0 === 0xFF && (b1 & 0xE0) === 0xE0) {
      return (b1 & 0x06) === 0x00
        ? { mimeType: 'audio/aac', ext: 'aac' }
        : { mimeType: 'audio/mpeg', ext: 'mp3' };
    }
  }
  const ct = String(fallbackContentType || '').toLowerCase();
  if (ct.includes('mp4') || ct.includes('m4a')) return { mimeType: 'audio/mp4', ext: 'm4a' };
  if (ct.includes('aac')) return { mimeType: 'audio/aac', ext: 'aac' };
  if (ct.includes('ogg')) return { mimeType: 'audio/ogg', ext: 'ogg' };
  if (ct.includes('wav')) return { mimeType: 'audio/wav', ext: 'wav' };
  if (ct.includes('flac')) return { mimeType: 'audio/flac', ext: 'flac' };
  return { mimeType: 'audio/mpeg', ext: 'mp3' };
}

let legacyMainHlsBroken = false;

function isHeadlessFmp4(bytes) {
  if (!bytes || bytes.length < 8) return false;
  const f4 = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  return f4 === 'moof' || f4 === 'styp' || f4 === 'sidx';
}

function isValidDecodableAudioHeader(bytes) {
  if (!bytes || bytes.length < 12) return false;
  if (isHeadlessFmp4(bytes)) return false;
  const b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3];
  const f0 = String.fromCharCode(b0, b1, b2, b3);
  const f4 = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (f4 === 'ftyp' || f4 === 'moov') return true;
  if (f0 === 'RIFF' && String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WAVE') return true;
  if (f0 === 'OggS' || f0 === 'fLaC') return true;
  if (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) return true; // ID3
  if (b0 === 0x47 && bytes.length >= 189 && bytes[188] === 0x47) return false; // Raw MPEG-TS
  if (bytes.length >= 7 && String.fromCharCode(...bytes.subarray(0, 7)) === '#EXTM3U') return false;
  if (b0 === 0xFF && (b1 & 0xE0) === 0xE0) return true; // MP3 / ADTS AAC sync
  return true;
}

async function fetchBinaryWithFallbackClient(url) {
  try {
    const res = await fetch(url);
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
  } catch (_) {}
  if (window.electronAPI && typeof window.electronAPI.aiAsrFetchAudio === 'function') {
    const res = await window.electronAPI.aiAsrFetchAudio({ url });
    if (res && res.ok && res.data) {
      return res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data);
    }
    throw new Error(res?.error || 'Не удалось загрузить сегмент аудио');
  }
  throw new Error('Не удалось загрузить сегмент аудио');
}

async function fetchHlsAudioClient(url, depth = 0) {
  let text = '';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    text = await res.text();
  } catch (err) {
    if (window.electronAPI && typeof window.electronAPI.aiAsrFetchAudio === 'function') {
      throw err;
    }
    throw err;
  }
  const parsed = parseHlsPlaylistClient(text, url);
  if (parsed.isMaster) {
    if (!parsed.variants.length || depth >= 2) throw new Error('Пустой HLS master-плейлист');
    return fetchHlsAudioClient(parsed.variants[0].url, depth + 1);
  }
  if (!parsed.segmentUrls.length) throw new Error('Пустой HLS-плейлист');

  const chunks = [];
  if (parsed.initUrl) {
    chunks.push(await fetchBinaryWithFallbackClient(parsed.initUrl));
  }

  const segResults = new Array(parsed.segmentUrls.length);
  const concurrency = 6;
  let nextIdx = 0;
  const worker = async () => {
    while (nextIdx < parsed.segmentUrls.length) {
      const idx = nextIdx++;
      segResults[idx] = await fetchBinaryWithFallbackClient(parsed.segmentUrls[idx]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, parsed.segmentUrls.length) }, worker));
  chunks.push(...segResults);

  const totalLen = chunks.reduce((s, c) => s + c.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.byteLength;
  }
  const fmt = detectClientAudioFormat(merged, parsed.initUrl ? 'audio/mp4' : 'audio/mpeg');
  return {
    arrayBuffer: merged.buffer,
    mimeType: fmt.mimeType,
    ext: fmt.ext,
    isHls: true,
    isFmp4: Boolean(parsed.initUrl),
    segmentCount: segResults.length
  };
}

async function fetchTrackAudioBuffer(track, onStage) {
  if (!track) throw new Error('Трек не выбран');
  if (typeof onStage === 'function') onStage('Загрузка аудиопотока...');

  if (track.blobUrl || track.source === 'local') {
    const localUrl = track.blobUrl || track.streamUrl;
    const res = await fetch(localUrl);
    if (!res.ok) throw new Error(`Ошибка чтения локального файла (HTTP ${res.status})`);
    const ab = await res.arrayBuffer();
    const fmt = detectClientAudioFormat(new Uint8Array(ab.slice(0, 16)), res.headers.get('content-type') || '');
    return { arrayBuffer: ab, mimeType: fmt.mimeType, ext: fmt.ext, isHls: false };
  }

  const proxyUrl = typeof getAudioStreamUrl === 'function' ? getAudioStreamUrl(track) : '';
  let targetUrl = '';

  const scEngine = window.DirectSoundCloudEngine || window.GP?.DirectSoundCloudEngine;
  if (track.source === 'soundcloud' && scEngine && typeof scEngine.resolveStreamUrl === 'function') {
    try {
      targetUrl = await scEngine.resolveStreamUrl(track);
    } catch (_) {}
  }

  if (!targetUrl && proxyUrl) {
    try {
      const directRes = await fetchWithTimeout(`${proxyUrl}&direct=true`, {}, 8000);
      if (directRes.ok) {
        const directData = await directRes.json();
        if (directData && directData.status === 'success' && directData.directUrl) {
          targetUrl = directData.directUrl;
        }
      }
    } catch (_) {}
  }

  if (!targetUrl) targetUrl = proxyUrl;
  if (!targetUrl) throw new Error('Не удалось получить URL аудиопотока');

  const fetchOne = async (url) => {
    const looksLikeHls = url.includes('.m3u8') || url.includes('/hls');
    if (looksLikeHls && legacyMainHlsBroken) {
      return await fetchHlsAudioClient(url);
    }

    if (window.electronAPI && typeof window.electronAPI.aiAsrFetchAudio === 'function') {
      const res = await window.electronAPI.aiAsrFetchAudio({ url });
      if (!res || !res.ok || !res.data) {
        throw new Error(res?.error || 'Не удалось скачать аудиопоток');
      }
      const bytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data);
      const isLegacyHlsResponse = Boolean(res.isHls) && (
        isHeadlessFmp4(bytes) ||
        !isValidDecodableAudioHeader(bytes) ||
        (res.isFmp4 === undefined && res.mimeType === undefined)
      );
      if (isLegacyHlsResponse) {
        legacyMainHlsBroken = true;
        console.warn('[Audio Fetch] Detected legacy main.js HLS response without init.mp4 — recovering via client HLS loader');
        return await fetchHlsAudioClient(url);
      }
      if (isHeadlessFmp4(bytes)) {
        throw new Error('Получен неполный fMP4 поток без заголовка init.mp4');
      }
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const fmt = detectClientAudioFormat(bytes.subarray(0, 16), res.mimeType || '');
      return {
        arrayBuffer: ab,
        mimeType: res.mimeType || fmt.mimeType,
        ext: res.ext || fmt.ext,
        isHls: Boolean(res.isHls),
        isFmp4: Boolean(res.isFmp4 || fmt.mimeType === 'audio/mp4'),
        segmentCount: res.segmentCount || 0
      };
    }

    if (looksLikeHls) {
      return await fetchHlsAudioClient(url);
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get('content-type') || '';
    const ab = await res.arrayBuffer();
    const bytes = new Uint8Array(ab);
    if (ct.includes('mpegurl') || (bytes.length > 7 && String.fromCharCode(...bytes.subarray(0, 7)) === '#EXTM3U')) {
      const text = new TextDecoder().decode(bytes);
      const parsed = parseHlsPlaylistClient(text, url);
      if (parsed.isMaster && parsed.variants.length) return await fetchHlsAudioClient(parsed.variants[0].url);
      if (parsed.segmentUrls.length) return await fetchHlsAudioClient(url);
    }
    const fmt = detectClientAudioFormat(bytes.subarray(0, 16), ct);
    return { arrayBuffer: ab, mimeType: fmt.mimeType, ext: fmt.ext, isHls: false };
  };

  try {
    return await fetchOne(targetUrl);
  } catch (primaryErr) {
    if (proxyUrl && targetUrl !== proxyUrl) {
      return await fetchOne(proxyUrl);
    }
    throw primaryErr;
  }
}

window.isHeadlessFmp4 = isHeadlessFmp4;
window.isValidDecodableAudioHeader = isValidDecodableAudioHeader;
window.fetchTrackAudioBuffer = fetchTrackAudioBuffer;

async function executeTrackDownload(track, mode = 'original', presetOverride = null) {
  if (!track) {
    showToastNotification('Нет активного трека для скачивания', 'warning');
    return;
  }

  const isRemix = mode === 'remix';
  showToastNotification(
    isRemix ? `Рендеринг ремикса Studio: ${track.title}...` : `Начало скачивания: ${track.title}...`,
    'info',
    isRemix ? 'Studio Export' : 'Загрузка'
  );

  try {
    const audioData = await fetchTrackAudioBuffer(track);
    const rawBuffer = audioData.arrayBuffer;
    let fileExt = audioData.ext || 'mp3';
    let mimeType = audioData.mimeType || 'audio/mpeg';
    let finalBlob = new Blob([rawBuffer], { type: mimeType });
    let suffix = '';

    if (isRemix && window.GP && window.GP.Audio && typeof window.GP.Audio.renderTrackWithEffects === 'function') {
      let rendered;
      try {
        rendered = await window.GP.Audio.renderTrackWithEffects(rawBuffer, presetOverride);
      } catch (renderErr) {
        const proxyUrl = (track.source !== 'local' && !track.blobUrl && typeof getAudioStreamUrl === 'function')
          ? getAudioStreamUrl(track)
          : '';
        if (proxyUrl) {
          const pRes = await fetch(proxyUrl);
          if (!pRes.ok) throw renderErr;
          const pAb = await pRes.arrayBuffer();
          rendered = await window.GP.Audio.renderTrackWithEffects(pAb, presetOverride);
        } else {
          throw renderErr;
        }
      }
      finalBlob = rendered.blob;
      fileExt = rendered.extension || 'wav';
      mimeType = rendered.mimeType || 'audio/wav';
      const labelTag = presetOverride?.label || rendered.tag || 'Studio Remix';
      suffix = ` (${labelTag})`;
    }

    const safeFileName = `${track.artist} - ${track.title}${suffix}.${fileExt}`.replace(/[\\/:*?"<>|]/g, '_');

    // Auto-save to IndexedDB local library
    const file = new File([finalBlob], safeFileName, { type: mimeType });
    await saveLocalTrack(file);

    // Save to user PC disk via browser/Electron download link (safe under contextIsolation)
    const downloadUrl = URL.createObjectURL(finalBlob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = safeFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(downloadUrl); } catch (_) {}
    }, 10000);

    showToastNotification(
      isRemix
        ? `Ремикс «${track.title}${suffix}» готов и сохранен!`
        : `Трек «${track.title}» скачан в медиатеку!`,
      'success',
      isRemix ? 'Studio Export' : 'Готово'
    );
    if (activeView === 'library' && currentLibrarySubTab === 'local') {
      loadFavorites('local');
    }
  } catch (err) {
    console.error('[Download Error]:', err);
    const detail = err && err.message ? `: ${err.message}` : '';
    showToastNotification(`Ошибка при скачивании или обработке трека${detail}`, 'error');
  }
}

function openTrackDownloadModal(trackObj) {
  const track = trackObj || window.activePlayingTrack || playlist[currentTrackIndex];
  if (!track) {
    showToastNotification('Нет активного трека для скачивания', 'warning');
    return;
  }

  const summary = (window.GP && window.GP.Audio && typeof window.GP.Audio.getActiveEffectsSummary === 'function')
    ? window.GP.Audio.getActiveEffectsSummary()
    : { active: false, tag: 'Studio Remix', description: 'Бассбуст, эквалайзер или ускорение' };

  const existing = document.querySelector('.gp-download-choice-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'gp-confirm-overlay gp-download-choice-overlay';
  overlay.innerHTML = `
    <div class="gp-download-modal-card" role="dialog" aria-modal="true" aria-label="Скачивание трека">
      <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;">
        <div>
          <div style="font-size: 15px; font-weight: 700; color: var(--text-color);">Скачать трек на устройство</div>
          <div style="font-size: 12px; color: var(--text-dim); margin-top: 3px;">${escapeHTML(track.artist)} — ${escapeHTML(track.title)}</div>
        </div>
        <button type="button" class="toast-close-btn" id="gp-dl-close-btn" aria-label="Закрыть">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
        </button>
      </div>

      <div style="display: flex; flex-direction: column; gap: 9px;">
        <button type="button" class="gp-download-option-btn" id="gp-dl-original-btn">
          <div>
            <div class="gp-download-option-title">Скачать оригинал (MP3)</div>
            <div class="gp-download-option-sub">Чистая студийная запись без изменений</div>
          </div>
          <span class="studio-value-pill">MP3</span>
        </button>

        <button type="button" class="gp-download-option-btn remix-highlight" id="gp-dl-studio-btn">
          <div>
            <div class="gp-download-option-title">${summary.active ? `Скачать с вашими эффектами (${escapeHTML(summary.tag)})` : 'Экспортировать с текущими настройками Studio'}</div>
            <div class="gp-download-option-sub">${escapeHTML(summary.description)}</div>
          </div>
          <span class="studio-value-pill">STUDIO FX</span>
        </button>
      </div>

      <div>
        <div style="font-size: 11px; font-weight: 600; color: var(--text-dim); margin-bottom: 7px;">Или мгновенно создайте готовый ремикс в 1 клик:</div>
        <div class="gp-download-quick-presets">
          <button type="button" class="gp-download-preset-chip" data-dl-preset="slowed_reverb">Slowed + Reverb</button>
          <button type="button" class="gp-download-preset-chip" data-dl-preset="bass_808">808 Bass Boost</button>
          <button type="button" class="gp-download-preset-chip" data-dl-preset="nightcore">Nightcore 1.25x</button>
          <button type="button" class="gp-download-preset-chip" data-dl-preset="lofi">Lo-Fi Tape</button>
          <button type="button" class="gp-download-preset-chip" data-dl-preset="spatial_8d">8D Audio</button>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    overlay.classList.remove('is-visible');
    setTimeout(() => overlay.remove(), 180);
  };

  overlay.querySelector('#gp-dl-close-btn')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  overlay.querySelector('#gp-dl-original-btn')?.addEventListener('click', () => {
    close();
    executeTrackDownload(track, 'original');
  });

  overlay.querySelector('#gp-dl-studio-btn')?.addEventListener('click', () => {
    close();
    executeTrackDownload(track, 'remix');
  });

  overlay.querySelectorAll('[data-dl-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const presetKey = chip.dataset.dlPreset;
      const presetObj = window.GP?.Audio?.STUDIO_PRESETS?.[presetKey] || null;
      close();
      executeTrackDownload(track, 'remix', presetObj);
    });
  });

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-visible'));
}

async function downloadCurrentTrack(trackObj, mode = null) {
  if (mode === 'original' || mode === 'remix') {
    return executeTrackDownload(trackObj || window.activePlayingTrack || playlist[currentTrackIndex], mode);
  }
  openTrackDownloadModal(trackObj);
}

const downloadBtn = document.getElementById('download-button');
if (downloadBtn) {
  downloadBtn.addEventListener('click', () => downloadCurrentTrack());
}

// 2. Mini-Player Options Popover Toggle (Animated & Always Syncs Like State)
const miniMoreBtn = document.getElementById('mini-more-button');
const miniMorePopover = document.getElementById('mini-more-popover');
const miniPlayerContentEl = document.querySelector('.mini-player-content');
if (miniMoreBtn && miniMorePopover) {
  miniMoreBtn.setAttribute('aria-expanded', 'false');
  const closeMiniPopover = () => {
    miniMorePopover.classList.remove('is-open');
    miniMoreBtn.classList.remove('active');
    miniMoreBtn.setAttribute('aria-expanded', 'false');
    if (miniPlayerContentEl) miniPlayerContentEl.classList.remove('more-open');
    setTimeout(() => {
      if (!miniMorePopover.classList.contains('is-open')) {
        miniMorePopover.classList.add('hidden');
      }
    }, 200);
  };
  miniMoreBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpening = !miniMorePopover.classList.contains('is-open');
    if (isOpening) {
      if (typeof window.updateLikeUI === 'function') {
        window.updateLikeUI();
      } else if (window.GP?.Views?.Library?.updateLikeUI) {
        window.GP.Views.Library.updateLikeUI();
      }
      miniMorePopover.classList.remove('hidden');
      miniMoreBtn.classList.add('active');
      miniMoreBtn.setAttribute('aria-expanded', 'true');
      if (miniPlayerContentEl) miniPlayerContentEl.classList.add('more-open');
      requestAnimationFrame(() => miniMorePopover.classList.add('is-open'));
    } else {
      closeMiniPopover();
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#mini-more-popover') && !e.target.closest('#mini-more-button')) {
      closeMiniPopover();
    }
  });
}

// 3. Player Bar Swipe Down Gesture Handler
let isDraggingPlayerBar = false;
let startPlayerBarY = 0;
let currentPlayerBarTranslateY = 0;
const playerBarEl = document.querySelector('.player-bar');

if (playerBarEl) {
  const onDragStart = (clientY) => {
    // Never dismiss player via drag when fullscreen sheet is active
    if (playerBarEl.classList.contains('mobile-fullscreen')) return;
    isDraggingPlayerBar = true;
    startPlayerBarY = clientY;
    playerBarEl.style.transition = 'none';
  };

  const onDragMove = (clientY) => {
    if (!isDraggingPlayerBar) return;
    const deltaY = clientY - startPlayerBarY;
    if (deltaY > 0) {
      currentPlayerBarTranslateY = deltaY;
      playerBarEl.style.transform = `translate3d(0, ${deltaY}px, 0)`;
    }
  };

  const onDragEnd = () => {
    if (!isDraggingPlayerBar) return;
    isDraggingPlayerBar = false;
    playerBarEl.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease';
    
    if (currentPlayerBarTranslateY > 65) {
      playerBarEl.classList.add('dismissed');
      playerBarEl.classList.remove('active');
      playerBarEl.style.transform = 'translate3d(0, calc(100% + 220px), 0)';
      playerBarEl.style.opacity = '0';
      playerBarEl.style.visibility = 'hidden';
      playerBarEl.style.pointerEvents = 'none';
      if (!audioPlayer.paused) audioPlayer.pause();
      setPlayState(false);
      currentTrackIndex = -1;
      const container = document.querySelector('.container');
      if (container) container.classList.remove('player-active');
      showToastNotification('Плеер свернут', 'info');
    } else {
      playerBarEl.style.transform = 'translate3d(0, 0, 0)';
    }
    currentPlayerBarTranslateY = 0;
  };

  playerBarEl.addEventListener('mousedown', (e) => {
    if (e.target.closest('button, input, a, .player-volume-container, .player-controls')) return;
    onDragStart(e.clientY);
  });
  window.addEventListener('mousemove', (e) => onDragMove(e.clientY));
  window.addEventListener('mouseup', onDragEnd);

  playerBarEl.addEventListener('touchstart', (e) => {
    if (e.target.closest('button, input, a, .player-volume-container, .player-controls')) return;
    if (e.touches.length === 1) onDragStart(e.touches[0].clientY);
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (e.touches.length === 1) onDragMove(e.touches[0].clientY);
  }, { passive: true });
  window.addEventListener('touchend', onDragEnd);
}

// --- Track Share Links (Extracted to js/components/share.js) ---

// ── Dynamic Capsule Sync, Gaming Eco Mode & Global Media Controls (v1.26.0) ──
(function initCapsuleAndDesktopBridge() {
  let _lastCapSyncAt = 0;
  let _isCapsuleMode = false;
  let _volFeedbackNonce = 0;
  let _ecoFadeTimer = null;
  let _ecoActive = false;

  function finalizeEcoOn() {
    _ecoFadeTimer = null;
    _ecoActive = true;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('gp-eco-fading');
      document.body.classList.add('gp-gaming-eco');
    }
    const bgVideo = typeof document !== 'undefined' ? document.getElementById('bg-video-element') : null;
    if (bgVideo) { try { bgVideo.pause(); } catch (_) {} }
    try { window.GP?.Ambient?.stopAmbientParticles?.(); } catch (_) {}
    try { window.GP?.Visualizer?.stopVisualizer?.(); } catch (_) {}
    try { window.GP?.ExpandedPlayer?.stopWaveCanvas?.(); } catch (_) {}
    try { window.GP?.Views?.Home?.stopCarouselTimer?.(); } catch (_) {}
  }

  function setEcoMode(enabled, mode = 'normal') {
    if (_ecoFadeTimer) {
      clearTimeout(_ecoFadeTimer);
      _ecoFadeTimer = null;
    }
    if (enabled) {
      if (_ecoActive || (typeof document !== 'undefined' && document.hidden) || mode === 'capsule' || mode === 'minimized') {
        finalizeEcoOn();
      } else if (typeof document !== 'undefined' && document.body) {
        document.body.classList.add('gp-eco-fading');
        _ecoFadeTimer = setTimeout(finalizeEcoOn, 160);
      } else {
        finalizeEcoOn();
      }
      return;
    }

    _ecoActive = false;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('gp-eco-fading');
      document.body.classList.remove('gp-gaming-eco');
    }
    const activeTheme = (window.GP?.Theme?.getActiveThemeConfig && window.GP.Theme.getActiveThemeConfig())
      || (window.GP?.Theme?.getStoredCustomTheme && window.GP.Theme.getStoredCustomTheme())
      || {};
    const bgVideo = typeof document !== 'undefined' ? document.getElementById('bg-video-element') : null;
    if (
      bgVideo &&
      typeof document !== 'undefined' &&
      !document.hidden &&
      !bgVideo.classList.contains('hidden') &&
      bgVideo.src &&
      activeTheme.animationsEnabled !== false
    ) {
      bgVideo.play().catch(() => {});
    }
    const bgEffect = activeTheme.bgEffect || (typeof localStorage !== 'undefined' && localStorage.getItem('gp_bg_effect')) || 'none';
    if (bgEffect === 'particles' && activeTheme.animationsEnabled !== false) {
      try { window.GP?.Ambient?.startAmbientParticles?.(); } catch (_) {}
    }
    if (
      typeof document !== 'undefined' &&
      !document.hidden &&
      audioPlayer &&
      !audioPlayer.paused &&
      typeof localStorage !== 'undefined' &&
      localStorage.getItem('gp_visualizer') === 'true'
    ) {
      try { window.GP?.Visualizer?.startVisualizer?.(); } catch (_) {}
    }
  }

  window.GP = window.GP || {};
  window.GP.Eco = {
    setEcoMode,
    isEcoActive: () => _ecoActive
  };

  function collectCapsuleThemeTokens() {
    const rootStyle = (typeof document !== 'undefined' && document.documentElement && typeof getComputedStyle === 'function')
      ? getComputedStyle(document.documentElement)
      : null;
    const active = (window.GP?.Theme?.getActiveThemeConfig && window.GP.Theme.getActiveThemeConfig()) || null;
    const stored = (window.GP?.Theme?.getStoredCustomTheme && window.GP.Theme.getStoredCustomTheme()) || {};
    const src = active || stored;
    const tone = (document.documentElement?.dataset?.themeTone === 'light') ? 'light' : 'dark';
    const cssVar = (name, fb) => (rootStyle ? rootStyle.getPropertyValue(name).trim() : '') || fb;

    return {
      shape: src.capsuleShape || stored.capsuleShape || 'drop',
      anchor: src.capsuleAnchor || stored.capsuleAnchor || 'top-center',
      customX: (typeof stored.capsuleCustomX === 'number' && Number.isFinite(stored.capsuleCustomX)) ? stored.capsuleCustomX : null,
      customY: (typeof stored.capsuleCustomY === 'number' && Number.isFinite(stored.capsuleCustomY)) ? stored.capsuleCustomY : null,
      surface: src.capsuleSurface || stored.capsuleSurface || 'sync',
      locked: (src.capsuleLocked ?? stored.capsuleLocked) !== false,
      peekOnTrack: (src.capsulePeekOnTrack ?? stored.capsulePeekOnTrack) !== false,
      showLyrics: (src.capsuleShowLyrics ?? stored.capsuleShowLyrics) !== false,
      slimIdle: Boolean(src.capsuleSlimIdle ?? stored.capsuleSlimIdle),
      gamingEco: (src.capsuleGamingEco ?? stored.capsuleGamingEco) !== false,
      idleOpacity: src.capsuleIdleOpacity ?? stored.capsuleIdleOpacity ?? 96,
      tone,
      accent: cssVar('--accent-color', tone === 'light' ? '#2563eb' : '#ffffff'),
      onAccent: cssVar('--on-accent', tone === 'light' ? '#ffffff' : '#0a0a0c'),
      bg1: src.playerBg || (tone === 'light' ? '#eef2fa' : '#141520'),
      bg2: src.bgColor2 || (tone === 'light' ? '#d7e0f0' : '#090a10'),
      text: cssVar('--player-text-color', cssVar('--text-color', tone === 'light' ? '#141826' : '#f5f5f7')),
      blur: src.blur ?? 26,
      bgImage: (typeof localStorage !== 'undefined' && localStorage.getItem('gp_capsule_bg_image')) || ''
    };
  }

  function syncCapsuleTheme() {
    if (!isElectron || !window.electronAPI?.syncCapsuleTheme) return;
    try {
      window.electronAPI.syncCapsuleTheme(collectCapsuleThemeTokens());
    } catch (_) {}
  }

  function getActiveLyricLineText() {
    try {
      const snap = window.GP?.Lyrics?.getLyricsSnapshot?.();
      if (!snap || snap.format !== 'lrc' || !Array.isArray(snap.lrcLines) || !snap.lrcLines.length) return '';
      const idx = typeof snap.activeIndex === 'number' ? snap.activeIndex : -1;
      if (idx >= 0 && snap.lrcLines[idx]) return String(snap.lrcLines[idx].text || '').trim();
    } catch (_) {}
    return '';
  }

  function syncCapsulePlaybackState(force = false) {
    if (!isElectron || !window.electronAPI?.syncCapsuleState) return;
    if (!force && !_isCapsuleMode) return;
    const now = Date.now();
    if (!force && now - _lastCapSyncAt < 980) return;
    _lastCapSyncAt = now;

    const track = window.activePlayingTrack || (Array.isArray(window.playlist) ? window.playlist[window.currentTrackIndex] : null) || null;
    const dur = (typeof window.currentTrackDuration === 'number' && window.currentTrackDuration > 0)
      ? window.currentTrackDuration
      : (audioPlayer && Number.isFinite(audioPlayer.duration) ? audioPlayer.duration : 0);
    const cur = audioPlayer ? (Number(audioPlayer.currentTime) || 0) : 0;
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    const liked = Boolean(track && window.likedTrackIds && typeof window.likedTrackIds.has === 'function' && window.likedTrackIds.has(track.id));
    const coverRaw = track ? (typeof getOptimalCoverUrl === 'function' ? getOptimalCoverUrl(track.thumbnail, track.source) : (track.thumbnail || '')) : '';
    const volRaw = audioPlayer ? (Number(audioPlayer.volume) || 0) : 0.8;

    try {
      window.electronAPI.syncCapsuleState({
        title: track ? (track.title || 'Unknown Track') : 'Ничего не играет',
        artist: track ? (track.artist || 'Unknown Artist') : 'GlassPlayer',
        isPlaying: Boolean(audioPlayer && !audioPlayer.paused),
        progress: pct,
        currentTime: cur,
        duration: dur,
        liked,
        shuffle: Boolean(window.GP?.Player?.getIsShuffle?.() ?? window.isShuffle),
        repeatMode: window.GP?.Player?.getRepeatMode?.() || (window.isRepeat ? 'one' : 'off'),
        volume: Math.round(volRaw * 100),
        muted: volRaw <= 0.001,
        volFeedbackNonce: _volFeedbackNonce,
        coverUrl: coverRaw,
        lyricLine: getActiveLyricLineText()
      });
    } catch (_) {}
  }

  window.syncCapsuleTheme = syncCapsuleTheme;
  window.syncCapsulePlaybackState = syncCapsulePlaybackState;

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('gp:theme-applied', () => syncCapsuleTheme());
    window.addEventListener('gp:background-changed', (e) => {
      if (e?.detail?.target === 'capsule') syncCapsuleTheme();
    });
    window.addEventListener('gp:track-changed', () => syncCapsulePlaybackState(true));
    window.addEventListener('gp:repeat-changed', () => syncCapsulePlaybackState(true));
    window.addEventListener('gp:queue-changed', () => syncCapsulePlaybackState(true));
  }

  if (audioPlayer) {
    audioPlayer.addEventListener('play', () => syncCapsulePlaybackState(true));
    audioPlayer.addEventListener('pause', () => syncCapsulePlaybackState(true));
    audioPlayer.addEventListener('seeked', () => syncCapsulePlaybackState(true));
    audioPlayer.addEventListener('volumechange', () => syncCapsulePlaybackState(true));
    audioPlayer.addEventListener('timeupdate', () => syncCapsulePlaybackState(false));
  }

  function handlePlaybackCommand(type, payload = {}) {
    if (type === 'play-pause') {
      if (typeof togglePlay === 'function') togglePlay();
      else window.GP?.Player?.togglePlay?.();
    } else if (type === 'stop') {
      if (audioPlayer && !audioPlayer.paused) audioPlayer.pause();
      if (typeof setPlayState === 'function') setPlayState(false);
    } else if (type === 'next') {
      if (typeof playNext === 'function') playNext();
      else window.GP?.Player?.playNext?.();
    } else if (type === 'prev') {
      if (typeof playPrev === 'function') playPrev();
      else window.GP?.Player?.playPrev?.();
    } else if (type === 'seek-percent') {
      if (typeof seekToPercent === 'function') seekToPercent(payload.percent);
      else window.GP?.Player?.seekToPercent?.(payload.percent);
    } else if (type === 'toggle-shuffle') {
      if (typeof toggleShuffle === 'function') toggleShuffle();
      else window.GP?.Player?.toggleShuffle?.();
      syncCapsulePlaybackState(true);
    } else if (type === 'toggle-repeat') {
      if (typeof toggleRepeat === 'function') toggleRepeat();
      else window.GP?.Player?.toggleRepeat?.();
      syncCapsulePlaybackState(true);
    } else if (type === 'toggle-like') {
      const track = window.activePlayingTrack || (Array.isArray(window.playlist) ? window.playlist[window.currentTrackIndex] : null);
      if (track && typeof window.toggleLike === 'function') {
        window.toggleLike(null, track);
      } else if (track && window.GP?.Views?.Library?.toggleLike) {
        window.GP.Views.Library.toggleLike(null, track);
      }
      setTimeout(() => syncCapsulePlaybackState(true), 80);
    } else if (type === 'toggle-mute') {
      if (window.GP?.Essentials?.toggleMute) {
        window.GP.Essentials.toggleMute();
      } else if (audioPlayer) {
        audioPlayer.volume = audioPlayer.volume > 0.01 ? 0 : 0.8;
      }
      _volFeedbackNonce++;
      syncCapsulePlaybackState(true);
    } else if (type === 'volume-up' || type === 'volume-down') {
      const delta = type === 'volume-up' ? 0.05 : -0.05;
      if (window.GP?.Essentials?.adjustVolumeBy) {
        window.GP.Essentials.adjustVolumeBy(delta);
      } else if (audioPlayer) {
        audioPlayer.volume = Math.max(0, Math.min(1, (audioPlayer.volume || 0) + delta));
      }
      _volFeedbackNonce++;
      syncCapsulePlaybackState(true);
    } else if (type === 'volume-delta') {
      const delta = (Number(payload.delta) || 0) / 100;
      if (window.GP?.Essentials?.adjustVolumeBy) {
        window.GP.Essentials.adjustVolumeBy(delta);
      } else if (audioPlayer) {
        const nextVol = Math.max(0, Math.min(1, (audioPlayer.volume || 0) + delta));
        audioPlayer.volume = nextVol;
        if (volumeSlider) {
          volumeSlider.value = String(Math.round(nextVol * 100));
          volumeSlider.style?.setProperty?.('--range-progress', `${volumeSlider.value}%`);
        }
        try { localStorage.setItem('gp_volume', String(nextVol)); } catch (_) {}
      }
      syncCapsulePlaybackState(true);
    }
  }

  if (isElectron && window.electronAPI) {
    window.electronAPI.onCapsuleAction?.((payload) => {
      if (payload && payload.type) handlePlaybackCommand(payload.type, payload);
    });

    window.electronAPI.onGlobalMediaAction?.((action) => {
      handlePlaybackCommand(action);
    });

    window.electronAPI.onWindowModeChanged?.((payload) => {
      const mode = payload?.mode || 'normal';
      _isCapsuleMode = (mode === 'capsule');
      window.__gpIsCapsuleMode = _isCapsuleMode;
      const ecoOn = Boolean(
        (mode === 'capsule' && payload?.gamingEco !== false) ||
        mode === 'mini' ||
        mode === 'minimized'
      );
      setEcoMode(ecoOn, mode);
      if (_isCapsuleMode) syncCapsulePlaybackState(true);
    });

    window.electronAPI.onCapsulePrefsUpdated?.((patch) => {
      if (!patch || typeof patch !== 'object') return;
      if (patch.anchor || typeof patch.locked === 'boolean' || 'customX' in patch || 'customY' in patch) {
        const stored = window.GP?.Theme?.getStoredCustomTheme?.() || {};
        const next = { ...stored };
        if (patch.anchor) next.capsuleAnchor = patch.anchor;
        if ('customX' in patch) next.capsuleCustomX = patch.customX;
        if ('customY' in patch) next.capsuleCustomY = patch.customY;
        if (typeof patch.locked === 'boolean') next.capsuleLocked = patch.locked;
        window.GP?.Theme?.commitCustomTheme?.(next, { persist: true });
      }
      if (typeof patch.ghost === 'boolean' && typeof showToastNotification === 'function') {
        showToastNotification(
          patch.ghost ? 'Ghost Mode включён — клики проходят сквозь капсулу' : 'Ghost Mode выключён',
          'info',
          'Динамическая капсула'
        );
      }
    });

    // Push initial desktop preferences & capsule theme on startup
    try {
      window.electronAPI.updateDesktopPrefs?.({
        minimizeToCapsule: localStorage.getItem('gp_minimize_to_capsule') === 'true',
        closeToTray: localStorage.getItem('gp_close_to_tray') === 'true',
        startWithWindows: localStorage.getItem('gp_start_with_windows') === 'true',
        globalMediaKeys: localStorage.getItem('gp_global_media_keys') !== 'false',
        gamingHotkeys: localStorage.getItem('gp_gaming_hotkeys') !== 'false',
        globalMuteShortcut: localStorage.getItem('gp_global_mute_shortcut') || 'Alt+Shift+M'
      });
    } catch (_) {}
    setTimeout(() => {
      syncCapsuleTheme();
      syncCapsulePlaybackState(true);
    }, 350);
  }
})();
