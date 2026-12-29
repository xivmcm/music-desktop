/**
 * GlassPlayer - Theme Engine & Adaptive Customization System
 * Namespace: window.GP.Theme
 * Manages theme presets, adaptive composite contrast, glassmorphism tokens,
 * wallpaper palette extraction, and dynamic cover accent overrides.
 */

(function (window) {
  'use strict';

  const DEFAULT_CUSTOM_THEME = Object.freeze({
    version: 3,
    basePreset: 'theme-dark-glass',
    bgColor1: '#1a1d2b',
    bgColor2: '#090a10',
    bgAngle: 135,
    textColor: '#f5f5f7',
    playerBg: '#11131d',
    cardBg: '#1c2030',
    accentColor: '#ffffff',
    glassEnabled: true,
    blur: 26,
    saturation: 175,
    panelTransparency: 0.56,
    sidebarTransparency: null,
    sidebarLiquidMode: 'organic',
    playerBarStyle: 'floating',
    playerBarTransparency: null,
    playerBarBlur: null,
    playerBassGlow: true,
    miniTransparency: null,
    miniBlurSync: true,
    cardStyle: 'glass',
    headerStyle: 'glass',
    cardRadius: 16,
    controlRadius: null,
    autoContrast: true,
    wallpaperBlur: 0,
    glowEnabled: true,
    glow: 0.34,
    glowColor: '#c8d6ff',
    windowRadius: 16,
    borderWidth: '1px',
    shadowsEnabled: true,
    ambientMeshEnabled: true,
    bgEffect: 'none',
    animationsEnabled: true,
    fontFamily: 'Inter',
    wallpaperDim: 0.42,
    bgPosX: 50,
    bgPosY: 50,
    bgZoom: 100,
    miniBgMode: 'sync',
    miniBgColor1: '#151622',
    miniBgColor2: '#0a0a0f',
    miniBgAngle: 135,
    miniBlur: null,
    miniWallpaperBlur: 0,
    miniWallpaperDim: 0.34,
    miniBgOpacity: 85,
    miniBgPosX: 50,
    miniBgPosY: 50,
    miniBgZoom: 100,
    capsuleShape: 'drop',
    capsuleAnchor: 'top-center',
    capsuleCustomX: null,
    capsuleCustomY: null,
    capsuleSurface: 'sync',
    capsuleLocked: true,
    capsulePeekOnTrack: true,
    capsuleShowLyrics: true,
    capsuleSlimIdle: false,
    capsuleGamingEco: true,
    capsuleIdleOpacity: 96
  });

  const BUILTIN_THEME_PRESETS = Object.freeze({
    'theme-dark-glass': Object.freeze({
      basePreset: 'theme-dark-glass',
      bgColor1: '#1a1d2b',
      bgColor2: '#090a10',
      bgAngle: 135,
      cardBg: '#1c2030',
      playerBg: '#11131d',
      textColor: '#f5f5f7',
      accentColor: '#ffffff',
      glowColor: '#c8d6ff',
      glassEnabled: true,
      cardStyle: 'glass',
      headerStyle: 'glass',
      blur: 26,
      saturation: 175,
      panelTransparency: 0.56,
      sidebarTransparency: 0.42,
      sidebarLiquidMode: 'organic',
      playerBarStyle: 'floating',
      playerBarTransparency: null,
      playerBarBlur: null,
      playerBassGlow: true,
      glowEnabled: true,
      glow: 0.34,
      cardRadius: 16,
      windowRadius: 16,
      controlRadius: null,
      borderWidth: '1px',
      shadowsEnabled: true,
      ambientMeshEnabled: true,
      autoContrast: true,
      wallpaperDim: 0.42,
      bgEffect: 'none'
    }),
    'theme-frosted-midnight': Object.freeze({
      basePreset: 'theme-frosted-midnight',
      bgColor1: '#151c2e',
      bgColor2: '#080c16',
      bgAngle: 140,
      cardBg: '#182136',
      playerBg: '#0e1422',
      textColor: '#eef4ff',
      accentColor: '#7dd3fc',
      glowColor: '#7dd3fc',
      glassEnabled: true,
      cardStyle: 'frosted',
      headerStyle: 'glass',
      blur: 34,
      saturation: 170,
      panelTransparency: 0.46,
      sidebarTransparency: 0.36,
      sidebarLiquidMode: 'organic',
      playerBarStyle: 'floating',
      playerBarTransparency: null,
      playerBarBlur: null,
      playerBassGlow: true,
      glowEnabled: true,
      glow: 0.30,
      cardRadius: 18,
      windowRadius: 16,
      controlRadius: null,
      borderWidth: '1px',
      shadowsEnabled: true,
      ambientMeshEnabled: true,
      autoContrast: true,
      wallpaperDim: 0.42,
      bgEffect: 'none'
    }),
    'theme-silver-matrix': Object.freeze({
      basePreset: 'theme-silver-matrix',
      bgColor1: '#edf1f8',
      bgColor2: '#cfd7e6',
      bgAngle: 145,
      cardBg: '#ffffff',
      playerBg: '#f6f8fd',
      textColor: '#141724',
      accentColor: '#007aff',
      glowColor: '#60a5fa',
      glassEnabled: true,
      cardStyle: 'frosted',
      headerStyle: 'glass',
      blur: 28,
      saturation: 175,
      panelTransparency: 0.48,
      sidebarTransparency: 0.40,
      sidebarLiquidMode: 'organic',
      playerBarStyle: 'floating',
      playerBarTransparency: null,
      playerBarBlur: null,
      playerBassGlow: true,
      glowEnabled: true,
      glow: 0.28,
      cardRadius: 16,
      windowRadius: 16,
      controlRadius: null,
      borderWidth: '1px',
      shadowsEnabled: true,
      ambientMeshEnabled: true,
      autoContrast: true,
      wallpaperDim: 0.32,
      bgEffect: 'none'
    }),
    'theme-pink-white': Object.freeze({
      basePreset: 'theme-pink-white',
      bgColor1: '#fde7f6',
      bgColor2: '#e9defa',
      bgAngle: 135,
      cardBg: '#fff9fd',
      playerBg: '#fdf2fa',
      textColor: '#2c0e3a',
      accentColor: '#ff2d55',
      glowColor: '#fb7185',
      glassEnabled: true,
      cardStyle: 'frosted',
      headerStyle: 'glass',
      blur: 26,
      saturation: 170,
      panelTransparency: 0.46,
      sidebarTransparency: 0.40,
      sidebarLiquidMode: 'organic',
      playerBarStyle: 'floating',
      playerBarTransparency: null,
      playerBarBlur: null,
      playerBassGlow: true,
      glowEnabled: true,
      glow: 0.30,
      cardRadius: 18,
      windowRadius: 16,
      controlRadius: null,
      borderWidth: '1px',
      shadowsEnabled: true,
      ambientMeshEnabled: true,
      autoContrast: true,
      wallpaperDim: 0.32,
      bgEffect: 'none'
    }),
    'theme-oled-minimal': Object.freeze({
      basePreset: 'theme-oled-minimal',
      bgColor1: '#0e0e12',
      bgColor2: '#040406',
      bgAngle: 180,
      cardBg: '#141419',
      playerBg: '#0a0a0d',
      textColor: '#f4f4f6',
      accentColor: '#e4e4e7',
      glowColor: '#a1a1aa',
      glassEnabled: false,
      cardStyle: 'flat',
      headerStyle: 'solid',
      blur: 0,
      saturation: 100,
      panelTransparency: 0.15,
      sidebarTransparency: 0.10,
      sidebarLiquidMode: 'off',
      playerBarStyle: 'docked',
      playerBarTransparency: null,
      playerBarBlur: null,
      playerBassGlow: false,
      glowEnabled: false,
      glow: 0,
      cardRadius: 12,
      windowRadius: 12,
      controlRadius: 8,
      borderWidth: '1px',
      shadowsEnabled: false,
      ambientMeshEnabled: false,
      autoContrast: true,
      wallpaperDim: 0.48,
      bgEffect: 'none'
    })
  });

  const STUDIO_PALETTE_PRESETS = Object.freeze([
    {
      id: 'obsidian',
      name: 'Obsidian',
      tag: 'Dark Glass',
      preview: ['#1a1d2b', '#090a10', '#f5f5f7'],
      theme: {
        bgColor1: '#1a1d2b',
        bgColor2: '#090a10',
        bgAngle: 135,
        cardBg: '#1c2030',
        playerBg: '#11131d',
        textColor: '#f5f5f7',
        accentColor: '#ffffff',
        glowColor: '#c8d6ff',
        glassEnabled: true,
        cardStyle: 'glass',
        headerStyle: 'glass',
        panelTransparency: 0.56,
        sidebarTransparency: 0.42,
        blur: 26,
        saturation: 175,
        cardRadius: 16,
        glow: 0.34,
        ambientMeshEnabled: true
      }
    },
    {
      id: 'velvet_dusk',
      name: 'Velvet Dusk',
      tag: 'Rose Plum',
      preview: ['#28192e', '#110d17', '#e59f9b'],
      theme: {
        bgColor1: '#28192e',
        bgColor2: '#110d17',
        bgAngle: 128,
        cardBg: '#23192a',
        playerBg: '#150f1b',
        textColor: '#faf5f7',
        accentColor: '#e59f9b',
        glowColor: '#e59f9b',
        glassEnabled: true,
        cardStyle: 'frosted',
        headerStyle: 'blend',
        panelTransparency: 0.56,
        sidebarTransparency: 0.42,
        blur: 28,
        saturation: 172,
        cardRadius: 18,
        glow: 0.32,
        ambientMeshEnabled: true
      }
    },
    {
      id: 'midnight_ocean',
      name: 'Midnight Tide',
      tag: 'Deep Cyan',
      preview: ['#102138', '#070b14', '#58c7f3'],
      theme: {
        bgColor1: '#102138',
        bgColor2: '#070b14',
        bgAngle: 145,
        cardBg: '#101d30',
        playerBg: '#091220',
        textColor: '#eef6fc',
        accentColor: '#58c7f3',
        glowColor: '#58c7f3',
        glassEnabled: true,
        cardStyle: 'glass',
        headerStyle: 'glass',
        panelTransparency: 0.56,
        sidebarTransparency: 0.44,
        blur: 28,
        saturation: 180,
        cardRadius: 16,
        glow: 0.34,
        ambientMeshEnabled: true
      }
    },
    {
      id: 'porcelain_frost',
      name: 'Porcelain',
      tag: 'Light Frost',
      preview: ['#eef1f7', '#d8dfec', '#2563eb'],
      theme: {
        bgColor1: '#eef1f7',
        bgColor2: '#d8dfec',
        bgAngle: 140,
        cardBg: '#ffffff',
        playerBg: '#f6f8fc',
        textColor: '#141724',
        accentColor: '#2563eb',
        glowColor: '#60a5fa',
        glassEnabled: true,
        cardStyle: 'frosted',
        headerStyle: 'glass',
        panelTransparency: 0.46,
        sidebarTransparency: 0.38,
        blur: 28,
        saturation: 170,
        cardRadius: 16,
        glow: 0.24,
        wallpaperDim: 0.32,
        ambientMeshEnabled: true
      }
    },
    {
      id: 'matcha_mist',
      name: 'Forest Mist',
      tag: 'Emerald',
      preview: ['#16241d', '#090e0b', '#4ade80'],
      theme: {
        bgColor1: '#16241d',
        bgColor2: '#090e0b',
        bgAngle: 135,
        cardBg: '#14201a',
        playerBg: '#0b120e',
        textColor: '#f1f8f4',
        accentColor: '#4ade80',
        glowColor: '#4ade80',
        glassEnabled: true,
        cardStyle: 'glass',
        headerStyle: 'glass',
        panelTransparency: 0.56,
        sidebarTransparency: 0.42,
        blur: 26,
        saturation: 170,
        cardRadius: 16,
        glow: 0.30,
        ambientMeshEnabled: true
      }
    },
    {
      id: 'amber_vinyl',
      name: 'Amber Vinyl',
      tag: 'Warm Studio',
      preview: ['#261b14', '#0e0a08', '#f5a623'],
      theme: {
        bgColor1: '#261b14',
        bgColor2: '#0e0a08',
        bgAngle: 130,
        cardBg: '#221914',
        playerBg: '#140e0b',
        textColor: '#fbf6f0',
        accentColor: '#f5a623',
        glowColor: '#f5a623',
        glassEnabled: true,
        cardStyle: 'glass',
        headerStyle: 'blend',
        panelTransparency: 0.52,
        sidebarTransparency: 0.40,
        blur: 24,
        saturation: 165,
        cardRadius: 14,
        glow: 0.28,
        ambientMeshEnabled: true
      }
    },
    {
      id: 'monochrome_noir',
      name: 'OLED Noir',
      tag: 'Minimal Flat',
      preview: ['#121215', '#050506', '#e4e4e7'],
      theme: {
        bgColor1: '#121215',
        bgColor2: '#050506',
        bgAngle: 180,
        cardBg: '#151519',
        playerBg: '#0b0b0e',
        textColor: '#f4f4f5',
        accentColor: '#e4e4e7',
        glowColor: '#a1a1aa',
        glassEnabled: false,
        cardStyle: 'flat',
        headerStyle: 'solid',
        panelTransparency: 0.18,
        sidebarTransparency: 0.10,
        blur: 0,
        saturation: 100,
        cardRadius: 12,
        glow: 0.08,
        shadowsEnabled: false,
        ambientMeshEnabled: false
      }
    },
    {
      id: 'sakura_haze',
      name: 'Sakura Haze',
      tag: 'Soft Blush',
      preview: ['#fae8f2', '#ece2f8', '#e11d48'],
      theme: {
        bgColor1: '#fae8f2',
        bgColor2: '#ece2f8',
        bgAngle: 135,
        cardBg: '#fff8fc',
        playerBg: '#fdf4f9',
        textColor: '#26102f',
        accentColor: '#e11d48',
        glowColor: '#fb7185',
        glassEnabled: true,
        cardStyle: 'frosted',
        headerStyle: 'glass',
        panelTransparency: 0.46,
        sidebarTransparency: 0.38,
        blur: 26,
        saturation: 170,
        cardRadius: 18,
        glow: 0.26,
        wallpaperDim: 0.32,
        ambientMeshEnabled: true
      }
    }
  ]);

  const CUSTOM_THEME_FONTS = new Set([
    'Inter',
    'Plus Jakarta Sans',
    'Space Grotesk',
    'Outfit',
    'Montserrat',
    'Fira Code',
    'Playfair Display'
  ]);
  const CUSTOM_THEME_CARD_STYLES = new Set(['glass', 'frosted', 'solid', 'flat', 'default', 'material']);
  const CUSTOM_THEME_HEADER_STYLES = new Set(['glass', 'blend', 'solid']);
  const CUSTOM_THEME_BG_EFFECTS = new Set(['none', 'aurora', 'liquid', 'particles', 'static']);
  const CUSTOM_THEME_MINI_BG_MODES = new Set(['sync', 'custom', 'cover', 'solid']);
  const CUSTOM_THEME_CAPSULE_SHAPES = new Set(['drop', 'pill']);
  const CUSTOM_THEME_CAPSULE_ANCHORS = new Set(['top-center', 'top-left', 'top-right', 'bottom-center', 'custom']);
  const CUSTOM_THEME_CAPSULE_SURFACES = new Set(['sync', 'cover', 'oled', 'glass', 'custom']);
  const CUSTOM_THEME_SIDEBAR_LIQUID_MODES = new Set(['organic', 'aura', 'off']);
  const CUSTOM_THEME_PLAYER_BAR_STYLES = new Set(['floating', 'docked']);

  let customThemeRecoveryNotified = false;
  let activeAccentOverride = null;

  // Resolve core utility helpers safely
  function getUtils() {
    return (window.GP && window.GP.Utils) || window;
  }

  function _clamp(val, def, min, max) {
    const fn = getUtils().clampThemeNumber;
    return typeof fn === 'function' ? fn(val, def, min, max) : Math.min(max, Math.max(min, Number(val) || def));
  }

  function _isValidHex(color) {
    const fn = getUtils().isValidHexColor;
    return typeof fn === 'function' ? fn(color) : (typeof color === 'string' && /^#([A-Fa-f0-9]{3}){1,2}$/.test(color.trim()));
  }

  function _expandHex(color) {
    if (typeof color !== 'string') return '#000000';
    const trimmed = color.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
    if (/^#[0-9a-f]{3}$/.test(trimmed)) {
      return '#' + trimmed[1] + trimmed[1] + trimmed[2] + trimmed[2] + trimmed[3] + trimmed[3];
    }
    return '#000000';
  }

  function _rgbToHex(r, g, b) {
    const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
  }

  function _normBorder(width) {
    const fn = getUtils().normalizeBorderWidth;
    return typeof fn === 'function' ? fn(width) : String(width || '1px');
  }

  function _color(value, fallback) {
    if (typeof value === 'string') {
      const trimmed = value.trim().toLowerCase();
      if (/^#[0-9a-f]{3}$/.test(trimmed)) return _expandHex(trimmed);
      if (_isValidHex(trimmed)) return trimmed;
    }
    return fallback;
  }

  function _mix(c1, c2, w) {
    const fn = getUtils().mixHexColors;
    return typeof fn === 'function' ? fn(c1, c2, w) : c1;
  }

  function _lum(c) {
    const fn = getUtils().getLuminance;
    return typeof fn === 'function' ? fn(c) : 0.5;
  }

  function _contrast(fg, bg) {
    const fn = getUtils().getContrastRatio;
    return typeof fn === 'function' ? fn(fg, bg) : 7;
  }

  function _readable(bg, pref) {
    const fn = getUtils().pickReadableText;
    return typeof fn === 'function' ? fn(bg, pref) : '#ffffff';
  }

  function _rgba(hex, a) {
    const fn = getUtils().hexToRgba;
    return typeof fn === 'function' ? fn(hex, a) : hex;
  }

  function _triplet(hex) {
    const fn = getUtils().hexToRgbTriplet;
    return typeof fn === 'function' ? fn(hex) : '255, 255, 255';
  }

  function _isDark(hex) {
    const fn = getUtils().isColorDark;
    return typeof fn === 'function' ? fn(hex) : true;
  }

  function migrateThemeV1(source) {
    if (!source || typeof source !== 'object') return { ...DEFAULT_CUSTOM_THEME };
    const migrated = {
      ...DEFAULT_CUSTOM_THEME,
      ...source,
      version: 2
    };

    if (source.bg && !source.bgColor1) {
      migrated.bgColor1 = source.bg;
      migrated.bgColor2 = source.bg;
    }
    if (source.miniTransparency === undefined) {
      migrated.miniTransparency = null;
    }
    return migrateThemeV2toV3(migrated);
  }

  function migrateThemeV2toV3(source) {
    if (!source || typeof source !== 'object') return { ...DEFAULT_CUSTOM_THEME };
    const hasExplicitMiniBlur = source.miniBlur !== null && source.miniBlur !== undefined;
    return {
      ...DEFAULT_CUSTOM_THEME,
      ...source,
      version: 3,
      basePreset: source.basePreset || DEFAULT_CUSTOM_THEME.basePreset,
      sidebarTransparency: source.sidebarTransparency !== undefined ? source.sidebarTransparency : null,
      sidebarLiquidMode: source.sidebarLiquidMode || DEFAULT_CUSTOM_THEME.sidebarLiquidMode,
      playerBarStyle: source.playerBarStyle || DEFAULT_CUSTOM_THEME.playerBarStyle,
      playerBarTransparency: source.playerBarTransparency !== undefined ? source.playerBarTransparency : null,
      playerBarBlur: source.playerBarBlur !== undefined ? source.playerBarBlur : null,
      playerBassGlow: source.playerBassGlow !== undefined ? Boolean(source.playerBassGlow) : true,
      controlRadius: source.controlRadius !== undefined ? source.controlRadius : null,
      miniBlurSync: source.miniBlurSync !== undefined ? Boolean(source.miniBlurSync) : !hasExplicitMiniBlur,
      ambientMeshEnabled: source.ambientMeshEnabled !== undefined ? Boolean(source.ambientMeshEnabled) : true
    };
  }

  function normalizeCustomTheme(value) {
    let source = (!value || typeof value !== 'object') ? DEFAULT_CUSTOM_THEME : value;
    if (source.version === 1) {
      source = migrateThemeV1(source);
    } else if (source.version === 2 || source.version === undefined) {
      source = migrateThemeV2toV3(source);
    }
    const legacyBg = _isValidHex(source.bg) ? source.bg.trim().toLowerCase() : null;

    let cardStyle = source.cardStyle;
    if (!CUSTOM_THEME_CARD_STYLES.has(cardStyle)) {
      cardStyle = DEFAULT_CUSTOM_THEME.cardStyle;
    }
    if (cardStyle === 'default') cardStyle = 'glass';

    let headerStyle = source.headerStyle;
    if (!CUSTOM_THEME_HEADER_STYLES.has(headerStyle)) {
      headerStyle = DEFAULT_CUSTOM_THEME.headerStyle;
    }

    let bgEffect = source.bgEffect;
    if (!CUSTOM_THEME_BG_EFFECTS.has(bgEffect)) {
      bgEffect = DEFAULT_CUSTOM_THEME.bgEffect;
    }

    const sidebarLiquidMode = CUSTOM_THEME_SIDEBAR_LIQUID_MODES.has(source.sidebarLiquidMode)
      ? source.sidebarLiquidMode
      : DEFAULT_CUSTOM_THEME.sidebarLiquidMode;
    const playerBarStyle = CUSTOM_THEME_PLAYER_BAR_STYLES.has(source.playerBarStyle)
      ? source.playerBarStyle
      : DEFAULT_CUSTOM_THEME.playerBarStyle;

    const hasExplicitMiniBlur = source.miniBlur !== null && source.miniBlur !== undefined;
    const miniBlurSync = source.miniBlurSync !== undefined
      ? Boolean(source.miniBlurSync)
      : !hasExplicitMiniBlur;

    const basePreset = (typeof source.basePreset === 'string' && BUILTIN_THEME_PRESETS[source.basePreset])
      ? source.basePreset
      : DEFAULT_CUSTOM_THEME.basePreset;

    return {
      version: 3,
      basePreset,
      bgColor1: _color(source.bgColor1, legacyBg || DEFAULT_CUSTOM_THEME.bgColor1),
      bgColor2: _color(source.bgColor2, legacyBg || DEFAULT_CUSTOM_THEME.bgColor2),
      bgAngle: Math.round(_clamp(source.bgAngle, DEFAULT_CUSTOM_THEME.bgAngle, 0, 360)),
      textColor: _color(source.textColor, DEFAULT_CUSTOM_THEME.textColor),
      playerBg: _color(source.playerBg, DEFAULT_CUSTOM_THEME.playerBg),
      cardBg: _color(source.cardBg, DEFAULT_CUSTOM_THEME.cardBg),
      accentColor: _color(source.accentColor, DEFAULT_CUSTOM_THEME.accentColor),
      glassEnabled: source.glassEnabled !== undefined ? Boolean(source.glassEnabled) : DEFAULT_CUSTOM_THEME.glassEnabled,
      blur: Math.round(_clamp(source.blur, DEFAULT_CUSTOM_THEME.blur, 0, 60)),
      saturation: Math.round(_clamp(source.saturation, DEFAULT_CUSTOM_THEME.saturation, 100, 200)),
      panelTransparency: _clamp(source.panelTransparency, DEFAULT_CUSTOM_THEME.panelTransparency, 0, 1),
      sidebarTransparency: source.sidebarTransparency !== null && source.sidebarTransparency !== undefined
        ? _clamp(source.sidebarTransparency, DEFAULT_CUSTOM_THEME.panelTransparency, 0, 1)
        : null,
      sidebarLiquidMode,
      playerBarStyle,
      playerBarTransparency: source.playerBarTransparency !== null && source.playerBarTransparency !== undefined
        ? _clamp(source.playerBarTransparency, DEFAULT_CUSTOM_THEME.panelTransparency, 0, 1)
        : null,
      playerBarBlur: source.playerBarBlur !== null && source.playerBarBlur !== undefined
        ? Math.round(_clamp(source.playerBarBlur, DEFAULT_CUSTOM_THEME.blur, 0, 60))
        : null,
      playerBassGlow: source.playerBassGlow !== undefined ? Boolean(source.playerBassGlow) : DEFAULT_CUSTOM_THEME.playerBassGlow,
      miniTransparency: source.miniTransparency !== null && source.miniTransparency !== undefined
        ? _clamp(source.miniTransparency, DEFAULT_CUSTOM_THEME.panelTransparency, 0, 1)
        : null,
      miniBlurSync,
      cardStyle,
      headerStyle,
      cardRadius: Math.round(_clamp(source.cardRadius, DEFAULT_CUSTOM_THEME.cardRadius, 0, 28)),
      controlRadius: source.controlRadius !== null && source.controlRadius !== undefined
        ? Math.round(_clamp(source.controlRadius, 10, 0, 22))
        : null,
      autoContrast: source.autoContrast !== undefined ? Boolean(source.autoContrast) : DEFAULT_CUSTOM_THEME.autoContrast,
      wallpaperBlur: Math.round(_clamp(source.wallpaperBlur, DEFAULT_CUSTOM_THEME.wallpaperBlur, 0, 24)),
      glowEnabled: source.glowEnabled !== undefined ? Boolean(source.glowEnabled) : DEFAULT_CUSTOM_THEME.glowEnabled,
      glow: _clamp(source.glow, DEFAULT_CUSTOM_THEME.glow, 0, 1),
      glowColor: _color(source.glowColor, DEFAULT_CUSTOM_THEME.glowColor),
      windowRadius: Math.round(_clamp(source.windowRadius, DEFAULT_CUSTOM_THEME.windowRadius, 0, 32)),
      borderWidth: _normBorder(source.borderWidth),
      shadowsEnabled: source.shadowsEnabled !== undefined ? Boolean(source.shadowsEnabled) : DEFAULT_CUSTOM_THEME.shadowsEnabled,
      ambientMeshEnabled: source.ambientMeshEnabled !== undefined ? Boolean(source.ambientMeshEnabled) : DEFAULT_CUSTOM_THEME.ambientMeshEnabled,
      bgEffect,
      animationsEnabled: source.animationsEnabled !== undefined ? Boolean(source.animationsEnabled) : DEFAULT_CUSTOM_THEME.animationsEnabled,
      fontFamily: CUSTOM_THEME_FONTS.has(source.fontFamily) ? source.fontFamily : DEFAULT_CUSTOM_THEME.fontFamily,
      wallpaperDim: _clamp(source.wallpaperDim, DEFAULT_CUSTOM_THEME.wallpaperDim, 0, 0.85),
      bgPosX: Math.round(_clamp(source.bgPosX, DEFAULT_CUSTOM_THEME.bgPosX, 0, 100)),
      bgPosY: Math.round(_clamp(source.bgPosY, DEFAULT_CUSTOM_THEME.bgPosY, 0, 100)),
      bgZoom: Math.round(_clamp(source.bgZoom, DEFAULT_CUSTOM_THEME.bgZoom, 100, 250)),
      miniBgMode: CUSTOM_THEME_MINI_BG_MODES.has(source.miniBgMode) ? source.miniBgMode : DEFAULT_CUSTOM_THEME.miniBgMode,
      miniBgColor1: _color(source.miniBgColor1, DEFAULT_CUSTOM_THEME.miniBgColor1),
      miniBgColor2: _color(source.miniBgColor2, DEFAULT_CUSTOM_THEME.miniBgColor2),
      miniBgAngle: Math.round(_clamp(source.miniBgAngle, DEFAULT_CUSTOM_THEME.miniBgAngle, 0, 360)),
      miniBlur: (!miniBlurSync && source.miniBlur !== null && source.miniBlur !== undefined)
        ? Math.round(_clamp(source.miniBlur, 16, 0, 48))
        : null,
      miniWallpaperBlur: Math.round(_clamp(source.miniWallpaperBlur, DEFAULT_CUSTOM_THEME.miniWallpaperBlur, 0, 24)),
      miniWallpaperDim: _clamp(source.miniWallpaperDim, DEFAULT_CUSTOM_THEME.miniWallpaperDim, 0, 0.85),
      miniBgOpacity: Math.round(_clamp(source.miniBgOpacity, DEFAULT_CUSTOM_THEME.miniBgOpacity, 0, 100)),
      miniBgPosX: Math.round(_clamp(source.miniBgPosX, DEFAULT_CUSTOM_THEME.miniBgPosX, 0, 100)),
      miniBgPosY: Math.round(_clamp(source.miniBgPosY, DEFAULT_CUSTOM_THEME.miniBgPosY, 0, 100)),
      miniBgZoom: Math.round(_clamp(source.miniBgZoom, DEFAULT_CUSTOM_THEME.miniBgZoom, 100, 250)),
      capsuleShape: CUSTOM_THEME_CAPSULE_SHAPES.has(source.capsuleShape) ? source.capsuleShape : DEFAULT_CUSTOM_THEME.capsuleShape,
      capsuleAnchor: CUSTOM_THEME_CAPSULE_ANCHORS.has(source.capsuleAnchor) ? source.capsuleAnchor : DEFAULT_CUSTOM_THEME.capsuleAnchor,
      capsuleCustomX: (typeof source.capsuleCustomX === 'number' && Number.isFinite(source.capsuleCustomX)) ? Math.round(source.capsuleCustomX) : null,
      capsuleCustomY: (typeof source.capsuleCustomY === 'number' && Number.isFinite(source.capsuleCustomY)) ? Math.round(source.capsuleCustomY) : null,
      capsuleSurface: CUSTOM_THEME_CAPSULE_SURFACES.has(source.capsuleSurface) ? source.capsuleSurface : DEFAULT_CUSTOM_THEME.capsuleSurface,
      capsuleLocked: source.capsuleLocked !== undefined ? Boolean(source.capsuleLocked) : DEFAULT_CUSTOM_THEME.capsuleLocked,
      capsulePeekOnTrack: source.capsulePeekOnTrack !== undefined ? Boolean(source.capsulePeekOnTrack) : DEFAULT_CUSTOM_THEME.capsulePeekOnTrack,
      capsuleShowLyrics: source.capsuleShowLyrics !== undefined ? Boolean(source.capsuleShowLyrics) : DEFAULT_CUSTOM_THEME.capsuleShowLyrics,
      capsuleSlimIdle: source.capsuleSlimIdle !== undefined ? Boolean(source.capsuleSlimIdle) : DEFAULT_CUSTOM_THEME.capsuleSlimIdle,
      capsuleGamingEco: source.capsuleGamingEco !== undefined ? Boolean(source.capsuleGamingEco) : DEFAULT_CUSTOM_THEME.capsuleGamingEco,
      capsuleIdleOpacity: Math.round(_clamp(source.capsuleIdleOpacity, DEFAULT_CUSTOM_THEME.capsuleIdleOpacity, 55, 100))
    };
  }

  /**
   * Computes true composite colors & alpha values for every UI layer.
   * Transparency semantics: 0 = solid opaque surfaces, 1 = ultra-sheer glass.
   */
  function computeThemeSurfaceModel(rawTheme) {
    const theme = normalizeCustomTheme(rawTheme);
    const bg1 = theme.bgColor1;
    const bg2 = theme.bgColor2;
    const averageBackground = _mix(bg1, bg2, 0.5);
    const avgLum = (_lum(bg1) + _lum(bg2)) / 2;
    const isLightBg = avgLum > 0.42;

    // 0% transparency -> opacityFactor 1.0 (solid); 100% transparency -> opacityFactor 0.0 (sheer glass)
    const transparency = _clamp(theme.panelTransparency, DEFAULT_CUSTOM_THEME.panelTransparency, 0, 1);
    const opacityFactor = 1 - transparency;
    const sidebarTrans = theme.sidebarTransparency !== null && theme.sidebarTransparency !== undefined
      ? _clamp(theme.sidebarTransparency, transparency, 0, 1)
      : transparency;
    const sidebarOpacityFactor = 1 - sidebarTrans;
    const playerTrans = theme.playerBarTransparency !== null && theme.playerBarTransparency !== undefined
      ? _clamp(theme.playerBarTransparency, transparency, 0, 1)
      : transparency;
    const playerOpacityFactor = 1 - playerTrans;

    const isGlassSurfaceActive = Boolean(
      theme.glassEnabled &&
      theme.cardStyle !== 'solid' &&
      theme.cardStyle !== 'material' &&
      theme.cardStyle !== 'flat'
    );

    let cardAlpha;
    let panelAlpha;
    let playerAlpha;
    let sidebarAlpha;

    if (!theme.glassEnabled || theme.cardStyle === 'solid' || theme.cardStyle === 'material') {
      cardAlpha = 0.94;
      panelAlpha = 0.96;
      playerAlpha = 0.96;
      sidebarAlpha = 0.96;
    } else if (theme.cardStyle === 'flat') {
      cardAlpha = 0.88;
      panelAlpha = 0.92;
      playerAlpha = 0.92;
      sidebarAlpha = 0.94;
    } else if (theme.cardStyle === 'frosted') {
      cardAlpha = Number((0.14 + opacityFactor * 0.74).toFixed(3));
      panelAlpha = Number((0.20 + opacityFactor * 0.72).toFixed(3));
      playerAlpha = Number((0.24 + playerOpacityFactor * 0.70).toFixed(3));
      sidebarAlpha = Number((0.24 + sidebarOpacityFactor * 0.70).toFixed(3));
    } else {
      cardAlpha = Number((0.04 + opacityFactor * 0.82).toFixed(3));
      panelAlpha = Number((0.08 + opacityFactor * 0.82).toFixed(3));
      playerAlpha = Number((0.16 + playerOpacityFactor * 0.78).toFixed(3));
      sidebarAlpha = Number((0.18 + sidebarOpacityFactor * 0.76).toFixed(3));
    }

    const miniAlpha = theme.miniTransparency !== null && theme.miniTransparency !== undefined
      ? Number((0.12 + (1 - theme.miniTransparency) * 0.82).toFixed(3))
      : playerAlpha;

    const headerAlpha = theme.headerStyle === 'blend'
      ? Number(Math.max(0.04, panelAlpha * 0.24).toFixed(3))
      : theme.headerStyle === 'solid'
        ? 0.95
        : Number(Math.min(0.90, Math.max(0.10, panelAlpha * 0.82)).toFixed(3));

    const cardHex = theme.cardBg;
    const playerHex = theme.playerBg;
    const headerHex = theme.headerStyle === 'blend' ? averageBackground : _mix(playerHex, cardHex, 0.35);
    const sidebarHex = _mix(playerHex, bg2, 0.35);

    const effectiveCardBg = _mix(averageBackground, cardHex, cardAlpha);
    const effectivePlayerBg = _mix(averageBackground, playerHex, playerAlpha);
    const effectiveHeaderBg = _mix(averageBackground, headerHex, headerAlpha);
    const effectiveSidebarBg = _mix(averageBackground, sidebarHex, sidebarAlpha);

    const cardSurfaceIsLight = _lum(effectiveCardBg) > 0.38;
    const playerSurfaceIsLight = _lum(effectivePlayerBg) > 0.38;
    const headerSurfaceIsLight = _lum(effectiveHeaderBg) > 0.38;
    const sidebarSurfaceIsLight = _lum(effectiveSidebarBg) > 0.38;

    const pickText = (surfaceHex) => theme.autoContrast
      ? _readable(surfaceHex, theme.textColor)
      : theme.textColor;

    const pageText = pickText(averageBackground);
    const surfaceText = pickText(effectiveCardBg);
    const playerText = pickText(effectivePlayerBg);
    const headerText = pickText(effectiveHeaderBg);
    const sidebarText = pickText(effectiveSidebarBg);

    return {
      theme,
      averageBackground,
      isLightBg,
      isGlassSurfaceActive,
      cardAlpha,
      panelAlpha,
      playerAlpha,
      miniAlpha,
      headerAlpha,
      sidebarAlpha,
      cardHex,
      playerHex,
      headerHex,
      sidebarHex,
      effectiveCardBg,
      effectivePlayerBg,
      effectiveHeaderBg,
      effectiveSidebarBg,
      cardSurfaceIsLight,
      playerSurfaceIsLight,
      headerSurfaceIsLight,
      sidebarSurfaceIsLight,
      pageText,
      surfaceText,
      playerText,
      headerText,
      sidebarText
    };
  }

  function getContrastDiagnostics(rawTheme) {
    const model = computeThemeSurfaceModel(rawTheme);
    const cardRatio = _contrast(model.surfaceText, model.effectiveCardBg);
    const pageRatio = _contrast(model.pageText, model.averageBackground);
    const playerRatio = _contrast(model.playerText, model.effectivePlayerBg);
    const sidebarRatio = _contrast(model.sidebarText, model.effectiveSidebarBg);
    const minRatio = Math.min(cardRatio, pageRatio, playerRatio, sidebarRatio);
    let grade = 'AA';
    if (minRatio >= 7) grade = 'AAA';
    else if (minRatio < 4.5) grade = 'Low';
    return {
      cardRatio: Number(cardRatio.toFixed(2)),
      pageRatio: Number(pageRatio.toFixed(2)),
      playerRatio: Number(playerRatio.toFixed(2)),
      sidebarRatio: Number(sidebarRatio.toFixed(2)),
      minRatio: Number(minRatio.toFixed(2)),
      grade
    };
  }

  let themeCommitTimer = null;
  let pendingThemeCommit = null;

  function commitCustomTheme(rawTheme, { persist = true } = {}) {
    const theme = normalizeCustomTheme(rawTheme);
    pendingThemeCommit = theme;
    if (persist && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('gp_custom_theme', JSON.stringify(theme));
      } catch (e) {}
    }
    if (themeCommitTimer) cancelAnimationFrame(themeCommitTimer);
    themeCommitTimer = requestAnimationFrame(() => {
      applyCustomTheme(pendingThemeCommit);
      themeCommitTimer = null;
    });
    return theme;
  }

  function resetThemeToDefault() {
    return commitCustomTheme(DEFAULT_CUSTOM_THEME, { persist: true });
  }

  function setAccentOverride(color) {
    let normalizedHex = null;
    if (typeof color === 'string') {
      const trimmed = color.trim();
      if (_isValidHex(trimmed) || /^#[0-9a-f]{3}$/i.test(trimmed)) {
        normalizedHex = _expandHex(trimmed);
      } else {
        const rgbMatch = trimmed.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
        if (rgbMatch) {
          normalizedHex = _rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
        }
      }
    }
    activeAccentOverride = normalizedHex;
    const currentTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_theme')) || 'theme-dark-glass';
    if (currentTheme === 'custom') {
      applyCustomTheme(getStoredCustomTheme());
    } else {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      if (activeAccentOverride) {
        root.style.setProperty('--accent-color', activeAccentOverride);
        const onAccent = _readable(activeAccentOverride, null);
        root.style.setProperty('--on-accent', onAccent);
        root.style.setProperty('--play-main-bg', activeAccentOverride);
        root.style.setProperty('--play-main-color', onAccent);
        root.style.setProperty('--primary-btn-bg', activeAccentOverride);
        root.style.setProperty('--primary-btn-color', onAccent);
        root.style.setProperty('--focus-ring', _rgba(activeAccentOverride, 0.72));
      } else {
        applyTheme(currentTheme);
      }
    }
  }

  function resetAccentColor() {
    setAccentOverride(null);
  }

  function getStoredCustomTheme() {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_CUSTOM_THEME };
    const raw = localStorage.getItem('gp_custom_theme');
    if (!raw) return { ...DEFAULT_CUSTOM_THEME };
    try {
      const normalized = normalizeCustomTheme(JSON.parse(raw));
      localStorage.setItem('gp_custom_theme', JSON.stringify(normalized));
      return normalized;
    } catch (error) {
      console.warn('[Theme] Invalid custom theme was reset:', error.message);
      localStorage.removeItem('gp_custom_theme');
      if (!customThemeRecoveryNotified) {
        customThemeRecoveryNotified = true;
        const toast = typeof window !== 'undefined' && window.showToastNotification;
        if (typeof toast === 'function') {
          setTimeout(() => toast('Повреждённые настройки заменены безопасной темой.', 'warning', 'Тема оформления'), 0);
        }
      }
      return { ...DEFAULT_CUSTOM_THEME };
    }
  }

  const PRESERVED_RUNTIME_THEME_KEYS = [
    'animationsEnabled', 'bgPosX', 'bgPosY', 'bgZoom',
    'miniBgMode', 'miniBgColor1', 'miniBgColor2', 'miniBgAngle',
    'miniBlur', 'miniBlurSync', 'miniWallpaperBlur', 'miniWallpaperDim',
    'miniBgOpacity', 'miniBgPosX', 'miniBgPosY', 'miniBgZoom',
    'capsuleShape', 'capsuleAnchor', 'capsuleCustomX', 'capsuleCustomY',
    'capsuleSurface', 'capsuleLocked', 'capsulePeekOnTrack',
    'capsuleShowLyrics', 'capsuleSlimIdle', 'capsuleGamingEco', 'capsuleIdleOpacity'
  ];

  function getPresetTheme(themeName) {
    const preset = BUILTIN_THEME_PRESETS[themeName] || BUILTIN_THEME_PRESETS['theme-dark-glass'];
    const stored = getStoredCustomTheme();
    const preserved = {};
    PRESERVED_RUNTIME_THEME_KEYS.forEach((key) => {
      if (stored[key] !== undefined) preserved[key] = stored[key];
    });
    return normalizeCustomTheme({
      ...DEFAULT_CUSTOM_THEME,
      ...preserved,
      ...preset,
      basePreset: BUILTIN_THEME_PRESETS[themeName] ? themeName : 'theme-dark-glass'
    });
  }

  function getActiveThemeConfig() {
    const currentTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('gp_theme')) || 'theme-dark-glass';
    if (currentTheme === 'custom') return getStoredCustomTheme();
    if (BUILTIN_THEME_PRESETS[currentTheme]) return getPresetTheme(currentTheme);
    return getPresetTheme('theme-dark-glass');
  }

  function _removeBodyClasses(classes) {
    if (typeof document === 'undefined' || !document.body || !document.body.classList) return;
    classes.forEach((cls) => document.body.classList.remove(cls));
  }

  function _setBodyClass(cls, active) {
    if (typeof document === 'undefined' || !document.body || !document.body.classList) return;
    if (active) document.body.classList.add(cls);
    else document.body.classList.remove(cls);
  }

  function applyTheme(themeName) {
    if (typeof document === 'undefined' || !document.body) return;
    const resolvedName = (themeName === 'custom' || BUILTIN_THEME_PRESETS[themeName])
      ? themeName
      : 'theme-dark-glass';

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('gp_theme', resolvedName);
      } catch (e) {}
    }

    if (resolvedName === 'custom') {
      applyCustomTheme(getStoredCustomTheme(), { themeKey: 'custom' });
    } else {
      const presetTheme = getPresetTheme(resolvedName);
      applyCustomTheme(presetTheme, { themeKey: resolvedName });
    }
  }

  function applyMiniBackgroundImage(mediaRef) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!mediaRef) {
      root.style.setProperty('--mini-bg-image', 'none');
      return;
    }
    root.style.setProperty('--mini-bg-image', `url("${mediaRef}")`);
  }

  function applyCapsuleBackgroundImage(mediaRef) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!mediaRef) {
      root.style.setProperty('--capsule-bg-image', 'none');
      return;
    }
    root.style.setProperty('--capsule-bg-image', `url("${mediaRef}")`);
  }

  function applyBackgroundImage(mediaRef, isVideoFlag) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const bgVideo = document.getElementById('bg-video-element');

    const isVideo = isVideoFlag !== undefined
      ? Boolean(isVideoFlag)
      : (Boolean(mediaRef) && (
          String(mediaRef).toLowerCase().endsWith('.mp4') ||
          String(mediaRef).toLowerCase().endsWith('.webm') ||
          String(mediaRef).toLowerCase().endsWith('.mov') ||
          String(mediaRef).startsWith('data:video/')
        ));

    if (!mediaRef) {
      root.style.removeProperty('--bg-image');
      if (bgVideo) {
        bgVideo.pause();
        bgVideo.removeAttribute('src');
        bgVideo.load();
        bgVideo.classList.add('hidden');
      }
      return;
    }

    if (isVideo) {
      root.style.removeProperty('--bg-image');
      if (bgVideo) {
        if (bgVideo.src !== mediaRef) {
          bgVideo.src = mediaRef;
          bgVideo.load();
        }
        bgVideo.ontimeupdate = () => {
          if (bgVideo.currentTime >= 8.0) {
            bgVideo.currentTime = 0;
          }
        };
        bgVideo.classList.remove('hidden');
        bgVideo.play().catch(e => console.warn('[Video Background] Autoplay:', e.message));
      }
    } else {
      if (bgVideo) {
        bgVideo.pause();
        bgVideo.removeAttribute('src');
        bgVideo.classList.add('hidden');
      }
      root.style.setProperty('--bg-image', `url("${mediaRef}")`);
    }
  }

  function loadGoogleFont(fontFamily) {
    if (!fontFamily || fontFamily === 'Inter' || typeof document === 'undefined') return;
    const fontId = `google-font-${fontFamily.replace(/\s+/g, '-').toLowerCase()}`;
    if (document.getElementById(fontId)) return;

    const link = document.createElement('link');
    link.id = fontId;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@300;400;500;600;700&display=swap`;
    if (document.head) document.head.appendChild(link);
  }

  function applyCustomTheme(theme, options = {}) {
    const themeKey = options.themeKey || 'custom';
    const model = computeThemeSurfaceModel(theme);
    theme = model.theme;
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    const {
      isLightBg,
      isGlassSurfaceActive,
      cardAlpha,
      panelAlpha,
      playerAlpha,
      miniAlpha,
      headerAlpha,
      sidebarAlpha,
      cardHex,
      playerHex,
      headerHex,
      sidebarHex,
      cardSurfaceIsLight,
      playerSurfaceIsLight,
      headerSurfaceIsLight,
      pageText,
      surfaceText,
      playerText,
      headerText,
      sidebarText
    } = model;

    if (root.dataset) {
      root.dataset.themeTone = isLightBg ? 'light' : 'dark';
      root.dataset.cardTone = cardSurfaceIsLight ? 'light' : 'dark';
    }

    // Primary Page Text
    root.style.setProperty('--text-color', pageText);
    root.style.setProperty('--text-dim', _rgba(pageText, 0.68));

    // Glass & Optical Vibrancy Filter Calculation (iOS/macOS Liquid Glass optics)
    let glassFilter = 'none';
    let blurVal = 'none';
    let sidebarFilter = 'none';
    let playerBarFilter = 'none';

    if (isGlassSurfaceActive) {
      if (theme.cardStyle === 'frosted') {
        const frostedBlur = Math.min(72, Math.round(theme.blur * 1.3));
        const frostedSat = Math.min(220, Math.round(theme.saturation * 1.12));
        glassFilter = frostedBlur > 0 ? `blur(${frostedBlur}px) saturate(${frostedSat}%) contrast(1.04)` : 'none';
        blurVal = frostedBlur > 0 ? `blur(${frostedBlur}px)` : 'none';
        const sbBlur = Math.min(72, Math.round(frostedBlur * 1.1));
        sidebarFilter = sbBlur > 0 ? `blur(${sbBlur}px) saturate(${Math.min(220, Math.round(frostedSat * 1.04))}%) contrast(1.04)` : 'none';
      } else {
        glassFilter = theme.blur > 0 ? `blur(${theme.blur}px) saturate(${theme.saturation}%) contrast(1.03)` : 'none';
        blurVal = theme.blur > 0 ? `blur(${theme.blur}px)` : 'none';
        const sbBlur = Math.min(64, Math.round(theme.blur * 1.25));
        sidebarFilter = sbBlur > 0 ? `blur(${sbBlur}px) saturate(${Math.min(220, Math.round(theme.saturation * 1.08))}%) contrast(1.03)` : 'none';
      }

      if (theme.playerBarBlur !== null && theme.playerBarBlur !== undefined) {
        playerBarFilter = theme.playerBarBlur > 0
          ? `blur(${theme.playerBarBlur}px) saturate(${theme.saturation}%) contrast(1.03)`
          : 'none';
      } else {
        playerBarFilter = glassFilter;
      }
    }

    root.style.setProperty('--glass-filter', glassFilter);
    root.style.setProperty('--surface-blur', glassFilter);
    root.style.setProperty('--sidebar-filter', sidebarFilter);
    root.style.setProperty('--player-bar-filter', playerBarFilter);
    root.style.setProperty('--blur-value', blurVal);
    root.style.setProperty('--blur', blurVal);
    root.style.setProperty('--blur-raw', `${theme.blur}px`);

    // Background Gradient
    const bgGrad = `linear-gradient(${theme.bgAngle}deg, ${theme.bgColor1}, ${theme.bgColor2})`;
    root.style.setProperty('--bg-gradient', bgGrad);
    root.style.setProperty('--bgColor1', theme.bgColor1);
    root.style.setProperty('--bgColor2', theme.bgColor2);

    // Cards, Directional Specular Rim & Surface Sheen
    const cardBorderBase = cardSurfaceIsLight ? '#0f1220' : '#ffffff';
    const cardBorderAlpha = theme.cardStyle === 'flat' ? 0.11 : (cardSurfaceIsLight ? 0.15 : 0.14);
    const cardHoverAlpha = Math.min(0.98, cardAlpha + (cardSurfaceIsLight ? 0.12 : 0.09));
    const glowActive = Boolean(theme.glowEnabled && theme.glow > 0);
    const glowVal = glowActive ? theme.glow : 0;
    const glowColorHex = theme.glowColor || theme.accentColor;

    const highlightAlpha = cardSurfaceIsLight
      ? Math.min(0.92, 0.56 + glowVal * 0.34)
      : Math.min(0.55, 0.10 + glowVal * 0.36);
    const cardHighlightRgba = `rgba(255, 255, 255, ${highlightAlpha.toFixed(3)})`;
    const cardBorderTopRgba = isGlassSurfaceActive
      ? (cardSurfaceIsLight
        ? `rgba(255, 255, 255, ${Math.min(0.92, 0.65 + glowVal * 0.25).toFixed(3)})`
        : _rgba(glowActive ? glowColorHex : '#ffffff', Math.min(0.52, 0.18 + glowVal * 0.32)))
      : _rgba(cardBorderBase, cardBorderAlpha);

    const sheenAlpha = cardSurfaceIsLight
      ? Math.min(0.45, 0.22 + glowVal * 0.18)
      : Math.min(0.16, 0.05 + glowVal * 0.10);
    const surfaceSheen = isGlassSurfaceActive
      ? `linear-gradient(155deg, rgba(255, 255, 255, ${sheenAlpha.toFixed(3)}) 0%, rgba(255, 255, 255, ${(sheenAlpha * 0.18).toFixed(3)}) 42%, transparent 66%)`
      : 'none';

    root.style.setProperty('--card-bg', _rgba(cardHex, cardAlpha));
    root.style.setProperty('--card-border', _rgba(cardBorderBase, cardBorderAlpha));
    root.style.setProperty('--card-border-top', cardBorderTopRgba);
    root.style.setProperty('--card-hover-bg', _rgba(cardHex, cardHoverAlpha));
    root.style.setProperty('--card-hover-border', _rgba(cardBorderBase, Math.min(0.48, cardBorderAlpha + 0.16)));
    root.style.setProperty('--card-highlight', cardHighlightRgba);
    root.style.setProperty('--surface-sheen', surfaceSheen);

    // Elevated Panels, Header & Sidebar
    const panelBaseHex = _mix(cardHex, playerHex, 0.5);
    root.style.setProperty('--panel-bg', _rgba(panelBaseHex, panelAlpha));
    root.style.setProperty('--surface-elevated', _rgba(_mix(cardHex, playerHex, 0.35), Math.min(0.96, cardAlpha + 0.18)));
    root.style.setProperty('--header-bg', _rgba(headerHex, headerAlpha));
    root.style.setProperty('--header-border', _rgba(headerSurfaceIsLight ? '#0f1220' : '#ffffff', theme.headerStyle === 'blend' ? 0.05 : 0.11));
    root.style.setProperty('--header-text-color', headerText);
    root.style.setProperty('--header-text-dim', _rgba(headerText, 0.66));
    root.style.setProperty('--sidebar-bg', _rgba(sidebarHex, sidebarAlpha));
    root.style.setProperty('--sidebar-text-color', sidebarText);
    root.style.setProperty('--sidebar-text-dim', _rgba(sidebarText, 0.66));

    // Surface Text & In-Card Controls (enhanced legibility under high transparency)
    const highTransparencyShadow = !cardSurfaceIsLight && theme.panelTransparency > 0.68
      ? '0 1px 3px rgba(0, 0, 0, 0.55)'
      : (cardSurfaceIsLight ? 'none' : '0 1px 2px rgba(0, 0, 0, 0.32)');
    root.style.setProperty('--surface-text-color', surfaceText);
    root.style.setProperty('--surface-text-dim', _rgba(surfaceText, 0.68));
    root.style.setProperty('--surface-text-shadow', highTransparencyShadow);
    root.style.setProperty('--control-bg', cardSurfaceIsLight ? 'rgba(15, 18, 32, 0.06)' : 'rgba(255, 255, 255, 0.07)');
    root.style.setProperty('--control-hover-bg', cardSurfaceIsLight ? 'rgba(15, 18, 32, 0.12)' : 'rgba(255, 255, 255, 0.14)');
    root.style.setProperty('--control-border', cardSurfaceIsLight ? 'rgba(15, 18, 32, 0.15)' : 'rgba(255, 255, 255, 0.14)');

    // Player Bar & Mini-Player
    root.style.setProperty('--player-bg', _rgba(playerHex, playerAlpha));
    root.style.setProperty('--mini-bg', _rgba(playerHex, miniAlpha));
    root.style.setProperty('--player-border', _rgba(playerSurfaceIsLight ? '#0f1220' : '#ffffff', 0.16));
    root.style.setProperty('--player-text-color', playerText);
    root.style.setProperty('--player-text-dim', _rgba(playerText, 0.68));

    // Accents & interactive controls
    const isDynamic = typeof localStorage !== 'undefined' && localStorage.getItem('gp_dynamic_cover') === 'true';
    const accentColorHex = activeAccentOverride && isDynamic
      ? activeAccentOverride
      : theme.accentColor;
    root.style.setProperty('--accent-color', accentColorHex);
    const onAccent = _readable(accentColorHex, null);
    root.style.setProperty('--on-accent', onAccent);
    root.style.setProperty('--play-main-bg', accentColorHex);
    root.style.setProperty('--play-main-color', onAccent);
    root.style.setProperty('--primary-btn-bg', accentColorHex);
    root.style.setProperty('--primary-btn-color', onAccent);
    root.style.setProperty('--focus-ring', _rgba(accentColorHex, 0.72));

    // Wallpaper dim scrim, blur & focal crop
    const scrimAlpha = theme.wallpaperDim !== undefined ? theme.wallpaperDim : 0.42;
    root.style.setProperty('--wallpaper-scrim', isLightBg ? `rgba(255, 255, 255, ${scrimAlpha})` : `rgba(4, 5, 12, ${scrimAlpha})`);
    root.style.setProperty('--wallpaper-blur', `${theme.wallpaperBlur || 0}px`);
    root.style.setProperty('--bg-pos-x', `${theme.bgPosX ?? 50}%`);
    root.style.setProperty('--bg-pos-y', `${theme.bgPosY ?? 50}%`);
    root.style.setProperty('--bg-zoom', String(theme.bgZoom ?? 100));

    // Independent Mini-Player background & optics
    const miniMode = theme.miniBgMode || 'sync';
    if (root.dataset) root.dataset.miniBgMode = miniMode;
    root.style.setProperty('--mini-bg-gradient', `linear-gradient(${theme.miniBgAngle ?? 135}deg, ${theme.miniBgColor1 || '#151622'}, ${theme.miniBgColor2 || '#0a0a0f'})`);
    const miniGlassFilter = (!theme.miniBlurSync && theme.miniBlur !== null && theme.miniBlur !== undefined)
      ? (theme.miniBlur > 0 ? `blur(${theme.miniBlur}px) saturate(${theme.saturation || 175}%) contrast(1.03)` : 'none')
      : glassFilter;
    root.style.setProperty('--mini-glass-filter', miniGlassFilter);
    root.style.setProperty('--mini-wallpaper-blur', `${theme.miniWallpaperBlur ?? 0}px`);
    const miniScrimAlpha = theme.miniWallpaperDim ?? 0.34;
    root.style.setProperty('--mini-wallpaper-scrim', isLightBg && miniMode === 'sync' ? `rgba(255, 255, 255, ${miniScrimAlpha})` : `rgba(4, 5, 12, ${miniScrimAlpha})`);
    root.style.setProperty('--mini-bg-opacity', String((theme.miniBgOpacity ?? 85) / 100));
    root.style.setProperty('--mini-bg-pos-x', `${theme.miniBgPosX ?? 50}%`);
    root.style.setProperty('--mini-bg-pos-y', `${theme.miniBgPosY ?? 50}%`);
    root.style.setProperty('--mini-bg-zoom', String(theme.miniBgZoom ?? 100));

    // Refined Like Heart Color
    root.style.setProperty('--like-color', isLightBg ? '#be123c' : '#e11d48');
    root.style.setProperty('--like-color-hover', isLightBg ? '#e11d48' : '#f43f5e');
    root.style.setProperty('--like-glow', isLightBg ? 'rgba(190, 18, 60, 0.28)' : 'rgba(225, 29, 72, 0.42)');

    // Status colors
    const statusPalette = cardSurfaceIsLight
      ? { info: '#005eb8', success: '#146c35', warning: '#875000', error: '#c42b25' }
      : { info: '#74b7ff', success: '#5bd98b', warning: '#ffc166', error: '#ff7b72' };
    Object.entries(statusPalette).forEach(([name, color]) => root.style.setProperty(`--status-${name}`, color));

    // Directional Specular Rim & Ambient Edge Glow
    if (!glowActive) {
      root.style.setProperty('--glow', '0');
      root.style.setProperty('--glow-color', 'transparent');
      root.style.setProperty('--glow-color-base', 'transparent');
      root.style.setProperty('--glow-rgb', '0, 0, 0');
      root.style.setProperty('--glass-glow', isGlassSurfaceActive ? `inset 0 1px 0 0 ${cardHighlightRgba}` : 'none');
    } else {
      const topSpecRgba = _rgba(glowColorHex, Math.min(0.72, glowVal * 0.56 + 0.10));
      const bottomShadeRgba = cardSurfaceIsLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(0, 0, 0, 0.24)';
      const outerHaloRgba = _rgba(glowColorHex, Math.min(0.32, glowVal * 0.24));
      const outerHaloPx = Math.round(glowVal * 22);
      root.style.setProperty('--glow', String(glowVal));
      root.style.setProperty('--glow-color', topSpecRgba);
      root.style.setProperty('--glow-color-base', glowColorHex);
      root.style.setProperty('--glow-rgb', _triplet(glowColorHex));
      root.style.setProperty('--glass-glow', `inset 0 1px 0 0 ${topSpecRgba}, inset 0 -1px 0 0 ${bottomShadeRgba}, 0 0 ${outerHaloPx}px ${outerHaloRgba}`);
    }

    // Shadows & Concentric Geometry
    root.style.setProperty('--window-radius', `${theme.windowRadius}px`, 'important');
    if (document.body && document.body.style) {
      document.body.style.setProperty('--window-radius', `${theme.windowRadius}px`, 'important');
    }
    const cardRadius = theme.cardRadius !== undefined ? theme.cardRadius : 16;
    const controlRadius = (theme.controlRadius !== null && theme.controlRadius !== undefined)
      ? theme.controlRadius
      : Math.max(4, Math.min(20, Math.round(cardRadius * 0.65)));
    const badgeRadius = Math.max(4, Math.round(controlRadius * 0.62));
    const playerBarRadius = theme.playerBarStyle === 'docked' ? 0 : Math.min(28, cardRadius + 4);

    root.style.setProperty('--radius-card', `${cardRadius}px`);
    root.style.setProperty('--radius-control', `${controlRadius}px`);
    root.style.setProperty('--radius-badge', `${badgeRadius}px`);
    root.style.setProperty('--radius-player-bar', `${playerBarRadius}px`);
    root.style.setProperty('--border-width', theme.borderWidth);
    root.style.setProperty('--card-shadow', theme.shadowsEnabled && theme.cardStyle !== 'flat'
      ? (cardSurfaceIsLight ? '0 10px 30px rgba(15, 23, 42, 0.10)' : '0 10px 34px rgba(0, 0, 0, 0.30)')
      : 'none');
    root.style.setProperty('--glass-shadow', theme.shadowsEnabled
      ? (isLightBg ? '0 20px 54px rgba(15, 23, 42, 0.16)' : '0 24px 64px rgba(0, 0, 0, 0.56)')
      : 'none');

    // Modular helper classes on html root
    root.classList.toggle('gp-glass-off', !theme.glassEnabled);
    root.classList.toggle('gp-shadows-off', !theme.shadowsEnabled);
    root.classList.toggle('gp-motion-off', !theme.animationsEnabled);

    // Font
    if (theme.fontFamily) {
      loadGoogleFont(theme.fontFamily);
      root.style.setProperty('--font-family', `'${theme.fontFamily}', -apple-system, BlinkMacSystemFont, sans-serif`);
    } else {
      root.style.setProperty('--font-family', "'Inter', -apple-system, BlinkMacSystemFont, sans-serif");
    }

    // Theme, Material, Header, Sidebar & Player Bar classes on body
    if (document.body) {
      _removeBodyClasses([
        'theme-dark-glass', 'theme-pink-white', 'theme-silver-matrix',
        'theme-frosted-midnight', 'theme-oled-minimal', 'theme-custom',
        'glass-style-glass', 'glass-style-frosted', 'glass-style-solid', 'glass-style-material', 'glass-style-flat',
        'header-style-glass', 'header-style-blend', 'header-style-solid',
        'player-bar-floating', 'player-bar-docked',
        'sidebar-liquid-organic', 'sidebar-liquid-aura', 'sidebar-liquid-off'
      ]);
      document.body.classList.add(themeKey === 'custom' ? 'theme-custom' : themeKey);
      document.body.classList.add(`glass-style-${theme.cardStyle}`);
      document.body.classList.add(`header-style-${theme.headerStyle || 'glass'}`);
      document.body.classList.add(`player-bar-${theme.playerBarStyle || 'floating'}`);
      document.body.classList.add(`sidebar-liquid-${theme.sidebarLiquidMode || 'organic'}`);
      _setBodyClass('player-bass-glow-off', theme.playerBassGlow === false);
      _setBodyClass('ambient-mesh-on', theme.ambientMeshEnabled !== false);
    }

    // Apply background effect centrally (respecting active Eco / hidden state)
    const bgEffectFn = (window.GP && window.GP.Ambient && window.GP.Ambient.applyBgEffect) || window.applyBgEffect;
    if (typeof bgEffectFn === 'function') {
      bgEffectFn(theme.animationsEnabled === false ? 'none' : theme.bgEffect);
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('gp:theme-applied', { detail: { themeName: themeKey, theme } }));
      } catch (_) {}
    }
  }

  function clearCustomThemeProperties() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const props = [
      '--bg-gradient', '--blur-value', '--blur', '--blur-raw', '--glass-filter',
      '--surface-blur', '--sidebar-filter', '--player-bar-filter',
      '--text-color', '--text-dim', '--card-bg', '--card-border', '--card-border-top',
      '--card-hover-bg', '--card-hover-border', '--card-shadow', '--card-highlight', '--surface-sheen',
      '--player-bg', '--mini-bg', '--player-border', '--player-text-color', '--player-text-dim',
      '--panel-bg', '--surface-elevated', '--surface-text-color', '--surface-text-dim',
      '--surface-text-shadow', '--header-bg', '--header-border', '--header-text-color', '--header-text-dim',
      '--sidebar-bg', '--sidebar-text-color', '--sidebar-text-dim',
      '--control-bg', '--control-hover-bg', '--control-border',
      '--accent-color', '--on-accent',
      '--play-main-bg', '--play-main-color', '--primary-btn-bg', '--primary-btn-color',
      '--focus-ring', '--wallpaper-scrim', '--wallpaper-blur',
      '--status-info', '--status-success', '--status-warning', '--status-error',
      '--glass-glow', '--glow', '--glow-color', '--glow-color-base', '--glow-rgb',
      '--window-radius', '--radius-card', '--radius-control', '--radius-badge', '--radius-player-bar',
      '--font-family', '--border-width', '--bgColor1', '--bgColor2',
      '--bg-pos-x', '--bg-pos-y', '--bg-zoom',
      '--mini-bg-gradient', '--mini-glass-filter', '--mini-wallpaper-blur', '--mini-wallpaper-scrim',
      '--mini-bg-opacity', '--mini-bg-pos-x', '--mini-bg-pos-y', '--mini-bg-zoom',
      '--like-color', '--like-color-hover', '--like-glow'
    ];
    props.forEach(p => {
      root.style.removeProperty(p);
      if (document.body && document.body.style) {
        document.body.style.removeProperty(p);
      }
    });
    root.classList.remove('gp-glass-off', 'gp-shadows-off', 'gp-motion-off');
    if (root.dataset) {
      delete root.dataset.themeTone;
      delete root.dataset.cardTone;
      delete root.dataset.miniBgMode;
    }
    _removeBodyClasses([
      'glass-style-glass', 'glass-style-frosted', 'glass-style-solid', 'glass-style-material', 'glass-style-flat',
      'header-style-glass', 'header-style-blend', 'header-style-solid',
      'player-bar-floating', 'player-bar-docked',
      'sidebar-liquid-organic', 'sidebar-liquid-aura', 'sidebar-liquid-off',
      'player-bass-glow-off', 'ambient-mesh-on',
      'theme-dark-glass', 'theme-pink-white', 'theme-silver-matrix',
      'theme-frosted-midnight', 'theme-oled-minimal', 'theme-custom'
    ]);
  }

  function pauseBackgroundMedia() {
    if (typeof document === 'undefined') return;
    const bgVideo = document.getElementById('bg-video-element');
    if (bgVideo && !bgVideo.classList.contains('hidden')) {
      bgVideo.pause();
    }
    const stopParticles = (window.GP && window.GP.Ambient && window.GP.Ambient.stopAmbientParticles) || window.stopAmbientParticles;
    if (typeof stopParticles === 'function') {
      stopParticles();
    }
  }

  function resumeBackgroundMedia() {
    if (typeof document === 'undefined') return;
    if (document.hidden) return;
    const body = document.body;
    if (body && body.classList && (body.classList.contains('gp-gaming-eco') || body.classList.contains('mini-player-active'))) {
      return;
    }
    const activeCfg = getActiveThemeConfig();
    if (activeCfg.animationsEnabled === false) return;

    const bgVideo = document.getElementById('bg-video-element');
    if (bgVideo && !bgVideo.classList.contains('hidden') && bgVideo.src) {
      bgVideo.play().catch(() => {});
    }
    if (activeCfg.bgEffect === 'particles') {
      const startParticles = (window.GP && window.GP.Ambient && window.GP.Ambient.startAmbientParticles) || window.startAmbientParticles;
      if (typeof startParticles === 'function') {
        startParticles();
      }
    }
  }

  // --- Dynamic Cover Vibrant Glass Color Extractor (Returns valid #rrggbb hex) ---
  function extractDominantColor(imgElement) {
    if (!imgElement || typeof document === 'undefined') return '#ffffff';
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return '#ffffff';
      canvas.width = 32;
      canvas.height = 32;

      ctx.drawImage(imgElement, 0, 0, 32, 32);
      let imgData;
      try {
        imgData = ctx.getImageData(0, 0, 32, 32).data;
      } catch (corsErr) {
        console.warn('[Theme] CORS protected image, falling back to default accent color');
        return '#ffffff';
      }

      const colorCounts = {};
      let maxScore = 0;
      let dominantColor = '#ffffff';

      for (let i = 0; i < imgData.length; i += 4) {
        const r = imgData[i];
        const g = imgData[i + 1];
        const b = imgData[i + 2];
        const a = imgData[i + 3];

        if (a < 200) continue;

        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;

        const s = max === 0 ? 0 : delta / max;
        const l = (max + min) / 2 / 255;

        if (s > 0.22 && l > 0.20 && l < 0.80) {
          const qr = Math.min(255, Math.round(r / 16) * 16);
          const qg = Math.min(255, Math.round(g / 16) * 16);
          const qb = Math.min(255, Math.round(b / 16) * 16);
          const key = `${qr},${qg},${qb}`;

          colorCounts[key] = (colorCounts[key] || 0) + (1 + s * 1.5);

          if (colorCounts[key] > maxScore) {
            maxScore = colorCounts[key];
            dominantColor = _rgbToHex(qr, qg, qb);
          }
        }
      }

      if (maxScore === 0) {
        let sumR = 0, sumG = 0, sumB = 0, count = 0;
        for (let i = 0; i < imgData.length; i += 4) {
          if (imgData[i + 3] < 200) continue;
          sumR += imgData[i];
          sumG += imgData[i + 1];
          sumB += imgData[i + 2];
          count++;
        }
        if (count > 0) {
          return _rgbToHex(sumR / count, sumG / count, sumB / count);
        }
        return '#ffffff';
      }

      return dominantColor;
    } catch (err) {
      console.error('Error extracting cover color:', err);
      return '#ffffff';
    }
  }

  /**
   * Extracts a harmonious multi-token theme palette from an image data URL or element.
   */
  function extractPaletteFromImage(imageSource) {
    return new Promise((resolve) => {
      if (!imageSource || typeof document === 'undefined') {
        resolve(null);
        return;
      }

      const processImg = (img) => {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(null);
          canvas.width = 48;
          canvas.height = 48;
          ctx.drawImage(img, 0, 0, 48, 48);
          const data = ctx.getImageData(0, 0, 48, 48).data;

          let rSum = 0, gSum = 0, bSum = 0, n = 0;
          let bestAccent = null;
          let bestAccentScore = -1;
          let darkR = 0, darkG = 0, darkB = 0, darkN = 0;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
            if (a < 180) continue;
            rSum += r; gSum += g; bSum += b; n++;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const delta = max - min;
            const sat = max === 0 ? 0 : delta / max;
            const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

            if (lum < 0.36) {
              darkR += r; darkG += g; darkB += b; darkN++;
            }

            const accentScore = sat * 2.2 + (1 - Math.abs(lum - 0.56) * 1.8);
            if (sat > 0.24 && lum > 0.24 && lum < 0.84 && accentScore > bestAccentScore) {
              bestAccentScore = accentScore;
              bestAccent = _rgbToHex(r, g, b);
            }
          }

          if (n === 0) return resolve(null);

          const avgHex = _rgbToHex(rSum / n, gSum / n, bSum / n);
          const avgLum = _lum(avgHex);
          const isLightWallpaper = avgLum > 0.52;
          const accentColor = bestAccent || (isLightWallpaper ? '#2563eb' : '#e2e8f0');

          if (isLightWallpaper) {
            const bgColor1 = _mix(avgHex, '#f4f6fb', 0.45);
            const bgColor2 = _mix(avgHex, '#dce2ee', 0.5);
            const cardBg = _mix(avgHex, '#ffffff', 0.72);
            const playerBg = _mix(avgHex, '#f8fafc', 0.68);
            return resolve({
              bgColor1,
              bgColor2,
              cardBg,
              playerBg,
              accentColor,
              glowColor: accentColor,
              textColor: '#141724',
              autoContrast: true,
              wallpaperDim: 0.28
            });
          } else {
            const baseDark = darkN > 20 ? _rgbToHex(darkR / darkN, darkG / darkN, darkB / darkN) : avgHex;
            const bgColor1 = _mix(baseDark, '#14131c', 0.45);
            const bgColor2 = _mix(baseDark, '#08080d', 0.75);
            const cardBg = _mix(avgHex, '#151621', 0.68);
            const playerBg = _mix(baseDark, '#0a0b12', 0.72);
            return resolve({
              bgColor1,
              bgColor2,
              cardBg,
              playerBg,
              accentColor,
              glowColor: accentColor,
              textColor: '#f5f5f8',
              autoContrast: true,
              wallpaperDim: 0.42
            });
          }
        } catch (err) {
          console.warn('[Theme] extractPaletteFromImage failed:', err.message);
          resolve(null);
        }
      };

      if (typeof imageSource === 'string') {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => processImg(img);
        img.onerror = () => resolve(null);
        img.src = imageSource;
      } else {
        processImg(imageSource);
      }
    });
  }

  function applyDynamicCoverColor() {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('gp_dynamic_cover') !== 'true') return;
    if (typeof document === 'undefined') return;
    const currentCover = document.getElementById('current-cover');
    if (!currentCover) return;

    if (currentCover.src && !currentCover.src.startsWith('data:image/svg')) {
      if (currentCover.complete) {
        const color = extractDominantColor(currentCover);
        setAccentOverride(color);
      } else {
        currentCover.onload = function () {
          const color = extractDominantColor(currentCover);
          setAccentOverride(color);
          currentCover.onload = null;
        };
      }
    }
  }

  function initDynamicCoverListener() {
    if (typeof document === 'undefined') return;
    const currentCover = document.getElementById('current-cover');
    if (currentCover) {
      currentCover.addEventListener('load', () => {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('gp_dynamic_cover') === 'true') {
          applyDynamicCoverColor();
        }
      });
    }
  }

  // Set up visibility listener for live video / ambient pause (never freeze on window.blur while window is visible!)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseBackgroundMedia();
      else resumeBackgroundMedia();
    });
  }
  if (typeof window !== 'undefined') {
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDynamicCoverListener);
      } else {
        initDynamicCoverListener();
      }
    }
  }

  // --- Namespace & Export ---
  window.GP = window.GP || {};
  window.GP.Theme = {
    DEFAULT_CUSTOM_THEME,
    BUILTIN_THEME_PRESETS,
    STUDIO_PALETTE_PRESETS,
    CUSTOM_THEME_FONTS,
    CUSTOM_THEME_CARD_STYLES,
    CUSTOM_THEME_HEADER_STYLES,
    CUSTOM_THEME_BG_EFFECTS,
    CUSTOM_THEME_SIDEBAR_LIQUID_MODES,
    CUSTOM_THEME_PLAYER_BAR_STYLES,
    migrateThemeV1,
    migrateThemeV2toV3,
    normalizeCustomTheme,
    computeThemeSurfaceModel,
    getContrastDiagnostics,
    commitCustomTheme,
    resetThemeToDefault,
    getStoredCustomTheme,
    getPresetTheme,
    getActiveThemeConfig,
    applyTheme,
    applyCustomTheme,
    applyBackgroundImage,
    applyMiniBackgroundImage,
    applyCapsuleBackgroundImage,
    loadGoogleFont,
    clearCustomThemeProperties,
    pauseBackgroundMedia,
    resumeBackgroundMedia,
    setAccentOverride,
    resetAccentColor,
    extractDominantColor,
    extractPaletteFromImage,
    applyDynamicCoverColor,
    initDynamicCoverListener,
    getActiveAccentOverride: () => activeAccentOverride
  };

  // Backward compatibility global exports
  window.DEFAULT_CUSTOM_THEME = DEFAULT_CUSTOM_THEME;
  window.BUILTIN_THEME_PRESETS = BUILTIN_THEME_PRESETS;
  window.STUDIO_PALETTE_PRESETS = STUDIO_PALETTE_PRESETS;
  window.CUSTOM_THEME_FONTS = CUSTOM_THEME_FONTS;
  window.CUSTOM_THEME_CARD_STYLES = CUSTOM_THEME_CARD_STYLES;
  window.CUSTOM_THEME_HEADER_STYLES = CUSTOM_THEME_HEADER_STYLES;
  window.CUSTOM_THEME_BG_EFFECTS = CUSTOM_THEME_BG_EFFECTS;
  window.migrateThemeV1 = migrateThemeV1;
  window.migrateThemeV2toV3 = migrateThemeV2toV3;
  window.normalizeCustomTheme = normalizeCustomTheme;
  window.computeThemeSurfaceModel = computeThemeSurfaceModel;
  window.getContrastDiagnostics = getContrastDiagnostics;
  window.commitCustomTheme = commitCustomTheme;
  window.resetThemeToDefault = resetThemeToDefault;
  window.getStoredCustomTheme = getStoredCustomTheme;
  window.getPresetTheme = getPresetTheme;
  window.getActiveThemeConfig = getActiveThemeConfig;
  window.applyTheme = applyTheme;
  window.applyCustomTheme = applyCustomTheme;
  window.applyBackgroundImage = applyBackgroundImage;
  window.applyMiniBackgroundImage = applyMiniBackgroundImage;
  window.applyCapsuleBackgroundImage = applyCapsuleBackgroundImage;
  window.loadGoogleFont = loadGoogleFont;
  window.clearCustomThemeProperties = clearCustomThemeProperties;
  window.pauseBackgroundMedia = pauseBackgroundMedia;
  window.resumeBackgroundMedia = resumeBackgroundMedia;
  window.setAccentOverride = setAccentOverride;
  window.resetAccentColor = resetAccentColor;
  window.extractDominantColor = extractDominantColor;
  window.extractPaletteFromImage = extractPaletteFromImage;
  window.applyDynamicCoverColor = applyDynamicCoverColor;

  Object.defineProperty(window, 'activeAccentOverride', {
    get: () => activeAccentOverride,
    set: (val) => { activeAccentOverride = val; },
    configurable: true
  });

  Object.defineProperty(window, 'customThemeRecoveryNotified', {
    get: () => customThemeRecoveryNotified,
    set: (val) => { customThemeRecoveryNotified = val; },
    configurable: true
  });

  Object.defineProperty(window, 'customTheme', {
    get: () => getStoredCustomTheme(),
    set: (val) => { commitCustomTheme(val); },
    configurable: true
  });

})(typeof window !== 'undefined' ? window : global);
