/**
 * GlassPlayer v1.25.0 Verification Suite
 * Tests:
 *  - Hot-update bootstrap fix & IPC capability/relaunch handlers in main.js
 *  - Gallery 2.0 translation, Fonwall URL format, orientation filter & target: 'capsule'
 *  - ThemeEngine Capsule defaults, normalization & clamping
 *  - PlayerController 3-state repeat ('off' -> 'all' -> 'one' -> 'off') & queue helpers
 *  - Essentials: sleep timer, mute toggle, session resume serialization, shortcuts modal
 *  - Zero emojis across all new & updated v1.25.0 UI files
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
let passed = 0;
const pendingPromises = [];

function test(name, fn) {
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      pendingPromises.push(res.then(() => {
        console.log(`PASS: ${name}`);
        passed++;
      }).catch((err) => {
        console.error(`FAIL: ${name}`);
        console.error(err);
        process.exit(1);
      }));
      return;
    }
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

// 1. Hot-update bootstrap & main.js handlers
const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
test('main.js fixes hot-update bootstrap & resets globals on catch', () => {
  assert(mainSrc.includes('Module._initPaths'), 'Missing Module._initPaths');
  assert(mainSrc.includes('safeRequireFromAsar'), 'Missing safeRequireFromAsar');
  assert(mainSrc.includes('global.__GP_HOT_DIR = null'), 'Missing __GP_HOT_DIR reset on catch');
  assert(mainSrc.includes("ipcMain.handle('get-main-capabilities'"), 'Missing get-main-capabilities');
  assert(mainSrc.includes("ipcMain.on('relaunch-app'"), 'Missing relaunch-app');
  assert(mainSrc.includes('initSystemTray'), 'Missing System Tray init');
  assert(mainSrc.includes('registerGlobalMediaShortcuts'), 'Missing global shortcuts init');
  assert(mainSrc.includes('createCapsuleWindow'), 'Missing capsule window manager');
  assert(mainSrc.includes('fetchFonwallBgItems'), 'Missing Fonwall HD source');
  assert(mainSrc.includes('fetchGiphyHtmlBgItems'), 'Missing Giphy HTML fallback');
  assert(mainSrc.includes('translateBgQuerySmart'), 'Missing smart RU/EN translator');
  assert(mainSrc.includes('domain=${domain}'), 'Fonwall URL missing dynamic shard domain param');
  assert(mainSrc.includes('fonwall.ru/search/'), 'Fonwall URL missing direct /search/<q>/ path');
});

// 2. preload.js & capsule-preload.js
test('preload.js & capsule-preload.js expose all v1.25.0 IPC methods', () => {
  const preloadSrc = fs.readFileSync(path.join(rootDir, 'preload.js'), 'utf8');
  const capPreloadSrc = fs.readFileSync(path.join(rootDir, 'capsule-preload.js'), 'utf8');
  ['relaunchApp', 'getMainCapabilities', 'toggleCapsule', 'syncCapsuleState', 'syncCapsuleTheme', 'toggleCapsuleGhost', 'updateDesktopPrefs', 'onCapsuleAction', 'onGlobalMediaAction', 'onWindowModeChanged'].forEach(fn => {
    assert(preloadSrc.includes(fn), `preload.js missing ${fn}`);
  });
  ['sendAction', 'setPointerCapture', 'dragDelta', 'snapAnchor', 'toggleGhost', 'onStateUpdate', 'onThemeUpdate', 'onGhostChanged'].forEach(fn => {
    assert(capPreloadSrc.includes(fn), `capsule-preload.js missing ${fn}`);
  });
});

// 3. ThemeEngine Capsule defaults & normalization
function loadScriptIntoSandbox(relPath, sandbox) {
  const code = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: relPath });
}

test('ThemeEngine normalizes and clamps Capsule settings cleanly', () => {
  const sandbox = {
    window: {},
    document: undefined,
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    console
  };
  sandbox.window = sandbox;
  loadScriptIntoSandbox('js/core/utils.js', sandbox);
  loadScriptIntoSandbox('js/theme/theme-engine.js', sandbox);

  const T = sandbox.GP.Theme;
  assert.strictEqual(T.DEFAULT_CUSTOM_THEME.capsuleShape, 'drop');
  assert.strictEqual(T.DEFAULT_CUSTOM_THEME.capsuleAnchor, 'top-center');
  assert.strictEqual(T.DEFAULT_CUSTOM_THEME.capsuleSurface, 'sync');
  assert.strictEqual(T.DEFAULT_CUSTOM_THEME.capsuleLocked, true);
  assert.strictEqual(T.DEFAULT_CUSTOM_THEME.capsuleGamingEco, true);
  assert.strictEqual(T.DEFAULT_CUSTOM_THEME.capsuleIdleOpacity, 96);

  const norm = T.normalizeCustomTheme({
    capsuleShape: 'invalid_shape',
    capsuleAnchor: 'mars',
    capsuleSurface: 'gold',
    capsuleIdleOpacity: 12,
    capsuleSlimIdle: true,
    capsuleGamingEco: false
  });
  assert.strictEqual(norm.capsuleShape, 'drop');
  assert.strictEqual(norm.capsuleAnchor, 'top-center');
  assert.strictEqual(norm.capsuleSurface, 'sync');
  assert.strictEqual(norm.capsuleIdleOpacity, 55);
  assert.strictEqual(norm.capsuleSlimIdle, true);
  assert.strictEqual(norm.capsuleGamingEco, false);
  assert.strictEqual(typeof T.applyCapsuleBackgroundImage, 'function');
});

// 4. Gallery 2.0 client helpers
test('BackgroundGallery exposes orientation filter, capsule target & recovery card', () => {
  const gSrc = fs.readFileSync(path.join(rootDir, 'js/theme/background-gallery.js'), 'utf8');
  assert(gSrc.includes('No handler registered'), 'Missing No handler registered recovery');
  assert(gSrc.includes('relaunchApp'), 'Missing relaunchApp button handler');
  assert(gSrc.includes("target === 'capsule'"), 'Missing capsule target support');
  assert(gSrc.includes('gp_bg_gallery_history_v1'), 'Missing search history key');
  assert(gSrc.includes('bg-lb-capsule'), 'Missing Lightbox В Капсулу button');

  const sandbox = {
    window: {},
    document: undefined,
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    console
  };
  sandbox.window = sandbox;
  loadScriptIntoSandbox('js/theme/background-gallery.js', sandbox);
  const G = sandbox.GP.BackgroundGallery;
  const items = [
    { id: '1', width: 1920, height: 1080 },
    { id: '2', width: 1080, height: 1920 },
    { id: '3', width: 1200, height: 1200 }
  ];
  assert.strictEqual(G.filterByOrientation(items, 'all').length, 3);
  assert.strictEqual(G.filterByOrientation(items, 'landscape').length, 1);
  assert.strictEqual(G.filterByOrientation(items, 'portrait').length, 1);
});

// 5. PlayerController 3-state repeat & Queue helpers
test('PlayerController supports 3-state repeat & queue management while preserving isRepeat compat', () => {
  const sandbox = {
    window: {},
    global: {},
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  };
  sandbox.window = sandbox;
  sandbox.global = sandbox;
  loadScriptIntoSandbox('js/player/player-controller.js', sandbox);

  const P = sandbox.GP.Player;
  assert.strictEqual(P.getRepeatMode(), 'off');
  assert.strictEqual(sandbox.isRepeat, false);

  assert.strictEqual(P.toggleRepeat(), true);
  assert.strictEqual(P.getRepeatMode(), 'all');
  assert.strictEqual(sandbox.isRepeat, true);

  assert.strictEqual(P.toggleRepeat(), true);
  assert.strictEqual(P.getRepeatMode(), 'one');
  assert.strictEqual(sandbox.isRepeat, true);

  assert.strictEqual(P.toggleRepeat(), false);
  assert.strictEqual(P.getRepeatMode(), 'off');
  assert.strictEqual(sandbox.isRepeat, false);

  // Queue helpers
  P.setPlaylist([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]);
  P.setCurrentTrackIndex(0);
  P.playNextInQueue({ id: 'c', title: 'C' });
  assert.deepStrictEqual(P.getPlaylist().map(t => t.id), ['a', 'c', 'b']);

  P.addToQueue({ id: 'd', title: 'D' });
  assert.deepStrictEqual(P.getPlaylist().map(t => t.id), ['a', 'c', 'b', 'd']);

  P.removeFromQueue(1);
  assert.deepStrictEqual(P.getPlaylist().map(t => t.id), ['a', 'b', 'd']);

  P.clearUpcomingQueue();
  assert.deepStrictEqual(P.getPlaylist().map(t => t.id), ['a']);
});

// 6. Essentials module
test('Essentials module handles sleep timer, mute toggle & session serialization', () => {
  const mockAudio = { volume: 0.75, paused: true, currentTime: 42 };
  const store = {};
  const sandbox = {
    window: { audioPlayer: mockAudio },
    audioPlayer: mockAudio,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    },
    console,
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    Date,
    Math
  };
  sandbox.window.localStorage = sandbox.localStorage;
  loadScriptIntoSandbox('js/core/shortcuts-and-essentials.js', sandbox);
  const E = sandbox.window.GP.Essentials;

  assert.strictEqual(E.toggleMute(), true);
  assert.strictEqual(mockAudio.volume, 0);
  assert.strictEqual(E.toggleMute(), false);
  assert.strictEqual(mockAudio.volume, 0.75);

  E.setSleepTimer('track');
  assert.strictEqual(E.getSleepTimerState().mode, 'track');
  assert.strictEqual(E.consumeEndOfTrackSleep(), true);
  assert.strictEqual(E.getSleepTimerState().active, false);

  E.setSleepTimer(15);
  assert.strictEqual(E.getSleepTimerState().active, true);
  E.cancelSleepTimer({ silent: true });
  assert.strictEqual(E.getSleepTimerState().active, false);

  const s = E.serializeSession({ id: 't1', title: 'Track 1', artist: 'Art', source: 'soundcloud' }, 33.5);
  assert.strictEqual(s.track.id, 't1');
  assert.strictEqual(s.currentTime, 33.5);
  assert.strictEqual(E.serializeSession({ id: 'loc1', source: 'local', blobUrl: 'blob:123' }, 10), null);
});

// 7. Zero emojis in all v1.25.0 UI files
test('Zero emojis across new/updated v1.25.0 UI files', () => {
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const filesToScan = [
    'capsule.html',
    'js/capsule/capsule.js',
    'js/theme/background-gallery.js',
    'js/core/shortcuts-and-essentials.js',
    'js/components/changelog.js'
  ];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    const match = content.match(emojiRegex);
    assert(!match, `Found emoji "${match ? match[0] : ''}" in ${rel}`);
  }
});

// 8. capsule.html & capsule.css key UI invariants
test('capsule.html & capsule.css enforce Drop SVG ears, unclipped 464x204 frame, light EQ & smooth drag morph', () => {
  const html = fs.readFileSync(path.join(rootDir, 'capsule.html'), 'utf8');
  const css = fs.readFileSync(path.join(rootDir, 'css/components/capsule.css'), 'utf8');
  assert(html.includes('capsule-ear-left') && html.includes('capsule-ear-right'), 'Missing Drop SVG ears');
  assert(html.includes('data-dragging="false"'), 'Missing data-dragging attribute on capsule-stage');
  assert(css.includes('width: 464px') && css.includes('height: 204px'), 'Missing fixed 464x204 unclipped frame');
  assert(css.includes('[data-slim="true"][data-state="idle"] .capsule-shell'), 'Missing Whisper-Slim idle style');
  assert(css.includes('margin-right: -1px') && css.includes('margin-left: -1px'), 'Missing -1px Drop ear overlap to prevent seam');
  assert(css.includes('border: none') && css.includes('drop-shadow'), 'Missing borderless seamless Drop fusion shadow');
  assert(!css.includes('backdrop-filter: blur'), 'Transparent capsule window must not burn CPU/GPU with useless backdrop-filter');
  assert(css.includes('steps(6, end)'), 'Collapsed EQ must use low-FPS stepped cadence');
  assert(css.includes('[data-dragging="true"] .capsule-ear'), 'Drop ears must smoothly collapse while dragging');
});

// 9. Capsule clickability, eco CPU fixes, smooth drag/glide, mini->capsule bug fix & global mute hotkey
test('main.js & renderer.js fix CPU leaks, mini->capsule ghost bug, smooth glide & global mute hotkey', () => {
  const capBlockStart = mainSrc.indexOf('function createCapsuleWindow()');
  const capBlockEnd = mainSrc.indexOf('function applyMainWindowModeSilently(');
  const capBlock = mainSrc.slice(capBlockStart, capBlockEnd);
  assert(!capBlock.includes('backgroundThrottling: false'), 'capsuleWindow must not combine focusable:false + backgroundThrottling:false');
  assert(!mainSrc.includes('setBackgroundThrottling(false)'), 'Hidden mainWindow must not disable Chromium background throttling in capsule mode');
  assert(!mainSrc.includes('setFrameRate(1)'), 'main.js must not call setFrameRate(1) on non-OSR window');
  assert(!mainSrc.includes('setFrameRate(60)'), 'main.js must not call setFrameRate(60) on non-OSR window');
  assert(mainSrc.includes("ipcMain.on('window-drag-start'"), 'Missing window-drag-start IPC');
  assert(mainSrc.includes("ipcMain.on('window-drag-move'"), 'Missing window-drag-move IPC');
  assert(mainSrc.includes("ipcMain.on('window-drag-end'"), 'Missing window-drag-end IPC');
  assert(mainSrc.includes('screen.getCursorScreenPoint()'), 'Window drag must use getCursorScreenPoint');
  assert(mainSrc.includes('setFocusable(true)'), 'capsule-pointer-capture must enable focusable when interactive');
  assert(mainSrc.includes('releaseMiniPlayerOnTop(mainWindow)'), 'enterCapsuleMode must release mini-player topmost before hiding');
  assert(mainSrc.includes('animateCapsuleBounds'), 'Capsule must smoothly glide on drop/anchor change');
  assert(mainSrc.includes("ipcMain.handle('set-global-mute-shortcut'"), 'Missing global mute shortcut IPC');
  assert(mainSrc.includes("globalMuteShortcut: 'Alt+Shift+M'"), 'Missing default global mute shortcut');

  const rendererSrc = fs.readFileSync(path.join(rootDir, 'renderer.js'), 'utf8');
  assert(rendererSrc.includes('stopAmbientParticles'), 'renderer.js must call stopAmbientParticles (not stopAmbient typo)');
  assert(rendererSrc.includes("type === 'toggle-mute'"), 'renderer.js must handle global toggle-mute command');
});

// 10. Audio output device switches both <audio> and AudioContext
test('Essentials.setAudioOutputDevice switches both audio element and AudioContext sinkId', async () => {
  const called = { audio: null, ctx: null };
  const mockAudio = { volume: 0.75, paused: true, currentTime: 0, setSinkId: async (id) => { called.audio = id; } };
  const mockAudioApi = { setAudioContextSinkId: async (id) => { called.ctx = id; return true; } };
  const store = {};
  const sandbox = {
    window: { audioPlayer: mockAudio, GP: { Audio: mockAudioApi } },
    audioPlayer: mockAudio,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    },
    console,
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    Date,
    Math
  };
  sandbox.window.localStorage = sandbox.localStorage;
  loadScriptIntoSandbox('js/core/shortcuts-and-essentials.js', sandbox);
  const ok = await sandbox.window.GP.Essentials.setAudioOutputDevice('monitor_hdmi_1', { silent: true });
  assert.strictEqual(ok, true);
  assert.strictEqual(called.audio, 'monitor_hdmi_1');
  assert.strictEqual(called.ctx, 'monitor_hdmi_1');
});

// 11. LIVE video cropping & bg-video object-position wiring
test('LIVE video wallpapers support cropping across CSS, Settings, and Gallery', () => {
  const uiPolish = fs.readFileSync(path.join(rootDir, 'css/components/ui-polish.css'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(rootDir, 'js/views/settings-view.js'), 'utf8');
  const gallerySrc = fs.readFileSync(path.join(rootDir, 'js/theme/background-gallery.js'), 'utf8');
  assert(uiPolish.includes('object-position: var(--bg-pos-x'), 'ui-polish.css .bg-video missing object-position var');
  assert(settingsSrc.includes('gp-crop-video-layer'), 'settings-view.js missing video crop layer');
  assert(settingsSrc.includes('studio-wallpaper-video-thumb'), 'settings-view.js missing live video preview thumb');
  assert(!gallerySrc.includes("${!isVideo ? '<button type=\"button\" id=\"bg-lb-crop\""), 'Gallery Lightbox should allow cropping LIVE videos');
  assert(gallerySrc.includes('if (openCropAfter)'), 'Gallery applyBackgroundItem should allow openCropAfter for video');
});

Promise.all(pendingPromises).then(() => {
  console.log(`\nALL ${passed} CAPSULE & ESSENTIALS TESTS PASSED!`);
});
