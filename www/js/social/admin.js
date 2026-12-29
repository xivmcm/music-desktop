/**
 * GlassPlayer - Zero-Trust Server-Gated Admin Panel Module
 * Namespace: window.GP.Social.Admin
 * UI is rendered ONLY when backend verifies admin status (currentUser.isAdmin === true).
 * All privileged data endpoints are strictly enforced server-side via JWT + adminMiddleware.
 */

(function (window) {
  'use strict';

  let cachedOverview = null;
  let cachedDirectoryUsers = [];
  let activeFilter = 'all';
  let activeQuery = '';

  function getBackendUrl() {
    return (typeof window !== 'undefined' && window.BACKEND_URL) ||
      (typeof window !== 'undefined' && window.API_URL ? `${window.API_URL}/api` : 'https://music-backend-iyni.onrender.com/api');
  }

  function getUser() {
    let u = (window.GP && window.GP.Social && window.GP.Social.Auth && window.GP.Social.Auth.getCurrentUser && window.GP.Social.Auth.getCurrentUser()) ||
      (typeof window !== 'undefined' && (window.currentUser || window.authUser));
    if (!u && typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem('auth_user');
        if (stored) u = JSON.parse(stored);
      } catch (_) {}
    }
    return u;
  }

  function getToken() {
    let t = (window.GP && window.GP.Social && window.GP.Social.Auth && window.GP.Social.Auth.getToken && window.GP.Social.Auth.getToken()) ||
      (typeof window !== 'undefined' && (window.token || window.authToken));
    if (!t && typeof localStorage !== 'undefined') {
      try {
        t = localStorage.getItem('auth_token') || localStorage.getItem('token') || localStorage.getItem('gp_token');
      } catch (_) {}
    }
    return t;
  }

  function isCurrentUserAdmin() {
    const u = getUser();
    return Boolean(u && u.isAdmin === true);
  }

  function escapeHTML(str) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.escapeHTML) ||
      (typeof window !== 'undefined' && window.escapeHTML);
    return typeof fn === 'function' ? fn(str) : String(str || '').replace(/[&<>"']/g, '');
  }

  function formatLastSeen(ts) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.formatLastSeen) ||
      (typeof window !== 'undefined' && window.formatLastSeen);
    return typeof fn === 'function' ? fn(ts) : '';
  }

  function formatUsername(u) {
    const fn = (window.GP && window.GP.Utils && window.GP.Utils.formatUsername) ||
      (typeof window !== 'undefined' && window.formatUsername);
    return typeof fn === 'function' ? fn(u) : `@${u || ''}`;
  }

  function showToast(msg, type, title) {
    const toast = typeof window !== 'undefined' && window.showToastNotification;
    if (typeof toast === 'function') toast(msg, type, title);
  }

  function formatUptime(sec) {
    const total = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}ч ${m}м`;
    if (m > 0) return `${m}м ${s}с`;
    return `${s}с`;
  }

  async function adminFetch(endpoint) {
    const token = getToken();
    if (!token) throw new Error('Not authenticated');
    const headers = { 'Authorization': `Bearer ${token}` };
    const fetchBackendFn = (window.GP && window.GP.Social && window.GP.Social.Friends && window.GP.Social.Friends.fetchBackend) ||
      (typeof window !== 'undefined' && window.fetchBackend);
    const res = typeof fetchBackendFn === 'function'
      ? await fetchBackendFn(endpoint, { headers })
      : await fetch(`${getBackendUrl()}${endpoint}`, { headers });
    const data = await res.json();
    if (!res.ok || data.status !== 'success') {
      throw new Error(data.message || `HTTP ${res.status}`);
    }
    return data;
  }

  async function fetchOverview() {
    return adminFetch('/admin/overview');
  }

  async function fetchUsers(query = '') {
    const qs = query ? `?q=${encodeURIComponent(query)}` : '';
    return adminFetch(`/admin/users${qs}`);
  }

  async function fetchUserHiddenData(userId) {
    if (!userId) throw new Error('Missing user ID');
    return adminFetch(`/admin/users/${encodeURIComponent(userId)}/hidden-data`);
  }

  function syncAdminEntrypoints() {
    if (typeof document === 'undefined') return;
    const isAdmin = isCurrentUserAdmin();

    const sidebarBtn = document.getElementById('open-admin-panel-btn');
    if (sidebarBtn) {
      sidebarBtn.classList.toggle('hidden', !isAdmin);
    }

    const profileBtn = document.getElementById('profile-admin-panel-btn');
    if (profileBtn) {
      profileBtn.classList.toggle('hidden', !isAdmin);
    }
  }

  function renderAdminUsersList(container) {
    if (!container) return;

    const q = activeQuery.trim().toLowerCase();
    const filtered = cachedDirectoryUsers.filter(u => {
      if (activeFilter === 'online' && !u.isOnline) return false;
      if (activeFilter === 'hidden_likes' && !u.hideLikes) return false;
      if (activeFilter === 'private_playlists' && !(u.privatePlaylistsCount > 0)) return false;
      if (q) {
        const hay = `${u.displayName || ''} ${u.username || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = '<div class="admin-empty-state">Нет пользователей по выбранному фильтру</div>';
      return;
    }

    container.innerHTML = '';
    filtered.forEach(u => {
      const uid = String(u.id);
      const hasHidden = Boolean(u.hideLikes) || (u.privatePlaylistsCount > 0);
      const row = document.createElement('div');
      row.className = 'admin-user-row';

      const avatarHtml = u.avatarBase64
        ? `<img src="${u.avatarBase64}" class="admin-user-avatar" alt="">`
        : `<div class="admin-user-avatar admin-user-avatar-placeholder">${(u.displayName || 'U')[0].toUpperCase()}</div>`;

      const statusHtml = u.isOnline
        ? (u.isPlaying && u.trackName
            ? `<span class="admin-status-live">Слушает: ${escapeHTML(u.trackName)}${u.artist ? ` — ${escapeHTML(u.artist)}` : ''}</span>`
            : '<span class="admin-status-online">В сети</span>')
        : `<span class="admin-status-offline">${escapeHTML(formatLastSeen(u.lastSeen))}</span>`;

      const likesBadge = u.hideLikes
        ? `<span class="admin-badge hidden-likes" title="Лайки скрыты пользователем"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>Скрыто: ${u.likedTracksCount}</span>`
        : `<span class="admin-badge">Лайков: ${u.likedTracksCount}</span>`;

      const plBadge = u.privatePlaylistsCount > 0
        ? `<span class="admin-badge private-pl" title="Приватных плейлистов: ${u.privatePlaylistsCount}">Плейлистов: ${u.playlistsCount} (прив.: ${u.privatePlaylistsCount})</span>`
        : `<span class="admin-badge">Плейлистов: ${u.playlistsCount}</span>`;

      row.innerHTML = `
        <div class="admin-user-main">
          <div class="admin-avatar-wrap">
            ${avatarHtml}
            <span class="admin-online-dot ${u.isOnline ? 'online' : ''} ${u.isOnline && u.isPlaying ? 'playing' : ''}"></span>
          </div>
          <div class="admin-user-meta">
            <div class="admin-user-title-line">
              <span class="admin-user-name">${escapeHTML(u.displayName)}</span>
              <span class="admin-user-username">${escapeHTML(formatUsername(u.username))}</span>
            </div>
            <div class="admin-user-subline">${statusHtml}</div>
            <div class="admin-user-badges">
              ${likesBadge}
              ${plBadge}
            </div>
          </div>
        </div>
        <div class="admin-user-actions">
          <button type="button" class="admin-action-btn" data-admin-action="profile" data-uid="${uid}">Профиль</button>
          ${hasHidden ? `<button type="button" class="admin-action-btn primary" data-admin-action="reveal" data-uid="${uid}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            Раскрыть
          </button>` : ''}
        </div>
      `;

      const profileBtn = row.querySelector('[data-admin-action="profile"]');
      if (profileBtn) {
        profileBtn.addEventListener('click', () => {
          if (typeof window.loadFriendProfile === 'function') {
            window.loadFriendProfile(uid);
          }
        });
      }

      const revealBtn = row.querySelector('[data-admin-action="reveal"]');
      if (revealBtn) {
        revealBtn.addEventListener('click', () => {
          if (typeof window.loadFriendProfile === 'function') {
            window.loadFriendProfile(uid, { autoRevealAdmin: true });
          }
        });
      }

      container.appendChild(row);
    });
  }

  function renderAdminView() {
    if (typeof document === 'undefined') return;
    const tracksContainer = document.getElementById('tracks-container');
    if (!tracksContainer) return;

    const srv = (cachedOverview && cachedOverview.server) || {};
    const onlineUsers = (cachedOverview && Array.isArray(cachedOverview.onlineUsers)) ? cachedOverview.onlineUsers : [];

    tracksContainer.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'admin-panel-wrap';
    wrap.innerHTML = `
      <div class="view-header admin-view-header">
        <div class="view-header-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span>Панель администратора</span>
        </div>
        <button type="button" id="admin-refresh-btn" class="admin-action-btn">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          Обновить
        </button>
      </div>

      <div class="admin-stats-grid">
        <div class="admin-stat-card">
          <span class="admin-stat-label">Онлайн сейчас</span>
          <span class="admin-stat-value accent">${srv.onlineUsersCount ?? 0}</span>
        </div>
        <div class="admin-stat-card">
          <span class="admin-stat-label">WS-подключений</span>
          <span class="admin-stat-value">${srv.activeSocketCount ?? 0}</span>
        </div>
        <div class="admin-stat-card">
          <span class="admin-stat-label">Пользователей</span>
          <span class="admin-stat-value">${srv.totalUsersCount ?? cachedDirectoryUsers.length}</span>
        </div>
        <div class="admin-stat-card">
          <span class="admin-stat-label">Плейлистов</span>
          <span class="admin-stat-value">${srv.totalPlaylistsCount ?? 0}</span>
        </div>
        <div class="admin-stat-card">
          <span class="admin-stat-label">Аптайм Render</span>
          <span class="admin-stat-value">${formatUptime(srv.uptime)}</span>
        </div>
      </div>

      <div class="admin-section-card">
        <div class="admin-section-head">
          <h3>Сейчас онлайн (${onlineUsers.length})</h3>
        </div>
        <div id="admin-online-list" class="admin-online-list"></div>
      </div>

      <div class="admin-section-card">
        <div class="admin-section-head">
          <h3>Все пользователи (${cachedDirectoryUsers.length})</h3>
          <div class="admin-filter-pills" role="group">
            <button type="button" class="admin-filter-pill ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">Все</button>
            <button type="button" class="admin-filter-pill ${activeFilter === 'online' ? 'active' : ''}" data-filter="online">Онлайн</button>
            <button type="button" class="admin-filter-pill ${activeFilter === 'hidden_likes' ? 'active' : ''}" data-filter="hidden_likes">Скрытые лайки</button>
            <button type="button" class="admin-filter-pill ${activeFilter === 'private_playlists' ? 'active' : ''}" data-filter="private_playlists">Приватные плейлисты</button>
          </div>
        </div>
        <div class="admin-search-bar">
          <input type="text" id="admin-users-search-input" placeholder="Поиск по имени или @username..." value="${escapeHTML(activeQuery)}" autocomplete="off">
        </div>
        <div id="admin-users-directory" class="admin-users-directory"></div>
      </div>
    `;

    tracksContainer.appendChild(wrap);

    // Render live online users section
    const onlineListEl = wrap.querySelector('#admin-online-list');
    if (onlineListEl) {
      if (onlineUsers.length === 0) {
        onlineListEl.innerHTML = '<div class="admin-empty-state">Сейчас нет активных подключений</div>';
      } else {
        onlineUsers.forEach(u => {
          const uid = String(u.id);
          const chip = document.createElement('div');
          chip.className = 'admin-online-card';
          const avatarHtml = u.avatarBase64
            ? `<img src="${u.avatarBase64}" class="admin-user-avatar" alt="">`
            : `<div class="admin-user-avatar admin-user-avatar-placeholder">${(u.displayName || 'U')[0].toUpperCase()}</div>`;
          const trackLine = (u.isPlaying && u.trackName)
            ? `<button type="button" class="admin-live-track-btn" title="Включить этот трек">Слушает: <strong>${escapeHTML(u.trackName)}</strong>${u.artist ? ` — ${escapeHTML(u.artist)}` : ''}</button>`
            : '<span class="admin-status-online">В сети (не играет)</span>';

          chip.innerHTML = `
            <div class="admin-online-card-left">
              <div class="admin-avatar-wrap">
                ${avatarHtml}
                <span class="admin-online-dot online ${u.isPlaying ? 'playing' : ''}"></span>
              </div>
              <div class="admin-user-meta">
                <span class="admin-user-name">${escapeHTML(u.displayName)} <span class="admin-user-username">${escapeHTML(formatUsername(u.username))}</span></span>
                ${trackLine}
              </div>
            </div>
            <div class="admin-user-actions">
              <button type="button" class="admin-action-btn" data-open-profile="${uid}">Профиль</button>
              ${u.hideLikes ? `<button type="button" class="admin-action-btn primary" data-open-reveal="${uid}">Лайки</button>` : ''}
            </div>
          `;

          const trackBtn = chip.querySelector('.admin-live-track-btn');
          if (trackBtn && u.trackName) {
            trackBtn.addEventListener('click', () => {
              if (typeof window.playFriendTrack === 'function') {
                window.playFriendTrack(u.trackName, u.artist || '');
              }
            });
          }
          const openBtn = chip.querySelector('[data-open-profile]');
          if (openBtn) {
            openBtn.addEventListener('click', () => {
              if (typeof window.loadFriendProfile === 'function') window.loadFriendProfile(uid);
            });
          }
          const revBtn = chip.querySelector('[data-open-reveal]');
          if (revBtn) {
            revBtn.addEventListener('click', () => {
              if (typeof window.loadFriendProfile === 'function') window.loadFriendProfile(uid, { autoRevealAdmin: true });
            });
          }
          onlineListEl.appendChild(chip);
        });
      }
    }

    const dirEl = wrap.querySelector('#admin-users-directory');
    renderAdminUsersList(dirEl);

    const refreshBtn = wrap.querySelector('#admin-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => openAdminPanel({ skipHistory: true }));
    }

    const searchInput = wrap.querySelector('#admin-users-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        activeQuery = e.target.value || '';
        renderAdminUsersList(dirEl);
      });
    }

    wrap.querySelectorAll('.admin-filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        activeFilter = pill.dataset.filter || 'all';
        wrap.querySelectorAll('.admin-filter-pill').forEach(p => p.classList.toggle('active', p === pill));
        renderAdminUsersList(dirEl);
      });
    });

    tracksContainer.classList.remove('hidden');
  }

  async function openAdminPanel(options = {}) {
    if (!isCurrentUserAdmin()) {
      return false;
    }

    if (typeof window !== 'undefined') {
      window.activeView = 'admin';
      if (!options.skipHistory && window.GP?.NavigationHistory?.push) {
        window.GP.NavigationHistory.push({ view: 'admin' });
      }
    }

    if (typeof document === 'undefined') return true;
    const welcomeScreen = document.getElementById('welcome-screen');
    const usersContainer = document.getElementById('users-search-results');
    const tracksContainer = document.getElementById('tracks-container');
    const loadingIndicator = document.getElementById('loading-indicator');

    if (welcomeScreen) welcomeScreen.classList.add('hidden');
    if (usersContainer) usersContainer.classList.add('hidden');
    if (tracksContainer) tracksContainer.classList.add('hidden');
    if (loadingIndicator) loadingIndicator.classList.remove('hidden');

    if (typeof window.updateActiveTab === 'function') {
      window.updateActiveTab(null);
    }

    try {
      const [overviewRes, usersRes] = await Promise.all([
        fetchOverview(),
        fetchUsers()
      ]);
      cachedOverview = overviewRes;
      cachedDirectoryUsers = Array.isArray(usersRes.users) ? usersRes.users : [];
      if (loadingIndicator) loadingIndicator.classList.add('hidden');
      renderAdminView();
      return true;
    } catch (err) {
      if (loadingIndicator) loadingIndicator.classList.add('hidden');
      console.error('[Admin Panel Load Error]:', err);
      showToast('Не удалось загрузить панель администратора', 'error', 'Админ');
      if (tracksContainer) {
        tracksContainer.innerHTML = `<div class="welcome-state"><h2>Доступ запрещён или сервер недоступен</h2><p>${escapeHTML(err.message)}</p></div>`;
        tracksContainer.classList.remove('hidden');
      }
      return false;
    }
  }

  function initAdminUI() {
    if (typeof document !== 'undefined') {
      const sidebarBtn = document.getElementById('open-admin-panel-btn');
      if (sidebarBtn && !sidebarBtn.dataset.gpAdminBound) {
        sidebarBtn.dataset.gpAdminBound = '1';
        sidebarBtn.addEventListener('click', () => openAdminPanel());
      }
    }
    syncAdminEntrypoints();
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('gp:auth-synced', syncAdminEntrypoints);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAdminUI);
    } else {
      initAdminUI();
    }
  }

  window.GP = window.GP || {};
  window.GP.Social = window.GP.Social || {};
  window.GP.Social.Admin = {
    isCurrentUserAdmin,
    fetchOverview,
    fetchUsers,
    fetchUserHiddenData,
    openAdminPanel,
    syncAdminEntrypoints
  };

  Object.assign(window.GP.Social, {
    openAdminPanel,
    isCurrentUserAdmin
  });

  window.openAdminPanel = openAdminPanel;
  window.isCurrentUserAdmin = isCurrentUserAdmin;

})(typeof window !== 'undefined' ? window : global);
