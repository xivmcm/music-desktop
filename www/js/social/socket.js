/**
 * GlassPlayer - Social WebSocket Collaboration & Presence Module
 * Namespace: window.GP.Social.Socket
 * Manages WebSocket connection, presence updates, heartbeat ping/pong watchdog, and real-time social events.
 */

(function (window) {
  'use strict';

  let ws = null;
  let wsReconnectTimeout = null;
  let wsPingInterval = null;
  let wsPongTimeout = null;
  let wsPreferLocalBridge = false;
  let currentWsUrl = '';
  let currentWsUserId = '';
  let currentWsToken = '';
  let wsAuthenticated = false;
  let serverClockOffsetMs = 0;
  let authRejected = false;
  let lifecycleBound = false;

  const HEARTBEAT_INTERVAL_MS = 20000;
  const PONG_TIMEOUT_MS = 10000;

  function clearSocketTimers() {
    if (wsPingInterval) {
      clearInterval(wsPingInterval);
      wsPingInterval = null;
    }
    if (wsPongTimeout) {
      clearTimeout(wsPongTimeout);
      wsPongTimeout = null;
    }
    if (wsReconnectTimeout) {
      clearTimeout(wsReconnectTimeout);
      wsReconnectTimeout = null;
    }
  }

  function getBackendUrl() {
    return (typeof window !== 'undefined' && window.BACKEND_URL) ||
      (typeof window !== 'undefined' && window.API_URL ? `${window.API_URL}/api` : 'https://music-backend-iyni.onrender.com/api');
  }

  function getUser() {
    let u = (window.GP && window.GP.Social && window.GP.Social.Auth && window.GP.Social.Auth.getCurrentUser && window.GP.Social.Auth.getCurrentUser()) ||
      (typeof window !== 'undefined' && (window.currentUser || window.authUser));
    if (!u && typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem('auth_user') || localStorage.getItem('currentUser') || localStorage.getItem('gp_user');
        if (stored) u = JSON.parse(stored);
      } catch (e) {}
    }
    return u;
  }

  function getToken() {
    let t = (window.GP && window.GP.Social && window.GP.Social.Auth && window.GP.Social.Auth.getToken && window.GP.Social.Auth.getToken()) ||
      (typeof window !== 'undefined' && (window.token || window.authToken));
    if (!t && typeof localStorage !== 'undefined') {
      try {
        t = localStorage.getItem('auth_token') || localStorage.getItem('token') || localStorage.getItem('gp_token');
      } catch (e) {}
    }
    return t;
  }

  function scheduleReconnect(delay = 3500) {
    if (authRejected) return;
    if (wsReconnectTimeout) clearTimeout(wsReconnectTimeout);
    wsReconnectTimeout = setTimeout(() => {
      if (getUser() && getToken() && !authRejected) {
        connectWS({ force: true });
      }
    }, delay);
  }

  function sendPingProbe() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({ type: 'ping' }));
      if (wsPongTimeout) clearTimeout(wsPongTimeout);
      wsPongTimeout = setTimeout(() => {
        console.warn('[WS] Heartbeat pong timeout — reconnecting...');
        const stale = ws;
        ws = null;
        wsAuthenticated = false;
        clearSocketTimers();
        if (stale) {
          stale.onopen = stale.onmessage = stale.onclose = stale.onerror = null;
          try { stale.close(); } catch (_) {}
        }
        scheduleReconnect(500);
      }, PONG_TIMEOUT_MS);
    } catch (e) {}
  }

  function disconnectWS(reason = 'logout') {
    clearSocketTimers();
    wsAuthenticated = false;
    currentWsUrl = '';
    currentWsUserId = '';
    currentWsToken = '';
    if (ws) {
      const old = ws;
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      ws = null;
      try {
        old.close(1000, reason);
      } catch (e) {
        try { old.close(); } catch (_) {}
      }
    }
  }

  function connectWS(options = {}) {
    const force = Boolean(options && options.force);
    const user = getUser();
    const token = getToken();
    if (!user || !token) return;
    if (typeof WebSocket === 'undefined') return;

    const uid = String(user.id || user._id || '');
    const hasElectronBridge = typeof window !== 'undefined' && Boolean(window.electronAPI);
    const baseBackend = getBackendUrl();
    const wsUrl = (hasElectronBridge && wsPreferLocalBridge && baseBackend.includes('onrender.com'))
      ? 'ws://127.0.0.1:19527/api'
      : baseBackend.replace(/^http/, 'ws');

    // Idempotent guard: avoid tearing down an already-healthy socket for the same URL & session
    const isAlreadyActive = ws &&
      (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) &&
      currentWsUrl === wsUrl &&
      currentWsUserId === uid &&
      currentWsToken === token;
    if (!force && isAlreadyActive) {
      return;
    }

    authRejected = false;

    if (ws) {
      const old = ws;
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      ws = null;
      try {
        old.close();
      } catch (e) {}
    }
    clearSocketTimers();
    wsAuthenticated = false;

    let openedOnce = false;
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      ws = socket;
      currentWsUrl = wsUrl;
      currentWsUserId = uid;
      currentWsToken = token;
    } catch (err) {
      console.warn('[WS Creation Error]:', err.message);
      if (hasElectronBridge) wsPreferLocalBridge = !wsPreferLocalBridge;
      scheduleReconnect(4000);
      return;
    }

    socket.onopen = () => {
      if (ws !== socket) return;
      openedOnce = true;
      console.log('[WS] Connected to server.');
      try {
        if (uid) {
          socket.send(JSON.stringify({ type: 'auth', userId: uid, token }));
        }
      } catch (e) {}

      // Heartbeat ping + pong timeout watchdog every 20 seconds
      if (wsPingInterval) clearInterval(wsPingInterval);
      wsPingInterval = setInterval(() => {
        if (ws === socket && socket.readyState === WebSocket.OPEN) {
          sendPingProbe();
        }
      }, HEARTBEAT_INTERVAL_MS);
    };

    socket.onmessage = (event) => {
      if (ws !== socket) return;
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'pong') {
          if (wsPongTimeout) {
            clearTimeout(wsPongTimeout);
            wsPongTimeout = null;
          }
          return;
        }

        if (data.type === 'auth_ok') {
          wsAuthenticated = true;
          if (typeof data.serverTime === 'number' && Number.isFinite(data.serverTime)) {
            serverClockOffsetMs = data.serverTime - Date.now();
          }

          // Sync isAdmin flag immediately if user object already exists
          const activeUser = getUser();
          if (activeUser && typeof data.isAdmin === 'boolean' && Boolean(activeUser.isAdmin) !== data.isAdmin) {
            activeUser.isAdmin = data.isAdmin;
            if (typeof localStorage !== 'undefined') {
              try { localStorage.setItem('auth_user', JSON.stringify(activeUser)); } catch (_) {}
            }
            if (window.GP?.Social?.Admin?.syncAdminEntrypoints) {
              window.GP.Social.Admin.syncAdminEntrypoints();
            }
          }

          broadcastPlayerStatus();

          const loadFriends = (window.GP && window.GP.Social && window.GP.Social.loadMutualFriends) ||
            (typeof window !== 'undefined' && window.loadMutualFriends);
          if (typeof loadFriends === 'function') {
            loadFriends();
          }

          // If initial /auth/me failed while Render was asleep, hydrate full session now (following, isAdmin, etc.)
          const isSynced = window.GP?.Social?.Auth?.isAuthSynced?.();
          if (!isSynced && typeof window.GP?.Social?.Auth?.refreshAuthSession === 'function') {
            window.GP.Social.Auth.refreshAuthSession({ silent: true });
          }
          return;
        }

        if (data.type === 'auth_error') {
          console.warn('[WS] Authentication rejected by server:', data.message || 'Invalid token');
          authRejected = true;
          disconnectWS('auth_error');
          if (typeof window.GP?.Social?.Auth?.refreshAuthSession === 'function') {
            window.GP.Social.Auth.refreshAuthSession({ silent: true });
          }
          return;
        }

        if (data.type === 'friend_status_update') {
          const { userId, status, ts } = data;
          const uidStr = String(userId);
          const friendStatuses = (window.GP && window.GP.Social && window.GP.Social.Friends && window.GP.Social.Friends.getStatuses && window.GP.Social.Friends.getStatuses()) ||
            (typeof window !== 'undefined' && window.friendStatuses);

          const enrichedStatus = {
            ...status,
            ts: typeof ts === 'number' ? ts : Date.now(),
            source: 'ws',
            localReceivedAt: Date.now()
          };

          if (friendStatuses && typeof friendStatuses.set === 'function') {
            friendStatuses.set(uidStr, enrichedStatus);
            if (userId !== uidStr) friendStatuses.set(userId, enrichedStatus);
          }

          const renderFriends = (window.GP && window.GP.Social && window.GP.Social.renderFriendActivity) ||
            (typeof window !== 'undefined' && window.renderFriendActivity);
          if (typeof renderFriends === 'function') {
            renderFriends();
          }

          // Live update open Find Friends modal row if visible
          if (window.GP?.Social?.Friends?.updateFindFriendsRowPresence) {
            window.GP.Social.Friends.updateFindFriendsRowPresence(uidStr, enrichedStatus);
          }

          // If currently viewing friend profile, update presence & now-playing live in DOM
          if (typeof window !== 'undefined' && window.activeView === 'friend-profile' && typeof document !== 'undefined') {
            const presenceWrap = document.querySelector('.friend-profile-presence-wrap');
            if (presenceWrap && (!window.activeFriendProfileId || String(window.activeFriendProfileId) === uidStr)) {
              const getFullDateTooltip = (window.GP && window.GP.Utils && window.GP.Utils.getFullDateTooltip) || window.getFullDateTooltip || ((d) => String(d || ''));
              const formatLastSeen = (window.GP && window.GP.Utils && window.GP.Utils.formatLastSeen) || window.formatLastSeen || ((d) => String(d || ''));
              const escapeHTML = (window.GP && window.GP.Utils && window.GP.Utils.escapeHTML) || window.escapeHTML || ((s) => String(s || ''));
              const isOnline = Boolean(status.isOnline);
              const lastSeen = isOnline ? new Date() : (status.lastSeen || new Date());
              presenceWrap.innerHTML = isOnline
                ? '<div class="friend-profile-presence online"><span class="presence-dot"></span><span>В сети</span></div>'
                : `<div class="friend-profile-presence offline" title="${escapeHTML(getFullDateTooltip(lastSeen))}"><span class="presence-dot"></span><span>${escapeHTML(formatLastSeen(lastSeen))}</span></div>`;

              // Live update now-playing container in friend profile
              const nowPlayingWrap = document.querySelector('.friend-profile-now-playing-wrap');
              if (nowPlayingWrap) {
                const isPlaying = isOnline && Boolean(status.isPlaying) && Boolean(status.trackName);
                if (isPlaying) {
                  nowPlayingWrap.innerHTML = `
                    <div class="friend-profile-now-playing" title="Нажмите, чтобы включить этот трек" style="cursor: pointer;">
                      <span class="now-playing-icon" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4"/></svg></span>
                      <span class="now-playing-text">Слушает: <strong>${escapeHTML(status.trackName)}</strong> — ${escapeHTML(status.artist)}</span>
                    </div>
                  `;
                  const npBtn = nowPlayingWrap.querySelector('.friend-profile-now-playing');
                  if (npBtn) {
                    npBtn.onclick = (e) => {
                      e.stopPropagation();
                      if (typeof window.playFriendTrack === 'function') {
                        window.playFriendTrack(status.trackName, status.artist);
                      }
                    };
                  }
                } else {
                  nowPlayingWrap.innerHTML = '';
                }
              }
            }
          }

          // If currently in playlists view, re-render to update collaborative glow indicator
          if (typeof window !== 'undefined' && window.activeView === 'playlists' && typeof window.renderPlaylists === 'function') {
            window.renderPlaylists();
          }
        } else if (data.type === 'friends_updated') {
          // Instant real-time friendship sync (friend added/followed back/unfollowed)
          const loadFriends = (window.GP && window.GP.Social && window.GP.Social.loadMutualFriends) ||
            (typeof window !== 'undefined' && window.loadMutualFriends);
          if (typeof loadFriends === 'function') {
            loadFriends();
          }
          if (typeof window.GP?.Social?.Auth?.refreshAuthSession === 'function') {
            window.GP.Social.Auth.refreshAuthSession({ silent: true });
          }
          if (typeof window.GP?.Social?.Friends?.refreshFindFriendsModal === 'function') {
            window.GP.Social.Friends.refreshFindFriendsModal();
          }
        } else if (data.type === 'playlist_updated' || data.type === 'playlist_added') {
          const { playlistId } = data;
          if (typeof window !== 'undefined' && typeof window.syncPlaylistsFromServer === 'function') {
            window.syncPlaylistsFromServer(playlistId);
          }
        }
      } catch (err) {
        console.error('[WS Message Handle Error]:', err);
      }
    };

    socket.onclose = () => {
      if (ws !== socket) return;
      console.log('[WS] Disconnected, scheduling reconnect...');
      ws = null;
      wsAuthenticated = false;
      clearSocketTimers();
      if (authRejected) return;
      if (!openedOnce && hasElectronBridge) {
        wsPreferLocalBridge = !wsPreferLocalBridge;
        scheduleReconnect(600);
      } else {
        scheduleReconnect(3500);
      }
    };

    socket.onerror = (err) => {
      if (ws !== socket) return;
      console.error('[WS Error]:', err);
      if (authRejected) return;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        if (!openedOnce && hasElectronBridge) {
          wsPreferLocalBridge = !wsPreferLocalBridge;
          scheduleReconnect(600);
        } else {
          scheduleReconnect(4000);
        }
      }
    };
  }

  function broadcastPlayerStatus() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const user = getUser();
    if (!user) return;

    let currentTrack = null;
    let isPlaying = false;

    if (typeof window !== 'undefined') {
      // 1. Prioritize activePlayingTrack directly from Player Controller to avoid desync when browsing search/playlists
      if (window.GP && window.GP.Player && typeof window.GP.Player.getActivePlayingTrack === 'function') {
        currentTrack = window.GP.Player.getActivePlayingTrack();
      }
      if (!currentTrack && window.activePlayingTrack) {
        currentTrack = window.activePlayingTrack;
      }
      // 2. Fallback to playlist[currentTrackIndex]
      if (!currentTrack && window.playlist && Number.isInteger(window.currentTrackIndex) && window.playlist[window.currentTrackIndex]) {
        currentTrack = window.playlist[window.currentTrackIndex];
      }
      const player = window.audioPlayer || (typeof document !== 'undefined' ? document.getElementById('audio-player') : null);
      isPlaying = player ? !player.paused : false;
    }

    sendPresenceUpdate(
      currentTrack ? (currentTrack.title || '') : '',
      currentTrack ? (currentTrack.artist || '') : '',
      isPlaying
    );
  }

  function sendPresenceUpdate(trackName = '', artist = '', isPlaying = false) {
    if (ws && ws.readyState === WebSocket.OPEN && getUser()) {
      try {
        ws.send(JSON.stringify({
          type: 'update_status',
          trackName: trackName || '',
          artist: artist || '',
          isPlaying: Boolean(isPlaying)
        }));
      } catch (e) {}
    }
  }

  function bindPresenceLifecycleListeners() {
    if (lifecycleBound || typeof window === 'undefined') return;
    lifecycleBound = true;

    const handleClose = () => {
      disconnectWS('app_closing');
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('beforeunload', handleClose);
      window.addEventListener('pagehide', handleClose);
      window.addEventListener('online', () => {
        if (getUser() && getToken()) {
          connectWS({ force: true });
        }
      });
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && getUser() && getToken()) {
          if (!ws || ws.readyState !== WebSocket.OPEN) {
            connectWS({ force: false });
          } else {
            sendPingProbe();
          }
        }
      });
    }
  }

  // --- Namespace & Export ---
  window.GP = window.GP || {};
  window.GP.Social = window.GP.Social || {};
  window.GP.Social.Socket = {
    connectWS,
    disconnectWS,
    isConnected: () => Boolean(ws && ws.readyState === WebSocket.OPEN && wsAuthenticated),
    getServerClockOffset: () => serverClockOffsetMs,
    broadcastPlayerStatus,
    sendPresenceUpdate,
    sendCurrentTrack: broadcastPlayerStatus,
    sendPlaybackState: sendPresenceUpdate,
    clearSocketTimers,
    getSocket: () => ws
  };

  // Direct aliases on GP.Social
  Object.assign(window.GP.Social, window.GP.Social.Socket);

  // Backward compatibility global exports
  window.connectWS = connectWS;
  window.disconnectWS = disconnectWS;
  window.broadcastPlayerStatus = broadcastPlayerStatus;
  window.sendPresenceUpdate = sendPresenceUpdate;

  Object.defineProperty(window, 'ws', {
    get: () => ws,
    set: (val) => { ws = val; },
    configurable: true
  });

  Object.defineProperty(window, 'wsReconnectTimeout', {
    get: () => wsReconnectTimeout,
    set: (val) => { wsReconnectTimeout = val; },
    configurable: true
  });

  bindPresenceLifecycleListeners();

  // Call connectWS on startup if credentials exist
  if (typeof window !== 'undefined') {
    if (getToken() && getUser()) {
      setTimeout(() => connectWS({ force: false }), 100);
    }
  }

})(typeof window !== 'undefined' ? window : global);
