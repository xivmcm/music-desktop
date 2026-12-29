/**
 * GlassPlayer - Settings & Studio Views Module
 * Namespace: window.GP.Views.Settings
 * Handles Settings, Studio (Visual Theme Constructor & Audio Effects), and Listening Analytics.
 */

(function (window) {
  'use strict';

  // Ensure namespaces
  window.GP = window.GP || {};
  window.GP.Views = window.GP.Views || {};

  // Reactive activeView on window
  let _activeView = 'home';
  if (!Object.getOwnPropertyDescriptor(window, 'activeView')) {
    Object.defineProperty(window, 'activeView', {
      get: () => _activeView,
      set: (val) => { _activeView = val; },
      configurable: true
    });
  }

  const DEFAULT_AVATAR_90 = (typeof window !== 'undefined' && window.DEFAULT_AVATAR_90) ||
    ('data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90" viewBox="0 0 90 90"><circle cx="45" cy="45" r="43" fill="#333"/><path d="M45 40a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0 8c-14 0-20 8-20 16v3h40v-3c0-8-6-16-20-16z" fill="#666"/></svg>'));

  const DEFAULT_MIRRORS = [
    'https://music-backend-iyni.onrender.com'
  ];
  if (!window.DEFAULT_MIRRORS) {
    window.DEFAULT_MIRRORS = DEFAULT_MIRRORS;
  }

  function getAppVersion() {
    return (typeof window !== 'undefined' && window.APP_VERSION) || '1.26.0';
  }

  function getApiUrl() {
    return (typeof window !== 'undefined' && window.API_URL) ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('gp_backend_url')) ||
      DEFAULT_MIRRORS[0];
  }

  function getIsElectron() {
    return Boolean(typeof window !== 'undefined' && window.electronAPI);
  }

  function escapeHTML(str) {
    if (typeof window !== 'undefined' && typeof window.escapeHTML === 'function') {
      return window.escapeHTML(str);
    }
    if (window.GP && window.GP.Utils && typeof window.GP.Utils.escapeHTML === 'function') {
      return window.GP.Utils.escapeHTML(str);
    }
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type, title) {
    const toast = typeof window !== 'undefined' && window.showToastNotification;
    if (typeof toast === 'function') {
      toast(msg, type, title);
    } else {
      console.log(`[Toast ${type || 'info'}]: ${title ? title + ' - ' : ''}${msg}`);
    }
  }

  function getProfilePlayStats() {
    if (typeof window !== 'undefined' && typeof window.getProfilePlayStats === 'function') {
      return window.getProfilePlayStats();
    }
    const suffix = (typeof window !== 'undefined' && typeof window.getStorageOwnerSuffix === 'function')
      ? window.getStorageOwnerSuffix()
      : ((typeof window !== 'undefined' && window.currentUser) ? `account_${String(window.currentUser.id || window.currentUser.username || 'unknown').replace(/[^a-z0-9_-]/gi, '_')}` : ((typeof window !== 'undefined' && window.currentProfile) || 'Default'));
    const scopedKey = `gp_stats_counts_${suffix}`;
    const scoped = typeof localStorage !== 'undefined' ? localStorage.getItem(scopedKey) : null;
    const legacy = (typeof localStorage !== 'undefined' && (!window.currentUser && (!window.currentProfile || window.currentProfile === 'Default')))
      ? localStorage.getItem('gp_stats_counts')
      : null;
    try {
      return JSON.parse(scoped || legacy || '{}');
    } catch {
      return {};
    }
  }

  function isVideoMediaUrl(url) {
    const s = String(url || '').trim();
    return /\.(mp4|webm|mov)(\?|$)/i.test(s) || s.startsWith('data:video/');
  }

  function getOptimalCover(url) {
    if (typeof window !== 'undefined' && typeof window.getOptimalCoverUrl === 'function') {
      return window.getOptimalCoverUrl(url);
    }
    return url || '';
  }

  function getFallbackCover(url) {
    if (typeof window !== 'undefined' && typeof window.getFallbackCoverUrl === 'function') {
      return window.getFallbackCoverUrl(url);
    }
    return url || '';
  }

  // --- View Loaders ---

  function loadSettingsView() {
    if (typeof window !== 'undefined') {
      window.activeView = 'settings';
      if (window.GP?.NavigationHistory?.push) {
        window.GP.NavigationHistory.push({ view: 'settings' });
      }
    }
    const searchInput = document.getElementById('search-input');
    const welcomeScreen = document.getElementById('welcome-screen');
    const loadingIndicator = document.getElementById('loading-indicator');

    if (searchInput) searchInput.value = '';
    if (welcomeScreen) welcomeScreen.classList.add('hidden');
    if (loadingIndicator) loadingIndicator.classList.add('hidden');

    renderSettings();
  }

  function loadStudioView(tab = 'visual') {
    if (typeof window !== 'undefined') {
      window.activeView = 'studio';
      if (window.GP?.NavigationHistory?.push) {
        window.GP.NavigationHistory.push({ view: 'studio', studioTab: tab });
      }
    }
    const searchInput = document.getElementById('search-input');
    const welcomeScreen = document.getElementById('welcome-screen');
    const loadingIndicator = document.getElementById('loading-indicator');

    if (searchInput) searchInput.value = '';
    if (welcomeScreen) welcomeScreen.classList.add('hidden');
    if (loadingIndicator) loadingIndicator.classList.add('hidden');

    renderSettings({ scope: 'studio', studioTab: tab });
  }

  function loadStatsView() {
    if (typeof window !== 'undefined') {
      window.activeView = 'stats';
      if (window.GP?.NavigationHistory?.push) {
        window.GP.NavigationHistory.push({ view: 'stats' });
      }
    }
    const searchInput = document.getElementById('search-input');
    const welcomeScreen = document.getElementById('welcome-screen');
    const tracksContainer = document.getElementById('tracks-container');
    const loadingIndicator = document.getElementById('loading-indicator');

    if (searchInput) searchInput.value = '';
    if (welcomeScreen) welcomeScreen.classList.add('hidden');
    if (tracksContainer) tracksContainer.classList.add('hidden');
    if (loadingIndicator) loadingIndicator.classList.remove('hidden');

    setTimeout(() => {
      if (loadingIndicator) loadingIndicator.classList.add('hidden');
      if (tracksContainer) {
        tracksContainer.innerHTML = '';
        if (window.GP?.Views?.Stats?.renderStatsView) {
          window.GP.Views.Stats.renderStatsView(tracksContainer);
        } else if (typeof window.renderStatsView === 'function') {
          window.renderStatsView(tracksContainer);
        } else {
          renderSettings({ scope: 'stats' });
        }
        tracksContainer.classList.remove('hidden');
      }
      if (typeof window.updateActiveTab === 'function') {
        window.updateActiveTab('stats');
      }
    }, 50);
  }

  function openSettings(scope = 'settings', studioTab = 'visual') {
    if (scope === 'studio') {
      loadStudioView(studioTab);
    } else if (scope === 'stats') {
      loadStatsView();
    } else {
      loadSettingsView();
    }
  }

  function closeSettings() {
    const loadHome = typeof window !== 'undefined' && (window.loadHomeView || (window.GP && window.GP.Views && window.GP.Views.Home && window.GP.Views.Home.loadHomeView));
    if (typeof loadHome === 'function') {
      loadHome();
    } else {
      const welcome = document.getElementById('welcome-screen');
      const tracks = document.getElementById('tracks-container');
      if (tracks) tracks.classList.add('hidden');
      if (welcome) welcome.classList.remove('hidden');
    }
  }

  function openSettingsModal(options = {}) {
    openSettings(options.scope || 'settings', options.studioTab || 'visual');
  }

  function closeSettingsModal() {
    closeSettings();
  }

  // Render Profile & Auth Card in Settings
  function renderProfileContainer() {
    const container = document.getElementById('profile-section-container');
    if (!container) return;

    const currentUser = (typeof window !== 'undefined' && window.currentUser) || null;
    let isRegistering = Boolean(typeof window !== 'undefined' && window.isRegistering);

    if (!currentUser) {
      // Guest form
      container.innerHTML = `
        <div class="glass-auth-container">
          <h2>${isRegistering ? 'Регистрация' : 'Вход в аккаунт'}</h2>
          <div id="auth-error" class="auth-error-msg hidden"></div>
          <div class="auth-form-group">
            <input type="text" id="auth-username" placeholder="Имя пользователя (@username)" autocomplete="off">
            ${isRegistering ? '<input type="text" id="auth-displayname" placeholder="Имя профиля" autocomplete="off">' : ''}
            <input type="password" id="auth-password" placeholder="Пароль">
          </div>
          <button id="auth-submit-btn" class="auth-action-btn">${isRegistering ? 'Создать аккаунт' : 'Войти'}</button>
          <div class="auth-switch-prompt">
            ${isRegistering ? 'Уже есть аккаунт?' : 'Нет аккаунта?'}
            <span id="auth-switch-btn" class="auth-switch-link">${isRegistering ? 'Войти' : 'Зарегистрироваться'}</span>
          </div>
        </div>
      `;

      const switchBtn = document.getElementById('auth-switch-btn');
      if (switchBtn) {
        switchBtn.addEventListener('click', () => {
          if (typeof window !== 'undefined') {
            window.isRegistering = !window.isRegistering;
          }
          renderProfileContainer();
        });
      }

      const submitBtn = document.getElementById('auth-submit-btn');
      if (submitBtn) {
        submitBtn.addEventListener('click', (e) => {
          if (typeof window.handleAuthSubmit === 'function') {
            window.handleAuthSubmit(e);
          } else if (window.GP && window.GP.Social && window.GP.Social.Auth && typeof window.GP.Social.Auth.handleAuthSubmit === 'function') {
            window.GP.Social.Auth.handleAuthSubmit(e);
          }
        });
      }
    } else {
      // Logged in profile panel
      const avatarSrc = currentUser.avatarBase64 || DEFAULT_AVATAR_90;

      container.innerHTML = `
        <div class="profile-dashboard-card">
          <img class="profile-dashboard-avatar" src="${avatarSrc}" alt="Avatar">
          <div class="profile-dashboard-details">
            <div class="profile-dashboard-displayname">${escapeHTML(currentUser.displayName)}</div>
            <div class="profile-dashboard-username">@${escapeHTML(currentUser.username)}</div>
            <div class="profile-dashboard-bio">${escapeHTML(currentUser.bio || 'Нет описания')}</div>
          </div>
          <div class="profile-dashboard-actions">
            ${currentUser.isAdmin === true ? `
            <button id="profile-admin-panel-btn" class="profile-action-btn admin-trigger">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              Админ-панель
            </button>
            ` : ''}
            <button id="profile-edit-btn" class="profile-action-btn">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              Редактировать
            </button>
            <button id="profile-logout-btn" class="profile-action-btn logout">
              Выйти
            </button>
          </div>
        </div>
      `;

      const adminBtn = document.getElementById('profile-admin-panel-btn');
      if (adminBtn) {
        adminBtn.addEventListener('click', () => {
          if (window.GP?.Social?.Admin?.openAdminPanel) {
            window.GP.Social.Admin.openAdminPanel();
          } else if (typeof window.openAdminPanel === 'function') {
            window.openAdminPanel();
          }
        });
      }

      const editBtn = document.getElementById('profile-edit-btn');
      if (editBtn) {
        editBtn.addEventListener('click', () => {
          if (typeof window.openEditProfileModal === 'function') {
            window.openEditProfileModal();
          } else if (window.GP && window.GP.Social && window.GP.Social.Auth && typeof window.GP.Social.Auth.openEditProfileModal === 'function') {
            window.GP.Social.Auth.openEditProfileModal();
          }
        });
      }

      const logoutBtn = document.getElementById('profile-logout-btn');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
          if (typeof window.handleLogout === 'function') {
            window.handleLogout();
          } else if (window.GP && window.GP.Social && window.GP.Social.Auth && typeof window.GP.Social.Auth.handleLogout === 'function') {
            window.GP.Social.Auth.handleLogout();
          }
        });
      }
    }
  }

  // Backend Mirror switcher
  function switchApiMirror(newUrl) {
    if (!newUrl) return;
    let cleanUrl = newUrl.trim();
    if (cleanUrl.endsWith('/')) cleanUrl = cleanUrl.slice(0, -1);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('gp_backend_url', cleanUrl);
    }
    if (typeof window !== 'undefined') {
      window.API_URL = cleanUrl;
      window.BACKEND_URL = `${cleanUrl}/api`;
    }
    showToast(`Сервер переключен на: ${cleanUrl}`, 'success', 'API Failover');
  }

  // Systemic cache clearing (covers, tracks, feeds, temp items)
  function clearAppCache() {
    try {
      if (typeof window !== 'undefined' && typeof window.invalidateHomeRecommendations === 'function') {
        window.invalidateHomeRecommendations();
      }
      if (window.GP && window.GP.LocalDB && typeof window.GP.LocalDB.revokeAllLocalBlobUrls === 'function') {
        window.GP.LocalDB.revokeAllLocalBlobUrls();
      }
      if (typeof localStorage !== 'undefined') {
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('gp_home_feed') || k.startsWith('gp_search_history') || k.startsWith('gp_stats_counts') || k.startsWith('gp_spotify_mood'))) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
      }
      showToast('Кэш приложения успешно очищен.', 'success', 'Кэш');
      return true;
    } catch (err) {
      console.error('[Settings] Error clearing cache:', err);
      showToast('Ошибка при очистке кэша.', 'error', 'Кэш');
      return false;
    }
  }

  // --- Main Settings Render Function ---

  function renderSettings(options = {}) {
    const loadingIndicator = document.getElementById('loading-indicator');
    const tracksContainer = document.getElementById('tracks-container');

    if (loadingIndicator) loadingIndicator.classList.add('hidden');
    if (!tracksContainer) return;

    tracksContainer.innerHTML = '';
    const scope = options.scope || 'settings';
    const studioTab = options.studioTab || 'visual';

    const totalSeconds = (typeof localStorage !== 'undefined' && parseFloat(localStorage.getItem('gp_stats_total_seconds'))) || 0;
    const totalHours = (totalSeconds / 3600).toFixed(1);

    const stats = getProfilePlayStats();
    const topTracks = Object.values(stats)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const currentTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_theme')) || 'theme-dark-glass';
    const storedCustomTheme = (window.GP && window.GP.Theme && typeof window.GP.Theme.getStoredCustomTheme === 'function')
      ? window.GP.Theme.getStoredCustomTheme()
      : ((typeof window.getStoredCustomTheme === 'function') ? window.getStoredCustomTheme() : (window.DEFAULT_CUSTOM_THEME || {}));
    const customTheme = (currentTheme !== 'custom' && window.GP?.Theme?.getPresetTheme)
      ? window.GP.Theme.getPresetTheme(currentTheme)
      : storedCustomTheme;

    if (scope === 'stats' && (window.GP?.Views?.Stats?.renderStatsView || typeof window.renderStatsView === 'function')) {
      if (window.GP?.Views?.Stats?.renderStatsView) {
        window.GP.Views.Stats.renderStatsView(tracksContainer);
      } else if (typeof window.renderStatsView === 'function') {
        window.renderStatsView(tracksContainer);
      }
      tracksContainer.classList.remove('hidden');
      if (typeof window.updateActiveTab === 'function') {
        window.updateActiveTab('stats');
      }
      return;
    }

    const viewHeader = document.createElement('div');
    viewHeader.className = 'view-header';
    const headerCopy = scope === 'studio'
      ? {
          title: 'Studio',
          subtitle: studioTab === 'audio' ? 'Audio effects and equalizer' : 'Visual theme constructor'
        }
      : { title: 'Profile & Settings', subtitle: '' };
    const headerIcon = scope === 'studio'
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1.2a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-3.3-4-6-9-6Z"/><circle cx="7.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="6.7" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="7" r="1" fill="currentColor" stroke="none"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    viewHeader.innerHTML = `
      <div class="view-header-title">
        ${headerIcon}
        <span>${headerCopy.title}</span>
        ${headerCopy.subtitle ? `<span class="view-header-subtitle">${headerCopy.subtitle}</span>` : ``}
      </div>
    `;
    tracksContainer.appendChild(viewHeader);

    if (scope === 'settings') {
      const profileSection = document.createElement('div');
      profileSection.id = 'profile-section-container';
      tracksContainer.appendChild(profileSection);
      renderProfileContainer();
    }

    const panel = document.createElement('div');
    const isVisualStudio = scope === 'studio' && studioTab === 'visual';
    panel.className = isVisualStudio
      ? 'settings-panel studio-workspace studio-visual-workspace'
      : (scope === 'studio' ? 'settings-panel studio-workspace' : 'settings-panel');

    const currentProfile = (typeof window !== 'undefined' && window.currentProfile) || (typeof localStorage !== 'undefined' && localStorage.getItem('gp_active_profile')) || 'Default';
    const currentMobileStyle = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_mobile_player_style')) || 'minimal';
    const APP_VERSION = getAppVersion();
    const API_URL = getApiUrl();
    const isElectron = getIsElectron();
    const studioPalettes = (window.GP && window.GP.Theme && window.GP.Theme.STUDIO_PALETTE_PRESETS) || window.STUDIO_PALETTE_PRESETS || [];
    const savedBgImage = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_bg_image')) || '';
    const savedBgIsVideo = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_bg_is_video') === 'true');
    const savedBgOpacity = Number((typeof localStorage !== 'undefined' && localStorage.getItem('gp_bg_image_opacity')) || 0);
    const savedMiniBgImage = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_mini_bg_image')) || '';
    const miniBgModeVal = customTheme.miniBgMode || 'sync';
    const savedCapsuleBgImage = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_capsule_bg_image')) || '';
    const capShapeVal = customTheme.capsuleShape || 'drop';
    const capAnchorVal = customTheme.capsuleAnchor || 'top-center';
    const capSurfaceVal = customTheme.capsuleSurface || 'sync';
    const capLockedVal = customTheme.capsuleLocked !== false;
    const capPeekVal = customTheme.capsulePeekOnTrack !== false;
    const capLyricsVal = customTheme.capsuleShowLyrics !== false;
    const capSlimVal = Boolean(customTheme.capsuleSlimIdle);
    const capEcoVal = customTheme.capsuleGamingEco !== false;
    const capIdleOpacityVal = customTheme.capsuleIdleOpacity ?? 96;
    const prefMinToCap = typeof localStorage !== 'undefined' && localStorage.getItem('gp_minimize_to_capsule') === 'true';
    const prefCloseToTray = typeof localStorage !== 'undefined' && localStorage.getItem('gp_close_to_tray') === 'true';
    const prefStartWin = typeof localStorage !== 'undefined' && localStorage.getItem('gp_start_with_windows') === 'true';
    const prefGlobalMedia = typeof localStorage === 'undefined' || localStorage.getItem('gp_global_media_keys') !== 'false';
    const prefGamingHotkeys = typeof localStorage === 'undefined' || localStorage.getItem('gp_gaming_hotkeys') !== 'false';
    const contrastDiag = (window.GP && window.GP.Theme && typeof window.GP.Theme.getContrastDiagnostics === 'function')
      ? window.GP.Theme.getContrastDiagnostics(customTheme)
      : { grade: 'AAA', minRatio: 12.0 };
    const fontChoices = ['Inter', 'Plus Jakarta Sans', 'Space Grotesk', 'Outfit', 'Montserrat', 'Fira Code', 'Playfair Display'];
    const cardRadiusVal = customTheme.cardRadius !== undefined ? customTheme.cardRadius : 16;
    const controlRadiusAuto = customTheme.controlRadius === null || customTheme.controlRadius === undefined;
    const controlRadiusVal = controlRadiusAuto ? Math.max(4, Math.min(20, Math.round(cardRadiusVal * 0.65))) : customTheme.controlRadius;
    const headerStyleVal = customTheme.headerStyle || 'glass';
    const autoContrastVal = customTheme.autoContrast !== false;
    const wallpaperBlurVal = customTheme.wallpaperBlur !== undefined ? customTheme.wallpaperBlur : 0;
    const sidebarTransSync = customTheme.sidebarTransparency === null || customTheme.sidebarTransparency === undefined;
    const sidebarTransVal = sidebarTransSync ? Math.round((customTheme.panelTransparency ?? 0.56) * 100) : Math.round(customTheme.sidebarTransparency * 100);
    const sidebarLiquidVal = customTheme.sidebarLiquidMode || 'organic';
    const playerBarStyleVal = customTheme.playerBarStyle || 'floating';
    const playerTransSync = customTheme.playerBarTransparency === null || customTheme.playerBarTransparency === undefined;
    const playerTransVal = playerTransSync ? Math.round((customTheme.panelTransparency ?? 0.56) * 100) : Math.round(customTheme.playerBarTransparency * 100);
    const playerBlurSync = customTheme.playerBarBlur === null || customTheme.playerBarBlur === undefined;
    const playerBlurVal = playerBlurSync ? (customTheme.blur ?? 26) : customTheme.playerBarBlur;
    const playerBassGlowVal = customTheme.playerBassGlow !== false;
    const miniBlurSyncVal = customTheme.miniBlurSync !== undefined ? Boolean(customTheme.miniBlurSync) : (customTheme.miniBlur === null || customTheme.miniBlur === undefined);
    const ambientMeshVal = customTheme.ambientMeshEnabled !== false;
    const isMaterialGlassActive = Boolean(customTheme.glassEnabled !== false && customTheme.cardStyle !== 'solid' && customTheme.cardStyle !== 'material' && customTheme.cardStyle !== 'flat');
    const PRESET_LABELS = {
      'theme-dark-glass': 'Apple Dark Glass',
      'theme-frosted-midnight': 'Frosted Midnight',
      'theme-silver-matrix': 'Crystal Light',
      'theme-pink-white': 'Rose Quartz',
      'theme-oled-minimal': 'OLED Minimal',
      'custom': 'Custom Studio'
    };

    const renderSwatchField = (id, label, value) => {
      const hex = String(value || '#1e1e24').toUpperCase();
      return `
        <label class="studio-swatch-card" for="${id}">
          <span class="studio-swatch-orb" style="background: ${escapeHTML(hex)};">
            <input type="color" id="${id}" class="studio-native-color" value="${escapeHTML(hex.toLowerCase())}">
          </span>
          <span class="studio-swatch-meta">
            <span class="studio-swatch-label">${label}</span>
            <span class="studio-swatch-hex" data-hex-for="${id}">${escapeHTML(hex)}</span>
          </span>
        </label>
      `;
    };

    const renderSliderRow = ({ id, valId, label, hint = '', valueText, min, max, step = 1, value, disabled = false, extraClass = '', dataAttr = '' }) => `
      <div class="studio-slider-row ${disabled ? 'is-disabled' : ''} ${extraClass}" ${dataAttr}>
        <div class="studio-slider-head">
          <div class="studio-slider-label-wrap">
            <span class="studio-control-label">${label}</span>
            ${hint ? `<span class="studio-control-hint">${hint}</span>` : ''}
          </div>
          <span id="${valId}" class="studio-slider-badge">${valueText}</span>
        </div>
        <input type="range" id="${id}" class="studio-modern-range" min="${min}" max="${max}" step="${step}" value="${value}">
      </div>
    `;

    panel.innerHTML = `
      ${scope === 'studio' ? `
        <div class="studio-topbar-row">
          <div class="studio-tabs" role="tablist" aria-label="Разделы Studio">
            <button id="studio-visual-tab" class="studio-tab-btn ${studioTab === 'visual' ? 'active' : ''}" type="button" role="tab" aria-selected="${studioTab === 'visual'}">Visual</button>
            <button id="studio-audio-tab" class="studio-tab-btn ${studioTab === 'audio' ? 'active' : ''}" type="button" role="tab" aria-selected="${studioTab === 'audio'}">Audio</button>
          </div>
          ${studioTab === 'visual' ? `
            <div class="studio-topbar-actions">
              <button type="button" id="studio-random-harmony-btn" class="studio-pill-btn" title="Подобрать гармоничную палитру">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>
                <span>Гармония</span>
              </button>
              <button type="button" id="theme-export-btn" class="studio-pill-btn" title="Скопировать код темы в буфер">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                <span>Экспорт</span>
              </button>
              <button type="button" id="theme-reset-btn" class="studio-pill-btn subtle" title="Сбросить настройки к выбранному пресету">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                <span>Сбросить к пресету</span>
              </button>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <div class="${isVisualStudio ? 'studio-visual-grid' : 'settings-stack'}">
        <div class="${isVisualStudio ? 'studio-controls-column' : 'settings-stack-inner'}">
          <div class="settings-section studio-card" data-section="theme-presets">
            <div class="studio-section-head">
              <div>
                <h3>Тема оформления и пресеты Liquid Glass</h3>
                <p class="studio-section-desc">Выберите готовую тему или сразу докрутите любой параметр ниже без блокировки конструктора</p>
              </div>
              <span class="studio-mode-chip ${currentTheme === 'custom' ? 'is-custom' : ''}" id="studio-active-theme-chip">${escapeHTML(PRESET_LABELS[currentTheme] || 'Custom активен')}</span>
            </div>
            <div class="theme-options studio-theme-cards" role="group" aria-label="Предустановки темы">
              <button type="button" class="theme-option-btn ${currentTheme === 'theme-dark-glass' ? 'active' : ''}" data-theme="theme-dark-glass" aria-pressed="${currentTheme === 'theme-dark-glass'}">
                <div class="theme-mini-frame dark">
                  <span class="tmf-bar"></span>
                  <span class="tmf-cards"><i></i><i></i></span>
                  <span class="tmf-dock"></span>
                </div>
                <div class="theme-option-meta">
                  <span class="theme-option-name">Apple Dark Glass</span>
                  <span class="theme-option-sub">Живое тёмное стекло</span>
                </div>
              </button>
              <button type="button" class="theme-option-btn ${currentTheme === 'theme-frosted-midnight' ? 'active' : ''}" data-theme="theme-frosted-midnight" aria-pressed="${currentTheme === 'theme-frosted-midnight'}">
                <div class="theme-mini-frame midnight">
                  <span class="tmf-bar"></span>
                  <span class="tmf-cards"><i></i><i></i></span>
                  <span class="tmf-dock"></span>
                </div>
                <div class="theme-option-meta">
                  <span class="theme-option-name">Frosted Midnight</span>
                  <span class="theme-option-sub">Глубокий синий мат</span>
                </div>
              </button>
              <button type="button" class="theme-option-btn ${currentTheme === 'theme-silver-matrix' ? 'active' : ''}" data-theme="theme-silver-matrix" aria-pressed="${currentTheme === 'theme-silver-matrix'}">
                <div class="theme-mini-frame silver">
                  <span class="tmf-bar"></span>
                  <span class="tmf-cards"><i></i><i></i></span>
                  <span class="tmf-dock"></span>
                </div>
                <div class="theme-option-meta">
                  <span class="theme-option-name">Crystal Light</span>
                  <span class="theme-option-sub">Светлое стекло macOS</span>
                </div>
              </button>
              <button type="button" class="theme-option-btn ${currentTheme === 'theme-pink-white' ? 'active' : ''}" data-theme="theme-pink-white" aria-pressed="${currentTheme === 'theme-pink-white'}">
                <div class="theme-mini-frame pink">
                  <span class="tmf-bar"></span>
                  <span class="tmf-cards"><i></i><i></i></span>
                  <span class="tmf-dock"></span>
                </div>
                <div class="theme-option-meta">
                  <span class="theme-option-name">Rose Quartz</span>
                  <span class="theme-option-sub">Пастельный фрост</span>
                </div>
              </button>
              <button type="button" class="theme-option-btn ${currentTheme === 'theme-oled-minimal' ? 'active' : ''}" data-theme="theme-oled-minimal" aria-pressed="${currentTheme === 'theme-oled-minimal'}">
                <div class="theme-mini-frame oled">
                  <span class="tmf-bar"></span>
                  <span class="tmf-cards"><i></i><i></i></span>
                  <span class="tmf-dock"></span>
                </div>
                <div class="theme-option-meta">
                  <span class="theme-option-name">OLED Minimal</span>
                  <span class="theme-option-sub">Строгий без блюра</span>
                </div>
              </button>
              <button type="button" class="theme-option-btn ${currentTheme === 'custom' ? 'active' : ''}" data-theme="custom" aria-pressed="${currentTheme === 'custom'}">
                <div class="theme-mini-frame custom" id="studio-custom-mini-frame" style="background: linear-gradient(${customTheme.bgAngle ?? 135}deg, ${customTheme.bgColor1 || '#1a1d2b'}, ${customTheme.bgColor2 || '#090a10'});">
                  <span class="tmf-bar" style="background: ${customTheme.cardBg || '#1c2030'};"></span>
                  <span class="tmf-cards"><i style="background: ${customTheme.cardBg || '#1c2030'};"></i><i style="background: ${customTheme.accentColor || '#ffffff'};"></i></span>
                  <span class="tmf-dock" style="background: ${customTheme.playerBg || '#11131d'};"></span>
                </div>
                <div class="theme-option-meta">
                  <span class="theme-option-name">Custom Studio</span>
                  <span class="theme-option-sub">Свой дизайн</span>
                </div>
              </button>
            </div>

            ${studioPalettes.length ? `
              <div class="studio-palettes-block">
                <div class="studio-subsection-title">Готовые палитры Studio <span class="studio-subsection-note">нажмите, чтобы применить и настроить под себя</span></div>
                <div class="studio-palettes-grid">
                  ${studioPalettes.map(p => `
                    <button type="button" class="studio-palette-pill" data-studio-palette="${p.id}" title="${escapeHTML(p.name)} — ${escapeHTML(p.tag)}">
                      <span class="studio-palette-dots">
                        <i style="background:${p.preview[0]};"></i>
                        <i style="background:${p.preview[1]};"></i>
                        <i style="background:${p.preview[2]};"></i>
                      </span>
                      <span class="studio-palette-copy">
                        <span class="studio-palette-name">${escapeHTML(p.name)}</span>
                        <span class="studio-palette-tag">${escapeHTML(p.tag)}</span>
                      </span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <div class="settings-section studio-card" data-section="theme-constructor" id="theme-constructor-section">
            <div class="studio-section-head">
              <div>
                <h3>Конструктор темы</h3>
                <p class="studio-section-desc">Точные настройки палитры, материалов стекла, Sidebar, нижнего плеера и скруглений</p>
              </div>
              <span class="studio-live-badge" id="studio-constructor-status-badge">Live Sync</span>
            </div>

            <!-- Группа 1: Палитра и типографика -->
            <div class="theme-constructor-group studio-group">
              <div class="studio-group-header">
                <span class="studio-group-title">Палитра и типографика</span>
              </div>

              <div class="studio-swatches-grid">
                ${renderSwatchField('theme-bg-color1', 'Фон 1', customTheme.bgColor1 || '#1e1e24')}
                ${renderSwatchField('theme-bg-color2', 'Фон 2', customTheme.bgColor2 || '#0a0a0c')}
                ${renderSwatchField('theme-card-color', 'Карточки', customTheme.cardBg || '#1a1b26')}
                ${renderSwatchField('theme-player-color', 'Плеер', customTheme.playerBg || '#0c0c12')}
                ${renderSwatchField('theme-accent-color', 'Акцент', customTheme.accentColor || '#ffffff')}
                ${renderSwatchField('theme-text-color', 'Текст', customTheme.textColor || '#f5f5f7')}
              </div>

              <div class="studio-gradient-preview-bar" id="studio-gradient-preview-bar" style="background: linear-gradient(${customTheme.bgAngle ?? 135}deg, ${customTheme.bgColor1 || '#1e1e24'}, ${customTheme.bgColor2 || '#0a0a0c'});"></div>

              ${renderSliderRow({
                id: 'theme-bg-angle',
                valId: 'angle-val-text',
                label: 'Угол градиента фона',
                valueText: `${customTheme.bgAngle !== undefined ? customTheme.bgAngle : 135}°`,
                min: 0,
                max: 360,
                value: customTheme.bgAngle !== undefined ? customTheme.bgAngle : 135
              })}

              <div class="studio-switch-row">
                <div>
                  <div class="studio-control-label">Автоконтраст текста</div>
                  <div class="studio-control-hint">Автоматически гарантирует читаемость на светлых и тёмных карточках</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="theme-auto-contrast" ${autoContrastVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div class="studio-font-picker">
                <div class="studio-control-label" style="margin-bottom: 8px;">Шрифт интерфейса</div>
                <div class="studio-font-pills" role="group" aria-label="Выбор шрифта">
                  ${fontChoices.map(font => `
                    <button type="button" class="studio-font-pill ${customTheme.fontFamily === font ? 'active' : ''}" data-font-value="${font}" style="font-family: '${font}', sans-serif;">
                      ${font}
                    </button>
                  `).join('')}
                </div>
                <select id="theme-font-family" class="sr-only" aria-label="Шрифт интерфейса">
                  ${fontChoices.map(font => `<option value="${font}" ${customTheme.fontFamily === font ? 'selected' : ''}>${font}</option>`).join('')}
                </select>
              </div>
            </div>

            <!-- Группа 2: Стекло, поверхности и геометрия -->
            <div class="theme-constructor-group studio-group">
              <div class="studio-group-header">
                <div>
                  <span class="studio-group-title">Стекло и поверхности</span>
                  <div class="studio-control-hint">Живой расчёт прозрачности, размытия и стиля панелей</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="theme-glass-enabled" ${customTheme.glassEnabled !== false ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div id="theme-glass-controls" class="studio-controls-stack">
                <div>
                  <div class="studio-control-label" style="margin-bottom: 8px;">Материал поверхностей</div>
                  <div class="studio-material-grid" role="group" aria-label="Материал поверхностей">
                    ${[
                      { val: 'glass', title: 'Glass', desc: 'Лёгкое стекло' },
                      { val: 'frosted', title: 'Frosted', desc: 'Глубокий мат' },
                      { val: 'solid', title: 'Solid', desc: 'Плотный слой' },
                      { val: 'flat', title: 'Flat', desc: 'Чистый минимал' }
                    ].map(opt => `
                      <button type="button" class="studio-material-card ${customTheme.cardStyle === opt.val ? 'active' : ''}" data-card-style="${opt.val}">
                        <span class="studio-material-swatch mat-${opt.val}"></span>
                        <span class="studio-material-title">${opt.title}</span>
                        <span class="studio-material-desc">${opt.desc}</span>
                      </button>
                    `).join('')}
                  </div>
                  <select id="theme-card-style" class="sr-only" aria-label="Стиль поверхностей">
                    <option value="glass" ${customTheme.cardStyle === 'glass' ? 'selected' : ''}>Glass</option>
                    <option value="frosted" ${customTheme.cardStyle === 'frosted' ? 'selected' : ''}>Frosted</option>
                    <option value="solid" ${customTheme.cardStyle === 'solid' ? 'selected' : ''}>Solid</option>
                    <option value="flat" ${customTheme.cardStyle === 'flat' ? 'selected' : ''}>Flat</option>
                  </select>
                </div>

                <div>
                  <div class="studio-control-label" style="margin-bottom: 8px;">Стиль верхней панели</div>
                  <div class="studio-segmented-row" role="group" aria-label="Стиль верхней панели">
                    ${[
                      { val: 'glass', label: 'Стекло' },
                      { val: 'blend', label: 'Слитный с фоном' },
                      { val: 'solid', label: 'Плотный' }
                    ].map(opt => `
                      <button type="button" class="studio-seg-btn ${headerStyleVal === opt.val ? 'active' : ''}" data-header-style="${opt.val}">${opt.label}</button>
                    `).join('')}
                  </div>
                  <select id="theme-header-style" class="sr-only" aria-label="Стиль верхней панели">
                    <option value="glass" ${headerStyleVal === 'glass' ? 'selected' : ''}>Стекло</option>
                    <option value="blend" ${headerStyleVal === 'blend' ? 'selected' : ''}>Слитный</option>
                    <option value="solid" ${headerStyleVal === 'solid' ? 'selected' : ''}>Плотный</option>
                  </select>
                </div>

                <div id="studio-material-inactive-notice" class="studio-material-notice ${isMaterialGlassActive ? 'hidden' : ''}">
                  Для выбранного материала (${customTheme.glassEnabled === false ? 'стекло выключено' : escapeHTML(customTheme.cardStyle)}) размытие, насыщенность и прозрачность стекла не применяются.
                </div>

                ${renderSliderRow({
                  id: 'theme-blur-slider',
                  valId: 'blur-val-text',
                  label: 'Размытие стекла (Blur)',
                  valueText: `${customTheme.blur}px`,
                  min: 0,
                  max: 60,
                  value: customTheme.blur,
                  extraClass: isMaterialGlassActive ? '' : 'is-material-inactive',
                  dataAttr: 'data-glass-dependent="1"'
                })}

                ${renderSliderRow({
                  id: 'theme-saturation-slider',
                  valId: 'sat-val-text',
                  label: 'Насыщенность под стеклом (Vibrancy)',
                  hint: 'Оптическая компенсация цвета iOS/macOS (рекомендуется 160–185%)',
                  valueText: `${customTheme.saturation || 175}%`,
                  min: 100,
                  max: 200,
                  value: customTheme.saturation || 175,
                  extraClass: isMaterialGlassActive ? '' : 'is-material-inactive',
                  dataAttr: 'data-glass-dependent="1"'
                })}

                ${renderSliderRow({
                  id: 'theme-transparency-slider',
                  valId: 'transparency-val-text',
                  label: 'Прозрачность панелей и карточек',
                  hint: '0% плотные — 100% воздушное хрустальное стекло',
                  valueText: `${Math.round((customTheme.panelTransparency ?? 0.56) * 100)}%`,
                  min: 0,
                  max: 100,
                  value: Math.round((customTheme.panelTransparency ?? 0.56) * 100),
                  extraClass: isMaterialGlassActive ? '' : 'is-material-inactive',
                  dataAttr: 'data-glass-dependent="1"'
                })}

                <div class="studio-subdivider"></div>

                <!-- Sidebar Transparency & Organic Orb -->
                <div class="studio-subsection-box">
                  <div class="studio-control-label" style="margin-bottom: 6px;">Боковая панель (Sidebar)</div>
                  <div class="studio-switch-row compact">
                    <div>
                      <div class="studio-control-label">Синхронизировать Sidebar с панелями</div>
                      <div class="studio-control-hint">Отключите для отдельной настройки прозрачности левого меню</div>
                    </div>
                    <label class="switch">
                      <input type="checkbox" id="theme-sidebar-trans-sync" ${sidebarTransSync ? 'checked' : ''}>
                      <span class="slider round"></span>
                    </label>
                  </div>

                  ${renderSliderRow({
                    id: 'theme-sidebar-transparency-slider',
                    valId: 'sidebar-transparency-val-text',
                    label: 'Прозрачность Sidebar',
                    valueText: sidebarTransSync ? 'Как у панелей' : `${sidebarTransVal}%`,
                    min: 0,
                    max: 100,
                    value: sidebarTransVal,
                    disabled: sidebarTransSync,
                    extraClass: isMaterialGlassActive ? '' : 'is-material-inactive',
                    dataAttr: 'data-glass-dependent="1"'
                  })}

                  <div>
                    <div class="studio-control-label" style="margin-bottom: 6px;">Нижняя анимация (пятно) в Sidebar</div>
                    <div class="studio-segmented-row" role="group" aria-label="Анимация пятна в Sidebar">
                      ${[
                        { val: 'organic', label: 'Органика' },
                        { val: 'aura', label: 'Аура' },
                        { val: 'off', label: 'Выкл' }
                      ].map(opt => `
                        <button type="button" class="studio-seg-btn ${sidebarLiquidVal === opt.val ? 'active' : ''}" data-sidebar-liquid="${opt.val}">${opt.label}</button>
                      `).join('')}
                    </div>
                    <select id="theme-sidebar-liquid-mode" class="sr-only" aria-label="Анимация пятна в Sidebar">
                      <option value="organic" ${sidebarLiquidVal === 'organic' ? 'selected' : ''}>Органика</option>
                      <option value="aura" ${sidebarLiquidVal === 'aura' ? 'selected' : ''}>Аура</option>
                      <option value="off" ${sidebarLiquidVal === 'off' ? 'selected' : ''}>Выкл</option>
                    </select>
                  </div>
                </div>

                <div class="studio-subdivider"></div>

                <!-- Bottom Player Bar Customization -->
                <div class="studio-subsection-box">
                  <div class="studio-control-label" style="margin-bottom: 6px;">Нижняя панель плеера</div>
                  <div class="studio-segmented-row" style="grid-template-columns: repeat(2, minmax(0, 1fr));" role="group" aria-label="Макет нижнего плеера">
                    <button type="button" class="studio-seg-btn ${playerBarStyleVal === 'floating' ? 'active' : ''}" data-player-bar-style="floating">Плавающая пилюля</button>
                    <button type="button" class="studio-seg-btn ${playerBarStyleVal === 'docked' ? 'active' : ''}" data-player-bar-style="docked">Пристыкованная</button>
                  </div>
                  <select id="theme-player-bar-style" class="sr-only" aria-label="Макет нижнего плеера">
                    <option value="floating" ${playerBarStyleVal === 'floating' ? 'selected' : ''}>Плавающая</option>
                    <option value="docked" ${playerBarStyleVal === 'docked' ? 'selected' : ''}>Пристыкованная</option>
                  </select>

                  <div class="studio-switch-row compact">
                    <div>
                      <div class="studio-control-label">Синхронизировать прозрачность плеера</div>
                      <div class="studio-control-hint">Отключите, чтобы сделать нижний плеер плотнее или прозрачнее</div>
                    </div>
                    <label class="switch">
                      <input type="checkbox" id="theme-player-trans-sync" ${playerTransSync ? 'checked' : ''}>
                      <span class="slider round"></span>
                    </label>
                  </div>

                  ${renderSliderRow({
                    id: 'theme-player-transparency-slider',
                    valId: 'player-transparency-val-text',
                    label: 'Прозрачность нижнего плеера',
                    valueText: playerTransSync ? 'Как у панелей' : `${playerTransVal}%`,
                    min: 0,
                    max: 100,
                    value: playerTransVal,
                    disabled: playerTransSync,
                    extraClass: isMaterialGlassActive ? '' : 'is-material-inactive',
                    dataAttr: 'data-glass-dependent="1"'
                  })}

                  <div class="studio-switch-row compact">
                    <div>
                      <div class="studio-control-label">Синхронизировать размытие плеера</div>
                      <div class="studio-control-hint">Отключите для отдельной резкости стекла нижней панели</div>
                    </div>
                    <label class="switch">
                      <input type="checkbox" id="theme-player-blur-sync" ${playerBlurSync ? 'checked' : ''}>
                      <span class="slider round"></span>
                    </label>
                  </div>

                  ${renderSliderRow({
                    id: 'theme-player-blur-slider',
                    valId: 'player-blur-val-text',
                    label: 'Размытие нижнего плеера',
                    valueText: playerBlurSync ? 'Как у панелей' : `${playerBlurVal}px`,
                    min: 0,
                    max: 60,
                    value: playerBlurVal,
                    disabled: playerBlurSync,
                    extraClass: isMaterialGlassActive ? '' : 'is-material-inactive',
                    dataAttr: 'data-glass-dependent="1"'
                  })}

                  <div class="studio-switch-row compact">
                    <div>
                      <div class="studio-control-label">Мягкое свечение на бас</div>
                      <div class="studio-control-hint">Периферийный световой отклик кромки при визуализаторе без дёргания текста</div>
                    </div>
                    <label class="switch">
                      <input type="checkbox" id="theme-player-bass-glow" ${playerBassGlowVal ? 'checked' : ''}>
                      <span class="slider round"></span>
                    </label>
                  </div>
                </div>

                <div class="studio-subdivider"></div>

                <div class="studio-switch-row compact">
                  <div>
                    <div class="studio-control-label">Синхронизировать мини-плеер с панелями</div>
                    <div class="studio-control-hint">Отключите, чтобы задать мини-плееру отдельную прозрачность</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="theme-mini-trans-sync" ${customTheme.miniTransparency === null || customTheme.miniTransparency === undefined ? 'checked' : ''}>
                    <span class="slider round"></span>
                  </label>
                </div>

                ${renderSliderRow({
                  id: 'theme-mini-transparency-slider',
                  valId: 'mini-transparency-val-text',
                  label: 'Прозрачность мини-плеера',
                  valueText: customTheme.miniTransparency !== null && customTheme.miniTransparency !== undefined ? `${Math.round(customTheme.miniTransparency * 100)}%` : 'Как у панелей',
                  min: 0,
                  max: 100,
                  value: customTheme.miniTransparency !== null && customTheme.miniTransparency !== undefined ? Math.round(customTheme.miniTransparency * 100) : Math.round((customTheme.panelTransparency ?? 0.56) * 100),
                  disabled: customTheme.miniTransparency === null || customTheme.miniTransparency === undefined
                })}
              </div>
            </div>

            <!-- Группа 3: Свечение и геометрия -->
            <div class="theme-constructor-group studio-group">
              <div class="studio-group-header">
                <div>
                  <span class="studio-group-title">Свечение и геометрия</span>
                  <div class="studio-control-hint">Радиусы карточек, контуры, глубина теней и внутренний блик</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="theme-glow-enabled" ${customTheme.glowEnabled !== false ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div id="theme-glow-controls" class="studio-controls-stack">
                <div class="studio-inline-glow-grid">
                  <div class="studio-inline-glow-slider">
                    ${renderSliderRow({
                      id: 'theme-glow-slider',
                      valId: 'glow-val-text',
                      label: 'Интенсивность блика',
                      valueText: `${customTheme.glow !== undefined ? Math.round(customTheme.glow * 100) : 22}%`,
                      min: 0,
                      max: 100,
                      value: customTheme.glow !== undefined ? Math.round(customTheme.glow * 100) : 22
                    })}
                  </div>
                  ${renderSwatchField('theme-glow-color', 'Цвет свечения', customTheme.glowColor || '#ffffff')}
                </div>

                <div>
                  <div class="studio-control-label" style="margin-bottom: 6px;">Пресеты скругления углов</div>
                  <div class="studio-radius-presets" role="group" aria-label="Пресеты скругления углов">
                    ${[
                      { id: 'sharp', label: 'Острые', card: 6, win: 8, ctrl: 5 },
                      { id: 'standard', label: 'Стандарт', card: 14, win: 14, ctrl: 10 },
                      { id: 'apple', label: 'Apple Soft', card: 20, win: 18, ctrl: 13 },
                      { id: 'pillow', label: 'Pillow', card: 26, win: 24, ctrl: 16 }
                    ].map(rp => `
                      <button type="button" class="studio-radius-preset-btn ${cardRadiusVal === rp.card ? 'active' : ''}" data-radius-card="${rp.card}" data-radius-win="${rp.win}" data-radius-ctrl="${rp.ctrl}">
                        <span>${rp.label}</span>
                        <small>${rp.card}px</small>
                      </button>
                    `).join('')}
                  </div>
                </div>

                ${renderSliderRow({
                  id: 'theme-card-radius-slider',
                  valId: 'card-radius-val-text',
                  label: 'Скругление карточек, модалок и плашек',
                  valueText: `${cardRadiusVal}px`,
                  min: 0,
                  max: 28,
                  value: cardRadiusVal
                })}

                <div class="studio-switch-row compact">
                  <div>
                    <div class="studio-control-label">Авто-скругление кнопок, поиска и чипов</div>
                    <div class="studio-control-hint">Концентрический расчёт от радиуса карточек</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="theme-control-radius-auto" ${controlRadiusAuto ? 'checked' : ''}>
                    <span class="slider round"></span>
                  </label>
                </div>

                ${renderSliderRow({
                  id: 'theme-control-radius-slider',
                  valId: 'control-radius-val-text',
                  label: 'Скругление контролов и чипов',
                  valueText: controlRadiusAuto ? `Авто (${controlRadiusVal}px)` : `${controlRadiusVal}px`,
                  min: 0,
                  max: 22,
                  value: controlRadiusVal,
                  disabled: controlRadiusAuto
                })}

                ${renderSliderRow({
                  id: 'theme-radius-slider',
                  valId: 'radius-val-text',
                  label: 'Скругление окна приложения',
                  valueText: `${customTheme.windowRadius !== undefined ? customTheme.windowRadius : 16}px`,
                  min: 0,
                  max: 32,
                  value: customTheme.windowRadius !== undefined ? customTheme.windowRadius : 16
                })}

                ${renderSliderRow({
                  id: 'theme-border-width',
                  valId: 'border-width-val-text',
                  label: 'Толщина границ',
                  valueText: customTheme.borderWidth !== undefined ? customTheme.borderWidth : '1px',
                  min: 0,
                  max: 4,
                  step: 0.5,
                  value: parseFloat(customTheme.borderWidth !== undefined ? customTheme.borderWidth : 1)
                })}

                <div class="studio-switch-row compact">
                  <div>
                    <div class="studio-control-label">Объёмные тени</div>
                    <div class="studio-control-hint">Мягкая глубина под карточками, плеером и окнами</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="theme-shadows-enabled" ${customTheme.shadowsEnabled !== false ? 'checked' : ''}>
                    <span class="slider round"></span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Группа 4: Атмосферные эффекты -->
            <div class="theme-constructor-group studio-group">
              <div class="studio-group-header">
                <span class="studio-group-title">Атмосферные эффекты и движение</span>
              </div>

              <div class="studio-controls-stack">
                <div class="studio-effect-grid" role="group" aria-label="Фоновый эффект">
                  ${[
                    { val: 'none', title: 'Статичный', desc: 'Чистый градиент' },
                    { val: 'aurora', title: 'Aurora', desc: 'Северное сияние' },
                    { val: 'liquid', title: 'Liquid', desc: 'Жидкие сферы' },
                    { val: 'particles', title: 'Particles', desc: 'Лёгкие частицы' }
                  ].map(opt => `
                    <button type="button" class="studio-effect-pill ${customTheme.bgEffect === opt.val ? 'active' : ''}" data-bg-effect="${opt.val}">
                      <span class="studio-effect-title">${opt.title}</span>
                      <span class="studio-effect-desc">${opt.desc}</span>
                    </button>
                  `).join('')}
                </div>
                <select id="theme-bg-effect" class="sr-only" aria-label="Фоновый эффект">
                  <option value="none" ${customTheme.bgEffect === 'none' ? 'selected' : ''}>Без эффекта</option>
                  <option value="aurora" ${customTheme.bgEffect === 'aurora' ? 'selected' : ''}>Aurora</option>
                  <option value="liquid" ${customTheme.bgEffect === 'liquid' ? 'selected' : ''}>Liquid</option>
                  <option value="particles" ${customTheme.bgEffect === 'particles' ? 'selected' : ''}>Particles</option>
                </select>

                <div class="studio-switch-row compact">
                  <div>
                    <div class="studio-control-label">Атмосферная глубина фона (Mesh)</div>
                    <div class="studio-control-hint">Мягкая подсветка под стеклом, чтобы панели выглядели объёмно даже без обоев</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="theme-ambient-mesh-enabled" ${ambientMeshVal ? 'checked' : ''}>
                    <span class="slider round"></span>
                  </label>
                </div>

                <div class="studio-switch-row compact">
                  <div>
                    <div class="studio-control-label">Плавные анимации интерфейса и фона</div>
                    <div class="studio-control-hint">Отключите для режима максимальной экономии энергии</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="theme-animations-enabled" ${customTheme.animationsEnabled !== false ? 'checked' : ''}>
                    <span class="slider round"></span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Группа 5: Библиотека тем, экспорт и импорт -->
            <div class="theme-constructor-group studio-group">
              <div class="studio-group-header">
                <span class="studio-group-title">Сохранённые темы и перенос</span>
              </div>

              <div class="studio-io-row">
                <input type="text" id="theme-save-name-input" class="studio-text-input" placeholder="Название вашей темы...">
                <button type="button" id="theme-save-btn" class="studio-primary-btn">
                  <span>Сохранить</span>
                </button>
              </div>

              <div id="saved-themes-list" class="saved-themes-list"></div>

              <div class="studio-subdivider"></div>

              <div class="studio-control-label">Импорт темы по коду</div>
              <div class="studio-io-row">
                <input type="text" id="theme-import-input" class="studio-text-input" placeholder="Вставьте код темы (Base64)...">
                <button type="button" id="theme-import-btn" class="studio-secondary-btn">
                  <span>Применить</span>
                </button>
              </div>
            </div>
          </div>

          <div class="settings-section studio-card" data-section="background-image" id="background-image-section">
            <div class="studio-section-head">
              <div>
                <h3>Обои и живой фон</h3>
                <p class="studio-section-desc">Фото, анимированные GIF или зацикленные видео MP4/WebM до 35 МБ — локально и без трафика</p>
              </div>
            </div>

            <div class="studio-wallpaper-card">
              <div class="studio-wallpaper-thumb ${savedBgImage ? 'has-media' : ''}" id="studio-wallpaper-thumb" style="${savedBgImage && !savedBgIsVideo ? `background-image: url('${savedBgImage.replace(/'/g, '%27')}'); background-position: ${customTheme.bgPosX ?? 50}% ${customTheme.bgPosY ?? 50}%;` : ''}">
                ${savedBgImage ? (savedBgIsVideo ? `<video class="studio-wallpaper-video-thumb" src="${escapeHTML(savedBgImage)}" autoplay loop muted playsinline style="object-position: ${customTheme.bgPosX ?? 50}% ${customTheme.bgPosY ?? 50}%;"></video><span class="studio-wallpaper-badge">LIVE</span>` : '') : `
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                  <span>Нет обоев</span>
                `}
              </div>
              <div class="studio-wallpaper-actions">
                <div class="studio-wallpaper-btn-row" style="width:100%;">
                  <button type="button" id="bg-open-gallery-btn" class="studio-primary-btn" style="flex:1;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="10" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="17" width="7" height="4" rx="1.5"></rect></svg>
                    <span>Онлайн-галерея и GIF</span>
                  </button>
                  <button type="button" id="bg-image-upload-btn" class="studio-secondary-btn">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                    <span>С файла</span>
                  </button>
                </div>
                <div class="studio-wallpaper-btn-row">
                  <button type="button" id="bg-crop-btn" class="studio-secondary-btn ${savedBgImage ? '' : 'hidden'}">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6.13 1L6 16a2 2 0 0 0 2 2h15"></path><path d="M1 6.13L16 6a2 2 0 0 1 2 2v15"></path></svg>
                    <span>Кадрировать</span>
                  </button>
                  <button type="button" id="bg-extract-palette-btn" class="studio-secondary-btn ${savedBgImage && !savedBgIsVideo ? '' : 'hidden'}">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>
                    <span>Цвета из обоев</span>
                  </button>
                  <button type="button" id="bg-image-clear-btn" class="studio-danger-btn ${savedBgImage ? '' : 'hidden'}">
                    <span>Удалить фон</span>
                  </button>
                </div>
                <input type="file" id="bg-image-file-input" accept="image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.gif,.mov" style="display: none;">
              </div>
            </div>

            <div id="studio-bg-library-strip" class="studio-bg-library-strip hidden"></div>

            <div class="studio-controls-stack">
              ${renderSliderRow({
                id: 'bg-opacity-slider',
                valId: 'bg-opacity-val-text',
                label: 'Видимость обоев',
                valueText: `${savedBgOpacity}%`,
                min: 0,
                max: 100,
                value: savedBgOpacity
              })}

              ${renderSliderRow({
                id: 'theme-scrim-slider',
                valId: 'scrim-val-text',
                label: 'Затемнение обоев (Scrim)',
                valueText: `${Math.round((customTheme.wallpaperDim ?? 0.42) * 100)}%`,
                min: 0,
                max: 85,
                value: Math.round((customTheme.wallpaperDim ?? 0.42) * 100)
              })}

              ${renderSliderRow({
                id: 'theme-wallpaper-blur-slider',
                valId: 'wallpaper-blur-val-text',
                label: 'Мягкое размытие обоев',
                hint: 'Смягчает детализацию фона для лучшей читаемости',
                valueText: `${wallpaperBlurVal}px`,
                min: 0,
                max: 24,
                value: wallpaperBlurVal
              })}
            </div>
          </div>

          <div class="settings-section studio-card" data-section="mini-player-studio" id="mini-player-studio-section">
            <div class="studio-section-head">
              <div>
                <h3>Дизайн мини-плеера</h3>
                <p class="studio-section-desc">Независимый фон, точное кадрирование под размер 370×110 и отдельное размытие без влияния основного окна</p>
              </div>
              <span class="studio-mode-chip is-custom">370×110</span>
            </div>

            <div class="studio-mini-preview-wrap">
              <div class="studio-mini-preview" id="studio-mini-preview" data-preview-mode="${escapeHTML(miniBgModeVal)}">
                <div class="smp-bg-base" id="smp-bg-base" style="background: linear-gradient(${customTheme.miniBgAngle ?? 135}deg, ${customTheme.miniBgColor1 || '#151622'}, ${customTheme.miniBgColor2 || '#0a0a0f'});"></div>
                <div class="smp-bg-image" id="smp-bg-image" style="background-position: ${customTheme.miniBgPosX ?? 50}% ${customTheme.miniBgPosY ?? 50}%; transform: scale(${(((customTheme.miniBgZoom ?? 100) / 100) * 1.04).toFixed(3)}); filter: blur(${customTheme.miniWallpaperBlur ?? 0}px); opacity: ${(customTheme.miniBgOpacity ?? 85) / 100};"></div>
                <div class="smp-titlebar">
                  <span>GLASSPLAYER</span>
                  <span class="smp-win-dots"><i></i><i></i><i></i></span>
                </div>
                <div class="smp-progress"><span style="width: 46%;"></span></div>
                <div class="smp-content">
                  <div class="smp-cover"></div>
                  <div class="smp-meta">
                    <div class="smp-title">Midnight Reflections</div>
                    <div class="smp-artist">Glass Collective</div>
                  </div>
                  <div class="smp-btns">
                    <span class="smp-btn-play"></span>
                    <span class="smp-btn-dot"></span>
                  </div>
                </div>
              </div>
            </div>

            <div class="studio-controls-stack">
              <div>
                <div class="studio-control-label" style="margin-bottom: 8px;">Режим фона мини-плеера</div>
                <div class="studio-segmented-row four" role="group" aria-label="Режим фона мини-плеера">
                  ${[
                    { val: 'sync', label: 'Как в плеере' },
                    { val: 'custom', label: 'Свой фон' },
                    { val: 'cover', label: 'Обложка' },
                    { val: 'solid', label: 'Градиент' }
                  ].map(opt => `
                    <button type="button" class="studio-mini-mode-btn ${miniBgModeVal === opt.val ? 'active' : ''}" data-mini-bg-mode="${opt.val}">${opt.label}</button>
                  `).join('')}
                </div>
              </div>

              <div class="studio-wallpaper-card ${miniBgModeVal === 'custom' ? '' : 'hidden'}" id="mini-bg-upload-card">
                <div class="studio-wallpaper-thumb mini-thumb ${savedMiniBgImage ? 'has-media' : ''}" id="studio-mini-bg-thumb" style="${savedMiniBgImage ? `background-image: url('${savedMiniBgImage.replace(/'/g, '%27')}'); background-position: ${customTheme.miniBgPosX ?? 50}% ${customTheme.miniBgPosY ?? 50}%;` : ''}">
                  ${savedMiniBgImage ? '' : '<span>Нет фото</span>'}
                </div>
                <div class="studio-wallpaper-actions">
                  <div class="studio-wallpaper-btn-row" style="width:100%;">
                    <button type="button" id="mini-bg-open-gallery-btn" class="studio-primary-btn" style="flex:1;">
                      <span>Галерея / GIF</span>
                    </button>
                    <button type="button" id="mini-bg-upload-btn" class="studio-secondary-btn">
                      <span>С файла</span>
                    </button>
                  </div>
                  <div class="studio-wallpaper-btn-row">
                    <button type="button" id="mini-bg-crop-btn" class="studio-secondary-btn ${savedMiniBgImage ? '' : 'hidden'}">
                      <span>Кадрировать 370×110</span>
                    </button>
                    <button type="button" id="mini-bg-clear-btn" class="studio-danger-btn ${savedMiniBgImage ? '' : 'hidden'}">
                      <span>Удалить</span>
                    </button>
                  </div>
                  <input type="file" id="mini-bg-file-input" accept="image/*,.gif,.webp,.png,.jpg,.jpeg" style="display: none;">
                </div>
              </div>

              <div class="studio-swatches-grid two-col">
                ${renderSwatchField('theme-mini-bg-color1', 'Мини-фон 1', customTheme.miniBgColor1 || '#151622')}
                ${renderSwatchField('theme-mini-bg-color2', 'Мини-фон 2', customTheme.miniBgColor2 || '#0a0a0f')}
              </div>

              ${renderSliderRow({
                id: 'theme-mini-bg-opacity-slider',
                valId: 'mini-bg-opacity-val-text',
                label: 'Видимость фото / обложки мини-плеера',
                valueText: `${customTheme.miniBgOpacity ?? 85}%`,
                min: 0,
                max: 100,
                value: customTheme.miniBgOpacity ?? 85
              })}

              ${renderSliderRow({
                id: 'theme-mini-scrim-slider',
                valId: 'mini-scrim-val-text',
                label: 'Затемнение фона мини-плеера',
                valueText: `${Math.round((customTheme.miniWallpaperDim ?? 0.34) * 100)}%`,
                min: 0,
                max: 85,
                value: Math.round((customTheme.miniWallpaperDim ?? 0.34) * 100)
              })}

              ${renderSliderRow({
                id: 'theme-mini-wp-blur-slider',
                valId: 'mini-wp-blur-val-text',
                label: 'Размытие фото мини-плеера',
                hint: '0px — идеально чёткий фон без замыливания',
                valueText: `${customTheme.miniWallpaperBlur ?? 0}px`,
                min: 0,
                max: 24,
                value: customTheme.miniWallpaperBlur ?? 0
              })}

              <div class="studio-switch-row compact">
                <div>
                  <div class="studio-control-label">Синхронизировать размытие мини-плеера</div>
                  <div class="studio-control-hint">Отключите, чтобы задать мини-плееру отдельный Backdrop Blur</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="theme-mini-blur-sync" ${miniBlurSyncVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              ${renderSliderRow({
                id: 'theme-mini-blur-slider',
                valId: 'mini-glass-blur-val-text',
                label: 'Стеклянное размытие (Backdrop Blur)',
                hint: 'Управляет резкостью подложки мини-плеера отдельно от окна',
                valueText: !miniBlurSyncVal && customTheme.miniBlur !== null && customTheme.miniBlur !== undefined ? `${customTheme.miniBlur}px` : 'Как в плеере',
                min: 0,
                max: 48,
                value: !miniBlurSyncVal && customTheme.miniBlur !== null && customTheme.miniBlur !== undefined ? customTheme.miniBlur : (customTheme.blur ?? 26),
                disabled: miniBlurSyncVal
              })}
            </div>
          </div>

          <div class="settings-section studio-card" data-section="capsule-studio" id="capsule-studio-section">
            <div class="studio-section-head">
              <div>
                <h3>Динамическая капсула (Dynamic Drop)</h3>
                <p class="studio-section-desc">Компактный виджет поверх окон и игр с нулевой просадкой FPS и синхронизацией с вашей темой</p>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="studio-mode-chip is-custom">0% FPS DROP</span>
                <button type="button" id="studio-open-capsule-btn" class="studio-primary-btn">Открыть Капсулу</button>
              </div>
            </div>

            <div class="studio-capsule-preview-stage" id="studio-capsule-preview"
              data-shape="${escapeHTML(capAnchorVal === 'top-center' ? capShapeVal : 'pill')}"
              data-anchor="${escapeHTML(capAnchorVal)}"
              data-surface="${escapeHTML(capSurfaceVal)}"
              data-slim="${String(capSlimVal)}"
              data-preview-state="expanded">
              <div class="scp-toolbar">
                <span class="scp-label">Предпросмотр капсулы</span>
                <div class="scp-state-toggle" role="group" aria-label="Состояние предпросмотра">
                  <button type="button" class="scp-state-btn" data-cap-preview="idle">Покой</button>
                  <button type="button" class="scp-state-btn active" data-cap-preview="expanded">Раскрыта</button>
                </div>
              </div>
              <div class="scp-viewport">
                <div class="scp-widget-wrap">
                  <svg class="scp-ear scp-ear-l" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M16 0 L0 0 C8.837 0 16 7.163 16 16 Z" fill="currentColor"/></svg>
                  <div class="scp-widget">
                    <div class="scp-bg-img" id="scp-bg-img" style="${savedCapsuleBgImage ? `background-image:url('${savedCapsuleBgImage.replace(/'/g, '%27')}');` : ''}"></div>
                    <div class="scp-idle-row">
                      <span class="scp-mini-dot"></span>
                      <span class="scp-idle-title">Midnight Reflections</span>
                      <span class="scp-eq"><i></i><i></i><i></i></span>
                    </div>
                    <div class="scp-exp-row">
                      <div class="scp-cover"></div>
                      <div class="scp-meta">
                        <div class="scp-title">Midnight Reflections</div>
                        <div class="scp-artist">Glass Collective</div>
                        <div class="scp-lyric ${capLyricsVal ? '' : 'hidden'}">Огни ночного города плывут</div>
                      </div>
                      <span class="scp-play-dot"></span>
                    </div>
                    <div class="scp-progress"><span style="width: 44%;"></span></div>
                  </div>
                  <svg class="scp-ear scp-ear-r" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M0 0 L16 0 C7.163 0 0 7.163 0 16 Z" fill="currentColor"/></svg>
                </div>
              </div>
            </div>

            <div class="studio-controls-stack">
              <div>
                <div class="studio-control-label" style="margin-bottom: 8px;">Форма виджета</div>
                <div class="studio-segmented-row" style="grid-template-columns: repeat(2, minmax(0, 1fr));" role="group" aria-label="Форма капсулы">
                  <button type="button" class="studio-cap-shape-btn studio-seg-btn ${capShapeVal === 'drop' ? 'active' : ''}" data-cap-shape="drop">Капля (Drop)</button>
                  <button type="button" class="studio-cap-shape-btn studio-seg-btn ${capShapeVal === 'pill' ? 'active' : ''}" data-cap-shape="pill">Таблетка (Pill)</button>
                </div>
              </div>

              <div>
                <div class="studio-control-label" style="margin-bottom: 8px;">Стиль поверхности</div>
                <div class="studio-segmented-row five" role="group" aria-label="Поверхность капсулы">
                  ${[
                    { val: 'sync', label: 'Тема' },
                    { val: 'cover', label: 'Обложка' },
                    { val: 'oled', label: 'OLED' },
                    { val: 'glass', label: 'Стекло' },
                    { val: 'custom', label: 'Свой фон' }
                  ].map(opt => `<button type="button" class="studio-cap-surface-btn studio-seg-btn ${capSurfaceVal === opt.val ? 'active' : ''}" data-cap-surface="${opt.val}">${opt.label}</button>`).join('')}
                </div>
              </div>

              <div class="studio-wallpaper-card ${capSurfaceVal === 'custom' ? '' : 'hidden'}" id="capsule-bg-upload-card">
                <div class="studio-wallpaper-thumb mini-thumb ${savedCapsuleBgImage ? 'has-media' : ''}" id="studio-capsule-bg-thumb" style="${savedCapsuleBgImage ? `background-image: url('${savedCapsuleBgImage.replace(/'/g, '%27')}');` : ''}">
                  ${savedCapsuleBgImage ? '' : '<span>Нет фото</span>'}
                </div>
                <div class="studio-wallpaper-actions">
                  <div class="studio-wallpaper-btn-row" style="width:100%;">
                    <button type="button" id="capsule-bg-open-gallery-btn" class="studio-primary-btn" style="flex:1;">Галерея / GIF</button>
                    <button type="button" id="capsule-bg-upload-btn" class="studio-secondary-btn">С файла</button>
                    <button type="button" id="capsule-bg-clear-btn" class="studio-danger-btn ${savedCapsuleBgImage ? '' : 'hidden'}">Удалить</button>
                  </div>
                  <input type="file" id="capsule-bg-file-input" accept="image/*,.gif,.webp,.png,.jpg,.jpeg" style="display:none;">
                </div>
              </div>

              <div>
                <div class="studio-control-label" style="margin-bottom: 8px;">Позиция на экране</div>
                <div class="studio-segmented-row four" role="group" aria-label="Позиция капсулы">
                  ${[
                    { val: 'top-center', label: 'Сверху центр' },
                    { val: 'top-left', label: 'Слева сверху' },
                    { val: 'top-right', label: 'Справа сверху' },
                    { val: 'bottom-center', label: 'Снизу центр' }
                  ].map(opt => `<button type="button" class="studio-cap-anchor-btn studio-seg-btn ${capAnchorVal === opt.val ? 'active' : ''}" data-cap-anchor="${opt.val}">${opt.label}</button>`).join('')}
                </div>
                <div class="studio-control-hint" style="margin-top:6px;">При выборе боковой или нижней позиции форма автоматически адаптируется в аккуратную таблетку без обрезки углов.</div>
              </div>

              ${renderSliderRow({
                id: 'theme-cap-idle-opacity-slider',
                valId: 'cap-idle-opacity-val-text',
                label: 'Прозрачность в режиме покоя',
                valueText: `${capIdleOpacityVal}%`,
                min: 55,
                max: 100,
                value: capIdleOpacityVal
              })}

              <div class="studio-switch-row">
                <div>
                  <div class="studio-control-label">Закрепить позицию (Lock)</div>
                  <div class="studio-control-hint">Отключите, чтобы перетаскивать капсулу мышью по экрану с автоприлипанием</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="cap-locked-checkbox" ${capLockedVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div class="studio-switch-row">
                <div>
                  <div class="studio-control-label">Игровой Эко-режим (0% FPS Drop)</div>
                  <div class="studio-control-hint">При сворачивании в капсулу, мини-плеер или трей плавно останавливает видеофоны, визуализатор, CSS-анимации и размытие главного окна</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="cap-eco-checkbox" ${capEcoVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div class="studio-switch-row">
                <div>
                  <div class="studio-control-label">Всплывающее превью при смене трека</div>
                  <div class="studio-control-hint">На 2.5 сек показывает название нового трека и снова сворачивается</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="cap-peek-checkbox" ${capPeekVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div class="studio-switch-row">
                <div>
                  <div class="studio-control-label">Показывать строку текста песни (Lyrics)</div>
                  <div class="studio-control-hint">Текущая синхронизированная строка прямо внутри раскрытой капсулы</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="cap-lyrics-checkbox" ${capLyricsVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>

              <div class="studio-switch-row">
                <div>
                  <div class="studio-control-label">Ультра-тонкий режим (Whisper-Slim)</div>
                  <div class="studio-control-hint">В покое сворачивается в полоску 120×6 px и раскрывается при касании курсором</div>
                </div>
                <label class="switch">
                  <input type="checkbox" id="cap-slim-checkbox" ${capSlimVal ? 'checked' : ''}>
                  <span class="slider round"></span>
                </label>
              </div>
            </div>
          </div>

          <div class="settings-section" data-section="desktop-essentials" id="desktop-essentials-section">
            <div class="studio-section-head">
              <div>
                <h3>Система, трей и горячие клавиши</h3>
                <p class="studio-section-desc">Поведение окна, аудиовыход, таймер сна и управление музыкой поверх игр</p>
              </div>
              <button type="button" id="settings-open-hotkeys-btn" class="studio-secondary-btn">Горячие клавиши (?)</button>
            </div>

            ${isElectron ? `
            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Сворачивать окно в Капсулу</div>
                <div class="studio-control-hint">Кнопка сворачивания переводит плеер в динамическую капсулу вместо панели задач</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="pref-minimize-capsule" ${prefMinToCap ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Сворачивать в системный трей при закрытии</div>
                <div class="studio-control-hint">Музыка продолжит играть в фоне рядом с часами Windows</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="pref-close-tray" ${prefCloseToTray ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Запускать вместе с Windows</div>
                <div class="studio-control-hint">Автоматический старт GlassPlayer при входе в систему</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="pref-start-windows" ${prefStartWin ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Глобальные медиа-клавиши клавиатуры</div>
                <div class="studio-control-hint">Play/Pause, Следующий, Предыдущий и Стоп работают в любых программах</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="pref-global-media" ${prefGlobalMedia ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Игровые хоткеи (Alt+Shift+...)</div>
                <div class="studio-control-hint">Alt+Shift+P (пауза), Left/Right (трек), Up/Down (громкость), M (мут), L (лайк), C (капсула), G (Ghost)</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="pref-gaming-hotkeys" ${prefGamingHotkeys ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row" style="gap: 10px;">
              <div>
                <div class="studio-control-label">Глобальный хоткей мута звука</div>
                <div class="studio-control-hint">Глушит только GlassPlayer в играх, свёрнутой капсуле и мини-плеере</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <kbd id="pref-mute-shortcut-badge" class="gp-kbd">${escapeHTML((typeof localStorage !== 'undefined' && localStorage.getItem('gp_global_mute_shortcut')) || 'Alt+Shift+M')}</kbd>
                <button type="button" id="pref-mute-shortcut-record-btn" class="studio-action-btn" style="padding:5px 10px;font-size:11.5px;">Изменить</button>
                <button type="button" id="pref-mute-shortcut-reset-btn" class="studio-action-btn" style="padding:5px 8px;font-size:11.5px;" title="Сбросить на Alt+Shift+M">Сброс</button>
              </div>
            </div>
            ` : ''}

            <div class="settings-info-row" style="flex-direction: column; align-items: stretch; gap: 8px; margin-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 12px;">
              <label for="settings-audio-device-select" class="studio-control-label">Устройство вывода звука</label>
              <select id="settings-audio-device-select" class="studio-text-input" style="cursor:pointer;">
                <option value="default">По умолчанию (система)</option>
              </select>
            </div>

            <div class="settings-info-row" style="flex-direction: column; align-items: stretch; gap: 8px; margin-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span class="studio-control-label">Таймер сна (плавное затухание)</span>
                <span id="settings-sleep-status" class="studio-value-pill">Выключен</span>
              </div>
              <div class="studio-sleep-pills" id="settings-sleep-pills">
                ${[
                  { v: '0', label: 'Выкл' },
                  { v: '15', label: '15 мин' },
                  { v: '30', label: '30 мин' },
                  { v: '45', label: '45 мин' },
                  { v: '60', label: '60 мин' },
                  { v: 'track', label: 'До конца трека' }
                ].map(p => `<button type="button" class="studio-sleep-pill" data-sleep-mode="${p.v}">${p.label}</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="settings-section" data-section="interface-effects">
            <h3>Эффекты интерфейса</h3>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Динамический цвет обложки</div>
                <div class="studio-control-hint">Подстраивает акцент плеера под обложку играющего трека</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="dynamic-cover-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_dynamic_cover') === 'true') ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Аудио-визуализатор</div>
                <div class="studio-control-hint">Живой спектр частот в нижней панели плеера</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="visualizer-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_visualizer') === 'true') ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>
          </div>

          <div class="settings-section" data-section="mobile-player-style">
            <h3>Стиль мобильного плеера</h3>
            <p class="studio-section-desc" style="margin-bottom: 4px;">Выберите удобный формат плеера для смартфона и компактных экранов.</p>
            <div class="mobile-player-style-options" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px;">
              <button type="button" class="view-btn mobile-style-btn ${currentMobileStyle === 'minimal' ? 'active' : ''}" data-style="minimal" style="padding: 12px 14px; display: flex; flex-direction: column; align-items: flex-start; text-align: left; height: auto; gap: 4px; border-radius: var(--radius-control, 12px); cursor: pointer;">
                <div style="font-weight: 600; font-size: 13px;">Компактный (Стриминг)</div>
                <div style="font-size: 11px; opacity: 0.72;">Мини-панель 56px со скраббером + раскрытие на весь экран с жестами</div>
              </button>
              <button type="button" class="view-btn mobile-style-btn ${currentMobileStyle === 'classic' ? 'active' : ''}" data-style="classic" style="padding: 12px 14px; display: flex; flex-direction: column; align-items: flex-start; text-align: left; height: auto; gap: 4px; border-radius: var(--radius-control, 12px); cursor: pointer;">
                <div style="font-weight: 600; font-size: 13px;">Классический (Виджет)</div>
                <div style="font-size: 11px; opacity: 0.72;">Панель-виджет со всеми кнопками, таймингом и перемоткой без разворота</div>
              </button>
            </div>
          </div>

          <div class="settings-section" data-section="privacy-integrations">
            <h3>Приватность и интеграции</h3>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Трансляция в Discord (Rich Presence)</div>
                <div class="studio-control-hint">Показывать текущий трек и статус воспроизведения в вашем профиле Discord</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="discord-rpc-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_discord_rpc_enabled') === 'false') ? '' : 'checked'}>
                <span class="slider round"></span>
              </label>
            </div>

            <div class="studio-switch-row">
              <div>
                <div class="studio-control-label">Скрывать избранные треки</div>
                <div class="studio-control-hint">Другие пользователи не увидят список ваших лайков при просмотре профиля</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="hide-likes-checkbox" ${(typeof localStorage !== 'undefined' && (localStorage.getItem('gp_hide_likes') === 'true' || (window.currentUser && window.currentUser.hideLikes))) ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>
          </div>

      <div class="settings-section studio-audio-console" data-section="audio-effects">
        <div class="studio-audio-header">
          <div>
            <h3 style="margin: 0; padding: 0; border: none;">Студия звука и ремиксов</h3>
            <div class="studio-audio-subtitle" id="studio-fx-summary-text">${(window.GP && window.GP.Audio && typeof window.GP.Audio.getActiveEffectsSummary === 'function') ? escapeHTML(window.GP.Audio.getActiveEffectsSummary().description) : 'Эквалайзер, Pro Bass Boost, Slowed + Reverb и экспорт треков'}</div>
          </div>
          <button type="button" id="studio-fx-reset-all-btn" class="studio-reset-pill">Сбросить всё</button>
        </div>

        <div class="studio-presets-block">
          <div class="studio-block-label">Быстрые пресеты ремиксов (1-Click Studio FX)</div>
          <div class="studio-preset-grid">
            ${[
              { id: 'original', title: 'Оригинал', sub: 'Чистый звук', badge: 'FLAT' },
              { id: 'slowed_reverb', title: 'Slowed + Reverb', sub: '0.85x + Холл', badge: 'REMIX' },
              { id: 'nightcore', title: 'Nightcore', sub: '1.25x + Драйв', badge: '1.25X' },
              { id: 'bass_808', title: '808 Bass Slam', sub: 'Глубокий 55Hz саб', badge: '808 SUB' },
              { id: 'lofi', title: 'Lo-Fi Tape', sub: 'Теплый винил 0.95x', badge: 'VINTAGE' },
              { id: 'spatial_8d', title: '8D Spatial', sub: 'Панорама 360°', badge: '360°' }
            ].map(p => {
              const curPreset = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_preset')) || 'original';
              return `
                <button type="button" class="studio-preset-card ${curPreset === p.id ? 'active' : ''}" data-studio-preset="${p.id}">
                  <div class="studio-preset-top">
                    <span class="studio-preset-title">${p.title}</span>
                    <span class="studio-preset-badge">${p.badge}</span>
                  </div>
                  <span class="studio-preset-sub">${p.sub}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="studio-fx-card">
          <div class="studio-fx-card-header">
            <span class="studio-fx-card-title">5-полосный графический эквалайзер</span>
            <button type="button" id="studio-eq-reset-btn" class="studio-mini-action-btn">В ноль (0 dB)</button>
          </div>
          <div class="eq-panel">
            ${[
              { hz: 60, label: '60Hz', desc: 'Sub' },
              { hz: 230, label: '230Hz', desc: 'Bass' },
              { hz: 910, label: '910Hz', desc: 'Mid' },
              { hz: 4000, label: '4kHz', desc: 'Presence' },
              { hz: 14000, label: '14kHz', desc: 'Air' }
            ].map(band => {
              const val = (typeof localStorage !== 'undefined' && localStorage.getItem(`gp_eq_${band.hz}`)) || '0';
              return `
                <label class="eq-band">
                  <span class="eq-band-value" id="eq-${band.hz}-value">${Number(val) > 0 ? '+' + val : val}dB</span>
                  <input class="eq-slider" data-frequency="${band.hz}" type="range" min="-12" max="12" step="1" value="${val}">
                  <span class="eq-band-label">${band.label}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>

        <div class="studio-fx-card">
          <div class="studio-fx-card-header">
            <div>
              <div class="studio-fx-card-title">Pro Bass Boost & Soft Clipper</div>
              <div class="studio-fx-card-desc">Двухполосное усиление низких частот с защитой от перегруза и хрипа</div>
            </div>
            <div style="display: flex; align-items: center; gap: 10px;">
              <span class="studio-value-pill" id="bass-gain-val-text">${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_bassboost') === 'true') ? '+' + ((typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_bass_gain')) || '10') + ' dB' : 'Выкл'}</span>
              <label class="switch">
                <input type="checkbox" id="effect-bassboost-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_bassboost') === 'true') ? 'checked' : ''}>
                <span class="slider round"></span>
              </label>
            </div>
          </div>

          <div class="studio-bass-controls">
            <div class="studio-mode-pills" role="group" aria-label="Режим баса">
              ${(() => {
                const bMode = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_bass_mode')) || 'punch';
                return `
                  <button type="button" class="studio-mode-pill ${bMode !== 'sub' ? 'active' : ''}" data-bass-mode="punch">Punch Kick (100 Hz — плотный удар)</button>
                  <button type="button" class="studio-mode-pill ${bMode === 'sub' ? 'active' : ''}" data-bass-mode="sub">Deep Sub 808 (55 Hz — глубокий саб)</button>
                `;
              })()}
            </div>
            <div class="studio-slider-wrap">
              <input type="range" id="effect-bass-gain-slider" class="studio-range-slider" min="0" max="18" step="1" value="${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_bass_gain')) || '10'}">
              <div class="studio-slider-marks">
                <span>0 dB</span>
                <span>+6 dB (Warm)</span>
                <span>+10 dB (Club)</span>
                <span>+14 dB (808)</span>
                <span>+18 dB (Max)</span>
              </div>
            </div>
          </div>
        </div>

        <div class="studio-fx-card">
          <div class="studio-fx-card-header">
            <div>
              <div class="studio-fx-card-title">Атмосфера, Пространство и Нормализация</div>
              <div class="studio-fx-card-desc">Студийный ревербератор (Slowed Hall), 8D панорама и выравнивание громкости</div>
            </div>
            <span class="studio-value-pill" id="reverb-val-text">${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_reverb')) || '0'}%</span>
          </div>

          <div class="studio-slider-wrap" style="margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px;">
              <span style="color: var(--text-dim);">Пространственный Reverb (Hall Mix):</span>
            </div>
            <input type="range" id="effect-reverb-slider" class="studio-range-slider" min="0" max="100" step="2" value="${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_reverb')) || '0'}">
            <div class="studio-slider-marks">
              <span>0% (Сухой)</span>
              <span>25% (Комната)</span>
              <span>45% (Slowed Hall)</span>
              <span>80% (Атмосфера)</span>
            </div>
          </div>

          <div class="studio-toggle-row">
            <div>
              <div class="studio-toggle-title">8D Spatial Audio (360° в наушниках)</div>
              <div class="studio-toggle-sub">Плавное вращение звуковой сцены вокруг головы</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="effect-8d-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_8d') === 'true') ? 'checked' : ''}>
              <span class="slider round"></span>
            </label>
          </div>

          <div class="studio-toggle-row" style="margin-top: 8px;">
            <div>
              <div class="studio-toggle-title">Нормализация звука (Studio Dynamics Compressor)</div>
              <div class="studio-toggle-sub">Выравнивает громкость тихих и громких треков без искажений</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="effect-normalization-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_normalization') === 'true') ? 'checked' : ''}>
              <span class="slider round"></span>
            </label>
          </div>
        </div>

        <div class="studio-fx-card">
          <div class="studio-fx-card-header">
            <div>
              <div class="studio-fx-card-title">Темп, Тональность и Nightcore / Slowed</div>
              <div class="studio-fx-card-desc">Управление скоростью и высотой тона в реальном времени</div>
            </div>
            <span class="studio-value-pill" id="speed-val-text">${Number((typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_speed')) || '1.0').toFixed(2)}x</span>
          </div>

          <div class="studio-speed-pills">
            ${[
              { val: '0.75', label: '0.75x Deep' },
              { val: '0.85', label: '0.85x Slowed' },
              { val: '1.00', label: '1.0x Оригинал' },
              { val: '1.15', label: '1.15x Drive' },
              { val: '1.25', label: '1.25x Nightcore' },
              { val: '1.50', label: '1.5x Turbo' }
            ].map(sp => {
              const curSp = Number((typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_speed')) || '1.0').toFixed(2);
              return `<button type="button" class="speed-preset-pill ${curSp === Number(sp.val).toFixed(2) ? 'active' : ''}" data-speed-val="${sp.val}">${sp.label}</button>`;
            }).join('')}
          </div>

          <div class="studio-slider-wrap" style="margin-bottom: 14px;">
            <input type="range" id="effect-speed-slider" class="studio-range-slider" min="0.5" max="2.0" step="0.05" value="${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_speed')) || '1.0'}">
          </div>

          <div class="studio-slider-wrap" style="margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px;">
              <span style="color: var(--text-dim);">Тональность вокала и инструментов (Pitch Shift):</span>
              <span id="pitch-val-text" style="color: var(--text-color); font-weight: 600;">${Number((typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_pitch_linked') === 'true') ? (localStorage.getItem('gp_effect_speed') || '1.0') : '1.0').toFixed(2)}x</span>
            </div>
            <input type="range" id="effect-pitch-slider" class="studio-range-slider" min="0.5" max="2.0" step="0.05" value="${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_pitch_linked') === 'true') ? (localStorage.getItem('gp_effect_speed') || '1.0') : '1.0'}" style="${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_pitch_linked') === 'true') ? '' : 'opacity: 0.5; pointer-events: none;'}">
          </div>

          <div class="studio-toggle-row">
            <div>
              <div class="studio-toggle-title">Связать тональность со скоростью (Аналоговый винил / Nightcore / Slowed)</div>
              <div class="studio-toggle-sub">При замедлении голос становится ниже и глубже, при ускорении — выше</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="effect-pitch-linked-checkbox" ${(typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_pitch_linked') === 'true') ? 'checked' : ''}>
              <span class="slider round"></span>
            </label>
          </div>
        </div>
      </div>

      <div class="settings-section" data-section="listening-stats">
        <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255, 255, 255, 0.06); padding-bottom: 8px;">
          <h3 style="margin: 0; padding: 0; border: none;">Статистика прослушивания</h3>
          <button id="open-full-stats-btn" type="button" style="background: color-mix(in srgb, var(--accent-color, #fff) 12%, transparent); border: 1px solid color-mix(in srgb, var(--accent-color, #fff) 25%, transparent); color: var(--accent-color, #fff); font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 8px; cursor: pointer;">Подробнее</button>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-label">Общее время прослушивания:</span>
          <span class="settings-info-value">${totalHours} ч</span>
        </div>
        <div style="margin-top: 10px; margin-bottom: 8px; font-weight: 500; font-size: 13px; color: var(--text-dim, rgba(255,255,255,0.7));">
          Топ треки:
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${topTracks.length > 0 ? topTracks.map((track, i) => {
            const trackCover = getOptimalCover(track.thumbnail);
            const fallbackTrackCover = getFallbackCover(track.thumbnail);
            return `
              <div style="display: flex; align-items: center; gap: 10px; background: rgba(255,255,255,0.03); padding: 6px 10px; border-radius: 6px;">
                <div style="font-weight: bold; color: var(--accent-color, #ffffff); width: 15px;">${i + 1}</div>
                <img src="${trackCover}" onerror="if(!this.dataset.fallback){this.dataset.fallback='1';this.src='${fallbackTrackCover}';}" style="width: 32px; height: 32px; border-radius: 4px; object-fit: cover;">
                <div style="flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  <div style="font-weight: 500; font-size: 13px; color: var(--text-color, #fff); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHTML(track.title)}</div>
                  <div style="font-size: 11px; color: var(--text-dim, rgba(255,255,255,0.5)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHTML(track.artist)}</div>
                </div>
                <div style="font-size: 12px; color: var(--text-dim, rgba(255,255,255,0.4));">${track.count} воспр.</div>
              </div>
            `;
          }).join('') : '<div style="color: var(--text-dim, rgba(255,255,255,0.4)); font-size: 12px; padding: 4px 0;">Нет данных о прослушиваниях</div>'}
        </div>
      </div>

      <div class="settings-section" data-section="user-info">
        <h3>Информация о приложении</h3>
        <div class="settings-info-row">
          <span class="settings-info-label">Активный профиль:</span>
          <span class="settings-info-value" id="settings-profile-val">${escapeHTML(currentProfile)}</span>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-label">Платформа:</span>
          <span class="settings-info-value">${isElectron ? 'Electron Client' : 'Web Browser'}</span>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-label">Текущая версия:</span>
          <span class="settings-info-value" style="display: inline-flex; align-items: center; gap: 8px;">
            <span class="app-version-badge">v${APP_VERSION}</span>
            <button id="settings-open-changelog-btn" class="settings-changelog-btn" type="button" style="background: rgba(255,255,255,0.08); border: 1px solid var(--card-border, rgba(255,255,255,0.12)); border-radius: 12px; padding: 2px 10px; font-size: 11px; color: var(--accent-color, #fff); cursor: pointer; transition: all 0.2s ease;">Что нового?</button>
          </span>
        </div>
        
        <div class="settings-info-row" style="flex-direction: column; align-items: stretch; gap: 8px; margin-top: 15px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 15px;">
          <span class="settings-info-label" style="font-weight: 600; margin-bottom: 2px;">Адрес сервера (API URL):</span>
          <div style="display: flex; gap: 8px; width: 100%;">
            <input type="text" id="settings-backend-url-input" class="search-box" value="${API_URL}" style="flex: 1; min-height: 38px; height: 38px; padding: 0 12px; font-size: 12px; margin: 0; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; color: #fff;">
            <button id="settings-save-backend-btn" class="view-btn" style="height: 38px; padding: 0 16px; font-size: 12px; border-radius: 10px;">
              <span>Сохранить</span>
            </button>
            <button id="settings-reset-backend-btn" class="view-btn danger" style="height: 38px; padding: 0 16px; font-size: 12px; border-radius: 10px;">
              <span>Сброс</span>
            </button>
          </div>
          <p style="font-size: 11px; color: rgba(255,255,255,0.4); margin: 4px 0 0;">Используйте зеркало, если основной сервер Render заблокирован вашим провайдером.</p>
        </div>

        <div class="settings-info-row" style="flex-direction: column; align-items: stretch; gap: 8px; margin-top: 15px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 15px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="settings-info-label" style="font-weight: 600;">Управление кэшем:</span>
            <button id="settings-clear-cache-btn" class="view-btn" style="padding: 6px 14px; font-size: 12px; height: auto;">
              <span>Очистить кэш (обложки / треки)</span>
            </button>
          </div>
          <p style="font-size: 11px; color: rgba(255,255,255,0.4); margin: 2px 0 0;">Очищает кэшированные рекомендации, историю поиска и временные блобы.</p>
        </div>

        ${isElectron ? `
        <div style="margin-top: 15px; display: flex; justify-content: flex-start;">
          <button id="manual-check-updates-btn" class="view-btn" style="padding: 8px 16px; font-size: 12px; height: auto;">
            <span>Проверить обновление</span>
          </button>
        </div>
        ` : ''}
      </div>
        </div>
        ${isVisualStudio ? `
        <aside class="studio-preview-column" aria-label="Предпросмотр темы в реальном времени">
          <div class="studio-live-stage">
            <div class="studio-stage-header">
              <span class="studio-stage-title">Живой предпросмотр</span>
              <span class="studio-contrast-badge grade-${contrastDiag.grade.toLowerCase()}" id="studio-contrast-badge">
                Контраст ${contrastDiag.grade} · ${contrastDiag.minRatio}:1
              </span>
            </div>

            <div class="studio-stage-viewport">
              <div class="stage-bg-layer"></div>
              <div class="stage-wallpaper-layer"></div>
              <div class="stage-header-bar">
                <div class="stage-dots"><i></i><i></i><i></i></div>
                <div class="stage-search-pill">Поиск треков...</div>
                <div class="stage-avatar-dot"></div>
              </div>

              <div class="stage-workspace-body">
                <div class="stage-mini-sidebar" id="stage-mini-sidebar">
                  <span class="stage-sb-logo">GP</span>
                  <div class="stage-sb-nav">
                    <i class="is-active"></i>
                    <i></i>
                    <i></i>
                    <i></i>
                  </div>
                  <div class="stage-sb-orb-wrap ${sidebarLiquidVal === 'off' ? 'hidden' : ''}" id="stage-sb-orb-wrap">
                    <span class="stage-liquid-sphere mode-${escapeHTML(sidebarLiquidVal)}" id="stage-liquid-sphere"></span>
                  </div>
                </div>
                <div class="stage-body">
                  <div class="stage-hero-row">
                    <div class="stage-greeting-group">
                      <div class="stage-greeting">Добрый вечер</div>
                      <div class="stage-subgreeting">Персональная подборка GlassPlayer</div>
                    </div>
                    <button type="button" class="stage-cta-btn" tabindex="-1">Слушать</button>
                  </div>

                  <div class="stage-cards-list">
                    <div class="stage-track-card is-active">
                      <div class="stage-cover cover-a"></div>
                      <div class="stage-track-meta">
                        <div class="stage-track-title">Midnight Reflections</div>
                        <div class="stage-track-artist">Glass Collective · 3:24</div>
                      </div>
                      <span class="stage-play-circle">
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                      </span>
                    </div>
                    <div class="stage-track-card">
                      <div class="stage-cover cover-b"></div>
                      <div class="stage-track-meta">
                        <div class="stage-track-title">Velvet Horizon</div>
                        <div class="stage-track-artist">Nocturne Audio · 2:51</div>
                      </div>
                      <span class="stage-like-dot">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                      </span>
                    </div>
                  </div>

                  <div class="stage-player-dock ${playerBarStyleVal === 'docked' ? 'is-docked' : ''}" id="stage-player-dock">
                    <div class="stage-dock-cover"></div>
                    <div class="stage-dock-info">
                      <div class="stage-dock-title">Midnight Reflections</div>
                      <div class="stage-dock-bar"><span style="width: 62%;"></span></div>
                    </div>
                    <span class="stage-dock-play">
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div class="studio-stage-metrics" id="studio-stage-metrics">
              <div class="stage-metric">
                <span class="stage-metric-label">Материал</span>
                <span class="stage-metric-val" id="stage-metric-material">${escapeHTML(customTheme.cardStyle || 'glass')}</span>
              </div>
              <div class="stage-metric">
                <span class="stage-metric-label">Размытие</span>
                <span class="stage-metric-val" id="stage-metric-blur">${customTheme.glassEnabled === false ? 'Выкл' : `${customTheme.blur}px`}</span>
              </div>
              <div class="stage-metric">
                <span class="stage-metric-label">Шрифт</span>
                <span class="stage-metric-val" id="stage-metric-font">${escapeHTML(customTheme.fontFamily || 'Inter')}</span>
              </div>
            </div>
          </div>
        </aside>
        ` : ''}
      </div>
    `;

    tracksContainer.appendChild(panel);

    const visibleSectionsByScope = {
      settings: ['desktop-essentials', 'interface-effects', 'mobile-player-style', 'privacy-integrations', 'user-info'],
      studio: studioTab === 'audio'
        ? ['audio-effects']
        : ['theme-presets', 'theme-constructor', 'background-image', 'mini-player-studio', 'capsule-studio', 'mobile-player-style'],
      stats: ['listening-stats']
    };
    const visibleSections = visibleSectionsByScope[scope] || visibleSectionsByScope.settings;
    panel.querySelectorAll('[data-section]').forEach(section => {
      if (!visibleSections.includes(section.dataset.section)) {
        section.remove();
      }
    });

    const studioVisualTab = panel.querySelector('#studio-visual-tab');
    const studioAudioTab = panel.querySelector('#studio-audio-tab');
    if (studioVisualTab) {
      studioVisualTab.addEventListener('click', () => loadStudioView('visual'));
    }
    if (studioAudioTab) {
      studioAudioTab.addEventListener('click', () => loadStudioView('audio'));
    }

    // Helper: update CSS --range-progress fill on modern sliders
    function syncSliderFill(slider) {
      if (!slider || !slider.style) return;
      const min = parseFloat(slider.min);
      const max = parseFloat(slider.max);
      const val = parseFloat(slider.value);
      if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return;
      const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
      if (typeof slider.style.setProperty === 'function') {
        slider.style.setProperty('--range-progress', `${pct}%`);
      }
    }

    function syncAllSliderFills() {
      panel.querySelectorAll('input[type="range"]').forEach(syncSliderFill);
    }

    const btns = panel.querySelectorAll('.theme-option-btn');
    let activeBasePreset = (currentTheme !== 'custom' && PRESET_LABELS[currentTheme])
      ? currentTheme
      : (customTheme.basePreset || 'theme-dark-glass');

    function setCustomControlsState(enabled, presetKey) {
      // Never lock or inert controls on presets — users can customize immediately!
      ['#theme-constructor-section', '#background-image-section', '#mini-player-studio-section'].forEach((selector) => {
        const section = panel.querySelector(selector);
        if (!section) return;
        section.classList.remove('disabled-customizer');
        if (typeof section.removeAttribute === 'function') {
          section.removeAttribute('inert');
        }
        section.setAttribute('aria-disabled', 'false');
      });

      const modeChip = panel.querySelector('#studio-active-theme-chip');
      if (modeChip) {
        const label = enabled ? 'Custom активен' : (PRESET_LABELS[presetKey || activeBasePreset] || 'Пресет');
        modeChip.textContent = label;
        modeChip.classList.toggle('is-custom', enabled);
      }

      const statusBadge = panel.querySelector('#studio-constructor-status-badge');
      if (statusBadge) {
        statusBadge.textContent = enabled ? 'Live Sync · Custom' : `Live Sync · ${PRESET_LABELS[presetKey || activeBasePreset] || 'Пресет'}`;
        statusBadge.className = 'studio-live-badge';
      }
    }

    function activateCustomMode() {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('gp_theme', 'custom');
      }
      if (typeof document !== 'undefined' && document.body && document.body.classList) {
        ['theme-dark-glass', 'theme-pink-white', 'theme-silver-matrix', 'theme-frosted-midnight', 'theme-oled-minimal'].forEach((c) => {
          document.body.classList.remove(c);
        });
        document.body.classList.add('theme-custom');
      }
      btns.forEach(b => {
        const isCustom = b.dataset.theme === 'custom';
        b.classList.toggle('active', isCustom);
        b.setAttribute('aria-pressed', String(isCustom));
      });
      setCustomControlsState(true);
    }

    function syncMaterialControlStates(theme) {
      const glassActive = Boolean(
        theme.glassEnabled !== false &&
        theme.cardStyle !== 'solid' &&
        theme.cardStyle !== 'material' &&
        theme.cardStyle !== 'flat'
      );
      panel.querySelectorAll('[data-glass-dependent="1"]').forEach((row) => {
        row.classList.toggle('is-material-inactive', !glassActive);
      });
      const notice = panel.querySelector('#studio-material-inactive-notice');
      if (notice) {
        notice.classList.toggle('hidden', glassActive);
        if (!glassActive) {
          const reason = theme.glassEnabled === false ? 'стекло выключено' : (theme.cardStyle || 'solid');
          notice.textContent = `Для выбранного материала (${reason}) размытие, насыщенность и прозрачность стекла не применяются.`;
        }
      }
    }

    function updateStudioLiveDisplays(theme) {
      const setText = (id, text) => {
        const el = panel.querySelector(id);
        if (el) el.textContent = text;
      };

      const cardRad = theme.cardRadius !== undefined ? theme.cardRadius : 16;
      const ctrlRadAuto = theme.controlRadius === null || theme.controlRadius === undefined;
      const ctrlRadEffective = ctrlRadAuto ? Math.max(4, Math.min(20, Math.round(cardRad * 0.65))) : theme.controlRadius;

      setText('#angle-val-text', `${theme.bgAngle}°`);
      setText('#blur-val-text', `${theme.blur}px`);
      setText('#sat-val-text', `${theme.saturation}%`);
      setText('#transparency-val-text', `${Math.round(theme.panelTransparency * 100)}%`);
      setText('#sidebar-transparency-val-text', theme.sidebarTransparency !== null && theme.sidebarTransparency !== undefined
        ? `${Math.round(theme.sidebarTransparency * 100)}%`
        : 'Как у панелей');
      setText('#player-transparency-val-text', theme.playerBarTransparency !== null && theme.playerBarTransparency !== undefined
        ? `${Math.round(theme.playerBarTransparency * 100)}%`
        : 'Как у панелей');
      setText('#player-blur-val-text', theme.playerBarBlur !== null && theme.playerBarBlur !== undefined
        ? `${theme.playerBarBlur}px`
        : 'Как у панелей');
      setText('#mini-transparency-val-text', theme.miniTransparency !== null && theme.miniTransparency !== undefined
        ? `${Math.round(theme.miniTransparency * 100)}%`
        : 'Как у панелей');
      setText('#glow-val-text', `${Math.round(theme.glow * 100)}%`);
      setText('#card-radius-val-text', `${cardRad}px`);
      setText('#control-radius-val-text', ctrlRadAuto ? `Авто (${ctrlRadEffective}px)` : `${ctrlRadEffective}px`);
      setText('#radius-val-text', `${theme.windowRadius}px`);
      setText('#border-width-val-text', theme.borderWidth);
      setText('#scrim-val-text', `${Math.round(theme.wallpaperDim * 100)}%`);
      setText('#wallpaper-blur-val-text', `${theme.wallpaperBlur || 0}px`);
      setText('#mini-bg-opacity-val-text', `${theme.miniBgOpacity ?? 85}%`);
      setText('#mini-scrim-val-text', `${Math.round((theme.miniWallpaperDim ?? 0.34) * 100)}%`);
      setText('#mini-wp-blur-val-text', `${theme.miniWallpaperBlur ?? 0}px`);
      const isMiniBlurSynced = theme.miniBlurSync !== false || theme.miniBlur === null || theme.miniBlur === undefined;
      setText('#mini-glass-blur-val-text', !isMiniBlurSynced ? `${theme.miniBlur}px` : 'Как в плеере');

      // Update Live Preview Sidebar orb & Docked/Floating player dock
      const stageOrbWrap = panel.querySelector('#stage-sb-orb-wrap');
      const stageOrb = panel.querySelector('#stage-liquid-sphere');
      const liquidMode = theme.sidebarLiquidMode || 'organic';
      if (stageOrbWrap) stageOrbWrap.classList.toggle('hidden', liquidMode === 'off');
      if (stageOrb) stageOrb.className = `stage-liquid-sphere mode-${liquidMode}`;

      const stageDock = panel.querySelector('#stage-player-dock');
      if (stageDock) stageDock.classList.toggle('is-docked', theme.playerBarStyle === 'docked');

      // Update radius preset pill active state
      panel.querySelectorAll('.studio-radius-preset-btn').forEach((rp) => {
        rp.classList.toggle('active', Number(rp.dataset.radiusCard) === cardRad);
      });

      syncMaterialControlStates(theme);

      const miniPreviewEl = panel.querySelector('#studio-mini-preview');
      if (miniPreviewEl) {
        const mode = theme.miniBgMode || 'sync';
        miniPreviewEl.dataset.previewMode = mode;
        const baseEl = panel.querySelector('#smp-bg-base');
        const imgEl = panel.querySelector('#smp-bg-image');
        if (baseEl) {
          baseEl.style.background = `linear-gradient(${theme.miniBgAngle ?? 135}deg, ${theme.miniBgColor1 || '#151622'}, ${theme.miniBgColor2 || '#0a0a0f'})`;
        }
        if (imgEl) {
          const savedMiniUrl = typeof localStorage !== 'undefined' ? (localStorage.getItem('gp_mini_bg_image') || '') : '';
          const savedMainUrl = typeof localStorage !== 'undefined' ? (localStorage.getItem('gp_bg_image') || '') : '';
          const coverEl = document.getElementById('current-cover');
          const coverSrc = coverEl && coverEl.src && !coverEl.src.startsWith('data:image/svg') ? coverEl.src : '';
          let previewUrl = '';
          if (mode === 'custom') previewUrl = savedMiniUrl;
          else if (mode === 'cover') previewUrl = coverSrc;
          else if (mode === 'sync') previewUrl = savedMainUrl;

          const dim = theme.miniWallpaperDim ?? 0.34;
          const blurPx = mode === 'sync' ? (theme.wallpaperBlur || 0) : (theme.miniWallpaperBlur ?? 0);
          const posX = mode === 'sync' ? (theme.bgPosX ?? 50) : (theme.miniBgPosX ?? 50);
          const posY = mode === 'sync' ? (theme.bgPosY ?? 50) : (theme.miniBgPosY ?? 50);
          const zoom = mode === 'sync' ? (theme.bgZoom ?? 100) : (theme.miniBgZoom ?? 100);
          imgEl.style.backgroundImage = previewUrl && mode !== 'solid'
            ? `linear-gradient(rgba(4,5,12,${dim}), rgba(4,5,12,${dim})), url("${previewUrl}")`
            : 'none';
          imgEl.style.backgroundPosition = `${posX}% ${posY}%`;
          imgEl.style.transform = `scale(${((zoom / 100) * 1.04).toFixed(3)})`;
          imgEl.style.transformOrigin = `${posX}% ${posY}%`;
          imgEl.style.filter = `blur(${blurPx}px)`;
          imgEl.style.opacity = mode === 'solid' ? '0' : String((theme.miniBgOpacity ?? 85) / 100);
        }
      }

      // Update color swatch orbs & HEX badges
      const swatchPairs = [
        ['theme-bg-color1', theme.bgColor1],
        ['theme-bg-color2', theme.bgColor2],
        ['theme-card-color', theme.cardBg],
        ['theme-player-color', theme.playerBg],
        ['theme-accent-color', theme.accentColor],
        ['theme-text-color', theme.textColor],
        ['theme-glow-color', theme.glowColor],
        ['theme-mini-bg-color1', theme.miniBgColor1],
        ['theme-mini-bg-color2', theme.miniBgColor2]
      ];
      swatchPairs.forEach(([id, hex]) => {
        if (!hex) return;
        const input = panel.querySelector(`#${id}`);
        if (input && input.parentElement && input.parentElement.style) {
          input.parentElement.style.background = hex;
        }
        const hexEl = panel.querySelector(`[data-hex-for="${id}"]`);
        if (hexEl) hexEl.textContent = String(hex).toUpperCase();
      });

      const gradBar = panel.querySelector('#studio-gradient-preview-bar');
      if (gradBar && gradBar.style) {
        gradBar.style.background = `linear-gradient(${theme.bgAngle}deg, ${theme.bgColor1}, ${theme.bgColor2})`;
      }

      const customMiniFrame = panel.querySelector('#studio-custom-mini-frame');
      if (customMiniFrame && customMiniFrame.style) {
        customMiniFrame.style.background = `linear-gradient(${theme.bgAngle}deg, ${theme.bgColor1}, ${theme.bgColor2})`;
      }

      // Update live preview stage metrics & WCAG contrast badge
      setText('#stage-metric-material', theme.cardStyle || 'glass');
      setText('#stage-metric-blur', theme.glassEnabled === false ? 'Выкл' : `${theme.blur}px`);
      setText('#stage-metric-font', theme.fontFamily || 'Inter');

      const diagFn = (window.GP && window.GP.Theme && window.GP.Theme.getContrastDiagnostics) || null;
      const contrastBadge = panel.querySelector('#studio-contrast-badge');
      if (contrastBadge && typeof diagFn === 'function') {
        const diag = diagFn(theme);
        contrastBadge.textContent = `Контраст ${diag.grade} · ${diag.minRatio}:1`;
        contrastBadge.className = `studio-contrast-badge grade-${diag.grade.toLowerCase()}`;
      }

      syncAllSliderFills();
    }

    function syncControlsFromTheme(theme) {
      const setVal = (id, v) => {
        const el = panel.querySelector(id);
        if (el) el.value = String(v);
      };
      const setChk = (id, v) => {
        const el = panel.querySelector(id);
        if (el) el.checked = Boolean(v);
      };
      const setRowDisabled = (sliderId, isDis) => {
        const sl = panel.querySelector(sliderId);
        const row = sl?.closest?.('.studio-slider-row');
        if (row) row.classList.toggle('is-disabled', Boolean(isDis));
      };

      const sbSync = theme.sidebarTransparency === null || theme.sidebarTransparency === undefined;
      const plTransSync = theme.playerBarTransparency === null || theme.playerBarTransparency === undefined;
      const plBlurSync = theme.playerBarBlur === null || theme.playerBarBlur === undefined;
      const miniTransSynced = theme.miniTransparency === null || theme.miniTransparency === undefined;
      const miniBlurSynced = theme.miniBlurSync !== false || theme.miniBlur === null || theme.miniBlur === undefined;
      const ctrlRadAuto = theme.controlRadius === null || theme.controlRadius === undefined;
      const cardRad = theme.cardRadius !== undefined ? theme.cardRadius : 16;

      setVal('#theme-bg-color1', theme.bgColor1);
      setVal('#theme-bg-color2', theme.bgColor2);
      setVal('#theme-bg-angle', theme.bgAngle);
      setVal('#theme-text-color', theme.textColor);
      setVal('#theme-accent-color', theme.accentColor);
      setVal('#theme-player-color', theme.playerBg);
      setVal('#theme-card-color', theme.cardBg);
      setVal('#theme-font-family', theme.fontFamily);
      setChk('#theme-auto-contrast', theme.autoContrast !== false);
      setChk('#theme-glass-enabled', theme.glassEnabled !== false);
      setVal('#theme-blur-slider', theme.blur);
      setVal('#theme-saturation-slider', theme.saturation);
      setVal('#theme-transparency-slider', Math.round((theme.panelTransparency ?? 0.56) * 100));

      setChk('#theme-sidebar-trans-sync', sbSync);
      setVal('#theme-sidebar-transparency-slider', sbSync
        ? Math.round((theme.panelTransparency ?? 0.56) * 100)
        : Math.round(theme.sidebarTransparency * 100));
      setRowDisabled('#theme-sidebar-transparency-slider', sbSync);
      setVal('#theme-sidebar-liquid-mode', theme.sidebarLiquidMode || 'organic');

      setVal('#theme-player-bar-style', theme.playerBarStyle || 'floating');
      setChk('#theme-player-trans-sync', plTransSync);
      setVal('#theme-player-transparency-slider', plTransSync
        ? Math.round((theme.panelTransparency ?? 0.56) * 100)
        : Math.round(theme.playerBarTransparency * 100));
      setRowDisabled('#theme-player-transparency-slider', plTransSync);
      setChk('#theme-player-blur-sync', plBlurSync);
      setVal('#theme-player-blur-slider', plBlurSync ? (theme.blur ?? 26) : theme.playerBarBlur);
      setRowDisabled('#theme-player-blur-slider', plBlurSync);
      setChk('#theme-player-bass-glow', theme.playerBassGlow !== false);

      setChk('#theme-mini-trans-sync', miniTransSynced);
      setVal('#theme-mini-transparency-slider', miniTransSynced
        ? Math.round((theme.panelTransparency ?? 0.56) * 100)
        : Math.round(theme.miniTransparency * 100));
      setRowDisabled('#theme-mini-transparency-slider', miniTransSynced);

      setChk('#theme-mini-blur-sync', miniBlurSynced);
      setVal('#theme-mini-blur-slider', miniBlurSynced ? (theme.blur ?? 26) : theme.miniBlur);
      setRowDisabled('#theme-mini-blur-slider', miniBlurSynced);

      setVal('#theme-card-style', theme.cardStyle);
      setVal('#theme-header-style', theme.headerStyle || 'glass');
      setChk('#theme-glow-enabled', theme.glowEnabled !== false);
      setVal('#theme-glow-slider', Math.round((theme.glow ?? 0.34) * 100));
      setVal('#theme-glow-color', theme.glowColor);
      setChk('#theme-shadows-enabled', theme.shadowsEnabled !== false);
      setChk('#theme-ambient-mesh-enabled', theme.ambientMeshEnabled !== false);
      setVal('#theme-card-radius-slider', cardRad);
      setChk('#theme-control-radius-auto', ctrlRadAuto);
      setVal('#theme-control-radius-slider', ctrlRadAuto ? Math.max(4, Math.min(20, Math.round(cardRad * 0.65))) : theme.controlRadius);
      setRowDisabled('#theme-control-radius-slider', ctrlRadAuto);
      setVal('#theme-radius-slider', theme.windowRadius);
      setVal('#theme-border-width', parseFloat(theme.borderWidth || '1'));
      setVal('#theme-bg-effect', theme.bgEffect);
      setChk('#theme-animations-enabled', theme.animationsEnabled !== false);
      setVal('#theme-scrim-slider', Math.round((theme.wallpaperDim ?? 0.42) * 100));
      setVal('#theme-wallpaper-blur-slider', theme.wallpaperBlur || 0);

      // Sync visual pill buttons
      panel.querySelectorAll('.studio-font-pill').forEach(pill => {
        pill.classList.toggle('active', pill.dataset.fontValue === theme.fontFamily);
      });
      panel.querySelectorAll('.studio-material-card').forEach(card => {
        card.classList.toggle('active', card.dataset.cardStyle === theme.cardStyle);
      });
      panel.querySelectorAll('.studio-seg-btn[data-header-style]').forEach(seg => {
        seg.classList.toggle('active', seg.dataset.headerStyle === (theme.headerStyle || 'glass'));
      });
      panel.querySelectorAll('.studio-seg-btn[data-sidebar-liquid]').forEach(seg => {
        seg.classList.toggle('active', seg.dataset.sidebarLiquid === (theme.sidebarLiquidMode || 'organic'));
      });
      panel.querySelectorAll('.studio-seg-btn[data-player-bar-style]').forEach(seg => {
        seg.classList.toggle('active', seg.dataset.playerBarStyle === (theme.playerBarStyle || 'floating'));
      });
      panel.querySelectorAll('.studio-effect-pill').forEach(pill => {
        pill.classList.toggle('active', pill.dataset.bgEffect === theme.bgEffect);
      });

      updateStudioLiveDisplays(theme);
    }

    btns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const selectedTheme = e.currentTarget.dataset.theme;
        if (selectedTheme !== 'custom') {
          activeBasePreset = selectedTheme;
        }
        if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyTheme === 'function') {
          window.GP.Theme.applyTheme(selectedTheme);
        } else if (typeof window.applyTheme === 'function') {
          window.applyTheme(selectedTheme);
        }
        btns.forEach(b => {
          const isSel = b.dataset.theme === selectedTheme;
          b.classList.toggle('active', isSel);
          b.setAttribute('aria-pressed', String(isSel));
        });
        setCustomControlsState(selectedTheme === 'custom', selectedTheme);
        if (selectedTheme === 'custom') {
          const stored = (window.GP && window.GP.Theme && typeof window.GP.Theme.getStoredCustomTheme === 'function')
            ? window.GP.Theme.getStoredCustomTheme()
            : customTheme;
          syncControlsFromTheme(stored);
        } else if (window.GP?.Theme?.getPresetTheme) {
          syncControlsFromTheme(window.GP.Theme.getPresetTheme(selectedTheme));
        }
      });
    });

    // Curated Studio Palette Quick-Apply
    panel.querySelectorAll('.studio-palette-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const paletteId = pill.dataset.studioPalette;
        const found = studioPalettes.find(p => p.id === paletteId);
        if (!found) return;
        const currentStored = (window.GP && window.GP.Theme && typeof window.GP.Theme.getStoredCustomTheme === 'function')
          ? window.GP.Theme.getStoredCustomTheme()
          : {};
        const merged = { ...currentStored, ...found.theme, autoContrast: true };
        const normalized = (window.GP && window.GP.Theme && typeof window.GP.Theme.normalizeCustomTheme === 'function')
          ? window.GP.Theme.normalizeCustomTheme(merged)
          : merged;

        activateCustomMode();
        if (window.GP && window.GP.Theme && typeof window.GP.Theme.commitCustomTheme === 'function') {
          window.GP.Theme.commitCustomTheme(normalized, { persist: true });
        } else if (typeof window.commitCustomTheme === 'function') {
          window.commitCustomTheme(normalized, { persist: true });
        }
        syncControlsFromTheme(normalized);
        panel.querySelectorAll('.studio-palette-pill').forEach(p => p.classList.toggle('active', p.dataset.studioPalette === paletteId));
        showToast(`Палитра «${found.name}» применена`, 'success', 'Visual Studio');
      });
    });

    // Random Harmonious Palette Generator
    const randomHarmonyBtn = panel.querySelector('#studio-random-harmony-btn');
    if (randomHarmonyBtn) {
      randomHarmonyBtn.addEventListener('click', () => {
        const hslToHex = (h, s, l) => {
          s /= 100; l /= 100;
          const k = n => (n + h / 30) % 12;
          const a = s * Math.min(l, 1 - l);
          const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
          const toHex = x => Math.round(x * 255).toString(16).padStart(2, '0');
          return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
        };
        const baseHue = Math.floor(Math.random() * 360);
        const isLight = Math.random() < 0.25;
        const accentHue = (baseHue + (Math.random() < 0.5 ? 28 : 165)) % 360;
        const generated = isLight ? {
          bgColor1: hslToHex(baseHue, 24, 93),
          bgColor2: hslToHex((baseHue + 18) % 360, 22, 86),
          cardBg: '#ffffff',
          playerBg: hslToHex(baseHue, 22, 96),
          textColor: '#141724',
          accentColor: hslToHex(accentHue, 74, 48),
          glowColor: hslToHex(accentHue, 74, 58),
          cardStyle: 'frosted',
          panelTransparency: 0.44,
          autoContrast: true
        } : {
          bgColor1: hslToHex(baseHue, 32, 14),
          bgColor2: hslToHex((baseHue + 20) % 360, 28, 6),
          cardBg: hslToHex(baseHue, 26, 13),
          playerBg: hslToHex(baseHue, 28, 8),
          textColor: '#f5f6fa',
          accentColor: hslToHex(accentHue, 78, 68),
          glowColor: hslToHex(accentHue, 78, 68),
          cardStyle: 'glass',
          panelTransparency: 0.54,
          autoContrast: true
        };

        const currentStored = (window.GP && window.GP.Theme && typeof window.GP.Theme.getStoredCustomTheme === 'function')
          ? window.GP.Theme.getStoredCustomTheme()
          : {};
        const merged = (window.GP && window.GP.Theme && typeof window.GP.Theme.normalizeCustomTheme === 'function')
          ? window.GP.Theme.normalizeCustomTheme({ ...currentStored, ...generated })
          : { ...currentStored, ...generated };

        activateCustomMode();
        if (window.GP && window.GP.Theme && typeof window.GP.Theme.commitCustomTheme === 'function') {
          window.GP.Theme.commitCustomTheme(merged, { persist: true });
        } else if (typeof window.commitCustomTheme === 'function') {
          window.commitCustomTheme(merged, { persist: true });
        }
        syncControlsFromTheme(merged);
        showToast('Сгенерирована гармоничная палитра', 'info', 'Visual Studio');
      });
    }

    // Custom Theme Constructor initial state
    setCustomControlsState(currentTheme === 'custom');
    syncAllSliderFills();

    function readThemeFromControls() {
      const stored = (window.GP && window.GP.Theme && typeof window.GP.Theme.getStoredCustomTheme === 'function')
        ? window.GP.Theme.getStoredCustomTheme()
        : ((typeof window.getStoredCustomTheme === 'function') ? window.getStoredCustomTheme() : (window.DEFAULT_CUSTOM_THEME || {}));

      const val = (id, fallback) => {
        const el = panel.querySelector(id);
        return el ? el.value : fallback;
      };
      const checked = (id, fallback) => {
        const el = panel.querySelector(id);
        return el ? el.checked : fallback;
      };

      const isGlass = checked('#theme-glass-enabled', stored.glassEnabled);
      const isGlow = checked('#theme-glow-enabled', stored.glowEnabled);
      const isShadows = checked('#theme-shadows-enabled', stored.shadowsEnabled);
      const isAmbientMesh = checked('#theme-ambient-mesh-enabled', stored.ambientMeshEnabled !== false);
      const isAnimations = checked('#theme-animations-enabled', stored.animationsEnabled);
      const isAutoContrast = checked('#theme-auto-contrast', stored.autoContrast !== false);

      const blurVal = panel.querySelector('#theme-blur-slider') ? parseInt(panel.querySelector('#theme-blur-slider').value, 10) : stored.blur;
      const satVal = panel.querySelector('#theme-saturation-slider') ? parseInt(panel.querySelector('#theme-saturation-slider').value, 10) : (stored.saturation || 175);
      const transVal = panel.querySelector('#theme-transparency-slider') ? parseFloat(panel.querySelector('#theme-transparency-slider').value) / 100 : stored.panelTransparency;

      const syncSidebar = checked('#theme-sidebar-trans-sync', true);
      const sidebarTransVal = (!syncSidebar && panel.querySelector('#theme-sidebar-transparency-slider'))
        ? parseFloat(panel.querySelector('#theme-sidebar-transparency-slider').value) / 100
        : null;
      const sidebarLiquidMode = val('#theme-sidebar-liquid-mode', stored.sidebarLiquidMode || 'organic');

      const playerBarStyle = val('#theme-player-bar-style', stored.playerBarStyle || 'floating');
      const syncPlayerTrans = checked('#theme-player-trans-sync', true);
      const playerBarTransVal = (!syncPlayerTrans && panel.querySelector('#theme-player-transparency-slider'))
        ? parseFloat(panel.querySelector('#theme-player-transparency-slider').value) / 100
        : null;
      const syncPlayerBlur = checked('#theme-player-blur-sync', true);
      const playerBarBlurVal = (!syncPlayerBlur && panel.querySelector('#theme-player-blur-slider'))
        ? parseInt(panel.querySelector('#theme-player-blur-slider').value, 10)
        : null;
      const playerBassGlow = checked('#theme-player-bass-glow', stored.playerBassGlow !== false);

      const syncMini = checked('#theme-mini-trans-sync', true);
      let miniTransVal = null;
      if (!syncMini && panel.querySelector('#theme-mini-transparency-slider')) {
        miniTransVal = parseFloat(panel.querySelector('#theme-mini-transparency-slider').value) / 100;
      }

      const miniBlurSync = checked('#theme-mini-blur-sync', true);
      const miniGlassBlurSliderEl = panel.querySelector('#theme-mini-blur-slider');
      const miniGlassBlurVal = (!miniBlurSync && miniGlassBlurSliderEl)
        ? parseInt(miniGlassBlurSliderEl.value, 10)
        : null;

      const glowVal = panel.querySelector('#theme-glow-slider') ? parseFloat(panel.querySelector('#theme-glow-slider').value) / 100 : stored.glow;
      const angleVal = panel.querySelector('#theme-bg-angle') ? parseInt(panel.querySelector('#theme-bg-angle').value, 10) : stored.bgAngle;
      const cardRadius = panel.querySelector('#theme-card-radius-slider') ? parseInt(panel.querySelector('#theme-card-radius-slider').value, 10) : (stored.cardRadius ?? 16);
      const controlRadiusAuto = checked('#theme-control-radius-auto', true);
      const controlRadius = (!controlRadiusAuto && panel.querySelector('#theme-control-radius-slider'))
        ? parseInt(panel.querySelector('#theme-control-radius-slider').value, 10)
        : null;
      const radiusVal = panel.querySelector('#theme-radius-slider') ? parseInt(panel.querySelector('#theme-radius-slider').value, 10) : stored.windowRadius;
      const borderVal = panel.querySelector('#theme-border-width') ? `${panel.querySelector('#theme-border-width').value}px` : stored.borderWidth;
      const scrimVal = panel.querySelector('#theme-scrim-slider') ? parseFloat(panel.querySelector('#theme-scrim-slider').value) / 100 : stored.wallpaperDim;
      const wpBlurVal = panel.querySelector('#theme-wallpaper-blur-slider') ? parseInt(panel.querySelector('#theme-wallpaper-blur-slider').value, 10) : (stored.wallpaperBlur ?? 0);
      const miniBgOpacityVal = panel.querySelector('#theme-mini-bg-opacity-slider') ? parseInt(panel.querySelector('#theme-mini-bg-opacity-slider').value, 10) : (stored.miniBgOpacity ?? 85);
      const miniScrimVal = panel.querySelector('#theme-mini-scrim-slider') ? parseFloat(panel.querySelector('#theme-mini-scrim-slider').value) / 100 : (stored.miniWallpaperDim ?? 0.34);
      const miniWpBlurVal = panel.querySelector('#theme-mini-wp-blur-slider') ? parseInt(panel.querySelector('#theme-mini-wp-blur-slider').value, 10) : (stored.miniWallpaperBlur ?? 0);

      const rawTheme = {
        version: 3,
        basePreset: activeBasePreset || stored.basePreset || 'theme-dark-glass',
        bgColor1: val('#theme-bg-color1', stored.bgColor1),
        bgColor2: val('#theme-bg-color2', stored.bgColor2),
        bgAngle: angleVal,
        textColor: val('#theme-text-color', stored.textColor),
        playerBg: val('#theme-player-color', stored.playerBg),
        cardBg: val('#theme-card-color', stored.cardBg),
        accentColor: val('#theme-accent-color', stored.accentColor),
        fontFamily: val('#theme-font-family', stored.fontFamily),
        autoContrast: isAutoContrast,
        glassEnabled: isGlass,
        blur: blurVal,
        saturation: satVal,
        panelTransparency: transVal,
        sidebarTransparency: sidebarTransVal,
        sidebarLiquidMode,
        playerBarStyle,
        playerBarTransparency: playerBarTransVal,
        playerBarBlur: playerBarBlurVal,
        playerBassGlow,
        miniTransparency: miniTransVal,
        miniBlurSync,
        cardStyle: val('#theme-card-style', stored.cardStyle),
        headerStyle: val('#theme-header-style', stored.headerStyle || 'glass'),
        cardRadius,
        controlRadius,
        glowEnabled: isGlow,
        glow: glowVal,
        glowColor: val('#theme-glow-color', stored.glowColor),
        shadowsEnabled: isShadows,
        ambientMeshEnabled: isAmbientMesh,
        windowRadius: radiusVal,
        borderWidth: borderVal,
        bgEffect: val('#theme-bg-effect', stored.bgEffect),
        animationsEnabled: isAnimations,
        wallpaperDim: scrimVal,
        wallpaperBlur: wpBlurVal,
        bgPosX: stored.bgPosX ?? 50,
        bgPosY: stored.bgPosY ?? 50,
        bgZoom: stored.bgZoom ?? 100,
        miniBgMode: stored.miniBgMode || 'sync',
        miniBgColor1: val('#theme-mini-bg-color1', stored.miniBgColor1 || '#151622'),
        miniBgColor2: val('#theme-mini-bg-color2', stored.miniBgColor2 || '#0a0a0f'),
        miniBgAngle: stored.miniBgAngle ?? 135,
        miniBlur: miniGlassBlurVal,
        miniWallpaperBlur: miniWpBlurVal,
        miniWallpaperDim: miniScrimVal,
        miniBgOpacity: miniBgOpacityVal,
        miniBgPosX: stored.miniBgPosX ?? 50,
        miniBgPosY: stored.miniBgPosY ?? 50,
        miniBgZoom: stored.miniBgZoom ?? 100,
        capsuleShape: stored.capsuleShape || 'drop',
        capsuleAnchor: stored.capsuleAnchor || 'top-center',
        capsuleSurface: stored.capsuleSurface || 'sync',
        capsuleLocked: checked('#cap-locked-checkbox', stored.capsuleLocked !== false),
        capsulePeekOnTrack: checked('#cap-peek-checkbox', stored.capsulePeekOnTrack !== false),
        capsuleShowLyrics: checked('#cap-lyrics-checkbox', stored.capsuleShowLyrics !== false),
        capsuleSlimIdle: checked('#cap-slim-checkbox', Boolean(stored.capsuleSlimIdle)),
        capsuleGamingEco: checked('#cap-eco-checkbox', stored.capsuleGamingEco !== false),
        capsuleIdleOpacity: panel.querySelector('#theme-cap-idle-opacity-slider')
          ? parseInt(panel.querySelector('#theme-cap-idle-opacity-slider').value, 10)
          : (stored.capsuleIdleOpacity ?? 96)
      };

      if (window.GP && window.GP.Theme && typeof window.GP.Theme.normalizeCustomTheme === 'function') {
        return window.GP.Theme.normalizeCustomTheme(rawTheme);
      }
      if (typeof window.normalizeCustomTheme === 'function') {
        return window.normalizeCustomTheme(rawTheme);
      }
      return rawTheme;
    }

    function updateCustomThemeFromUI() {
      const theme = readThemeFromControls();
      updateStudioLiveDisplays(theme);

      if (window.GP && window.GP.Theme && typeof window.GP.Theme.commitCustomTheme === 'function') {
        window.GP.Theme.commitCustomTheme(theme, { persist: true });
      } else if (typeof window.commitCustomTheme === 'function') {
        window.commitCustomTheme(theme, { persist: true });
      }

      activateCustomMode();
    }

    // Bind all constructor, wallpaper-tuning & mini-player-studio inputs
    const constructorInputs = [
      ...panel.querySelectorAll('#theme-constructor-section input'),
      ...panel.querySelectorAll('#theme-constructor-section select'),
      ...panel.querySelectorAll('#mini-player-studio-section input'),
      panel.querySelector('#theme-scrim-slider'),
      panel.querySelector('#theme-wallpaper-blur-slider')
    ].filter(Boolean);

    constructorInputs.forEach(input => {
      if (input.id === 'theme-save-name-input' || input.id === 'theme-import-input' || input.id === 'mini-bg-file-input') return;
      if (input.type === 'color' || input.type === 'range') {
        input.addEventListener('input', updateCustomThemeFromUI);
      } else if (input.type === 'checkbox' || input.tagName === 'SELECT') {
        input.addEventListener('change', updateCustomThemeFromUI);
      }
    });

    // Interactive Background Crop / Focal Point / Zoom Modal (supports Image, GIF & LIVE Video)
    function openBackgroundCropModal({ target = 'main', imageUrl, isVideo, posX = 50, posY = 50, zoom = 100, onApply }) {
      if (!imageUrl) return;
      const existing = document.querySelector('.gp-crop-overlay');
      if (existing) existing.remove();

      let curX = Math.max(0, Math.min(100, Number(posX) || 50));
      let curY = Math.max(0, Math.min(100, Number(posY) || 50));
      let curZoom = Math.max(100, Math.min(250, Number(zoom) || 100));
      const isMini = target === 'mini';
      const videoMode = isVideo !== undefined ? Boolean(isVideo) : isVideoMediaUrl(imageUrl);

      const overlay = document.createElement('div');
      overlay.className = 'gp-confirm-overlay gp-crop-overlay';
      overlay.innerHTML = `
        <div class="gp-crop-modal" role="dialog" aria-modal="true" aria-label="Кадрирование фона">
          <div class="gp-crop-head">
            <div>
              <div class="gp-crop-title">${isMini ? 'Кадрирование фона мини-плеера (370×110)' : (videoMode ? 'Кадрирование живого фона (LIVE)' : 'Кадрирование фона плеера')}</div>
              <div class="gp-crop-sub">Перетащите ${videoMode ? 'видео' : 'изображение'} мышкой или используйте колесо для масштаба</div>
            </div>
            <button type="button" class="toast-close-btn" id="gp-crop-close" aria-label="Закрыть">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
            </button>
          </div>

          <div class="gp-crop-stage-wrap">
            <div class="gp-crop-stage ${isMini ? 'is-mini' : 'is-main'}" id="gp-crop-stage">
              ${videoMode
                ? `<video class="gp-crop-video-layer" id="gp-crop-img-layer" src="${escapeHTML(imageUrl)}" autoplay loop muted playsinline></video>`
                : `<div class="gp-crop-img-layer" id="gp-crop-img-layer" style="background-image: url('${imageUrl.replace(/'/g, '%27')}');"></div>`}
              <div class="gp-crop-grid" aria-hidden="true"></div>
              ${isMini ? `
                <div class="gp-crop-mockup-mini" aria-hidden="true">
                  <div class="gcmm-bar"><span>GLASSPLAYER</span></div>
                  <div class="gcmm-body">
                    <div class="gcmm-cover"></div>
                    <div class="gcmm-lines"><i></i><b></b></div>
                    <div class="gcmm-play"></div>
                  </div>
                </div>
              ` : `
                <div class="gp-crop-mockup-main" aria-hidden="true">
                  <div class="gcmn-top"></div>
                  <div class="gcmn-dock"></div>
                </div>
              `}
            </div>
          </div>

          <div class="gp-crop-controls">
            <label class="gp-crop-slider">
              <span>Масштаб <b id="gp-crop-zoom-val">${Math.round(curZoom)}%</b></span>
              <input type="range" id="gp-crop-zoom" class="studio-modern-range" min="100" max="250" step="1" value="${Math.round(curZoom)}">
            </label>
            <div class="gp-crop-xy-row">
              <label class="gp-crop-slider">
                <span>По горизонтали (X) <b id="gp-crop-x-val">${Math.round(curX)}%</b></span>
                <input type="range" id="gp-crop-x" class="studio-modern-range" min="0" max="100" step="1" value="${Math.round(curX)}">
              </label>
              <label class="gp-crop-slider">
                <span>По вертикали (Y) <b id="gp-crop-y-val">${Math.round(curY)}%</b></span>
                <input type="range" id="gp-crop-y" class="studio-modern-range" min="0" max="100" step="1" value="${Math.round(curY)}">
              </label>
            </div>
          </div>

          <div class="gp-crop-actions">
            <button type="button" class="studio-pill-btn subtle" id="gp-crop-reset">По центру</button>
            <div class="gp-crop-actions-right">
              <button type="button" class="studio-secondary-btn" id="gp-crop-cancel">Отмена</button>
              <button type="button" class="studio-primary-btn" id="gp-crop-apply">Применить</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);
      requestAnimationFrame(() => overlay.classList.add('is-visible'));

      const stage = overlay.querySelector('#gp-crop-stage');
      const imgLayer = overlay.querySelector('#gp-crop-img-layer');
      const zoomInput = overlay.querySelector('#gp-crop-zoom');
      const xInput = overlay.querySelector('#gp-crop-x');
      const yInput = overlay.querySelector('#gp-crop-y');

      const syncCrop = () => {
        if (videoMode) {
          imgLayer.style.objectPosition = `${curX}% ${curY}%`;
        } else {
          imgLayer.style.backgroundPosition = `${curX}% ${curY}%`;
        }
        imgLayer.style.transform = `scale(${(curZoom / 100).toFixed(3)})`;
        imgLayer.style.transformOrigin = `${curX}% ${curY}%`;
        overlay.querySelector('#gp-crop-zoom-val').textContent = `${Math.round(curZoom)}%`;
        overlay.querySelector('#gp-crop-x-val').textContent = `${Math.round(curX)}%`;
        overlay.querySelector('#gp-crop-y-val').textContent = `${Math.round(curY)}%`;
        zoomInput.value = String(Math.round(curZoom));
        xInput.value = String(Math.round(curX));
        yInput.value = String(Math.round(curY));
        [zoomInput, xInput, yInput].forEach(syncSliderFill);
      };
      syncCrop();

      let dragging = false;
      let startX = 0;
      let startY = 0;
      let originX = curX;
      let originY = curY;

      stage.addEventListener('pointerdown', (e) => {
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        originX = curX;
        originY = curY;
        stage.setPointerCapture?.(e.pointerId);
        stage.classList.add('is-dragging');
      });
      stage.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const rect = stage.getBoundingClientRect();
        const dx = ((e.clientX - startX) / Math.max(1, rect.width)) * 100;
        const dy = ((e.clientY - startY) / Math.max(1, rect.height)) * 100;
        curX = Math.max(0, Math.min(100, originX - dx));
        curY = Math.max(0, Math.min(100, originY - dy));
        syncCrop();
      });
      const endDrag = () => {
        dragging = false;
        stage.classList.remove('is-dragging');
      };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
      stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        curZoom = Math.max(100, Math.min(250, curZoom + (e.deltaY < 0 ? 8 : -8)));
        syncCrop();
      }, { passive: false });

      zoomInput.addEventListener('input', () => { curZoom = Number(zoomInput.value); syncCrop(); });
      xInput.addEventListener('input', () => { curX = Number(xInput.value); syncCrop(); });
      yInput.addEventListener('input', () => { curY = Number(yInput.value); syncCrop(); });

      const close = () => {
        if (videoMode && imgLayer && typeof imgLayer.pause === 'function') {
          try {
            imgLayer.pause();
            imgLayer.removeAttribute('src');
            imgLayer.load();
          } catch (_) {}
        }
        overlay.classList.remove('is-visible');
        setTimeout(() => overlay.remove(), 180);
      };

      overlay.querySelector('#gp-crop-reset').addEventListener('click', () => { curX = 50; curY = 50; curZoom = 100; syncCrop(); });
      overlay.querySelector('#gp-crop-close').addEventListener('click', close);
      overlay.querySelector('#gp-crop-cancel').addEventListener('click', close);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
      overlay.querySelector('#gp-crop-apply').addEventListener('click', () => {
        if (typeof onApply === 'function') {
          onApply({ posX: Math.round(curX), posY: Math.round(curY), zoom: Math.round(curZoom) });
        }
        close();
      });
    }

    // Mini-Player Independent Background Mode Buttons & Uploader
    panel.querySelectorAll('.studio-mini-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.miniBgMode;
        panel.querySelectorAll('.studio-mini-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.miniBgMode === mode));
        const uploadCard = panel.querySelector('#mini-bg-upload-card');
        if (uploadCard) uploadCard.classList.toggle('hidden', mode !== 'custom');
        const stored = window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls();
        const next = { ...stored, miniBgMode: mode };
        activateCustomMode();
        window.GP?.Theme?.commitCustomTheme?.(next, { persist: true });
        updateStudioLiveDisplays(next);
      });
    });

    const miniBgUploadBtn = panel.querySelector('#mini-bg-upload-btn');
    const miniBgFileInput = panel.querySelector('#mini-bg-file-input');
    const miniBgCropBtn = panel.querySelector('#mini-bg-crop-btn');
    const miniBgClearBtn = panel.querySelector('#mini-bg-clear-btn');
    const miniBgThumb = panel.querySelector('#studio-mini-bg-thumb');

    if (miniBgUploadBtn && miniBgFileInput) {
      miniBgUploadBtn.addEventListener('click', () => miniBgFileInput.click());
      miniBgFileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
          let bgRef = evt.target.result;
          try {
            if (isElectron && window.electronAPI?.saveThemeBackground) {
              const saved = await window.electronAPI.saveThemeBackground({
                sourcePath: file.path,
                dataUrl: bgRef,
                name: file.name
              });
              bgRef = saved.bgUrl || saved.bgPath || bgRef;
            }
          } catch (_) {}
          localStorage.setItem('gp_mini_bg_image', bgRef);
          window.GP?.Theme?.applyMiniBackgroundImage?.(bgRef);
          if (miniBgThumb) {
            miniBgThumb.classList.add('has-media');
            miniBgThumb.style.backgroundImage = `url("${bgRef}")`;
            miniBgThumb.innerHTML = '';
          }
          if (miniBgCropBtn) miniBgCropBtn.classList.remove('hidden');
          if (miniBgClearBtn) miniBgClearBtn.classList.remove('hidden');

          const stored = window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls();
          const next = { ...stored, miniBgMode: 'custom' };
          activateCustomMode();
          window.GP?.Theme?.commitCustomTheme?.(next, { persist: true });
          panel.querySelectorAll('.studio-mini-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.miniBgMode === 'custom'));
          updateStudioLiveDisplays(next);
          showToast('Фон мини-плеера обновлён!', 'success', 'Мини-плеер');
        };
        reader.readAsDataURL(file);
      });
    }

    if (miniBgCropBtn) {
      miniBgCropBtn.addEventListener('click', () => {
        const imgUrl = localStorage.getItem('gp_mini_bg_image');
        if (!imgUrl) return;
        const stored = window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls();
        openBackgroundCropModal({
          target: 'mini',
          imageUrl: imgUrl,
          posX: stored.miniBgPosX ?? 50,
          posY: stored.miniBgPosY ?? 50,
          zoom: stored.miniBgZoom ?? 100,
          onApply: ({ posX, posY, zoom }) => {
            const next = { ...stored, miniBgPosX: posX, miniBgPosY: posY, miniBgZoom: zoom };
            activateCustomMode();
            window.GP?.Theme?.commitCustomTheme?.(next, { persist: true });
            if (miniBgThumb) miniBgThumb.style.backgroundPosition = `${posX}% ${posY}%`;
            updateStudioLiveDisplays(next);
            showToast('Кадрирование мини-плеера сохранено', 'success', 'Мини-плеер');
          }
        });
      });
    }

    if (miniBgClearBtn) {
      miniBgClearBtn.addEventListener('click', () => {
        localStorage.removeItem('gp_mini_bg_image');
        window.GP?.Theme?.applyMiniBackgroundImage?.(null);
        if (miniBgThumb) {
          miniBgThumb.classList.remove('has-media');
          miniBgThumb.style.backgroundImage = '';
          miniBgThumb.innerHTML = '<span>Нет фото</span>';
        }
        if (miniBgCropBtn) miniBgCropBtn.classList.add('hidden');
        if (miniBgClearBtn) miniBgClearBtn.classList.add('hidden');
        if (miniBgFileInput) miniBgFileInput.value = '';
        updateStudioLiveDisplays(window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls());
      });
    }

    const bgCropBtn = panel.querySelector('#bg-crop-btn');
    if (bgCropBtn) {
      bgCropBtn.addEventListener('click', () => {
        const imgUrl = localStorage.getItem('gp_bg_image');
        if (!imgUrl) return;
        const isVideoBg = localStorage.getItem('gp_bg_is_video') === 'true' || isVideoMediaUrl(imgUrl);
        const stored = window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls();
        openBackgroundCropModal({
          target: 'main',
          imageUrl: imgUrl,
          isVideo: isVideoBg,
          posX: stored.bgPosX ?? 50,
          posY: stored.bgPosY ?? 50,
          zoom: stored.bgZoom ?? 100,
          onApply: ({ posX, posY, zoom }) => {
            const next = { ...stored, bgPosX: posX, bgPosY: posY, bgZoom: zoom };
            activateCustomMode();
            window.GP?.Theme?.commitCustomTheme?.(next, { persist: true });
            if (bgWallpaperThumb) {
              const thumbVid = bgWallpaperThumb.querySelector('video.studio-wallpaper-video-thumb');
              if (thumbVid) thumbVid.style.objectPosition = `${posX}% ${posY}%`;
              else bgWallpaperThumb.style.backgroundPosition = `${posX}% ${posY}%`;
            }
            updateStudioLiveDisplays(next);
            showToast(isVideoBg ? 'Кадрирование живого фона сохранено' : 'Кадрирование обоев сохранено', 'success', 'Visual Studio');
          }
        });
      });
    }

    // Online Background & GIF Gallery Wiring + Saved Library Quick Strip
    const bgOpenGalleryBtn = panel.querySelector('#bg-open-gallery-btn');
    if (bgOpenGalleryBtn) {
      bgOpenGalleryBtn.addEventListener('click', () => {
        window.GP?.BackgroundGallery?.open?.({ target: 'main' });
      });
    }
    const miniBgOpenGalleryBtn = panel.querySelector('#mini-bg-open-gallery-btn');
    if (miniBgOpenGalleryBtn) {
      miniBgOpenGalleryBtn.addEventListener('click', () => {
        window.GP?.BackgroundGallery?.open?.({ target: 'mini' });
      });
    }

    const libStripEl = panel.querySelector('#studio-bg-library-strip');
    const renderStudioLibraryStrip = async () => {
      if (!libStripEl || !window.GP?.BackgroundGallery?.refreshLibrary) return;
      try {
        const res = await window.GP.BackgroundGallery.refreshLibrary();
        const items = Array.isArray(res?.items) ? res.items : [];
        if (!items.length) {
          libStripEl.classList.add('hidden');
          libStripEl.innerHTML = '';
          return;
        }
        libStripEl.classList.remove('hidden');
        libStripEl.innerHTML = items.slice(0, 6).map((item) => {
          const thumb = item.thumbLocalUrl || item.thumbUrl || item.localUrl || '';
          const badge = item.mediaType === 'video' ? 'LIVE' : (item.mediaType === 'gif' ? 'GIF' : '');
          return `<button type="button" class="studio-bg-lib-tile" data-lib-id="${escapeHTML(item.id)}" style="background-image:url('${String(thumb).replace(/'/g, '%27')}');" title="${escapeHTML(item.title || '')}">${badge ? `<span class="studio-bg-lib-badge">${badge}</span>` : ''}</button>`;
        }).join('') + `<button type="button" class="studio-bg-lib-tile is-more" id="studio-bg-lib-more">Все (${items.length})</button>`;

        libStripEl.querySelectorAll('.studio-bg-lib-tile[data-lib-id]').forEach((tile) => {
          tile.addEventListener('click', () => {
            const found = items.find((x) => x.id === tile.dataset.libId);
            if (found) window.GP?.BackgroundGallery?.applyBackgroundItem?.(found, 'main');
          });
        });
        libStripEl.querySelector('#studio-bg-lib-more')?.addEventListener('click', () => {
          window.GP?.BackgroundGallery?.open?.({ target: 'main', view: 'library' });
        });
      } catch (_) {}
    };
    renderStudioLibraryStrip();

    // Sync Studio UI live when backgrounds change from the Gallery modal (deduplicated listener)
    if (window._gpStudioBgChangedHandler && typeof window.removeEventListener === 'function') {
      window.removeEventListener('gp:background-changed', window._gpStudioBgChangedHandler);
    }
    window._gpStudioBgChangedHandler = (evt) => {
      const d = evt?.detail || {};
      const stored = window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls();
      if (d.target === 'capsule') {
        const capThumb = panel.querySelector('#studio-capsule-bg-thumb');
        const capImg = panel.querySelector('#scp-bg-img');
        const capClear = panel.querySelector('#capsule-bg-clear-btn');
        const capCard = panel.querySelector('#capsule-bg-upload-card');
        if (capThumb && d.bgRef) {
          capThumb.classList.add('has-media');
          capThumb.style.backgroundImage = `url("${d.bgRef}")`;
          capThumb.innerHTML = '';
        }
        if (capImg && d.bgRef) capImg.style.backgroundImage = `url("${d.bgRef}")`;
        if (capClear) capClear.classList.remove('hidden');
        if (capCard) capCard.classList.remove('hidden');
        panel.querySelectorAll('.studio-cap-surface-btn').forEach(b => b.classList.toggle('active', b.dataset.capSurface === 'custom'));
        const capPreview = panel.querySelector('#studio-capsule-preview');
        if (capPreview) capPreview.dataset.surface = 'custom';
      } else if (d.target === 'mini') {
        if (miniBgThumb && d.bgRef) {
          miniBgThumb.classList.add('has-media');
          miniBgThumb.style.backgroundImage = `url("${d.bgRef}")`;
          miniBgThumb.innerHTML = '';
        }
        if (miniBgCropBtn) miniBgCropBtn.classList.remove('hidden');
        if (miniBgClearBtn) miniBgClearBtn.classList.remove('hidden');
        panel.querySelectorAll('.studio-mini-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.miniBgMode === 'custom'));
        const uploadCard = panel.querySelector('#mini-bg-upload-card');
        if (uploadCard) uploadCard.classList.remove('hidden');
      } else {
        if (bgWallpaperThumb && d.bgRef) {
          bgWallpaperThumb.classList.add('has-media');
          if (d.isVideo) {
            bgWallpaperThumb.style.backgroundImage = '';
            bgWallpaperThumb.innerHTML = `<video class="studio-wallpaper-video-thumb" src="${escapeHTML(d.bgRef)}" autoplay loop muted playsinline style="object-position: ${stored.bgPosX ?? 50}% ${stored.bgPosY ?? 50}%;"></video><span class="studio-wallpaper-badge">LIVE</span>`;
          } else {
            bgWallpaperThumb.style.backgroundImage = `url("${d.bgRef}")`;
            bgWallpaperThumb.style.backgroundPosition = `${stored.bgPosX ?? 50}% ${stored.bgPosY ?? 50}%`;
            bgWallpaperThumb.innerHTML = '';
          }
        }
        if (bgImageClearBtn) bgImageClearBtn.classList.remove('hidden');
        if (bgCropBtn) bgCropBtn.classList.remove('hidden');
        if (bgExtractPaletteBtn) bgExtractPaletteBtn.classList.toggle('hidden', Boolean(d.isVideo));
        const opVal = localStorage.getItem('gp_bg_image_opacity') || '68';
        if (bgOpacitySlider) {
          bgOpacitySlider.value = opVal;
          syncSliderFill(bgOpacitySlider);
        }
        if (bgOpacityValText) bgOpacityValText.textContent = `${opVal}%`;
      }
      updateStudioLiveDisplays(stored);
      renderStudioLibraryStrip();
    };
    if (typeof window.addEventListener === 'function' && typeof window.removeEventListener === 'function') {
      window.addEventListener('gp:background-changed', window._gpStudioBgChangedHandler);

      if (window._gpStudioBgLibHandler) {
        window.removeEventListener('gp:bg-library-changed', window._gpStudioBgLibHandler);
      }
      window._gpStudioBgLibHandler = () => renderStudioLibraryStrip();
      window.addEventListener('gp:bg-library-changed', window._gpStudioBgLibHandler);

      if (window._gpStudioOpenCropHandler) {
        window.removeEventListener('gp:open-bg-crop', window._gpStudioOpenCropHandler);
      }
      window._gpStudioOpenCropHandler = (evt) => {
        const d = evt?.detail || {};
        const target = d.target === 'mini' ? 'mini' : 'main';
        const imgUrl = d.imageUrl || (target === 'mini' ? localStorage.getItem('gp_mini_bg_image') : localStorage.getItem('gp_bg_image'));
        if (!imgUrl) return;
        const isVideoBg = d.isVideo !== undefined
          ? Boolean(d.isVideo)
          : (target === 'main' && (localStorage.getItem('gp_bg_is_video') === 'true' || isVideoMediaUrl(imgUrl)));
        const stored = window.GP?.Theme?.getStoredCustomTheme?.() || readThemeFromControls();
        openBackgroundCropModal({
          target,
          imageUrl: imgUrl,
          isVideo: isVideoBg,
          posX: target === 'mini' ? (stored.miniBgPosX ?? 50) : (stored.bgPosX ?? 50),
          posY: target === 'mini' ? (stored.miniBgPosY ?? 50) : (stored.bgPosY ?? 50),
          zoom: target === 'mini' ? (stored.miniBgZoom ?? 100) : (stored.bgZoom ?? 100),
          onApply: ({ posX, posY, zoom }) => {
            const next = target === 'mini'
              ? { ...stored, miniBgPosX: posX, miniBgPosY: posY, miniBgZoom: zoom }
              : { ...stored, bgPosX: posX, bgPosY: posY, bgZoom: zoom };
            activateCustomMode();
            window.GP?.Theme?.commitCustomTheme?.(next, { persist: true });
            if (target === 'main' && bgWallpaperThumb) {
              const thumbVid = bgWallpaperThumb.querySelector('video.studio-wallpaper-video-thumb');
              if (thumbVid) thumbVid.style.objectPosition = `${posX}% ${posY}%`;
              else bgWallpaperThumb.style.backgroundPosition = `${posX}% ${posY}%`;
            }
            updateStudioLiveDisplays(next);
            showToast(target === 'mini' ? 'Кадрирование мини-плеера сохранено' : (isVideoBg ? 'Кадрирование живого фона сохранено' : 'Кадрирование обоев сохранено'), 'success', 'Visual Studio');
          }
        });
      };
      window.addEventListener('gp:open-bg-crop', window._gpStudioOpenCropHandler);
    }

    // Visual Font Picker Pills -> synced with #theme-font-family
    panel.querySelectorAll('.studio-font-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const font = pill.dataset.fontValue;
        const select = panel.querySelector('#theme-font-family');
        if (select) select.value = font;
        panel.querySelectorAll('.studio-font-pill').forEach(p => p.classList.toggle('active', p.dataset.fontValue === font));
        updateCustomThemeFromUI();
      });
    });

    // Visual Material Cards -> synced with #theme-card-style
    panel.querySelectorAll('.studio-material-card').forEach(card => {
      card.addEventListener('click', () => {
        const style = card.dataset.cardStyle;
        const select = panel.querySelector('#theme-card-style');
        if (select) select.value = style;
        panel.querySelectorAll('.studio-material-card').forEach(c => c.classList.toggle('active', c.dataset.cardStyle === style));
        updateCustomThemeFromUI();
      });
    });

    // Visual Header Style Segmented Buttons -> synced with #theme-header-style
    panel.querySelectorAll('.studio-seg-btn[data-header-style]').forEach(seg => {
      seg.addEventListener('click', () => {
        const style = seg.dataset.headerStyle;
        const select = panel.querySelector('#theme-header-style');
        if (select) select.value = style;
        panel.querySelectorAll('.studio-seg-btn[data-header-style]').forEach(s => s.classList.toggle('active', s.dataset.headerStyle === style));
        updateCustomThemeFromUI();
      });
    });

    // Visual Background Effect Cards -> synced with #theme-bg-effect
    panel.querySelectorAll('.studio-effect-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const eff = pill.dataset.bgEffect;
        const select = panel.querySelector('#theme-bg-effect');
        if (select) select.value = eff;
        panel.querySelectorAll('.studio-effect-pill').forEach(p => p.classList.toggle('active', p.dataset.bgEffect === eff));
        updateCustomThemeFromUI();
      });
    });

    // Sidebar Liquid Mode Segmented Buttons -> synced with #theme-sidebar-liquid-mode
    panel.querySelectorAll('.studio-seg-btn[data-sidebar-liquid]').forEach(seg => {
      seg.addEventListener('click', () => {
        const mode = seg.dataset.sidebarLiquid;
        const select = panel.querySelector('#theme-sidebar-liquid-mode');
        if (select) select.value = mode;
        panel.querySelectorAll('.studio-seg-btn[data-sidebar-liquid]').forEach(s => s.classList.toggle('active', s.dataset.sidebarLiquid === mode));
        updateCustomThemeFromUI();
      });
    });

    // Bottom Player Bar Style Segmented Buttons -> synced with #theme-player-bar-style
    panel.querySelectorAll('.studio-seg-btn[data-player-bar-style]').forEach(seg => {
      seg.addEventListener('click', () => {
        const style = seg.dataset.playerBarStyle;
        const select = panel.querySelector('#theme-player-bar-style');
        if (select) select.value = style;
        panel.querySelectorAll('.studio-seg-btn[data-player-bar-style]').forEach(s => s.classList.toggle('active', s.dataset.playerBarStyle === style));
        updateCustomThemeFromUI();
      });
    });

    // Concentric Corner Radius Quick Presets
    panel.querySelectorAll('.studio-radius-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardR = Number(btn.dataset.radiusCard);
        const winR = Number(btn.dataset.radiusWin);
        const ctrlR = Number(btn.dataset.radiusCtrl);
        const cardEl = panel.querySelector('#theme-card-radius-slider');
        const winEl = panel.querySelector('#theme-radius-slider');
        const ctrlAutoEl = panel.querySelector('#theme-control-radius-auto');
        const ctrlEl = panel.querySelector('#theme-control-radius-slider');
        if (cardEl) cardEl.value = String(cardR);
        if (winEl) winEl.value = String(winR);
        if (ctrlAutoEl) ctrlAutoEl.checked = true;
        if (ctrlEl) {
          ctrlEl.value = String(ctrlR);
          const row = ctrlEl.closest?.('.studio-slider-row');
          if (row) row.classList.add('is-disabled');
        }
        updateCustomThemeFromUI();
      });
    });

    // Helper for sync checkboxes controlling dependent slider rows
    function bindSyncToggle(checkId, sliderId, sourceSliderId) {
      const checkEl = panel.querySelector(checkId);
      const sliderEl = panel.querySelector(sliderId);
      if (!checkEl || !sliderEl) return;
      checkEl.addEventListener('change', () => {
        const row = sliderEl.closest?.('.studio-slider-row');
        if (checkEl.checked) {
          if (row) row.classList.add('is-disabled');
          const src = sourceSliderId ? panel.querySelector(sourceSliderId) : null;
          if (src) sliderEl.value = src.value;
        } else {
          if (row) row.classList.remove('is-disabled');
        }
        updateCustomThemeFromUI();
      });
    }

    bindSyncToggle('#theme-sidebar-trans-sync', '#theme-sidebar-transparency-slider', '#theme-transparency-slider');
    bindSyncToggle('#theme-player-trans-sync', '#theme-player-transparency-slider', '#theme-transparency-slider');
    bindSyncToggle('#theme-player-blur-sync', '#theme-player-blur-slider', '#theme-blur-slider');
    bindSyncToggle('#theme-mini-trans-sync', '#theme-mini-transparency-slider', '#theme-transparency-slider');
    bindSyncToggle('#theme-mini-blur-sync', '#theme-mini-blur-slider', '#theme-blur-slider');
    bindSyncToggle('#theme-control-radius-auto', '#theme-control-radius-slider', null);

    // Reset Theme to Active Preset (or default Apple Dark Glass)
    const themeResetBtn = panel.querySelector('#theme-reset-btn');
    if (themeResetBtn) {
      themeResetBtn.addEventListener('click', () => {
        const targetPreset = activeBasePreset || 'theme-dark-glass';
        const resetTheme = (window.GP?.Theme?.getPresetTheme)
          ? window.GP.Theme.getPresetTheme(targetPreset)
          : ((window.GP && window.GP.Theme && window.GP.Theme.DEFAULT_CUSTOM_THEME) || window.DEFAULT_CUSTOM_THEME);
        if (window.GP?.Theme?.applyTheme) {
          window.GP.Theme.applyTheme(targetPreset);
        } else if (typeof window.applyTheme === 'function') {
          window.applyTheme(targetPreset);
        }
        if (window.GP?.Theme?.commitCustomTheme) {
          window.GP.Theme.commitCustomTheme(resetTheme, { persist: true });
        }
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('gp_theme', targetPreset);
        }
        btns.forEach(b => {
          const isSel = b.dataset.theme === targetPreset;
          b.classList.toggle('active', isSel);
          b.setAttribute('aria-pressed', String(isSel));
        });
        setCustomControlsState(false, targetPreset);
        syncControlsFromTheme(resetTheme);
        showToast(`Настройки сброшены к пресету «${PRESET_LABELS[targetPreset] || 'Apple Dark Glass'}».`, 'info', 'Тема оформления');
      });
    }

    // Background Media (Image / GIF / Video) bindings
    const bgImageUploadBtn = panel.querySelector('#bg-image-upload-btn');
    const bgImageClearBtn = panel.querySelector('#bg-image-clear-btn');
    const bgExtractPaletteBtn = panel.querySelector('#bg-extract-palette-btn');
    const bgWallpaperThumb = panel.querySelector('#studio-wallpaper-thumb');
    const bgImageFileInput = panel.querySelector('#bg-image-file-input');
    const bgOpacitySlider = panel.querySelector('#bg-opacity-slider');
    const bgOpacityValText = panel.querySelector('#bg-opacity-val-text');

    if (bgImageUploadBtn && bgImageFileInput) {
      bgImageUploadBtn.addEventListener('click', () => bgImageFileInput.click());

      bgImageFileInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const isVideo = file.type.startsWith('video/') ||
                        ['.mp4', '.webm', '.mov'].some(ext => file.name.toLowerCase().endsWith(ext));

        const MAX_SIZE = 35 * 1024 * 1024;
        if (file.size > MAX_SIZE) {
          showToast('Файл слишком большой (максимум 35 МБ)', 'warning', 'Фон');
          bgImageFileInput.value = '';
          return;
        }

        let wasAutoTrimmed = false;
        if (isVideo) {
          try {
            const duration = await new Promise((resolve, reject) => {
              const tempVideo = document.createElement('video');
              tempVideo.preload = 'metadata';
              tempVideo.onloadedmetadata = () => {
                window.URL.revokeObjectURL(tempVideo.src);
                resolve(tempVideo.duration);
              };
              tempVideo.onerror = () => reject(new Error('Не удалось прочитать видео'));
              tempVideo.src = URL.createObjectURL(file);
            });

            if (duration > 8.0) {
              wasAutoTrimmed = true;
            }
          } catch (err) {
            console.warn('[Video Check Error]:', err.message);
          }
        }

        const reader = new FileReader();
        reader.onload = async function(evt) {
          const base64Str = evt.target.result;
          let bgRef = base64Str;
          let isVideoSaved = isVideo;
          try {
            if (isElectron && window.electronAPI?.saveThemeBackground) {
              const saved = await window.electronAPI.saveThemeBackground({
                sourcePath: file.path,
                dataUrl: base64Str,
                name: file.name
              });
              bgRef = saved.bgUrl || saved.bgPath || base64Str;
              if (saved.isVideo !== undefined) isVideoSaved = saved.isVideo;
            }
          } catch (err) {
            console.warn('[Theme Background] Falling back to inline media:', err.message);
          }
          localStorage.setItem('gp_bg_image', bgRef);
          localStorage.setItem('gp_bg_is_video', String(isVideoSaved));

          if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyBackgroundImage === 'function') {
            window.GP.Theme.applyBackgroundImage(bgRef, isVideoSaved);
          } else if (typeof window.applyBackgroundImage === 'function') {
            window.applyBackgroundImage(bgRef, isVideoSaved);
          }

          if (bgImageClearBtn) bgImageClearBtn.classList.remove('hidden');
          if (bgCropBtn) bgCropBtn.classList.remove('hidden');
          if (bgExtractPaletteBtn) bgExtractPaletteBtn.classList.toggle('hidden', isVideoSaved);
          if (bgWallpaperThumb) {
            bgWallpaperThumb.classList.add('has-media');
            if (isVideoSaved) {
              const storedCur = window.GP?.Theme?.getStoredCustomTheme?.() || {};
              bgWallpaperThumb.style.backgroundImage = '';
              bgWallpaperThumb.innerHTML = `<video class="studio-wallpaper-video-thumb" src="${escapeHTML(bgRef)}" autoplay loop muted playsinline style="object-position: ${storedCur.bgPosX ?? 50}% ${storedCur.bgPosY ?? 50}%;"></video><span class="studio-wallpaper-badge">LIVE</span>`;
            } else {
              bgWallpaperThumb.style.backgroundImage = `url("${bgRef}")`;
              bgWallpaperThumb.innerHTML = '';
            }
          }

          const currentBgOpacity = localStorage.getItem('gp_bg_image_opacity');
          if (!currentBgOpacity || currentBgOpacity === '0') {
            localStorage.setItem('gp_bg_image_opacity', '65');
            document.documentElement.style.setProperty('--bg-image-opacity', '0.65');
            if (bgOpacitySlider) {
              bgOpacitySlider.value = 65;
              syncSliderFill(bgOpacitySlider);
            }
            if (bgOpacityValText) bgOpacityValText.textContent = '65%';
          }

          if (isVideoSaved) {
            if (wasAutoTrimmed) {
              showToast('Видео установлено и зациклено на первых 8 секундах.', 'success', 'Фон');
            } else {
              showToast('Живой видеофон установлен!', 'success', 'Фон');
            }
          } else {
            showToast('Фоновое изображение установлено!', 'success', 'Фон');
          }
        };
        reader.readAsDataURL(file);
      });
    }

    if (bgExtractPaletteBtn) {
      bgExtractPaletteBtn.addEventListener('click', async () => {
        const bgRef = localStorage.getItem('gp_bg_image');
        const extractFn = (window.GP && window.GP.Theme && window.GP.Theme.extractPaletteFromImage) || window.extractPaletteFromImage;
        if (!bgRef || typeof extractFn !== 'function') return;
        const extracted = await extractFn(bgRef);
        if (!extracted) {
          showToast('Не удалось извлечь палитру из изображения', 'warning', 'Visual Studio');
          return;
        }
        const merged = { ...readThemeFromControls(), ...extracted };
        const normalized = (window.GP && window.GP.Theme && typeof window.GP.Theme.normalizeCustomTheme === 'function')
          ? window.GP.Theme.normalizeCustomTheme(merged)
          : merged;
        activateCustomMode();
        if (window.GP && window.GP.Theme && typeof window.GP.Theme.commitCustomTheme === 'function') {
          window.GP.Theme.commitCustomTheme(normalized, { persist: true });
        }
        syncControlsFromTheme(normalized);
        showToast('Палитра подобрана под ваши обои!', 'success', 'Visual Studio');
      });
    }

    if (bgImageClearBtn) {
      bgImageClearBtn.addEventListener('click', () => {
        localStorage.removeItem('gp_bg_image');
        localStorage.removeItem('gp_bg_is_video');
        if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyBackgroundImage === 'function') {
          window.GP.Theme.applyBackgroundImage(null);
        } else if (typeof window.applyBackgroundImage === 'function') {
          window.applyBackgroundImage(null);
        }
        bgImageClearBtn.classList.add('hidden');
        if (bgCropBtn) bgCropBtn.classList.add('hidden');
        if (bgExtractPaletteBtn) bgExtractPaletteBtn.classList.add('hidden');
        if (bgWallpaperThumb) {
          bgWallpaperThumb.classList.remove('has-media');
          bgWallpaperThumb.style.backgroundImage = '';
          bgWallpaperThumb.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg><span>Нет обоев</span>';
        }
        if (bgImageFileInput) bgImageFileInput.value = '';
        showToast('Фон сброшен', 'info', 'Фон');
      });
    }

    if (bgOpacitySlider && bgOpacityValText) {
      bgOpacitySlider.addEventListener('input', (e) => {
        const val = e.target.value;
        bgOpacityValText.textContent = `${val}%`;
        localStorage.setItem('gp_bg_image_opacity', val);
        document.documentElement.style.setProperty('--bg-image-opacity', parseFloat(val) / 100);
        syncSliderFill(bgOpacitySlider);
      });
    }

    const themeExportBtn = panel.querySelector('#theme-export-btn');
    if (themeExportBtn) {
      themeExportBtn.addEventListener('click', async () => {
        const customThemeVal = readThemeFromControls();
        try {
          const code = btoa(JSON.stringify(customThemeVal));
          await navigator.clipboard.writeText(code);
          showToast('Код темы скопирован в буфер обмена.', 'success', 'Тема оформления');
        } catch (err) {
          console.error(err);
          showToast('Не удалось скопировать код темы.', 'error', 'Тема оформления');
        }
      });
    }

    const themeImportBtn = panel.querySelector('#theme-import-btn');
    if (themeImportBtn) {
      themeImportBtn.addEventListener('click', () => {
        const input = panel.querySelector('#theme-import-input');
        const code = input?.value.trim();
        if (!code) return;
        try {
          const decoded = JSON.parse(atob(code));
          if (decoded && typeof decoded === 'object' && (decoded.bgColor || decoded.bgColor1 || decoded.version)) {
            const normalized = (window.GP && window.GP.Theme && typeof window.GP.Theme.normalizeCustomTheme === 'function')
              ? window.GP.Theme.normalizeCustomTheme(decoded)
              : ((typeof window.normalizeCustomTheme === 'function') ? window.normalizeCustomTheme(decoded) : decoded);

            activateCustomMode();
            if (window.GP && window.GP.Theme && typeof window.GP.Theme.commitCustomTheme === 'function') {
              window.GP.Theme.commitCustomTheme(normalized, { persist: true });
            } else if (typeof window.commitCustomTheme === 'function') {
              window.commitCustomTheme(normalized, { persist: true });
            }

            input.value = '';
            syncControlsFromTheme(normalized);
            showToast('Тема проверена и применена.', 'success', 'Тема оформления');
          } else {
            showToast('В коде нет обязательных параметров темы.', 'error', 'Тема оформления');
          }
        } catch (err) {
          console.error(err);
          showToast('Не удалось прочитать код темы.', 'error', 'Тема оформления');
        }
      });
    }

    function getSavedThemes() {
      try {
        return JSON.parse(localStorage.getItem('gp_saved_themes') || '[]');
      } catch {
        return [];
      }
    }

    function setSavedThemes(themes) {
      localStorage.setItem('gp_saved_themes', JSON.stringify(themes));
    }

    function renderSavedThemesList() {
      const list = panel.querySelector('#saved-themes-list');
      if (!list) return;

      const themes = getSavedThemes();
      if (!themes.length) {
        list.innerHTML = '<div class="saved-themes-empty">Пока нет сохранённых тем</div>';
        return;
      }

      list.innerHTML = themes.map(theme => {
        const c = theme.colors || {};
        return `
          <div class="saved-theme-item" data-theme-id="${theme.id}">
            <button class="saved-theme-activate" type="button">
              <span class="saved-theme-dots">
                <i style="background:${escapeHTML(c.bgColor1 || '#1e1e24')};"></i>
                <i style="background:${escapeHTML(c.cardBg || '#1a1b26')};"></i>
                <i style="background:${escapeHTML(c.accentColor || '#ffffff')};"></i>
              </span>
              <span class="saved-theme-copy">
                <span class="saved-theme-name">${escapeHTML(theme.name)}</span>
                <span class="saved-theme-meta">${theme.bgPath ? 'С обоями' : 'Только цвета'}</span>
              </span>
            </button>
            <button class="saved-theme-delete" type="button" title="Удалить тему" aria-label="Удалить тему">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M19 6l-1 14H6L5 6"></path></svg>
            </button>
          </div>
        `;
      }).join('');

      list.querySelectorAll('.saved-theme-activate').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.closest('.saved-theme-item')?.dataset.themeId;
          const selected = getSavedThemes().find(theme => theme.id === id);
          if (!selected) return;
          const migrated = (window.GP && window.GP.Theme && typeof window.GP.Theme.normalizeCustomTheme === 'function')
            ? window.GP.Theme.normalizeCustomTheme(selected.colors)
            : ((typeof window.normalizeCustomTheme === 'function') ? window.normalizeCustomTheme(selected.colors) : selected.colors);

          activateCustomMode();
          if (window.GP && window.GP.Theme && typeof window.GP.Theme.commitCustomTheme === 'function') {
            window.GP.Theme.commitCustomTheme(migrated, { persist: true });
          } else if (typeof window.commitCustomTheme === 'function') {
            window.commitCustomTheme(migrated, { persist: true });
          }

          if (selected.bgUrl || selected.bgPath) {
            const bgRef = selected.bgUrl || selected.bgPath;
            const isVideoSaved = Boolean(selected.isVideo || (selected.bgPath && selected.bgPath.match(/\.(mp4|webm|mov)$/i)));
            localStorage.setItem('gp_bg_image', bgRef);
            localStorage.setItem('gp_bg_is_video', String(isVideoSaved));
            if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyBackgroundImage === 'function') {
              window.GP.Theme.applyBackgroundImage(bgRef, isVideoSaved);
            } else if (typeof window.applyBackgroundImage === 'function') {
              window.applyBackgroundImage(bgRef, isVideoSaved);
            }
          } else {
            localStorage.removeItem('gp_bg_image');
            localStorage.removeItem('gp_bg_is_video');
            if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyBackgroundImage === 'function') {
              window.GP.Theme.applyBackgroundImage(null);
            } else if (typeof window.applyBackgroundImage === 'function') {
              window.applyBackgroundImage(null);
            }
          }
          syncControlsFromTheme(migrated);
          showToast(`Тема «${selected.name}» применена`, 'success', 'Тема оформления');
        });
      });

      list.querySelectorAll('.saved-theme-delete').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.closest('.saved-theme-item')?.dataset.themeId;
          setSavedThemes(getSavedThemes().filter(theme => theme.id !== id));
          renderSavedThemesList();
        });
      });
    }

    const themeSaveBtn = panel.querySelector('#theme-save-btn');
    const themeSaveNameInput = panel.querySelector('#theme-save-name-input');
    if (themeSaveBtn && themeSaveNameInput) {
      themeSaveBtn.addEventListener('click', () => {
        const name = themeSaveNameInput.value.trim();
        if (!name) {
          showToast('Введите название темы', 'warning', 'Тема оформления');
          return;
        }

        const id = `theme_${Date.now()}`;
        const bgRef = localStorage.getItem('gp_bg_image') || '';
        const isVideo = localStorage.getItem('gp_bg_is_video') === 'true';
        const themes = getSavedThemes();
        themes.unshift({
          id,
          name,
          bgPath: bgRef,
          bgUrl: bgRef,
          isVideo,
          colors: readThemeFromControls()
        });
        setSavedThemes(themes);
        themeSaveNameInput.value = '';
        renderSavedThemesList();
        showToast('Тема сохранена!', 'success', 'Тема оформления');
      });
      renderSavedThemesList();
    }

    // Interface Effects bindings
    const dynamicCoverCheckbox = panel.querySelector('#dynamic-cover-checkbox');
    const visualizerCheckbox = panel.querySelector('#visualizer-checkbox');

    if (dynamicCoverCheckbox) {
      dynamicCoverCheckbox.addEventListener('change', (e) => {
        localStorage.setItem('gp_dynamic_cover', e.target.checked);
        if (e.target.checked) {
          if (window.GP && window.GP.Theme && typeof window.GP.Theme.applyDynamicCoverColor === 'function') {
            window.GP.Theme.applyDynamicCoverColor();
          } else if (typeof window.applyDynamicCoverColor === 'function') {
            window.applyDynamicCoverColor();
          }
        } else {
          if (window.GP && window.GP.Theme && typeof window.GP.Theme.resetAccentColor === 'function') {
            window.GP.Theme.resetAccentColor();
          } else if (typeof window.resetAccentColor === 'function') {
            window.resetAccentColor();
          }
        }
      });
    }

    if (visualizerCheckbox) {
      visualizerCheckbox.addEventListener('change', (e) => {
        localStorage.setItem('gp_visualizer', e.target.checked);
        if (e.target.checked) {
          if (window.GP && window.GP.Audio && typeof window.GP.Audio.initAudioEffects === 'function') {
            window.GP.Audio.initAudioEffects();
          } else if (typeof window.initAudioEffects === 'function') {
            window.initAudioEffects();
          }

          if (window.GP && window.GP.Visualizer && typeof window.GP.Visualizer.startVisualizer === 'function') {
            window.GP.Visualizer.startVisualizer();
          } else if (typeof window.startVisualizer === 'function') {
            window.startVisualizer();
          }
        } else {
          if (window.GP && window.GP.Visualizer && typeof window.GP.Visualizer.stopVisualizer === 'function') {
            window.GP.Visualizer.stopVisualizer();
          } else if (typeof window.stopVisualizer === 'function') {
            window.stopVisualizer();
          }
        }
      });
    }

    // ── Dynamic Capsule Studio Controls (v1.25.0) ──
    const capPreviewEl = panel.querySelector('#studio-capsule-preview');
    const commitCapsulePatch = (patch) => {
      const stored = window.GP?.Theme?.getStoredCustomTheme?.() || {};
      const merged = { ...stored, ...patch };
      if (window.GP?.Theme?.commitCustomTheme) {
        window.GP.Theme.commitCustomTheme(merged, { persist: true });
      }
      if (capPreviewEl) {
        const effAnchor = merged.capsuleAnchor || 'top-center';
        const effShape = effAnchor === 'top-center' ? (merged.capsuleShape || 'drop') : 'pill';
        capPreviewEl.dataset.anchor = effAnchor;
        capPreviewEl.dataset.shape = effShape;
        capPreviewEl.dataset.surface = merged.capsuleSurface || 'sync';
        capPreviewEl.dataset.slim = String(Boolean(merged.capsuleSlimIdle));
        const lyricPreview = capPreviewEl.querySelector('.scp-lyric');
        if (lyricPreview) lyricPreview.classList.toggle('hidden', merged.capsuleShowLyrics === false);
      }
      if (typeof window.syncCapsuleTheme === 'function') {
        window.syncCapsuleTheme();
      }
    };

    panel.querySelector('#studio-open-capsule-btn')?.addEventListener('click', () => {
      if (isElectron && window.electronAPI?.toggleCapsule) {
        window.electronAPI.toggleCapsule();
      } else {
        window.open?.('capsule.html?shape=' + encodeURIComponent(capShapeVal) + '&anchor=' + encodeURIComponent(capAnchorVal) + '&surface=' + encodeURIComponent(capSurfaceVal) + '&state=expanded', '_blank', 'width=480,height=240');
      }
    });

    panel.querySelectorAll('.scp-state-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        panel.querySelectorAll('.scp-state-btn').forEach(b => b.classList.toggle('active', b === btn));
        if (capPreviewEl) capPreviewEl.dataset.previewState = btn.dataset.capPreview || 'expanded';
      });
    });

    panel.querySelectorAll('.studio-cap-shape-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        panel.querySelectorAll('.studio-cap-shape-btn').forEach(b => b.classList.toggle('active', b === btn));
        commitCapsulePatch({ capsuleShape: btn.dataset.capShape || 'drop' });
      });
    });

    panel.querySelectorAll('.studio-cap-surface-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const surf = btn.dataset.capSurface || 'sync';
        panel.querySelectorAll('.studio-cap-surface-btn').forEach(b => b.classList.toggle('active', b === btn));
        panel.querySelector('#capsule-bg-upload-card')?.classList.toggle('hidden', surf !== 'custom');
        commitCapsulePatch({ capsuleSurface: surf });
      });
    });

    panel.querySelectorAll('.studio-cap-anchor-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        panel.querySelectorAll('.studio-cap-anchor-btn').forEach(b => b.classList.toggle('active', b === btn));
        commitCapsulePatch({ capsuleAnchor: btn.dataset.capAnchor || 'top-center', capsuleCustomX: null, capsuleCustomY: null });
      });
    });

    const capIdleOpSlider = panel.querySelector('#theme-cap-idle-opacity-slider');
    if (capIdleOpSlider) {
      capIdleOpSlider.addEventListener('input', () => {
        syncSliderFill(capIdleOpSlider);
        const v = parseInt(capIdleOpSlider.value, 10) || 96;
        const lbl = panel.querySelector('#cap-idle-opacity-val-text');
        if (lbl) lbl.textContent = `${v}%`;
        commitCapsulePatch({ capsuleIdleOpacity: v });
      });
    }

    const bindCapToggle = (sel, key) => {
      const el = panel.querySelector(sel);
      if (el) {
        el.addEventListener('change', () => commitCapsulePatch({ [key]: Boolean(el.checked) }));
      }
    };
    bindCapToggle('#cap-locked-checkbox', 'capsuleLocked');
    bindCapToggle('#cap-eco-checkbox', 'capsuleGamingEco');
    bindCapToggle('#cap-peek-checkbox', 'capsulePeekOnTrack');
    bindCapToggle('#cap-lyrics-checkbox', 'capsuleShowLyrics');
    bindCapToggle('#cap-slim-checkbox', 'capsuleSlimIdle');

    panel.querySelector('#capsule-bg-open-gallery-btn')?.addEventListener('click', () => {
      window.GP?.BackgroundGallery?.open?.({ target: 'capsule' });
    });
    const capBgFileInput = panel.querySelector('#capsule-bg-file-input');
    panel.querySelector('#capsule-bg-upload-btn')?.addEventListener('click', () => capBgFileInput?.click());
    capBgFileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        let finalRef = reader.result;
        if (isElectron && window.electronAPI?.saveThemeBackground) {
          try {
            const saved = await window.electronAPI.saveThemeBackground({ name: `cap_${file.name}`, dataUrl: reader.result });
            if (saved?.url) finalRef = saved.url;
          } catch (_) {}
        }
        try { localStorage.setItem('gp_capsule_bg_image', finalRef); } catch (_) {}
        window.GP?.Theme?.applyCapsuleBackgroundImage?.(finalRef);
        const thumb = panel.querySelector('#studio-capsule-bg-thumb');
        if (thumb) { thumb.classList.add('has-media'); thumb.style.backgroundImage = `url("${finalRef}")`; thumb.innerHTML = ''; }
        const img = panel.querySelector('#scp-bg-img');
        if (img) img.style.backgroundImage = `url("${finalRef}")`;
        panel.querySelector('#capsule-bg-clear-btn')?.classList.remove('hidden');
        commitCapsulePatch({ capsuleSurface: 'custom' });
      };
      reader.readAsDataURL(file);
    });
    panel.querySelector('#capsule-bg-clear-btn')?.addEventListener('click', () => {
      try { localStorage.removeItem('gp_capsule_bg_image'); } catch (_) {}
      window.GP?.Theme?.applyCapsuleBackgroundImage?.('');
      const thumb = panel.querySelector('#studio-capsule-bg-thumb');
      if (thumb) { thumb.classList.remove('has-media'); thumb.style.backgroundImage = ''; thumb.innerHTML = '<span>Нет фото</span>'; }
      const img = panel.querySelector('#scp-bg-img');
      if (img) img.style.backgroundImage = '';
      panel.querySelector('#capsule-bg-clear-btn')?.classList.add('hidden');
      commitCapsulePatch({ capsuleSurface: 'sync' });
      panel.querySelectorAll('.studio-cap-surface-btn').forEach(b => b.classList.toggle('active', b.dataset.capSurface === 'sync'));
      panel.querySelector('#capsule-bg-upload-card')?.classList.add('hidden');
    });

    // ── Desktop Essentials, Tray, Hotkeys, Audio Device & Sleep Timer ──
    const pushDesktopPrefs = () => {
      const prefs = {
        minimizeToCapsule: typeof localStorage !== 'undefined' && localStorage.getItem('gp_minimize_to_capsule') === 'true',
        closeToTray: typeof localStorage !== 'undefined' && localStorage.getItem('gp_close_to_tray') === 'true',
        startWithWindows: typeof localStorage !== 'undefined' && localStorage.getItem('gp_start_with_windows') === 'true',
        globalMediaKeys: typeof localStorage === 'undefined' || localStorage.getItem('gp_global_media_keys') !== 'false',
        gamingHotkeys: typeof localStorage === 'undefined' || localStorage.getItem('gp_gaming_hotkeys') !== 'false',
        globalMuteShortcut: (typeof localStorage !== 'undefined' && localStorage.getItem('gp_global_mute_shortcut')) || 'Alt+Shift+M'
      };
      if (isElectron && window.electronAPI?.updateDesktopPrefs) {
        window.electronAPI.updateDesktopPrefs(prefs);
      }
    };
    const bindPrefToggle = (sel, storageKey) => {
      const el = panel.querySelector(sel);
      if (el) {
        el.addEventListener('change', () => {
          try { localStorage.setItem(storageKey, String(el.checked)); } catch (_) {}
          pushDesktopPrefs();
        });
      }
    };
    bindPrefToggle('#pref-minimize-capsule', 'gp_minimize_to_capsule');
    bindPrefToggle('#pref-close-tray', 'gp_close_to_tray');
    bindPrefToggle('#pref-start-windows', 'gp_start_with_windows');
    bindPrefToggle('#pref-global-media', 'gp_global_media_keys');
    bindPrefToggle('#pref-gaming-hotkeys', 'gp_gaming_hotkeys');

    const muteBadge = panel.querySelector('#pref-mute-shortcut-badge');
    const muteRecordBtn = panel.querySelector('#pref-mute-shortcut-record-btn');
    const muteResetBtn = panel.querySelector('#pref-mute-shortcut-reset-btn');
    if (muteRecordBtn && muteBadge) {
      let recordingMute = false;
      const keyEventToAccelerator = (e) => {
        const mods = [];
        if (e.ctrlKey) mods.push('Control');
        if (e.altKey) mods.push('Alt');
        if (e.shiftKey) mods.push('Shift');
        if (e.metaKey) mods.push('Super');
        const code = e.code || '';
        const rawKey = e.key || '';
        if (['Control', 'Shift', 'Alt', 'Meta'].includes(rawKey)) return null;

        let mainKey = '';
        if (/^F([1-9]|1[0-2])$/.test(rawKey)) {
          mainKey = rawKey;
        } else if (/^Key([A-Z])$/.test(code)) {
          mainKey = code.slice(3);
        } else if (/^Digit([0-9])$/.test(code)) {
          mainKey = code.slice(5);
        } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(rawKey)) {
          mainKey = rawKey.replace('Arrow', '');
        } else if (['Space', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown'].includes(code)) {
          mainKey = code;
        } else if (rawKey === 'Pause' || rawKey === 'ScrollLock') {
          mainKey = rawKey;
        } else if (rawKey.length === 1 && /[a-z0-9\-=[\];',./`\\]/i.test(rawKey)) {
          mainKey = rawKey.toUpperCase();
        }
        if (!mainKey) return null;
        // Require at least one modifier unless it's a function key F1-F12
        const isFnKey = /^F([1-9]|1[0-2])$/.test(mainKey);
        if (mods.length === 0 && !isFnKey) return 'NEED_MODIFIER';
        return mods.length ? `${mods.join('+')}+${mainKey}` : mainKey;
      };

      const applyMuteShortcut = async (accel) => {
        if (isElectron && window.electronAPI?.setGlobalMuteShortcut) {
          const res = await window.electronAPI.setGlobalMuteShortcut(accel);
          if (res && res.ok) {
            try { localStorage.setItem('gp_global_mute_shortcut', res.shortcut); } catch (_) {}
            muteBadge.textContent = res.shortcut;
            if (typeof window.showToastNotification === 'function') {
              window.showToastNotification(`Глобальный мут: ${res.shortcut}`, 'success', 'Горячие клавиши');
            }
          } else if (typeof window.showToastNotification === 'function') {
            window.showToastNotification(res?.error || 'Не удалось назначить комбинацию', 'warning', 'Горячие клавиши');
          }
        } else {
          try { localStorage.setItem('gp_global_mute_shortcut', accel); } catch (_) {}
          muteBadge.textContent = accel;
        }
      };

      const stopRecording = () => {
        recordingMute = false;
        muteRecordBtn.textContent = 'Изменить';
        muteRecordBtn.classList.remove('active');
        window.removeEventListener('keydown', onRecordKey, true);
      };

      const onRecordKey = (e) => {
        if (!recordingMute) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          stopRecording();
          return;
        }
        const accel = keyEventToAccelerator(e);
        if (!accel) return;
        if (accel === 'NEED_MODIFIER') {
          if (typeof window.showToastNotification === 'function') {
            window.showToastNotification('Используйте модификатор (Alt / Ctrl / Shift) или клавишу F1–F12', 'info', 'Горячие клавиши');
          }
          return;
        }
        stopRecording();
        applyMuteShortcut(accel);
      };

      muteRecordBtn.addEventListener('click', () => {
        if (recordingMute) {
          stopRecording();
          return;
        }
        recordingMute = true;
        muteRecordBtn.textContent = 'Нажмите...';
        muteRecordBtn.classList.add('active');
        window.addEventListener('keydown', onRecordKey, true);
      });

      muteResetBtn?.addEventListener('click', () => {
        stopRecording();
        applyMuteShortcut('Alt+Shift+M');
      });
    }

    panel.querySelector('#settings-open-hotkeys-btn')?.addEventListener('click', () => {
      window.GP?.Essentials?.openShortcutsModal?.();
    });

    const audioSelect = panel.querySelector('#settings-audio-device-select');
    if (audioSelect && window.GP?.Essentials?.listAudioOutputs) {
      const populateAudioOutputs = () => {
        window.GP.Essentials.listAudioOutputs().then((devices) => {
          if (!Array.isArray(devices) || !devices.length) return;
          const savedSink = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_audio_sink_id')) || 'default';
          audioSelect.innerHTML = devices.map((d) => `<option value="${escapeHTML(d.deviceId)}"${d.deviceId === savedSink ? ' selected' : ''}>${escapeHTML(d.label || 'Аудиоустройство')}</option>`).join('');
        }).catch(() => {});
      };
      populateAudioOutputs();
      audioSelect.addEventListener('change', () => {
        window.GP?.Essentials?.setAudioOutputDevice?.(audioSelect.value);
      });
      if (typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
        if (window._gpAudioDeviceChangeHandler && typeof navigator.mediaDevices.removeEventListener === 'function') {
          navigator.mediaDevices.removeEventListener('devicechange', window._gpAudioDeviceChangeHandler);
        }
        window._gpAudioDeviceChangeHandler = populateAudioOutputs;
        navigator.mediaDevices.addEventListener('devicechange', window._gpAudioDeviceChangeHandler);
      }
    }

    const sleepStatusEl = panel.querySelector('#settings-sleep-status');
    const syncSleepPillsUI = () => {
      const st = window.GP?.Essentials?.getSleepTimerState?.() || { mode: 0, remainingSec: 0 };
      if (sleepStatusEl) {
        if (st.mode === 'track') sleepStatusEl.textContent = 'До конца трека';
        else if (st.remainingSec > 0) {
          const m = Math.ceil(st.remainingSec / 60);
          sleepStatusEl.textContent = `Осталось ~${m} мин`;
        } else {
          sleepStatusEl.textContent = 'Выключен';
        }
      }
      panel.querySelectorAll('.studio-sleep-pill').forEach((btn) => {
        btn.classList.toggle('active', String(st.mode || 0) === btn.dataset.sleepMode);
      });
    };
    syncSleepPillsUI();
    panel.querySelectorAll('.studio-sleep-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.sleepMode;
        const mode = raw === 'track' ? 'track' : (parseInt(raw, 10) || 0);
        window.GP?.Essentials?.setSleepTimer?.(mode);
        syncSleepPillsUI();
      });
    });

    // Privacy & Integrations
    const discordRpcCheckbox = panel.querySelector('#discord-rpc-checkbox');
    if (discordRpcCheckbox) {
      discordRpcCheckbox.addEventListener('change', (e) => {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('gp_discord_rpc_enabled', String(e.target.checked));
        }
        if (typeof window.sendDiscordPresence === 'function') {
          window.sendDiscordPresence();
        }
      });
    }

    const hideLikesCheckbox = panel.querySelector('#hide-likes-checkbox');
    if (hideLikesCheckbox) {
      hideLikesCheckbox.addEventListener('change', async (e) => {
        const isHidden = e.target.checked;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('gp_hide_likes', String(isHidden));
        }
        const currentUser = (typeof window !== 'undefined' && window.currentUser) || null;
        const token = (typeof window !== 'undefined' && window.token) || (typeof localStorage !== 'undefined' && localStorage.getItem('auth_token')) || null;
        if (currentUser && token) {
          currentUser.hideLikes = isHidden;
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('auth_user', JSON.stringify(currentUser));
          }
          try {
            const bUrl = (typeof window !== 'undefined' && window.BACKEND_URL) || (typeof window !== 'undefined' && window.API_URL ? `${window.API_URL}/api` : 'https://music-backend-iyni.onrender.com/api');
            await fetch(`${bUrl}/auth/profile`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({ hideLikes: isHidden })
            });
          } catch (err) {
            console.warn('[Settings View] Failed to sync hideLikes to backend:', err);
          }
        }
      });
    }

    // Mobile Player Style Selector
    const mobileStyleBtns = panel.querySelectorAll('.mobile-style-btn');
    mobileStyleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const style = btn.dataset.style;
        localStorage.setItem('gp_mobile_player_style', style);
        mobileStyleBtns.forEach((b) => b.classList.toggle('active', b.dataset.style === style));
        if (typeof document !== 'undefined') {
          document.body.classList.toggle('mobile-style-classic', style === 'classic');
          document.body.classList.toggle('mobile-style-minimal', style !== 'classic');
          // If classic selected while in fullscreen, dismiss fullscreen gracefully
          const playerBar = document.querySelector('.player-bar');
          if (style === 'classic' && playerBar && playerBar.classList.contains('mobile-fullscreen')) {
            playerBar.classList.remove('mobile-fullscreen');
            document.body.classList.remove('mobile-fullscreen-active');
          }
        }
      });
    });

    // Audio Effects 2.0 bindings
    const bassboostCheckbox = panel.querySelector('#effect-bassboost-checkbox');
    const bassGainSlider = panel.querySelector('#effect-bass-gain-slider');
    const bassGainValText = panel.querySelector('#bass-gain-val-text');
    const bassModePills = panel.querySelectorAll('.studio-mode-pill');
    const reverbSlider = panel.querySelector('#effect-reverb-slider');
    const reverbValText = panel.querySelector('#reverb-val-text');
    const spatial8dCheckbox = panel.querySelector('#effect-8d-checkbox');
    const normalizationCheckbox = panel.querySelector('#effect-normalization-checkbox');
    const speedSlider = panel.querySelector('#effect-speed-slider');
    const speedPresetPills = panel.querySelectorAll('.speed-preset-pill');
    const pitchSlider = panel.querySelector('#effect-pitch-slider');
    const pitchLinkedCheckbox = panel.querySelector('#effect-pitch-linked-checkbox');
    const eqSliders = panel.querySelectorAll('.eq-slider');
    const eqResetBtn = panel.querySelector('#studio-eq-reset-btn');
    const resetAllFxBtn = panel.querySelector('#studio-fx-reset-all-btn');
    const studioPresetCards = panel.querySelectorAll('.studio-preset-card');
    const studioSummaryText = panel.querySelector('#studio-fx-summary-text');

    const refreshStudioSummary = (customPresetId) => {
      if (customPresetId && typeof localStorage !== 'undefined') {
        localStorage.setItem('gp_effect_preset', customPresetId);
      }
      const activePreset = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_effect_preset')) || 'original';
      studioPresetCards.forEach((c) => {
        if (c.classList) c.classList.toggle('active', c.dataset.studioPreset === activePreset);
      });
      if (studioSummaryText && window.GP && window.GP.Audio && typeof window.GP.Audio.getActiveEffectsSummary === 'function') {
        studioSummaryText.textContent = window.GP.Audio.getActiveEffectsSummary().description;
      }
    };

    const syncUiFromAudioState = () => {
      const state = (window.GP && window.GP.Audio && typeof window.GP.Audio.getActiveEffectsState === 'function')
        ? window.GP.Audio.getActiveEffectsState()
        : null;
      if (!state) return;

      if (bassboostCheckbox) bassboostCheckbox.checked = state.bassBoost;
      if (bassGainSlider) bassGainSlider.value = state.bassGain;
      if (bassGainValText) bassGainValText.textContent = state.bassBoost ? `+${state.bassGain} dB` : 'Выкл';
      bassModePills.forEach((pill) => {
        if (pill.classList) pill.classList.toggle('active', pill.dataset.bassMode === state.bassMode);
      });

      if (reverbSlider) reverbSlider.value = state.reverb;
      if (reverbValText) reverbValText.textContent = `${Math.round(state.reverb)}%`;
      if (spatial8dCheckbox) spatial8dCheckbox.checked = state.spatial8D;
      if (normalizationCheckbox) normalizationCheckbox.checked = state.normalization;

      if (speedSlider) speedSlider.value = state.speed;
      const speedValText = panel.querySelector('#speed-val-text');
      if (speedValText) speedValText.textContent = `${Number(state.speed).toFixed(2)}x`;
      speedPresetPills.forEach((sp) => {
        if (sp.classList) sp.classList.toggle('active', Number(sp.dataset.speedVal).toFixed(2) === Number(state.speed).toFixed(2));
      });

      if (pitchLinkedCheckbox) pitchLinkedCheckbox.checked = state.pitchLinked;
      if (pitchSlider) {
        pitchSlider.value = state.pitchLinked ? state.speed : 1.0;
        pitchSlider.style.opacity = state.pitchLinked ? '' : '0.5';
        pitchSlider.style.pointerEvents = state.pitchLinked ? '' : 'none';
      }
      const pitchValText = panel.querySelector('#pitch-val-text');
      if (pitchValText) pitchValText.textContent = `${Number(state.pitchLinked ? state.speed : 1.0).toFixed(2)}x`;

      const bands = [60, 230, 910, 4000, 14000];
      eqSliders.forEach((slider, idx) => {
        const g = state.eq[idx] || 0;
        slider.value = g;
        const lbl = panel.querySelector(`#eq-${bands[idx]}-value`);
        if (lbl) lbl.textContent = `${g > 0 ? '+' + g : g}dB`;
      });

      refreshStudioSummary();
    };

    studioPresetCards.forEach((card) => {
      card.addEventListener('click', () => {
        const presetId = card.dataset.studioPreset;
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.applyStudioPreset === 'function') {
          const applied = window.GP.Audio.applyStudioPreset(presetId);
          syncUiFromAudioState();
          if (applied) {
            showToast(`Пресет «${applied.label}» активирован`, 'success', 'Studio FX');
          }
        }
      });
    });

    if (resetAllFxBtn) {
      resetAllFxBtn.addEventListener('click', () => {
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.applyStudioPreset === 'function') {
          window.GP.Audio.applyStudioPreset('original');
          syncUiFromAudioState();
          showToast('Все аудиоэффекты сброшены к оригиналу', 'info', 'Studio FX');
        }
      });
    }

    if (eqResetBtn) {
      eqResetBtn.addEventListener('click', () => {
        [60, 230, 910, 4000, 14000].forEach((freq, idx) => {
          localStorage.setItem(`gp_eq_${freq}`, '0');
          if (window.GP && window.GP.Audio && typeof window.GP.Audio.setEqBand === 'function') {
            window.GP.Audio.setEqBand(freq, 0);
          }
          if (eqSliders[idx]) eqSliders[idx].value = 0;
          const lbl = panel.querySelector(`#eq-${freq}-value`);
          if (lbl) lbl.textContent = '0dB';
        });
        refreshStudioSummary('custom');
        showToast('Полосы эквалайзера сброшены в 0 dB', 'info', 'Эквалайзер');
      });
    }

    eqSliders.forEach((slider, index) => {
      slider.addEventListener('input', (e) => {
        const frequency = e.target.dataset.frequency;
        const gain = parseFloat(e.target.value);
        localStorage.setItem(`gp_eq_${frequency}`, gain);
        const valueLabel = panel.querySelector(`#eq-${frequency}-value`);
        if (valueLabel) {
          valueLabel.textContent = `${gain > 0 ? '+' + gain : gain}dB`;
        }
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setEqBand === 'function') {
          window.GP.Audio.setEqBand(frequency, gain);
        } else {
          if (typeof window.initAudioEffects === 'function') window.initAudioEffects();
          const eqFilters = (window.GP && window.GP.Audio && window.GP.Audio.eqFilters) || window.eqFilters;
          if (eqFilters && eqFilters[index]) {
            eqFilters[index].gain.value = gain;
          }
        }
        refreshStudioSummary('custom');
      });
    });

    if (bassboostCheckbox) {
      bassboostCheckbox.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        const curGain = bassGainSlider ? parseFloat(bassGainSlider.value) || 10 : 10;
        localStorage.setItem('gp_effect_bassboost', enabled);
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setBassBoost === 'function') {
          window.GP.Audio.setBassBoost(enabled, curGain);
        } else {
          if (typeof window.initAudioEffects === 'function') window.initAudioEffects();
          const bassFilter = (window.GP && window.GP.Audio && window.GP.Audio.bassFilter) || window.bassFilter;
          if (bassFilter) bassFilter.gain.value = enabled ? curGain : 0;
        }
        if (bassGainValText) {
          bassGainValText.textContent = enabled ? `+${curGain} dB` : 'Выкл';
        }
        refreshStudioSummary('custom');
      });
    }

    if (bassGainSlider) {
      bassGainSlider.addEventListener('input', (e) => {
        const gain = parseFloat(e.target.value) || 0;
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setBassBoostGain === 'function') {
          window.GP.Audio.setBassBoostGain(gain);
        } else {
          localStorage.setItem('gp_effect_bass_gain', gain);
          localStorage.setItem('gp_effect_bassboost', gain > 0);
        }
        if (bassboostCheckbox) bassboostCheckbox.checked = gain > 0;
        if (bassGainValText) bassGainValText.textContent = gain > 0 ? `+${gain} dB` : 'Выкл';
        refreshStudioSummary('custom');
      });
    }

    bassModePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const mode = pill.dataset.bassMode === 'sub' ? 'sub' : 'punch';
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setBassBoostMode === 'function') {
          window.GP.Audio.setBassBoostMode(mode);
        } else {
          localStorage.setItem('gp_effect_bass_mode', mode);
        }
        bassModePills.forEach((p) => {
          if (p.classList) p.classList.toggle('active', p.dataset.bassMode === mode);
        });
        refreshStudioSummary('custom');
      });
    });

    if (reverbSlider) {
      reverbSlider.addEventListener('input', (e) => {
        const mix = parseFloat(e.target.value) || 0;
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setReverbMix === 'function') {
          window.GP.Audio.setReverbMix(mix);
        } else {
          localStorage.setItem('gp_effect_reverb', mix);
        }
        if (reverbValText) reverbValText.textContent = `${Math.round(mix)}%`;
        refreshStudioSummary('custom');
      });
    }

    if (spatial8dCheckbox) {
      spatial8dCheckbox.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setSpatial8D === 'function') {
          window.GP.Audio.setSpatial8D(enabled);
        } else {
          localStorage.setItem('gp_effect_8d', enabled);
        }
        refreshStudioSummary('custom');
        showToast(enabled ? '8D Spatial Audio (360°) включен' : '8D Spatial Audio выключен', 'info', 'Studio FX');
      });
    }

    if (normalizationCheckbox) {
      normalizationCheckbox.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        localStorage.setItem('gp_effect_normalization', enabled);
        if (window.GP && window.GP.Audio && typeof window.GP.Audio.setNormalization === 'function') {
          window.GP.Audio.setNormalization(enabled);
        }
        refreshStudioSummary('custom');
        showToast(enabled ? 'Студийная нормализация звука включена' : 'Нормализация звука выключена', 'info', 'Аудио');
      });
    }

    const audioPlayer = (typeof window !== 'undefined' && window.audioPlayer) || document.getElementById('audio-player');

    if (speedSlider && pitchSlider && pitchLinkedCheckbox) {
      const applySpeedValue = (val) => {
        localStorage.setItem('gp_effect_speed', val);
        const speedValText = panel.querySelector('#speed-val-text');
        if (speedValText) speedValText.textContent = `${val.toFixed(2)}x`;

        speedPresetPills.forEach((sp) => {
          if (sp.classList) sp.classList.toggle('active', Number(sp.dataset.speedVal).toFixed(2) === val.toFixed(2));
        });

        if (audioPlayer) {
          audioPlayer.playbackRate = val;
          audioPlayer.defaultPlaybackRate = val;
        }

        if (pitchLinkedCheckbox.checked) {
          pitchSlider.value = val;
          const pitchValText = panel.querySelector('#pitch-val-text');
          if (pitchValText) pitchValText.textContent = `${val.toFixed(2)}x`;
        }
        refreshStudioSummary('custom');
      };

      speedSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        applySpeedValue(val);
      });

      speedPresetPills.forEach((pill) => {
        pill.addEventListener('click', () => {
          const val = parseFloat(pill.dataset.speedVal) || 1.0;
          speedSlider.value = val;
          applySpeedValue(val);
        });
      });

      pitchLinkedCheckbox.addEventListener('change', (e) => {
        const checked = e.target.checked;
        localStorage.setItem('gp_effect_pitch_linked', checked);
        if (audioPlayer) {
          audioPlayer.preservesPitch = !checked;
        }

        if (checked) {
          const speedVal = parseFloat(speedSlider.value);
          pitchSlider.value = speedVal;
          const pitchValText = panel.querySelector('#pitch-val-text');
          if (pitchValText) pitchValText.textContent = `${speedVal.toFixed(2)}x`;
          pitchSlider.style.opacity = '';
          pitchSlider.style.pointerEvents = '';
        } else {
          pitchSlider.value = 1.0;
          const pitchValText = panel.querySelector('#pitch-val-text');
          if (pitchValText) pitchValText.textContent = '1.00x';
          pitchSlider.style.opacity = '0.5';
          pitchSlider.style.pointerEvents = 'none';
        }
        refreshStudioSummary('custom');
      });

      pitchSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        pitchLinkedCheckbox.checked = true;
        localStorage.setItem('gp_effect_pitch_linked', true);
        if (audioPlayer) {
          audioPlayer.preservesPitch = false;
        }

        pitchSlider.style.opacity = '';
        pitchSlider.style.pointerEvents = '';

        speedSlider.value = val;
        const speedValText = panel.querySelector('#speed-val-text');
        const pitchValText = panel.querySelector('#pitch-val-text');
        if (speedValText) speedValText.textContent = `${val.toFixed(2)}x`;
        if (pitchValText) pitchValText.textContent = `${val.toFixed(2)}x`;

        speedPresetPills.forEach((sp) => {
          if (sp.classList) sp.classList.toggle('active', Number(sp.dataset.speedVal).toFixed(2) === val.toFixed(2));
        });

        if (audioPlayer) {
          audioPlayer.playbackRate = val;
          audioPlayer.defaultPlaybackRate = val;
        }
        localStorage.setItem('gp_effect_speed', val);
        refreshStudioSummary('custom');
      });
    }

    const manualCheckBtn = panel.querySelector('#manual-check-updates-btn');
    if (manualCheckBtn && isElectron && window.electronAPI?.checkForUpdates) {
      manualCheckBtn.addEventListener('click', () => {
        showToast('Проверяем наличие новой версии…', 'info', 'Обновления');
        window.electronAPI.checkForUpdates();
      });
    }

    const backendInput = panel.querySelector('#settings-backend-url-input');
    const saveBackendBtn = panel.querySelector('#settings-save-backend-btn');
    const resetBackendBtn = panel.querySelector('#settings-reset-backend-btn');

    if (saveBackendBtn && backendInput) {
      saveBackendBtn.addEventListener('click', () => {
        let newUrl = backendInput.value.trim();
        if (!newUrl) {
          showToast('Введите корректный адрес сервера.', 'warning', 'Настройки');
          return;
        }
        if (newUrl.endsWith('/')) {
          newUrl = newUrl.slice(0, -1);
        }
        localStorage.setItem('gp_backend_url', newUrl);
        showToast('Адрес сервера изменен! Перезагрузка...');
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      });
    }

    if (resetBackendBtn) {
      resetBackendBtn.addEventListener('click', () => {
        localStorage.removeItem('gp_backend_url');
        showToast('Адрес сервера сброшен! Перезагрузка...');
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      });
    }

    // Clear App Cache Button
    const clearCacheBtn = panel.querySelector('#settings-clear-cache-btn');
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', () => {
        clearAppCache();
      });
    }

    const openFullStatsBtn = panel.querySelector('#open-full-stats-btn');
    if (openFullStatsBtn) {
      openFullStatsBtn.addEventListener('click', () => {
        loadStatsView();
      });
    }

    const changelogBtn = panel.querySelector('#settings-open-changelog-btn');
    if (changelogBtn) {
      changelogBtn.addEventListener('click', () => {
        if (typeof window.openChangelogModal === 'function') {
          window.openChangelogModal();
        }
      });
    }

    tracksContainer.classList.remove('hidden');
    if (typeof window.updateActiveTab === 'function') {
      window.updateActiveTab(scope);
    }
  }

  // Bind settings navigation button listeners
  function bindSettingsNavListeners() {
    if (typeof document === 'undefined') return;
    const settingsBtn = document.getElementById('settings-button');
    const studioBtn = document.getElementById('studio-button');
    const statsBtn = document.getElementById('stats-button');

    if (settingsBtn && !settingsBtn.dataset.gpSettingsBound) {
      settingsBtn.dataset.gpSettingsBound = '1';
      settingsBtn.addEventListener('click', loadSettingsView);
    }
    if (studioBtn && !studioBtn.dataset.gpStudioBound) {
      studioBtn.dataset.gpStudioBound = '1';
      studioBtn.addEventListener('click', () => loadStudioView('visual'));
    }
    if (statsBtn && !statsBtn.dataset.gpStatsBound) {
      statsBtn.dataset.gpStatsBound = '1';
      statsBtn.addEventListener('click', loadStatsView);
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindSettingsNavListeners);
    } else {
      bindSettingsNavListeners();
    }
  }

  // Register on window.GP.Views.Settings
  window.GP.Views.Settings = {
    renderSettings,
    renderSettingsView: renderSettings,
    loadSettingsView,
    loadStudioView,
    loadStatsView,
    openSettings,
    closeSettings,
    openSettingsModal,
    closeSettingsModal,
    renderProfileContainer,
    switchApiMirror,
    clearAppCache,
    getProfilePlayStats
  };

  // Direct aliases on window for 100% backward compatibility
  window.renderSettings = renderSettings;
  window.renderSettingsView = renderSettings;
  window.loadSettingsView = loadSettingsView;
  window.loadStudioView = loadStudioView;
  window.loadStatsView = loadStatsView;
  window.openSettings = openSettings;
  window.closeSettings = closeSettings;
  window.openSettingsModal = openSettingsModal;
  window.closeSettingsModal = closeSettingsModal;
  window.renderProfileContainer = renderProfileContainer;
  window.switchApiMirror = switchApiMirror;
  window.clearAppCache = clearAppCache;

})(typeof window !== 'undefined' ? window : global);
