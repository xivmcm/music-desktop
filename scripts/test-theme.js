/**
 * Unit tests for GlassPlayer Theme Engine module
 * (js/theme/theme-engine.js)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    passCount++;
  } else {
    console.error(`[FAIL] ${message}`);
    failCount++;
  }
}

// Mock CSSStyleDeclaration
class MockStyleDeclaration {
  constructor() {
    this._props = new Map();
  }
  setProperty(prop, val) {
    this._props.set(prop, String(val));
  }
  getPropertyValue(prop) {
    return this._props.get(prop) || '';
  }
  removeProperty(prop) {
    this._props.delete(prop);
  }
}

// Mock DOM
const rootStyle = new MockStyleDeclaration();
const rootClassList = new Set();
const bodyClassList = new Set();

const mockElements = {
  'bg-video-element': {
    classList: {
      contains: () => true,
      add: () => {},
      remove: () => {}
    },
    pause: () => {},
    play: () => Promise.resolve(),
    removeAttribute: () => {},
    load: () => {}
  },
  'current-cover': {
    src: 'http://localhost/cover.jpg',
    complete: true,
    addEventListener: () => {}
  }
};

const domEvents = {};
let nextRafId = 1;

const sandbox = {
  console,
  Math,
  Date,
  Set,
  Map,
  Array,
  Number,
  String,
  Object,
  Boolean,
  Promise,
  setTimeout,
  clearTimeout,
  requestAnimationFrame: (cb) => { setTimeout(cb, 0); return nextRafId++; },
  cancelAnimationFrame: () => {},
  window: null,
  document: {
    readyState: 'complete',
    documentElement: {
      style: rootStyle,
      classList: {
        add: (c) => rootClassList.add(c),
        remove: (c) => rootClassList.delete(c),
        toggle: (c, state) => { if (state) rootClassList.add(c); else rootClassList.delete(c); },
        contains: (c) => rootClassList.has(c)
      }
    },
    body: {
      classList: {
        add: (c) => bodyClassList.add(c),
        remove: (c) => bodyClassList.delete(c),
        contains: (c) => bodyClassList.has(c)
      }
    },
    getElementById: (id) => mockElements[id] || null,
    createElement: (tag) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: () => {},
            getImageData: () => ({
              data: new Uint8Array([
                200, 50, 50, 255,
                200, 50, 50, 255,
                20, 20, 20, 255
              ])
            })
          })
        };
      }
      return { id: '', rel: '', href: '' };
    },
    addEventListener: (evt, fn) => {
      domEvents[evt] = domEvents[evt] || [];
      domEvents[evt].push(fn);
    },
    head: { appendChild: () => {} }
  },
  localStorage: {
    _data: {},
    getItem: function (k) { return this._data[k] || null; },
    setItem: function (k, v) { this._data[k] = String(v); },
    removeItem: function (k) { delete this._data[k]; }
  },
  addEventListener: (evt, fn) => {
    domEvents[evt] = domEvents[evt] || [];
    domEvents[evt].push(fn);
  },
  showToastNotification: () => {},
  GP: {}
};

sandbox.window = sandbox;

console.log('====================================================');
console.log('     GLASSPLAYER JS/THEME-ENGINE UNIT TESTS         ');
console.log('====================================================\n');

// 1. First run utils.js in sandbox so theme engine can resolve utility helpers
const utilsCode = fs.readFileSync(path.join(__dirname, '../js/core/utils.js'), 'utf8');
vm.runInNewContext(utilsCode, sandbox);

// 2. Run theme-engine.js in sandbox
const themeCode = fs.readFileSync(path.join(__dirname, '../js/theme/theme-engine.js'), 'utf8');
vm.runInNewContext(themeCode, sandbox);

assert(sandbox.GP && sandbox.GP.Theme, 'GP.Theme namespace exists');
assert(sandbox.DEFAULT_CUSTOM_THEME && sandbox.DEFAULT_CUSTOM_THEME.version === 3, 'DEFAULT_CUSTOM_THEME exists with version 3');
assert(typeof sandbox.normalizeCustomTheme === 'function', 'normalizeCustomTheme function exists');
assert(typeof sandbox.applyCustomTheme === 'function', 'applyCustomTheme function exists');
assert(typeof sandbox.commitCustomTheme === 'function', 'commitCustomTheme function exists');
assert(typeof sandbox.getStoredCustomTheme === 'function', 'getStoredCustomTheme function exists');
assert(typeof sandbox.applyTheme === 'function', 'applyTheme function exists');
assert(typeof sandbox.setAccentOverride === 'function', 'setAccentOverride function exists');
assert(typeof sandbox.resetAccentColor === 'function', 'resetAccentColor function exists');
assert(typeof sandbox.extractDominantColor === 'function', 'extractDominantColor function exists');

// 3. Test normalizeCustomTheme
const normalizedDefault = sandbox.normalizeCustomTheme(null);
assert(normalizedDefault.bgColor1 === '#1a1d2b', 'normalizeCustomTheme handles null fallback');
assert(normalizedDefault.cardStyle === 'glass', 'normalizeCustomTheme defaults cardStyle to glass');

const customInput = {
  bgColor1: '#FF0000',
  blur: 999, // Should clamp to 60
  windowRadius: -10, // Should clamp to 0
  cardStyle: 'invalid_style' // Should fallback to glass
};
const normalizedCustom = sandbox.normalizeCustomTheme(customInput);
assert(normalizedCustom.bgColor1 === '#ff0000', 'Hex color lowercased and preserved');
assert(normalizedCustom.blur === 60, 'Blur clamped to max 60');
assert(normalizedCustom.windowRadius === 0, 'Window radius clamped to min 0');
assert(normalizedCustom.cardStyle === 'glass', 'Invalid cardStyle replaced with fallback');

// 4. Test applyCustomTheme & CSS token propagation
sandbox.applyCustomTheme(normalizedCustom);
assert(rootStyle.getPropertyValue('--bg-gradient').includes('#ff0000'), 'CSS variable --bg-gradient updated');
assert(rootStyle.getPropertyValue('--blur') === 'blur(60px)', 'CSS variable --blur calculated');
assert(rootStyle.getPropertyValue('--window-radius') === '0px', 'CSS variable --window-radius updated');
assert(rootStyle.getPropertyValue('--text-color').length > 0, 'CSS variable --text-color calculated');

// 5. Test Accent Override
sandbox.setAccentOverride('#00FF00');
assert(sandbox.activeAccentOverride === '#00ff00', 'activeAccentOverride set properly');
sandbox.resetAccentColor();
assert(sandbox.activeAccentOverride === null, 'resetAccentColor clears override');

// 6. Test Dominant Color Extraction (must return valid 6-digit #hex so setAccentOverride works!)
const mockImg = { src: 'cover.jpg' };
const extracted = sandbox.extractDominantColor(mockImg);
assert(typeof extracted === 'string' && /^#[0-9a-f]{6}$/i.test(extracted), `extractDominantColor returns valid #hex color (${extracted})`);
sandbox.setAccentOverride(extracted);
assert(sandbox.activeAccentOverride === extracted.toLowerCase(), 'setAccentOverride accepts extracted hex color');
sandbox.setAccentOverride('rgb(200, 50, 50)');
assert(sandbox.activeAccentOverride === '#c83232', 'setAccentOverride converts rgb(...) strings to #hex');
sandbox.resetAccentColor();

// 7. Test Transparency Direction (0 = solid/high alpha, 1 = sheer glass/low alpha)
const solidModel = sandbox.computeThemeSurfaceModel({ panelTransparency: 0, cardStyle: 'glass' });
const glassModel = sandbox.computeThemeSurfaceModel({ panelTransparency: 1, cardStyle: 'glass' });
assert(solidModel.cardAlpha > glassModel.cardAlpha, `panelTransparency 0 (${solidModel.cardAlpha}) is more opaque than 1 (${glassModel.cardAlpha})`);
assert(solidModel.panelAlpha > glassModel.panelAlpha, `panelAlpha 0 (${solidModel.panelAlpha}) is more opaque than 1 (${glassModel.panelAlpha})`);
assert(solidModel.playerAlpha > glassModel.playerAlpha, `playerAlpha 0 (${solidModel.playerAlpha}) is more opaque than 1 (${glassModel.playerAlpha})`);

// 8. Test Composite Card Contrast (light card + dark text on dark bg MUST keep dark text on card!)
sandbox.applyCustomTheme({
  bgColor1: '#1e1e24',
  bgColor2: '#0a0a0c',
  cardBg: '#e5e7eb',
  textColor: '#111111',
  panelTransparency: 0.2,
  autoContrast: true
});
assert(rootStyle.getPropertyValue('--surface-text-color') === '#111111', 'Light card respects dark preferred textColor (#111111)');
assert(rootStyle.getPropertyValue('--radius-card') === '16px', 'Default --radius-card applied');
assert(Array.isArray(sandbox.STUDIO_PALETTE_PRESETS) && sandbox.STUDIO_PALETTE_PRESETS.length >= 6, 'STUDIO_PALETTE_PRESETS populated');
const diag = sandbox.getContrastDiagnostics({ bgColor1: '#eef1f7', bgColor2: '#d8dfec', cardBg: '#ffffff', playerBg: '#f6f8fc', textColor: '#141724' });
assert(diag && diag.grade === 'AAA' && diag.minRatio >= 7, `Light theme achieves AAA contrast (${diag.minRatio}:1)`);

// 9. Test Theme Storage and Commit
const committed = sandbox.commitCustomTheme({ bgColor1: '#123456', cardRadius: 22, headerStyle: 'blend', wallpaperBlur: 8 }, { persist: true });
assert(sandbox.localStorage.getItem('gp_custom_theme').includes('#123456'), 'commitCustomTheme persists to localStorage');
const stored = sandbox.getStoredCustomTheme();
assert(stored.bgColor1 === '#123456', 'getStoredCustomTheme retrieves persisted theme');
assert(stored.cardRadius === 22, 'cardRadius persisted properly');
assert(stored.headerStyle === 'blend', 'headerStyle persisted properly');
assert(stored.wallpaperBlur === 8, 'wallpaperBlur persisted properly');

// Verify v1.22.0 focal crop, independent mini-player background & refined heart tokens
const v122Theme = sandbox.normalizeCustomTheme({
  bgPosX: 120,
  bgPosY: -10,
  bgZoom: 300,
  miniBgMode: 'cover',
  miniWallpaperBlur: 3,
  miniBgOpacity: 90,
  miniBgPosX: 25,
  miniBgPosY: 75,
  miniBgZoom: 140
});
assert(v122Theme.bgPosX === 100 && v122Theme.bgPosY === 0 && v122Theme.bgZoom === 250, 'Theme normalizes & clamps bgPosX/Y/Zoom');
assert(v122Theme.miniBgMode === 'cover' && v122Theme.miniWallpaperBlur === 3 && v122Theme.miniBgZoom === 140, 'Theme preserves independent mini-player background settings');
sandbox.applyCustomTheme(v122Theme);
assert(rootStyle.getPropertyValue('--like-color') === '#e11d48', 'Dark theme sets refined --like-color (#e11d48)');
assert(rootStyle.getPropertyValue('--mini-bg-pos-x') === '25%', 'applyCustomTheme sets --mini-bg-pos-x');
assert(rootStyle.getPropertyValue('--bg-zoom') === '250', 'applyCustomTheme sets --bg-zoom');

// Check light theme heart color
const lightHeartTheme = sandbox.normalizeCustomTheme({ bgColor1: '#f0f2f8', bgColor2: '#e2e8f0', textColor: '#141724' });
sandbox.applyCustomTheme(lightHeartTheme);
assert(rootStyle.getPropertyValue('--like-color') === '#be123c', 'Light theme sets deeper ruby --like-color (#be123c)');

// 10. Verify v1.26.0 Theme Engine v3 features (presets, migration, wide alpha, sidebar, player bar, concentric radii, Liquid Glass tokens)
const v2Sample = {
  version: 2,
  bgColor1: '#221133',
  bgColor2: '#0b0612',
  cardRadius: 20,
  panelTransparency: 0.65
};
const migratedV3 = sandbox.GP.Theme.migrateThemeV2toV3(v2Sample);
assert(migratedV3.version === 3, 'migrateThemeV2toV3 upgrades version to 3');
assert(migratedV3.bgColor1 === '#221133' && migratedV3.cardRadius === 20, 'migrateThemeV2toV3 preserves user colors & cardRadius');
assert(migratedV3.sidebarLiquidMode === 'organic', 'migrateThemeV2toV3 defaults sidebarLiquidMode to organic');
assert(migratedV3.playerBarStyle === 'floating', 'migrateThemeV2toV3 defaults playerBarStyle to floating');
assert(migratedV3.ambientMeshEnabled === true, 'migrateThemeV2toV3 defaults ambientMeshEnabled to true');

const presets = sandbox.GP.Theme.BUILTIN_THEME_PRESETS;
['theme-dark-glass', 'theme-frosted-midnight', 'theme-silver-matrix', 'theme-pink-white', 'theme-oled-minimal'].forEach((key) => {
  assert(Boolean(presets && presets[key]), `BUILTIN_THEME_PRESETS contains ${key}`);
});

sandbox.applyTheme('theme-frosted-midnight');
const activeCfg = sandbox.GP.Theme.getActiveThemeConfig();
assert(activeCfg && activeCfg.basePreset === 'theme-frosted-midnight', 'getActiveThemeConfig returns active preset config');

// Wide dynamic transparency range & sidebarTransparency override
const mOpaque = sandbox.computeThemeSurfaceModel({ panelTransparency: 0, cardStyle: 'glass', glassEnabled: true });
const mSheer = sandbox.computeThemeSurfaceModel({ panelTransparency: 1, cardStyle: 'glass', glassEnabled: true });
assert((mOpaque.cardAlpha - mSheer.cardAlpha) >= 0.45, `Wide cardAlpha range (${mOpaque.cardAlpha} -> ${mSheer.cardAlpha})`);
assert((mOpaque.sidebarAlpha - mSheer.sidebarAlpha) >= 0.45, `Wide sidebarAlpha range (${mOpaque.sidebarAlpha} -> ${mSheer.sidebarAlpha})`);
const mCustomSidebar = sandbox.computeThemeSurfaceModel({ panelTransparency: 0, sidebarTransparency: 0.9, cardStyle: 'glass', glassEnabled: true });
assert(mCustomSidebar.sidebarAlpha < mOpaque.sidebarAlpha, `sidebarTransparency override reduces sidebarAlpha (${mCustomSidebar.sidebarAlpha} < ${mOpaque.sidebarAlpha})`);

// Body classes for playerBarStyle, sidebarLiquidMode, ambientMeshEnabled
sandbox.applyCustomTheme({
  playerBarStyle: 'docked',
  sidebarLiquidMode: 'aura',
  ambientMeshEnabled: true,
  cardRadius: 20,
  controlRadius: null,
  blur: 26,
  wallpaperBlur: 18,
  miniBlurSync: false,
  miniBlur: 10,
  miniWallpaperBlur: 4
});
assert(bodyClassList.has('player-bar-docked'), 'playerBarStyle docked adds body.player-bar-docked');
assert(bodyClassList.has('sidebar-liquid-aura'), 'sidebarLiquidMode aura adds body.sidebar-liquid-aura');
assert(bodyClassList.has('ambient-mesh-on'), 'ambientMeshEnabled true adds body.ambient-mesh-on');
assert(rootStyle.getPropertyValue('--radius-control') === '13px', 'Auto concentric --radius-control = Math.round(cardRadius * 0.65)');
assert(rootStyle.getPropertyValue('--mini-wallpaper-blur') === '4px', 'miniWallpaperBlur sets --mini-wallpaper-blur independently');
assert(rootStyle.getPropertyValue('--mini-glass-filter').includes('blur(10px)'), 'miniBlurSync false applies independent miniBlur to --mini-glass-filter');

// Explicit controlRadius override & Liquid Glass optical CSS tokens
sandbox.applyCustomTheme({ cardRadius: 20, controlRadius: 8, blur: 26, saturation: 175, cardStyle: 'glass', glassEnabled: true });
assert(rootStyle.getPropertyValue('--radius-control') === '8px', 'Explicit controlRadius overrides concentric --radius-control');
assert(rootStyle.getPropertyValue('--glass-filter').includes('saturate('), '--glass-filter includes saturate()');
assert(rootStyle.getPropertyValue('--card-border-top').length > 0, '--card-border-top specular token emitted');
assert(rootStyle.getPropertyValue('--sidebar-filter').length > 0, '--sidebar-filter token emitted');
assert(rootStyle.getPropertyValue('--player-bar-filter').length > 0, '--player-bar-filter token emitted');
assert(rootStyle.getPropertyValue('--surface-sheen').length > 0, '--surface-sheen token emitted');

console.log('\n----------------------------------------------------');
console.log(`TEST RESULTS: ${passCount} / ${passCount + failCount} PASSED`);
if (failCount === 0) {
  console.log('[ALL TESTS PASSED SUCCESSFULLY]');
} else {
  console.error(`[SOME TESTS FAILED: ${failCount}]`);
  process.exit(1);
}
console.log('====================================================\n');
