/**
 * GlassPlayer - Redesigned Lyrics, Candidate Picker & Sync Engine
 * Namespace: window.GP.Lyrics
 * Features:
 * - Balanced Genius HTML extraction (fixes truncated lyrics caused by nested <div>)
 * - Multi-source candidate search (LRCLIB, Genius, Lyrics.ovh) & manual pinning
 * - Clean Reading Mode by default for plain-text lyrics (no forced fake auto-pacing)
 * - Optional Auto-Pacing toggle, LRC auto-scroll pause/resync pill, manual time offset (+/-0.25s)
 * - On-demand local Russian AI lyrics recognition integration (GigaAM v3 E2E CTC INT8 ONNX)
 * - Zero emojis across the entire UI
 */

(function (window) {
  'use strict';

  const CACHE_PREFIX = 'gp_lyrics_v2_';
  const PREF_AUTO_SYNC = 'gp_lyrics_auto_sync';
  const PREF_AUTO_PACING = 'gp_lyrics_auto_pacing';
  const PREF_FONT_SCALE = 'gp_lyrics_font_scale';
  const OFFSET_PREFIX = 'gp_lyrics_offset_';

  const lyricsState = {
    lrcLines: [],        // Array of { time, text, isSection? }
    plainText: '',
    isOpen: false,
    syncTimer: null,
    currentTrackId: null,
    format: null,        // 'lrc' | 'plain' | null
    status: 'idle',      // 'idle' | 'loading' | 'ready' | 'not-found'
    source: '',
    isTrueLrc: false,    // True synced LRC (LRCLIB / GigaAM AI) vs auto-paced plain text
    isPinned: false,
    pacedDurationSec: 0,
    lastActiveIdx: -1,
    candidates: [],
    activeCandidateId: null,
    autoSync: true,
    autoPacing: false,
    offsetSec: 0,
    fontScale: 1,
    userScrollPausedUntil: 0,
    isPickerOpen: false,
    isAiPanelOpen: false,
    isAiTranscribing: false,
    aiStatus: null
  };

  const LRCLIB_HEADERS = {
    'User-Agent': 'GlassPlayer/1.22.0 (https://github.com/xivmcm/music-desktop)'
  };

  let isListenersInitialized = false;
  let aiProgressUnsub = null;
  let _inFlightLoad = null; // { trackId, promise }

  function parsePlainTextLines(plainText) {
    if (!plainText || typeof plainText !== 'string') return [];
    const rawLines = String(plainText).replace(/\r\n/g, '\n').split('\n');
    return rawLines.map((raw) => {
      const line = raw.trim();
      if (!line) return { text: '', isSection: false, isGap: true };
      const isSection = /^\[.*\]$/.test(line) || /^(Куплет|Припев|Интро|Аутро|Бридж|Постприпев|Предприпев|Verse|Chorus|Intro|Outro|Bridge)/i.test(line);
      return { text: line, isSection, isGap: false };
    });
  }

  function computeActiveLineIndex(currentTime) {
    const lines = lyricsState.lrcLines;
    if (!lines || !lines.length) return -1;
    const adjustedTime = Number(currentTime) - (Number(lyricsState.offsetSec) || 0);
    let activeIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= adjustedTime) {
        activeIdx = i;
      } else {
        break;
      }
    }
    return activeIdx;
  }

  function getLyricsSnapshot() {
    return {
      trackId: lyricsState.currentTrackId,
      status: lyricsState.status,
      format: lyricsState.format,
      source: lyricsState.source,
      isTrueLrc: lyricsState.isTrueLrc,
      isPinned: lyricsState.isPinned,
      lrcLines: lyricsState.lrcLines || [],
      plainText: lyricsState.plainText || '',
      plainLines: parsePlainTextLines(lyricsState.plainText),
      activeIndex: lyricsState.lastActiveIdx,
      autoSync: Boolean(lyricsState.autoSync),
      autoPacing: Boolean(lyricsState.autoPacing),
      offsetSec: Number(lyricsState.offsetSec) || 0,
      fontScale: Number(lyricsState.fontScale) || 1,
      candidates: lyricsState.candidates || [],
      activeCandidateId: lyricsState.activeCandidateId || null
    };
  }

  function emitLyricsUpdated() {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
    try {
      window.dispatchEvent(new CustomEvent('gp:lyrics-updated', { detail: getLyricsSnapshot() }));
    } catch (_) {}
  }

  function loadPrefs() {
    if (typeof localStorage === 'undefined') return;
    try {
      const savedSync = localStorage.getItem(PREF_AUTO_SYNC);
      if (savedSync !== null) lyricsState.autoSync = savedSync !== 'false';
      const savedPacing = localStorage.getItem(PREF_AUTO_PACING);
      if (savedPacing !== null) lyricsState.autoPacing = savedPacing === 'true';
      const savedScale = parseFloat(localStorage.getItem(PREF_FONT_SCALE));
      if (Number.isFinite(savedScale) && savedScale >= 0.8 && savedScale <= 1.4) {
        lyricsState.fontScale = savedScale;
      }
    } catch (_) {}
  }

  function saveTrackOffset(trackId, offset) {
    lyricsState.offsetSec = Math.round(Math.max(-5, Math.min(5, offset)) * 100) / 100;
    if (typeof localStorage !== 'undefined' && trackId) {
      try {
        localStorage.setItem(`${OFFSET_PREFIX}${trackId}`, String(lyricsState.offsetSec));
      } catch (_) {}
    }
    updateToolbarUI();
  }

  function loadTrackOffset(trackId) {
    if (typeof localStorage === 'undefined' || !trackId) return 0;
    try {
      const raw = parseFloat(localStorage.getItem(`${OFFSET_PREFIX}${trackId}`));
      if (Number.isFinite(raw)) return Math.max(-5, Math.min(5, raw));
    } catch (_) {}
    return 0;
  }

  function getElements() {
    if (typeof document === 'undefined') return {};
    return {
      overlay: document.getElementById('lyrics-overlay'),
      ambientBg: document.getElementById('lyrics-ambient-bg'),
      content: document.getElementById('lyrics-content'),
      titleEl: document.getElementById('lyrics-track-title'),
      artistEl: document.getElementById('lyrics-track-artist'),
      coverEl: document.getElementById('lyrics-track-cover'),
      sourceBadge: document.getElementById('lyrics-source-badge'),
      closeBtn: document.getElementById('lyrics-close-btn'),
      lyricsBtn: document.getElementById('lyrics-btn'),
      pickerToggleBtn: document.getElementById('lyrics-picker-toggle-btn'),
      pickerDrawer: document.getElementById('lyrics-picker-drawer'),
      manualQueryInput: document.getElementById('lyrics-manual-query'),
      manualSearchBtn: document.getElementById('lyrics-manual-search-btn'),
      resetPinBtn: document.getElementById('lyrics-reset-pin-btn'),
      candidatesList: document.getElementById('lyrics-candidates-list'),
      syncGroup: document.getElementById('lyrics-sync-group'),
      autoSyncBtn: document.getElementById('lyrics-autosync-btn'),
      offsetMinus: document.getElementById('lyrics-offset-minus'),
      offsetPlus: document.getElementById('lyrics-offset-plus'),
      offsetValue: document.getElementById('lyrics-offset-value'),
      pacingToggleBtn: document.getElementById('lyrics-pacing-toggle-btn'),
      pacingLabel: document.getElementById('lyrics-pacing-label'),
      aiBtn: document.getElementById('lyrics-ai-btn'),
      aiPanel: document.getElementById('lyrics-ai-panel'),
      aiPanelBody: document.getElementById('lyrics-ai-panel-body'),
      fontDec: document.getElementById('lyrics-font-dec'),
      fontInc: document.getElementById('lyrics-font-inc'),
      copyBtn: document.getElementById('lyrics-copy-btn'),
      resyncPill: document.getElementById('lyrics-resync-pill'),
      audioPlayer: (typeof window !== 'undefined' && window.audioPlayer) || document.getElementById('audio-player')
    };
  }

  function getPlayer() {
    return (typeof window !== 'undefined' && window.audioPlayer) ||
      (typeof document !== 'undefined' && document.getElementById('audio-player'));
  }

  function getCurrentTrack() {
    if (typeof window !== 'undefined') {
      if (window.activePlayingTrack) return window.activePlayingTrack;
      if (window.playlist && Number.isInteger(window.currentTrackIndex) && window.playlist[window.currentTrackIndex]) {
        return window.playlist[window.currentTrackIndex];
      }
      if (window.currentTrack) return window.currentTrack;
    }
    return null;
  }

  function getUtils() {
    return (window.GP && window.GP.Utils) || window;
  }

  function _escapeHTML(str) {
    const fn = getUtils().escapeHTML;
    if (typeof fn === 'function') return fn(str);
    return String(str || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch] || ch));
  }

  function _parseLRC(lrc) {
    const fn = getUtils().parseLRC;
    return typeof fn === 'function' ? fn(lrc) : [];
  }

  function _formatDuration(sec) {
    const s = Math.round(Number(sec) || 0);
    if (s <= 0) return '';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  async function _fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
    const fn = (typeof window !== 'undefined' && window.fetchWithTimeout) || (getUtils().fetchWithTimeout);
    if (typeof fn === 'function') return fn(url, options, timeoutMs);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch(url, { ...options, signal: controller?.signal });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  // ── Balanced HTML Genius Extractor (exported for unit tests) ──────────────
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

    const lines = processed
      .join('\n\n')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(l => l.trim())
      .filter((line, idx) => {
        if (!line) return true;
        if (noisePatterns.some(re => re.test(line))) return false;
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

  /**
   * Normalizes title and artist strings to maximize hit rate across lyric databases.
   */
  function cleanLyricsQuery(rawTitle, rawArtist) {
    let title = (rawTitle || '').trim();
    let uploader = (rawArtist || '').trim();

    title = title.replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D]/g, ' - ');
    title = title.replace(/#[a-zA-Z0-9_\u0400-\u04FF-]+/g, '');
    title = title.replace(/@([a-zA-Z0-9_.\u0400-\u04FF-]+)/g, '');
    title = title.replace(/\((?:prod|feat|ft|prod\.|feat\.|ft\.)[^)]*\)/gi, '');
    title = title.replace(/\[(?:prod|feat|ft|prod\.|feat\.|ft\.)[^\]]*\]/gi, '');
    title = title.replace(/\((?:official|audio|video|lyrics|remix|slowed|reverb|sped up|nightcore|hq|hd|rus)[^)]*\)/gi, '');
    title = title.replace(/\[(?:official|audio|video|lyrics|remix|slowed|reverb|sped up|nightcore|hq|hd|rus)[^\]]*\]/gi, '');
    title = title.replace(/\s+/g, ' ').trim();

    let artist = '';
    let songName = title;

    if (title.includes(' - ')) {
      const parts = title.split(' - ').map(s => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        artist = parts[0];
        songName = parts.slice(1).join(' - ');
      }
    }

    if (!artist) {
      artist = uploader;
    }

    return {
      artist,
      songName,
      directQuery: `${artist} ${songName}`.trim(),
      titleOnlyQuery: songName.trim(),
      rawCleanQuery: title.replace(/ - /g, ' ').trim()
    };
  }

  function isConfidentLrclibMatch(candidate, terms) {
    if (!candidate || !terms) return false;
    const cTitle = (candidate.trackName || '').toLowerCase().trim();
    const cArtist = (candidate.artistName || '').toLowerCase().trim();
    const sTitle = (terms.songName || '').toLowerCase().trim();
    const sArtist = (terms.artist || '').toLowerCase().trim();

    if (!cTitle || !cArtist) return false;

    if (sArtist && sArtist.length >= 2) {
      const artistMatches = (cArtist.length >= 2 && sArtist.includes(cArtist)) || cArtist.includes(sArtist);
      if (!artistMatches) {
        const sWords = sArtist.split(/\s+/).filter(w => w.length >= 3);
        const hasSharedWord = sWords.some(w => cArtist.includes(w));
        if (!hasSharedWord) return false;
      }
    }

    if (sTitle && sTitle.length >= 2) {
      const titleMatches = (cTitle.length >= 2 && sTitle.includes(cTitle)) || cTitle.includes(sTitle);
      if (!titleMatches) {
        const sWords = sTitle.split(/\s+/).filter(w => w.length >= 3);
        const hasSharedWord = sWords.some(w => cTitle.includes(w));
        if (!hasSharedWord) return false;
      }
    }

    return true;
  }

  function parseDurationSec(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return raw > 2000 ? raw / 1000 : raw;
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return 0;
      if (trimmed.includes(':')) {
        const parts = trimmed.split(':').map(n => Number(n));
        if (parts.some(n => !Number.isFinite(n) || n < 0)) return 0;
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      }
      const num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) {
        return num > 2000 ? num / 1000 : num;
      }
    }
    return 0;
  }

  function resolveTrackDurationSec(track, player = null) {
    const el = player || getPlayer();
    if (el && Number.isFinite(el.duration) && el.duration >= 10 && el.duration <= 3600) {
      return el.duration;
    }
    if (typeof window !== 'undefined' && Number.isFinite(window.currentTrackDuration) && window.currentTrackDuration >= 10 && window.currentTrackDuration <= 3600) {
      return window.currentTrackDuration;
    }
    const parsed = parseDurationSec(track?.duration);
    if (parsed >= 10 && parsed <= 3600) return parsed;
    return 180;
  }

  function generateAutoPacedLyrics(plainText, trackDuration = 180) {
    if (!plainText || typeof plainText !== 'string') return [];
    const parsedDur = parseDurationSec(trackDuration);
    const duration = Math.max(30, parsedDur > 0 ? parsedDur : 180);

    const cleanedText = plainText
      .replace(/^\d+\s+Contributors?\s*/i, '')
      .replace(/Translations\s*[^\n]*\n/gi, '')
      .replace(/\d*\s*Embed\s*$/i, '')
      .trim();

    const rawLines = cleanedText.replace(/\r\n/g, '\n').split('\n');
    const parsedLines = [];

    for (let i = 0; i < rawLines.length; i++) {
      const raw = rawLines[i].trim();
      if (!raw) {
        if (parsedLines.length > 0 && !parsedLines[parsedLines.length - 1].isPause) {
          parsedLines.push({ isPause: true, weight: 6.5 });
        }
        continue;
      }

      const isHeader = /^\[.*\]$/.test(raw) || /^(Куплет|Припев|Интро|Аутро|Бридж|Постприпев|Предприпев|Verse|Chorus|Intro|Outro|Bridge)/i.test(raw);
      const words = raw.split(/\s+/).filter(Boolean).length;
      const weight = isHeader
        ? 1.6
        : (7.5 + words * 1.45 + Math.min(raw.length, 64) * 0.22);

      parsedLines.push({
        text: raw,
        isSection: isHeader,
        isPause: false,
        weight
      });
    }

    const vocalLines = parsedLines.filter(l => !l.isPause);
    if (vocalLines.length === 0) return [];

    const firstVocalText = vocalLines[0].text || '';
    const lastVocalText = vocalLines[vocalLines.length - 1].text || '';
    const startsWithIntro = /^\[?\s*(интро|intro)\b/i.test(firstVocalText);
    const endsWithOutro = /^\[?\s*(аутро|outro)\b/i.test(lastVocalText);

    const introRatio = startsWithIntro ? 0.045 : 0.075;
    const outroRatio = endsWithOutro ? 0.03 : 0.055;
    const introTime = Math.min(16, Math.max(3.5, duration * introRatio));
    const outroTime = Math.min(14, Math.max(3, duration * outroRatio));
    const singingTime = Math.max(10, duration - introTime - outroTime);

    const totalWeight = parsedLines.reduce((sum, l) => sum + (l.weight || 1), 0);
    const timePerWeightUnit = singingTime / Math.max(1, totalWeight);

    let currentTime = introTime;
    const lrcLines = [];

    for (let i = 0; i < parsedLines.length; i++) {
      const item = parsedLines[i];
      if (item.isPause) {
        currentTime += item.weight * timePerWeightUnit;
        continue;
      }

      lrcLines.push({
        time: Math.round(currentTime * 100) / 100,
        text: item.text,
        isSection: item.isSection
      });

      currentTime += item.weight * timePerWeightUnit;
    }

    return lrcLines;
  }

  function getCacheKey(track) {
    return `${CACHE_PREFIX}${track?.id || track?.title || 'unknown'}`;
  }

  function readCachedLyrics(track) {
    if (typeof localStorage === 'undefined' || !track) return null;
    try {
      const cached = localStorage.getItem(getCacheKey(track));
      if (!cached) return null;
      const parsed = JSON.parse(cached);
      if (parsed && (parsed.lyrics || parsed.plainText)) return parsed;
    } catch (_) {}
    return null;
  }

  function writeCachedLyrics(track, data) {
    if (typeof localStorage === 'undefined' || !track || !data) return;
    try {
      localStorage.setItem(getCacheKey(track), JSON.stringify(data));
    } catch (_) {}
  }

  function clearCachedLyrics(track) {
    if (typeof localStorage === 'undefined' || !track) return;
    try {
      localStorage.removeItem(getCacheKey(track));
    } catch (_) {}
  }

  async function searchCandidates(track, customQuery = '') {
    const durSec = resolveTrackDurationSec(track);
    const terms = customQuery
      ? {
          artist: '',
          songName: customQuery.trim(),
          directQuery: customQuery.trim(),
          titleOnlyQuery: customQuery.trim(),
          duration: durSec
        }
      : { ...cleanLyricsQuery(track?.title, track?.artist), duration: durSec };

    if (typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.searchLyricsCandidates === 'function') {
      try {
        const list = await window.electronAPI.searchLyricsCandidates(terms);
        if (Array.isArray(list)) return list;
      } catch (err) {
        console.warn('[Lyrics] Native candidate search error:', err.message);
      }
    }

    // Web / Browser preview fallback: query LRCLIB directly
    const out = [];
    const seen = new Set();
    const urls = [
      terms.directQuery ? `https://lrclib.net/api/search?q=${encodeURIComponent(terms.directQuery)}` : null,
      terms.titleOnlyQuery && terms.titleOnlyQuery !== terms.directQuery
        ? `https://lrclib.net/api/search?q=${encodeURIComponent(terms.titleOnlyQuery)}`
        : null
    ].filter(Boolean);

    for (const url of urls) {
      try {
        const res = await _fetchWithTimeout(url, { headers: LRCLIB_HEADERS }, 3000);
        if (!res || !res.ok) continue;
        const data = await res.json();
        if (!Array.isArray(data)) continue;
        for (const item of data) {
          if (!item || (!item.syncedLyrics && !item.plainLyrics)) continue;
          const key = `${item.id || ''}_${String(item.artistName || '').toLowerCase()}_${String(item.trackName || '').toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({
            id: `lrclib_${item.id || Math.random().toString(36).slice(2, 8)}`,
            source: item.syncedLyrics ? 'LRCLIB (LRC)' : 'LRCLIB',
            format: item.syncedLyrics ? 'lrc' : 'plain',
            title: item.trackName || '',
            artist: item.artistName || '',
            album: item.albumName || '',
            duration: Number(item.duration) || 0,
            hasSynced: Boolean(item.syncedLyrics),
            syncedLyrics: item.syncedLyrics || null,
            plainLyrics: item.plainLyrics || null
          });
        }
      } catch (_) {}
    }

    return out;
  }

  async function resolveCandidate(candidate) {
    if (!candidate) return null;
    if (typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.fetchLyricsByCandidate === 'function') {
      try {
        const res = await window.electronAPI.fetchLyricsByCandidate(candidate);
        if (res && (res.lyrics || res.plainText)) return res;
      } catch (err) {
        console.warn('[Lyrics] Native resolve candidate error:', err.message);
      }
    }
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
    return null;
  }

  /**
   * Multi-tiered lyrics fetcher:
   * Pinned/Cached v2 -> Electron Native (LRCLIB + Genius balanced parser + Lyrics.ovh) -> Backend Proxy -> Direct LRCLIB
   */
  async function fetchLyricsMultiSource(track, { bypassCache = false } = {}) {
    if (!track) throw new Error('No track provided');

    if (!bypassCache) {
      const cached = readCachedLyrics(track);
      if (cached) return cached;
    }

    const terms = {
      ...cleanLyricsQuery(track.title, track.artist),
      duration: resolveTrackDurationSec(track)
    };

    // 1. Desktop native Node IPC fetch (uses Chromium net.fetch + balanced Genius parser + scoring)
    if (typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.fetchLyrics === 'function') {
      try {
        const nativeResult = await window.electronAPI.fetchLyrics(terms);
        if (nativeResult && (nativeResult.lyrics || nativeResult.plainText)) {
          const toCache = { ...nativeResult };
          delete toCache.candidates;
          writeCachedLyrics(track, toCache);
          return nativeResult;
        }
      } catch (err) {
        console.warn('[Lyrics] Native fetch error:', err.message);
      }
    }

    // 2. Backend Proxy Lyrics Fetch
    try {
      const backendUrl = (typeof window !== 'undefined' && (window.API_URL || (typeof window.getBackendUrl === 'function' && window.getBackendUrl()))) || 'https://music-backend-iyni.onrender.com';
      const res = await _fetchWithTimeout(`${backendUrl}/api/lyrics?title=${encodeURIComponent(terms.songName)}&artist=${encodeURIComponent(terms.artist)}&query=${encodeURIComponent(terms.directQuery)}`, {}, 3500);
      if (res && res.ok) {
        const data = await res.json();
        if (data && (data.lyrics || data.plainText)) {
          writeCachedLyrics(track, data);
          return data;
        }
      }
    } catch (_) {}

    // 3. Direct LRCLIB strict validation fallback
    const queries = [
      `https://lrclib.net/api/get?${new URLSearchParams({ track_name: terms.songName, artist_name: terms.artist })}`,
      `https://lrclib.net/api/search?q=${encodeURIComponent(terms.directQuery)}`,
      `https://lrclib.net/api/search?q=${encodeURIComponent(terms.rawCleanQuery)}`
    ];

    for (const url of queries) {
      try {
        const res = await _fetchWithTimeout(url, { headers: LRCLIB_HEADERS }, 2500);
        if (res && res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data ? [data] : []);
          const valid = list.filter(item => isConfidentLrclibMatch(item, terms));
          const best = valid.find(item => item.syncedLyrics) || valid[0];
          if (best) {
            const result = best.syncedLyrics
              ? { format: 'lrc', lyrics: best.syncedLyrics, source: 'LRCLIB (LRC)' }
              : { format: 'plain', plainText: best.plainLyrics, source: 'LRCLIB' };
            writeCachedLyrics(track, result);
            return result;
          }
        }
      } catch (_) {}
    }

    // 4. SoundCloud description only if it truly looks like lyrics (multiple short lines, no promo links)
    if (track.description && track.description.length > 80) {
      const descLines = track.description.split('\n')
        .map(l => l.trim())
        .filter(l => l && !/(https?:\/\/|t\.me|vk\.com|instagram|tiktok|youtube|promo|booking|mixed by|prod\.?\s*by)/i.test(l));
      if (descLines.length >= 6) {
        const result = { format: 'plain', plainText: descLines.join('\n'), source: 'SoundCloud' };
        writeCachedLyrics(track, result);
        return result;
      }
    }

    console.warn(`[Lyrics] No lyrics found across queries for "${terms.directQuery}"`);
    throw new Error('Текст песни не найден');
  }

  // ── Rendering Helpers ─────────────────────────────────────────────────────
  function detachSyncListener() {
    const player = getPlayer();
    if (lyricsState.syncTimer && player && typeof player.removeEventListener === 'function') {
      player.removeEventListener('timeupdate', lyricsState.syncTimer);
    }
    lyricsState.syncTimer = null;
  }

  function attachSyncListener() {
    detachSyncListener();
    const player = getPlayer();
    if (!player || typeof player.addEventListener !== 'function') return;
    const syncHandler = () => {
      const currentPlayer = getPlayer();
      if (currentPlayer) syncLyricsToTime(currentPlayer.currentTime);
    };
    lyricsState.syncTimer = syncHandler;
    player.addEventListener('timeupdate', syncHandler);
    syncHandler();
  }

  function renderLRCLines(lines) {
    const { content } = getElements();
    if (!content) return;
    content.innerHTML = '';

    (lines || []).forEach((line, i) => {
      const el = document.createElement('div');
      el.className = 'lyrics-line upcoming' + (line.isSection ? ' lyrics-section-header' : '');
      el.dataset.index = i;
      el.dataset.time = line.time;
      el.textContent = line.text;

      el.addEventListener('click', () => {
        const player = getPlayer();
        if (Number.isFinite(line.time)) {
          lyricsState.userScrollPausedUntil = 0;
          hideResyncPill();
          const targetSec = Math.max(0, line.time + (lyricsState.offsetSec || 0));
          if (typeof window !== 'undefined' && window.GP?.Player?.seekToSeconds) {
            window.GP.Player.seekToSeconds(targetSec);
          } else if (player) {
            player.currentTime = targetSec;
          }
          syncLyricsToTime(targetSec);
        }
      });

      content.appendChild(el);
    });
  }

  function renderPlainLyrics(plainText) {
    const { content } = getElements();
    if (!content) return;
    content.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'lyrics-plain';

    const rawLines = String(plainText || '').replace(/\r\n/g, '\n').split('\n');
    rawLines.forEach((raw) => {
      const line = raw.trim();
      if (!line) {
        const gap = document.createElement('div');
        gap.className = 'lyrics-plain-gap';
        wrap.appendChild(gap);
        return;
      }
      const isHeader = /^\[.*\]$/.test(line) || /^(Куплет|Припев|Интро|Аутро|Бридж|Постприпев|Предприпев|Verse|Chorus|Intro|Outro|Bridge)/i.test(line);
      const el = document.createElement('div');
      el.className = isHeader ? 'lyrics-plain-section' : 'lyrics-plain-line';
      el.textContent = line;
      wrap.appendChild(el);
    });

    content.appendChild(wrap);
  }

  function showResyncPill() {
    const { resyncPill } = getElements();
    if (resyncPill && lyricsState.format === 'lrc' && lyricsState.autoSync) {
      resyncPill.classList.remove('hidden');
    }
  }

  function hideResyncPill() {
    const { resyncPill } = getElements();
    if (resyncPill) resyncPill.classList.add('hidden');
  }

  function applyFontScale() {
    const { overlay } = getElements();
    if (overlay && overlay.style && typeof overlay.style.setProperty === 'function') {
      overlay.style.setProperty('--lyrics-font-scale', String(lyricsState.fontScale || 1));
    }
  }

  function updateToolbarUI() {
    const {
      sourceBadge,
      syncGroup,
      autoSyncBtn,
      offsetValue,
      pacingToggleBtn,
      pacingLabel,
      resetPinBtn
    } = getElements();

    if (sourceBadge) {
      if (lyricsState.source) {
        const suffix = (lyricsState.format === 'lrc' && !lyricsState.isTrueLrc) ? ' · Авто-ритм' : '';
        sourceBadge.textContent = `${lyricsState.source}${suffix}`;
        sourceBadge.classList.remove('hidden');
      } else {
        sourceBadge.classList.add('hidden');
        sourceBadge.textContent = '';
      }
    }

    const isSyncedView = lyricsState.format === 'lrc';
    if (syncGroup) syncGroup.classList.toggle('hidden', !isSyncedView);
    if (autoSyncBtn) {
      autoSyncBtn.classList.toggle('is-active', Boolean(lyricsState.autoSync));
      autoSyncBtn.setAttribute('aria-pressed', String(Boolean(lyricsState.autoSync)));
    }
    if (offsetValue) {
      const sign = lyricsState.offsetSec > 0 ? '+' : '';
      const absFixed = Number.isInteger(lyricsState.offsetSec)
        ? lyricsState.offsetSec.toFixed(1)
        : lyricsState.offsetSec.toFixed(2).replace(/0$/, '');
      offsetValue.textContent = `${sign}${absFixed}с`;
    }

    // Show Reading/Auto-pace toggle when we have plain text available
    const hasPlainSource = Boolean(lyricsState.plainText) && !lyricsState.isTrueLrc;
    if (pacingToggleBtn) {
      pacingToggleBtn.classList.toggle('hidden', !hasPlainSource);
      pacingToggleBtn.classList.toggle('is-active', Boolean(lyricsState.autoPacing));
      pacingToggleBtn.setAttribute('aria-pressed', String(Boolean(lyricsState.autoPacing)));
    }
    if (pacingLabel) {
      pacingLabel.textContent = lyricsState.autoPacing ? 'Авто-ритм' : 'Чтение';
    }

    if (resetPinBtn) {
      resetPinBtn.classList.toggle('hidden', !lyricsState.isPinned);
    }

    applyFontScale();
  }

  function applyLyricsDataToView(data, track, { preserveCandidates = false } = {}) {
    const player = getPlayer();
    lyricsState.source = data.source || '';
    lyricsState.isPinned = Boolean(data.isPinned);
    lyricsState.activeCandidateId = data.candidateId || null;
    lyricsState.lastActiveIdx = -1;
    lyricsState.userScrollPausedUntil = 0;
    lyricsState.status = 'ready';
    hideResyncPill();

    if (!preserveCandidates && Array.isArray(data.candidates)) {
      lyricsState.candidates = data.candidates;
    }

    if (data.format === 'lrc' && data.lyrics) {
      lyricsState.lrcLines = _parseLRC(data.lyrics);
      lyricsState.plainText = data.plainText || lyricsState.lrcLines.map(l => l.text).join('\n');
      lyricsState.format = 'lrc';
      lyricsState.isTrueLrc = true;
      lyricsState.pacedDurationSec = 0;
      if (lyricsState.isOpen) {
        renderLRCLines(lyricsState.lrcLines);
        attachSyncListener();
      } else if (player) {
        syncLyricsToTime(player.currentTime);
      }
    } else if (data.plainText) {
      lyricsState.plainText = data.plainText;
      lyricsState.isTrueLrc = false;

      if (lyricsState.autoPacing) {
        const trackDuration = resolveTrackDurationSec(track, player);
        const pacedLines = generateAutoPacedLyrics(data.plainText, trackDuration);
        if (pacedLines && pacedLines.length > 0) {
          lyricsState.lrcLines = pacedLines;
          lyricsState.format = 'lrc';
          lyricsState.pacedDurationSec = trackDuration;
          if (lyricsState.isOpen) {
            renderLRCLines(pacedLines);
            attachSyncListener();
          } else if (player) {
            syncLyricsToTime(player.currentTime);
          }
        } else {
          detachSyncListener();
          lyricsState.lrcLines = [];
          lyricsState.format = 'plain';
          lyricsState.pacedDurationSec = 0;
          if (lyricsState.isOpen) renderPlainLyrics(data.plainText);
        }
      } else {
        detachSyncListener();
        lyricsState.lrcLines = [];
        lyricsState.format = 'plain';
        lyricsState.pacedDurationSec = 0;
        if (lyricsState.isOpen) renderPlainLyrics(data.plainText);
      }
    }

    if (lyricsState.isOpen) {
      updateToolbarUI();
      renderCandidatesList();
    }
    emitLyricsUpdated();
  }

  async function ensureLyricsForTrack(track, { bypassCache = false } = {}) {
    loadPrefs();
    const targetTrack = track || getCurrentTrack();
    if (!targetTrack) return getLyricsSnapshot();

    const targetId = targetTrack.id || targetTrack.title || 'unknown';
    if (!bypassCache && lyricsState.currentTrackId === targetId && lyricsState.status === 'ready') {
      return getLyricsSnapshot();
    }
    if (!bypassCache && _inFlightLoad && _inFlightLoad.trackId === targetId) {
      return _inFlightLoad.promise;
    }

    lyricsState.currentTrackId = targetId;
    lyricsState.offsetSec = loadTrackOffset(targetId);
    lyricsState.lrcLines = [];
    lyricsState.plainText = '';
    lyricsState.format = null;
    lyricsState.source = '';
    lyricsState.isTrueLrc = false;
    lyricsState.isPinned = false;
    lyricsState.candidates = [];
    lyricsState.activeCandidateId = null;
    lyricsState.lastActiveIdx = -1;
    lyricsState.status = 'loading';
    emitLyricsUpdated();

    const promise = (async () => {
      try {
        const data = await fetchLyricsMultiSource(targetTrack, { bypassCache });
        if (lyricsState.currentTrackId !== targetId) return getLyricsSnapshot();
        if (data && (data.lyrics || data.plainText)) {
          applyLyricsDataToView(data, targetTrack);
        } else {
          lyricsState.status = 'not-found';
          emitLyricsUpdated();
        }
      } catch (_) {
        if (lyricsState.currentTrackId !== targetId) return getLyricsSnapshot();
        lyricsState.status = 'not-found';
        emitLyricsUpdated();
      } finally {
        if (_inFlightLoad && _inFlightLoad.trackId === targetId) {
          _inFlightLoad = null;
        }
      }
      return getLyricsSnapshot();
    })();

    _inFlightLoad = { trackId: targetId, promise };
    return promise;
  }

  function setAutoSync(enabled) {
    lyricsState.autoSync = Boolean(enabled);
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(PREF_AUTO_SYNC, String(lyricsState.autoSync)); } catch (_) {}
    }
    if (lyricsState.isOpen) {
      updateToolbarUI();
      if (!lyricsState.autoSync) hideResyncPill();
    }
    emitLyricsUpdated();
  }

  function setAutoPacing(enabled) {
    lyricsState.autoPacing = Boolean(enabled);
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(PREF_AUTO_PACING, String(lyricsState.autoPacing)); } catch (_) {}
    }
    const track = getCurrentTrack();
    if (lyricsState.plainText && !lyricsState.isTrueLrc) {
      applyLyricsDataToView(
        {
          format: 'plain',
          plainText: lyricsState.plainText,
          source: lyricsState.source,
          isPinned: lyricsState.isPinned,
          candidateId: lyricsState.activeCandidateId
        },
        track,
        { preserveCandidates: true }
      );
    } else {
      if (lyricsState.isOpen) updateToolbarUI();
      emitLyricsUpdated();
    }
  }

  function adjustOffset(deltaSec) {
    const track = getCurrentTrack();
    const curId = track?.id || lyricsState.currentTrackId;
    saveTrackOffset(curId, (Number(lyricsState.offsetSec) || 0) + (Number(deltaSec) || 0));
    const p = getPlayer();
    if (p && lyricsState.isOpen) syncLyricsToTime(p.currentTime);
    emitLyricsUpdated();
  }

  function setFontScale(scale) {
    const next = Math.max(0.85, Math.min(1.35, Math.round((Number(scale) || 1) * 100) / 100));
    lyricsState.fontScale = next;
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(PREF_FONT_SCALE, String(next)); } catch (_) {}
    }
    applyFontScale();
    emitLyricsUpdated();
  }

  async function selectCandidate(candidate, track) {
    const targetTrack = track || getCurrentTrack();
    if (!candidate || !targetTrack) return null;
    const resolved = await resolveCandidate(candidate);
    if (!resolved) return null;
    const pinnedData = { ...resolved, isPinned: true, candidateId: candidate.id };
    writeCachedLyrics(targetTrack, pinnedData);
    lyricsState.currentTrackId = targetTrack.id || targetTrack.title || 'unknown';
    applyLyricsDataToView(pinnedData, targetTrack, { preserveCandidates: true });
    return pinnedData;
  }

  async function resetPinnedLyrics(track) {
    const targetTrack = track || getCurrentTrack();
    if (!targetTrack) return getLyricsSnapshot();
    clearCachedLyrics(targetTrack);
    if (lyricsState.isOpen) {
      await openLyricsOverlay({ bypassCache: true });
      return getLyricsSnapshot();
    }
    return ensureLyricsForTrack(targetTrack, { bypassCache: true });
  }

  /**
   * Updates which lyric line is active based on current audio time + user offset.
   * Respects autoSync toggle and temporary pause when user scrolls manually.
   */
  function syncLyricsToTime(currentTime) {
    if (!lyricsState.lrcLines || !lyricsState.lrcLines.length) return;
    const activeIdx = computeActiveLineIndex(currentTime);

    if (activeIdx === lyricsState.lastActiveIdx) {
      return;
    }

    lyricsState.lastActiveIdx = activeIdx;

    const { content } = getElements();
    if (!content) return;
    const linEls = content.children;
    if (!linEls || !linEls.length) return;

    for (let i = 0; i < linEls.length; i++) {
      const el = linEls[i];
      if (!el || !el.classList) continue;
      if (i === activeIdx) {
        el.classList.add('active');
        el.classList.remove('past', 'upcoming');
      } else if (activeIdx >= 0 && i < activeIdx) {
        el.classList.add('past');
        el.classList.remove('active', 'upcoming');
      } else {
        el.classList.add('upcoming');
        el.classList.remove('active', 'past');
      }
    }

    if (activeIdx >= 0 && activeIdx < linEls.length) {
      const activeEl = linEls[activeIdx];

      const pauseActive = Date.now() < lyricsState.userScrollPausedUntil;
      if (lyricsState.autoSync && !pauseActive) {
        const containerHeight = content.clientHeight;
        const targetScrollTop = activeEl.offsetTop - (containerHeight / 2) + (activeEl.clientHeight / 2);
        content.scrollTo({
          top: Math.max(0, targetScrollTop),
          behavior: 'smooth'
        });
      }
    }
  }

  // ── Candidate Picker Drawer ───────────────────────────────────────────────
  function renderCandidatesList(loading = false) {
    const { candidatesList } = getElements();
    if (!candidatesList) return;

    if (loading) {
      candidatesList.innerHTML = `<div class="lyrics-candidates-empty"><div class="spinner small"></div><span>Ищем варианты текста...</span></div>`;
      return;
    }

    const list = lyricsState.candidates || [];
    if (!list.length) {
      candidatesList.innerHTML = `<div class="lyrics-candidates-empty">Варианты не найдены. Попробуйте изменить запрос выше или запустите AI GigaAM.</div>`;
      return;
    }

    candidatesList.innerHTML = list.map((cand, idx) => {
      const isSelected = Boolean(lyricsState.activeCandidateId && cand.id === lyricsState.activeCandidateId);
      const dur = _formatDuration(cand.duration);
      const sourceLabel = cand.hasSynced ? 'LRC · Синхрон' : _escapeHTML(cand.source || 'Текст');
      return `
        <button type="button" class="lyrics-candidate-card ${isSelected ? 'is-selected' : ''}" data-cand-index="${idx}">
          <div class="lyrics-cand-top">
            <span class="lyrics-cand-badge ${cand.hasSynced ? 'is-lrc' : ''}">${sourceLabel}</span>
            ${dur ? `<span class="lyrics-cand-dur">${dur}</span>` : ''}
          </div>
          <div class="lyrics-cand-title">${_escapeHTML(cand.title || 'Без названия')}</div>
          <div class="lyrics-cand-artist">${_escapeHTML(cand.artist || '')}${cand.album ? ` · ${_escapeHTML(cand.album)}` : ''}</div>
          ${isSelected ? '<span class="lyrics-cand-check">Выбран</span>' : ''}
        </button>
      `;
    }).join('');

    candidatesList.querySelectorAll('.lyrics-candidate-card').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.candIndex, 10);
        const cand = list[idx];
        const track = getCurrentTrack();
        if (!cand || !track) return;

        btn.classList.add('is-loading');
        try {
          const resolved = await resolveCandidate(cand);
          if (!resolved) {
            const toast = window.showToastNotification;
            if (typeof toast === 'function') toast('Не удалось загрузить этот вариант текста', 'warning', 'Текст песни');
            return;
          }
          const pinnedData = { ...resolved, isPinned: true, candidateId: cand.id };
          writeCachedLyrics(track, pinnedData);
          applyLyricsDataToView(pinnedData, track, { preserveCandidates: true });
          togglePickerDrawer(false);
        } finally {
          btn.classList.remove('is-loading');
        }
      });
    });
  }

  async function togglePickerDrawer(forceState) {
    const { pickerDrawer, pickerToggleBtn, manualQueryInput, aiPanel, aiBtn } = getElements();
    const next = typeof forceState === 'boolean' ? forceState : !lyricsState.isPickerOpen;
    lyricsState.isPickerOpen = next;
    if (pickerDrawer) pickerDrawer.classList.toggle('hidden', !next);
    if (pickerToggleBtn) {
      pickerToggleBtn.classList.toggle('is-active', next);
      pickerToggleBtn.setAttribute('aria-expanded', String(next));
    }
    if (next && lyricsState.isAiPanelOpen) {
      lyricsState.isAiPanelOpen = false;
      if (aiPanel) aiPanel.classList.add('hidden');
      if (aiBtn) {
        aiBtn.classList.remove('is-active');
        aiBtn.setAttribute('aria-expanded', 'false');
      }
    }

    if (next) {
      const track = getCurrentTrack();
      if (manualQueryInput && track && !manualQueryInput.value.trim()) {
        const terms = cleanLyricsQuery(track.title, track.artist);
        manualQueryInput.value = terms.directQuery || track.title || '';
      }
      if (!lyricsState.candidates.length && track) {
        renderCandidatesList(true);
        lyricsState.candidates = await searchCandidates(track);
        renderCandidatesList(false);
      } else {
        renderCandidatesList(false);
      }
    }
  }

  // ── Local AI Panel (GigaAM v3 E2E CTC INT8 ONNX) ──────────────────────────
  function renderAiPanelBody(extra = {}) {
    const { aiPanelBody } = getElements();
    if (!aiPanelBody) return;

    const status = lyricsState.aiStatus || { installed: false, downloading: false, modelName: 'GigaAM v3 E2E CTC (RU)' };
    const isDesktop = Boolean(typeof window !== 'undefined' && window.electronAPI && window.electronAPI.aiAsrStatus);

    if (!isDesktop) {
      aiPanelBody.innerHTML = `
        <div class="lyrics-ai-card">
          <div class="lyrics-ai-info">
            <div class="lyrics-ai-title">Локальная нейросеть GigaAM v3</div>
            <div class="lyrics-ai-desc">Доступна в десктоп-версии GlassPlayer для Windows. Распознаёт русский вокал полностью офлайн с таймкодами LRC.</div>
          </div>
        </div>
      `;
      return;
    }

    if (extra.downloading) {
      const pct = Math.max(0, Math.min(100, extra.percent || 0));
      const dlMb = ((extra.downloadedBytes || 0) / (1024 * 1024)).toFixed(1);
      const totMb = ((extra.totalBytes || 237 * 1024 * 1024) / (1024 * 1024)).toFixed(0);
      aiPanelBody.innerHTML = `
        <div class="lyrics-ai-card">
          <div class="lyrics-ai-info">
            <div class="lyrics-ai-title">Загрузка GigaAM v3 E2E CTC...</div>
            <div class="lyrics-ai-desc">${_escapeHTML(extra.currentFile || 'Подготовка файлов')} · ${dlMb} / ${totMb} МБ (${pct}%)</div>
            <div class="lyrics-ai-progress"><span style="width: ${pct}%;"></span></div>
          </div>
          <div class="lyrics-ai-actions">
            <button id="lyrics-ai-cancel-dl-btn" class="lyrics-action-btn subtle" type="button">Отмена</button>
          </div>
        </div>
      `;
      document.getElementById('lyrics-ai-cancel-dl-btn')?.addEventListener('click', async () => {
        await window.GP?.AiAsr?.cancelDownload?.();
        lyricsState.aiStatus = await window.GP?.AiAsr?.getStatus?.();
        renderAiPanelBody();
      });
      return;
    }

    if (extra.transcribing) {
      const pct = Math.max(0, Math.min(100, extra.percent || 0));
      aiPanelBody.innerHTML = `
        <div class="lyrics-ai-card">
          <div class="lyrics-ai-info">
            <div class="lyrics-ai-title">Локальное распознавание вокала</div>
            <div class="lyrics-ai-desc">${_escapeHTML(extra.stage || 'Обработка...')} (${pct}%)</div>
            <div class="lyrics-ai-progress"><span style="width: ${pct}%;"></span></div>
          </div>
          <div class="lyrics-ai-actions">
            <button id="lyrics-ai-cancel-run-btn" class="lyrics-action-btn subtle" type="button">Остановить</button>
          </div>
        </div>
      `;
      document.getElementById('lyrics-ai-cancel-run-btn')?.addEventListener('click', () => {
        window.GP?.AiAsr?.cancelTranscription?.();
        lyricsState.isAiTranscribing = false;
        renderAiPanelBody();
      });
      return;
    }

    if (status.installed) {
      const sizeMb = ((status.totalSizeBytes || 0) / (1024 * 1024)).toFixed(0);
      aiPanelBody.innerHTML = `
        <div class="lyrics-ai-card">
          <div class="lyrics-ai-info">
            <div class="lyrics-ai-title">GigaAM v3 E2E CTC установлен <span class="lyrics-ai-chip">Офлайн · ${sizeMb || '238'} МБ</span></div>
            <div class="lyrics-ai-desc">Локальная модель Сбера для русского языка. Создаёт синхронизированный текст (LRC) прямо на вашем ПК без отправки аудио в сеть.</div>
          </div>
          <div class="lyrics-ai-actions">
            <button id="lyrics-ai-run-btn" class="lyrics-action-btn primary" type="button">Распознать трек</button>
            <button id="lyrics-ai-delete-btn" class="lyrics-action-btn subtle" type="button">Удалить модель</button>
          </div>
        </div>
      `;
      document.getElementById('lyrics-ai-run-btn')?.addEventListener('click', () => runAiTranscription());
      document.getElementById('lyrics-ai-delete-btn')?.addEventListener('click', async () => {
        await window.GP?.AiAsr?.deleteModel?.();
        lyricsState.aiStatus = await window.GP?.AiAsr?.getStatus?.();
        renderAiPanelBody();
      });
      return;
    }

    aiPanelBody.innerHTML = `
      <div class="lyrics-ai-card">
        <div class="lyrics-ai-info">
          <div class="lyrics-ai-title">Локальное распознавание текста (GigaAM v3) <span class="lyrics-ai-chip">~238 МБ</span></div>
          <div class="lyrics-ai-desc">Если текста нет в Genius и LRCLIB (редкие SoundCloud-треки и ремиксы), плеер может распознать вокал прямо на вашем ПК с таймкодами. Модель скачивается один раз.</div>
        </div>
        <div class="lyrics-ai-actions">
          <button id="lyrics-ai-download-btn" class="lyrics-action-btn primary" type="button">Скачать и распознать</button>
        </div>
      </div>
    `;
    document.getElementById('lyrics-ai-download-btn')?.addEventListener('click', async () => {
      await downloadAndRunAi();
    });
  }

  async function downloadAndRunAi() {
    if (!window.GP?.AiAsr) return;
    if (!aiProgressUnsub) {
      aiProgressUnsub = window.GP.AiAsr.onDownloadProgress((p) => {
        if (!p.done) renderAiPanelBody({ downloading: true, ...p });
      });
    }
    renderAiPanelBody({ downloading: true, percent: 1, currentFile: 'Подключение к Hugging Face...' });
    const res = await window.GP.AiAsr.downloadModel();
    lyricsState.aiStatus = await window.GP.AiAsr.getStatus();
    if (res && res.ok) {
      await runAiTranscription();
    } else {
      renderAiPanelBody();
      if (res?.error && !res.cancelled && typeof window.showToastNotification === 'function') {
        window.showToastNotification(res.error, 'error', 'GigaAM v3 AI');
      }
    }
  }

  async function runAiTranscription() {
    const track = getCurrentTrack();
    if (!track || !window.GP?.AiAsr) return;
    lyricsState.isAiTranscribing = true;
    renderAiPanelBody({ transcribing: true, percent: 2, stage: 'Инициализация...' });
    try {
      const result = await window.GP.AiAsr.transcribeTrack(track, {
        onProgress: (p) => {
          renderAiPanelBody({ transcribing: true, percent: p.percent, stage: p.stage });
        }
      });
      lyricsState.isAiTranscribing = false;
      const saved = { ...result, isPinned: true };
      writeCachedLyrics(track, saved);
      applyLyricsDataToView(saved, track, { preserveCandidates: true });
      toggleAiPanel(false);
      if (typeof window.showToastNotification === 'function') {
        window.showToastNotification('Текст успешно распознан с таймкодами', 'success', 'GigaAM v3 AI');
      }
    } catch (err) {
      lyricsState.isAiTranscribing = false;
      renderAiPanelBody();
      if (err.message !== 'CANCELLED' && typeof window.showToastNotification === 'function') {
        window.showToastNotification(err.message, 'error', 'GigaAM v3 AI');
      }
    }
  }

  async function toggleAiPanel(forceState) {
    const { aiPanel, aiBtn, pickerDrawer, pickerToggleBtn } = getElements();
    const next = typeof forceState === 'boolean' ? forceState : !lyricsState.isAiPanelOpen;
    lyricsState.isAiPanelOpen = next;
    if (aiPanel) aiPanel.classList.toggle('hidden', !next);
    if (aiBtn) {
      aiBtn.classList.toggle('is-active', next);
      aiBtn.setAttribute('aria-expanded', String(next));
    }
    if (next && lyricsState.isPickerOpen) {
      lyricsState.isPickerOpen = false;
      if (pickerDrawer) pickerDrawer.classList.add('hidden');
      if (pickerToggleBtn) {
        pickerToggleBtn.classList.remove('is-active');
        pickerToggleBtn.setAttribute('aria-expanded', 'false');
      }
    }
    if (next) {
      if (window.GP?.AiAsr?.getStatus) {
        lyricsState.aiStatus = await window.GP.AiAsr.getStatus();
      }
      if (!lyricsState.isAiTranscribing) renderAiPanelBody();
    }
  }

  function renderNotFoundState(track) {
    const { content } = getElements();
    if (!content) return;
    content.innerHTML = `
      <div class="lyrics-not-found">
        <div class="lyrics-empty-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="4"></rect>
            <line x1="7.5" y1="9.5" x2="16.5" y2="9.5"></line>
            <line x1="7.5" y1="13" x2="14" y2="13"></line>
            <line x1="7.5" y1="16.5" x2="11" y2="16.5"></line>
          </svg>
        </div>
        <div class="lyrics-empty-title">Текст песни не найден автоматически</div>
        <div class="lyrics-empty-sub">${_escapeHTML(track?.title || '')}${track?.artist ? ` · ${_escapeHTML(track.artist)}` : ''}</div>
        <div class="lyrics-empty-actions">
          <button type="button" id="lyrics-empty-search-btn" class="lyrics-action-btn primary">Найти вручную</button>
          <button type="button" id="lyrics-empty-ai-btn" class="lyrics-action-btn secondary">Распознать (GigaAM v3 AI)</button>
        </div>
      </div>
    `;
    document.getElementById('lyrics-empty-search-btn')?.addEventListener('click', () => togglePickerDrawer(true));
    document.getElementById('lyrics-empty-ai-btn')?.addEventListener('click', () => toggleAiPanel(true));
  }

  /**
   * Opens the lyrics overlay for the currently playing track.
   */
  async function openLyricsOverlay({ bypassCache = false } = {}) {
    loadPrefs();
    const currentTrack = getCurrentTrack();
    const toast = typeof window !== 'undefined' && window.showToastNotification;

    if (!currentTrack) {
      if (typeof toast === 'function') toast('Сейчас ничего не играет');
      return;
    }

    const { overlay, ambientBg, content, titleEl, artistEl, coverEl, sourceBadge, lyricsBtn, manualQueryInput } = getElements();

    const getCoverFn = (typeof window !== 'undefined' && window.getOptimalCoverUrl) || ((t) => t || '');
    const getFallbackCoverFn = (typeof window !== 'undefined' && window.getFallbackCoverUrl) || (() => '');

    const coverUrl = getCoverFn(currentTrack.thumbnail, currentTrack.source);
    const fallbackCoverUrl = getFallbackCoverFn(currentTrack.thumbnail);

    if (coverEl) {
      coverEl.crossOrigin = 'anonymous';
      coverEl.onerror = () => { coverEl.onerror = null; coverEl.src = fallbackCoverUrl; };
      coverEl.src = coverUrl;
    }
    if (ambientBg) {
      ambientBg.style.backgroundImage = `url("${coverUrl}")`;
    }
    if (titleEl) titleEl.textContent = currentTrack.title || 'Без названия';
    if (artistEl) artistEl.textContent = currentTrack.artist || 'Неизвестный исполнитель';
    if (sourceBadge) {
      sourceBadge.classList.add('hidden');
      sourceBadge.textContent = '';
    }
    if (manualQueryInput) {
      const terms = cleanLyricsQuery(currentTrack.title, currentTrack.artist);
      manualQueryInput.value = terms.directQuery || currentTrack.title || '';
    }

    lyricsState.offsetSec = loadTrackOffset(currentTrack.id);
    lyricsState.candidates = [];
    lyricsState.isPinned = false;
    lyricsState.plainText = '';
    lyricsState.isTrueLrc = false;
    applyFontScale();

    if (overlay) {
      overlay.classList.remove('hidden');
      requestAnimationFrame(() => overlay.classList.add('visible'));
    }
    lyricsState.isOpen = true;
    if (lyricsBtn) lyricsBtn.classList.add('active');

    if (content) {
      content.innerHTML = `
        <div class="lyrics-loading">
          <div class="spinner"></div>
          <span>Ищем точный текст в LRCLIB и Genius...</span>
        </div>
      `;
    }

    detachSyncListener();
    lyricsState.lrcLines = [];
    lyricsState.format = null;
    lyricsState.source = '';
    lyricsState.currentTrackId = currentTrack.id;
    lyricsState.lastActiveIdx = -1;
    lyricsState.status = 'loading';
    hideResyncPill();
    updateToolbarUI();
    emitLyricsUpdated();

    try {
      const data = await fetchLyricsMultiSource(currentTrack, { bypassCache });
      if (lyricsState.currentTrackId !== currentTrack.id) return;
      if (data && (data.lyrics || data.plainText)) {
        applyLyricsDataToView(data, currentTrack);
      } else {
        throw new Error('No lyrics data');
      }
    } catch (err) {
      if (lyricsState.currentTrackId !== currentTrack.id) return;
      lyricsState.status = 'not-found';
      renderNotFoundState(currentTrack);
      emitLyricsUpdated();
      console.warn('[Lyrics] Not found:', err.message);
    }
  }

  function closeLyricsOverlay() {
    const { overlay, lyricsBtn } = getElements();
    if (overlay) {
      overlay.classList.remove('visible');
      setTimeout(() => {
        if (!lyricsState.isOpen) overlay.classList.add('hidden');
      }, 320);
    }
    lyricsState.isOpen = false;
    lyricsState.isPickerOpen = false;
    lyricsState.isAiPanelOpen = false;
    const { pickerDrawer, aiPanel, pickerToggleBtn, aiBtn } = getElements();
    if (pickerDrawer) pickerDrawer.classList.add('hidden');
    if (aiPanel) aiPanel.classList.add('hidden');
    if (pickerToggleBtn) pickerToggleBtn.classList.remove('is-active');
    if (aiBtn) aiBtn.classList.remove('is-active');
    if (lyricsBtn) lyricsBtn.classList.remove('active');
    detachSyncListener();
    hideResyncPill();
    lyricsState.lastActiveIdx = -1;
  }

  function initLyricsListeners() {
    if (isListenersInitialized || typeof document === 'undefined') return;
    loadPrefs();

    const {
      lyricsBtn,
      closeBtn,
      pickerToggleBtn,
      manualQueryInput,
      manualSearchBtn,
      resetPinBtn,
      autoSyncBtn,
      offsetMinus,
      offsetPlus,
      pacingToggleBtn,
      aiBtn,
      fontDec,
      fontInc,
      copyBtn,
      resyncPill,
      content
    } = getElements();
    const player = getPlayer();

    const toggleOverlay = () => {
      if (lyricsState.isOpen) closeLyricsOverlay();
      else openLyricsOverlay();
    };

    if (lyricsBtn) lyricsBtn.addEventListener('click', toggleOverlay);
    if (closeBtn) closeBtn.addEventListener('click', closeLyricsOverlay);

    if (pickerToggleBtn) pickerToggleBtn.addEventListener('click', () => togglePickerDrawer());
    if (aiBtn) aiBtn.addEventListener('click', () => toggleAiPanel());

    const runManualSearch = async () => {
      const track = getCurrentTrack();
      const q = (manualQueryInput?.value || '').trim();
      if (!q) return;
      renderCandidatesList(true);
      lyricsState.candidates = await searchCandidates(track, q);
      renderCandidatesList(false);
    };

    if (manualSearchBtn) manualSearchBtn.addEventListener('click', runManualSearch);
    if (manualQueryInput) {
      manualQueryInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runManualSearch();
        }
      });
    }

    if (resetPinBtn) {
      resetPinBtn.addEventListener('click', () => {
        const track = getCurrentTrack();
        if (!track) return;
        clearCachedLyrics(track);
        openLyricsOverlay({ bypassCache: true });
      });
    }

    if (autoSyncBtn) {
      autoSyncBtn.addEventListener('click', () => {
        setAutoSync(!lyricsState.autoSync);
      });
    }

    if (offsetMinus) {
      offsetMinus.addEventListener('click', () => {
        adjustOffset(-0.25);
      });
    }
    if (offsetPlus) {
      offsetPlus.addEventListener('click', () => {
        adjustOffset(0.25);
      });
    }

    if (pacingToggleBtn) {
      pacingToggleBtn.addEventListener('click', () => {
        setAutoPacing(!lyricsState.autoPacing);
      });
    }

    if (fontDec) {
      fontDec.addEventListener('click', () => {
        setFontScale(lyricsState.fontScale - 0.08);
      });
    }
    if (fontInc) {
      fontInc.addEventListener('click', () => {
        setFontScale(lyricsState.fontScale + 0.08);
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const text = lyricsState.plainText || lyricsState.lrcLines.map(l => l.text).join('\n');
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          if (typeof window.showToastNotification === 'function') {
            window.showToastNotification('Текст скопирован в буфер обмена', 'success', 'Текст песни');
          }
        } catch (_) {}
      });
    }

    if (content) {
      const pauseAutoScroll = () => {
        if (lyricsState.format === 'lrc' && lyricsState.autoSync) {
          lyricsState.userScrollPausedUntil = Date.now() + 4500;
          showResyncPill();
        }
      };
      content.addEventListener('wheel', pauseAutoScroll, { passive: true });
      content.addEventListener('touchmove', pauseAutoScroll, { passive: true });
    }

    if (resyncPill) {
      resyncPill.addEventListener('click', () => {
        lyricsState.userScrollPausedUntil = 0;
        hideResyncPill();
        const p = getPlayer();
        if (p) {
          lyricsState.lastActiveIdx = -1;
          syncLyricsToTime(p.currentTime);
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && lyricsState.isOpen) {
        if (lyricsState.isPickerOpen) togglePickerDrawer(false);
        else if (lyricsState.isAiPanelOpen) toggleAiPanel(false);
        else closeLyricsOverlay();
      }
    });

    if (player && typeof player.addEventListener === 'function') {
      player.addEventListener('playing', () => {
        if (lyricsState.isOpen) {
          const track = getCurrentTrack();
          if (track && lyricsState.currentTrackId !== track.id) {
            openLyricsOverlay();
          }
        }
      });
      const recalibrateAutoPacing = () => {
        if (!lyricsState.isTrueLrc && lyricsState.autoPacing && lyricsState.plainText) {
          const realDur = Number(player.duration);
          if (Number.isFinite(realDur) && realDur > 10 && realDur <= 3600) {
            if (Math.abs(realDur - (lyricsState.pacedDurationSec || 0)) > 3) {
              const track = getCurrentTrack();
              applyLyricsDataToView(
                {
                  format: 'plain',
                  plainText: lyricsState.plainText,
                  source: lyricsState.source,
                  isPinned: lyricsState.isPinned,
                  candidateId: lyricsState.activeCandidateId
                },
                track,
                { preserveCandidates: true }
              );
            }
          }
        }
      };
      player.addEventListener('loadedmetadata', recalibrateAutoPacing);
      player.addEventListener('durationchange', recalibrateAutoPacing);
    }

    isListenersInitialized = true;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initLyricsListeners);
    } else {
      initLyricsListeners();
    }
  }

  // --- Namespace & Export ---
  window.GP = window.GP || {};
  window.GP.Lyrics = {
    cleanLyricsQuery,
    extractGeniusLyricsFromHtml,
    isConfidentLrclibMatch,
    resolveTrackDurationSec,
    generateAutoPacedLyrics,
    parsePlainTextLines,
    computeActiveLineIndex,
    getLyricsSnapshot,
    ensureLyricsForTrack,
    fetchLyricsMultiSource,
    loadLyrics: fetchLyricsMultiSource,
    searchCandidates,
    resolveCandidate,
    selectCandidate,
    resetPinnedLyrics,
    setAutoSync,
    setAutoPacing,
    adjustOffset,
    setFontScale,
    renderLRCLines,
    renderPlainLyrics,
    renderLyrics: renderLRCLines,
    syncLyricsToTime,
    syncLyricsWithTime: syncLyricsToTime,
    openLyricsOverlay,
    closeLyricsOverlay,
    togglePickerDrawer,
    toggleAiPanel,
    initLyricsListeners,
    getState: () => lyricsState
  };

  // Backward compatibility global exports
  window.lyricsState = lyricsState;
  window.cleanLyricsQuery = cleanLyricsQuery;
  window.extractGeniusLyricsFromHtml = extractGeniusLyricsFromHtml;
  window.isConfidentLrclibMatch = isConfidentLrclibMatch;
  window.generateAutoPacedLyrics = generateAutoPacedLyrics;
  window.fetchLyricsMultiSource = fetchLyricsMultiSource;
  window.loadLyrics = fetchLyricsMultiSource;
  window.renderLRCLines = renderLRCLines;
  window.renderLyrics = renderLRCLines;
  window.syncLyricsToTime = syncLyricsToTime;
  window.syncLyricsWithTime = syncLyricsToTime;
  window.openLyricsOverlay = openLyricsOverlay;
  window.closeLyricsOverlay = closeLyricsOverlay;
  window.initLyricsListeners = initLyricsListeners;

  Object.defineProperty(window, 'currentLyrics', {
    get: () => lyricsState.lrcLines,
    configurable: true
  });

  Object.defineProperty(window, 'currentLyricIndex', {
    get: () => lyricsState.lastActiveIdx,
    configurable: true
  });

  Object.defineProperty(window, 'isLyricsModalOpen', {
    get: () => lyricsState.isOpen,
    configurable: true
  });

  Object.defineProperty(window, 'isSyncedLyrics', {
    get: () => lyricsState.format === 'lrc',
    configurable: true
  });

})(typeof window !== 'undefined' ? window : global);
