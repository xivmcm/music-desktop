/**
 * GlassPlayer - Social Friends & Collaboration Module
 * Namespace: window.GP.Social.Friends
 * Manages friend activity feed, Listen Along (joint playback), friend search, and collaborative playlists.
 */

(function (window) {
  'use strict';

  const friendStatuses = new Map(); // friendId -> statusObject
  let mutualFriends = [];          // Mutual friends list
  let friendActivityRefreshTimer = null;
  let lastFriendsLoadError = false;
  let lastFriendsHttpSyncAt = 0;
  let friendsLoadSeq = 0;

  // Find Friends modal cache & race protection
  let cachedAllUsers = null;
  let cachedAllUsersAt = 0;
  let findFriendsReqSeq = 0;
  let findFriendsInputDebounce = null;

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

  function syncCurrentUserFollowing(followingIds) {
    if (!Array.isArray(followingIds)) return;
    const normalized = followingIds.map(id => {
      if (typeof id === 'object' && id !== null) return String(id.id || id._id || '');
      return String(id || '');
    }).filter(Boolean);
    const u = getUser();
    if (u) {
      u.following = normalized;
      if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem('auth_user', JSON.stringify(u)); } catch (_) {}
      }
    }
  }

  function showToast(msg, type, title) {
    const toast = typeof window !== 'undefined' && window.showToastNotification;
    if (typeof toast === 'function') toast(msg, type, title);
  }

  function _formatLastSeen(timestamp) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.formatLastSeen) ||
      (typeof window !== 'undefined' && window.formatLastSeen);
    if (typeof fn === 'function') return fn(timestamp);
    return 'только что';
  }

  function _getFullDateTooltip(timestamp) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.getFullDateTooltip) ||
      (typeof window !== 'undefined' && window.getFullDateTooltip);
    if (typeof fn === 'function') return fn(timestamp);
    return '';
  }

  function _formatUsername(username) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.formatUsername) ||
      (typeof window !== 'undefined' && window.formatUsername);
    if (typeof fn === 'function') return fn(username);
    return `@${username || ''}`;
  }

  function _escapeHTML(str) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.escapeHTML) ||
      (typeof window !== 'undefined' && window.escapeHTML);
    return typeof fn === 'function' ? fn(str) : String(str || '').replace(/[&<>"']/g, '');
  }

  function _getFriendsCacheKey() {
    const u = getUser();
    if (!u) return null;
    const uid = String(u.id || u._id || u.username || 'user').replace(/[^a-z0-9_-]/gi, '_');
    return `gp_mutual_friends_${uid}`;
  }

  // Restore cached mutual friends WITHOUT fake online/playing badges (server/WS will promote live statuses)
  function _restoreCachedFriends() {
    if (mutualFriends.length > 0 || typeof localStorage === 'undefined') return;
    const key = _getFriendsCacheKey();
    if (!key) return;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          mutualFriends = parsed.map(f => ({
            ...f,
            isOnline: false,
            isPlaying: false,
            trackName: '',
            artist: ''
          }));
          mutualFriends.forEach(f => {
            const fId = String(f.id);
            if (!friendStatuses.has(fId)) {
              friendStatuses.set(fId, {
                isOnline: false,
                lastSeen: f.lastSeen || null,
                trackName: '',
                artist: '',
                isPlaying: false,
                fromCache: true,
                source: 'cache',
                ts: 0,
                localReceivedAt: 0
              });
            }
          });
        }
      }
    } catch (e) {}
  }

  async function _fetchBackend(endpoint, options = {}) {
    const fetchFn = (typeof window !== 'undefined' && typeof window.fetch === 'function') ? window.fetch.bind(window) : fetch;
    const primaryUrl = `${getBackendUrl()}${endpoint}`;
    try {
      return await fetchFn(primaryUrl, options);
    } catch (primaryErr) {
      const hasElectron = typeof window !== 'undefined' && Boolean(window.electronAPI);
      const localBridgeUrl = `http://127.0.0.1:19527/api${endpoint}`;
      if (hasElectron && !primaryUrl.includes('127.0.0.1:19527')) {
        try {
          return await fetchFn(localBridgeUrl, options);
        } catch (_) {}
      }
      if (hasElectron && typeof window.electronAPI.nativeAuthRequest === 'function') {
        const ipcRes = await window.electronAPI.nativeAuthRequest({
          url: localBridgeUrl,
          method: options.method || 'GET',
          headers: options.headers || {},
          body: options.body || null,
          timeoutMs: 25000
        });
        if (ipcRes && ipcRes.status) {
          return {
            ok: Boolean(ipcRes.ok),
            status: ipcRes.status,
            json: async () => (typeof ipcRes.data === 'string' ? JSON.parse(ipcRes.data) : ipcRes.data)
          };
        }
      }
      throw primaryErr;
    }
  }

  // Fetch mutual friends and update right sidebar (protected against stale HTTP responses)
  async function loadMutualFriends() {
    const token = getToken();
    if (!token) {
      renderFriendActivity();
      return;
    }

    _restoreCachedFriends();
    if (mutualFriends.length === 0) {
      renderFriendActivity();
    }

    const seq = ++friendsLoadSeq;
    const reqStartedAt = Date.now();

    try {
      const res = await _fetchBackend('/users/friends', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (seq !== friendsLoadSeq) return;

      if (res.status === 200) {
        const data = await res.json();
        if (seq !== friendsLoadSeq) return;
        if (data.status === 'success') {
          lastFriendsLoadError = false;
          lastFriendsHttpSyncAt = Date.now();
          if (Array.isArray(data.myFollowing)) {
            syncCurrentUserFollowing(data.myFollowing);
          }

          mutualFriends = Array.isArray(data.friends) ? data.friends : [];
          const validIds = new Set(mutualFriends.map(f => String(f.id)));

          // Purge removed friends from friendStatuses so ex-friends never keep stale liveStatus
          for (const key of Array.from(friendStatuses.keys())) {
            if (!validIds.has(String(key))) {
              friendStatuses.delete(key);
            }
          }

          const cacheKey = _getFriendsCacheKey();
          if (cacheKey && typeof localStorage !== 'undefined') {
            try {
              const sanitizedCache = mutualFriends.map(f => ({
                id: f.id,
                username: f.username,
                displayName: f.displayName,
                avatarBase64: f.avatarBase64,
                bio: f.bio,
                lastSeen: f.lastSeen || null,
                isOnline: false,
                isPlaying: false,
                trackName: '',
                artist: ''
              }));
              localStorage.setItem(cacheKey, JSON.stringify(sanitizedCache));
            } catch (e) {}
          }

          mutualFriends.forEach(f => {
            const fId = String(f.id);
            const prev = friendStatuses.get(fId);
            // Do NOT let an older HTTP response roll back a fresher WebSocket update received after request start
            const hasNewerWs = Boolean(prev && prev.source === 'ws' && (prev.localReceivedAt || 0) >= reqStartedAt);
            if (!hasNewerWs) {
              friendStatuses.set(fId, {
                isOnline: Boolean(f.isOnline),
                lastSeen: f.isOnline ? new Date() : (f.lastSeen || null),
                trackName: f.trackName || '',
                artist: f.artist || '',
                isPlaying: Boolean(f.isPlaying),
                fromCache: false,
                source: 'http',
                ts: typeof f.statusTs === 'number' ? f.statusTs : Date.now(),
                localReceivedAt: Date.now()
              });
            }
          });
          renderFriendActivity();
        }
      } else {
        renderFriendActivity();
      }
    } catch (error) {
      if (seq !== friendsLoadSeq) return;
      lastFriendsLoadError = true;
      console.error('[Load Mutual Friends Error]:', error);
      renderFriendActivity();
    }
  }

  // Search and play a friend's active track instantly
  async function playFriendTrack(trackName, artist) {
    if (!trackName) return;
    showToast(`Searching: ${trackName} - ${artist || ''}...`, 'info', 'Плеер');

    try {
      let query = `${trackName} ${artist || ''}`.trim();
      let response = await fetch(`${getBackendUrl()}/search?q=${encodeURIComponent(query)}&sources=soundcloud,youtube&page=1&limit=5`);
      if (response.status === 200) {
        let data = await response.json();
        let tracks = data.status === 'success' ? (data.results || data.tracks || []) : [];

        // Fallback: If combined search yielded no results, try searching by trackName alone
        if (tracks.length === 0 && artist) {
          query = trackName.trim();
          response = await fetch(`${getBackendUrl()}/search?q=${encodeURIComponent(query)}&sources=soundcloud,youtube&page=1&limit=5`);
          if (response.status === 200) {
            data = await response.json();
            tracks = data.status === 'success' ? (data.results || data.tracks || []) : [];
          }
        }

        if (tracks.length > 0) {
          const track = tracks[0];
          if (typeof window !== 'undefined') {
            window.playlist = [track];
            window.currentTrackIndex = 0;
            if (typeof window.playTrack === 'function') {
              window.playTrack(0);
            }
          }
          showToast(`Воспроизведение: ${track.title}`, 'success', 'Плеер');
        } else {
          showToast('Трек не найден в медиатеке', 'error', 'Ошибка');
        }
      } else {
        showToast('Не удалось найти трек', 'error', 'Ошибка');
      }
    } catch (err) {
      console.error(err);
      showToast('Ошибка при воспроизведении трека', 'error', 'Ошибка');
    }
  }

  function resolveFriendViewState(friend) {
    const fId = String(friend.id);
    const liveStatus = friendStatuses.get(fId) || friendStatuses.get(friend.id);
    const isOnline = liveStatus !== undefined ? Boolean(liveStatus.isOnline) : Boolean(friend.isOnline);
    const activeTrackName = (liveStatus && liveStatus.trackName) || (isOnline ? friend.trackName : '') || '';
    const activeArtist = (liveStatus && liveStatus.artist) || (isOnline ? friend.artist : '') || '';
    const isPlaying = isOnline && Boolean(activeTrackName) && (
      liveStatus !== undefined ? Boolean(liveStatus.isPlaying) : Boolean(friend.isPlaying)
    );
    const lastSeen = isOnline ? new Date() : ((liveStatus && liveStatus.lastSeen) || friend.lastSeen || null);
    const avatarHash = friend.avatarBase64 ? `${friend.avatarBase64.length}:${friend.avatarBase64.slice(-12)}` : '';
    const sig = `${fId}|${isOnline ? 1 : 0}|${isPlaying ? 1 : 0}|${activeTrackName}|${activeArtist}|${friend.displayName || ''}|${avatarHash}`;
    return { fId, isOnline, isPlaying, activeTrackName, activeArtist, lastSeen, sig };
  }

  function getSortedMutualFriends() {
    return [...mutualFriends].sort((a, b) => {
      const sA = resolveFriendViewState(a);
      const sB = resolveFriendViewState(b);
      if (sA.isOnline !== sB.isOnline) return sA.isOnline ? -1 : 1;
      if (sA.isPlaying !== sB.isPlaying) return sA.isPlaying ? -1 : 1;
      const tA = sA.lastSeen ? new Date(sA.lastSeen).getTime() : 0;
      const tB = sB.lastSeen ? new Date(sB.lastSeen).getTime() : 0;
      return tB - tA;
    });
  }

  // Refresh offline relative timestamps in-place without tearing down DOM or resetting marquee animations
  function refreshRelativeTimestampsInPlace() {
    if (typeof document === 'undefined') return;
    const containerEl = document.getElementById('friend-activity-list');
    if (!containerEl || !containerEl.children || containerEl.children.length === 0) return;

    const byId = new Map(mutualFriends.map(f => [String(f.id), f]));
    for (const item of Array.from(containerEl.children)) {
      const fid = item && item.dataset ? String(item.dataset.friendId || '') : '';
      if (!fid || !byId.has(fid)) continue;
      const st = resolveFriendViewState(byId.get(fid));
      if (!st.isOnline) {
        const badge = typeof item.querySelector === 'function' ? item.querySelector('.friend-status-badge.offline') : null;
        if (badge) {
          badge.textContent = _formatLastSeen(st.lastSeen);
        }
      }
    }
  }

  // Render Friend Activity sidebar panel (preserves DOM & marquee animation when nothing structural changed)
  function renderFriendActivity() {
    if (typeof document === 'undefined') return;
    const containerEl = document.getElementById('friend-activity-list');
    if (!containerEl) return;

    const user = getUser();
    if (!user) {
      containerEl.innerHTML = '<div class="friend-activity-empty">Войдите в аккаунт, чтобы видеть активность друзей</div>';
      return;
    }

    if (mutualFriends.length === 0) {
      _restoreCachedFriends();
    }

    if (mutualFriends.length === 0) {
      if (lastFriendsLoadError) {
        containerEl.innerHTML = '<div class="friend-activity-empty">Не удалось синхронизировать список друзей с сервером.<br><button id="retry-load-friends-btn" class="view-btn" style="margin: 10px auto 0; padding: 5px 14px; font-size: 11px;">Повторить</button></div>';
        const retryBtn = containerEl.querySelector('#retry-load-friends-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', () => {
            lastFriendsLoadError = false;
            loadMutualFriends();
          });
        }
      } else {
        containerEl.innerHTML = '<div class="friend-activity-empty">У вас еще нет взаимных друзей. Нажмите кнопку "+" выше, чтобы найти пользователей.</div>';
      }
      return;
    }

    const sortedFriends = getSortedMutualFriends();

    // Check if existing DOM rows already match order + structural signature (skip rebuild to avoid marquee jump)
    const existingChildren = Array.from(containerEl.children || []);
    if (existingChildren.length === sortedFriends.length && existingChildren.length > 0) {
      let allMatch = true;
      for (let i = 0; i < sortedFriends.length; i++) {
        const st = resolveFriendViewState(sortedFriends[i]);
        const child = existingChildren[i];
        if (!child || !child.dataset || child.dataset.renderSig !== st.sig) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        refreshRelativeTimestampsInPlace();
        return;
      }
    }

    containerEl.innerHTML = '';

    sortedFriends.forEach(friend => {
      const { fId, isOnline, isPlaying, activeTrackName, activeArtist, lastSeen, sig } = resolveFriendViewState(friend);
      const fullDate = _getFullDateTooltip(lastSeen);

      const item = document.createElement('div');
      item.className = 'friend-activity-item';
      item.dataset.friendId = friend.id;
      item.dataset.renderSig = sig;

      // Status avatar
      const avatarHtml = friend.avatarBase64
        ? `<img src="${friend.avatarBase64}" class="friend-avatar" alt="${_escapeHTML(friend.displayName)}" />`
        : `<div class="friend-avatar-placeholder">${(friend.displayName || 'U')[0].toUpperCase()}</div>`;

      // Status description
      let statusText = '';
      if (isOnline) {
        if (isPlaying) {
          statusText = `
            <div class="friend-marquee" title="Слушает: ${_escapeHTML(activeTrackName)} — ${_escapeHTML(activeArtist)} (нажмите, чтобы включить)">
              <span>Слушает: ${_escapeHTML(activeTrackName)} — ${_escapeHTML(activeArtist)}</span>
            </div>
          `;
        } else {
          statusText = '<span class="friend-status-badge online">В сети</span>';
        }
      } else {
        const formatted = _formatLastSeen(lastSeen);
        statusText = `<span class="friend-status-badge offline" title="${_escapeHTML(fullDate)}">${_escapeHTML(formatted)}</span>`;
      }

      item.innerHTML = `
        <div class="friend-avatar-container" title="${isOnline ? 'В сети' : (fullDate ? 'Был(а) в сети: ' + fullDate : 'Не в сети')}">
          ${avatarHtml}
          <div class="friend-status-dot ${isOnline ? 'online' : ''} ${isPlaying ? 'playing' : ''}"></div>
        </div>
        <div class="friend-info">
          <div class="friend-name" title="${_escapeHTML(friend.displayName)} (${_formatUsername(_escapeHTML(friend.username))}) — нажать для просмотра профиля">${_escapeHTML(friend.displayName)}</div>
          <div class="friend-status-text">${statusText}</div>
        </div>
      `;

      // Make clicking on avatar or name open friend's profile
      const avatarEl = item.querySelector('.friend-avatar-container');
      const nameEl = item.querySelector('.friend-name');
      const openProfile = () => {
        if (typeof window !== 'undefined' && typeof window.loadFriendProfile === 'function') {
          window.loadFriendProfile(fId);
        }
      };
      if (avatarEl) {
        avatarEl.style.cursor = 'pointer';
        avatarEl.addEventListener('click', openProfile);
      }
      if (nameEl) {
        nameEl.style.cursor = 'pointer';
        nameEl.addEventListener('click', openProfile);
      }

      if (isPlaying) {
        const marqueeEl = item.querySelector('.friend-marquee');
        if (marqueeEl) {
          marqueeEl.style.cursor = 'pointer';
          marqueeEl.addEventListener('click', (e) => {
            e.stopPropagation();
            playFriendTrack(activeTrackName, activeArtist);
          });
        }
      }

      containerEl.appendChild(item);
    });
  }

  // Sync playlist updates from server
  async function syncPlaylistsFromServer(updatedPlaylistId) {
    const token = getToken();
    if (!token) return;
    try {
      const res = await _fetchBackend('/auth/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 200) {
        const data = await res.json();
        if (data.status === 'success') {
          const u = getUser();
          if (u) {
            u.playlists = data.user.playlists;
            if (Array.isArray(data.user.following)) u.following = data.user.following;
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem('auth_user', JSON.stringify(u));
            }
          }

          if (typeof window !== 'undefined' && typeof window.getStorageKey === 'function') {
            localStorage.setItem(window.getStorageKey('playlists'), JSON.stringify(data.user.playlists));
          }

          if (typeof window !== 'undefined') {
            if (window.activeView === 'playlist-tracks' && window.activePlaylistId === updatedPlaylistId) {
              if (typeof window.openPlaylist === 'function') window.openPlaylist(updatedPlaylistId);
            } else if (window.activeView === 'playlists') {
              if (typeof window.renderPlaylists === 'function') window.renderPlaylists();
            }
          }
        }
      }
    } catch (err) {
      console.error('[Sync Playlists Server Error]:', err);
    }
  }

  function filterUsersByQuery(users, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.displayName && u.displayName.toLowerCase().includes(q))
    );
  }

  function clearFindFriendsCache() {
    cachedAllUsers = null;
    cachedAllUsersAt = 0;
  }

  // Search users in find friends modal (cached instant filtering + cold-start resilient remote refresh)
  async function searchOtherUsers(query, options = {}) {
    const token = getToken();
    if (!token) return;

    const forceRefresh = Boolean(options && options.forceRefresh);
    const cacheFresh = Array.isArray(cachedAllUsers) && (Date.now() - cachedAllUsersAt < 25000);

    if (!forceRefresh && cacheFresh) {
      renderFindFriendsList(filterUsersByQuery(cachedAllUsers, query));
      return;
    }

    const findFriendsList = typeof document !== 'undefined' ? document.getElementById('find-friends-list') : null;
    if (findFriendsList && (!cachedAllUsers || cachedAllUsers.length === 0)) {
      findFriendsList.innerHTML = '<div class="find-friends-loading">Загрузка пользователей...<br><span>Если сервер пробуждается, это займёт несколько секунд</span></div>';
    } else if (Array.isArray(cachedAllUsers)) {
      renderFindFriendsList(filterUsersByQuery(cachedAllUsers, query));
    }

    const seq = ++findFriendsReqSeq;

    try {
      const res = await _fetchBackend('/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (seq !== findFriendsReqSeq) return;

      if (res.status === 200) {
        const data = await res.json();
        if (seq !== findFriendsReqSeq) return;
        if (data.status === 'success') {
          if (Array.isArray(data.myFollowing)) {
            syncCurrentUserFollowing(data.myFollowing);
          }
          cachedAllUsers = Array.isArray(data.users) ? data.users : [];
          cachedAllUsersAt = Date.now();

          const liveInput = typeof document !== 'undefined' ? document.getElementById('find-friends-search') : null;
          const activeQuery = liveInput ? liveInput.value.trim() : query;
          renderFindFriendsList(filterUsersByQuery(cachedAllUsers, activeQuery));
        }
      } else if (findFriendsList) {
        findFriendsList.innerHTML = '<div class="find-friends-loading">Сервер пробуждается или временно недоступен.<br><button id="retry-find-friends-btn" class="view-btn" style="margin: 10px auto 0; padding: 5px 14px; font-size: 11px;">Повторить</button></div>';
        const retryBtn = findFriendsList.querySelector('#retry-find-friends-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', () => searchOtherUsers(query, { forceRefresh: true }));
        }
      }
    } catch (error) {
      if (seq !== findFriendsReqSeq) return;
      console.error('[Search Users Error]:', error);
      if (findFriendsList) {
        findFriendsList.innerHTML = '<div class="find-friends-loading">Не удалось подключиться к серверу.<br><button id="retry-find-friends-btn" class="view-btn" style="margin: 10px auto 0; padding: 5px 14px; font-size: 11px;">Повторить</button></div>';
        const retryBtn = findFriendsList.querySelector('#retry-find-friends-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', () => searchOtherUsers(query, { forceRefresh: true }));
        }
      }
    }
  }

  function refreshFindFriendsModal() {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('find-friends-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    const input = document.getElementById('find-friends-search');
    const q = (input && typeof input.value === 'string') ? input.value.trim() : '';
    searchOtherUsers(q, { forceRefresh: true });
  }

  function updateFindFriendsRowPresence(userId, status) {
    if (!userId || !status) return;
    const uidStr = String(userId);
    if (Array.isArray(cachedAllUsers)) {
      const cached = cachedAllUsers.find(u => String(u.id) === uidStr);
      if (cached) {
        cached.isOnline = Boolean(status.isOnline);
        cached.lastSeen = status.isOnline ? new Date() : (status.lastSeen || cached.lastSeen);
      }
    }
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('find-friends-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    const list = document.getElementById('find-friends-list');
    if (!list || typeof list.querySelector !== 'function') return;
    const statusEl = list.querySelector(`[data-user-status-id="${uidStr}"]`);
    if (!statusEl) return;

    const isOnline = Boolean(status.isOnline);
    const lastSeen = isOnline ? new Date() : (status.lastSeen || null);
    const fullDate = _getFullDateTooltip(lastSeen);
    statusEl.innerHTML = isOnline
      ? '<span style="color: #30d158; font-weight: 500;">в сети</span>'
      : `<span style="opacity: 0.65;" title="${_escapeHTML(fullDate)}">${_escapeHTML(_formatLastSeen(lastSeen))}</span>`;
  }

  // Render users list in find friends modal
  function renderFindFriendsList(users) {
    if (typeof document === 'undefined') return;
    const findFriendsList = document.getElementById('find-friends-list');
    if (!findFriendsList) return;

    if (!users || users.length === 0) {
      findFriendsList.innerHTML = '<div style="text-align: center; color: var(--text-dim); font-size: 12px; padding: 20px;">Пользователи не найдены</div>';
      return;
    }

    const currentUser = getUser();
    findFriendsList.innerHTML = '';

    const sortedUsers = [...users].sort((a, b) => {
      if (Boolean(a.isOnline) !== Boolean(b.isOnline)) return a.isOnline ? -1 : 1;
      if (Boolean(a.isMutual) !== Boolean(b.isMutual)) return a.isMutual ? -1 : 1;
      return String(a.displayName || '').localeCompare(String(b.displayName || ''));
    });

    sortedUsers.forEach(user => {
      const uidStr = String(user.id);
      const isSelf = currentUser && String(currentUser.id || currentUser._id) === uidStr;
      const fallbackFollowing = currentUser && Array.isArray(currentUser.following) && currentUser.following.some(f => {
        const fId = typeof f === 'object' && f !== null ? (f.id || f._id) : f;
        return String(fId) === uidStr;
      });
      // Prefer server-authoritative boolean so buttons never lag after server wake-up
      const isFollowing = typeof user.isFollowing === 'boolean' ? user.isFollowing : Boolean(fallbackFollowing);
      const isFollowedBy = typeof user.isFollowedBy === 'boolean' ? user.isFollowedBy : false;
      const isMutual = typeof user.isMutual === 'boolean' ? user.isMutual : (isFollowing && isFollowedBy);

      const liveStatus = friendStatuses.get(uidStr) || friendStatuses.get(user.id);
      const useLive = Boolean(liveStatus && liveStatus.source === 'ws');
      const isOnline = isSelf ? true : (useLive ? Boolean(liveStatus.isOnline) : Boolean(user.isOnline));
      const lastSeen = isSelf ? new Date() : ((useLive && liveStatus.lastSeen) || (isOnline ? new Date() : user.lastSeen));
      const fullDate = _getFullDateTooltip(lastSeen);
      const statusHtml = isOnline
        ? '<span style="color: #30d158; font-weight: 500;">в сети</span>'
        : `<span style="opacity: 0.65;" title="${_escapeHTML(fullDate)}">${_escapeHTML(_formatLastSeen(lastSeen))}</span>`;

      let relationPill = '';
      if (!isSelf && isMutual) {
        relationPill = '<span class="user-relation-pill mutual">Взаимно</span>';
      } else if (!isSelf && isFollowedBy && !isFollowing) {
        relationPill = '<span class="user-relation-pill follower">Подписан на вас</span>';
      }

      const row = document.createElement('div');
      row.className = 'user-search-row';
      row.dataset.userRowId = uidStr;
      row.innerHTML = `
        <div class="user-search-info user-search-clickable" title="Открыть профиль">
          ${user.avatarBase64 ? `<img src="${user.avatarBase64}" class="user-search-avatar" alt="">` : `<div class="user-search-avatar user-search-avatar-placeholder">${(user.displayName || 'U')[0].toUpperCase()}</div>`}
          <div class="user-search-copy">
            <span class="user-search-name-line">
              <span class="user-search-name">${_escapeHTML(user.displayName)}</span>
              ${relationPill}
            </span>
            <span class="user-search-username">${_formatUsername(_escapeHTML(user.username))} • <span class="user-search-status" data-user-status-id="${uidStr}">${statusHtml}</span></span>
          </div>
        </div>
        ${isSelf ? '' : `<button class="follow-btn ${isFollowing ? 'following' : ''}" data-user-id="${uidStr}">${isFollowing ? 'Подписан' : 'Подписаться'}</button>`}
      `;

      const clickableInfo = row.querySelector('.user-search-info');
      if (clickableInfo) {
        clickableInfo.addEventListener('click', () => {
          const modal = document.getElementById('find-friends-modal');
          if (modal) modal.classList.add('hidden');
          if (typeof window !== 'undefined' && typeof window.loadFriendProfile === 'function') {
            window.loadFriendProfile(uidStr);
          }
        });
      }

      const followBtn = row.querySelector('.follow-btn');
      if (followBtn) {
        followBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const btn = e.currentTarget || e.target;
          if (btn.dataset.pending === '1') return;

          const targetId = btn.dataset.userId;
          const token = getToken();
          if (!token) return;

          btn.dataset.pending = '1';
          btn.disabled = true;
          const prevText = btn.textContent;
          btn.textContent = '...';

          try {
            const fRes = await _fetchBackend(`/users/follow/${targetId}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              }
            });
            if (fRes.status === 200) {
              const fData = await fRes.json();
              if (fData.status === 'success') {
                syncCurrentUserFollowing(fData.following);

                // Keep cached Find Friends entry synchronized immediately
                if (Array.isArray(cachedAllUsers)) {
                  const targetEntry = cachedAllUsers.find(u => String(u.id) === String(targetId));
                  if (targetEntry) {
                    targetEntry.isFollowing = Boolean(fData.isFollowing);
                    targetEntry.isMutual = Boolean(fData.isMutual);
                  }
                }

                btn.classList.toggle('following', Boolean(fData.isFollowing));
                btn.textContent = fData.isFollowing ? 'Подписан' : 'Подписаться';

                // Update relation pill inline
                const nameLine = row.querySelector('.user-search-name-line');
                if (nameLine) {
                  const oldPill = nameLine.querySelector('.user-relation-pill');
                  if (oldPill) oldPill.remove();
                  if (fData.isMutual) {
                    const pill = document.createElement('span');
                    pill.className = 'user-relation-pill mutual';
                    pill.textContent = 'Взаимно';
                    nameLine.appendChild(pill);
                  } else if (isFollowedBy && !fData.isFollowing) {
                    const pill = document.createElement('span');
                    pill.className = 'user-relation-pill follower';
                    pill.textContent = 'Подписан на вас';
                    nameLine.appendChild(pill);
                  }
                }

                await loadMutualFriends();
              } else {
                btn.textContent = prevText;
              }
            } else {
              btn.textContent = prevText;
            }
          } catch (err) {
            console.error('[Toggle Follow Error]:', err);
            btn.textContent = prevText;
            showToast('Не удалось обновить подписку', 'error', 'Друзья');
          } finally {
            btn.dataset.pending = '0';
            btn.disabled = false;
          }
        });
      }

      findFriendsList.appendChild(row);
    });
  }

  // Collaborative Playlist Modal
  function openCollabModal(playlistId) {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('collab-modal');
    if (!modal) return;

    const friendsListContainer = document.getElementById('collab-friends-list');
    if (!friendsListContainer) return;
    friendsListContainer.innerHTML = '';

    const getPls = (typeof window !== 'undefined' && window.getPlaylists) || (() => []);
    const playlists = getPls();
    const pl = playlists.find(p => p.id === playlistId);
    if (!pl) return;

    const activeCollabIds = pl.collaborators || [];
    const isPrivateCheckbox = document.getElementById('collab-is-private-checkbox');
    if (isPrivateCheckbox) {
      isPrivateCheckbox.checked = Boolean(pl.isPrivate);
    }

    if (mutualFriends.length === 0) {
      friendsListContainer.innerHTML = '<div style="text-align: center; color: var(--text-dim); font-size: 12px; padding: 20px;">У вас пока нет взаимных друзей для добавления в совместный плейлист.</div>';
    } else {
      mutualFriends.forEach(friend => {
        const isChecked = activeCollabIds.includes(friend.id);
        const row = document.createElement('div');
        row.className = 'user-search-row';
        row.style.background = 'transparent';
        row.style.border = 'none';
        row.style.padding = '6px 0';
        row.innerHTML = `
          <div class="user-search-info">
            ${friend.avatarBase64 ? `<img src="${friend.avatarBase64}" style="width: 28px; height: 28px; border-radius:50%;" />` : `<div style="width: 28px; height: 28px; border-radius:50%; background:#3a3f50; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:600; color:#fff;">${(friend.displayName || 'U')[0].toUpperCase()}</div>`}
            <span style="font-size:13px; color:var(--text-color);">${_escapeHTML(friend.displayName)}</span>
          </div>
          <input type="checkbox" class="collab-friend-checkbox" data-friend-id="${friend.id}" ${isChecked ? 'checked' : ''} style="width:16px; height:16px; cursor:pointer;" />
        `;
        friendsListContainer.appendChild(row);
      });
    }

    const saveBtn = document.getElementById('save-collab-btn');
    if (saveBtn) {
      const newSaveBtn = saveBtn.cloneNode(true);
      if (saveBtn.parentNode) saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);

      newSaveBtn.addEventListener('click', () => {
        const checkboxes = friendsListContainer.querySelectorAll('.collab-friend-checkbox');
        const selectedIds = [];
        checkboxes.forEach(cb => {
          if (cb.checked) selectedIds.push(cb.dataset.friendId);
        });

        if (isPrivateCheckbox) {
          pl.isPrivate = isPrivateCheckbox.checked;
        }
        pl.isCollaborative = selectedIds.length > 0;
        pl.collaborators = selectedIds;

        if (typeof window !== 'undefined' && typeof window.savePlaylists === 'function') {
          window.savePlaylists(playlists, true);
        }
        modal.classList.add('hidden');
        showToast('Настройки доступа сохранены', 'success', 'Совместные плейлисты');
        if (typeof window !== 'undefined' && typeof window.openPlaylist === 'function') {
          window.openPlaylist(playlistId);
        }
      });
    }

    modal.classList.remove('hidden');
  }

  // Bind Listeners
  function initSocialUIEventListeners() {
    if (typeof document === 'undefined') return;

    // Collaborative Modal Close Button
    const closeCollabBtn = document.getElementById('close-collab-modal-btn');
    if (closeCollabBtn) {
      closeCollabBtn.addEventListener('click', () => {
        const modal = document.getElementById('collab-modal');
        if (modal) modal.classList.add('hidden');
      });
    }

    // Collapsible Friend Activity sidebar trigger
    const toggleActivityBtn = document.getElementById('toggle-friend-activity-btn');
    const activityPanel = document.getElementById('friend-activity-panel');
    const closeActivityBtn = document.getElementById('close-friend-activity-btn');

    if (toggleActivityBtn && activityPanel) {
      toggleActivityBtn.addEventListener('click', () => {
        activityPanel.classList.toggle('hidden');
        toggleActivityBtn.classList.toggle('active');
        const isHidden = activityPanel.classList.contains('hidden');
        toggleActivityBtn.style.color = isHidden ? 'var(--text-dim)' : 'var(--accent-color)';
        if (!isHidden) {
          renderFriendActivity();
          if (getUser()) loadMutualFriends();
        }
      });
    }

    if (closeActivityBtn && activityPanel) {
      closeActivityBtn.addEventListener('click', () => {
        activityPanel.classList.add('hidden');
        if (toggleActivityBtn) {
          toggleActivityBtn.classList.remove('active');
          toggleActivityBtn.style.color = 'var(--text-dim)';
        }
      });
    }

    // Dismiss Friend Activity when clicking outside on mobile devices
    document.addEventListener('click', (e) => {
      if (typeof window !== 'undefined' && window.innerWidth <= 768 && activityPanel && !activityPanel.classList.contains('hidden')) {
        const clickedInsidePanel = activityPanel.contains(e.target);
        const clickedToggleBtn = toggleActivityBtn && toggleActivityBtn.contains(e.target);
        const clickedFindFriendsModal = document.getElementById('find-friends-modal')?.contains(e.target);
        if (!clickedInsidePanel && !clickedToggleBtn && !clickedFindFriendsModal) {
          activityPanel.classList.add('hidden');
          if (toggleActivityBtn) {
            toggleActivityBtn.classList.remove('active');
            toggleActivityBtn.style.color = 'var(--text-dim)';
          }
        }
      }
    });

    // Find Friends Modal search & toggles
    const findFriendsBtn = document.getElementById('find-friends-btn');
    const findFriendsModal = document.getElementById('find-friends-modal');
    const closeFindFriendsBtn = document.getElementById('close-find-friends-modal-btn');
    const findFriendsSearchInput = document.getElementById('find-friends-search');

    if (findFriendsBtn) {
      findFriendsBtn.addEventListener('click', () => {
        if (!getUser()) {
          showToast('Войдите в аккаунт для поиска друзей');
          return;
        }
        if (findFriendsModal) findFriendsModal.classList.remove('hidden');
        if (findFriendsSearchInput) findFriendsSearchInput.value = '';
        searchOtherUsers('', { forceRefresh: true });
      });
    }

    if (closeFindFriendsBtn && findFriendsModal) {
      closeFindFriendsBtn.addEventListener('click', () => {
        findFriendsModal.classList.add('hidden');
      });
    }

    if (findFriendsSearchInput) {
      findFriendsSearchInput.addEventListener('input', (e) => {
        const q = e.target.value.trim();
        if (Array.isArray(cachedAllUsers)) {
          renderFindFriendsList(filterUsersByQuery(cachedAllUsers, q));
          return;
        }
        if (findFriendsInputDebounce) clearTimeout(findFriendsInputDebounce);
        findFriendsInputDebounce = setTimeout(() => {
          searchOtherUsers(q);
        }, 250);
      });
    }

    // Initialize Friend Activity panel state immediately on load
    renderFriendActivity();
    if (getUser()) {
      loadMutualFriends();
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initSocialUIEventListeners);
    } else {
      initSocialUIEventListeners();
    }
  }

  // Smart periodic refresh: update relative timestamps in-place every 30s; fallback HTTP sync every 90s when WS is connected (or 30s if offline)
  if (typeof window !== 'undefined') {
    if (friendActivityRefreshTimer) clearInterval(friendActivityRefreshTimer);
    friendActivityRefreshTimer = setInterval(() => {
      if (!getUser()) return;
      refreshRelativeTimestampsInPlace();
      const wsConnected = Boolean(window.GP?.Social?.Socket?.isConnected?.());
      const syncThresholdMs = wsConnected ? 90000 : 30000;
      if (Date.now() - lastFriendsHttpSyncAt >= syncThresholdMs) {
        loadMutualFriends();
      }
    }, 30000);
  }

  // --- Namespace & Export ---
  window.GP = window.GP || {};
  window.GP.Social = window.GP.Social || {};
  window.GP.Social.Friends = {
    loadMutualFriends,
    renderFriendActivity,
    playFriendTrack,
    openCollabModal,
    syncPlaylistsFromServer,
    searchOtherUsers,
    renderFindFriendsList,
    refreshFindFriendsModal,
    updateFindFriendsRowPresence,
    clearFindFriendsCache,
    fetchBackend: _fetchBackend,
    getStatuses: () => friendStatuses,
    getMutualFriends: () => mutualFriends
  };

  // Direct aliases on GP.Social
  Object.assign(window.GP.Social, window.GP.Social.Friends);

  // Backward compatibility global exports
  window.loadMutualFriends = loadMutualFriends;
  window.renderFriendActivity = renderFriendActivity;
  window.playFriendTrack = playFriendTrack;
  window.openCollabModal = openCollabModal;
  window.syncPlaylistsFromServer = syncPlaylistsFromServer;
  window.searchOtherUsers = searchOtherUsers;
  window.renderFindFriendsList = renderFindFriendsList;
  window.fetchBackend = _fetchBackend;

  Object.defineProperty(window, 'friendStatuses', {
    get: () => friendStatuses,
    configurable: true
  });

  Object.defineProperty(window, 'mutualFriends', {
    get: () => mutualFriends,
    set: (val) => { mutualFriends = val; },
    configurable: true
  });

})(typeof window !== 'undefined' ? window : global);
