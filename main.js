const DISCORD_CLIENT_ID = "1525029080615882772";
const { app, BrowserWindow, ipcMain, session, net: electronNet, screen, Tray, Menu, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const tls = require('tls');
const { Duplex } = require('stream');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');

// --- Instant Hot-Update Bootstrap ---
// If a verified hot-update bundle with a strictly newer version than the built-in app.asar
// exists in userData/hot-update, delegate execution to hot-update/main.js.
// If the built-in app.asar is equal or newer (e.g. after a fresh .exe install), remove stale hot-update.
if (!global.__GP_HOT_BOOTSTRAPPED) {
  try {
    const parseVer = (v) => String(v || '').replace(/^[^\d]*/, '').split('.').map(n => parseInt(n, 10) || 0);
    const isStrictlyNewer = (remoteV, localV) => {
      const [rMaj = 0, rMin = 0, rPat = 0] = parseVer(remoteV);
      const [lMaj = 0, lMin = 0, lPat = 0] = parseVer(localV);
      if (rMaj !== lMaj) return rMaj > lMaj;
      if (rMin !== lMin) return rMin > lMin;
      return rPat > lPat;
    };
    const hotDir = path.join(app.getPath('userData'), 'hot-update');
    const hotPkgPath = path.join(hotDir, 'package.json');
    const hotMainPath = path.join(hotDir, 'main.js');
    const hotIndexPath = path.join(hotDir, 'index.html');
    if (fs.existsSync(hotPkgPath) && fs.existsSync(hotMainPath) && fs.existsSync(hotIndexPath)) {
      const hotPkg = JSON.parse(fs.readFileSync(hotPkgPath, 'utf8'));
      if (hotPkg.version && isStrictlyNewer(hotPkg.version, app.getVersion())) {
        global.__GP_HOT_BOOTSTRAPPED = hotPkg.version;
        global.__GP_HOT_DIR = hotDir;
        const Module = require('module');
        const asarNodeModules = path.join(__dirname, 'node_modules');
        if (!Module.globalPaths.includes(asarNodeModules)) {
          Module.globalPaths.push(asarNodeModules);
        }
        const sep = process.platform === 'win32' ? ';' : ':';
        const curNodePath = process.env.NODE_PATH || '';
        if (!curNodePath.split(sep).includes(asarNodeModules)) {
          process.env.NODE_PATH = curNodePath ? `${asarNodeModules}${sep}${curNodePath}` : asarNodeModules;
          if (typeof Module._initPaths === 'function') Module._initPaths();
        }
        console.log(`[HotUpdate] Bootstrapping v${hotPkg.version} from ${hotDir}`);
        require(hotMainPath);
        return;
      } else {
        fs.rmSync(hotDir, { recursive: true, force: true });
      }
    }
  } catch (bootErr) {
    global.__GP_HOT_BOOTSTRAPPED = null;
    global.__GP_HOT_DIR = null;
    console.error('[HotUpdate] Bootstrap error, falling back to built-in app.asar:', bootErr);
  }
}

function safeRequireFromAsar(moduleName) {
  try { return require(moduleName); } catch (_) {}
  try {
    if (require.main && typeof require.main.require === 'function') {
      return require.main.require(moduleName);
    }
  } catch (_) {}
  try {
    const Module = require('module');
    const candidates = [
      require.main && require.main.filename,
      process.resourcesPath ? path.join(process.resourcesPath, 'app.asar', 'package.json') : null,
      path.join(__dirname, 'package.json')
    ].filter(Boolean);
    for (const anchor of candidates) {
      try {
        return Module.createRequire(anchor)(moduleName);
      } catch (_) {}
    }
  } catch (_) {}
  return null;
}

const DiscordRPC = safeRequireFromAsar('discord-rpc');

// Set Windows AppUserModelId so taskbar & notifications group properly as GlassPlayer
if (process.platform === 'win32') {
  app.setAppUserModelId('com.glassplayer.app');
}

// Discord RPC configuration
let rpcConnected = false;
let rpcClient = null;
let mainWindow = null;
let ipcHandlersRegistered = false;
const windowStates = new WeakMap();
const NORMAL_MINIMUM_SIZE = [950, 650];

function getEventWindow(event) {
  if (!event?.sender || event.sender.isDestroyed()) return null;
  const window = BrowserWindow.fromWebContents(event.sender);
  return window && !window.isDestroyed() ? window : null;
}

function sendToWindow(window, channel, ...args) {
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return;
  window.webContents.send(channel, ...args);
}

function getPrimaryWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  return BrowserWindow.getAllWindows().find(window => !window.isDestroyed()) || null;
}

function sendToPrimaryWindow(channel, ...args) {
  sendToWindow(getPrimaryWindow(), channel, ...args);
}

// ── Track Share Links: glassplayer:// protocol ─────────────────────────────
const SHARE_PROTOCOL = 'glassplayer';
const SHARE_LINK_MAX_LENGTH = 4096;
let pendingShareLink = null;

function extractShareLink(argv) {
  if (!Array.isArray(argv)) return null;
  const link = argv.find(arg => typeof arg === 'string' && arg.toLowerCase().startsWith(`${SHARE_PROTOCOL}://`));
  return link && link.length <= SHARE_LINK_MAX_LENGTH ? link : null;
}

function registerShareProtocol() {
  try {
    if (process.defaultApp && process.argv.length >= 2) {
      // Dev mode (`electron .`): register electron.exe + app path so links still open this project.
      app.setAsDefaultProtocolClient(SHARE_PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
    } else {
      app.setAsDefaultProtocolClient(SHARE_PROTOCOL);
    }
  } catch (err) {
    console.warn('[Share Links] Failed to register protocol:', err.message);
  }
}

function focusPrimaryWindow() {
  const window = getPrimaryWindow();
  if (!window) return;
  if (window.isMinimized()) window.restore();
  if (!window.isVisible()) window.show();
  window.focus();
}

function deliverShareLink(link) {
  if (!link) return;
  const window = getPrimaryWindow();
  if (window && !window.webContents.isDestroyed() && !window.webContents.isLoading()) {
    sendToWindow(window, 'open-share-link', link);
    focusPrimaryWindow();
  } else {
    // Renderer not ready yet — it will pull this via 'consume-pending-share-link'.
    pendingShareLink = link;
  }
}

pendingShareLink = extractShareLink(process.argv);

// Only one GlassPlayer instance: a clicked link must open in the already running player.
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (event, argv) => {
    focusPrimaryWindow();
    deliverShareLink(extractShareLink(argv));
  });
}

// macOS delivers protocol links via 'open-url' instead of argv.
app.on('open-url', (event, link) => {
  event.preventDefault();
  if (typeof link === 'string' && link.length <= SHARE_LINK_MAX_LENGTH) deliverShareLink(link);
});

ipcMain.handle('consume-pending-share-link', () => {
  const link = pendingShareLink;
  pendingShareLink = null;
  return link;
});

function initDiscordRPC() {
  if (!DiscordRPC) {
    console.warn('[Discord RPC] Module unavailable in current runtime, skipping.');
    return;
  }
  const isValidId = DISCORD_CLIENT_ID && /^\d+$/.test(DISCORD_CLIENT_ID) && DISCORD_CLIENT_ID !== "ЗАМЕНИ_МЕНЯ";
  if (!isValidId) {
    console.log('[Discord RPC] Client ID is invalid or not configured ("ЗАМЕНИ_МЕНЯ"). Skipping Rich Presence initialization.');
    return;
  }

  try {
    DiscordRPC.register(DISCORD_CLIENT_ID);
    rpcClient = new DiscordRPC.Client({ transport: 'ipc' });
    
    rpcClient.on('ready', () => {
      rpcConnected = true;
      console.log('[Discord RPC] Rich Presence client is connected and ready.');
    });

    rpcClient.on('error', (err) => {
      console.error('[Discord RPC] Client error:', err);
      rpcConnected = false;
    });

    rpcClient.login({ clientId: DISCORD_CLIENT_ID }).catch(err => {
      console.warn('[Discord RPC] Failed to login (Discord might not be running):', err.message);
      rpcConnected = false;
    });
  } catch (err) {
    console.error('[Discord RPC] Failed to initialize:', err);
  }
}

// ── Mini-player: pinned above all OS windows ───────────────────────────────
function enforceMiniPlayerOnTop(window) {
  if (!window || window.isDestroyed()) return;
  try {
    // 'screen-saver' is the highest z-order level — stays above taskbar & other topmost windows.
    window.setAlwaysOnTop(true, 'screen-saver', 1);
    if (typeof window.setVisibleOnAllWorkspaces === 'function') {
      window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    }
    if (typeof window.moveTop === 'function') window.moveTop();
  } catch (err) {
    console.warn('[Mini-player] Failed to pin window on top:', err.message);
  }
}

function releaseMiniPlayerOnTop(window) {
  if (!window || window.isDestroyed()) return;
  try {
    window.setAlwaysOnTop(false);
    if (typeof window.setVisibleOnAllWorkspaces === 'function') {
      window.setVisibleOnAllWorkspaces(false, { skipTransformProcessType: true });
    }
  } catch (err) {
    console.warn('[Mini-player] Failed to release always-on-top:', err.message);
  }
}

function smoothResize(window, targetWidth, targetHeight, duration = 200, callback) {
  const startBounds = window.getBounds();
  const startTime = Date.now();
  
  const step = () => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Easing: easeOutCubic
    const t = progress - 1;
    const ease = t * t * t + 1;
    
    const curWidth = Math.round(startBounds.width + (targetWidth - startBounds.width) * ease);
    const curHeight = Math.round(startBounds.height + (targetHeight - startBounds.height) * ease);
    
    const curX = Math.round(startBounds.x + ((startBounds.x + (startBounds.width - curWidth) / 2) - startBounds.x) * ease);
    const curY = Math.round(startBounds.y + ((startBounds.y + (startBounds.height - curHeight) / 2) - startBounds.y) * ease);
    
    window.setBounds({
      x: curX,
      y: curY,
      width: curWidth,
      height: curHeight
    });
    
    if (progress < 1) {
      setTimeout(step, 10);
    } else {
      if (callback) callback();
    }
  };
  step();
}

ipcMain.handle('save-theme-background', async (event, payload = {}) => {
  const themesDir = path.join(app.getPath('userData'), 'themes');
  await fs.promises.mkdir(themesDir, { recursive: true });

  const originalName = payload.name || payload.sourcePath || 'theme-background';
  const extFromName = path.extname(originalName).toLowerCase();
  const safeExt = extFromName && extFromName.length <= 8 ? extFromName : '.png';
  const isVideo = ['.mp4', '.webm', '.mov'].includes(safeExt);
  const id = `theme_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const targetPath = path.join(themesDir, `${id}${safeExt}`);

  if (payload.sourcePath) {
    await fs.promises.copyFile(payload.sourcePath, targetPath);
  } else if (payload.dataUrl) {
    const base64 = String(payload.dataUrl).replace(/^data:[^;]+;base64,/, '');
    await fs.promises.writeFile(targetPath, Buffer.from(base64, 'base64'));
  } else {
    throw new Error('No theme background source provided');
  }

  return {
    id,
    bgPath: targetPath,
    bgUrl: `file://${targetPath.replace(/\\/g, '/')}`,
    isVideo
  };
});

// ── Online Background & GIF Gallery + Local Offline Library ────────────────
const BG_GALLERY_MAX_BYTES = 35 * 1024 * 1024;
const BG_RU_TO_EN = Object.freeze({
  'аниме': 'anime',
  'киберпанк': 'cyberpunk',
  'дождь': 'rain',
  'ночь': 'night',
  'ночной': 'night',
  'сакура': 'cherry blossoms',
  'неон': 'neon',
  'неоновый': 'neon',
  'космос': 'space',
  'лес': 'forest',
  'город': 'city',
  'коты': 'cat',
  'кот': 'cat',
  'кошка': 'cat',
  'темный': 'dark',
  'тёмный': 'dark',
  'темная': 'dark',
  'тёмная': 'dark',
  'эстетика': 'aesthetic',
  'минимал': 'minimal',
  'минимализм': 'minimal',
  'лоуфай': 'lofi',
  'облака': 'clouds',
  'небо': 'sky',
  'море': 'ocean',
  'океан': 'ocean',
  'горы': 'mountains',
  'закат': 'sunset',
  'рассвет': 'sunrise',
  'цветы': 'flowers',
  'пиксель': 'pixel art',
  'абстракция': 'abstract',
  'природа': 'nature',
  'зима': 'winter',
  'снег': 'snow',
  'машина': 'car',
  'авто': 'car',
  'звезды': 'stars',
  'звёзды': 'stars',
  'луна': 'moon',
  'огонь': 'fire',
  'ретро': 'retro',
  'наруто': 'naruto',
  'берсерк': 'berserk',
  'евангелион': 'evangelion',
  'годжо': 'gojo',
  'геншин': 'genshin',
  'токио': 'tokyo',
  'девушка': 'girl',
  'самурай': 'samurai',
  'дракон': 'dragon',
  'волк': 'wolf',
  'космонавт': 'astronaut',
  'спорткар': 'supercar',
  'бмв': 'bmw',
  'гта': 'gta',
  'майнкрафт': 'minecraft',
  'человек': 'chainsaw',
  'бензопила': 'chainsaw man',
  'атака': 'attack',
  'титанов': 'on titan',
  'клинок': 'demon slayer',
  'магическая': 'jujutsu',
  'битва': 'kaisen',
  'призрак': 'ghost',
  'темное': 'dark',
  'чёрный': 'black',
  'черный': 'black',
  'фиолетовый': 'purple',
  'красный': 'red',
  'синий': 'blue',
  'розовый': 'pink',
  'зеленый': 'green',
  'зелёный': 'green',
  'белый': 'white',
  'золотой': 'gold',
  'грустный': 'sad',
  'дождливый': 'rainy',
  'готический': 'gothic',
  'готика': 'gothic',
  'замок': 'castle',
  'туман': 'fog',
  'ретровейв': 'retrowave',
  'синтвейв': 'synthwave',
  'дрифт': 'drift',
  'порше': 'porsche',
  'мерседес': 'mercedes',
  'ауди': 'audi',
  'япония': 'japan',
  'улица': 'street',
  'окно': 'window',
  'поезд': 'train',
  'комната': 'room',
  'вечер': 'evening',
  'ведьмак': 'witcher',
  'бэтмен': 'batman',
  'джокер': 'joker',
  'веном': 'venom',
  'канеки': 'kaneki',
  'макима': 'makima',
  'сукуна': 'sukuna',
  'итачи': 'itachi',
  'мадара': 'madara',
  'сатору': 'satoru',
  'аска': 'asuka',
  'хонкай': 'honkai',
  'валорант': 'valorant',
  'дота': 'dota',
  'джоджо': 'jojo',
  'ванпис': 'one piece',
  'блич': 'bleach',
  'тетрадь': 'death note',
  'смерти': 'death',
  'меч': 'sword',
  'катана': 'katana',
  'маска': 'mask',
  'череп': 'skull',
  'ангел': 'angel',
  'демон': 'demon',
  'кофе': 'coffee',
  'музыка': 'music',
  'наушники': 'headphones',
  'виниловый': 'vinyl',
  'винил': 'vinyl',
  'кассета': 'cassette',
  'галактика': 'galaxy',
  'планета': 'planet',
  'молния': 'lightning',
  'дождик': 'rain',
  'тучи': 'clouds',
  'осень': 'autumn',
  'весна': 'spring',
  'лето': 'summer',
  'пляж': 'beach',
  'картина': 'painting',
  'арт': 'art',
  'иллюстрация': 'illustration',
  'парень': 'boy',
  'глаза': 'eyes',
  'роза': 'rose',
  'кровь': 'crimson',
  'пустыня': 'desert',
  'водопад': 'waterfall',
  'пещера': 'cave',
  'маяк': 'lighthouse',
  'мост': 'bridge',
  'крыша': 'rooftop',
  'лифт': 'elevator',
  'метро': 'subway',
  'самолет': 'airplane',
  'самолёт': 'airplane',
  'ракета': 'rocket',
  'робот': 'robot',
  'меха': 'mecha',
  'рыцарь': 'knight',
  'хакер': 'hacker',
  'код': 'matrix code'
});

const BG_RU_PHRASES = Object.freeze([
  ['человек паук', 'spider-man'],
  ['человек-паук', 'spider-man'],
  ['токийский гуль', 'tokyo ghoul'],
  ['годжо сатору', 'gojo satoru'],
  ['клинок рассекающий демонов', 'demon slayer'],
  ['магическая битва', 'jujutsu kaisen'],
  ['атака титанов', 'attack on titan'],
  ['человек бензопила', 'chainsaw man'],
  ['наруто шипуден', 'naruto shippuden'],
  ['призрак в доспехах', 'ghost in the shell'],
  ['темный рыцарь', 'dark knight batman'],
  ['тёмный рыцарь', 'dark knight batman'],
  ['красная луна', 'red moon'],
  ['аянами рей', 'rei ayanami'],
  ['кибер панк', 'cyberpunk'],
  ['геншин импакт', 'genshin impact'],
  ['контр страйк', 'counter strike'],
  ['тетрадь смерти', 'death note'],
  ['ван пис', 'one piece'],
  ['звездные войны', 'star wars'],
  ['звёздные войны', 'star wars'],
  ['бегущий по лезвию', 'blade runner'],
  ['унесенные призраками', 'spirited away'],
  ['унесённые призраками', 'spirited away'],
  ['ходячий замок', 'howls moving castle'],
  ['твое имя', 'your name anime'],
  ['твоё имя', 'your name anime'],
  ['ночной город', 'night city'],
  ['ночной дождь', 'night rain'],
  ['аниме девушка', 'anime girl'],
  ['аниме пейзаж', 'anime landscape'],
  ['темная эстетика', 'dark aesthetic'],
  ['тёмная эстетика', 'dark aesthetic'],
  ['черно белый', 'black and white'],
  ['чёрно белый', 'black and white'],
  ['черно-белый', 'black and white'],
  ['чёрно-белый', 'black and white'],
  ['северное сияние', 'aurora borealis'],
  ['звездное небо', 'starry night sky'],
  ['звёздное небо', 'starry night sky'],
  ['пиксель арт', 'pixel art'],
  ['железный человек', 'iron man'],
  ['черная дыра', 'black hole'],
  ['чёрная дыра', 'black hole'],
  ['солнечный закат', 'sunset sky']
]);

const _bgTranslateCache = new Map(); // normalizedRu -> { at, en }
const BG_TRANSLATE_TTL_MS = 24 * 60 * 60 * 1000;
const BG_TRANSLATE_MAX_ENTRIES = 500;

const BG_SFW_TITLE_DENY_RE = /\b(nsfw|hentai|nude|naked|ecchi|bikini|swimsuit|lingerie|underwear|panties|cleavage|boobs|breasts|ass|butt|pantyhose|erotic|sexy|porn|xxx|эччи|хентай|обнажен|эротик|сексуальн|бель[её]|купальник)\b/i;
const _booruTagCache = new Map(); // word -> { at, tag }

const BG_SFW_DENYLIST = new Set([
  'cleavage', 'underwear', 'panties', 'swimsuit', 'bikini', 'lingerie', 'nude',
  'ecchi', 'feet', 'pantyhose', 'ass', 'breasts', 'thighhighs', 'navel', 'upskirt',
  'loli', 'shota', 'gore', 'blood', 'hentai', 'censored', 'uncensored', 'bondage',
  'bed', 'kiss', 'yuri', 'yaoi', 'cameltoe', 'see_through', 'sideboob', 'underboob',
  'barefoot', 'garter', 'stockings', 'bra', 'nipples', 'sex', 'ass_focus', 'boobs',
  'skirt_lift', 'camel_toe', 'nsfw', 'explicit', 'questionable'
]);

const BG_CATEGORY_PRESETS = Object.freeze({
  trending: { goodfon: 'эстетика неон ночь', fonwall: 'эстетика неон', konachan: 'scenic', yandere: 'landscape', moewalls: 'aesthetic', giphy: 'aesthetic anime night', wallpapers: 'dark-aesthetic', sakuga: 'effects' },
  anime: { goodfon: 'аниме пейзаж', fonwall: 'аниме пейзаж', konachan: 'scenic no_humans', yandere: 'landscape', moewalls: 'anime', giphy: 'anime scenery aesthetic', wallpapers: 'anime-landscape', sakuga: 'background_animation' },
  cyberpunk: { goodfon: 'киберпанк город неон', fonwall: 'киберпанк неон', konachan: 'cyberpunk_2077', yandere: 'cyberpunk', moewalls: 'cyberpunk', giphy: 'cyberpunk neon city', wallpapers: 'cyberpunk', sakuga: 'cyberpunk' },
  dark: { goodfon: 'темный минимализм ночь', fonwall: 'темная эстетика', konachan: 'night dark stars', yandere: 'dark', moewalls: 'dark', giphy: 'dark aesthetic loop', wallpapers: 'dark-minimalist', sakuga: 'smoke' },
  lofi: { goodfon: 'дождь окно ночь', fonwall: 'дождь ночь', konachan: 'rain window night', yandere: 'rain', moewalls: 'lofi', giphy: 'lofi rain aesthetic', wallpapers: 'lofi', sakuga: 'rain' },
  neon: { goodfon: 'неон космос synthwave', fonwall: 'неон космос', konachan: 'cityscape night lights', yandere: 'night', moewalls: 'neon', giphy: 'neon synthwave loop', wallpapers: 'neon', sakuga: 'lightning' },
  nature: { goodfon: 'сакура природа закат', fonwall: 'сакура природа', konachan: 'cherry_blossoms sky clouds', yandere: 'cherry_blossoms', moewalls: 'nature', giphy: 'cherry blossom anime rain', wallpapers: 'cherry-blossom', sakuga: 'water' },
  minimal: { goodfon: 'минимализм 3d абстракция', fonwall: 'минимализм абстракция', konachan: 'minimal sky clouds', yandere: 'sky', moewalls: 'minimal', giphy: 'minimal abstract loop', wallpapers: 'minimalist-abstract', sakuga: 'liquid' },
  pixel: { goodfon: 'пиксель арт', fonwall: 'пиксель арт', konachan: 'sunset landscape', yandere: 'sunset', moewalls: 'pixel', giphy: 'pixel art night aesthetic', wallpapers: 'pixel-art', sakuga: 'fire' }
});

function translateBgQuery(rawQuery) {
  let cleaned = String(rawQuery || '').trim().toLowerCase();
  if (!cleaned) return '';
  for (const [phrase, en] of BG_RU_PHRASES) {
    if (cleaned.includes(phrase)) {
      cleaned = cleaned.split(phrase).join(` ${en} `);
    }
  }
  return cleaned
    .split(/\s+/)
    .map((word) => BG_RU_TO_EN[word.replace(/[^a-zа-яё0-9_-]/gi, '')] || word)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function setBgTranslateCache(key, en) {
  if (!key || !en) return;
  if (_bgTranslateCache.size >= BG_TRANSLATE_MAX_ENTRIES) {
    const oldestKey = _bgTranslateCache.keys().next().value;
    if (oldestKey) _bgTranslateCache.delete(oldestKey);
  }
  _bgTranslateCache.set(key, { at: Date.now(), en });
}

async function translateBgQuerySmart(rawQuery) {
  const raw = String(rawQuery || '').trim();
  if (!raw) return { en: '', wasTranslated: false };
  const hasCyrillic = /[а-яё]/i.test(raw);
  const localMapped = translateBgQuery(raw);
  if (!hasCyrillic) {
    return { en: raw, wasTranslated: false };
  }
  if (!/[а-яё]/i.test(localMapped)) {
    return { en: localMapped, wasTranslated: localMapped.toLowerCase() !== raw.toLowerCase() };
  }

  const cacheKey = raw.toLowerCase();
  const cached = _bgTranslateCache.get(cacheKey);
  if (cached && (Date.now() - cached.at) < BG_TRANSLATE_TTL_MS) {
    return { en: cached.en, wasTranslated: true };
  }

  // Primary online translator: Google Translate GTX (verified fast HTTP 200)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ru&tl=en&dt=t&q=${encodeURIComponent(raw)}`;
    const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 2800);
    const json = JSON.parse(text);
    const translated = Array.isArray(json?.[0])
      ? json[0].map((part) => (Array.isArray(part) ? part[0] : '')).join('').trim()
      : '';
    if (translated && !/[а-яё]/i.test(translated)) {
      const cleaned = translated.toLowerCase().replace(/[.!?,;:"'()]+$/g, '').trim();
      setBgTranslateCache(cacheKey, cleaned);
      return { en: cleaned, wasTranslated: true };
    }
  } catch (_) {}

  // Fallback online translator: MyMemory
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(raw)}&langpair=ru|en`;
    const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 2800);
    const json = JSON.parse(text);
    const translated = String(json?.responseData?.translatedText || '').trim();
    if (translated && !/[а-яё]/i.test(translated) && !/MYMEMORY WARNING/i.test(translated)) {
      const cleaned = translated.toLowerCase().replace(/[.!?,;:"'()]+$/g, '').trim();
      setBgTranslateCache(cacheKey, cleaned);
      return { en: cleaned, wasTranslated: true };
    }
  } catch (_) {}

  return { en: localMapped, wasTranslated: localMapped.toLowerCase() !== raw.toLowerCase() };
}

function isSafeBooruTags(tagsStr) {
  const tokens = String(tagsStr || '').toLowerCase().split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    if (BG_SFW_DENYLIST.has(tok)) return false;
  }
  return true;
}

function getBgLibraryDir() {
  return path.join(app.getPath('userData'), 'wallpaper-library');
}

function getBgLibraryManifestPath() {
  return path.join(getBgLibraryDir(), 'index.json');
}

async function readBgLibraryManifest() {
  const dir = getBgLibraryDir();
  const manifestPath = getBgLibraryManifestPath();
  await fs.promises.mkdir(dir, { recursive: true });
  try {
    if (fs.existsSync(manifestPath)) {
      const raw = await fs.promises.readFile(manifestPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((item) => item && item.filePath && fs.existsSync(item.filePath));
        return valid;
      }
    }
  } catch (_) {}
  return [];
}

async function writeBgLibraryManifest(items) {
  const dir = getBgLibraryDir();
  await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(getBgLibraryManifestPath(), JSON.stringify(items, null, 2), 'utf8');
}

function formatBgLibraryPayload(items) {
  let totalBytes = 0;
  const out = items.map((item) => {
    totalBytes += Number(item.sizeBytes) || 0;
    return {
      ...item,
      localUrl: item.filePath ? `file://${item.filePath.replace(/\\/g, '/')}` : '',
      thumbLocalUrl: item.thumbPath && fs.existsSync(item.thumbPath)
        ? `file://${item.thumbPath.replace(/\\/g, '/')}`
        : (item.filePath ? `file://${item.filePath.replace(/\\/g, '/')}` : '')
    };
  });
  return { items: out, totalBytes };
}

function pickMediaExtension(url, contentType = '', fallback = '.jpg') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('video/mp4')) return '.mp4';
  if (ct.includes('video/webm')) return '.webm';
  if (ct.includes('image/gif')) return '.gif';
  if (ct.includes('image/webp')) return '.webp';
  if (ct.includes('image/png')) return '.png';
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return '.jpg';
  try {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.webm'].includes(ext)) {
      return ext === '.jpeg' ? '.jpg' : ext;
    }
  } catch (_) {}
  return fallback;
}

async function fetchGiphyHtmlBgItems(query, limit = 18) {
  const slug = String(query || 'anime aesthetic').trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
  const url = `https://giphy.com/search/${encodeURIComponent(slug || 'aesthetic')}`;
  const html = await fetchExternalText(url, {}, 4500);
  const re = /https:\/\/media(\d*)\.giphy\.com\/media\/(?:v1\.[^/"'\s\\]+\/)?([a-zA-Z0-9]{6,26})\/giphy\.(?:gif|mp4|webp)/gi;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    const sub = m[1] || '';
    const gid = m[2];
    if (!gid || seen.has(gid)) continue;
    seen.add(gid);
    const base = `https://media${sub}.giphy.com/media/${gid}`;
    out.push({
      id: `giphy_${gid}`,
      provider: 'Giphy',
      mediaType: 'gif',
      title: `${query || 'Animated'} GIF`,
      width: 480,
      height: 270,
      thumbUrl: `${base}/giphy_s.gif`,
      hoverUrl: `${base}/200w.gif`,
      previewUrl: `${base}/giphy.gif`,
      previewVideoUrl: `${base}/giphy.mp4`,
      downloadUrl: `${base}/giphy.mp4`,
      fallbackDownloadUrl: `${base}/giphy.gif`,
      miniDownloadUrl: `${base}/giphy.gif`,
      isVideoMain: true,
      badges: ['GIF', 'MP4']
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchGiphyBgItems(query, page = 1, limit = 18) {
  try {
    const offset = Math.max(0, (page - 1) * limit);
    const url = `https://giphy.com/api/v1/proxy-gif/search/?q=${encodeURIComponent(query)}&limit=${limit}&offset=${offset}&rating=pg`;
    const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 3200);
    const json = JSON.parse(text);
    const rows = Array.isArray(json.data) ? json.data : [];
    const parsed = rows.map((g) => {
      const orig = g.images?.original || {};
      const fixed = g.images?.fixed_width || {};
      const still = g.images?.fixed_width_still || g.images?.['480w_still'] || {};
      const w = parseInt(orig.width, 10) || parseInt(fixed.width, 10) || 400;
      const h = parseInt(orig.height, 10) || parseInt(fixed.height, 10) || 240;
      const thumbUrl = still.url || fixed.url || orig.url;
      if (!thumbUrl || !(orig.mp4 || orig.url)) return null;
      return {
        id: `giphy_${g.id}`,
        provider: 'Giphy',
        mediaType: 'gif',
        title: (g.title || 'Animated GIF').replace(/\s+GIF\s+by.*$/i, '').trim() || 'Animated GIF',
        width: w,
        height: h,
        thumbUrl,
        hoverUrl: fixed.url || orig.url || thumbUrl,
        previewUrl: orig.url || fixed.url || thumbUrl,
        previewVideoUrl: orig.mp4 || null,
        downloadUrl: orig.mp4 || orig.url,
        fallbackDownloadUrl: orig.url || fixed.url,
        miniDownloadUrl: orig.url || fixed.url,
        isVideoMain: Boolean(orig.mp4),
        badges: orig.mp4 ? ['GIF', 'MP4'] : ['GIF']
      };
    }).filter(Boolean);
    if (parsed.length >= 4) return parsed;
  } catch (_) {}

  if (page <= 2) {
    try {
      return await fetchGiphyHtmlBgItems(query, limit);
    } catch (_) {}
  }
  return [];
}

async function fetchFonwallBgItems(rawQuery, page = 1, limit = 24) {
  const q = String(rawQuery || 'эстетика').trim();
  const url = `https://fonwall.ru/search/${encodeURIComponent(q)}/${page > 1 ? `?page=${page}` : ''}`;
  const html = await fetchExternalText(url, {
    'Accept': 'text/html',
    'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8'
  }, 4500);
  const re = /https:\/\/image\.fonwall\.ru\/o\/([a-z0-9]{1,4}\/[a-z0-9._-]+\.(?:jpeg|jpg|png|webp))(?:\?([^"'\s<>]+))?/gi;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    const rel = m[1];
    if (!rel || seen.has(rel) || /noavatar|logo|icon/i.test(rel)) continue;
    const rawQs = String(m[2] || '').replace(/&amp;/g, '&');
    const domMatch = rawQs.match(/(?:^|&)domain=([a-z0-9.-]+\.fonwall\.ru)/i);
    const domain = domMatch ? domMatch[1] : 'img3.fonwall.ru';
    const baseName = path.basename(rel, path.extname(rel));
    const title = baseName
      .replace(/-[a-z0-9]{4}$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (BG_SFW_TITLE_DENY_RE.test(title) || BG_SFW_TITLE_DENY_RE.test(rel)) continue;
    seen.add(rel);
    const idHash = crypto.createHash('md5').update(rel).digest('hex').slice(0, 12);
    const thumbUrl = `https://image.fonwall.ru/o/${rel}?auto=compress&fit=resize&w=480&h=300&domain=${domain}`;
    const previewUrl = `https://image.fonwall.ru/o/${rel}?auto=compress&fit=resize&w=1280&h=720&domain=${domain}`;
    const downloadUrl = `https://image.fonwall.ru/o/${rel}?auto=compress&fit=resize&w=1920&h=1080&domain=${domain}`;
    const miniDownloadUrl = `https://image.fonwall.ru/o/${rel}?auto=compress&fit=resize&w=740&h=240&domain=${domain}`;
    out.push({
      id: `fonwall_${idHash}`,
      provider: 'Fonwall',
      mediaType: 'wallpaper',
      title: title ? (title.charAt(0).toUpperCase() + title.slice(1)) : 'HD Wallpaper',
      width: 1920,
      height: 1080,
      thumbUrl,
      hoverUrl: null,
      previewUrl,
      previewVideoUrl: null,
      downloadUrl,
      fallbackDownloadUrl: previewUrl,
      miniDownloadUrl,
      isVideoMain: false,
      badges: ['HD']
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchTenorFallbackBgItems(query, limit = 12) {
  const slug = encodeURIComponent(String(query || 'anime aesthetic').trim().replace(/\s+/g, '-'));
  const url = `https://tenor.com/search/${slug}-gifs`;
  const html = await fetchExternalText(url, {}, 4500);
  const mp4Matches = [...new Set([...html.matchAll(/https:\/\/media\.tenor\.com\/([a-zA-Z0-9_-]+)\/([^"'\s\\]+)\.mp4/g)].map(m => m[0]))];
  const out = [];
  for (let i = 0; i < Math.min(limit, mp4Matches.length); i++) {
    const mp4Url = mp4Matches[i];
    const webpThumb = mp4Url.replace(/\.mp4$/, '.webp');
    const idMatch = mp4Url.match(/media\.tenor\.com\/([a-zA-Z0-9_-]+)/);
    const id = idMatch ? idMatch[1] : `t_${i}`;
    const nameRaw = path.basename(mp4Url, '.mp4').replace(/[-_]+/g, ' ');
    out.push({
      id: `tenor_${id}`,
      provider: 'Tenor',
      mediaType: 'gif',
      title: nameRaw || 'Loop GIF',
      width: 480,
      height: 270,
      thumbUrl: webpThumb,
      hoverUrl: webpThumb,
      previewUrl: webpThumb,
      previewVideoUrl: mp4Url,
      downloadUrl: mp4Url,
      miniDownloadUrl: webpThumb,
      isVideoMain: true,
      badges: ['GIF', 'MP4']
    });
  }
  return out;
}

async function fetchKonachanBgItems(tags, page = 1, limit = 24, sort = 'popular') {
  const sortToken = sort === 'new' ? '' : '+order:score';
  const safeTags = String(tags || 'scenic').trim().replace(/\s+/g, '+');
  const url = `https://konachan.net/post.json?tags=rating:safe${sortToken}+${encodeURIComponent(safeTags).replace(/%2B/g, '+')}&limit=${Math.min(40, limit * 2)}&page=${page}`;
  const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 4500);
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const post of rows) {
    if (!post || !post.preview_url || !(post.sample_url || post.file_url)) continue;
    if (post.rating && post.rating !== 's') continue;
    if (!isSafeBooruTags(post.tags)) continue;
    if ((Number(post.width) || 0) < 800) continue;
    const is4k = (Number(post.width) || 0) >= 2560;
    const titleWords = String(post.tags || '').split(/\s+/).filter(t => t && !['original', 'tagme', 'no_humans'].includes(t)).slice(0, 3).map(t => t.replace(/_/g, ' '));
    out.push({
      id: `konachan_${post.id}`,
      provider: 'Konachan',
      mediaType: 'wallpaper',
      title: titleWords.length ? titleWords.join(', ') : `Wallpaper #${post.id}`,
      width: Number(post.width) || 1920,
      height: Number(post.height) || 1080,
      thumbUrl: post.preview_url,
      hoverUrl: null,
      previewUrl: post.sample_url || post.file_url,
      previewVideoUrl: null,
      downloadUrl: post.sample_url || post.file_url,
      miniDownloadUrl: post.sample_url || post.preview_url,
      isVideoMain: false,
      badges: [is4k ? '4K' : 'HD']
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchWallpapersComBgItems(query, limit = 16) {
  const slug = String(query || 'dark-aesthetic').trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
  const candidateUrls = [
    `https://wallpapers.com/${encodeURIComponent(slug)}`,
    `https://wallpapers.com/search/${encodeURIComponent(slug)}`
  ];
  let html = '';
  for (const url of candidateUrls) {
    try {
      const resText = await fetchExternalText(url, {}, 6500);
      if (resText && resText.includes('wallpapers.com/images/')) {
        html = resText;
        break;
      }
    } catch (_) {}
  }
  if (!html) return [];

  const imgMatches = [...new Set([...html.matchAll(/https:\/\/wallpapers\.com\/images\/(?:thumbnail|featured|hd|high)\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp))/g)].map(m => m[0]))];
  const seenBase = new Set();
  const out = [];
  for (const imgUrl of imgMatches) {
    const fnameRaw = path.basename(imgUrl);
    if (/\.webp$/i.test(fnameRaw) && seenBase.has(fnameRaw.replace(/\.webp$/i, ''))) continue;
    const baseKey = fnameRaw.replace(/\.(jpg|jpeg|png|webp)$/i, '');
    if (seenBase.has(baseKey)) continue;
    seenBase.add(baseKey);

    const isThumb = imgUrl.includes('/thumbnail/');
    const thumbUrl = imgUrl;
    const hdUrl = isThumb ? imgUrl.replace('/thumbnail/', '/hd/') : imgUrl;
    const fname = fnameRaw.replace(/-[a-f0-9]{12,}\.(jpg|jpeg|png|webp)$/i, '').replace(/-[a-z0-9]{10,}\.(jpg|jpeg|png|webp)$/i, '').replace(/\.(jpg|jpeg|png|webp)$/i, '').replace(/[-_]+/g, ' ');
    const title = fname ? (fname.charAt(0).toUpperCase() + fname.slice(1)) : 'HD Wallpaper';
    out.push({
      id: `wpcom_${crypto.createHash('md5').update(baseKey).digest('hex').slice(0, 12)}`,
      provider: 'Wallpapers',
      mediaType: 'wallpaper',
      title,
      width: 1920,
      height: 1080,
      thumbUrl,
      hoverUrl: null,
      previewUrl: hdUrl,
      previewVideoUrl: null,
      downloadUrl: hdUrl,
      miniDownloadUrl: thumbUrl,
      isVideoMain: false,
      badges: ['HD']
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchSakugaBgItems(tags, page = 1, limit = 12) {
  const safeTags = String(tags || 'effects').trim().replace(/\s+/g, '+');
  const url = `https://www.sakugabooru.com/post.json?tags=${encodeURIComponent(safeTags).replace(/%2B/g, '+')}&limit=${Math.min(25, limit * 2)}&page=${page}`;
  const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 7000);
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const post of rows) {
    if (!post || !post.preview_url || !post.file_url) continue;
    if (post.file_ext !== 'mp4') continue;
    if (post.rating && post.rating !== 's') continue;
    if (!isSafeBooruTags(post.tags)) continue;
    const titleWords = String(post.tags || '').split(/\s+/).filter(Boolean).slice(0, 3).map(t => t.replace(/_/g, ' '));
    out.push({
      id: `sakuga_${post.id}`,
      provider: 'Sakuga',
      mediaType: 'video',
      title: titleWords.length ? titleWords.join(', ') : `Anime Loop #${post.id}`,
      width: Number(post.width) || 1280,
      height: Number(post.height) || 720,
      thumbUrl: post.preview_url,
      hoverUrl: null,
      previewUrl: post.preview_url,
      previewVideoUrl: post.file_url,
      downloadUrl: post.file_url,
      miniDownloadUrl: post.preview_url,
      isVideoMain: true,
      badges: ['LIVE']
    });
    if (out.length >= limit) break;
  }
  return out;
}

function interleaveArrays(arrays) {
  const out = [];
  const maxLen = Math.max(0, ...arrays.map(a => a.length));
  const seen = new Set();
  for (let i = 0; i < maxLen; i++) {
    for (const arr of arrays) {
      const item = arr[i];
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

async function resolveBooruTag(rawWord) {
  const clean = String(rawWord || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!clean || clean.length < 2) return '';
  const cached = _booruTagCache.get(clean);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.tag;

  let resolved = clean;
  try {
    const url = `https://konachan.net/tag.json?name=${encodeURIComponent(clean)}&order=count&limit=5`;
    const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 4500);
    const rows = JSON.parse(text);
    if (Array.isArray(rows) && rows.length > 0) {
      const safeRow = rows.find(r => r && r.name && !BG_SFW_DENYLIST.has(String(r.name).toLowerCase()));
      if (safeRow && safeRow.name) resolved = safeRow.name;
    }
  } catch (_) {}
  _booruTagCache.set(clean, { at: Date.now(), tag: resolved });
  return resolved;
}

async function fetchGoodFonBgItems(rawQuery, page = 1, limit = 24) {
  const q = String(rawQuery || 'эстетика').trim();
  const url = `https://www.goodfon.ru/search/?q=${encodeURIComponent(q)}${page > 1 ? `&page=${page}` : ''}`;
  const html = await fetchExternalText(url, { 'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8' }, 4500);
  const re = /<a\s+title="([^"]{2,140})"\s+data-wallpaper-link=(\d+)\s+href=[^>]+>\s*<picture>[\s\S]*?(https:\/\/img\.goodfon\.ru\/wallpaper\/(?:thumb|big|nbig)\/([a-z0-9]{1,4}\/[a-z0-9]{1,4}\/[a-z0-9._-]+\.(?:webp|jpg|avif)))/gi;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    const title = m[1].trim();
    const id = m[2];
    const relPathRaw = m[4];
    if (!id || !relPathRaw || seen.has(id)) continue;
    if (BG_SFW_TITLE_DENY_RE.test(title) || BG_SFW_TITLE_DENY_RE.test(relPathRaw)) continue;
    seen.add(id);
    const relNoExt = relPathRaw.replace(/\.(webp|jpg|avif)$/i, '');
    const thumbUrl = `https://img.goodfon.ru/wallpaper/thumb/${relNoExt}.webp`;
    const previewUrl = `https://img.goodfon.ru/wallpaper/nbig/${relNoExt}.webp`;
    const downloadUrl = `https://img.goodfon.ru/original/1920x1080/${relNoExt}.jpg`;
    out.push({
      id: `goodfon_${id}`,
      provider: 'GoodFon',
      mediaType: 'wallpaper',
      title,
      width: 1920,
      height: 1080,
      thumbUrl,
      hoverUrl: null,
      previewUrl,
      previewVideoUrl: null,
      downloadUrl,
      fallbackDownloadUrl: previewUrl,
      miniDownloadUrl: previewUrl,
      isVideoMain: false,
      badges: ['HD']
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchMoeWallsBgItems(query, page = 1, limit = 14) {
  const q = String(query || 'anime').trim();
  const url = page > 1
    ? `https://moewalls.com/page/${page}/?s=${encodeURIComponent(q)}`
    : `https://moewalls.com/?s=${encodeURIComponent(q)}`;
  const html = await fetchExternalText(url, {}, 4500);
  const articleRe = /<article\b[\s\S]*?<a\s+title="([^"]{2,140})"[^>]*href="(https:\/\/moewalls\.com\/[^"]+)"[\s\S]*?src="(https:\/\/moewalls\.com\/wp-content\/uploads\/[^"]+)"/gi;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = articleRe.exec(html)) !== null) {
    const title = m[1].replace(/\s+Live\s+Wallpaper$/i, '').trim();
    const pageUrl = m[2];
    const thumbUrl = m[3];
    if (!thumbUrl || thumbUrl.includes('Icon') || thumbUrl.includes('logo')) continue;
    if (BG_SFW_TITLE_DENY_RE.test(title) || BG_SFW_TITLE_DENY_RE.test(pageUrl)) continue;
    const idHash = crypto.createHash('md5').update(pageUrl).digest('hex').slice(0, 12);
    if (seen.has(idHash)) continue;
    seen.add(idHash);
    const fullImg = thumbUrl.replace(/-\d+x\d+(?=\.(jpg|jpeg|png|webp)$)/i, '');
    out.push({
      id: `moewalls_${idHash}`,
      provider: 'MoeWalls',
      mediaType: 'wallpaper',
      title: title || 'Art Wallpaper',
      width: 1920,
      height: 1080,
      thumbUrl,
      hoverUrl: null,
      previewUrl: fullImg,
      previewVideoUrl: null,
      downloadUrl: fullImg,
      fallbackDownloadUrl: thumbUrl,
      miniDownloadUrl: thumbUrl,
      isVideoMain: false,
      badges: ['4K']
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchYandereBgItems(tags, page = 1, limit = 16, sort = 'popular') {
  const sortToken = sort === 'new' ? '' : '+order:score';
  const safeTags = String(tags || 'landscape').trim().replace(/\s+/g, '+');
  const url = `https://yande.re/post.json?tags=rating:safe${sortToken}+${encodeURIComponent(safeTags).replace(/%2B/g, '+')}&limit=${Math.min(40, limit * 2)}&page=${page}`;
  const text = await fetchExternalText(url, { 'Accept': 'application/json' }, 3800);
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const post of rows) {
    if (!post || !post.preview_url || !(post.sample_url || post.file_url)) continue;
    if (post.rating && post.rating !== 's') continue;
    if (!isSafeBooruTags(post.tags)) continue;
    if ((Number(post.width) || 0) < 800) continue;
    const is4k = (Number(post.width) || 0) >= 2560;
    const titleWords = String(post.tags || '').split(/\s+/).filter(t => t && !['original', 'tagme', 'no_humans'].includes(t)).slice(0, 3).map(t => t.replace(/_/g, ' '));
    out.push({
      id: `yandere_${post.id}`,
      provider: 'Yande.re',
      mediaType: 'wallpaper',
      title: titleWords.length ? titleWords.join(', ') : `Artwork #${post.id}`,
      width: Number(post.width) || 1920,
      height: Number(post.height) || 1080,
      thumbUrl: post.preview_url,
      hoverUrl: null,
      previewUrl: post.sample_url || post.file_url,
      previewVideoUrl: null,
      downloadUrl: post.sample_url || post.file_url,
      fallbackDownloadUrl: post.preview_url,
      miniDownloadUrl: post.sample_url || post.preview_url,
      isVideoMain: false,
      badges: [is4k ? '4K' : 'HD']
    });
    if (out.length >= limit) break;
  }
  return out;
}

function filterByOrientation(items, orientation = 'all') {
  if (!orientation || orientation === 'all') return items;
  return items.filter((item) => {
    const w = Number(item?.width) || 16;
    const h = Number(item?.height) || 10;
    const ratio = w / Math.max(1, h);
    if (orientation === 'landscape') return ratio >= 1.15;
    if (orientation === 'portrait') return ratio < 1.15;
    return true;
  });
}

ipcMain.handle('bg-gallery-search', async (event, payload = {}) => {
  const rawQuery = String(payload.query || '').trim();
  const category = BG_CATEGORY_PRESETS[payload.category] ? payload.category : 'trending';
  const type = ['all', 'gif', 'wallpaper', 'video'].includes(payload.type) ? payload.type : 'all';
  const sort = payload.sort === 'new' ? 'new' : 'popular';
  const orientation = ['all', 'landscape', 'portrait'].includes(payload.orientation) ? payload.orientation : 'all';
  const page = Math.max(1, parseInt(payload.page, 10) || 1);
  const preset = BG_CATEGORY_PRESETS[category];
  const { en: translated, wasTranslated } = await translateBgQuerySmart(rawQuery);

  const ruQ = rawQuery || preset.goodfon;
  const fonwallQ = rawQuery || preset.fonwall || preset.goodfon;
  const giphyQ = translated || preset.giphy;
  const wpQ = translated || preset.wallpapers;
  const mwQ = translated || preset.moewalls;
  const sakugaQ = translated ? translated.split(/\s+/)[0] : preset.sakuga;

  let konachanQ = preset.konachan;
  let yandereQ = preset.yandere;
  let primaryBooruTag = '';
  if (translated) {
    const stopWords = new Set(['aesthetic', 'wallpaper', 'wallpapers', '4k', 'hd', 'art', 'dark', 'background', 'photo', 'picture', 'live']);
    const tokens = translated.toLowerCase().split(/[\s-]+/).filter(w => w.length >= 2 && !stopWords.has(w));
    const picked = tokens.slice(0, 2);
    if (picked.length > 0) {
      const resolvedList = await Promise.all(picked.map(w => resolveBooruTag(w)));
      const uniq = [...new Set(resolvedList.filter(Boolean))];
      primaryBooruTag = uniq[0] || picked[0];
      konachanQ = uniq.join(' ') || primaryBooruTag;
      yandereQ = primaryBooruTag;
    }
  }

  const jobs = [];
  if (type === 'gif') {
    jobs.push(fetchGiphyBgItems(giphyQ, page, 24));
    if (page === 1) jobs.push(fetchTenorFallbackBgItems(giphyQ, 16));
  } else if (type === 'wallpaper') {
    jobs.push(fetchFonwallBgItems(fonwallQ, page, 20));
    jobs.push(fetchGoodFonBgItems(ruQ, page, 20));
    jobs.push(fetchKonachanBgItems(konachanQ, page, 12, sort));
    jobs.push(fetchYandereBgItems(yandereQ, page, 10, sort));
    jobs.push(fetchMoeWallsBgItems(mwQ, page, 10));
    if (page === 1) jobs.push(fetchWallpapersComBgItems(wpQ, 12));
  } else if (type === 'video') {
    jobs.push(fetchSakugaBgItems(sakugaQ, page, 14));
    jobs.push(fetchGiphyBgItems(`${giphyQ} loop`, page, 20));
    if (page === 1) jobs.push(fetchTenorFallbackBgItems(`${giphyQ} loop`, 12));
  } else {
    jobs.push(fetchFonwallBgItems(fonwallQ, page, 16));
    jobs.push(fetchGoodFonBgItems(ruQ, page, 16));
    jobs.push(fetchKonachanBgItems(konachanQ, page, 10, sort));
    jobs.push(fetchYandereBgItems(yandereQ, page, 8, sort));
    jobs.push(fetchMoeWallsBgItems(mwQ, page, 8));
    jobs.push(fetchGiphyBgItems(giphyQ, page, 14));
    if (page === 1) jobs.push(fetchTenorFallbackBgItems(giphyQ, 8));
  }

  const settled = await Promise.allSettled(jobs);
  const lists = settled.filter(r => r.status === 'fulfilled' && Array.isArray(r.value)).map(r => r.value);
  let items = interleaveArrays(lists);

  // If 2-tag booru search was too strict, retry with single best tag & translated Fonwall/Wallpapers
  if ((type === 'wallpaper' || type === 'all') && items.length < 8 && rawQuery) {
    const fallbackJobs = [
      fetchFonwallBgItems(translated || fonwallQ, page, 16),
      fetchGoodFonBgItems(translated || 'эстетика', page, 16),
      fetchWallpapersComBgItems(translated || wpQ, 12)
    ];
    if (primaryBooruTag && primaryBooruTag !== konachanQ) {
      fallbackJobs.push(fetchKonachanBgItems(primaryBooruTag, page, 12, sort));
    }
    const fallbacks = await Promise.allSettled(fallbackJobs);
    const extra = fallbacks.filter(r => r.status === 'fulfilled' && Array.isArray(r.value)).map(r => r.value);
    items = interleaveArrays([items, ...extra]);
  }

  items = filterByOrientation(items, orientation);
  const providers = [...new Set(items.map(i => i.provider))];
  return {
    items,
    providers,
    translatedQuery: wasTranslated ? translated : '',
    page,
    hasMore: items.length >= 6 && page < 50
  };
});

ipcMain.handle('bg-gallery-download', async (event, payload = {}) => {
  const item = payload.item || payload;
  const target = payload.target === 'mini' ? 'mini' : (payload.target === 'capsule' ? 'capsule' : 'main');
  const rawId = String(item?.id || `item_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const mediaUrl = ((target === 'mini' || target === 'capsule') && item?.miniDownloadUrl)
    ? String(item.miniDownloadUrl)
    : String(item?.downloadUrl || item?.previewUrl || '');

  if (!mediaUrl.startsWith('https://')) {
    throw new Error('Недопустимый URL медиафайла');
  }

  const manifest = await readBgLibraryManifest();
  const entryId = (target === 'mini' || target === 'capsule') && item?.miniDownloadUrl && item.miniDownloadUrl !== item.downloadUrl
    ? `${rawId}_${target}`
    : rawId;
  const existing = manifest.find((m) => m.id === entryId && m.filePath && fs.existsSync(m.filePath));
  if (existing) {
    return {
      ...existing,
      localUrl: `file://${existing.filePath.replace(/\\/g, '/')}`,
      thumbLocalUrl: existing.thumbPath && fs.existsSync(existing.thumbPath)
        ? `file://${existing.thumbPath.replace(/\\/g, '/')}`
        : `file://${existing.filePath.replace(/\\/g, '/')}`
    };
  }

  let downloaded = null;
  const candidateUrls = [
    mediaUrl,
    item?.fallbackDownloadUrl,
    item?.previewUrl,
    item?.thumbUrl
  ].filter((u, idx, arr) => typeof u === 'string' && u.startsWith('https://') && arr.indexOf(u) === idx);

  let lastErr = null;
  let usedUrl = mediaUrl;
  for (const candUrl of candidateUrls) {
    try {
      const res = await fetchBinaryBufferWithMeta(candUrl, 25000);
      if (res && res.buffer && res.buffer.length > 0 && res.buffer.length <= BG_GALLERY_MAX_BYTES) {
        downloaded = res;
        usedUrl = candUrl;
        break;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  if (!downloaded) throw lastErr || new Error('Не удалось скачать файл');
  const { buffer, contentType } = downloaded;

  const ext = pickMediaExtension(usedUrl, contentType, item?.mediaType === 'video' ? '.mp4' : (item?.mediaType === 'gif' ? '.gif' : '.jpg'));
  const isVideo = ['.mp4', '.webm', '.mov'].includes(ext);
  const dir = getBgLibraryDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `bg_${entryId}${ext}`);
  await fs.promises.writeFile(filePath, buffer);

  // Cache lightweight static poster for instant offline grid rendering
  let thumbPath = '';
  const thumbSourceUrl = String(item?.thumbUrl || '');
  if (thumbSourceUrl.startsWith('https://') && (isVideo || ext === '.gif' || thumbSourceUrl !== mediaUrl)) {
    try {
      const th = await fetchBinaryBufferWithMeta(thumbSourceUrl, 10000);
      if (th.buffer && th.buffer.length > 0 && th.buffer.length <= 3 * 1024 * 1024) {
        const thExt = pickMediaExtension(thumbSourceUrl, th.contentType, '.jpg');
        thumbPath = path.join(dir, `thumb_${entryId}${thExt}`);
        await fs.promises.writeFile(thumbPath, th.buffer);
      }
    } catch (_) {}
  }

  const entry = {
    id: entryId,
    sourceId: rawId,
    provider: String(item?.provider || 'Gallery'),
    mediaType: isVideo ? 'video' : (ext === '.gif' ? 'gif' : 'wallpaper'),
    title: String(item?.title || 'Saved Background').slice(0, 120),
    width: Number(item?.width) || 0,
    height: Number(item?.height) || 0,
    isVideo,
    favorite: false,
    sizeBytes: buffer.length,
    filePath,
    thumbPath,
    savedAt: Date.now()
  };

  manifest.unshift(entry);
  await writeBgLibraryManifest(manifest);

  return {
    ...entry,
    localUrl: `file://${filePath.replace(/\\/g, '/')}`,
    thumbLocalUrl: thumbPath && fs.existsSync(thumbPath)
      ? `file://${thumbPath.replace(/\\/g, '/')}`
      : `file://${filePath.replace(/\\/g, '/')}`
  };
});

ipcMain.handle('bg-gallery-library-list', async () => {
  const manifest = await readBgLibraryManifest();
  return formatBgLibraryPayload(manifest);
});

ipcMain.handle('bg-gallery-library-delete', async (event, id) => {
  const targetId = String(id || '');
  const manifest = await readBgLibraryManifest();
  const next = [];
  for (const item of manifest) {
    if (item.id === targetId || item.sourceId === targetId) {
      try { if (item.filePath && fs.existsSync(item.filePath)) await fs.promises.unlink(item.filePath); } catch (_) {}
      try { if (item.thumbPath && fs.existsSync(item.thumbPath)) await fs.promises.unlink(item.thumbPath); } catch (_) {}
    } else {
      next.push(item);
    }
  }
  await writeBgLibraryManifest(next);
  return formatBgLibraryPayload(next);
});

ipcMain.handle('bg-gallery-library-favorite', async (event, id) => {
  const targetId = String(id || '');
  const manifest = await readBgLibraryManifest();
  let updated = null;
  for (const item of manifest) {
    if (item.id === targetId) {
      item.favorite = !item.favorite;
      updated = item;
      break;
    }
  }
  if (updated) await writeBgLibraryManifest(manifest);
  return updated;
});

// ── Local On-Demand AI ASR Model Storage (GigaAM v3 E2E CTC INT8 ONNX) ─────
const AI_ASR_MODEL_NAME = 'GigaAM v3 E2E CTC (RU)';
const AI_ASR_MODEL_FILES = [
  {
    name: 'v3_e2e_ctc.int8.onnx',
    contentType: 'application/octet-stream',
    approxSize: 224893347,
    urls: [
      'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_ctc.int8.onnx'
    ]
  },
  {
    name: 'v3_e2e_ctc_vocab.txt',
    contentType: 'text/plain; charset=utf-8',
    approxSize: 2048,
    urls: [
      'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_ctc_vocab.txt'
    ]
  },
  {
    name: 'ort.wasm.min.js',
    contentType: 'application/javascript; charset=utf-8',
    approxSize: 450000,
    urls: [
      'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.wasm.min.js',
      'https://unpkg.com/onnxruntime-web@1.20.1/dist/ort.wasm.min.js'
    ]
  },
  {
    name: 'ort-wasm-simd-threaded.mjs',
    contentType: 'application/javascript; charset=utf-8',
    approxSize: 25000,
    urls: [
      'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort-wasm-simd-threaded.mjs',
      'https://unpkg.com/onnxruntime-web@1.20.1/dist/ort-wasm-simd-threaded.mjs'
    ]
  },
  {
    name: 'ort-wasm-simd-threaded.wasm',
    contentType: 'application/wasm',
    approxSize: 12000000,
    urls: [
      'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort-wasm-simd-threaded.wasm',
      'https://unpkg.com/onnxruntime-web@1.20.1/dist/ort-wasm-simd-threaded.wasm'
    ]
  }
];
const AI_ASR_WHITELIST = new Map(AI_ASR_MODEL_FILES.map(f => [f.name, f]));
let aiAsrDownloading = false;
let aiAsrActiveCancel = null;

function getAiAsrModelDir() {
  return path.join(app.getPath('userData'), 'ai-models', 'gigaam-v3-e2e-ctc');
}

function getAiAsrStatusPayload() {
  const dir = getAiAsrModelDir();
  const filesPresent = [];
  let totalSizeBytes = 0;
  for (const f of AI_ASR_MODEL_FILES) {
    const full = path.join(dir, f.name);
    try {
      if (fs.existsSync(full)) {
        const stat = fs.statSync(full);
        if (stat.size > 0) {
          filesPresent.push(f.name);
          totalSizeBytes += stat.size;
        }
      }
    } catch (_) {}
  }
  const installed = filesPresent.length === AI_ASR_MODEL_FILES.length;
  return {
    installed,
    downloading: aiAsrDownloading,
    filesPresent,
    totalFiles: AI_ASR_MODEL_FILES.length,
    totalSizeBytes,
    modelName: AI_ASR_MODEL_NAME,
    bridgePort: global.__GP_BRIDGE_PORT || 19527
  };
}

function downloadUrlToFileAtomic(urlList, destPath, onChunk, signalState) {
  const partPath = `${destPath}.part`;
  const trySingleUrl = (startUrl, redirectsLeft = 8) => new Promise((resolve, reject) => {
    if (signalState?.cancelled) return reject(new Error('CANCELLED'));
    const parsedUrl = new URL(startUrl);
    const mod = parsedUrl.protocol === 'http:' ? http : https;
    const req = mod.get(startUrl, {
      headers: {
        'User-Agent': 'GlassPlayer-Desktop/1.22.0',
        'Accept': '*/*'
      }
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) return reject(new Error('Too many redirects'));
        const nextUrl = new URL(res.headers.location, startUrl).toString();
        return trySingleUrl(nextUrl, redirectsLeft - 1).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }

      const contentLength = parseInt(res.headers['content-length'], 10) || 0;
      const out = fs.createWriteStream(partPath);
      let fileBytes = 0;
      let aborted = false;

      const fail = (err) => {
        if (aborted) return;
        aborted = true;
        try { req.destroy(); } catch (_) {}
        try { res.destroy(); } catch (_) {}
        try { out.destroy(); } catch (_) {}
        try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch (_) {}
        reject(err);
      };

      if (signalState) {
        signalState.abortCurrent = () => fail(new Error('CANCELLED'));
      }

      res.on('data', (chunk) => {
        if (signalState?.cancelled) return fail(new Error('CANCELLED'));
        fileBytes += chunk.length;
        if (typeof onChunk === 'function') onChunk(chunk.length, contentLength, fileBytes);
      });
      res.on('error', fail);
      out.on('error', fail);
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          if (aborted) return;
          if (contentLength > 0 && fileBytes !== contentLength) {
            return fail(new Error(`Incomplete download (${fileBytes}/${contentLength})`));
          }
          try {
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
            fs.renameSync(partPath, destPath);
            resolve(fileBytes);
          } catch (e) {
            fail(e);
          }
        });
      });
    });

    if (signalState) {
      signalState.abortCurrent = () => {
        try { req.destroy(); } catch (_) {}
        try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch (_) {}
        reject(new Error('CANCELLED'));
      };
    }

    req.setTimeout(60000, () => {
      try { req.destroy(new Error('Download timeout')); } catch (_) {}
    });
    req.on('error', (err) => {
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch (_) {}
      reject(err);
    });
  });

  return (async () => {
    let lastErr = new Error('Download failed');
    for (const u of urlList) {
      if (signalState?.cancelled) throw new Error('CANCELLED');
      try {
        return await trySingleUrl(u);
      } catch (err) {
        lastErr = err;
        if (err.message === 'CANCELLED') throw err;
      }
    }
    throw lastErr;
  })();
}

// ── Balanced HTML Parser & Multi-Source Lyrics Engine ──────────────────────
function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '...');
}

function stripExcludedDivs(fragment) {
  let out = fragment;
  const excludeOpenRe = /<div\b[^>]*\bdata-exclude-from-selection="true"[^>]*>/i;
  let guard = 0;
  while (guard++ < 40) {
    const m = excludeOpenRe.exec(out);
    if (!m) break;
    const startIdx = m.index;
    const afterOpen = startIdx + m[0].length;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = afterOpen;
    let depth = 1;
    let endIdx = -1;
    let tm;
    while ((tm = tagRe.exec(out)) !== null) {
      if (tm[0].startsWith('</')) {
        depth--;
        if (depth === 0) {
          endIdx = tm.index + tm[0].length;
          break;
        }
      } else if (!tm[0].endsWith('/>')) {
        depth++;
      }
    }
    if (endIdx === -1) break;
    out = out.slice(0, startIdx) + '\n' + out.slice(endIdx);
  }
  return out;
}

function extractGeniusLyricsFromHtml(html) {
  if (!html || typeof html !== 'string') return null;

  const containers = [];
  const openRe = /<div\b[^>]*\bdata-lyrics-container="true"[^>]*>/gi;
  let openMatch;
  while ((openMatch = openRe.exec(html)) !== null) {
    const innerStart = openMatch.index + openMatch[0].length;
    const divRe = /<\/?div\b[^>]*>/gi;
    divRe.lastIndex = innerStart;
    let depth = 1;
    let innerEnd = -1;
    let tm;
    while ((tm = divRe.exec(html)) !== null) {
      if (tm[0].startsWith('</')) {
        depth--;
        if (depth === 0) {
          innerEnd = tm.index;
          break;
        }
      } else if (!tm[0].endsWith('/>')) {
        depth++;
      }
    }
    if (innerEnd !== -1) {
      containers.push(html.slice(innerStart, innerEnd));
      openRe.lastIndex = innerEnd + 6;
    }
  }

  if (containers.length === 0) {
    const legacy = html.match(/<div\b[^>]*class="lyrics"[^>]*>([\s\S]*?)<\/div>/i);
    if (legacy) containers.push(legacy[1]);
  }
  if (!containers.length) return null;

  const processed = containers.map((chunk) => {
    let part = stripExcludedDivs(chunk);
    part = part.replace(/<br\s*\/?>/gi, '\n');
    part = part.replace(/<\/(p|div|li|h[1-6])>/gi, '\n');
    part = part.replace(/<script[\s\S]*?<\/script>/gi, '');
    part = part.replace(/<style[\s\S]*?<\/style>/gi, '');
    part = part.replace(/<[^>]+>/g, '');
    return decodeHtmlEntities(part);
  });

  let lines = processed
    .join('\n\n')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim());

  const noisePatterns = [
    /^\d+\s+Contributors?$/i,
    /^Translations$/i,
    /^Read More$/i,
    /^Embed$/i,
    /^See .* Live$/i,
    /^Get tickets as low as/i,
    /^You might also like$/i,
    /^\d*Embed$/i,
    /^Share URL$/i,
    /^Lyrics$/i
  ];

  // Filter obvious header/footer noise without touching real lyric lines
  lines = lines.filter((line, idx) => {
    if (!line) return true;
    if (noisePatterns.some((re) => re.test(line))) return false;
    if (idx < 6 && /\s+Lyrics$/i.test(line) && !line.startsWith('[')) return false;
    if (/^\d+\s+Contributors\s+Translations/i.test(line)) return false;
    return true;
  });

  const cleaned = lines
    .join('\n')
    .replace(/Embed\s*$/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return cleaned.length > 20 ? cleaned : null;
}

function normalizeLyricsTokenText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\((?:rus|official|audio|video|lyrics|slowed|reverb|sped up|nightcore|feat\.?|ft\.?|prod\.?)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[&,+×x/]+/g, ' ')
    .replace(/[^a-zа-яё0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreLyricsCandidate(candidate, songName = '', artist = '', durationSec = 0) {
  const cTitleRaw = candidate.title || candidate.trackName || '';
  const cArtistRaw = candidate.artist || candidate.artistName || '';
  const cTitle = normalizeLyricsTokenText(cTitleRaw);
  const cArtist = normalizeLyricsTokenText(cArtistRaw);
  const sTitle = normalizeLyricsTokenText(songName);
  const sArtist = normalizeLyricsTokenText(artist);

  if (!cTitle) return 0;

  let score = 0;

  if (sTitle) {
    if (cTitle === sTitle) {
      score += 60;
    } else if (cTitle.includes(sTitle) || sTitle.includes(cTitle)) {
      score += 44;
    } else {
      const sWords = sTitle.split(' ').filter(w => w.length >= 2);
      const cWords = new Set(cTitle.split(' ').filter(w => w.length >= 2));
      const matched = sWords.filter(w => cWords.has(w) || cTitle.includes(w)).length;
      if (sWords.length > 0) score += Math.round((matched / sWords.length) * 38);
    }
  }

  if (sArtist) {
    if (cArtist === sArtist) {
      score += 40;
    } else if (cArtist.includes(sArtist) || sArtist.includes(cArtist)) {
      score += 34;
    } else {
      const sWords = sArtist.split(' ').filter(w => w.length >= 2);
      const matched = sWords.filter(w => cArtist.includes(w)).length;
      if (sWords.length > 0 && matched > 0) {
        score += Math.round((matched / sWords.length) * 30);
      }
    }
  }

  if (durationSec > 10 && candidate.duration > 10) {
    const diff = Math.abs(candidate.duration - durationSec);
    if (diff <= 4) score += 14;
    else if (diff <= 10) score += 8;
    else if (diff <= 20) score += 2;
    else if (diff > 45) score -= 12;
  }

  if (candidate.hasSynced || candidate.syncedLyrics) score += 10;
  if (candidate.source === 'Genius' && sTitle && score >= 40) score += 6;

  return Math.max(0, Math.round(score));
}

function fetchHttpsText(url, timeoutMs = 5000, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const mod = parsedUrl.protocol === 'http:' ? http : https;
    const req = mod.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8',
        'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
        ...extraHeaders
      }
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        return fetchHttpsText(nextUrl, timeoutMs, extraHeaders).then(resolve).catch(reject);
      }
      if (res.statusCode >= 400) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

async function fetchExternalText(url, headers = {}, timeoutMs = 6000) {
  const mergedHeaders = {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8',
    'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
    ...headers
  };

  if (electronNet && typeof electronNet.fetch === 'function') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await electronNet.fetch(url, {
        headers: mergedHeaders,
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      // Fallback to Node https.get if Chromium net.fetch fails
    } finally {
      clearTimeout(timer);
    }
  }

  return fetchHttpsText(url, timeoutMs, mergedHeaders);
}

async function fetchBinaryBufferWithMeta(url, timeoutMs = 15000) {
  if (electronNet && typeof electronNet.fetch === 'function') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await electronNet.fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      const ab = await res.arrayBuffer();
      return { buffer: Buffer.from(ab), contentType };
    } finally {
      clearTimeout(timer);
    }
  }
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'http:' ? http : https;
    const req = mod.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return fetchBinaryBufferWithMeta(new URL(res.headers.location, url).toString(), timeoutMs).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      const contentType = String(res.headers['content-type'] || '');
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType }));
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

async function fetchBinaryBuffer(url, timeoutMs = 15000) {
  const { buffer } = await fetchBinaryBufferWithMeta(url, timeoutMs);
  return buffer;
}

function parseHlsPlaylist(playlistText, baseUrl) {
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

function demuxMpegTsAudio(tsBuffer) {
  if (!tsBuffer || tsBuffer.length < 376 || tsBuffer[0] !== 0x47 || tsBuffer[188] !== 0x47) {
    return tsBuffer;
  }
  const PKT = 188;
  let pmtPid = -1;
  let audioPid = -1;
  const audioStreamTypes = new Set([0x0F, 0x03, 0x04, 0x11, 0x81]);
  const pesPayloads = [];
  const fallbackPesByPid = new Map();

  for (let off = 0; off + PKT <= tsBuffer.length; off += PKT) {
    if (tsBuffer[off] !== 0x47) continue;
    const pusi = Boolean(tsBuffer[off + 1] & 0x40);
    const pid = ((tsBuffer[off + 1] & 0x1F) << 8) | tsBuffer[off + 2];
    const afc = (tsBuffer[off + 3] >> 4) & 0x03;
    if (afc === 0 || afc === 2) continue;

    let pos = off + 4;
    if (afc === 3) {
      const adLen = tsBuffer[pos];
      pos += 1 + adLen;
    }
    if (pos >= off + PKT) continue;

    if (pid === 0x0000 && pmtPid === -1 && pusi) {
      const ptr = tsBuffer[pos];
      const sec = pos + 1 + ptr;
      if (sec + 12 <= off + PKT && tsBuffer[sec] === 0x00) {
        const secLen = ((tsBuffer[sec + 1] & 0x0F) << 8) | tsBuffer[sec + 2];
        const end = Math.min(off + PKT, sec + 3 + secLen - 4);
        for (let p = sec + 8; p + 4 <= end; p += 4) {
          const progNum = (tsBuffer[p] << 8) | tsBuffer[p + 1];
          if (progNum !== 0) {
            pmtPid = ((tsBuffer[p + 2] & 0x1F) << 8) | tsBuffer[p + 3];
            break;
          }
        }
      }
      continue;
    }

    if (pid === pmtPid && audioPid === -1 && pusi) {
      const ptr = tsBuffer[pos];
      const sec = pos + 1 + ptr;
      if (sec + 12 <= off + PKT && tsBuffer[sec] === 0x02) {
        const secLen = ((tsBuffer[sec + 1] & 0x0F) << 8) | tsBuffer[sec + 2];
        const infoLen = ((tsBuffer[sec + 10] & 0x0F) << 8) | tsBuffer[sec + 11];
        const end = Math.min(off + PKT, sec + 3 + secLen - 4);
        let p = sec + 12 + infoLen;
        while (p + 5 <= end) {
          const streamType = tsBuffer[p];
          const elemPid = ((tsBuffer[p + 1] & 0x1F) << 8) | tsBuffer[p + 2];
          const esInfoLen = ((tsBuffer[p + 3] & 0x0F) << 8) | tsBuffer[p + 4];
          if (audioStreamTypes.has(streamType)) {
            audioPid = elemPid;
            break;
          }
          p += 5 + esInfoLen;
        }
      }
      continue;
    }

    const extractPayload = () => {
      if (pusi && pos + 9 <= off + PKT && tsBuffer[pos] === 0x00 && tsBuffer[pos + 1] === 0x00 && tsBuffer[pos + 2] === 0x01) {
        const streamId = tsBuffer[pos + 3];
        const hdrLen = tsBuffer[pos + 8];
        const dataStart = pos + 9 + hdrLen;
        if (dataStart < off + PKT) {
          return { streamId, chunk: tsBuffer.subarray(dataStart, off + PKT) };
        }
        return null;
      }
      return { streamId: 0, chunk: tsBuffer.subarray(pos, off + PKT) };
    };

    if (audioPid !== -1) {
      if (pid === audioPid) {
        const extracted = extractPayload();
        if (extracted && extracted.chunk.length) pesPayloads.push(extracted.chunk);
      }
    } else if (pid !== 0x0000 && pid !== pmtPid) {
      const extracted = extractPayload();
      if (!extracted || !extracted.chunk.length) continue;
      if (pusi && extracted.streamId >= 0xC0 && extracted.streamId <= 0xDF) {
        const arr = fallbackPesByPid.get(pid) || [];
        arr.push(extracted.chunk);
        fallbackPesByPid.set(pid, arr);
      } else if (!pusi && fallbackPesByPid.has(pid)) {
        fallbackPesByPid.get(pid).push(extracted.chunk);
      }
    }
  }

  if (pesPayloads.length > 0) return Buffer.concat(pesPayloads);
  if (fallbackPesByPid.size > 0) {
    let best = [];
    for (const arr of fallbackPesByPid.values()) {
      if (arr.length > best.length) best = arr;
    }
    if (best.length > 0) return Buffer.concat(best);
  }
  return tsBuffer;
}

function detectAudioFormat(buf, fallbackContentType = '') {
  if (buf && buf.length >= 12) {
    const f4 = buf.subarray(4, 8).toString('ascii');
    if (f4 === 'ftyp' || f4 === 'moov' || f4 === 'moof' || f4 === 'styp') {
      return { mimeType: 'audio/mp4', ext: 'm4a' };
    }
    const f0 = buf.subarray(0, 4).toString('ascii');
    if (f0 === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WAVE') {
      return { mimeType: 'audio/wav', ext: 'wav' };
    }
    if (f0 === 'OggS') return { mimeType: 'audio/ogg', ext: 'ogg' };
    if (f0 === 'fLaC') return { mimeType: 'audio/flac', ext: 'flac' };
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      return { mimeType: 'audio/mpeg', ext: 'mp3' };
    }
    if (buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0) {
      return (buf[1] & 0x06) === 0x00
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

async function fetchHlsAudioBuffer(url, depth = 0) {
  const playlistText = await fetchExternalText(url, {}, 12000);
  const parsed = parseHlsPlaylist(playlistText, url);
  if (parsed.isMaster) {
    if (!parsed.variants.length || depth >= 2) throw new Error('Пустой HLS master-плейлист');
    return fetchHlsAudioBuffer(parsed.variants[0].url, depth + 1);
  }
  if (!parsed.segmentUrls.length) throw new Error('Пустой HLS-плейлист');

  let initBuf = null;
  if (parsed.initUrl) {
    initBuf = await fetchBinaryBuffer(parsed.initUrl, 15000);
  }

  const segBuffers = new Array(parsed.segmentUrls.length);
  const concurrency = 6;
  let nextIdx = 0;
  const worker = async () => {
    while (nextIdx < parsed.segmentUrls.length) {
      const idx = nextIdx++;
      segBuffers[idx] = await fetchBinaryBuffer(parsed.segmentUrls[idx], 15000);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, parsed.segmentUrls.length) }, worker));

  let merged;
  if (initBuf && initBuf.length > 0) {
    merged = Buffer.concat([initBuf, ...segBuffers]);
  } else {
    merged = Buffer.concat(segBuffers);
    if (merged.length >= 376 && merged[0] === 0x47 && merged[188] === 0x47) {
      merged = demuxMpegTsAudio(merged);
    }
  }
  const fmt = detectAudioFormat(merged, initBuf ? 'audio/mp4' : 'audio/mpeg');
  return {
    buffer: merged,
    mimeType: fmt.mimeType,
    ext: fmt.ext,
    isHls: true,
    isFmp4: Boolean(initBuf),
    segmentCount: segBuffers.length
  };
}

// ── Anti-DPI Local Bridge & Transparent Tunnel for Render Backend ───────────
const RENDER_BACKEND_HOST = 'music-backend-iyni.onrender.com';
const RENDER_CF_IPS = [
  '172.64.155.209',
  '172.64.144.1',
  '162.159.140.229',
  '104.18.32.1',
  '172.66.40.1'
];
let cfIpCursor = 0;

function nextCleanCfIp() {
  const ip = RENDER_CF_IPS[cfIpCursor % RENDER_CF_IPS.length];
  cfIpCursor = (cfIpCursor + 1) % RENDER_CF_IPS.length;
  return ip;
}

function splitTlsClientHello(buf) {
  if (!buf || buf.length <= 10 || buf[0] !== 0x16) return buf;
  const recVerMajor = buf[1];
  const recVerMinor = buf[2];
  const recLen = buf.readUInt16BE(3);
  if (buf.length < 5 + recLen) return buf;

  const hsPayload = buf.slice(5, 5 + recLen);
  const rest = buf.slice(5 + recLen);

  let splitPos = Math.min(25, Math.floor(recLen / 2));
  const sniIdx = hsPayload.indexOf(Buffer.from('onrender'));
  if (sniIdx !== -1) {
    splitPos = sniIdx + 3; // Split right inside "onrender" -> "onr" | "ender"
  } else {
    const hostIdx = hsPayload.indexOf(Buffer.from('music-backend'));
    if (hostIdx !== -1) splitPos = hostIdx + 5;
  }

  const part1 = hsPayload.slice(0, splitPos);
  const part2 = hsPayload.slice(splitPos);

  const hdr1 = Buffer.from([0x16, recVerMajor, recVerMinor, (part1.length >> 8) & 0xff, part1.length & 0xff]);
  const hdr2 = Buffer.from([0x16, recVerMajor, recVerMinor, (part2.length >> 8) & 0xff, part2.length & 0xff]);
  return Buffer.concat([hdr1, part1, hdr2, part2, rest]);
}

function createAntiDpiTlsSocket(targetHost = RENDER_BACKEND_HOST) {
  const cfIp = nextCleanCfIp();
  const rawSocket = net.connect({ host: cfIp, port: 443 });
  rawSocket.setNoDelay(true);

  let firstWrite = true;
  const dup = new Duplex({
    read() {},
    write(chunk, encoding, callback) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding);
      if (firstWrite && buf.length > 10 && buf[0] === 0x16) {
        firstWrite = false;
        return rawSocket.write(splitTlsClientHello(buf), callback);
      }
      return rawSocket.write(buf, callback);
    },
    final(callback) {
      rawSocket.end(callback);
    },
    destroy(err, callback) {
      rawSocket.destroy(err);
      callback(null);
    }
  });

  rawSocket.on('data', (d) => dup.push(d));
  rawSocket.on('end', () => dup.push(null));
  rawSocket.on('error', (err) => dup.destroy(err));
  rawSocket.on('close', () => dup.destroy());

  return tls.connect({
    socket: dup,
    servername: targetHost,
    ALPNProtocols: ['http/1.1']
  });
}

function configureAntiDpiSessionProxy(port) {
  if (!port) return;
  try {
    const pacScriptText = `function FindProxyForURL(url, host) {
      if (shExpMatch(host, "*.onrender.com") || host === "onrender.com") {
        return "PROXY 127.0.0.1:${port}; DIRECT";
      }
      return "DIRECT";
    }`;
    const pacUrl = 'data:application/x-ns-proxy-auto-config;base64,' + Buffer.from(pacScriptText).toString('base64');
    if (session && session.defaultSession && typeof session.defaultSession.setProxy === 'function') {
      session.defaultSession.setProxy({ pacScript: pacUrl }).then(() => {
        console.log(`[Anti-DPI Bridge] Chromium PAC proxy configured for *.onrender.com -> 127.0.0.1:${port}`);
      }).catch(() => {});
    }
  } catch (e) {
    console.warn('[Anti-DPI Bridge] PAC configuration warning:', e.message);
  }
}

function startAntiDpiBridge() {
  if (global.__GP_ANTI_DPI_BRIDGE) {
    if (global.__GP_BRIDGE_PORT) configureAntiDpiSessionProxy(global.__GP_BRIDGE_PORT);
    return global.__GP_ANTI_DPI_BRIDGE;
  }

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cache-Control, X-Requested-With'
  };

  const bridge = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    // Serve downloaded local AI ASR assets (strict whitelist, read-only, zero CORS friction)
    const reqPathOnly = String(req.url || '').split('?')[0];
    if (reqPathOnly.startsWith('/__gp_ai_models/')) {
      const requestedName = path.basename(decodeURIComponent(reqPathOnly.slice('/__gp_ai_models/'.length)));
      if (requestedName === 'ai-asr-worker.js') {
        const workerPath = path.join(global.__GP_HOT_DIR || __dirname, 'js', 'lyrics', 'ai-asr-worker.js');
        if (!fs.existsSync(workerPath)) {
          res.writeHead(404, { 'Content-Type': 'text/plain', ...corsHeaders });
          res.end('Worker not found');
          return;
        }
        try {
          const stat = fs.statSync(workerPath);
          res.writeHead(200, {
            'Content-Type': 'text/javascript; charset=utf-8',
            'Content-Length': stat.size,
            'Cache-Control': 'no-cache',
            ...corsHeaders
          });
          fs.createReadStream(workerPath).pipe(res);
        } catch (fsErr) {
          res.writeHead(500, { 'Content-Type': 'text/plain', ...corsHeaders });
          res.end(fsErr.message);
        }
        return;
      }
      const meta = AI_ASR_WHITELIST.get(requestedName);
      if (!meta || requestedName.includes('..') || requestedName.includes('/') || requestedName.includes('\\')) {
        res.writeHead(404, { 'Content-Type': 'text/plain', ...corsHeaders });
        res.end('Not Found');
        return;
      }
      const filePath = path.join(getAiAsrModelDir(), requestedName);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain', ...corsHeaders });
        res.end('Model file not installed');
        return;
      }
      try {
        const stat = fs.statSync(filePath);
        res.writeHead(200, {
          'Content-Type': meta.contentType,
          'Content-Length': stat.size,
          'Cache-Control': 'public, max-age=86400',
          ...corsHeaders
        });
        fs.createReadStream(filePath).pipe(res);
      } catch (fsErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain', ...corsHeaders });
        res.end(fsErr.message);
      }
      return;
    }

    const fwdHeaders = { ...req.headers, host: RENDER_BACKEND_HOST };
    delete fwdHeaders['origin'];
    delete fwdHeaders['referer'];

    const proxyReq = https.request({
      host: RENDER_BACKEND_HOST,
      port: 443,
      path: req.url,
      method: req.method,
      headers: fwdHeaders,
      createConnection: () => createAntiDpiTlsSocket(RENDER_BACKEND_HOST)
    }, (proxyRes) => {
      const outHeaders = { ...proxyRes.headers, ...corsHeaders };
      res.writeHead(proxyRes.statusCode || 200, outHeaders);
      proxyRes.pipe(res);
    });

    proxyReq.setTimeout(35000, () => {
      proxyReq.destroy(new Error('Gateway Timeout'));
    });

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json', ...corsHeaders });
        res.end(JSON.stringify({ status: 'error', message: err.message }));
      } else {
        res.end();
      }
    });

    req.pipe(proxyReq);
  });

  // WebSocket Upgrade Reverse Proxy (ws://127.0.0.1:19527/api -> wss://music-backend-iyni.onrender.com/api)
  bridge.on('upgrade', (req, clientSocket, head) => {
    clientSocket.setNoDelay(true);
    const tlsSock = createAntiDpiTlsSocket(RENDER_BACKEND_HOST);

    tlsSock.on('secureConnect', () => {
      let rawReq = `${req.method} ${req.url} HTTP/1.1\r\n`;
      const headers = { ...req.headers, host: RENDER_BACKEND_HOST };
      delete headers['origin'];
      for (const [k, v] of Object.entries(headers)) {
        if (v !== undefined) rawReq += `${k}: ${v}\r\n`;
      }
      rawReq += '\r\n';
      tlsSock.write(rawReq);
      if (head && head.length > 0) tlsSock.write(head);
      tlsSock.pipe(clientSocket);
      clientSocket.pipe(tlsSock);
    });

    const cleanupTunnel = () => {
      if (!clientSocket.destroyed) clientSocket.destroy();
      if (!tlsSock.destroyed) tlsSock.destroy();
    };
    tlsSock.on('error', cleanupTunnel);
    tlsSock.on('close', cleanupTunnel);
    clientSocket.on('error', cleanupTunnel);
    clientSocket.on('close', cleanupTunnel);
  });

  // HTTPS / WSS CONNECT Tunnel (for Chromium PAC proxy requests to *.onrender.com:443)
  bridge.on('connect', (req, clientSocket, head) => {
    clientSocket.setNoDelay(true);
    const [targetHost, targetPortStr] = (req.url || '').split(':');
    const targetPort = parseInt(targetPortStr, 10) || 443;
    const isRender = !targetHost || targetHost.endsWith('onrender.com');
    const connectHost = isRender ? nextCleanCfIp() : targetHost;

    const remoteSocket = net.connect({ host: connectHost, port: targetPort }, () => {
      remoteSocket.setNoDelay(true);
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');

      let firstClientData = true;
      const forwardClientChunk = (chunk) => {
        if (firstClientData && isRender && chunk && chunk.length > 10 && chunk[0] === 0x16) {
          firstClientData = false;
          return remoteSocket.write(splitTlsClientHello(chunk));
        }
        firstClientData = false;
        return remoteSocket.write(chunk);
      };

      if (head && head.length > 0) {
        forwardClientChunk(head);
      }

      clientSocket.on('data', (chunk) => {
        if (!forwardClientChunk(chunk)) clientSocket.pause();
      });
      remoteSocket.on('drain', () => clientSocket.resume());
      clientSocket.on('end', () => remoteSocket.end());
      remoteSocket.pipe(clientSocket);
    });

    remoteSocket.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => remoteSocket.destroy());
  });

  bridge.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      // Port 19527 is already bound locally; bind an ephemeral port for PAC while 19527 remains usable
      global.__GP_BRIDGE_PORT = 19527;
      configureAntiDpiSessionProxy(19527);
    } else {
      console.warn('[Anti-DPI Bridge] Server error:', err.message);
    }
  });

  try {
    bridge.listen(19527, '127.0.0.1', () => {
      const addr = bridge.address();
      const port = (addr && addr.port) || 19527;
      global.__GP_BRIDGE_PORT = port;
      console.log(`[Anti-DPI Bridge] Local proxy active on 127.0.0.1:${port}`);
      configureAntiDpiSessionProxy(port);
    });
    global.__GP_ANTI_DPI_BRIDGE = bridge;
  } catch (e) {
    console.warn('[Anti-DPI Bridge] Listen failed:', e.message);
  }

  return bridge;
}

ipcMain.handle('native-auth-request', async (event, { url, method = 'GET', headers = {}, body = null, timeoutMs = 45000 }) => {
  try {
    const bridgePort = global.__GP_BRIDGE_PORT || 19527;
    let targetUrl = String(url || '');
    if (targetUrl.includes('music-backend-iyni.onrender.com')) {
      targetUrl = targetUrl.replace(/^https?:\/\/music-backend-iyni\.onrender\.com/i, `http://127.0.0.1:${bridgePort}`);
    }
    const options = {
      method,
      headers: {
        'User-Agent': 'GlassPlayer/1.20.15 (Windows NT 10.0; Win64; x64)',
        ...headers
      },
      signal: AbortSignal.timeout(timeoutMs)
    };
    if (body) {
      options.body = typeof body === 'object' ? JSON.stringify(body) : body;
    }
    const response = await fetch(targetUrl, options);
    let data;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }
    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      data
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      statusText: err.message,
      error: err.message
    };
  }
});

// ── Dynamic Capsule, System Tray & Desktop Essentials State (v1.25.0) ───────
const CAPSULE_WIN_W = 464;
const CAPSULE_WIN_H = 204;
let capsuleWindow = null;
let capsulePointerCaptured = false;
let capsuleDragState = null;
let capsuleGlideToken = 0;
let capsuleReturnMode = 'normal'; // 'normal' | 'mini'
let isCapsuleTransitioning = false;
const windowDragStates = new WeakMap();
const windowOpacityTokens = new WeakMap();
let tray = null;
let isQuitting = false;
let isCapsuleActive = false;
let isCapsuleGhost = false;
let lastTraySignature = '';
let latestCapsuleState = {
  title: 'Ничего не играет',
  artist: 'GlassPlayer',
  isPlaying: false,
  progress: 0,
  currentTime: 0,
  duration: 0,
  liked: false,
  shuffle: false,
  repeatMode: 'off',
  volume: 80,
  muted: false,
  volFeedbackNonce: 0,
  coverUrl: '',
  lyricLine: ''
};
let latestCapsuleTheme = {
  shape: 'drop',
  anchor: 'top-center',
  customX: null,
  customY: null,
  surface: 'sync',
  locked: true,
  peekOnTrack: true,
  showLyrics: true,
  slimIdle: false,
  gamingEco: true,
  idleOpacity: 96,
  tone: 'dark',
  accent: '#ffffff',
  onAccent: '#0a0a0c',
  bg1: '#151620',
  bg2: '#0a0a0f',
  text: '#f5f5f7',
  blur: 24,
  bgImage: ''
};
const desktopPrefs = {
  minimizeToCapsule: false,
  closeToTray: false,
  startWithWindows: false,
  globalMediaKeys: true,
  gamingHotkeys: true,
  globalMuteShortcut: 'Alt+Shift+M'
};

function cancelCapsuleGlide() {
  capsuleGlideToken++;
}

function animateWindowOpacityGlobal(window, from, to, durationMs) {
  return new Promise((resolve) => {
    if (!window || window.isDestroyed() || typeof window.setOpacity !== 'function' || durationMs <= 0) {
      try { if (window && !window.isDestroyed() && typeof window.setOpacity === 'function') window.setOpacity(to); } catch (_) {}
      return resolve();
    }
    const token = (windowOpacityTokens.get(window) || 0) + 1;
    windowOpacityTokens.set(window, token);
    const startTime = Date.now();
    const stepMs = 16;
    const tick = () => {
      if (!window || window.isDestroyed() || windowOpacityTokens.get(window) !== token) return resolve();
      const progress = Math.min(1, (Date.now() - startTime) / durationMs);
      let ease;
      if (to < from) {
        // easeInOutQuad on fade-out
        ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      } else {
        // easeOutCubic on fade-in
        const t = progress - 1;
        ease = t * t * t + 1;
      }
      const value = Math.max(0, Math.min(1, from + (to - from) * ease));
      try { window.setOpacity(value); } catch (_) {}
      if (progress < 1) {
        setTimeout(tick, stepMs);
      } else {
        try { window.setOpacity(to); } catch (_) {}
        resolve();
      }
    };
    tick();
  });
}

function animateCapsuleBounds(win, targetBounds, durationMs = 240, onDone) {
  if (!win || win.isDestroyed() || !targetBounds) {
    if (typeof onDone === 'function') onDone();
    return;
  }
  const token = ++capsuleGlideToken;
  let startBounds;
  try {
    startBounds = win.getBounds();
  } catch (_) {
    if (typeof onDone === 'function') onDone();
    return;
  }
  const dx = targetBounds.x - startBounds.x;
  const dy = targetBounds.y - startBounds.y;
  if (durationMs <= 0 || (Math.abs(dx) < 2 && Math.abs(dy) < 2)) {
    try { win.setBounds({ x: Math.round(targetBounds.x), y: Math.round(targetBounds.y), width: CAPSULE_WIN_W, height: CAPSULE_WIN_H }, false); } catch (_) {}
    if (typeof onDone === 'function') onDone();
    return;
  }
  const startTime = Date.now();
  const step = () => {
    if (!win || win.isDestroyed() || capsuleGlideToken !== token) return;
    const progress = Math.min(1, (Date.now() - startTime) / durationMs);
    const t = progress - 1;
    const ease = t * t * t + 1; // easeOutCubic
    const curX = Math.round(startBounds.x + dx * ease);
    const curY = Math.round(startBounds.y + dy * ease);
    try {
      win.setBounds({ x: curX, y: curY, width: CAPSULE_WIN_W, height: CAPSULE_WIN_H }, false);
    } catch (_) {}
    if (progress < 1) {
      setTimeout(step, 16);
    } else {
      try { win.setBounds({ x: Math.round(targetBounds.x), y: Math.round(targetBounds.y), width: CAPSULE_WIN_W, height: CAPSULE_WIN_H }, false); } catch (_) {}
      if (typeof onDone === 'function') onDone();
    }
  };
  step();
}

function getCapsuleAnchorBounds(anchor = 'top-center', shape = 'drop', customPos = null, refDisplay = null) {
  const display = refDisplay || getCapsuleDisplay();
  const b = display.bounds;
  const wa = display.workArea || b;
  let x = Math.round(b.x + (b.width - CAPSULE_WIN_W) / 2);
  let y = (shape === 'drop') ? b.y : b.y + 4;

  if (anchor === 'custom' && customPos && typeof customPos.x === 'number' && typeof customPos.y === 'number') {
    const minX = wa.x - 16;
    const maxX = wa.x + wa.width - CAPSULE_WIN_W + 16;
    const minY = wa.y - 8;
    const maxY = wa.y + wa.height - 64;
    x = Math.max(minX, Math.min(Math.round(customPos.x), maxX));
    y = Math.max(minY, Math.min(Math.round(customPos.y), maxY));
  } else if (anchor === 'top-left') {
    x = b.x + 6;
    y = b.y + 6;
  } else if (anchor === 'top-right') {
    x = b.x + b.width - CAPSULE_WIN_W - 6;
    y = b.y + 6;
  } else if (anchor === 'bottom-center') {
    x = Math.round(b.x + (b.width - CAPSULE_WIN_W) / 2);
    y = wa.y + wa.height - CAPSULE_WIN_H - 4;
  }

  return { x: Math.round(x), y: Math.round(y), width: CAPSULE_WIN_W, height: CAPSULE_WIN_H };
}

function getActiveAppDir() {
  return global.__GP_HOT_DIR || __dirname;
}

function getCapsuleDisplay() {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      return screen.getDisplayMatching(mainWindow.getBounds());
    }
  } catch (_) {}
  return screen.getPrimaryDisplay();
}

function positionCapsuleWindow(win, anchor = 'top-center', shape = 'drop', { animate = false, customPos = null, display = null, onDone = null } = {}) {
  if (!win || win.isDestroyed()) return;
  const resolvedCustom = customPos || (
    typeof latestCapsuleTheme.customX === 'number' && typeof latestCapsuleTheme.customY === 'number'
      ? { x: latestCapsuleTheme.customX, y: latestCapsuleTheme.customY }
      : null
  );
  const target = getCapsuleAnchorBounds(anchor, shape, resolvedCustom, display);
  if (animate) {
    animateCapsuleBounds(win, target, 240, onDone);
    return;
  }
  cancelCapsuleGlide();
  try {
    win.setBounds(target, false);
  } catch (_) {
    try { win.setPosition(target.x, target.y); } catch (__) {}
  }
  if (typeof onDone === 'function') onDone();
}

function createCapsuleWindow() {
  if (capsuleWindow && !capsuleWindow.isDestroyed()) return capsuleWindow;
  const activeDir = getActiveAppDir();
  const preloadPath = fs.existsSync(path.join(activeDir, 'capsule-preload.js'))
    ? path.join(activeDir, 'capsule-preload.js')
    : path.join(__dirname, 'capsule-preload.js');
  const htmlPath = fs.existsSync(path.join(activeDir, 'capsule.html'))
    ? path.join(activeDir, 'capsule.html')
    : path.join(__dirname, 'capsule.html');

  capsuleWindow = new BrowserWindow({
    width: CAPSULE_WIN_W,
    height: CAPSULE_WIN_H,
    transparent: true,
    frame: false,
    hasShadow: false,
    thickFrame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  try { capsuleWindow.setAlwaysOnTop(true, 'screen-saver'); } catch (_) {}
  try { capsuleWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch (_) {}
  try { capsuleWindow.setIgnoreMouseEvents(true, { forward: true }); } catch (_) {}

  capsuleWindow.loadFile(htmlPath);
  capsuleWindow.webContents.on('did-finish-load', () => {
    if (!capsuleWindow || capsuleWindow.isDestroyed()) return;
    sendToWindow(capsuleWindow, 'capsule-theme-update', latestCapsuleTheme);
    sendToWindow(capsuleWindow, 'capsule-state-update', latestCapsuleState);
    sendToWindow(capsuleWindow, 'capsule-ghost-changed', isCapsuleGhost);
  });

  capsuleWindow.on('closed', () => {
    capsuleWindow = null;
  });

  return capsuleWindow;
}

function applyMainWindowModeSilently(window, state, targetMini) {
  if (!window || window.isDestroyed() || !state) return;
  const nextMini = Boolean(targetMini);
  if (nextMini === Boolean(state.isMiniPlayer)) {
    if (nextMini) enforceMiniPlayerOnTop(window);
    return;
  }

  if (nextMini) {
    state.wasMaximized = window.isMaximized();
    state.normalBounds = state.wasMaximized ? window.getNormalBounds() : window.getBounds();
    state.isMiniPlayer = true;
    if (state.wasMaximized) window.unmaximize();

    const newWidth = 370;
    const newHeight = 110;
    let targetBounds = null;
    if (state.miniBounds && typeof state.miniBounds.x === 'number' && typeof state.miniBounds.y === 'number') {
      try {
        const display = screen.getDisplayMatching({ x: state.miniBounds.x, y: state.miniBounds.y, width: newWidth, height: newHeight });
        const wa = display.workArea;
        targetBounds = {
          x: Math.round(Math.max(wa.x, Math.min(state.miniBounds.x, wa.x + wa.width - newWidth))),
          y: Math.round(Math.max(wa.y, Math.min(state.miniBounds.y, wa.y + wa.height - newHeight))),
          width: newWidth,
          height: newHeight
        };
      } catch (_) {}
    }
    if (!targetBounds) {
      const currentBounds = window.getBounds();
      try {
        const display = screen.getDisplayMatching(currentBounds);
        const wa = display.workArea;
        targetBounds = {
          x: Math.round(wa.x + wa.width - newWidth - 28),
          y: Math.round(wa.y + wa.height - newHeight - 28),
          width: newWidth,
          height: newHeight
        };
      } catch (_) {
        targetBounds = {
          x: Math.round(currentBounds.x + (currentBounds.width - newWidth) / 2),
          y: Math.round(currentBounds.y + (currentBounds.height - newHeight) / 2),
          width: newWidth,
          height: newHeight
        };
      }
    }

    window.setResizable(true);
    window.setMinimumSize(newWidth, newHeight);
    window.setMaximumSize(newWidth, newHeight);
    enforceMiniPlayerOnTop(window);
    sendToWindow(window, 'mini-player-toggled', true);
    window.setBounds(targetBounds);
    try { window.setContentSize(newWidth, newHeight); } catch (_) {}
  } else {
    try { state.miniBounds = window.getBounds(); } catch (_) {}
    state.isMiniPlayer = false;
    releaseMiniPlayerOnTop(window);
    window.setResizable(true);
    window.setMaximumSize(0, 0);
    try {
      const maxCheck = window.getMaximumSize();
      if (Array.isArray(maxCheck) && maxCheck[0] > 0 && maxCheck[0] < 1000) {
        window.setMaximumSize(16384, 16384);
      }
    } catch (_) {}
    window.setMinimumSize(...NORMAL_MINIMUM_SIZE);
    sendToWindow(window, 'mini-player-toggled', false);
    if (state.normalBounds) {
      window.setBounds(state.normalBounds);
    } else {
      window.setSize(1100, 750);
      window.center();
    }
    if (state.wasMaximized) window.maximize();
    state.wasMaximized = false;
  }
}

async function enterCapsuleMode() {
  if (isCapsuleTransitioning) return;
  isCapsuleTransitioning = true;
  const win = createCapsuleWindow();
  const mainState = (mainWindow && !mainWindow.isDestroyed()) ? windowStates.get(mainWindow) : null;
  capsuleReturnMode = mainState?.isMiniPlayer ? 'mini' : 'normal';

  isCapsuleActive = true;
  isCapsuleGhost = false;
  capsulePointerCaptured = false;

  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      // Release mini-player topmost BEFORE hiding so Win32 DWM never leaves an unclickable ghost surface
      if (mainState?.isMiniPlayer) {
        releaseMiniPlayerOnTop(mainWindow);
      }
      if (mainWindow.isVisible()) {
        sendToWindow(mainWindow, 'window-reveal', { phase: 'exiting' });
        await animateWindowOpacityGlobal(mainWindow, 1, 0, 150);
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        try { mainWindow.hide(); } catch (_) {}
        try { mainWindow.setOpacity(1); } catch (_) {}
        const gamingEco = latestCapsuleTheme.gamingEco !== false;
        sendToWindow(mainWindow, 'window-mode-changed', { mode: 'capsule', gamingEco });
      }
    }

    positionCapsuleWindow(win, latestCapsuleTheme.anchor, latestCapsuleTheme.shape);
    try { win.setFocusable(false); } catch (_) {}
    try { win.setIgnoreMouseEvents(true, { forward: true }); } catch (_) {}
    try { win.setOpacity(0); } catch (_) {}
    sendToWindow(win, 'capsule-theme-update', latestCapsuleTheme);
    sendToWindow(win, 'capsule-state-update', latestCapsuleState);
    sendToWindow(win, 'capsule-ghost-changed', false);
    sendToWindow(win, 'capsule-lifecycle-phase', 'entering');
    try { win.showInactive(); } catch (_) { win.show(); }
    try { win.setAlwaysOnTop(true, 'screen-saver'); } catch (_) {}

    // Win32 input-surface refresh nudge (avoids Electron issue #56379 dead clicks after hide/show)
    setImmediate(() => {
      if (!win || win.isDestroyed()) return;
      try {
        const b = win.getBounds();
        win.setBounds({ ...b, width: b.width - 1 }, false);
        win.setBounds(b, false);
        win.setAlwaysOnTop(true, 'screen-saver');
      } catch (_) {}
    });

    await animateWindowOpacityGlobal(win, 0, 1, 190);
  } finally {
    try { if (win && !win.isDestroyed()) win.setOpacity(1); } catch (_) {}
    isCapsuleTransitioning = false;
    refreshTrayMenu(true);
  }
}

async function exitCapsuleMode(opts = {}) {
  if (isCapsuleTransitioning) return;
  isCapsuleTransitioning = true;

  let targetMode = opts?.targetMode || 'previous';
  if (opts && typeof opts.openMini === 'boolean') {
    targetMode = opts.openMini ? 'mini' : 'normal';
  }
  const wantMini = targetMode === 'mini'
    ? true
    : (targetMode === 'normal' ? false : (capsuleReturnMode === 'mini'));

  isCapsuleActive = false;
  isCapsuleGhost = false;
  capsulePointerCaptured = false;
  capsuleDragState = null;
  cancelCapsuleGlide();

  try {
    if (capsuleWindow && !capsuleWindow.isDestroyed() && capsuleWindow.isVisible()) {
      sendToWindow(capsuleWindow, 'capsule-lifecycle-phase', 'exiting');
      await animateWindowOpacityGlobal(capsuleWindow, 1, 0, 140);
      try { capsuleWindow.hide(); } catch (_) {}
      try { capsuleWindow.setOpacity(1); } catch (_) {}
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      const state = windowStates.get(mainWindow);
      try { mainWindow.setOpacity(0); } catch (_) {}
      if (state && wantMini !== Boolean(state.isMiniPlayer)) {
        applyMainWindowModeSilently(mainWindow, state, wantMini);
      } else if (wantMini) {
        enforceMiniPlayerOnTop(mainWindow);
      }
      sendToWindow(mainWindow, 'window-mode-changed', { mode: wantMini ? 'mini' : 'normal', gamingEco: wantMini });

      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      sendToWindow(mainWindow, 'window-reveal', { phase: 'entering' });
      await animateWindowOpacityGlobal(mainWindow, 0, 1, 200);
    }
  } finally {
    try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setOpacity(1); } catch (_) {}
    isCapsuleTransitioning = false;
    refreshTrayMenu(true);
  }
}

function restoreMainFromTray() {
  if (isCapsuleActive) {
    exitCapsuleMode({ targetMode: 'normal' });
    return;
  }
  const win = getPrimaryWindow();
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  try { win.setOpacity(0); } catch (_) {}
  win.show();
  win.focus();
  sendToWindow(win, 'window-reveal', { phase: 'entering' });
  animateWindowOpacityGlobal(win, 0, 1, 180);
}

function refreshTrayMenu(force = false) {
  if (!tray || tray.isDestroyed()) return;
  const sig = `${latestCapsuleState.title || ''}|${latestCapsuleState.artist || ''}|${latestCapsuleState.isPlaying ? 1 : 0}|${isCapsuleActive ? 1 : 0}|${isCapsuleGhost ? 1 : 0}`;
  if (!force && sig === lastTraySignature) return;
  lastTraySignature = sig;

  const trackLabel = latestCapsuleState.title && latestCapsuleState.title !== 'Ничего не играет'
    ? `${latestCapsuleState.title} — ${latestCapsuleState.artist || 'GlassPlayer'}`
    : 'GlassPlayer — ничего не играет';
  const truncated = trackLabel.length > 44 ? `${trackLabel.slice(0, 41)}...` : trackLabel;

  const menu = Menu.buildFromTemplate([
    { label: truncated, enabled: false },
    { type: 'separator' },
    {
      label: latestCapsuleState.isPlaying ? 'Пауза' : 'Воспроизведение',
      click: () => sendToPrimaryWindow('global-media-action', 'play-pause')
    },
    {
      label: 'Следующий трек',
      click: () => sendToPrimaryWindow('global-media-action', 'next')
    },
    {
      label: 'Предыдущий трек',
      click: () => sendToPrimaryWindow('global-media-action', 'prev')
    },
    { type: 'separator' },
    {
      label: 'Открыть GlassPlayer',
      click: () => restoreMainFromTray()
    },
    {
      label: 'Динамическая капсула',
      type: 'checkbox',
      checked: isCapsuleActive,
      click: () => {
        if (isCapsuleActive) exitCapsuleMode();
        else enterCapsuleMode();
      }
    },
    {
      label: 'Мини-плеер',
      click: () => {
        if (isCapsuleActive) {
          exitCapsuleMode({ openMini: true });
          return;
        }
        const win = getPrimaryWindow();
        if (!win) {
          createWindow();
          return;
        }
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
        const st = windowStates.get(win);
        if (st && !st.isMiniPlayer) {
          ipcMain.emit('toggle-mini-player', { sender: win.webContents });
        }
      }
    },
    {
      label: 'Прозрачный клик (Ghost Mode)',
      type: 'checkbox',
      checked: isCapsuleGhost,
      enabled: isCapsuleActive,
      click: () => toggleCapsuleGhostMode()
    },
    { type: 'separator' },
    {
      label: 'Выход',
      click: () => {
        isQuitting = true;
        if (capsuleWindow && !capsuleWindow.isDestroyed()) {
          capsuleWindow.destroy();
          capsuleWindow = null;
        }
        if (tray && !tray.isDestroyed()) {
          tray.destroy();
          tray = null;
        }
        app.quit();
      }
    }
  ]);

  try { tray.setContextMenu(menu); } catch (_) {}
  try { tray.setToolTip(`GlassPlayer — ${truncated}`); } catch (_) {}
}

function initSystemTray() {
  if (tray || typeof Tray !== 'function') return;
  try {
    const activeDir = getActiveAppDir();
    const candidateIcon = fs.existsSync(path.join(activeDir, 'assets', 'icon.png'))
      ? path.join(activeDir, 'assets', 'icon.png')
      : path.join(__dirname, 'assets', 'icon.png');
    if (!fs.existsSync(candidateIcon)) return;
    const icon = nativeImage.createFromPath(candidateIcon).resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    tray.on('click', () => restoreMainFromTray());
    refreshTrayMenu(true);
  } catch (err) {
    console.warn('[System Tray] Failed to initialize:', err.message);
  }
}

function toggleCapsuleGhostMode() {
  isCapsuleGhost = !isCapsuleGhost;
  capsulePointerCaptured = false;
  if (capsuleWindow && !capsuleWindow.isDestroyed()) {
    try { capsuleWindow.setFocusable(false); } catch (_) {}
    try { capsuleWindow.setIgnoreMouseEvents(true, { forward: true }); } catch (_) {}
    sendToWindow(capsuleWindow, 'capsule-ghost-changed', isCapsuleGhost);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    sendToWindow(mainWindow, 'capsule-prefs-updated', { ghost: isCapsuleGhost });
  }
  refreshTrayMenu(true);
}

function registerGlobalMediaShortcuts() {
  if (!globalShortcut || typeof globalShortcut.register !== 'function') return;
  try { globalShortcut.unregisterAll(); } catch (_) {}

  const safeReg = (accel, fn) => {
    try {
      globalShortcut.register(accel, fn);
    } catch (err) {
      console.warn(`[GlobalShortcut] Could not bind ${accel}:`, err.message);
    }
  };

  if (desktopPrefs.globalMediaKeys) {
    safeReg('MediaPlayPause', () => sendToPrimaryWindow('global-media-action', 'play-pause'));
    safeReg('MediaNextTrack', () => sendToPrimaryWindow('global-media-action', 'next'));
    safeReg('MediaPreviousTrack', () => sendToPrimaryWindow('global-media-action', 'prev'));
    safeReg('MediaStop', () => sendToPrimaryWindow('global-media-action', 'stop'));
  }

  if (desktopPrefs.gamingHotkeys) {
    safeReg('Alt+Shift+P', () => sendToPrimaryWindow('global-media-action', 'play-pause'));
    safeReg('Alt+Shift+Right', () => sendToPrimaryWindow('global-media-action', 'next'));
    safeReg('Alt+Shift+Left', () => sendToPrimaryWindow('global-media-action', 'prev'));
    safeReg('Alt+Shift+L', () => sendToPrimaryWindow('global-media-action', 'toggle-like'));
    safeReg('Alt+Shift+Up', () => sendToPrimaryWindow('global-media-action', 'volume-up'));
    safeReg('Alt+Shift+Down', () => sendToPrimaryWindow('global-media-action', 'volume-down'));
    safeReg(desktopPrefs.globalMuteShortcut || 'Alt+Shift+M', () => sendToPrimaryWindow('global-media-action', 'toggle-mute'));
    safeReg('Alt+Shift+C', () => {
      if (isCapsuleActive) exitCapsuleMode({ targetMode: 'previous' });
      else enterCapsuleMode();
    });
    safeReg('Alt+Shift+G', () => {
      if (isCapsuleActive) toggleCapsuleGhostMode();
    });
  }
}

function registerIpcHandlers() {
  if (ipcHandlersRegistered) return;
  ipcHandlersRegistered = true;

  ipcMain.handle('get-main-capabilities', () => ({
    version: app.getVersion(),
    isHotLoaded: Boolean(global.__GP_HOT_BOOTSTRAPPED),
    hasBgGallery: true,
    hasCapsule: true,
    hasTray: Boolean(tray),
    hasGlobalShortcuts: true
  }));

  ipcMain.on('relaunch-app', () => {
    isQuitting = true;
    try {
      app.relaunch();
      app.exit(0);
    } catch (err) {
      console.error('[Relaunch Error]:', err.message);
    }
  });

  ipcMain.on('window-minimize', async (event) => {
    const win = getEventWindow(event);
    if (!win) return;
    if (desktopPrefs.minimizeToCapsule && win === mainWindow) {
      enterCapsuleMode();
      return;
    }
    try {
      sendToWindow(win, 'window-reveal', { phase: 'exiting' });
      await animateWindowOpacityGlobal(win, 1, 0, 140);
      if (!win.isDestroyed()) {
        win.minimize();
        // Reset opacity after OS minimizes so restore starts cleanly
        setTimeout(() => {
          if (!win.isDestroyed() && !win.isMinimized()) {
            try { win.setOpacity(1); } catch (_) {}
          }
        }, 250);
      }
    } catch (_) {
      try { if (!win.isDestroyed()) { win.setOpacity(1); win.minimize(); } } catch (__) {}
    }
  });

  ipcMain.on('window-maximize', (event) => {
    const window = getEventWindow(event);
    if (!window) return;
    if (window.isMaximized()) {
      window.unmaximize();
    } else {
      window.maximize();
    }
  });

  ipcMain.on('window-close', (event) => {
    const win = getEventWindow(event);
    if (!win) return;
    if (desktopPrefs.closeToTray && !isQuitting && win === mainWindow) {
      sendToWindow(win, 'window-mode-changed', { mode: 'minimized', gamingEco: true });
      win.hide();
      return;
    }
    win.close();
  });

  // ── Smooth DPI-Safe Custom Window Drag (eliminates DWM/transparent shake) ──
  ipcMain.on('window-drag-start', (event) => {
    const win = getEventWindow(event);
    if (!win) return;
    try {
      const cursor = screen.getCursorScreenPoint();
      const bounds = win.getBounds();
      const wasMaximized = win.isMaximized();
      windowDragStates.set(win, {
        startCursorX: cursor.x,
        startCursorY: cursor.y,
        offsetX: cursor.x - bounds.x,
        offsetY: cursor.y - bounds.y,
        width: bounds.width,
        height: bounds.height,
        wasMaximized,
        ratioX: Math.max(0.1, Math.min(0.9, (cursor.x - bounds.x) / Math.max(1, bounds.width)))
      });
    } catch (_) {}
  });

  ipcMain.on('window-drag-move', (event) => {
    const win = getEventWindow(event);
    if (!win) return;
    const drag = windowDragStates.get(win);
    if (!drag) return;
    try {
      const cursor = screen.getCursorScreenPoint();
      if (drag.wasMaximized) {
        if (Math.hypot(cursor.x - drag.startCursorX, cursor.y - drag.startCursorY) < 6) return;
        win.unmaximize();
        const nb = win.getBounds();
        drag.wasMaximized = false;
        drag.width = nb.width;
        drag.height = nb.height;
        drag.offsetX = Math.round(nb.width * drag.ratioX);
        drag.offsetY = Math.min(24, Math.max(8, drag.offsetY));
      }
      const nextX = Math.round(cursor.x - drag.offsetX);
      const nextY = Math.round(cursor.y - drag.offsetY);
      win.setBounds({ x: nextX, y: nextY, width: drag.width, height: drag.height }, false);
    } catch (_) {}
  });

  ipcMain.on('window-drag-end', (event) => {
    const win = getEventWindow(event);
    if (!win) return;
    windowDragStates.delete(win);
  });

  // ── Dynamic Capsule IPC Handlers ──
  ipcMain.on('toggle-capsule-mode', () => {
    if (isCapsuleActive) exitCapsuleMode({ targetMode: 'previous' });
    else enterCapsuleMode();
  });

  ipcMain.on('enter-capsule-mode', () => {
    enterCapsuleMode();
  });

  ipcMain.on('exit-capsule-mode', (_event, opts) => {
    exitCapsuleMode(opts || { targetMode: 'previous' });
  });

  ipcMain.on('capsule-state-sync', (_event, state) => {
    if (!state || typeof state !== 'object') return;
    latestCapsuleState = { ...latestCapsuleState, ...state };
    if (capsuleWindow && !capsuleWindow.isDestroyed()) {
      sendToWindow(capsuleWindow, 'capsule-state-update', latestCapsuleState);
    }
    refreshTrayMenu(false);
  });

  ipcMain.on('capsule-theme-sync', (_event, tokens) => {
    if (!tokens || typeof tokens !== 'object') return;
    const prevAnchor = latestCapsuleTheme.anchor;
    const prevShape = latestCapsuleTheme.shape;
    latestCapsuleTheme = { ...latestCapsuleTheme, ...tokens };
    if (capsuleWindow && !capsuleWindow.isDestroyed()) {
      const shouldAnimateMove = capsuleWindow.isVisible() && !capsuleDragState && (prevAnchor !== latestCapsuleTheme.anchor || prevShape !== latestCapsuleTheme.shape);
      if (!capsuleDragState) {
        positionCapsuleWindow(capsuleWindow, latestCapsuleTheme.anchor, latestCapsuleTheme.shape, { animate: shouldAnimateMove });
      }
      sendToWindow(capsuleWindow, 'capsule-theme-update', latestCapsuleTheme);
    }
  });

  ipcMain.on('capsule-pointer-capture', (_event, interactive) => {
    if (!capsuleWindow || capsuleWindow.isDestroyed()) return;
    if (isCapsuleGhost) {
      if (capsulePointerCaptured) {
        capsulePointerCaptured = false;
      }
      try { capsuleWindow.setFocusable(false); } catch (_) {}
      try { capsuleWindow.setIgnoreMouseEvents(true, { forward: true }); } catch (_) {}
      return;
    }
    const wantCapture = Boolean(interactive);
    if (wantCapture === capsulePointerCaptured) return;
    capsulePointerCaptured = wantCapture;
    try {
      if (wantCapture) {
        capsuleWindow.setFocusable(true);
        capsuleWindow.setIgnoreMouseEvents(false);
      } else {
        capsuleWindow.setIgnoreMouseEvents(true, { forward: true });
        capsuleWindow.setFocusable(false);
      }
    } catch (_) {}
  });

  ipcMain.on('capsule-toggle-ghost', () => {
    toggleCapsuleGhostMode();
  });

  ipcMain.on('capsule-drag-start', () => {
    if (!capsuleWindow || capsuleWindow.isDestroyed()) return;
    cancelCapsuleGlide();
    try {
      const cursor = screen.getCursorScreenPoint();
      const b = capsuleWindow.getBounds();
      capsuleDragState = {
        offsetX: cursor.x - b.x,
        offsetY: cursor.y - b.y
      };
    } catch (_) {}
  });

  ipcMain.on('capsule-drag-move', () => {
    if (!capsuleWindow || capsuleWindow.isDestroyed() || !capsuleDragState) return;
    try {
      const cursor = screen.getCursorScreenPoint();
      const nextX = Math.round(cursor.x - capsuleDragState.offsetX);
      const nextY = Math.round(cursor.y - capsuleDragState.offsetY);
      capsuleWindow.setBounds({ x: nextX, y: nextY, width: CAPSULE_WIN_W, height: CAPSULE_WIN_H }, false);
    } catch (_) {}
  });

  ipcMain.on('capsule-drag-end', () => {
    capsuleDragState = null;
  });

  ipcMain.on('capsule-drag-delta', (_event, payload) => {
    if (!capsuleWindow || capsuleWindow.isDestroyed() || !payload) return;
    const b = capsuleWindow.getBounds();
    const dx = Number(payload.dx) || 0;
    const dy = Number(payload.dy) || 0;
    try {
      capsuleWindow.setBounds({
        x: Math.round(b.x + dx),
        y: Math.round(b.y + dy),
        width: CAPSULE_WIN_W,
        height: CAPSULE_WIN_H
      }, false);
    } catch (_) {}
  });

  ipcMain.on('capsule-snap-anchor', () => {
    if (!capsuleWindow || capsuleWindow.isDestroyed()) return;
    const b = capsuleWindow.getBounds();
    const display = screen.getDisplayMatching(b) || screen.getPrimaryDisplay();
    const db = display.bounds;
    const cx = b.x + b.width / 2;
    const relX = (cx - db.x) / Math.max(1, db.width);
    const distFromTop = b.y - db.y;

    // Magnetic top-center dock zone: glides cleanly into top-center & morphs back into Drop
    const inTopCenterDockZone = (relX >= 0.38 && relX <= 0.62 && distFromTop <= 56);

    if (inTopCenterDockZone) {
      latestCapsuleTheme.anchor = 'top-center';
      latestCapsuleTheme.customX = null;
      latestCapsuleTheme.customY = null;
      const target = getCapsuleAnchorBounds('top-center', latestCapsuleTheme.shape, null, display);
      animateCapsuleBounds(capsuleWindow, target, 240, () => {
        if (!capsuleWindow || capsuleWindow.isDestroyed()) return;
        sendToWindow(capsuleWindow, 'capsule-dock-settled', { anchor: 'top-center' });
        sendToWindow(capsuleWindow, 'capsule-theme-update', latestCapsuleTheme);
      });
      if (mainWindow && !mainWindow.isDestroyed()) {
        sendToWindow(mainWindow, 'capsule-prefs-updated', { anchor: 'top-center', customX: null, customY: null });
      }
      return;
    }

    // Free positioning anywhere on screen, smoothly settled & clamped inside workArea
    const clamped = getCapsuleAnchorBounds('custom', 'pill', { x: b.x, y: b.y }, display);
    latestCapsuleTheme.anchor = 'custom';
    latestCapsuleTheme.customX = clamped.x;
    latestCapsuleTheme.customY = clamped.y;
    animateCapsuleBounds(capsuleWindow, clamped, 190, () => {
      if (!capsuleWindow || capsuleWindow.isDestroyed()) return;
      sendToWindow(capsuleWindow, 'capsule-dock-settled', { anchor: 'custom' });
      sendToWindow(capsuleWindow, 'capsule-theme-update', latestCapsuleTheme);
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      sendToWindow(mainWindow, 'capsule-prefs-updated', { anchor: 'custom', customX: clamped.x, customY: clamped.y });
    }
  });

  ipcMain.on('capsule-action', (_event, payload) => {
    if (!payload || !payload.type) return;
    if (payload.type === 'restore-main') {
      exitCapsuleMode({ targetMode: 'normal' });
      return;
    }
    if (payload.type === 'open-mini') {
      exitCapsuleMode({ targetMode: 'mini' });
      return;
    }
    if (payload.type === 'toggle-ghost') {
      toggleCapsuleGhostMode();
      return;
    }
    if (payload.type === 'toggle-lock') {
      latestCapsuleTheme.locked = !latestCapsuleTheme.locked;
      if (capsuleWindow && !capsuleWindow.isDestroyed()) {
        sendToWindow(capsuleWindow, 'capsule-theme-update', latestCapsuleTheme);
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        sendToWindow(mainWindow, 'capsule-prefs-updated', { locked: latestCapsuleTheme.locked });
      }
      return;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      sendToWindow(mainWindow, 'capsule-action', payload);
    }
  });

  ipcMain.handle('set-global-mute-shortcut', (_event, shortcutStr) => {
    const next = String(shortcutStr || '').trim();
    if (!next || next.length > 48) {
      return { ok: false, shortcut: desktopPrefs.globalMuteShortcut, error: 'Некорректная комбинация клавиш' };
    }
    const prev = desktopPrefs.globalMuteShortcut;
    desktopPrefs.globalMuteShortcut = next;
    registerGlobalMediaShortcuts();
    if (desktopPrefs.gamingHotkeys && globalShortcut && typeof globalShortcut.isRegistered === 'function' && !globalShortcut.isRegistered(next)) {
      desktopPrefs.globalMuteShortcut = prev;
      registerGlobalMediaShortcuts();
      return { ok: false, shortcut: prev, error: `Комбинация ${next} занята системой или другой программой` };
    }
    return { ok: true, shortcut: next };
  });

  ipcMain.on('update-desktop-prefs', (_event, prefs) => {
    if (!prefs || typeof prefs !== 'object') return;
    if (typeof prefs.minimizeToCapsule === 'boolean') desktopPrefs.minimizeToCapsule = prefs.minimizeToCapsule;
    if (typeof prefs.closeToTray === 'boolean') desktopPrefs.closeToTray = prefs.closeToTray;
    if (typeof prefs.startWithWindows === 'boolean') desktopPrefs.startWithWindows = prefs.startWithWindows;
    if (typeof prefs.globalMediaKeys === 'boolean') desktopPrefs.globalMediaKeys = prefs.globalMediaKeys;
    if (typeof prefs.gamingHotkeys === 'boolean') desktopPrefs.gamingHotkeys = prefs.gamingHotkeys;
    if (typeof prefs.globalMuteShortcut === 'string' && prefs.globalMuteShortcut.trim()) {
      desktopPrefs.globalMuteShortcut = prefs.globalMuteShortcut.trim();
    }
    registerGlobalMediaShortcuts();
    if (typeof prefs.startWithWindows === 'boolean' && app.isPackaged) {
      try {
        app.setLoginItemSettings({ openAtLogin: prefs.startWithWindows });
      } catch (_) {}
    }
  });

  ipcMain.on('update-presence', (event, trackData) => {
    if (!rpcClient || !rpcConnected) return;

    if (!trackData || trackData.isCleared) {
      try {
        rpcClient.clearActivity().catch(() => {});
      } catch (err) {}
      return;
    }

    try {
      const activity = {
        largeImageKey: trackData.artwork_url || 'glassplayer_logo',
        largeImageText: 'GlassPlayer',
        instance: false,
      };

      if (trackData.isPaused) {
        activity.details = `[На паузе] ${trackData.title || 'Unknown'}`;
        activity.state = trackData.artist || 'Unknown';
        activity.smallImageKey = 'pause_icon';
        activity.smallImageText = 'На паузе';
      } else {
        activity.details = trackData.title || 'Unknown';
        activity.state = trackData.artist || 'Unknown';
        activity.smallImageKey = 'play_icon';
        activity.smallImageText = 'Воспроизведение';

        if (trackData.position !== undefined && trackData.duration) {
          const now = Date.now();
          activity.startTimestamp = Math.floor(now - (trackData.position * 1000));
          if (trackData.duration > trackData.position) {
            activity.endTimestamp = Math.floor(now + ((trackData.duration - trackData.position) * 1000));
          }
        }
      }

      // Add clickable buttons for Discord profile viewers (up to 2 buttons supported by Discord)
      const buttons = [];
      const trackUrl = trackData.permalink_url || trackData.url;
      if (trackUrl && typeof trackUrl === 'string' && /^https?:\/\//i.test(trackUrl)) {
        buttons.push({
          label: 'Слушать трек',
          url: trackUrl
        });
      }
      buttons.push({
        label: 'Сайт GlassPlayer',
        url: 'https://xivmcm.github.io/music-desktop/'
      });
      activity.buttons = buttons.slice(0, 2);

      rpcClient.setActivity(activity).catch(err => {
        console.error('[Discord RPC] Failed to set activity:', err.message);
      });
    } catch (err) {
      console.error('[Discord RPC] Error setting presence activity:', err);
    }
  });

  ipcMain.on('mini-player-phase-ack', (event, token) => {
    const window = getEventWindow(event);
    const state = window && windowStates.get(window);
    if (!state || !state.pendingPhaseAck) return;
    if (token === undefined || token === state.pendingPhaseAck.token) {
      const resolve = state.pendingPhaseAck.resolve;
      state.pendingPhaseAck = null;
      resolve();
    }
  });

  function animateWindowOpacity(window, from, to, durationMs) {
    return new Promise((resolve) => {
      if (!window || window.isDestroyed() || typeof window.setOpacity !== 'function' || durationMs <= 0) {
        try { if (window && !window.isDestroyed() && typeof window.setOpacity === 'function') window.setOpacity(to); } catch (_) {}
        return resolve();
      }
      const startTime = Date.now();
      const stepMs = 12;
      const tick = () => {
        if (!window || window.isDestroyed()) return resolve();
        const progress = Math.min(1, (Date.now() - startTime) / durationMs);
        // easeOutCubic for silky settle
        const t = progress - 1;
        const ease = to < from ? progress * progress : (t * t * t + 1);
        const value = Math.max(0, Math.min(1, from + (to - from) * ease));
        try { window.setOpacity(value); } catch (_) {}
        if (progress < 1) {
          setTimeout(tick, stepMs);
        } else {
          try { window.setOpacity(to); } catch (_) {}
          resolve();
        }
      };
      tick();
    });
  }

  function waitForRendererPhaseAck(window, state, token, timeoutMs = 110) {
    return new Promise((resolve) => {
      if (!window || window.isDestroyed()) return resolve();
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (state.pendingPhaseAck && state.pendingPhaseAck.token === token) {
          state.pendingPhaseAck = null;
        }
        clearTimeout(timer);
        resolve();
      };
      state.pendingPhaseAck = { token, resolve: finish };
      const timer = setTimeout(finish, timeoutMs);
    });
  }

  ipcMain.on('toggle-mini-player', async (event) => {
    const window = getEventWindow(event);
    const state = window && windowStates.get(window);
    if (!window || !state) return;

    // Guard against duplicate rapid toggles during active transition
    if (state.isTogglingMini) return;
    state.isTogglingMini = true;
    const token = (state.transitionToken = (state.transitionToken || 0) + 1);

    // Hard failsafe: window can never remain invisible or locked
    const failsafeTimer = setTimeout(() => {
      if (!window.isDestroyed() && state.transitionToken === token) {
        try { if (typeof window.setOpacity === 'function') window.setOpacity(1); } catch (_) {}
        state.isTogglingMini = false;
      }
    }, 600);

    if (state.resizeLockTimer) {
      clearTimeout(state.resizeLockTimer);
      state.resizeLockTimer = null;
    }

    const nextMini = !state.isMiniPlayer;
    try {
      // Save bounds BEFORE changing mode
      if (nextMini) {
        state.wasMaximized = window.isMaximized();
        state.normalBounds = state.wasMaximized
          ? window.getNormalBounds()
          : window.getBounds();
      } else {
        try { state.miniBounds = window.getBounds(); } catch (_) {}
      }

      // Phase 1: Smooth graceful fade-out so resize/swap never exposes stretched frames
      sendToWindow(window, 'mini-player-phase', { phase: 'exiting', targetMini: nextMini, token });
      await animateWindowOpacityGlobal(window, 1, 0, 140);
      if (window.isDestroyed() || state.transitionToken !== token) return;

      state.isMiniPlayer = nextMini;

      if (nextMini) {
        if (state.wasMaximized) window.unmaximize();

        const newWidth = 370;
        const newHeight = 110;
        let targetBounds = null;
        if (state.miniBounds && typeof state.miniBounds.x === 'number' && typeof state.miniBounds.y === 'number') {
          try {
            const display = screen.getDisplayMatching({ x: state.miniBounds.x, y: state.miniBounds.y, width: newWidth, height: newHeight });
            const wa = display.workArea;
            const clampedX = Math.max(wa.x, Math.min(state.miniBounds.x, wa.x + wa.width - newWidth));
            const clampedY = Math.max(wa.y, Math.min(state.miniBounds.y, wa.y + wa.height - newHeight));
            targetBounds = { x: Math.round(clampedX), y: Math.round(clampedY), width: newWidth, height: newHeight };
          } catch (_) {}
        }
        if (!targetBounds) {
          const currentBounds = window.getBounds();
          try {
            const display = screen.getDisplayMatching(currentBounds);
            const wa = display.workArea;
            targetBounds = {
              x: Math.round(wa.x + wa.width - newWidth - 28),
              y: Math.round(wa.y + wa.height - newHeight - 28),
              width: newWidth,
              height: newHeight
            };
          } catch (_) {
            targetBounds = {
              x: Math.round(currentBounds.x + (currentBounds.width - newWidth) / 2),
              y: Math.round(currentBounds.y + (currentBounds.height - newHeight) / 2),
              width: newWidth,
              height: newHeight
            };
          }
        }

        // BUG FIX: Never call window.setResizable(false) on a timer after resize!
        // Toggling WS_THICKFRAME on Windows shifts the client rect and leaves a black GPU strip.
        // Instead lock exact size with min/max size BEFORE setting bounds while resizable stays true.
        window.setResizable(true);
        window.setMinimumSize(newWidth, newHeight);
        window.setMaximumSize(newWidth, newHeight);
        enforceMiniPlayerOnTop(window);

        // Swap DOM first, then resize cleanly while opacity is 0
        sendToWindow(window, 'mini-player-toggled', true);
        sendToWindow(window, 'mini-player-phase', { phase: 'swap', targetMini: true, token });
        window.setBounds(targetBounds);
        try { window.setContentSize(newWidth, newHeight); } catch (_) {}
      } else {
        // Restore normal window constraints BEFORE applying bounds so maximize & drag-resize work cleanly
        releaseMiniPlayerOnTop(window);
        window.setResizable(true);
        window.setMaximumSize(0, 0);
        try {
          // Electron on Windows sometimes caches max size with (0,0); ensure wide ceiling if still restricted
          const maxCheck = window.getMaximumSize();
          if (Array.isArray(maxCheck) && maxCheck[0] > 0 && maxCheck[0] < 1000) {
            window.setMaximumSize(16384, 16384);
          }
        } catch (_) {}
        window.setMinimumSize(...NORMAL_MINIMUM_SIZE);

        // Swap DOM first while invisible so mini-player NEVER stretches across 1100x750
        sendToWindow(window, 'mini-player-toggled', false);
        sendToWindow(window, 'mini-player-phase', { phase: 'swap', targetMini: false, token });

        if (state.normalBounds) {
          window.setBounds(state.normalBounds);
        } else {
          window.setSize(1100, 750);
          window.center();
        }

        if (state.wasMaximized) {
          window.maximize();
        }
        state.wasMaximized = false;
      }

      // Wait for Chromium double-rAF so new layout is 100% composited before fade-in
      await waitForRendererPhaseAck(window, state, token, 120);
      if (window.isDestroyed() || state.transitionToken !== token) return;

      try {
        if (window.webContents && typeof window.webContents.invalidate === 'function') {
          window.webContents.invalidate();
        }
      } catch (_) {}

      // Phase 3: Smooth reveal with inner settle animation + eco mode notification
      sendToWindow(window, 'window-mode-changed', { mode: state.isMiniPlayer ? 'mini' : 'normal', gamingEco: state.isMiniPlayer });
      sendToWindow(window, 'mini-player-phase', { phase: 'entering', targetMini: state.isMiniPlayer, token });
      await animateWindowOpacityGlobal(window, 0, 1, 200);
    } catch (err) {
      console.warn('[Mini-player] Transition error:', err?.message || err);
    } finally {
      clearTimeout(failsafeTimer);
      try { if (!window.isDestroyed() && typeof window.setOpacity === 'function') window.setOpacity(1); } catch (_) {}
      if (state.transitionToken === token) {
        state.isTogglingMini = false;
      }
    }
  });

  async function searchLrclibCandidates(terms, lrclibHeaders) {
    const songName = terms.songName || '';
    const artist = terms.artist || '';
    const directQuery = (terms.directQuery || `${artist} ${songName}`).trim();
    const titleOnlyQuery = (terms.titleOnlyQuery || songName).trim();
    const durationSec = Number(terms.duration) || 0;

    const urls = [];
    if (songName && artist) {
      urls.push(`https://lrclib.net/api/get?${new URLSearchParams({ track_name: songName, artist_name: artist })}`);
    }
    if (directQuery) {
      urls.push(`https://lrclib.net/api/search?q=${encodeURIComponent(directQuery)}`);
    }
    if (titleOnlyQuery && titleOnlyQuery.toLowerCase() !== directQuery.toLowerCase()) {
      urls.push(`https://lrclib.net/api/search?q=${encodeURIComponent(titleOnlyQuery)}`);
    }

    const seen = new Set();
    const out = [];

    const results = await Promise.allSettled(urls.map(u => fetchExternalText(u, lrclibHeaders, 3500)));
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      let parsed;
      try { parsed = JSON.parse(r.value); } catch (_) { continue; }
      const list = Array.isArray(parsed) ? parsed : (parsed && parsed.trackName ? [parsed] : []);
      for (const item of list) {
        if (!item || (!item.syncedLyrics && !item.plainLyrics)) continue;
        const key = `${item.id || ''}_${String(item.artistName || '').toLowerCase()}_${String(item.trackName || '').toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const cand = {
          id: `lrclib_${item.id || Math.random().toString(36).slice(2, 8)}`,
          source: item.syncedLyrics ? 'LRCLIB (LRC)' : 'LRCLIB',
          format: item.syncedLyrics ? 'lrc' : 'plain',
          title: item.trackName || '',
          artist: item.artistName || '',
          album: item.albumName || '',
          duration: Number(item.duration) || 0,
          hasSynced: Boolean(item.syncedLyrics),
          syncedLyrics: item.syncedLyrics || null,
          plainLyrics: item.plainLyrics || null,
          url: null,
          thumbnail: null
        };
        cand.score = scoreLyricsCandidate(cand, songName, artist, durationSec);
        out.push(cand);
      }
    }
    return out;
  }

  async function searchGeniusCandidates(terms) {
    const songName = terms.songName || '';
    const artist = terms.artist || '';
    const directQuery = (terms.directQuery || `${artist} ${songName}`).trim();
    const titleOnlyQuery = (terms.titleOnlyQuery || songName).trim();
    const durationSec = Number(terms.duration) || 0;

    const queries = [directQuery];
    if (titleOnlyQuery && titleOnlyQuery.toLowerCase() !== directQuery.toLowerCase()) {
      queries.push(titleOnlyQuery);
    }

    const seen = new Set();
    const out = [];
    const results = await Promise.allSettled(
      queries.filter(Boolean).map(q => fetchExternalText(`https://genius.com/api/search/multi?q=${encodeURIComponent(q)}`, { 'Accept': 'application/json' }, 5000))
    );

    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      let data;
      try { data = JSON.parse(r.value); } catch (_) { continue; }
      const songSection = (data?.response?.sections || []).find(s => s.type === 'song');
      const hits = songSection?.hits || [];
      for (const h of hits) {
        const item = h.result;
        if (!item || !item.url || seen.has(item.url)) continue;
        seen.add(item.url);

        const cand = {
          id: `genius_${item.id || encodeURIComponent(item.url).slice(-12)}`,
          source: 'Genius',
          format: 'plain',
          title: item.title || '',
          artist: item.artist_names || item.primary_artist?.name || '',
          album: '',
          duration: 0,
          hasSynced: false,
          url: item.url,
          thumbnail: item.song_art_image_thumbnail_url || null
        };
        cand.score = scoreLyricsCandidate(cand, songName, artist, durationSec);
        out.push(cand);
      }
    }
    return out;
  }

  async function searchLyricsOvhCandidate(terms) {
    const songName = (terms.songName || '').trim();
    const artist = (terms.artist || '').trim();
    if (!songName || !artist) return [];
    try {
      const raw = await fetchExternalText(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(songName)}`, { 'Accept': 'application/json' }, 3500);
      const data = JSON.parse(raw);
      if (data && data.lyrics && data.lyrics.trim().length > 25) {
        const cand = {
          id: `ovh_${encodeURIComponent(artist + '_' + songName).slice(0, 24)}`,
          source: 'Lyrics.ovh',
          format: 'plain',
          title: songName,
          artist,
          album: '',
          duration: 0,
          hasSynced: false,
          plainLyrics: data.lyrics.trim(),
          url: null,
          thumbnail: null
        };
        cand.score = scoreLyricsCandidate(cand, songName, artist, Number(terms.duration) || 0);
        return [cand];
      }
    } catch (_) {}
    return [];
  }

  async function searchAllLyricsCandidates(terms) {
    if (!terms) return [];
    const activeVer = glassUpdater ? glassUpdater.currentVersion : '1.22.0';
    const LRCLIB_HEADERS = {
      'User-Agent': `GlassPlayer/${activeVer} (https://github.com/xivmcm/music-desktop)`,
      'Lrclib-Client': `GlassPlayer v${activeVer}`
    };

    const [lrclibRes, geniusRes, ovhRes] = await Promise.allSettled([
      searchLrclibCandidates(terms, LRCLIB_HEADERS),
      searchGeniusCandidates(terms),
      searchLyricsOvhCandidate(terms)
    ]);

    const combined = [
      ...(lrclibRes.status === 'fulfilled' ? lrclibRes.value : []),
      ...(geniusRes.status === 'fulfilled' ? geniusRes.value : []),
      ...(ovhRes.status === 'fulfilled' ? ovhRes.value : [])
    ];

    combined.sort((a, b) => (b.score || 0) - (a.score || 0));
    return combined.slice(0, 18);
  }

  async function resolveCandidateLyrics(candidate) {
    if (!candidate) return null;
    if (candidate.syncedLyrics) {
      return {
        format: 'lrc',
        lyrics: candidate.syncedLyrics,
        source: candidate.source || 'LRCLIB (LRC)',
        songTitle: candidate.title || '',
        artistName: candidate.artist || '',
        candidateId: candidate.id || null
      };
    }
    if (candidate.plainLyrics) {
      return {
        format: 'plain',
        plainText: candidate.plainLyrics,
        source: candidate.source || 'LRCLIB',
        songTitle: candidate.title || '',
        artistName: candidate.artist || '',
        candidateId: candidate.id || null
      };
    }
    if (candidate.source === 'Genius' && candidate.url) {
      const html = await fetchExternalText(candidate.url, { 'Accept': 'text/html,application/xhtml+xml' }, 6500);
      const text = extractGeniusLyricsFromHtml(html);
      if (text) {
        return {
          format: 'plain',
          plainText: text,
          source: 'Genius',
          songTitle: candidate.title || '',
          artistName: candidate.artist || '',
          url: candidate.url,
          candidateId: candidate.id || null
        };
      }
    }
    return null;
  }

  ipcMain.handle('search-lyrics-candidates', async (event, terms) => {
    try {
      return await searchAllLyricsCandidates(terms);
    } catch (err) {
      console.warn('[Lyrics Candidates] Error:', err.message);
      return [];
    }
  });

  ipcMain.handle('fetch-lyrics-by-candidate', async (event, candidate) => {
    try {
      return await resolveCandidateLyrics(candidate);
    } catch (err) {
      console.warn('[Lyrics Resolve] Error:', err.message);
      return null;
    }
  });

  ipcMain.handle('fetch-lyrics', async (event, terms) => {
    if (!terms) return null;
    try {
      const candidates = await searchAllLyricsCandidates(terms);
      if (!candidates.length) return null;

      // Try top confident candidates (preferring highest score; require score >= 36 for auto-pick)
      const confident = candidates.filter(c => (c.score || 0) >= 36);
      const pool = confident.length ? confident : candidates.slice(0, 1);

      for (const cand of pool.slice(0, 4)) {
        try {
          const resolved = await resolveCandidateLyrics(cand);
          if (resolved && (resolved.lyrics || resolved.plainText)) {
            return { ...resolved, candidates };
          }
        } catch (_) {}
      }
      return null;
    } catch (err) {
      console.warn('[Lyrics Fetch] Error:', err.message);
      return null;
    }
  });

  // ── On-Demand Local AI ASR (GigaAM v3 E2E CTC INT8 ONNX) IPC Handlers ─────
  ipcMain.handle('ai-asr-status', () => {
    return getAiAsrStatusPayload();
  });

  ipcMain.handle('ai-asr-download', async () => {
    if (aiAsrDownloading) {
      return { ok: false, error: 'Загрузка уже выполняется' };
    }
    const dir = getAiAsrModelDir();
    await fs.promises.mkdir(dir, { recursive: true });

    aiAsrDownloading = true;
    const signalState = { cancelled: false, abortCurrent: null };
    aiAsrActiveCancel = () => {
      signalState.cancelled = true;
      if (typeof signalState.abortCurrent === 'function') signalState.abortCurrent();
    };

    const totalExpected = AI_ASR_MODEL_FILES.reduce((sum, f) => sum + f.approxSize, 0);
    let completedBytes = 0;

    try {
      for (let i = 0; i < AI_ASR_MODEL_FILES.length; i++) {
        if (signalState.cancelled) throw new Error('CANCELLED');
        const meta = AI_ASR_MODEL_FILES[i];
        const targetPath = path.join(dir, meta.name);

        if (fs.existsSync(targetPath)) {
          const st = fs.statSync(targetPath);
          if (st.size > 0) {
            completedBytes += st.size;
            sendToPrimaryWindow('ai-asr-download-progress', {
              percent: Math.min(99, Math.round((completedBytes / Math.max(1, totalExpected)) * 100)),
              downloadedBytes: completedBytes,
              totalBytes: totalExpected,
              currentFile: meta.name,
              fileIndex: i + 1,
              fileCount: AI_ASR_MODEL_FILES.length
            });
            continue;
          }
        }

        let lastEmit = 0;
        const size = await downloadUrlToFileAtomic(meta.urls, targetPath, (_chunkLen, _contentLen, fileBytes) => {
          const now = Date.now();
          if (now - lastEmit > 120) {
            lastEmit = now;
            const currentTotal = completedBytes + fileBytes;
            sendToPrimaryWindow('ai-asr-download-progress', {
              percent: Math.min(99, Math.round((currentTotal / Math.max(1, totalExpected)) * 100)),
              downloadedBytes: currentTotal,
              totalBytes: totalExpected,
              currentFile: meta.name,
              fileIndex: i + 1,
              fileCount: AI_ASR_MODEL_FILES.length
            });
          }
        }, signalState);

        completedBytes += size;
      }

      aiAsrDownloading = false;
      aiAsrActiveCancel = null;
      sendToPrimaryWindow('ai-asr-download-progress', {
        percent: 100,
        downloadedBytes: completedBytes,
        totalBytes: completedBytes,
        currentFile: '',
        fileIndex: AI_ASR_MODEL_FILES.length,
        fileCount: AI_ASR_MODEL_FILES.length,
        done: true
      });
      return { ok: true, status: getAiAsrStatusPayload() };
    } catch (err) {
      aiAsrDownloading = false;
      aiAsrActiveCancel = null;
      const cancelled = err.message === 'CANCELLED';
      return { ok: false, cancelled, error: cancelled ? 'Загрузка отменена' : err.message };
    }
  });

  ipcMain.handle('ai-asr-cancel-download', () => {
    if (typeof aiAsrActiveCancel === 'function') {
      aiAsrActiveCancel();
    }
    return { ok: true };
  });

  ipcMain.handle('ai-asr-delete-model', async () => {
    if (typeof aiAsrActiveCancel === 'function') {
      aiAsrActiveCancel();
    }
    const dir = getAiAsrModelDir();
    try {
      if (fs.existsSync(dir)) {
        await fs.promises.rm(dir, { recursive: true, force: true });
      }
      return { ok: true, status: getAiAsrStatusPayload() };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('ai-asr-fetch-audio', async (event, payload = {}) => {
    const targetUrl = String(payload.url || '').trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return { ok: false, error: 'Некорректный URL аудиопотока' };
    }
    try {
      if (targetUrl.includes('.m3u8') || targetUrl.includes('/hls')) {
        const hls = await fetchHlsAudioBuffer(targetUrl, 0);
        return {
          ok: true,
          data: new Uint8Array(hls.buffer),
          mimeType: hls.mimeType,
          ext: hls.ext,
          isHls: true,
          isFmp4: hls.isFmp4,
          segmentCount: hls.segmentCount
        };
      }
      const { buffer, contentType } = await fetchBinaryBufferWithMeta(targetUrl, 25000);
      if (
        String(contentType).toLowerCase().includes('mpegurl') ||
        (buffer.length >= 7 && buffer.subarray(0, 7).toString('ascii') === '#EXTM3U')
      ) {
        const hls = await fetchHlsAudioBuffer(targetUrl, 0);
        return {
          ok: true,
          data: new Uint8Array(hls.buffer),
          mimeType: hls.mimeType,
          ext: hls.ext,
          isHls: true,
          isFmp4: hls.isFmp4,
          segmentCount: hls.segmentCount
        };
      }
      const demuxed = (buffer.length >= 376 && buffer[0] === 0x47 && buffer[188] === 0x47)
        ? demuxMpegTsAudio(buffer)
        : buffer;
      const fmt = detectAudioFormat(demuxed, contentType);
      return {
        ok: true,
        data: new Uint8Array(demuxed),
        mimeType: fmt.mimeType,
        ext: fmt.ext,
        isHls: false,
        isFmp4: fmt.mimeType === 'audio/mp4',
        segmentCount: 0
      };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.on('download-update', (event, targetUrl) => {
    glassUpdater.downloadUpdate(targetUrl);
  });

  ipcMain.on('install-update', () => {
    glassUpdater.installUpdate();
  });

  ipcMain.on('check-for-updates', () => {
    glassUpdater.checkForUpdates();
  });
}

class GlassUpdater {
  constructor() {
    this.currentVersion = this.resolveCurrentVersion();
    this.latestUpdate = null;
    this.downloadedInstallerPath = null;
    this.downloadedHotUpdatePath = null;
    this.isDownloading = false;
  }

  resolveCurrentVersion() {
    if (global.__GP_HOT_BOOTSTRAPPED) return global.__GP_HOT_BOOTSTRAPPED;
    try {
      const activeDir = global.__GP_HOT_DIR || __dirname;
      const pkgPath = path.join(activeDir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        if (pkg?.version) return pkg.version;
      }
    } catch (_) {}
    return app.getVersion();
  }

  isNewerVersion(remoteVersion, localVersion = this.currentVersion) {
    const parse = (v) => String(v).replace(/^[^\d]*/, '').split('.').map(n => parseInt(n, 10) || 0);
    const [rMajor = 0, rMinor = 0, rPatch = 0] = parse(remoteVersion);
    const [lMajor = 0, lMinor = 0, lPatch = 0] = parse(localVersion);
    if (rMajor !== lMajor) return rMajor > lMajor;
    if (rMinor !== lMinor) return rMinor > lMinor;
    return rPatch > lPatch;
  }

  async checkForUpdates() {
    this.currentVersion = this.resolveCurrentVersion();
    sendToPrimaryWindow('update-status', 'checking');
    try {
      const [ghRes, vjRes] = await Promise.allSettled([
        this.checkGitHubReleases(),
        this.checkVersionJson()
      ]);
      const ghInfo = ghRes.status === 'fulfilled' ? ghRes.value : null;
      const vjInfo = vjRes.status === 'fulfilled' ? vjRes.value : null;

      let updateInfo = null;
      if (ghInfo && vjInfo) {
        if (this.isNewerVersion(vjInfo.version, ghInfo.version)) {
          updateInfo = vjInfo;
        } else if (this.isNewerVersion(ghInfo.version, vjInfo.version)) {
          updateInfo = ghInfo;
        } else {
          // Same version: combine GitHub release asset info with hotUpdate metadata from version.json
          updateInfo = {
            ...ghInfo,
            hotUpdate: vjInfo.hotUpdate || null
          };
        }
      } else {
        updateInfo = vjInfo || ghInfo;
      }

      if (updateInfo && this.isNewerVersion(updateInfo.version)) {
        this.latestUpdate = updateInfo;

        // 1. Check if verified Hot-Update bundle (~675 KB) is already cached in Temp
        const hotTempPath = path.join(app.getPath('temp'), `GlassPlayer-HotUpdate-${updateInfo.version}.gz`);
        if (fs.existsSync(hotTempPath)) {
          try {
            const raw = fs.readFileSync(hotTempPath);
            const expectedSha = updateInfo.hotUpdate?.sha256;
            const actualSha = crypto.createHash('sha256').update(raw).digest('hex');
            if (!expectedSha || actualSha === expectedSha) {
              const parsed = JSON.parse(zlib.gunzipSync(raw).toString('utf8'));
              if (parsed && parsed.version === updateInfo.version && parsed.files) {
                console.log(`[GlassUpdater] Cached Hot-Update bundle verified for v${updateInfo.version} (${raw.length} bytes).`);
                this.downloadedHotUpdatePath = hotTempPath;
                sendToPrimaryWindow('update-status', 'available', updateInfo);
                sendToPrimaryWindow('update-ready', updateInfo);
                return;
              }
            }
          } catch (hotErr) {
            console.warn('[GlassUpdater] Failed to verify cached hot-update:', hotErr.message);
          }
        }

        // 2. Check if full installer is already downloaded and cached in Temp
        const tempPath = path.join(app.getPath('temp'), `GlassPlayer-Setup-${updateInfo.version}.exe`);
        const expectedSize = updateInfo.size || 0;
        if (fs.existsSync(tempPath)) {
          try {
            const stat = fs.statSync(tempPath);
            if ((expectedSize > 0 && Math.abs(stat.size - expectedSize) < 2048) || (!expectedSize && stat.size > 50 * 1024 * 1024)) {
              console.log(`[GlassUpdater] Cached complete installer verified for v${updateInfo.version} (${stat.size} bytes).`);
              this.downloadedInstallerPath = tempPath;
              sendToPrimaryWindow('update-status', 'available', updateInfo);
              sendToPrimaryWindow('update-ready', updateInfo);
              return;
            }
          } catch (statErr) {
            console.warn('[GlassUpdater] Failed to verify cached installer:', statErr.message);
          }
        }

        sendToPrimaryWindow('update-status', 'available', updateInfo);
        // Start silent background download (prefers lightweight ~675 KB Hot-Update if available)
        this.downloadUpdate(updateInfo.downloadUrl, true);
      } else {
        this.latestUpdate = null;
        sendToPrimaryWindow('update-status', 'not-available');
      }
    } catch (err) {
      console.error('[GlassUpdater] Update check error:', err.message);
      sendToPrimaryWindow('update-status', 'error', err.message);
    }
  }

  async checkGitHubReleases() {
    try {
      const res = await fetch('https://api.github.com/repos/xivmcm/music-desktop/releases/latest', {
        headers: { 'User-Agent': 'GlassPlayer-Desktop-App' },
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) return null;
      const data = await res.json();
      const version = String(data.tag_name || data.name || '').replace(/^v/, '');
      const exeAsset = (data.assets || []).find(a => a.name.endsWith('.exe'));
      
      // If release does not have an .exe asset yet, return null to fallback to version.json
      if (!exeAsset) {
        console.warn(`[GlassUpdater] Release v${version} found on GitHub, but no .exe asset is available yet.`);
        return null;
      }

      return {
        version,
        changelog: data.body || 'Новые улучшения и исправления ошибок',
        downloadUrl: exeAsset.browser_download_url,
        filename: exeAsset.name || `GlassPlayer-Setup-${version}.exe`,
        size: exeAsset.size || 0
      };
    } catch (e) {
      return null;
    }
  }

  async checkVersionJson() {
    const urls = [
      `https://raw.githubusercontent.com/xivmcm/music-desktop/main/docs/version.json?t=${Date.now()}`,
      `https://xivmcm.github.io/music-desktop/version.json?t=${Date.now()}`
    ];
    for (const u of urls) {
      try {
        const res = await fetch(u, {
          headers: { 'Cache-Control': 'no-cache' },
          signal: AbortSignal.timeout(6000)
        });
        if (!res.ok) continue;
        const data = await res.json();
        if (!data || !data.version) continue;
        const downloadUrl = data.platforms?.win64?.url || data.windows?.url || `https://github.com/xivmcm/music-desktop/releases/latest/download/GlassPlayer-Setup-${data.version}.exe`;
        const filename = data.platforms?.win64?.filename || data.windows?.filename || `GlassPlayer-Setup-${data.version}.exe`;
        return {
          version: data.version,
          changelog: data.changelog || 'Обновление GlassPlayer',
          downloadUrl,
          filename,
          hotUpdate: data.hotUpdate || null
        };
      } catch (_) {}
    }
    return null;
  }

  isTrustedDownloadUrl(candidateUrl) {
    try {
      const parsedUrl = new URL(candidateUrl);
      const host = parsedUrl.hostname.toLowerCase();
      return host === 'github.com' ||
        host.endsWith('.github.com') ||
        host.endsWith('.githubusercontent.com') ||
        host.endsWith('.github.io') ||
        host.endsWith('.windows.net');
    } catch (_) {
      return false;
    }
  }

  downloadFileAtomically(fileUrl, destPath) {
    const partPath = `${destPath}.part`;
    const streamOnce = (currentUrl, redirectsLeft = 5) => new Promise((resolve, reject) => {
      const req = https.get(currentUrl, { headers: { 'User-Agent': 'GlassPlayer-Desktop' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error('Too many redirects'));
          const next = new URL(res.headers.location, currentUrl).toString();
          return streamOnce(next, redirectsLeft - 1).then(resolve).catch(reject);
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }

        const totalBytes = parseInt(res.headers['content-length'], 10) || 0;
        let downloadedBytes = 0;
        let lastReportTime = 0;
        let failed = false;
        const file = fs.createWriteStream(partPath);

        const fail = (err) => {
          if (failed) return;
          failed = true;
          res.destroy();
          file.destroy();
          fs.unlink(partPath, () => {});
          reject(err);
        };

        res.on('data', (chunk) => {
          downloadedBytes += chunk.length;
          const now = Date.now();
          if (now - lastReportTime > 120 || downloadedBytes === totalBytes) {
            lastReportTime = now;
            const percent = totalBytes > 0 ? Math.min(99, (downloadedBytes / totalBytes) * 100) : 50;
            sendToPrimaryWindow('update-progress', percent);
          }
        });
        res.on('aborted', () => fail(new Error('Connection aborted')));
        res.on('error', fail);
        file.on('error', fail);

        res.pipe(file);

        file.on('finish', () => {
          file.close(() => {
            if (failed) return;
            if (totalBytes > 0 && downloadedBytes !== totalBytes) {
              return fail(new Error(`Incomplete download (${downloadedBytes}/${totalBytes})`));
            }
            try {
              if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
              fs.renameSync(partPath, destPath);
              resolve(destPath);
            } catch (e) {
              fail(e);
            }
          });
        });
      });

      req.setTimeout(30000, () => req.destroy(new Error('Download timeout')));
      req.on('error', reject);
    });

    return streamOnce(fileUrl);
  }

  async downloadHotUpdate(hotInfo, versionStr) {
    const candidateUrls = [hotInfo.url, hotInfo.fallbackUrl].filter(u => u && this.isTrustedDownloadUrl(u));
    if (candidateUrls.length === 0) return false;

    const hotTempPath = path.join(app.getPath('temp'), `GlassPlayer-HotUpdate-${versionStr}.gz`);
    for (const hotUrl of candidateUrls) {
      try {
        await this.downloadFileAtomically(`${hotUrl}?t=${Date.now()}`, hotTempPath);
        const raw = fs.readFileSync(hotTempPath);
        if (hotInfo.sha256) {
          const actualSha = crypto.createHash('sha256').update(raw).digest('hex');
          if (actualSha !== hotInfo.sha256) {
            throw new Error(`Hot-update SHA-256 mismatch (expected ${hotInfo.sha256.slice(0, 12)}, got ${actualSha.slice(0, 12)})`);
          }
        }
        const parsed = JSON.parse(zlib.gunzipSync(raw).toString('utf8'));
        if (!parsed || parsed.version !== versionStr || !parsed.files || typeof parsed.files !== 'object') {
          throw new Error('Invalid hot-update bundle structure');
        }
        console.log(`[GlassUpdater] Hot-update v${versionStr} downloaded and verified (${(raw.length / 1024).toFixed(1)} KB).`);
        this.downloadedHotUpdatePath = hotTempPath;
        return true;
      } catch (err) {
        console.warn(`[GlassUpdater] Hot-update attempt from ${hotUrl} failed:`, err.message);
        try { if (fs.existsSync(hotTempPath)) fs.unlinkSync(hotTempPath); } catch (_) {}
      }
    }
    return false;
  }

  async downloadUpdate(targetUrl, isBackground = false) {
    if (this.isDownloading) return;

    const versionStr = this.latestUpdate?.version || 'latest';

    // Clean up older installer & hot-update leftovers in Temp folder
    try {
      const tempDir = app.getPath('temp');
      const files = fs.readdirSync(tempDir);
      for (const f of files) {
        if (
          (f.startsWith('GlassPlayer-Setup-') || f.startsWith('GlassPlayer-HotUpdate-')) &&
          (f.endsWith('.exe') || f.endsWith('.gz') || f.endsWith('.part')) &&
          !f.includes(versionStr)
        ) {
          try { fs.unlinkSync(path.join(tempDir, f)); } catch (_) {}
        }
      }
    } catch (_) {}

    // 1. Prefer lightweight ~675 KB Instant Hot-Update bundle if metadata is available
    if (this.latestUpdate?.hotUpdate?.url) {
      this.isDownloading = true;
      const hotSuccess = await this.downloadHotUpdate(this.latestUpdate.hotUpdate, versionStr);
      if (hotSuccess) {
        this.isDownloading = false;
        sendToPrimaryWindow('update-progress', 100);
        sendToPrimaryWindow('update-ready', this.latestUpdate);
        return;
      }
      this.isDownloading = false;
    }

    // 2. Fallback to full NSIS .exe installer
    let url = targetUrl || this.latestUpdate?.downloadUrl;
    if (!url) {
      if (!isBackground) sendToPrimaryWindow('update-status', 'error', 'No download URL provided');
      return;
    }

    if (!this.isTrustedDownloadUrl(url)) {
      console.warn('[GlassUpdater] Blocked untrusted download URL:', url);
      url = this.latestUpdate?.downloadUrl;
    }

    const tempPath = path.join(app.getPath('temp'), `GlassPlayer-Setup-${versionStr}.exe`);
    this.downloadedInstallerPath = tempPath;

    // Check if fully downloaded already in cache
    const expectedSize = this.latestUpdate?.size || 0;
    if (fs.existsSync(tempPath)) {
      try {
        const stat = fs.statSync(tempPath);
        if ((expectedSize > 0 && Math.abs(stat.size - expectedSize) < 2048) || (!expectedSize && stat.size > 50 * 1024 * 1024)) {
          console.log(`[GlassUpdater] Reusing existing complete installer (${stat.size} bytes).`);
          this.isDownloading = false;
          sendToPrimaryWindow('update-progress', 100);
          sendToPrimaryWindow('update-ready', this.latestUpdate);
          return;
        }
      } catch (err) {
        // Continue downloading
      }
    }

    this.isDownloading = true;

    try {
      await this.downloadFileAtomically(url, tempPath);
      this.isDownloading = false;
      sendToPrimaryWindow('update-progress', 100);
      sendToPrimaryWindow('update-ready', this.latestUpdate);
    } catch (err) {
      this.isDownloading = false;
      console.error('[GlassUpdater Download Error]:', err.message);
      if (!isBackground) {
        sendToPrimaryWindow('update-status', 'error', `Ошибка загрузки: ${err.message}`);
      }
    }
  }

  applyHotUpdateInPlace() {
    if (!this.downloadedHotUpdatePath || !fs.existsSync(this.downloadedHotUpdatePath)) {
      return false;
    }
    try {
      const raw = fs.readFileSync(this.downloadedHotUpdatePath);
      const bundle = JSON.parse(zlib.gunzipSync(raw).toString('utf8'));
      if (!bundle || !bundle.version || !bundle.files) {
        throw new Error('Malformed hot-update bundle');
      }

      const userDataDir = app.getPath('userData');
      const hotDir = path.join(userDataDir, 'hot-update');
      const stagingDir = path.join(userDataDir, 'hot-update-staging');
      const prevDir = global.__GP_HOT_DIR || __dirname;

      const sha256File = (fp) => {
        try {
          if (!fs.existsSync(fp)) return '';
          return crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
        } catch (_) {
          return '';
        }
      };
      const prevMainHash = sha256File(path.join(prevDir, 'main.js'));
      const prevPreloadHash = sha256File(path.join(prevDir, 'preload.js'));

      if (fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }
      fs.mkdirSync(stagingDir, { recursive: true });

      for (const [relPath, b64] of Object.entries(bundle.files)) {
        // Prevent path traversal
        const safeRel = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
        const targetFile = path.join(stagingDir, safeRel);
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(targetFile, Buffer.from(b64, 'base64'));
      }

      if (fs.existsSync(hotDir)) {
        fs.rmSync(hotDir, { recursive: true, force: true });
      }
      fs.renameSync(stagingDir, hotDir);

      const nextMainHash = sha256File(path.join(hotDir, 'main.js'));
      const nextPreloadHash = sha256File(path.join(hotDir, 'preload.js'));
      const mainOrPreloadChanged = (prevMainHash !== nextMainHash) || (prevPreloadHash !== nextPreloadHash);

      global.__GP_HOT_DIR = hotDir;
      global.__GP_HOT_BOOTSTRAPPED = bundle.version;
      this.currentVersion = bundle.version;
      this.latestUpdate = null;

      if (mainOrPreloadChanged && typeof app.relaunch === 'function' && typeof app.exit === 'function') {
        console.log(`[GlassUpdater] Core main/preload updated in v${bundle.version} — relaunching cleanly...`);
        app.relaunch();
        app.exit(0);
        return true;
      }

      try {
        if (typeof app.configureHostResolver === 'function') {
          app.configureHostResolver({
            enableBuiltInResolver: true,
            secureDnsMode: 'automatic',
            secureDnsServers: [
              'https://cloudflare-dns.com/dns-query',
              'https://dns.google/dns-query',
              'https://dns.quad9.net/dns-query'
            ]
          });
        }
      } catch (_) {}

      console.log(`[GlassUpdater] Applied instant hot-update v${bundle.version} without closing window!`);
      startAntiDpiBridge();
      const win = getPrimaryWindow();
      if (win && !win.isDestroyed()) {
        win.loadFile(path.join(hotDir, 'index.html'));
      }
      return true;
    } catch (err) {
      console.error('[GlassUpdater] Hot-update apply error, falling back to installer if available:', err);
      return false;
    }
  }

  installUpdate() {
    // 1. Try instant zero-close Hot-Update first (~0.15s in-place reload, no window close!)
    if (this.downloadedHotUpdatePath && fs.existsSync(this.downloadedHotUpdatePath)) {
      if (this.applyHotUpdateInPlace()) {
        return;
      }
    }

    // 2. Fallback to full NSIS .exe installer
    if (!this.downloadedInstallerPath || !fs.existsSync(this.downloadedInstallerPath)) {
      console.error('[GlassUpdater] Installer file not found:', this.downloadedInstallerPath);
      sendToPrimaryWindow('update-status', 'error', 'Файл обновления не найден');
      return;
    }

    try {
      console.log('[GlassUpdater] Preparing clean runner for installer:', this.downloadedInstallerPath);
      
      if (process.platform === 'win32') {
        const tempDir = app.getPath('temp');
        const installerPath = this.downloadedInstallerPath;
        const appExe = process.execPath;
        const installDir = path.dirname(appExe);
        const vbsPath = path.join(tempDir, 'gp-update-runner.vbs');
        const logPath = path.join(tempDir, 'gp-updater.log');

        const escVbs = (str) => String(str).replace(/"/g, '""');

        // Native Windows GUI-subsystem runner (wscript.exe + UTF-16LE BOM VBScript).
        // Unlike console binaries (powershell.exe / cmd.exe) which abort immediately when
        // spawned with DETACHED_PROCESS + stdio:'ignore', wscript.exe is a GUI binary that
        // runs completely hidden, survives app.quit(), handles Cyrillic paths natively via
        // UTF-16LE, removes legacy >260-char unpacked paths that broke NSIS atomicRMDir,
        // and runs from %TEMP% so it never locks the installation directory.
        const vbsLines = [
          'On Error Resume Next',
          'Set sh = CreateObject("WScript.Shell")',
          'Set fso = CreateObject("Scripting.FileSystemObject")',
          `tempDir = "${escVbs(tempDir)}"`,
          `logPath = "${escVbs(logPath)}"`,
          `installerPath = "${escVbs(installerPath)}"`,
          `appExe = "${escVbs(appExe)}"`,
          `installDir = "${escVbs(installDir)}"`,
          'fallbackDir = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\\Programs\\music-desktop"',
          'fallbackExe = fallbackDir & "\\GlassPlayer.exe"',
          'sh.CurrentDirectory = tempDir',
          '',
          'Set lf = fso.OpenTextFile(logPath, 2, True, -1)',
          'lf.WriteLine Now & " [Runner] Started. Waiting 600ms for app.quit..."',
          'lf.Close',
          '',
          'WScript.Sleep 600',
          'killCode = sh.Run("taskkill.exe /F /IM GlassPlayer.exe /T", 0, True)',
          'WScript.Sleep 1000',
          '',
          'sh.Run "cmd.exe /c rmdir /s /q """ & installDir & "\\resources\\app.asar.unpacked""", 0, True',
          'sh.Run "cmd.exe /c rmdir /s /q """ & fallbackDir & "\\resources\\app.asar.unpacked""", 0, True',
          '',
          'Set lf = fso.OpenTextFile(logPath, 8, True, -1)',
          'lf.WriteLine Now & " [Runner] taskkill exit=" & killCode & ", launching installer: " & installerPath',
          'lf.Close',
          '',
          'instCode = -1',
          'If fso.FileExists(installerPath) Then',
          '  instCode = sh.Run("""" & installerPath & """ --updated /S", 0, True)',
          '  If instCode <> 0 Then',
          '    WScript.Sleep 1500',
          '    sh.Run "taskkill.exe /F /IM GlassPlayer.exe /T", 0, True',
          '    WScript.Sleep 800',
          '    instCode = sh.Run("""" & installerPath & """ --updated /S", 0, True)',
          '  End If',
          'End If',
          '',
          'Set lf = fso.OpenTextFile(logPath, 8, True, -1)',
          'lf.WriteLine Now & " [Runner] Installer finished with code=" & instCode & ". Relaunching app..."',
          'lf.Close',
          '',
          'WScript.Sleep 1000',
          'If fso.FileExists(appExe) Then',
          '  sh.Run """" & appExe & """", 1, False',
          'ElseIf fso.FileExists(fallbackExe) Then',
          '  sh.Run """" & fallbackExe & """", 1, False',
          'End If'
        ].join('\r\n');

        const bom = Buffer.from([0xFF, 0xFE]);
        const body = Buffer.from(vbsLines, 'utf16le');
        fs.writeFileSync(vbsPath, Buffer.concat([bom, body]));

        const sysRoot = process.env.SystemRoot || 'C:\\Windows';
        const wscriptExe = path.join(sysRoot, 'System32', 'wscript.exe');
        const child = spawn(wscriptExe, ['//B', '//NoLogo', vbsPath], {
          cwd: tempDir,
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        });
        child.unref();
      } else {
        const installer = spawn(this.downloadedInstallerPath, ['--updated', '/S'], {
          detached: true,
          stdio: 'ignore'
        });
        installer.unref();
      }

      setTimeout(() => {
        app.removeAllListeners('window-all-closed');
        BrowserWindow.getAllWindows().forEach(w => {
          if (!w.isDestroyed()) w.destroy();
        });
        app.quit();
      }, 300);
    } catch (e) {
      console.error('[GlassUpdater Launch Error]:', e);
      sendToPrimaryWindow('update-status', 'error', `Ошибка запуска обновления: ${e.message}`);
    }
  }
}

const glassUpdater = new GlassUpdater();

function createWindow() {
  const activeAppDir = global.__GP_HOT_DIR || __dirname;
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 950,
    minHeight: 650,
    frame: false,            // Hides default OS frames for custom window layout
    transparent: true,      // Allows desktop transparency for glassmorphism
    backgroundColor: '#00000000', // Fully transparent background
    hasShadow: false,       // Disable DWM shadow quad that creates black borders on Windows
    thickFrame: false,      // Disable DWM thick frame that creates black quad margins
    show: false,            // Prevent white flashes on load
    icon: path.join(activeAppDir, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(activeAppDir, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  const window = mainWindow;
  const state = {
    isMiniPlayer: false,
    normalBounds: null,
    wasMaximized: false,
    resizeLockTimer: null,
    updateCheckTimer: null,
    transitionToken: 0,
    pendingPhaseAck: null
  };
  windowStates.set(window, state);

  console.log('[MAIN] Loading index.html from:', activeAppDir);
  window.loadFile(path.join(activeAppDir, 'index.html'));

  let hasShownInitialWindow = false;
  const displayWindow = () => {
    if (hasShownInitialWindow) return;
    if (window && !window.isDestroyed()) {
      hasShownInitialWindow = true;
      console.log('[MAIN] Showing window now! Bounds:', window.getBounds());
      if (window.isMinimized()) window.restore();
      try { window.setOpacity(0); } catch (_) {}
      window.show();
      window.setAlwaysOnTop(true);
      window.focus();
      sendToWindow(window, 'window-reveal', { phase: 'entering' });
      animateWindowOpacityGlobal(window, 0, 1, 220);
      setTimeout(() => {
        if (!state.isMiniPlayer && window && !window.isDestroyed()) {
          window.setAlwaysOnTop(false);
        }
      }, 500);
    }
  };

  window.once('ready-to-show', () => {
    console.log('[MAIN] ready-to-show event fired!');
    displayWindow();
    state.updateCheckTimer = setTimeout(() => {
      state.updateCheckTimer = null;
      if (window.isDestroyed()) return;
      glassUpdater.checkForUpdates();
    }, 4000);
  });

  // Fallback to guarantee window visibility even if ready-to-show is delayed
  setTimeout(displayWindow, 1500);

  window.webContents.on('did-finish-load', () => {
    console.log('[MAIN] did-finish-load event fired!');
  });

  window.webContents.on('render-process-gone', (e, details) => {
    console.error('[MAIN] Renderer process gone:', details);
  });



  // Notify renderer of window maximize events to toggle rounded corners
  window.on('maximize', () => {
    sendToWindow(window, 'window-maximized-status', true);
  });

  window.on('unmaximize', () => {
    sendToWindow(window, 'window-maximized-status', false);
  });

  // Windows can silently drop the topmost flag (focus loss, restore, other topmost apps).
  // While in mini-player mode AND visible (never during Capsule mode), re-pin it on every such event.
  const reassertMiniPlayerOnTop = () => {
    if (!state.isMiniPlayer || isCapsuleActive || isCapsuleTransitioning || state.isTogglingMini || !window.isVisible()) return;
    enforceMiniPlayerOnTop(window);
  };
  window.on('blur', reassertMiniPlayerOnTop);
  window.on('minimize', () => {
    sendToWindow(window, 'window-mode-changed', { mode: 'minimized', gamingEco: true });
  });
  window.on('restore', () => {
    if (!isCapsuleActive && !isCapsuleTransitioning) {
      try { window.setOpacity(0); } catch (_) {}
      sendToWindow(window, 'window-reveal', { phase: 'entering' });
      animateWindowOpacityGlobal(window, 0, 1, 180);
      if (!state.isMiniPlayer) {
        sendToWindow(window, 'window-mode-changed', { mode: 'normal', gamingEco: false });
      }
    }
    reassertMiniPlayerOnTop();
  });
  window.on('show', () => {
    reassertMiniPlayerOnTop();
    if (!isCapsuleActive && !isCapsuleTransitioning && !state.isMiniPlayer) {
      sendToWindow(window, 'window-mode-changed', { mode: 'normal', gamingEco: false });
    }
  });
  window.on('always-on-top-changed', (event, isAlwaysOnTop) => {
    if (!isAlwaysOnTop && state.isMiniPlayer && !isCapsuleActive && !isCapsuleTransitioning && window.isVisible()) {
      setImmediate(reassertMiniPlayerOnTop);
    }
  });

  // A renderer reload must not leave a 370x110 window showing the full layout.
  window.webContents.on('did-finish-load', () => {
    sendToWindow(window, 'mini-player-toggled', state.isMiniPlayer);
  });

  window.on('close', (e) => {
    if (desktopPrefs.closeToTray && !isQuitting) {
      e.preventDefault();
      sendToWindow(window, 'window-mode-changed', { mode: 'minimized', gamingEco: true });
      window.hide();
    }
  });

  // Mini-player state is owned by the window and controlled by the one-time IPC handlers.
  window.on('closed', () => {
    if (state.resizeLockTimer) clearTimeout(state.resizeLockTimer);
    if (state.updateCheckTimer) clearTimeout(state.updateCheckTimer);
    windowStates.delete(window);
    if (mainWindow === window) mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Duplicate instance: link was forwarded to the running player via 'second-instance'.
  if (!hasSingleInstanceLock) return;

  registerShareProtocol();

  // Configure native DNS-over-HTTPS (DoH) in Electron with automatic OS DNS fallback
  try {
    if (typeof app.configureHostResolver === 'function') {
      app.configureHostResolver({
        enableBuiltInResolver: true,
        secureDnsMode: 'automatic',
        secureDnsServers: [
          'https://cloudflare-dns.com/dns-query',
          'https://dns.google/dns-query',
          'https://dns.quad9.net/dns-query'
        ]
      });
      console.log('[DNS-over-HTTPS] Automatic DoH host resolver with OS fallback configured.');
    }
  } catch (dohErr) {
    console.warn('[DNS-over-HTTPS Warning] Failed to configure DoH:', dohErr.message);
  }

  initDiscordRPC();
  startAntiDpiBridge();
  registerIpcHandlers();
  createWindow();
  initSystemTray();
  registerGlobalMediaShortcuts();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  if (capsuleWindow && !capsuleWindow.isDestroyed()) {
    try { capsuleWindow.destroy(); } catch (_) {}
    capsuleWindow = null;
  }
  if (tray && !tray.isDestroyed()) {
    try { tray.destroy(); } catch (_) {}
    tray = null;
  }
});

app.on('will-quit', () => {
  try {
    if (globalShortcut && typeof globalShortcut.unregisterAll === 'function') {
      globalShortcut.unregisterAll();
    }
  } catch (_) {}
});

app.on('window-all-closed', () => {
  if (desktopPrefs.closeToTray && !isQuitting) return;
  if (process.platform !== 'darwin') app.quit();
});
