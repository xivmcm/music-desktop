/**
 * GlassPlayer - Pinterest-Style Online Background & GIF Gallery + Local Offline Library
 * Namespace: window.GP.BackgroundGallery
 *
 * Features:
 *  - Multi-source discovery: Konachan (safe+SFW denylist), Wallpapers.com, Giphy, Tenor, Sakugabooru
 *  - Zero-lag "Eco Mode" (static poster in grid; GIF animates only on hover)
 *  - Balanced multi-column masonry layout (zero jump on append)
 *  - Local offline library (IPC disk cache on Desktop, localStorage on Web preview)
 *  - Lightbox preview with 1-click apply to Main, Mini-Player, Auto-Palette, or Crop
 *  - Zero emojis across the entire UI
 */
(function (root) {
  'use strict';

  const GP = root.GP = root.GP || {};

  const WEB_LIBRARY_KEY = 'gp_bg_library_web_v1';
  const HISTORY_KEY = 'gp_bg_gallery_history_v1';
  const CACHE_TTL_MS = 10 * 60 * 1000;
  const POPULAR_CHIPS = Object.freeze([
    'Человек-паук',
    'Киберпанк',
    'Аниме дождь',
    'JDM ночь',
    'Космос',
    'Годжо'
  ]);
  const ORIENTATIONS = Object.freeze([
    { id: 'all', label: 'Все форматы' },
    { id: 'landscape', label: '16:9' },
    { id: 'portrait', label: 'Вертикальные' }
  ]);

  const RU_TO_EN = Object.freeze({
    'аниме': 'anime',
    'киберпанк': 'cyberpunk',
    'дождь': 'rain',
    'ночь': 'night',
    'сакура': 'cherry blossoms',
    'неон': 'neon',
    'космос': 'space',
    'лес': 'forest',
    'город': 'city',
    'коты': 'cat',
    'кот': 'cat',
    'темный': 'dark',
    'тёмный': 'dark',
    'эстетика': 'aesthetic',
    'минимал': 'minimal',
    'лоуфай': 'lofi',
    'облака': 'clouds',
    'море': 'ocean',
    'горы': 'mountains',
    'закат': 'sunset',
    'цветы': 'flowers',
    'пиксель': 'pixel art',
    'абстракция': 'abstract',
    'природа': 'nature'
  });

  const SFW_DENYLIST = new Set([
    'cleavage', 'underwear', 'panties', 'swimsuit', 'bikini', 'lingerie', 'nude',
    'ecchi', 'feet', 'pantyhose', 'ass', 'breasts', 'thighhighs', 'navel', 'upskirt',
    'loli', 'shota', 'gore', 'blood', 'hentai', 'censored', 'uncensored', 'bondage',
    'bed', 'kiss', 'yuri', 'yaoi', 'cameltoe', 'see_through', 'sideboob', 'underboob',
    'barefoot', 'garter', 'stockings', 'bra', 'nipples', 'sex', 'nsfw', 'explicit',
    'questionable'
  ]);

  const CATEGORIES = Object.freeze([
    { id: 'trending', label: 'В тренде' },
    { id: 'anime', label: 'Аниме' },
    { id: 'cyberpunk', label: 'Киберпанк' },
    { id: 'dark', label: 'Тёмная эстетика' },
    { id: 'lofi', label: 'Lo-Fi и дождь' },
    { id: 'neon', label: 'Неон и космос' },
    { id: 'nature', label: 'Сакура и природа' },
    { id: 'minimal', label: 'Минимал и 3D' },
    { id: 'pixel', label: 'Пиксель-арт' }
  ]);

  const TYPES = Object.freeze([
    { id: 'all', label: 'Все' },
    { id: 'gif', label: 'Только GIF' },
    { id: 'wallpaper', label: 'Обои HD/4K' },
    { id: 'video', label: 'Живые видео' }
  ]);

  // Curated verified starter fallback catalog for Web / offline preview (Unsplash + Konachan + Giphy CDNs)
  const WEB_STARTER_ITEMS = Object.freeze([
    {
      id: 'curated_cyber_rain',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'dark',
      title: 'Mystic Castle Bridge Mist',
      width: 1920,
      height: 1280,
      thumbUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    },
    {
      id: 'curated_sakura_anime',
      provider: 'Konachan',
      mediaType: 'wallpaper',
      category: 'anime',
      title: 'Cherry Blossoms Horizon',
      width: 1920,
      height: 1080,
      thumbUrl: 'https://konachan.net/data/preview/7f/7d/7f7d6f89bcee4bc1894d5f01f26f6792.jpg',
      previewUrl: 'https://konachan.net/sample/7f7d6f89bcee4bc1894d5f01f26f6792/Konachan.com%20-%20143486%20sample%20arcipello%20cherry_blossoms%20clouds%20flowers%20landscape%20no_humans%20original%20petals%20scenic%20tree.jpg',
      downloadUrl: 'https://konachan.net/sample/7f7d6f89bcee4bc1894d5f01f26f6792/Konachan.com%20-%20143486%20sample%20arcipello%20cherry_blossoms%20clouds%20flowers%20landscape%20no_humans%20original%20petals%20scenic%20tree.jpg',
      miniDownloadUrl: 'https://konachan.net/sample/7f7d6f89bcee4bc1894d5f01f26f6792/Konachan.com%20-%20143486%20sample%20arcipello%20cherry_blossoms%20clouds%20flowers%20landscape%20no_humans%20original%20petals%20scenic%20tree.jpg',
      isVideoMain: false,
      badges: ['HD']
    },
    {
      id: 'curated_tape_gif',
      provider: 'Giphy',
      mediaType: 'gif',
      category: 'lofi',
      title: 'Aesthetic Anime Tape Player',
      width: 400,
      height: 225,
      thumbUrl: 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3gxYWZjYmY1a2x6eW56ZWlodHJsc3AwZzB1OGZtenpzbjljbDJ1MCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/vMSXa7KFGx49aeeXhe/200w_s.gif',
      hoverUrl: 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3gxYWZjYmY1a2x6eW56ZWlodHJsc3AwZzB1OGZtenpzbjljbDJ1MCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/vMSXa7KFGx49aeeXhe/200w.gif',
      previewUrl: 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3gxYWZjYmY1a2x6eW56ZWlodHJsc3AwZzB1OGZtenpzbjljbDJ1MCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/vMSXa7KFGx49aeeXhe/giphy.gif',
      previewVideoUrl: 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3gxYWZjYmY1a2x6eW56ZWlodHJsc3AwZzB1OGZtenpzbjljbDJ1MCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/vMSXa7KFGx49aeeXhe/giphy.mp4',
      downloadUrl: 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3gxYWZjYmY1a2x6eW56ZWlodHJsc3AwZzB1OGZtenpzbjljbDJ1MCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/vMSXa7KFGx49aeeXhe/giphy.gif',
      miniDownloadUrl: 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3gxYWZjYmY1a2x6eW56ZWlodHJsc3AwZzB1OGZtenpzbjljbDJ1MCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/vMSXa7KFGx49aeeXhe/giphy.gif',
      isVideoMain: false,
      badges: ['GIF', 'MP4']
    },
    {
      id: 'curated_dark_galaxy',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'dark',
      title: 'Midnight Cosmic Nebula',
      width: 1920,
      height: 1200,
      thumbUrl: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    },
    {
      id: 'curated_minimal_wave',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'minimal',
      title: 'Obsidian Silk Abstract',
      width: 1600,
      height: 2000,
      thumbUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    },
    {
      id: 'curated_neon_tokyo',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'neon',
      title: 'Tokyo Midnight Reflections',
      width: 1920,
      height: 1280,
      thumbUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    },
    {
      id: 'curated_mountain_dusk',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'nature',
      title: 'Alpine Twilight Mist',
      width: 1920,
      height: 1080,
      thumbUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    },
    {
      id: 'curated_aurora_sky',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'neon',
      title: 'Aurora Borealis Night',
      width: 1600,
      height: 1100,
      thumbUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['HD']
    },
    {
      id: 'curated_sakuga_loop',
      provider: 'Sakuga',
      mediaType: 'video',
      category: 'anime',
      title: 'Anime Effects Loop',
      width: 1280,
      height: 720,
      thumbUrl: 'https://www.sakugabooru.com/data/preview/69d6762dedf1273d80f0884ec2258db0.jpg',
      previewUrl: 'https://www.sakugabooru.com/data/preview/69d6762dedf1273d80f0884ec2258db0.jpg',
      previewVideoUrl: 'https://www.sakugabooru.com/data/69d6762dedf1273d80f0884ec2258db0.mp4',
      downloadUrl: 'https://www.sakugabooru.com/data/69d6762dedf1273d80f0884ec2258db0.mp4',
      miniDownloadUrl: 'https://www.sakugabooru.com/data/preview/69d6762dedf1273d80f0884ec2258db0.jpg',
      isVideoMain: true,
      badges: ['LIVE']
    },
    {
      id: 'curated_rain_street',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'lofi',
      title: 'Rainy Window Evening',
      width: 1600,
      height: 2100,
      thumbUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['HD']
    },
    {
      id: 'curated_dark_clouds',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'dark',
      title: 'Stormy Velvet Clouds',
      width: 1920,
      height: 1280,
      thumbUrl: 'https://images.unsplash.com/photo-1534088568595-a066f410bcda?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1534088568595-a066f410bcda?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1534088568595-a066f410bcda?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1534088568595-a066f410bcda?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    },
    {
      id: 'curated_3d_glass',
      provider: 'Curated',
      mediaType: 'wallpaper',
      category: 'minimal',
      title: 'Liquid Glass Geometry',
      width: 1600,
      height: 1200,
      thumbUrl: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=640&q=75',
      previewUrl: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1920&q=85',
      downloadUrl: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1920&q=85',
      miniDownloadUrl: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=960&q=80',
      isVideoMain: false,
      badges: ['4K']
    }
  ]);

  let _isOpen = false;
  let _target = 'main'; // 'main' | 'mini' | 'capsule'
  let _view = 'explore'; // 'explore' | 'library'
  let _query = '';
  let _translatedQuery = '';
  let _category = 'trending';
  let _type = 'all';
  let _orientation = 'all'; // 'all' | 'landscape' | 'portrait'
  let _sort = 'popular';
  let _ecoMode = true;
  let _libFilter = 'all'; // 'all' | 'wallpaper' | 'gif' | 'video' | 'favorite'
  let _page = 1;
  let _hasMore = false;
  let _loading = false;
  let _searchError = null;
  let _providers = [];
  let _colHeights = [];
  let _items = [];
  let _library = [];
  let _libraryBytes = 0;
  let _searchReqId = 0;
  let _lightboxItem = null;
  let _searchCache = new Map(); // key -> { at, data }
  let _observer = null;
  let _mounted = false;

  function escapeHTML(str) {
    if (GP.Utils?.escapeHtml) return GP.Utils.escapeHtml(str);
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(msg, type = 'info', title = 'Галерея фонов') {
    if (typeof root.showToastNotification === 'function') {
      root.showToastNotification(msg, type, title);
    }
  }

  function translateQuery(rawQuery) {
    const cleaned = String(rawQuery || '').trim().toLowerCase();
    if (!cleaned) return '';
    return cleaned
      .split(/\s+/)
      .map((w) => RU_TO_EN[w.replace(/[^a-zа-яё0-9_-]/gi, '')] || w)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isSafeTags(tagsStr) {
    const tokens = String(tagsStr || '').toLowerCase().split(/\s+/).filter(Boolean);
    return tokens.every((t) => !SFW_DENYLIST.has(t));
  }

  function formatBytes(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b === 0) return '0 МБ';
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} КБ`;
    return `${(b / (1024 * 1024)).toFixed(1)} МБ`;
  }

  function distributeIntoMasonry(items, colCount = 3) {
    const count = Math.max(1, Math.min(5, colCount));
    const cols = Array.from({ length: count }, () => []);
    const heights = new Array(count).fill(0);

    items.forEach((item) => {
      const w = Number(item?.width) || 16;
      const h = Number(item?.height) || 10;
      const ratio = Math.max(0.56, Math.min(1.55, h / Math.max(1, w)));
      let bestCol = 0;
      for (let i = 1; i < count; i++) {
        if (heights[i] < heights[bestCol]) bestCol = i;
      }
      cols[bestCol].push(item);
      heights[bestCol] += ratio + 0.14;
    });
    return cols;
  }

  function getElectronAPI() {
    return (typeof root !== 'undefined' && root.electronAPI) || null;
  }

  function readWebLibrary() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(WEB_LIBRARY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeWebLibrary(items) {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(WEB_LIBRARY_KEY, JSON.stringify(items));
    } catch (_) {}
  }

  function isItemSaved(itemId) {
    const cleanId = String(itemId || '').replace(/_mini$/, '');
    return _library.some((entry) => entry.id === itemId || entry.sourceId === cleanId || entry.id === cleanId);
  }

  function getSavedEntry(itemId) {
    const cleanId = String(itemId || '').replace(/_mini$/, '');
    return _library.find((entry) => entry.id === itemId || entry.sourceId === cleanId || entry.id === cleanId) || null;
  }

  async function refreshLibrary() {
    const api = getElectronAPI();
    if (api && typeof api.listBackgroundLibrary === 'function') {
      try {
        const res = await api.listBackgroundLibrary();
        _library = Array.isArray(res?.items) ? res.items : [];
        _libraryBytes = Number(res?.totalBytes) || 0;
        return { items: _library, totalBytes: _libraryBytes };
      } catch (_) {}
    }
    _library = readWebLibrary();
    _libraryBytes = _library.reduce((sum, x) => sum + (Number(x.sizeBytes) || 0), 0);
    return { items: _library, totalBytes: _libraryBytes };
  }

  function filterWebStarterItems({ query, category, type }) {
    const q = translateQuery(query);
    return WEB_STARTER_ITEMS.filter((item) => {
      if (type !== 'all' && item.mediaType !== type) return false;
      if (category !== 'trending' && !q && item.category !== category) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.provider} ${item.mediaType}`.toLowerCase();
        return q.split(' ').some((tok) => hay.includes(tok));
      }
      return true;
    });
  }

  function readSearchHistory() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string' && x.trim()).slice(0, 6) : [];
    } catch (_) {
      return [];
    }
  }

  function pushSearchHistory(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q || typeof localStorage === 'undefined') return;
    try {
      const next = [q, ...readSearchHistory().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function clearSearchHistory() {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.removeItem(HISTORY_KEY); } catch (_) {}
  }

  function filterByOrientationClient(items, orientation = 'all') {
    if (!Array.isArray(items) || orientation === 'all') return items || [];
    return items.filter((item) => {
      const w = Number(item?.width) || 0;
      const h = Number(item?.height) || 0;
      if (!w || !h) return true;
      if (orientation === 'landscape') return w >= h * 1.05;
      if (orientation === 'portrait') return h >= w * 1.02;
      return true;
    });
  }

  async function fetchSearchResults({ query = '', category = 'trending', type = 'all', orientation = 'all', sort = 'popular', page = 1 } = {}) {
    const cacheKey = `${category}|${type}|${orientation}|${sort}|${page}|${String(query || '').trim().toLowerCase()}`;
    const cached = _searchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.data;
    }

    const api = getElectronAPI();
    if (api && typeof api.searchBackgroundGallery === 'function') {
      const res = await api.searchBackgroundGallery({ query, category, type, orientation, sort, page });
      if (res && Array.isArray(res.items)) {
        _searchCache.set(cacheKey, { at: Date.now(), data: res });
        return res;
      }
      throw new Error('Серверы галереи не ответили');
    }

    // Web preview fallback: try curated starter set
    const starter = page === 1 ? filterWebStarterItems({ query, category, type }) : [];
    const baseList = starter.length ? starter : WEB_STARTER_ITEMS.filter(i => type === 'all' || i.mediaType === type);
    const data = {
      items: filterByOrientationClient(baseList, orientation),
      page,
      hasMore: false,
      translatedQuery: translateQuery(query)
    };
    _searchCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  async function saveItemToLibrary(item, target = 'main') {
    if (!item) return null;
    const api = getElectronAPI();
    if (api && typeof api.downloadBackgroundItem === 'function' && !item.localUrl) {
      const saved = await api.downloadBackgroundItem({ item, target });
      await refreshLibrary();
      updateLibraryBadge();
      emitLibraryChanged();
      return saved;
    }

    // Web fallback persistence
    const existing = getSavedEntry(item.id);
    if (existing) return existing;
    const entry = {
      id: item.id,
      sourceId: item.sourceId || item.id,
      provider: item.provider || 'Gallery',
      mediaType: item.mediaType || (item.isVideoMain ? 'video' : 'wallpaper'),
      title: item.title || 'Saved Background',
      width: Number(item.width) || 1920,
      height: Number(item.height) || 1080,
      isVideo: Boolean(item.isVideoMain || item.mediaType === 'video'),
      favorite: false,
      sizeBytes: Number(item.sizeBytes) || (item.mediaType === 'gif' ? 620000 : 1200000),
      localUrl: item.localUrl || ((target === 'mini' || target === 'capsule') && item.miniDownloadUrl ? item.miniDownloadUrl : (item.downloadUrl || item.previewUrl)),
      thumbLocalUrl: item.thumbLocalUrl || item.thumbUrl || item.previewUrl,
      previewVideoUrl: item.previewVideoUrl || null,
      savedAt: Date.now()
    };
    const list = readWebLibrary();
    list.unshift(entry);
    writeWebLibrary(list);
    _library = list;
    _libraryBytes = list.reduce((sum, x) => sum + (Number(x.sizeBytes) || 0), 0);
    updateLibraryBadge();
    emitLibraryChanged();
    return entry;
  }

  async function deleteLibraryItem(id) {
    const api = getElectronAPI();
    if (api && typeof api.deleteBackgroundLibraryItem === 'function') {
      const res = await api.deleteBackgroundLibraryItem(id);
      _library = Array.isArray(res?.items) ? res.items : [];
      _libraryBytes = Number(res?.totalBytes) || 0;
    } else {
      const list = readWebLibrary().filter((item) => item.id !== id && item.sourceId !== id);
      writeWebLibrary(list);
      _library = list;
      _libraryBytes = list.reduce((sum, x) => sum + (Number(x.sizeBytes) || 0), 0);
    }
    updateLibraryBadge();
    emitLibraryChanged();
    if (_isOpen) renderContent();
  }

  async function toggleFavoriteItem(id) {
    const api = getElectronAPI();
    if (api && typeof api.toggleBackgroundLibraryFavorite === 'function') {
      await api.toggleBackgroundLibraryFavorite(id);
      await refreshLibrary();
    } else {
      const list = readWebLibrary();
      const found = list.find((item) => item.id === id);
      if (found) found.favorite = !found.favorite;
      writeWebLibrary(list);
      _library = list;
    }
    emitLibraryChanged();
    if (_isOpen && _view === 'library') renderContent();
  }

  function emitLibraryChanged() {
    if (typeof root.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
    try {
      root.dispatchEvent(new CustomEvent('gp:bg-library-changed', { detail: { items: _library, totalBytes: _libraryBytes } }));
    } catch (_) {}
  }

  function emitBackgroundChanged(target, bgRef, isVideo) {
    if (typeof root.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
    try {
      root.dispatchEvent(new CustomEvent('gp:background-changed', { detail: { target, bgRef, isVideo } }));
    } catch (_) {}
  }

  function activateCustomThemeMode() {
    if (typeof localStorage !== 'undefined') localStorage.setItem('gp_theme', 'custom');
    if (GP.Theme?.applyTheme) GP.Theme.applyTheme('custom');
  }

  async function applyBackgroundItem(item, target = 'main', { extractPalette = false, openCropAfter = false } = {}) {
    if (!item) return null;
    try {
      const saveMsg = target === 'mini'
        ? 'Сохраняем фон для мини-плеера...'
        : target === 'capsule'
          ? 'Сохраняем фон для Капсулы...'
          : 'Сохраняем фон в локальную библиотеку...';
      showToast(saveMsg, 'info');
      const saved = await saveItemToLibrary(item, target);
      if (!saved) throw new Error('Не удалось сохранить файл');
      const bgRef = saved.localUrl || item.downloadUrl || item.previewUrl;
      const isVideo = (target === 'mini' || target === 'capsule') ? false : Boolean(saved.isVideo);

      if (target === 'mini') {
        if (typeof localStorage !== 'undefined') localStorage.setItem('gp_mini_bg_image', bgRef);
        GP.Theme?.applyMiniBackgroundImage?.(bgRef);
        const stored = GP.Theme?.getStoredCustomTheme?.() || {};
        activateCustomThemeMode();
        GP.Theme?.commitCustomTheme?.({ ...stored, miniBgMode: 'custom' }, { persist: true });
        emitBackgroundChanged('mini', bgRef, false);
        showToast('Фон мини-плеера применён!', 'success', 'Мини-плеер');
      } else if (target === 'capsule') {
        if (typeof localStorage !== 'undefined') localStorage.setItem('gp_capsule_bg_image', bgRef);
        GP.Theme?.applyCapsuleBackgroundImage?.(bgRef);
        const stored = GP.Theme?.getStoredCustomTheme?.() || {};
        GP.Theme?.commitCustomTheme?.({ ...stored, capsuleSurface: 'custom' }, { persist: true });
        emitBackgroundChanged('capsule', bgRef, false);
        showToast('Фон Капсулы применён!', 'success', 'Динамическая капсула');
      } else {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('gp_bg_image', bgRef);
          localStorage.setItem('gp_bg_is_video', String(isVideo));
          const op = Number(localStorage.getItem('gp_bg_image_opacity') || 0);
          if (!op || op <= 0) {
            localStorage.setItem('gp_bg_image_opacity', '68');
            document.documentElement?.style?.setProperty('--bg-image-opacity', '0.68');
          }
        }
        activateCustomThemeMode();
        GP.Theme?.applyBackgroundImage?.(bgRef, isVideo);
        emitBackgroundChanged('main', bgRef, isVideo);

        if (extractPalette && !isVideo && GP.Theme?.extractPaletteFromImage) {
          const palette = await GP.Theme.extractPaletteFromImage(bgRef);
          if (palette) {
            const stored = GP.Theme?.getStoredCustomTheme?.() || {};
            GP.Theme?.commitCustomTheme?.({ ...stored, ...palette }, { persist: true });
            showToast('Фон и авто-палитра применены!', 'success', 'Visual Studio');
          } else {
            showToast('Фон применён (палитру не удалось извлечь из-за CORS)', 'warning', 'Visual Studio');
          }
        } else {
          showToast('Фон плеера установлен!', 'success', 'Visual Studio');
        }
      }

      if (openCropAfter) {
        close();
        if (typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          const cropTarget = target === 'capsule' ? 'main' : target;
          root.dispatchEvent(new CustomEvent('gp:open-bg-crop', { detail: { target: cropTarget, imageUrl: bgRef, isVideo } }));
        }
      } else {
        renderContent();
      }
      return saved;
    } catch (err) {
      showToast(err?.message || 'Ошибка при загрузке фона', 'error');
      return null;
    }
  }

  // ── DOM Construction & Rendering ─────────────────────────────────────────
  function ensureMounted() {
    if (_mounted || typeof document === 'undefined') return;
    _mounted = true;

    const overlay = document.createElement('div');
    overlay.id = 'bg-gallery-overlay';
    overlay.className = 'bg-gallery-overlay hidden';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Галерея фонов и GIF');

    overlay.innerHTML = `
      <div class="bg-gallery-shell">
        <div class="bg-gallery-header">
          <div class="bg-gallery-title-group">
            <h2 class="bg-gallery-title">Галерея фонов</h2>
            <span id="bg-gallery-target-chip" class="bg-gallery-target-chip">Для плеера</span>
          </div>
          <div class="bg-gallery-nav-tabs" role="tablist">
            <button type="button" class="bg-gallery-tab active" data-gallery-view="explore" role="tab" aria-selected="true">Обзор</button>
            <button type="button" class="bg-gallery-tab" data-gallery-view="library" role="tab" aria-selected="false">
              <span>Моя библиотека</span>
              <span id="bg-gallery-lib-count" class="bg-gallery-tab-badge">0</span>
            </button>
          </div>
          <button type="button" id="bg-gallery-close-btn" class="bg-gallery-close-btn" title="Закрыть (Esc)" aria-label="Закрыть галерею">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
        </div>

        <div id="bg-gallery-explore-controls" class="bg-gallery-controls">
          <div class="bg-gallery-search-line">
            <div class="bg-gallery-search-box">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>
              <input type="text" id="bg-gallery-search-input" placeholder="Поиск на русском или английском: человек-паук, годжо, киберпанк, jdm..." autocomplete="off">
              <button type="button" id="bg-gallery-search-clear" class="bg-gallery-clear-x hidden" aria-label="Очистить поиск">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 6 12 12M18 6 6 18"/></svg>
              </button>
            </div>
            <button type="button" id="bg-gallery-search-btn" class="bg-gallery-btn primary">Найти</button>
            <div class="bg-gallery-type-seg" role="group" aria-label="Тип контента">
              ${TYPES.map(t => `<button type="button" class="bg-gallery-type-btn${t.id === 'all' ? ' active' : ''}" data-bg-type="${t.id}">${escapeHTML(t.label)}</button>`).join('')}
            </div>
          </div>

          <div id="bg-gallery-quick-bar" class="bg-gallery-quick-bar"></div>

          <div class="bg-gallery-filter-line">
            <div class="bg-gallery-cats" role="group" aria-label="Категории">
              ${CATEGORIES.map(c => `<button type="button" class="bg-gallery-cat-chip${c.id === 'trending' ? ' active' : ''}" data-bg-cat="${c.id}">${escapeHTML(c.label)}</button>`).join('')}
            </div>
            <div class="bg-gallery-meta-toggles">
              <span id="bg-gallery-source-status" class="bg-gallery-disk-pill hidden"></span>
              <button type="button" id="bg-gallery-orient-btn" class="bg-gallery-mini-toggle" title="Формат / ориентация">Все форматы</button>
              <button type="button" id="bg-gallery-sort-btn" class="bg-gallery-mini-toggle" title="Сортировка">Популярное</button>
              <button type="button" id="bg-gallery-eco-btn" class="bg-gallery-mini-toggle active" title="Статичные превью в сетке, анимация только при наведении">Эконом-режим</button>
            </div>
          </div>
        </div>

        <div id="bg-gallery-lib-controls" class="bg-gallery-controls hidden">
          <div class="bg-gallery-filter-line">
            <div class="bg-gallery-cats">
              ${[
                { id: 'all', label: 'Все' },
                { id: 'wallpaper', label: 'Обои' },
                { id: 'gif', label: 'GIF' },
                { id: 'video', label: 'Видео' },
                { id: 'favorite', label: 'Избранное' }
              ].map(f => `<button type="button" class="bg-gallery-lib-chip${f.id === 'all' ? ' active' : ''}" data-lib-filter="${f.id}">${escapeHTML(f.label)}</button>`).join('')}
            </div>
            <span id="bg-gallery-disk-usage" class="bg-gallery-disk-pill">0 МБ</span>
          </div>
        </div>

        <div id="bg-gallery-scroll" class="bg-gallery-scroll">
          <div id="bg-gallery-grid" class="bg-gallery-masonry"></div>
          <div id="bg-gallery-footer" class="bg-gallery-footer"></div>
        </div>

        <div id="bg-gallery-lightbox" class="bg-gallery-lightbox hidden" role="dialog" aria-label="Предпросмотр фона"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    bindOverlayEvents(overlay);
  }

  function renderQuickBar() {
    const bar = document.getElementById('bg-gallery-quick-bar');
    if (!bar) return;

    const history = readSearchHistory();
    const parts = [];

    if (_query && _translatedQuery && _translatedQuery.toLowerCase() !== _query.toLowerCase()) {
      parts.push(`<span class="bg-gallery-translate-pill" id="bg-gallery-translate-pill">Поиск в мировых базах: «${escapeHTML(_query)}» → ${escapeHTML(_translatedQuery)}</span>`);
    }

    if (history.length > 0 && !_query) {
      parts.push(`<span class="bg-gallery-quick-label">Недавние:</span>`);
      history.forEach((h) => {
        parts.push(`<button type="button" class="bg-gallery-quick-chip is-history" data-quick-query="${escapeHTML(h)}">${escapeHTML(h)}</button>`);
      });
      parts.push(`<button type="button" class="bg-gallery-quick-clear" id="bg-gallery-clear-history" title="Очистить историю">Очистить</button>`);
    } else if (!_query) {
      parts.push(`<span class="bg-gallery-quick-label">Популярное:</span>`);
      POPULAR_CHIPS.forEach((q) => {
        parts.push(`<button type="button" class="bg-gallery-quick-chip" data-quick-query="${escapeHTML(q)}">${escapeHTML(q)}</button>`);
      });
    }

    bar.innerHTML = parts.join('');
    bar.classList.toggle('hidden', parts.length === 0);

    bar.querySelectorAll('[data-quick-query]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quickQuery || '';
        const inp = document.getElementById('bg-gallery-search-input');
        const clearX = document.getElementById('bg-gallery-search-clear');
        if (inp) inp.value = q;
        if (clearX) clearX.classList.toggle('hidden', !q);
        _query = q;
        pushSearchHistory(q);
        updateHeaderUI();
        runSearch(true);
      });
    });

    bar.querySelector('#bg-gallery-clear-history')?.addEventListener('click', () => {
      clearSearchHistory();
      renderQuickBar();
    });
  }

  function updateHeaderUI() {
    const overlay = document.getElementById('bg-gallery-overlay');
    if (!overlay) return;

    const chip = document.getElementById('bg-gallery-target-chip');
    if (chip) {
      chip.textContent = _target === 'mini'
        ? 'Для мини-плеера (370×110)'
        : _target === 'capsule'
          ? 'Для Капсулы (Dynamic Drop)'
          : 'Для основного плеера';
    }

    overlay.querySelectorAll('.bg-gallery-tab').forEach(btn => {
      const active = btn.dataset.galleryView === _view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.getElementById('bg-gallery-explore-controls')?.classList.toggle('hidden', _view !== 'explore');
    document.getElementById('bg-gallery-lib-controls')?.classList.toggle('hidden', _view !== 'library');

    overlay.querySelectorAll('.bg-gallery-type-btn').forEach(b => b.classList.toggle('active', b.dataset.bgType === _type));
    overlay.querySelectorAll('.bg-gallery-cat-chip').forEach(b => b.classList.toggle('active', b.dataset.bgCat === _category));
    overlay.querySelectorAll('.bg-gallery-lib-chip').forEach(b => b.classList.toggle('active', b.dataset.libFilter === _libFilter));

    const orientBtn = document.getElementById('bg-gallery-orient-btn');
    if (orientBtn) {
      const curOrient = ORIENTATIONS.find(o => o.id === _orientation) || ORIENTATIONS[0];
      orientBtn.textContent = curOrient.label;
      orientBtn.classList.toggle('active', _orientation !== 'all');
    }

    const sortBtn = document.getElementById('bg-gallery-sort-btn');
    if (sortBtn) sortBtn.textContent = _sort === 'new' ? 'Новое' : 'Популярное';

    const ecoBtn = document.getElementById('bg-gallery-eco-btn');
    if (ecoBtn) ecoBtn.classList.toggle('active', _ecoMode);

    renderQuickBar();
    updateSourceStatusPill();
    updateLibraryBadge();
  }

  function updateSourceStatusPill() {
    const el = document.getElementById('bg-gallery-source-status');
    if (!el) return;
    if (_view !== 'explore' || !_items.length) {
      el.classList.add('hidden');
      return;
    }
    const provLabel = _providers.length ? ` • ${_providers.slice(0, 4).join(' · ')}${_providers.length > 4 ? ' +' : ''}` : '';
    el.textContent = `${_items.length} шт.${provLabel}`;
    el.title = _providers.length ? `Источники: ${_providers.join(', ')}` : '';
    el.classList.remove('hidden');
  }

  function updateLibraryBadge() {
    const badge = document.getElementById('bg-gallery-lib-count');
    if (badge) badge.textContent = String(_library.length);
    const usage = document.getElementById('bg-gallery-disk-usage');
    if (usage) usage.textContent = `${_library.length} шт. • ${formatBytes(_libraryBytes)}`;
  }

  function getColumnCount() {
    const grid = document.getElementById('bg-gallery-grid');
    const w = grid?.clientWidth || root.innerWidth || 980;
    if (w >= 960) return 4;
    if (w >= 680) return 3;
    return 2;
  }

  function renderCardHTML(item, isLibView = false) {
    const saved = isLibView || isItemSaved(item.id);
    const w = Number(item.width) || 16;
    const h = Number(item.height) || 10;
    const aspect = Math.max(0.62, Math.min(1.45, h / Math.max(1, w)));
    const padPct = Math.round(aspect * 100);
    const mainActive = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_bg_image')) === item.localUrl && Boolean(item.localUrl);
    const miniActive = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_mini_bg_image')) === item.localUrl && Boolean(item.localUrl);
    const capActive = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_capsule_bg_image')) === item.localUrl && Boolean(item.localUrl);

    const staticThumb = item.thumbLocalUrl || item.thumbUrl || item.previewUrl || '';
    const liveHover = (!_ecoMode && item.mediaType === 'gif' && item.hoverUrl) ? item.hoverUrl : staticThumb;
    const typeLabel = item.mediaType === 'video' ? 'LIVE' : (item.mediaType === 'gif' ? 'GIF' : ((item.width >= 2560) ? '4K' : 'HD'));
    const applyLabel = _target === 'mini' ? 'В мини' : (_target === 'capsule' ? 'В капсулу' : 'Применить');

    return `
      <article class="bg-gallery-card" data-item-id="${escapeHTML(item.id)}" tabindex="0">
        <div class="bg-gallery-media" style="padding-bottom:${padPct}%;">
          <img src="${escapeHTML(liveHover)}" data-static-src="${escapeHTML(staticThumb)}" data-hover-src="${escapeHTML(item.hoverUrl || '')}" data-fallback-src="${escapeHTML(item.previewUrl || '')}" alt="${escapeHTML(item.title || '')}" loading="lazy" decoding="async">
          <div class="bg-gallery-badges">
            <span class="bg-g-badge type-${escapeHTML(item.mediaType)}">${typeLabel}</span>
            ${saved && !isLibView ? '<span class="bg-g-badge saved">В библиотеке</span>' : ''}
            ${mainActive ? '<span class="bg-g-badge active-bg">Плеер</span>' : ''}
            ${miniActive ? '<span class="bg-g-badge active-bg">Мини</span>' : ''}
            ${capActive ? '<span class="bg-g-badge active-bg">Капсула</span>' : ''}
          </div>
          <div class="bg-gallery-card-hover">
            <div class="bg-gallery-hover-actions">
              ${isLibView ? `
                <button type="button" class="bg-card-action" data-act="fav" title="Избранное" aria-label="Избранное">${item.favorite ? 'Из избранного' : 'В избранное'}</button>
                <button type="button" class="bg-card-action danger" data-act="delete" title="Удалить с диска">Удалить</button>
              ` : `
                <button type="button" class="bg-card-action" data-act="save">${saved ? 'Сохранено' : 'Скачать'}</button>
              `}
              <button type="button" class="bg-card-action primary" data-act="apply">${applyLabel}</button>
            </div>
          </div>
        </div>
        <div class="bg-gallery-card-meta">
          <span class="bg-gallery-card-title">${escapeHTML(item.title || 'Без названия')}</span>
          <span class="bg-gallery-card-sub">${escapeHTML(item.provider || '')}${item.width && item.height ? ` • ${item.width}×${item.height}` : ''}</span>
        </div>
      </article>
    `;
  }

  function attachCardEvents(card, item, isLib = false) {
    const motionOff = document.documentElement?.classList?.contains('gp-motion-off');
    const img = card.querySelector('img');
    if (img) {
      img.addEventListener('error', () => {
        const fb = img.dataset.fallbackSrc;
        if (fb && !img.dataset.triedFallback && img.src !== fb) {
          img.dataset.triedFallback = '1';
          img.src = fb;
        } else {
          card.style.display = 'none';
        }
      });
    }
    if (img && _ecoMode && !motionOff && img.dataset.hoverSrc) {
      card.addEventListener('mouseenter', () => { img.src = img.dataset.hoverSrc; });
      card.addEventListener('mouseleave', () => { img.src = img.dataset.staticSrc; });
    }
    card.addEventListener('click', async (e) => {
      const actBtn = e.target.closest('.bg-card-action');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'save') {
          actBtn.disabled = true;
          actBtn.textContent = '...';
          try {
            await saveItemToLibrary(item, _target);
            showToast('Фон сохранён в вашу библиотеку', 'success');
            renderContent();
          } catch (err) {
            showToast(err?.message || 'Ошибка сохранения', 'error');
            actBtn.disabled = false;
            actBtn.textContent = 'Скачать';
          }
        } else if (act === 'apply') {
          await applyBackgroundItem(item, _target);
        } else if (act === 'fav') {
          await toggleFavoriteItem(item.id);
        } else if (act === 'delete') {
          await deleteLibraryItem(item.id);
          showToast('Удалено из библиотеки', 'info');
        }
        return;
      }
      openLightbox(item);
    });
  }

  function disconnectSentinel() {
    if (_observer) {
      _observer.disconnect();
      _observer = null;
    }
  }

  function renderFooterAndObserver(footer, isLib) {
    disconnectSentinel();
    if (isLib) {
      footer.innerHTML = '';
      return;
    }
    if (_hasMore) {
      footer.innerHTML = `
        <div id="bg-gallery-sentinel" class="bg-gallery-sentinel" aria-hidden="true"></div>
        <button type="button" id="bg-gallery-load-more" class="bg-gallery-btn"${_loading ? ' disabled' : ''}>${_loading ? 'Загружаем ещё фоны...' : 'Загрузить ещё'}</button>
      `;
      footer.querySelector('#bg-gallery-load-more')?.addEventListener('click', () => {
        if (!_loading) runSearch(false);
      });
      const sentinel = footer.querySelector('#bg-gallery-sentinel');
      const scrollRoot = document.getElementById('bg-gallery-scroll');
      if (sentinel && scrollRoot && typeof IntersectionObserver === 'function') {
        _observer = new IntersectionObserver((entries) => {
          if (entries.some(e => e.isIntersecting) && !_loading && _hasMore && _view === 'explore' && _isOpen) {
            runSearch(false);
          }
        }, { root: scrollRoot, rootMargin: '420px 0px' });
        _observer.observe(sentinel);
      }
    } else if (_items.length > 0) {
      footer.innerHTML = '<span class="bg-gallery-footer-note">Показаны все найденные результаты</span>';
    } else {
      footer.innerHTML = '';
    }
  }

  function appendItemsToMasonry(newItems) {
    const grid = document.getElementById('bg-gallery-grid');
    const footer = document.getElementById('bg-gallery-footer');
    if (!grid || !footer || !newItems.length) return;
    const cols = [...grid.querySelectorAll('.bg-gallery-col')];
    if (!cols.length || cols.length !== _colHeights.length) {
      renderContent();
      return;
    }

    newItems.forEach((item) => {
      const w = Number(item?.width) || 16;
      const h = Number(item?.height) || 10;
      const ratio = Math.max(0.56, Math.min(1.55, h / Math.max(1, w)));
      let bestIdx = 0;
      for (let i = 1; i < _colHeights.length; i++) {
        if (_colHeights[i] < _colHeights[bestIdx]) bestIdx = i;
      }
      const holder = document.createElement('div');
      holder.innerHTML = renderCardHTML(item, false).trim();
      const cardEl = holder.firstElementChild;
      if (cardEl) {
        attachCardEvents(cardEl, item, false);
        cols[bestIdx].appendChild(cardEl);
        _colHeights[bestIdx] += ratio + 0.14;
      }
    });

    updateSourceStatusPill();
    renderFooterAndObserver(footer, false);
  }

  function renderContent() {
    const grid = document.getElementById('bg-gallery-grid');
    const footer = document.getElementById('bg-gallery-footer');
    if (!grid || !footer) return;

    const isLib = _view === 'library';
    const list = isLib
      ? _library.filter((item) => {
          if (_libFilter === 'all') return true;
          if (_libFilter === 'favorite') return Boolean(item.favorite);
          return item.mediaType === _libFilter;
        })
      : _items;

    if (!isLib && _loading && list.length === 0) {
      disconnectSentinel();
      const colCount = getColumnCount();
      const ratios = [110, 68, 130, 82, 74, 118, 92, 65];
      grid.className = 'bg-gallery-masonry';
      grid.style.setProperty('--gallery-cols', String(colCount));
      const cols = Array.from({ length: colCount }, () => []);
      ratios.forEach((r, i) => cols[i % colCount].push(`<div class="bg-gallery-skel" style="padding-bottom:${r}%;"></div>`));
      grid.innerHTML = cols.map(c => `<div class="bg-gallery-col">${c.join('')}</div>`).join('');
      footer.innerHTML = '';
      updateSourceStatusPill();
      return;
    }

    if (!isLib && _searchError && list.length === 0) {
      disconnectSentinel();
      grid.className = 'bg-gallery-empty-wrap';
      const needsRelaunch = /No handler registered/i.test(_searchError);
      if (needsRelaunch) {
        grid.innerHTML = `
          <div class="bg-gallery-recovery-card">
            <div class="bg-gallery-recovery-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2v6h-6"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M3 22v-6h6"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/></svg>
            </div>
            <div class="bg-gallery-recovery-title">Нужен перезапуск после обновления</div>
            <div class="bg-gallery-recovery-desc">Приложение обновилось в фоне, но основному процессу нужно перезапуститься для активации новой галереи фонов.</div>
            <div class="bg-gallery-recovery-actions">
              <button type="button" class="bg-gallery-btn primary" id="bg-gallery-relaunch-btn">Перезапустить сейчас</button>
              <button type="button" class="bg-gallery-btn" id="bg-gallery-retry-btn">Повторить</button>
            </div>
          </div>
        `;
        grid.querySelector('#bg-gallery-relaunch-btn')?.addEventListener('click', () => {
          const api = getElectronAPI();
          if (api && typeof api.relaunchApp === 'function') api.relaunchApp();
          else showToast('Перезапустите GlassPlayer вручную', 'info');
        });
      } else {
        grid.innerHTML = `<div class="bg-gallery-empty"><span>Не удалось загрузить онлайн-каталог: ${escapeHTML(_searchError)}</span><button type="button" class="bg-gallery-btn primary" id="bg-gallery-retry-btn">Повторить</button></div>`;
      }
      grid.querySelector('#bg-gallery-retry-btn')?.addEventListener('click', () => runSearch(true));
      footer.innerHTML = '';
      updateSourceStatusPill();
      return;
    }

    if (!list.length) {
      disconnectSentinel();
      grid.className = 'bg-gallery-empty-wrap';
      grid.innerHTML = isLib
        ? `<div class="bg-gallery-empty"><span>В этом разделе пока нет сохранённых фонов.</span><button type="button" class="bg-gallery-btn primary" id="bg-gallery-goto-explore">Открыть обзор</button></div>`
        : `<div class="bg-gallery-empty"><span>По вашему запросу ничего не найдено. Попробуйте другую категорию или короткий запрос.</span><button type="button" class="bg-gallery-btn" id="bg-gallery-reset-filters">Сбросить фильтры</button></div>`;
      grid.querySelector('#bg-gallery-goto-explore')?.addEventListener('click', () => switchView('explore'));
      grid.querySelector('#bg-gallery-reset-filters')?.addEventListener('click', () => {
        _query = '';
        _category = 'trending';
        _type = 'all';
        const inp = document.getElementById('bg-gallery-search-input');
        if (inp) inp.value = '';
        updateHeaderUI();
        runSearch(true);
      });
      footer.innerHTML = '';
      updateSourceStatusPill();
      return;
    }

    const colCount = getColumnCount();
    const columns = distributeIntoMasonry(list, colCount);
    _colHeights = columns.map(col => col.reduce((sum, item) => {
      const w = Number(item?.width) || 16;
      const h = Number(item?.height) || 10;
      return sum + Math.max(0.56, Math.min(1.55, h / Math.max(1, w))) + 0.14;
    }, 0));

    grid.className = 'bg-gallery-masonry';
    grid.style.setProperty('--gallery-cols', String(colCount));
    grid.innerHTML = columns.map(col => `<div class="bg-gallery-col">${col.map(it => renderCardHTML(it, isLib)).join('')}</div>`).join('');

    grid.querySelectorAll('.bg-gallery-card').forEach(card => {
      const id = card.dataset.itemId;
      const item = list.find(x => String(x.id) === String(id));
      if (item) attachCardEvents(card, item, isLib);
    });

    updateSourceStatusPill();
    renderFooterAndObserver(footer, isLib);
  }

  function openLightbox(item) {
    _lightboxItem = item;
    const box = document.getElementById('bg-gallery-lightbox');
    if (!box) return;
    const saved = isItemSaved(item.id);
    const isVideo = Boolean(item.previewVideoUrl || item.isVideoMain || item.isVideo);
    const lbFallback = item.thumbLocalUrl || item.thumbUrl || '';
    const lbPrimary = item.localUrl || item.previewUrl || lbFallback;
    const mediaHtml = isVideo
      ? `<video class="bg-lb-media" src="${escapeHTML(item.localUrl || item.previewVideoUrl || item.downloadUrl)}" poster="${escapeHTML(lbFallback)}" autoplay loop muted playsinline></video>`
      : `<img class="bg-lb-media" src="${escapeHTML(lbPrimary)}" data-fallback-src="${escapeHTML(lbFallback)}" alt="${escapeHTML(item.title || '')}" onerror="if(this.dataset.fallbackSrc&&!this.dataset.triedFallback&&this.src!==this.dataset.fallbackSrc){this.dataset.triedFallback='1';this.src=this.dataset.fallbackSrc;}">`;

    box.innerHTML = `
      <div class="bg-gallery-lightbox-card">
        <button type="button" id="bg-lb-close" class="bg-gallery-close-btn bg-lb-close" aria-label="Закрыть предпросмотр">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
        <div class="bg-lb-stage">${mediaHtml}</div>
        <div class="bg-lb-bar">
          <div class="bg-lb-meta">
            <div class="bg-lb-title">${escapeHTML(item.title || 'Без названия')}</div>
            <div class="bg-lb-sub">${escapeHTML(item.provider || '')}${item.width && item.height ? ` • ${item.width}×${item.height}` : ''} • ${escapeHTML((item.mediaType || 'wallpaper').toUpperCase())}</div>
          </div>
          <div class="bg-lb-actions">
            <button type="button" id="bg-lb-save" class="bg-gallery-btn"${saved ? ' disabled' : ''}>${saved ? 'В библиотеке' : 'Скачать'}</button>
            <button type="button" id="bg-lb-crop" class="bg-gallery-btn">Кадрировать</button>
            <button type="button" id="bg-lb-palette" class="bg-gallery-btn">Фон + палитра</button>
            <button type="button" id="bg-lb-capsule" class="bg-gallery-btn">В Капсулу</button>
            <button type="button" id="bg-lb-mini" class="bg-gallery-btn">В мини-плеер</button>
            <button type="button" id="bg-lb-main" class="bg-gallery-btn primary">На фон плеера</button>
          </div>
        </div>
      </div>
    `;
    box.classList.remove('hidden');

    const lbImg = box.querySelector('img.bg-lb-media');
    if (lbImg) {
      const applyLbFallback = () => {
        const fb = lbImg.dataset.fallbackSrc;
        if (fb && !lbImg.dataset.triedFallback && lbImg.src !== fb) {
          lbImg.dataset.triedFallback = '1';
          lbImg.src = fb;
        }
      };
      lbImg.addEventListener('error', applyLbFallback);
      if (lbImg.complete && lbImg.naturalWidth === 0) applyLbFallback();
    }

    box.querySelector('#bg-lb-close')?.addEventListener('click', closeLightbox);
    box.addEventListener('click', (e) => { if (e.target === box) closeLightbox(); });
    box.querySelector('#bg-lb-save')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = '...';
      try {
        await saveItemToLibrary(item, _target);
        e.currentTarget.textContent = 'В библиотеке';
        showToast('Сохранено в вашу библиотеку', 'success');
      } catch (err) {
        e.currentTarget.disabled = false;
        e.currentTarget.textContent = 'Скачать';
        showToast(err?.message || 'Ошибка сохранения', 'error');
      }
    });
    box.querySelector('#bg-lb-main')?.addEventListener('click', async () => {
      await applyBackgroundItem(item, 'main');
      closeLightbox();
    });
    box.querySelector('#bg-lb-mini')?.addEventListener('click', async () => {
      await applyBackgroundItem(item, 'mini');
      closeLightbox();
    });
    box.querySelector('#bg-lb-capsule')?.addEventListener('click', async () => {
      await applyBackgroundItem(item, 'capsule');
      closeLightbox();
    });
    box.querySelector('#bg-lb-palette')?.addEventListener('click', async () => {
      await applyBackgroundItem(item, 'main', { extractPalette: true });
      closeLightbox();
    });
    box.querySelector('#bg-lb-crop')?.addEventListener('click', async () => {
      closeLightbox();
      await applyBackgroundItem(item, _target, { openCropAfter: true });
    });
  }

  function closeLightbox() {
    const box = document.getElementById('bg-gallery-lightbox');
    if (!box) return;
    const vid = box.querySelector('video');
    if (vid) { vid.pause(); vid.removeAttribute('src'); vid.load(); }
    box.classList.add('hidden');
    box.innerHTML = '';
    _lightboxItem = null;
  }

  async function runSearch(reset = true) {
    const reqId = ++_searchReqId;
    if (reset) {
      _page = 1;
      _items = [];
      _providers = [];
      _searchError = null;
      _loading = true;
      renderContent();
    } else {
      _page += 1;
      _loading = true;
      const footer = document.getElementById('bg-gallery-footer');
      if (footer) renderFooterAndObserver(footer, false);
    }

    try {
      const res = await fetchSearchResults({ query: _query, category: _category, type: _type, orientation: _orientation, sort: _sort, page: _page });
      if (reqId !== _searchReqId) return;
      const incoming = Array.isArray(res?.items) ? res.items : [];
      const incProv = Array.isArray(res?.providers) ? res.providers : [...new Set(incoming.map(x => x.provider).filter(Boolean))];
      _hasMore = Boolean(res?.hasMore);
      _translatedQuery = String(res?.translatedQuery || '');
      _searchError = null;

      if (reset) {
        _items = incoming;
        _providers = incProv;
        _loading = false;
        renderQuickBar();
        renderContent();
      } else {
        const seen = new Set(_items.map(x => x.id));
        const fresh = [];
        incoming.forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); _items.push(x); fresh.push(x); } });
        _providers = [...new Set([..._providers, ...incProv])];
        _loading = false;
        if (fresh.length > 0) appendItemsToMasonry(fresh);
        else {
          const footer = document.getElementById('bg-gallery-footer');
          if (footer) renderFooterAndObserver(footer, false);
        }
      }
    } catch (err) {
      if (reqId !== _searchReqId) return;
      _loading = false;
      const isElectron = Boolean(getElectronAPI()?.searchBackgroundGallery);
      if (reset) {
        if (isElectron) {
          _items = [];
          _searchError = err?.message || 'Проверьте соединение с интернетом';
        } else {
          _items = filterWebStarterItems({ query: _query, category: _category, type: _type });
        }
        renderContent();
      } else {
        const footer = document.getElementById('bg-gallery-footer');
        if (footer) renderFooterAndObserver(footer, false);
      }
    }
  }

  function switchView(nextView) {
    if (nextView !== 'explore' && nextView !== 'library') return;
    _view = nextView;
    updateHeaderUI();
    renderContent();
  }

  function bindOverlayEvents(overlay) {
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.getElementById('bg-gallery-close-btn')?.addEventListener('click', close);

    overlay.querySelectorAll('.bg-gallery-tab').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.galleryView));
    });

    const input = document.getElementById('bg-gallery-search-input');
    const clearX = document.getElementById('bg-gallery-search-clear');
    const doSearch = () => {
      _query = (input?.value || '').trim();
      _translatedQuery = '';
      if (_query) pushSearchHistory(_query);
      if (clearX) clearX.classList.toggle('hidden', !_query);
      renderQuickBar();
      runSearch(true);
    };
    document.getElementById('bg-gallery-search-btn')?.addEventListener('click', doSearch);
    input?.addEventListener('input', () => clearX?.classList.toggle('hidden', !input.value.trim()));
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
    clearX?.addEventListener('click', () => {
      if (input) input.value = '';
      clearX.classList.add('hidden');
      _query = '';
      _translatedQuery = '';
      renderQuickBar();
      runSearch(true);
    });

    overlay.querySelectorAll('.bg-gallery-type-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        _type = btn.dataset.bgType;
        updateHeaderUI();
        runSearch(true);
      });
    });
    overlay.querySelectorAll('.bg-gallery-cat-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        _category = btn.dataset.bgCat;
        _query = '';
        if (input) input.value = '';
        clearX?.classList.add('hidden');
        updateHeaderUI();
        runSearch(true);
      });
    });
    overlay.querySelectorAll('.bg-gallery-lib-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        _libFilter = btn.dataset.libFilter;
        updateHeaderUI();
        renderContent();
      });
    });

    document.getElementById('bg-gallery-orient-btn')?.addEventListener('click', () => {
      const idx = ORIENTATIONS.findIndex(o => o.id === _orientation);
      _orientation = ORIENTATIONS[(idx + 1) % ORIENTATIONS.length].id;
      updateHeaderUI();
      runSearch(true);
    });
    document.getElementById('bg-gallery-sort-btn')?.addEventListener('click', () => {
      _sort = _sort === 'popular' ? 'new' : 'popular';
      updateHeaderUI();
      runSearch(true);
    });
    document.getElementById('bg-gallery-eco-btn')?.addEventListener('click', () => {
      _ecoMode = !_ecoMode;
      updateHeaderUI();
      renderContent();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !_isOpen) return;
      if (_lightboxItem) closeLightbox();
      else close();
    });

    root.addEventListener('resize', () => {
      if (_isOpen) renderContent();
    });
  }

  async function open(options = {}) {
    if (typeof document === 'undefined') return;
    ensureMounted();
    _target = options.target === 'mini' ? 'mini' : (options.target === 'capsule' ? 'capsule' : 'main');
    _view = options.view === 'library' ? 'library' : 'explore';
    if (options.type && ['all', 'gif', 'wallpaper', 'video'].includes(options.type)) _type = options.type;
    if (options.category && CATEGORIES.some(c => c.id === options.category)) _category = options.category;

    const overlay = document.getElementById('bg-gallery-overlay');
    if (!overlay) return;
    _isOpen = true;
    overlay.classList.remove('hidden');
    requestAnimationFrame(() => overlay.classList.add('is-open'));

    await refreshLibrary();
    updateHeaderUI();
    if (_view === 'explore' && !_items.length) {
      runSearch(true);
    } else {
      renderContent();
    }
  }

  function close() {
    if (!_isOpen) return;
    closeLightbox();
    _isOpen = false;
    const overlay = document.getElementById('bg-gallery-overlay');
    if (!overlay) return;
    overlay.classList.remove('is-open');
    setTimeout(() => {
      if (!_isOpen) overlay.classList.add('hidden');
    }, 240);
  }

  GP.BackgroundGallery = {
    open,
    close,
    isOpen: () => _isOpen,
    getLibrary: () => _library,
    refreshLibrary,
    applyBackgroundItem,
    saveItemToLibrary,
    deleteLibraryItem,
    toggleFavoriteItem,
    translateQuery,
    filterByOrientation: filterByOrientationClient,
    isSafeTags,
    distributeIntoMasonry,
    fetchSearchResults,
    CATEGORIES,
    TYPES,
    ORIENTATIONS,
    POPULAR_CHIPS,
    WEB_STARTER_ITEMS
  };

})(typeof window !== 'undefined' ? window : global);
