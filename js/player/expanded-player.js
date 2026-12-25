/**
 * GlassPlayer - 2026 Expanded Now Playing & My Wave Fullscreen Stage
 * Namespace: window.GP.ExpandedPlayer
 *
 * Features:
 *  - Mode 'player': Now Playing showcase + tabs (Далее / Похожие / Текст)
 *  - Mode 'wave': Adaptive My Wave 2.0 stage with live audio-reactive harmonic waves,
 *    Vibe & Familiarity tuners, Dislike/Like feedback, and live "В волне" column
 *  - 100% synced with Theme Studio 2.0 tokens (live updates on gp:theme-applied)
 */
(function (root) {
  'use strict';

  const GP = root.GP = root.GP || {};

  let _isOpen = false;
  let _mode = 'player'; // 'player' | 'wave'
  let _activeTab = 'queue'; // 'queue' | 'related' | 'lyrics'
  let _rafId = null;
  let _waveTime = 0;
  let _smoothBass = 0;
  let _smoothMid = 0;
  let _relatedCache = new Map(); // trackId -> { at, tracks }
  let _relatedLoadingId = null;
  let _initialized = false;
  let _accentHexCache = '#ffffff';
  let _isLightTone = false;

  // Inline Lyrics UI state inside Expanded Player side panel
  let _inlineLyricsSettingsOpen = false;
  let _inlineLyricsPickerOpen = false;
  let _inlineLyricsSearchResults = null;
  let _inlineLyricsSearching = false;
  let _inlineLyricsScrollPausedUntil = 0;
  let _inlineLyricsLastActiveIdx = -1;
  let _inlineLyricsRenderKey = '';

  const DEFAULT_COVER = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23222'/><path d='M32 28 L72 50 L32 72 Z' fill='%23555'/></svg>";

  function escapeHTML(str) {
    if (GP.Utils?.escapeHtml) return GP.Utils.escapeHtml(str);
    if (typeof root.escapeHTML === 'function') return root.escapeHTML(str);
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    if (GP.Utils?.formatTime) return GP.Utils.formatTime(s);
    const m = Math.floor(s / 60);
    const rem = Math.floor(s % 60);
    return `${m}:${String(rem).padStart(2, '0')}`;
  }

  function getOptimalCover(rawUrl, source = 'soundcloud') {
    if (GP.Player?.getOptimalCoverUrl) return GP.Player.getOptimalCoverUrl(rawUrl, source);
    if (typeof root.getOptimalCoverUrl === 'function') return root.getOptimalCoverUrl(rawUrl, source);
    return rawUrl || DEFAULT_COVER;
  }

  function getFallbackCover(rawUrl) {
    if (GP.Player?.getFallbackCoverUrl) return GP.Player.getFallbackCoverUrl(rawUrl);
    return DEFAULT_COVER;
  }

  function getPlaylist() {
    if (GP.Player?.getPlaylist) return GP.Player.getPlaylist();
    return Array.isArray(root.playlist) ? root.playlist : [];
  }

  function getCurrentIndex() {
    if (GP.Player?.getCurrentTrackIndex) return GP.Player.getCurrentTrackIndex();
    return typeof root.currentTrackIndex === 'number' ? root.currentTrackIndex : -1;
  }

  function getCurrentTrack() {
    if (GP.Player?.getActivePlayingTrack) {
      return GP.Player.getActivePlayingTrack() || getPlaylist()[getCurrentIndex()] || null;
    }
    return root.activePlayingTrack || getPlaylist()[getCurrentIndex()] || null;
  }

  function isTrackLiked(id) {
    if (root.likedTrackIds && typeof root.likedTrackIds.has === 'function') {
      return root.likedTrackIds.has(id) || root.likedTrackIds.has(String(id));
    }
    if (GP.Views?.Library?.isTrackLiked) return GP.Views.Library.isTrackLiked(id);
    return false;
  }

  function getAudioEl() {
    return root.audioPlayer || (typeof document !== 'undefined' ? document.getElementById('audio-player') : null);
  }

  function refreshThemeCache() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const styles = typeof root.getComputedStyle === 'function' ? root.getComputedStyle(document.documentElement) : null;
    _accentHexCache = (styles && styles.getPropertyValue('--accent-color').trim()) || '#ffffff';
    _isLightTone = document.documentElement.dataset?.themeTone === 'light';
  }

  function getOverlay() {
    return typeof document !== 'undefined' ? document.getElementById('expanded-player-overlay') : null;
  }

  // --- Fluid Audio-Reactive Wave Canvas ---
  function resizeWaveCanvas() {
    const canvas = typeof document !== 'undefined' ? document.getElementById('expanded-wave-canvas') : null;
    if (!canvas) return;
    const dpr = Math.min(2, (typeof root.devicePixelRatio === 'number' && root.devicePixelRatio) || 1);
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
    const w = Math.max(1, Math.round((rect.width || canvas.clientWidth || 640) * dpr));
    const h = Math.max(1, Math.round((rect.height || canvas.clientHeight || 420) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawWaveFrame() {
    if (!_isOpen || (typeof document !== 'undefined' && document.hidden)) {
      stopWaveCanvas();
      return;
    }
    const motionOff = typeof document !== 'undefined' && document.documentElement?.classList?.contains('gp-motion-off');
    const canvas = typeof document !== 'undefined' ? document.getElementById('expanded-wave-canvas') : null;
    if (!canvas) {
      stopWaveCanvas();
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Pull real analyser energy when available
    const analyser = GP.Audio?.getAnalyser?.() || root.analyser;
    const freqData = GP.Audio?.getDataArray?.() || root.dataArray;
    const bufLen = GP.Audio?.getBufferLength?.() || (analyser ? analyser.frequencyBinCount : 0);
    const audioEl = getAudioEl();
    const isPlaying = Boolean(audioEl && !audioEl.paused);

    let bassTarget = 0;
    let midTarget = 0;
    if (analyser && freqData && bufLen > 0 && isPlaying) {
      try {
        analyser.getByteFrequencyData(freqData);
        let bSum = 0;
        let mSum = 0;
        const bEnd = Math.min(bufLen, 10);
        const mEnd = Math.min(bufLen, 42);
        for (let i = 0; i < bEnd; i++) bSum += freqData[i];
        for (let i = bEnd; i < mEnd; i++) mSum += freqData[i];
        bassTarget = bEnd > 0 ? bSum / (bEnd * 255) : 0;
        midTarget = mEnd > bEnd ? mSum / ((mEnd - bEnd) * 255) : 0;
      } catch (_) {}
    }

    // Smoothly blend real audio energy with calm breathing motion when paused or CORS-zeroed
    const fallbackBass = isPlaying ? 0.34 + 0.12 * Math.sin(_waveTime * 1.4) : 0.11;
    const fallbackMid = isPlaying ? 0.24 + 0.08 * Math.cos(_waveTime * 0.9) : 0.08;
    const effBass = bassTarget > 0.02 ? bassTarget : fallbackBass;
    const effMid = midTarget > 0.02 ? midTarget : fallbackMid;

    _smoothBass = _smoothBass * 0.84 + effBass * 0.16;
    _smoothMid = _smoothMid * 0.84 + effMid * 0.16;

    const isWaveMode = _mode === 'wave';
    const baseCenterY = isWaveMode ? h * 0.44 : h * 0.78;
    const layers = isWaveMode ? 3 : 2;
    const accent = _accentHexCache || '#ffffff';

    for (let l = 0; l < layers; l++) {
      const layerFactor = 1 - l * 0.22;
      const amp = (isWaveMode ? h * 0.095 : h * 0.045) * (0.45 + _smoothBass * 1.25 + _smoothMid * 0.45) * layerFactor;
      const phase = _waveTime * (0.85 + l * 0.28) + l * 1.7;
      const freq = 0.0055 + l * 0.0014;
      const yOffset = (l - 1) * (isWaveMode ? h * 0.032 : h * 0.018);

      ctx.beginPath();
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const x = (w / steps) * i;
        const env = Math.sin((i / steps) * Math.PI); // Soft fade at left/right edges
        const y = baseCenterY + yOffset +
          (Math.sin(x * freq + phase) * 0.65 + Math.sin(x * freq * 2.1 - phase * 0.7) * 0.35) * amp * env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = accent;
      ctx.globalAlpha = (_isLightTone ? 0.26 : 0.38) * layerFactor;
      ctx.lineWidth = (isWaveMode ? 2.4 : 1.7) * layerFactor * (w / 760 > 1 ? 1.25 : 1);
      ctx.stroke();

      if (l === 0 && isWaveMode) {
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, baseCenterY - amp, 0, h);
        grad.addColorStop(0, accent);
        grad.addColorStop(0.55, 'transparent');
        ctx.fillStyle = grad;
        ctx.globalAlpha = _isLightTone ? 0.06 : 0.1;
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    if (!motionOff) {
      _waveTime += isPlaying ? 0.036 : 0.012;
      _rafId = requestAnimationFrame(drawWaveFrame);
    }
  }

  function startWaveCanvas() {
    refreshThemeCache();
    resizeWaveCanvas();
    if (_rafId) cancelAnimationFrame(_rafId);
    if (typeof requestAnimationFrame === 'function') {
      _rafId = requestAnimationFrame(drawWaveFrame);
    }
  }

  function stopWaveCanvas() {
    if (_rafId) {
      cancelAnimationFrame(_rafId);
      _rafId = null;
    }
  }

  // --- UI Sync Helpers ---
  function syncHeaderAndModeUI() {
    const overlay = getOverlay();
    if (!overlay) return;
    overlay.dataset.mode = _mode;
    overlay.querySelectorAll('.expanded-mode-btn').forEach(btn => {
      const isActive = btn.dataset.expandedMode === _mode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    // Update tuner pills in Wave mode
    const waveSettings = GP.Wave?.getSettings?.() || { vibe: 'mix', familiarity: 'balanced' };
    overlay.querySelectorAll('.wave-vibe-pill').forEach(btn => {
      const active = btn.dataset.vibe === waveSettings.vibe;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    overlay.querySelectorAll('.wave-fam-pill').forEach(btn => {
      const active = btn.dataset.fam === waveSettings.familiarity;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Update tab switcher visibility (Player mode shows 3 tabs, Wave mode shows "В волне")
    const waveHead = document.getElementById('expanded-wave-head');
    const playerTabs = document.getElementById('expanded-player-tabs');
    const footerEl = document.getElementById('expanded-panel-footer');
    if (waveHead) waveHead.classList.toggle('hidden', _mode !== 'wave');
    if (playerTabs) playerTabs.classList.toggle('hidden', _mode !== 'player');
    if (footerEl) footerEl.classList.toggle('hidden', _mode !== 'wave');

    overlay.querySelectorAll('.expanded-tab-btn').forEach(btn => {
      const active = btn.dataset.tab === _activeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function syncTrackMetaUI() {
    const overlay = getOverlay();
    if (!overlay) return;
    const track = getCurrentTrack();
    const coverImg = document.getElementById('expanded-cover-img');
    const coverWrap = document.getElementById('expanded-cover-wrap');
    const ambientBg = document.getElementById('expanded-ambient-bg');
    const titleEl = document.getElementById('expanded-title');
    const artistBtn = document.getElementById('expanded-artist-btn');
    const reasonText = document.getElementById('expanded-reason-text');

    if (!track) {
      if (titleEl) titleEl.textContent = 'Ничего не играет';
      if (artistBtn) artistBtn.textContent = 'Выберите трек или запустите волну';
      if (coverImg) coverImg.src = DEFAULT_COVER;
      if (ambientBg) ambientBg.style.backgroundImage = 'none';
      if (reasonText) reasonText.textContent = _mode === 'wave' ? 'Подбираем поток...' : 'Очередь пуста';
      return;
    }

    const coverUrl = getOptimalCover(track.thumbnail, track.source);
    const fallbackUrl = getFallbackCover(track.thumbnail);
    if (coverImg) {
      coverImg.onerror = () => { coverImg.onerror = null; coverImg.src = fallbackUrl; };
      coverImg.src = coverUrl;
    }
    if (ambientBg && coverUrl && !coverUrl.startsWith('data:image/svg')) {
      ambientBg.style.backgroundImage = `url("${coverUrl}")`;
    }
    if (titleEl) titleEl.textContent = track.title || 'Unknown Track';
    if (artistBtn) artistBtn.textContent = track.artist || 'Unknown Artist';

    if (reasonText) {
      if (_mode === 'wave' && GP.Wave?.isActive?.()) {
        const vibeDef = GP.Wave.getVibeDef(GP.Wave.getSettings().vibe);
        reasonText.textContent = track._waveReason || `Моя волна • ${vibeDef.label}`;
      } else {
        const pl = getPlaylist();
        const idx = getCurrentIndex();
        const posText = pl.length > 0 && idx >= 0 ? `Трек ${idx + 1} из ${pl.length}` : 'Воспроизведение';
        reasonText.textContent = `${(track.source || 'soundcloud').toUpperCase()} • ${posText}`;
      }
    }

    // Play/pause & active states
    const audioEl = getAudioEl();
    const isPlaying = Boolean(audioEl && !audioEl.paused);
    const playIcon = document.getElementById('expanded-play-icon');
    const pauseIcon = document.getElementById('expanded-pause-icon');
    if (playIcon) playIcon.classList.toggle('hidden', isPlaying);
    if (pauseIcon) pauseIcon.classList.toggle('hidden', !isPlaying);
    if (coverWrap) coverWrap.classList.toggle('is-playing', isPlaying);

    const likeBtn = document.getElementById('expanded-like-btn');
    if (likeBtn) {
      const liked = isTrackLiked(track.id);
      likeBtn.classList.toggle('liked', liked);
      likeBtn.setAttribute('aria-pressed', String(liked));
      const svg = likeBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', liked ? 'currentColor' : 'none');
    }

    const shuffleBtn = document.getElementById('expanded-shuffle-btn');
    const repeatBtn = document.getElementById('expanded-repeat-btn');
    const repeatModeVal = GP.Player?.getRepeatMode?.() || (GP.Player?.getIsRepeat?.() ? 'one' : 'off');
    if (shuffleBtn) shuffleBtn.classList.toggle('active', Boolean(GP.Player?.getIsShuffle?.()));
    if (repeatBtn) {
      repeatBtn.classList.toggle('active', repeatModeVal !== 'off');
      if (repeatBtn.dataset) repeatBtn.dataset.repeatMode = repeatModeVal;
      repeatBtn.title = repeatModeVal === 'one' ? 'Повтор трека' : (repeatModeVal === 'all' ? 'Повтор очереди' : 'Повтор выключен');
    }

    // Show track duration metadata immediately before audio metadata finishes buffering
    const totEl = document.getElementById('expanded-total-time');
    if (totEl && (!audioEl?.duration || isNaN(audioEl.duration)) && track.duration) {
      totEl.textContent = typeof track.duration === 'number' ? formatTime(track.duration) : String(track.duration);
    }
  }

  function syncProgressUI(current, duration, pct) {
    const slider = document.getElementById('expanded-progress-slider');
    const curEl = document.getElementById('expanded-current-time');
    const totEl = document.getElementById('expanded-total-time');
    if (curEl) curEl.textContent = formatTime(current);
    if (totEl && duration > 0) totEl.textContent = formatTime(duration);
    if (slider) {
      const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
      slider.value = clamped;
      slider.style.setProperty('--range-progress', `${clamped}%`);
    }
  }

  function renderQueueRow(track, { isCurrent = false, indexInPlaylist = -1, waveMode = false, relatedMode = false } = {}) {
    const cover = getOptimalCover(track.thumbnail, track.source);
    const fallback = getFallbackCover(track.thumbnail);
    const reasonHtml = (waveMode && track._waveReason)
      ? `<span class="expanded-queue-reason">${escapeHTML(track._waveReason)}</span>`
      : '';

    let actionsHtml = `<span class="expanded-queue-dur">${escapeHTML(track.duration || '')}</span>`;
    if (waveMode && !isCurrent) {
      actionsHtml = `
        <span class="expanded-queue-dur">${escapeHTML(track.duration || '')}</span>
        <button type="button" class="expanded-row-btn danger" data-action="dismiss-wave" data-track-id="${escapeHTML(track.id)}" title="Убрать из волны" aria-label="Убрать из волны">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
      `;
    } else if (relatedMode) {
      actionsHtml = `
        <span class="expanded-queue-dur">${escapeHTML(track.duration || '')}</span>
        <button type="button" class="expanded-row-btn" data-action="queue-next" data-track-id="${escapeHTML(track.id)}" title="Играть следующим" aria-label="Добавить следующим в очередь">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
      `;
    } else if (!isCurrent && indexInPlaylist > getCurrentIndex()) {
      actionsHtml = `
        <span class="expanded-queue-dur">${escapeHTML(track.duration || '')}</span>
        <button type="button" class="expanded-row-btn" data-action="move-next" data-pl-index="${indexInPlaylist}" title="Играть следующим" aria-label="Поставить следующим">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 11 12 6 7 11"/><line x1="12" y1="6" x2="12" y2="18"/></svg>
        </button>
        <button type="button" class="expanded-row-btn danger" data-action="remove-queue" data-pl-index="${indexInPlaylist}" title="Убрать из очереди" aria-label="Убрать из очереди">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
      `;
    }

    return `
      <div class="expanded-queue-item${isCurrent ? ' is-current' : ''}" role="button" tabindex="0"
        data-track-id="${escapeHTML(track.id)}"
        data-pl-index="${indexInPlaylist}"
        data-row-mode="${waveMode ? 'wave' : relatedMode ? 'related' : 'queue'}">
        <img class="expanded-queue-cover" src="${escapeHTML(cover)}" alt="" loading="lazy"
          onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${escapeHTML(fallback)}';}">
        <div class="expanded-queue-info">
          <span class="expanded-queue-title">${escapeHTML(track.title || 'Unknown Track')}</span>
          <span class="expanded-queue-sub">${escapeHTML(track.artist || 'Unknown Artist')}</span>
          ${reasonHtml}
        </div>
        <div class="expanded-queue-right">${actionsHtml}</div>
      </div>
    `;
  }

  function renderSidePanel() {
    const listEl = document.getElementById('expanded-panel-list');
    if (!listEl) return;

    if (_mode === 'wave') {
      const wave = GP.Wave;
      const vibeLabel = wave?.getVibeDef?.(wave.getSettings().vibe)?.label || 'Мой микс';
      const subEl = document.getElementById('expanded-wave-heading-sub');
      const footStatus = document.getElementById('expanded-wave-status');
      const refreshBtn = document.getElementById('expanded-wave-refresh-btn');
      const isFetching = Boolean(wave?.isFetching?.());
      if (subEl) subEl.textContent = `${vibeLabel} • подстраивается под лайки и пропуски`;
      if (footStatus) footStatus.textContent = isFetching ? 'Подбираем следующие треки...' : 'Бесконечный поток • автообновление';
      if (refreshBtn) refreshBtn.classList.toggle('is-spinning', isFetching);

      const upcoming = wave?.getUpcomingTracks ? wave.getUpcomingTracks(8) : [];
      if (isFetching && upcoming.length === 0) {
        listEl.innerHTML = Array.from({ length: 6 }).map(() => '<div class="expanded-skeleton-row"></div>').join('');
        return;
      }
      if (upcoming.length === 0) {
        listEl.innerHTML = `
          <div class="expanded-panel-empty">
            <span>Нажмите, чтобы запустить персональный поток на основе ваших вкусов и похожих треков.</span>
            <button type="button" class="expanded-cta-btn" id="expanded-start-wave-cta">Запустить волну</button>
          </div>
        `;
        listEl.querySelector('#expanded-start-wave-cta')?.addEventListener('click', () => {
          GP.Wave?.startWave?.({ openOverlay: false });
        });
        return;
      }
      listEl.innerHTML = upcoming.map(t => renderQueueRow(t, { waveMode: true })).join('');
      bindPanelRowActions(listEl, upcoming);
      return;
    }

    // Player Mode tabs
    if (_activeTab === 'queue') {
      const pl = getPlaylist();
      const idx = getCurrentIndex();
      const cur = pl[idx] || getCurrentTrack();
      let html = '';
      if (cur) {
        html += `<div class="expanded-section-label">Сейчас играет</div>`;
        html += renderQueueRow(cur, { isCurrent: true, indexInPlaylist: idx });
      }
      const nextSlice = idx >= 0 ? pl.slice(idx + 1, idx + 41) : pl.slice(0, 40);
      if (nextSlice.length > 0) {
        html += `<div class="expanded-section-label expanded-queue-head-row" style="margin-top:6px;"><span>Далее в очереди (${pl.length - Math.max(0, idx + 1)})</span><button type="button" class="expanded-clear-queue-btn" id="expanded-clear-queue-btn">Очистить</button></div>`;
        nextSlice.forEach((track, rel) => {
          const absIdx = (idx >= 0 ? idx + 1 : 0) + rel;
          html += renderQueueRow(track, { indexInPlaylist: absIdx });
        });
      } else {
        html += `
          <div class="expanded-panel-empty">
            <span>Очередь подошла к концу.</span>
            <button type="button" class="expanded-cta-btn" id="expanded-continue-wave-cta">Продолжить Моей волной</button>
          </div>
        `;
      }
      listEl.innerHTML = html;
      listEl.querySelector('#expanded-clear-queue-btn')?.addEventListener('click', () => {
        GP.Player?.clearUpcomingQueue?.();
        renderSidePanel();
      });
      listEl.querySelector('#expanded-continue-wave-cta')?.addEventListener('click', () => {
        switchMode('wave');
        GP.Wave?.startWave?.({ openOverlay: false, seedTrack: cur || null });
      });
      bindPanelRowActions(listEl, pl);
      return;
    }

    if (_activeTab === 'related') {
      const cur = getCurrentTrack();
      if (!cur || !cur.id) {
        listEl.innerHTML = '<div class="expanded-panel-empty"><span>Включите трек, чтобы увидеть похожие композиции.</span></div>';
        return;
      }
      const cached = _relatedCache.get(String(cur.id));
      if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
        if (cached.tracks.length === 0) {
          listEl.innerHTML = '<div class="expanded-panel-empty"><span>Похожих треков для этой записи пока не найдено.</span></div>';
        } else {
          listEl.innerHTML = `<div class="expanded-section-label">Похоже на «${escapeHTML(cur.title)}»</div>` +
            cached.tracks.map(t => renderQueueRow(t, { relatedMode: true })).join('');
          bindPanelRowActions(listEl, cached.tracks);
        }
        return;
      }
      listEl.innerHTML = Array.from({ length: 5 }).map(() => '<div class="expanded-skeleton-row"></div>').join('');
      loadRelatedForCurrentTrack(cur);
      return;
    }

    if (_activeTab === 'lyrics') {
      renderInlineLyricsPanel(listEl);
      return;
    }
  }

  function getLyricsSnapshotSafe() {
    if (GP.Lyrics?.getLyricsSnapshot) return GP.Lyrics.getLyricsSnapshot();
    const st = root.lyricsState || {};
    return {
      trackId: st.currentTrackId || null,
      status: st.status || (st.lrcLines?.length || st.plainText ? 'ready' : 'idle'),
      format: st.format || null,
      source: st.source || '',
      isTrueLrc: Boolean(st.isTrueLrc),
      isPinned: Boolean(st.isPinned),
      lrcLines: st.lrcLines || st.lines || [],
      plainText: st.plainText || '',
      plainLines: GP.Lyrics?.parsePlainTextLines ? GP.Lyrics.parsePlainTextLines(st.plainText || '') : [],
      activeIndex: typeof st.lastActiveIdx === 'number' ? st.lastActiveIdx : (typeof st.activeIndex === 'number' ? st.activeIndex : -1),
      autoSync: st.autoSync !== false,
      autoPacing: Boolean(st.autoPacing),
      offsetSec: Number(st.offsetSec) || 0,
      fontScale: Number(st.fontScale) || 1,
      candidates: st.candidates || [],
      activeCandidateId: st.activeCandidateId || null
    };
  }

  function openFullscreenLyrics(openAi = false) {
    close();
    if (typeof root.openLyricsOverlay === 'function') root.openLyricsOverlay();
    else GP.Lyrics?.openLyricsOverlay?.();
    if (openAi) {
      setTimeout(() => GP.Lyrics?.toggleAiPanel?.(true), 180);
    }
  }

  function formatOffsetLabel(offset) {
    const val = Number(offset) || 0;
    const sign = val > 0 ? '+' : '';
    const txt = Number.isInteger(val) ? val.toFixed(1) : val.toFixed(2).replace(/0$/, '');
    return `${sign}${txt}с`;
  }

  function syncInlineLyricsActiveLine(currentTimeSec, { forceScroll = false } = {}) {
    const scrollEl = document.getElementById('expanded-lyrics-scroll');
    if (!scrollEl) return;
    const snap = getLyricsSnapshotSafe();
    if (snap.format !== 'lrc' || !snap.lrcLines.length) return;

    const audioEl = getAudioEl();
    const curSec = Number.isFinite(Number(currentTimeSec)) ? Number(currentTimeSec) : (audioEl?.currentTime || 0);
    const activeIdx = GP.Lyrics?.computeActiveLineIndex
      ? GP.Lyrics.computeActiveLineIndex(curSec)
      : (() => {
          const adj = curSec - (snap.offsetSec || 0);
          let idx = -1;
          for (let i = 0; i < snap.lrcLines.length; i++) {
            if (snap.lrcLines[i].time <= adj) idx = i;
            else break;
          }
          return idx;
        })();

    if (!forceScroll && activeIdx === _inlineLyricsLastActiveIdx) return;
    _inlineLyricsLastActiveIdx = activeIdx;

    const lineEls = scrollEl.querySelectorAll('.expanded-mini-lyrics-line');
    lineEls.forEach((el) => {
      const i = parseInt(el.dataset.lyricIdx, 10);
      el.classList.toggle('is-active', i === activeIdx);
      el.classList.toggle('is-past', activeIdx >= 0 && i < activeIdx);
      el.classList.toggle('is-upcoming', activeIdx < 0 || i > activeIdx);
    });

    const activeEl = activeIdx >= 0 ? scrollEl.querySelector(`.expanded-mini-lyrics-line[data-lyric-idx="${activeIdx}"]`) : null;
    const pauseActive = !forceScroll && Date.now() < _inlineLyricsScrollPausedUntil;
    if (activeEl && snap.autoSync && !pauseActive) {
      const motionOff = document.documentElement?.classList?.contains('gp-motion-off');
      const targetTop = activeEl.offsetTop - (scrollEl.clientHeight / 2) + (activeEl.clientHeight / 2);
      scrollEl.scrollTo({
        top: Math.max(0, targetTop),
        behavior: motionOff ? 'auto' : 'smooth'
      });
    }
  }

  function renderInlineLyricsPanel(listEl) {
    const cur = getCurrentTrack();
    if (!cur) {
      listEl.innerHTML = '<div class="expanded-panel-empty"><span>Включите трек, чтобы увидеть текст песни.</span></div>';
      return;
    }

    const curId = cur.id || cur.title || 'unknown';
    let snap = getLyricsSnapshotSafe();

    // Auto-fetch lyrics headlessly the first time user visits Lyrics tab for this track
    if ((snap.trackId !== curId || snap.status === 'idle') && GP.Lyrics?.ensureLyricsForTrack) {
      GP.Lyrics.ensureLyricsForTrack(cur);
      snap = getLyricsSnapshotSafe();
    }

    const compactSource = String(snap.source || '')
      .replace(/\s*\(Караоке\)/i, '')
      .replace(/\s*\(LRC\)/i, '')
      .trim();
    const modeBadgeText = snap.status === 'loading'
      ? 'Поиск текста...'
      : compactSource
        ? `${compactSource}${snap.format === 'lrc' && !snap.isTrueLrc ? ' · Ритм' : snap.isTrueLrc ? ' · Синхрон' : ''}`
        : snap.status === 'not-found'
          ? 'Не найден'
          : 'Текст';

    const showSyncToggle = snap.status === 'ready' && snap.isTrueLrc;
    const showReadPaceToggle = snap.status === 'ready' && !snap.isTrueLrc && Boolean(snap.plainText);
    const scalePct = Math.round((snap.fontScale || 1) * 100);

    // Inline Variants Drawer HTML
    let pickerHtml = '';
    if (_inlineLyricsPickerOpen) {
      const queryDefault = GP.Lyrics?.cleanLyricsQuery
        ? (GP.Lyrics.cleanLyricsQuery(cur.title, cur.artist).directQuery || cur.title || '')
        : `${cur.artist || ''} ${cur.title || ''}`.trim();
      const results = _inlineLyricsSearchResults !== null ? _inlineLyricsSearchResults : (snap.candidates || []);
      let candBody = '';
      if (_inlineLyricsSearching) {
        candBody = '<div class="expanded-lyrics-cand-empty">Ищем варианты...</div>';
      } else if (!results.length) {
        candBody = '<div class="expanded-lyrics-cand-empty">Вариантов пока нет — уточните запрос выше.</div>';
      } else {
        candBody = results.slice(0, 12).map((cand, idx) => {
          const isSel = Boolean(snap.activeCandidateId && cand.id === snap.activeCandidateId);
          const dur = cand.duration > 0 ? formatTime(cand.duration) : '';
          return `
            <button type="button" class="expanded-lyrics-cand-item${isSel ? ' is-selected' : ''}" data-cand-idx="${idx}">
              <div class="expanded-lyrics-cand-top">
                <span class="expanded-lyrics-cand-src${cand.hasSynced ? ' is-lrc' : ''}">${escapeHTML(cand.hasSynced ? 'LRC · Синхрон' : (cand.source || 'Текст'))}</span>
                ${dur ? `<span class="expanded-lyrics-cand-dur">${escapeHTML(dur)}</span>` : ''}
              </div>
              <div class="expanded-lyrics-cand-title">${escapeHTML(cand.title || 'Без названия')}</div>
              <div class="expanded-lyrics-cand-artist">${escapeHTML(cand.artist || '')}</div>
            </button>
          `;
        }).join('');
      }
      pickerHtml = `
        <div class="expanded-lyrics-drawer" id="expanded-lyrics-picker-drawer">
          <div class="expanded-lyrics-search-row">
            <input type="text" id="expanded-lyrics-search-input" class="expanded-lyrics-search-input" value="${escapeHTML(queryDefault)}" placeholder="Исполнитель и название...">
            <button type="button" id="expanded-lyrics-search-btn" class="expanded-lyrics-mini-cta">Найти</button>
          </div>
          <div class="expanded-lyrics-cand-list">${candBody}</div>
        </div>
      `;
    }

    // Inline Settings Drawer HTML
    let settingsHtml = '';
    if (_inlineLyricsSettingsOpen) {
      settingsHtml = `
        <div class="expanded-lyrics-drawer" id="expanded-lyrics-settings-drawer">
          <div class="expanded-lyrics-setting-row">
            <span>Размер шрифта</span>
            <div class="expanded-lyrics-stepper">
              <button type="button" id="expanded-lyrics-font-dec" aria-label="Уменьшить шрифт">A−</button>
              <span class="expanded-lyrics-step-val">${scalePct}%</span>
              <button type="button" id="expanded-lyrics-font-inc" aria-label="Увеличить шрифт">A+</button>
            </div>
          </div>
          ${snap.format === 'lrc' ? `
            <div class="expanded-lyrics-setting-row">
              <span>Сдвиг таймкода</span>
              <div class="expanded-lyrics-stepper">
                <button type="button" id="expanded-lyrics-off-dec" aria-label="Раньше на 0.25с">−</button>
                <span class="expanded-lyrics-step-val">${escapeHTML(formatOffsetLabel(snap.offsetSec))}</span>
                <button type="button" id="expanded-lyrics-off-inc" aria-label="Позже на 0.25с">+</button>
              </div>
            </div>
            <div class="expanded-lyrics-setting-row">
              <span>Автопрокрутка</span>
              <button type="button" id="expanded-lyrics-autosync-switch" class="expanded-lyrics-chip-btn${snap.autoSync ? ' active' : ''}">${snap.autoSync ? 'Вкл' : 'Выкл'}</button>
            </div>
          ` : ''}
          ${!snap.isTrueLrc && snap.plainText ? `
            <div class="expanded-lyrics-setting-row">
              <span>Режим показа</span>
              <div class="expanded-lyrics-seg">
                <button type="button" id="expanded-lyrics-mode-read" class="${!snap.autoPacing ? 'active' : ''}">Чтение</button>
                <button type="button" id="expanded-lyrics-mode-pace" class="${snap.autoPacing ? 'active' : ''}">Авто-ритм</button>
              </div>
            </div>
          ` : ''}
          <div class="expanded-lyrics-setting-actions">
            ${snap.plainText ? `<button type="button" id="expanded-lyrics-copy-btn" class="expanded-lyrics-chip-btn">Копировать</button>` : ''}
            <button type="button" id="expanded-lyrics-ai-btn" class="expanded-lyrics-chip-btn">AI GigaAM</button>
            <button type="button" id="expanded-lyrics-full-btn" class="expanded-lyrics-chip-btn">Во весь экран</button>
          </div>
          ${snap.isPinned ? `
            <div class="expanded-lyrics-setting-actions" style="margin-top:4px;">
              <button type="button" id="expanded-lyrics-reset-pin" class="expanded-lyrics-chip-btn subtle">Сбросить выбранный вариант</button>
            </div>
          ` : ''}
        </div>
      `;
    }

    // Body content
    let bodyHtml = '';
    if (snap.status === 'loading' || snap.status === 'idle') {
      bodyHtml = `
        <div class="expanded-lyrics-skeleton" aria-label="Загрузка текста">
          <div class="el-skel-line" style="width:72%;"></div>
          <div class="el-skel-line" style="width:54%;"></div>
          <div class="el-skel-line" style="width:84%;"></div>
          <div class="el-skel-line" style="width:62%;"></div>
          <div class="el-skel-line" style="width:76%;"></div>
          <div class="el-skel-line" style="width:46%;"></div>
        </div>
      `;
    } else if (snap.status === 'not-found' || (!snap.lrcLines.length && !snap.plainText)) {
      bodyHtml = `
        <div class="expanded-panel-empty">
          <span>Не удалось автоматически найти текст для этого трека.</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
            <button type="button" class="expanded-cta-btn" id="expanded-lyrics-empty-search">Найти вариант</button>
            <button type="button" class="expanded-action-btn" id="expanded-lyrics-empty-ai">AI GigaAM</button>
          </div>
        </div>
      `;
    } else if (snap.format === 'lrc' && snap.lrcLines.length) {
      const audioEl = getAudioEl();
      const activeIdx = GP.Lyrics?.computeActiveLineIndex
        ? GP.Lyrics.computeActiveLineIndex(audioEl?.currentTime || 0)
        : snap.activeIndex;
      _inlineLyricsLastActiveIdx = activeIdx;
      bodyHtml = snap.lrcLines.map((line, i) => {
        const cls = [
          'expanded-mini-lyrics-line',
          line.isSection ? 'is-section' : '',
          i === activeIdx ? 'is-active' : (activeIdx >= 0 && i < activeIdx ? 'is-past' : 'is-upcoming')
        ].filter(Boolean).join(' ');
        const tSec = typeof line.time === 'number' ? line.time : -1;
        return `<div class="${cls}" data-lyric-idx="${i}" data-lyric-time="${tSec}">${escapeHTML(line.text || '')}</div>`;
      }).join('');
    } else {
      const pLines = snap.plainLines && snap.plainLines.length
        ? snap.plainLines
        : String(snap.plainText || '').split('\n').map(l => ({ text: l.trim(), isSection: false, isGap: !l.trim() }));
      bodyHtml = `<div class="expanded-plain-wrap">` + pLines.map(item => {
        if (item.isGap) return '<div class="expanded-plain-gap"></div>';
        if (item.isSection) return `<div class="expanded-plain-section">${escapeHTML(item.text)}</div>`;
        return `<div class="expanded-plain-line">${escapeHTML(item.text)}</div>`;
      }).join('') + `</div>`;
    }

    const resyncVisible = snap.format === 'lrc' && snap.autoSync && Date.now() < _inlineLyricsScrollPausedUntil;
    const renderKey = `${curId}|${snap.status}|${snap.format}|${snap.source}|${snap.lrcLines.length}|${snap.plainText.length}|${snap.autoSync}|${snap.autoPacing}|${snap.offsetSec}|${snap.fontScale}|${_inlineLyricsSettingsOpen}|${_inlineLyricsPickerOpen}|${_inlineLyricsSearching}`;
    const prevScrollTop = _inlineLyricsRenderKey.startsWith(`${curId}|`)
      ? (listEl.querySelector('#expanded-lyrics-scroll')?.scrollTop || 0)
      : 0;
    _inlineLyricsRenderKey = renderKey;

    listEl.innerHTML = `
      <div class="expanded-lyrics-wrap" style="--inline-lyrics-scale:${snap.fontScale || 1};">
        <div class="expanded-lyrics-toolbar">
          <span class="expanded-lyrics-source-pill" title="${escapeHTML(modeBadgeText)}">${escapeHTML(modeBadgeText)}</span>
          <div class="expanded-lyrics-tool-btns">
            ${showSyncToggle ? `
              <button type="button" id="expanded-lyrics-quick-sync" class="expanded-lyrics-icon-pill${snap.autoSync ? ' active' : ''}" title="${snap.autoSync ? 'Отключить автопрокрутку (режим чтения)' : 'Включить автопрокрутку'}">
                <span>${snap.autoSync ? 'Синхрон' : 'Чтение'}</span>
              </button>
            ` : ''}
            ${showReadPaceToggle ? `
              <button type="button" id="expanded-lyrics-quick-pace" class="expanded-lyrics-icon-pill${snap.autoPacing ? ' active' : ''}" title="Переключить режим чтения и авто-ритма">
                <span>${snap.autoPacing ? 'Авто-ритм' : 'Чтение'}</span>
              </button>
            ` : ''}
            <button type="button" id="expanded-lyrics-picker-btn" class="expanded-lyrics-tool-icon${_inlineLyricsPickerOpen ? ' active' : ''}" title="Выбрать другой вариант текста" aria-label="Варианты текста">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>
            </button>
            <button type="button" id="expanded-lyrics-settings-btn" class="expanded-lyrics-tool-icon${_inlineLyricsSettingsOpen ? ' active' : ''}" title="Настройки отображения текста" aria-label="Настройки текста">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="10" cy="17" r="2" fill="currentColor" stroke="none"/></svg>
            </button>
          </div>
        </div>
        ${pickerHtml}
        ${settingsHtml}
        <div class="expanded-lyrics-scroll" id="expanded-lyrics-scroll">${bodyHtml}</div>
        <button type="button" id="expanded-lyrics-resync-pill" class="expanded-lyrics-resync-pill${resyncVisible ? '' : ' hidden'}">К текущей строке</button>
      </div>
    `;

    const scrollEl = listEl.querySelector('#expanded-lyrics-scroll');
    if (scrollEl && prevScrollTop > 0 && !snap.autoSync) {
      scrollEl.scrollTop = prevScrollTop;
    }

    // Bind toolbar buttons
    listEl.querySelector('#expanded-lyrics-quick-sync')?.addEventListener('click', () => {
      GP.Lyrics?.setAutoSync?.(!snap.autoSync);
    });
    listEl.querySelector('#expanded-lyrics-quick-pace')?.addEventListener('click', () => {
      GP.Lyrics?.setAutoPacing?.(!snap.autoPacing);
    });
    listEl.querySelector('#expanded-lyrics-picker-btn')?.addEventListener('click', async () => {
      _inlineLyricsPickerOpen = !_inlineLyricsPickerOpen;
      if (_inlineLyricsPickerOpen) {
        _inlineLyricsSettingsOpen = false;
        if (_inlineLyricsSearchResults === null && !(snap.candidates && snap.candidates.length) && GP.Lyrics?.searchCandidates) {
          _inlineLyricsSearching = true;
          renderInlineLyricsPanel(listEl);
          try {
            _inlineLyricsSearchResults = await GP.Lyrics.searchCandidates(cur);
          } catch (_) {
            _inlineLyricsSearchResults = [];
          } finally {
            _inlineLyricsSearching = false;
          }
        }
      }
      renderInlineLyricsPanel(listEl);
    });
    listEl.querySelector('#expanded-lyrics-settings-btn')?.addEventListener('click', () => {
      _inlineLyricsSettingsOpen = !_inlineLyricsSettingsOpen;
      if (_inlineLyricsSettingsOpen) _inlineLyricsPickerOpen = false;
      renderInlineLyricsPanel(listEl);
    });

    // Bind picker drawer
    const runSearch = async () => {
      const inp = listEl.querySelector('#expanded-lyrics-search-input');
      const q = (inp?.value || '').trim();
      if (!q || !GP.Lyrics?.searchCandidates) return;
      _inlineLyricsSearching = true;
      renderInlineLyricsPanel(listEl);
      try {
        _inlineLyricsSearchResults = await GP.Lyrics.searchCandidates(cur, q);
      } catch (_) {
        _inlineLyricsSearchResults = [];
      } finally {
        _inlineLyricsSearching = false;
        renderInlineLyricsPanel(listEl);
      }
    };
    listEl.querySelector('#expanded-lyrics-search-btn')?.addEventListener('click', runSearch);
    listEl.querySelector('#expanded-lyrics-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runSearch(); }
    });
    listEl.querySelectorAll('.expanded-lyrics-cand-item').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const list = _inlineLyricsSearchResults !== null ? _inlineLyricsSearchResults : (snap.candidates || []);
        const cand = list[parseInt(btn.dataset.candIdx, 10)];
        if (!cand || !GP.Lyrics?.selectCandidate) return;
        btn.classList.add('is-loading');
        const applied = await GP.Lyrics.selectCandidate(cand, cur);
        if (applied) {
          _inlineLyricsPickerOpen = false;
          renderInlineLyricsPanel(listEl);
        } else {
          btn.classList.remove('is-loading');
        }
      });
    });

    // Bind settings drawer
    listEl.querySelector('#expanded-lyrics-font-dec')?.addEventListener('click', () => {
      GP.Lyrics?.setFontScale?.((snap.fontScale || 1) - 0.08);
    });
    listEl.querySelector('#expanded-lyrics-font-inc')?.addEventListener('click', () => {
      GP.Lyrics?.setFontScale?.((snap.fontScale || 1) + 0.08);
    });
    listEl.querySelector('#expanded-lyrics-off-dec')?.addEventListener('click', () => {
      GP.Lyrics?.adjustOffset?.(-0.25);
    });
    listEl.querySelector('#expanded-lyrics-off-inc')?.addEventListener('click', () => {
      GP.Lyrics?.adjustOffset?.(0.25);
    });
    listEl.querySelector('#expanded-lyrics-autosync-switch')?.addEventListener('click', () => {
      GP.Lyrics?.setAutoSync?.(!snap.autoSync);
    });
    listEl.querySelector('#expanded-lyrics-mode-read')?.addEventListener('click', () => {
      GP.Lyrics?.setAutoPacing?.(false);
    });
    listEl.querySelector('#expanded-lyrics-mode-pace')?.addEventListener('click', () => {
      GP.Lyrics?.setAutoPacing?.(true);
    });
    listEl.querySelector('#expanded-lyrics-copy-btn')?.addEventListener('click', async () => {
      const txt = snap.plainText || snap.lrcLines.map(l => l.text).join('\n');
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        if (typeof root.showToastNotification === 'function') {
          root.showToastNotification('Текст скопирован', 'success', 'Текст песни');
        }
      } catch (_) {}
    });
    listEl.querySelector('#expanded-lyrics-ai-btn')?.addEventListener('click', () => openFullscreenLyrics(true));
    listEl.querySelector('#expanded-lyrics-full-btn')?.addEventListener('click', () => openFullscreenLyrics(false));
    listEl.querySelector('#expanded-lyrics-reset-pin')?.addEventListener('click', () => {
      GP.Lyrics?.resetPinnedLyrics?.(cur);
    });

    // Empty state CTAs
    listEl.querySelector('#expanded-lyrics-empty-search')?.addEventListener('click', () => {
      _inlineLyricsPickerOpen = true;
      _inlineLyricsSettingsOpen = false;
      renderInlineLyricsPanel(listEl);
    });
    listEl.querySelector('#expanded-lyrics-empty-ai')?.addEventListener('click', () => openFullscreenLyrics(true));

    // Line click-to-seek
    listEl.querySelectorAll('.expanded-mini-lyrics-line').forEach(el => {
      el.addEventListener('click', () => {
        const t = parseFloat(el.dataset.lyricTime);
        if (Number.isFinite(t) && t >= 0 && GP.Player?.seekToSeconds) {
          _inlineLyricsScrollPausedUntil = 0;
          listEl.querySelector('#expanded-lyrics-resync-pill')?.classList.add('hidden');
          GP.Player.seekToSeconds(Math.max(0, t + (snap.offsetSec || 0)));
        }
      });
    });

    // Manual scroll pause + resync pill
    if (scrollEl) {
      const onUserScroll = () => {
        if (snap.format === 'lrc' && snap.autoSync) {
          _inlineLyricsScrollPausedUntil = Date.now() + 4500;
          listEl.querySelector('#expanded-lyrics-resync-pill')?.classList.remove('hidden');
        }
      };
      scrollEl.addEventListener('wheel', onUserScroll, { passive: true });
      scrollEl.addEventListener('touchmove', onUserScroll, { passive: true });
    }
    listEl.querySelector('#expanded-lyrics-resync-pill')?.addEventListener('click', () => {
      _inlineLyricsScrollPausedUntil = 0;
      listEl.querySelector('#expanded-lyrics-resync-pill')?.classList.add('hidden');
      syncInlineLyricsActiveLine(getAudioEl()?.currentTime || 0, { forceScroll: true });
    });

    if (snap.format === 'lrc' && snap.autoSync && Date.now() >= _inlineLyricsScrollPausedUntil) {
      requestAnimationFrame(() => syncInlineLyricsActiveLine(getAudioEl()?.currentTime || 0, { forceScroll: true }));
    }
  }

  function bindPanelRowActions(listEl, sourceTracks) {
    listEl.querySelectorAll('.expanded-queue-item').forEach(row => {
      row.addEventListener('click', (e) => {
        const btn = e.target.closest('.expanded-row-btn');
        if (btn) {
          e.stopPropagation();
          const action = btn.dataset.action;
          if (action === 'dismiss-wave') {
            GP.Wave?.dismissUpcoming?.(btn.dataset.trackId);
          } else if (action === 'move-next') {
            const fromIdx = parseInt(btn.dataset.plIndex, 10);
            moveTrackToPlayNext(fromIdx);
          } else if (action === 'remove-queue') {
            const rmIdx = parseInt(btn.dataset.plIndex, 10);
            removeTrackFromQueue(rmIdx);
          } else if (action === 'queue-next') {
            const found = sourceTracks.find(t => String(t.id) === String(btn.dataset.trackId));
            if (found) insertTrackNext(found);
          }
          return;
        }

        const rowMode = row.dataset.rowMode;
        if (rowMode === 'wave') {
          GP.Wave?.jumpToUpcoming?.(row.dataset.trackId);
        } else if (rowMode === 'related') {
          const found = sourceTracks.find(t => String(t.id) === String(row.dataset.trackId));
          if (found) playRelatedTrack(found);
        } else {
          const idx = parseInt(row.dataset.plIndex, 10);
          if (Number.isFinite(idx) && idx >= 0 && GP.Player?.playTrack) {
            GP.Player.playTrack(idx);
          }
        }
      });
    });
  }

  function moveTrackToPlayNext(fromIdx) {
    const pl = [...getPlaylist()];
    const curIdx = getCurrentIndex();
    if (!Number.isFinite(fromIdx) || fromIdx <= curIdx || fromIdx >= pl.length) return;
    const [item] = pl.splice(fromIdx, 1);
    const insertAt = Math.max(0, curIdx + 1);
    pl.splice(insertAt, 0, item);
    if (GP.Player?.setPlaylist) GP.Player.setPlaylist(pl);
    else root.playlist = pl;
    renderSidePanel();
    syncTrackMetaUI();
  }

  function removeTrackFromQueue(rmIdx) {
    const pl = [...getPlaylist()];
    const curIdx = getCurrentIndex();
    if (!Number.isFinite(rmIdx) || rmIdx < 0 || rmIdx >= pl.length || rmIdx === curIdx) return;
    pl.splice(rmIdx, 1);
    if (GP.Player?.setPlaylist) GP.Player.setPlaylist(pl);
    else root.playlist = pl;
    if (rmIdx < curIdx && GP.Player?.setCurrentTrackIndex) {
      GP.Player.setCurrentTrackIndex(curIdx - 1);
    }
    renderSidePanel();
    syncTrackMetaUI();
  }

  function insertTrackNext(track) {
    const pl = [...getPlaylist()];
    const curIdx = getCurrentIndex();
    const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
    pl.splice(insertAt, 0, track);
    if (GP.Player?.setPlaylist) GP.Player.setPlaylist(pl);
    else root.playlist = pl;
    if (typeof root.showToastNotification === 'function') {
      root.showToastNotification(`«${track.title}» сыграет следующим`, 'success', 'Очередь');
    }
  }

  function playRelatedTrack(track) {
    const pl = [...getPlaylist()];
    const curIdx = getCurrentIndex();
    const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
    pl.splice(insertAt, 0, track);
    if (GP.Player?.setPlaylist) GP.Player.setPlaylist(pl);
    else root.playlist = pl;
    if (GP.Player?.playTrack) GP.Player.playTrack(insertAt);
  }

  async function loadRelatedForCurrentTrack(track) {
    const idStr = String(track.id);
    if (_relatedLoadingId === idStr) return;
    _relatedLoadingId = idStr;
    try {
      let tracks = [];
      const sc = root.DirectSoundCloudEngine || GP.DirectSoundCloudEngine;
      if (sc && typeof sc.getRelatedTracks === 'function') {
        tracks = await sc.getRelatedTracks(idStr, 14);
      }
      _relatedCache.set(idStr, { at: Date.now(), tracks });
      if (_isOpen && _mode === 'player' && _activeTab === 'related' && String(getCurrentTrack()?.id) === idStr) {
        renderSidePanel();
      }
    } finally {
      if (_relatedLoadingId === idStr) _relatedLoadingId = null;
    }
  }

  // --- Public Controls ---
  function switchMode(nextMode) {
    if (nextMode !== 'player' && nextMode !== 'wave') return;
    _mode = nextMode;
    syncHeaderAndModeUI();
    syncTrackMetaUI();
    renderSidePanel();
    if (nextMode === 'wave' && !GP.Wave?.isActive?.()) {
      GP.Wave?.startWave?.({ openOverlay: false });
    }
  }

  function switchTab(tab) {
    if (!['queue', 'related', 'lyrics'].includes(tab)) return;
    _activeTab = tab;
    syncHeaderAndModeUI();
    renderSidePanel();
  }

  function open(options = {}) {
    if (typeof document === 'undefined') return;
    if (document.body.classList.contains('mini-player-active')) return;
    init();
    const overlay = getOverlay();
    if (!overlay) return;

    if (options.mode === 'wave' || options.mode === 'player') {
      _mode = options.mode;
    } else {
      _mode = GP.Wave?.isActive?.() ? 'wave' : 'player';
    }
    if (options.tab && ['queue', 'related', 'lyrics'].includes(options.tab)) {
      _activeTab = options.tab;
    }

    _isOpen = true;
    overlay.classList.remove('hidden');
    syncHeaderAndModeUI();
    syncTrackMetaUI();
    const audioEl = getAudioEl();
    const cur = audioEl ? audioEl.currentTime || 0 : 0;
    const dur = (GP.Player?.getAudioPlayer?.()?.duration) || (audioEl?.duration) || 0;
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    syncProgressUI(cur, dur, pct);
    renderSidePanel();

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        overlay.classList.add('is-open');
        startWaveCanvas();
      });
    } else {
      overlay.classList.add('is-open');
    }
  }

  function close(options = {}) {
    if (!_isOpen && !options.silent) return;
    _isOpen = false;
    stopWaveCanvas();
    const overlay = getOverlay();
    if (!overlay) return;
    overlay.classList.remove('is-open');
    if (options.silent) {
      overlay.classList.add('hidden');
    } else {
      setTimeout(() => {
        if (!_isOpen) overlay.classList.add('hidden');
      }, 280);
    }
  }

  function init() {
    if (_initialized || typeof document === 'undefined') return;
    const overlay = getOverlay();
    if (!overlay) return;
    _initialized = true;

    // Bottom bar expand triggers (desktop)
    const expandBtn = document.getElementById('expand-player-btn');
    if (expandBtn) {
      expandBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (_isOpen) close();
        else open({ mode: GP.Wave?.isActive?.() ? 'wave' : 'player' });
      });
    }

    const trackInfo = document.getElementById('player-track-info');
    if (trackInfo) {
      trackInfo.addEventListener('click', (e) => {
        if (typeof root.innerWidth === 'number' && root.innerWidth <= 768) return;
        if (e.target.closest('#player-like-btn, #player-share-btn, .artist-link, button, a')) return;
        open({ mode: GP.Wave?.isActive?.() ? 'wave' : 'player' });
      });
    }

    // Header actions
    document.getElementById('expanded-collapse-btn')?.addEventListener('click', () => close());
    document.getElementById('expanded-lyrics-btn')?.addEventListener('click', () => {
      close();
      if (typeof root.openLyricsOverlay === 'function') root.openLyricsOverlay();
      else GP.Lyrics?.openLyricsOverlay?.();
    });
    document.getElementById('expanded-studio-btn')?.addEventListener('click', () => {
      close();
      document.getElementById('studio-button')?.click();
    });
    document.getElementById('expanded-download-btn')?.addEventListener('click', () => {
      if (typeof root.downloadCurrentTrack === 'function') root.downloadCurrentTrack();
      else document.getElementById('download-button')?.click();
    });

    // Mode switcher
    overlay.querySelectorAll('.expanded-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => switchMode(btn.dataset.expandedMode));
    });

    // Side panel tabs
    overlay.querySelectorAll('.expanded-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Artist link
    document.getElementById('expanded-artist-btn')?.addEventListener('click', () => {
      const track = getCurrentTrack();
      if (!track) return;
      close();
      const targetId = track.artistId || track.artist;
      if (typeof root.loadArtistView === 'function') root.loadArtistView(targetId, track.artist);
      else GP.Views?.Artist?.loadArtistView?.(targetId, track.artist);
    });

    // Transport controls
    document.getElementById('expanded-play-btn')?.addEventListener('click', () => GP.Player?.togglePlay?.());
    document.getElementById('expanded-prev-btn')?.addEventListener('click', () => GP.Player?.playPrev?.());
    document.getElementById('expanded-next-btn')?.addEventListener('click', () => GP.Player?.playNext?.());
    document.getElementById('expanded-shuffle-btn')?.addEventListener('click', () => {
      GP.Player?.toggleShuffle?.();
      syncTrackMetaUI();
    });
    document.getElementById('expanded-repeat-btn')?.addEventListener('click', () => {
      GP.Player?.toggleRepeat?.();
      syncTrackMetaUI();
    });
    document.getElementById('expanded-dislike-btn')?.addEventListener('click', () => {
      GP.Wave?.dislikeCurrentTrack?.();
    });
    document.getElementById('expanded-like-btn')?.addEventListener('click', (e) => {
      const track = getCurrentTrack();
      if (!track) return;
      if (typeof root.toggleLike === 'function') root.toggleLike(e, track);
      else GP.Views?.Library?.toggleLike?.(e, track);
      syncTrackMetaUI();
    });

    // Scrubber
    const slider = document.getElementById('expanded-progress-slider');
    if (slider) {
      slider.addEventListener('input', () => {
        const pct = Math.max(0, Math.min(100, parseFloat(slider.value) || 0));
        slider.style.setProperty('--range-progress', `${pct}%`);
      });
      const commit = () => {
        GP.Player?.seekToPercent?.(slider.value);
      };
      slider.addEventListener('change', commit);
      slider.addEventListener('pointerup', commit);
    }

    // Wave tuners
    overlay.querySelectorAll('.wave-vibe-pill').forEach(btn => {
      btn.addEventListener('click', () => GP.Wave?.setVibe?.(btn.dataset.vibe));
    });
    overlay.querySelectorAll('.wave-fam-pill').forEach(btn => {
      btn.addEventListener('click', () => GP.Wave?.setFamiliarity?.(btn.dataset.fam));
    });
    document.getElementById('expanded-wave-refresh-btn')?.addEventListener('click', () => {
      GP.Wave?.refreshUpcoming?.();
    });

    // Global events
    if (typeof root.addEventListener === 'function') {
      root.addEventListener('gp:track-changed', () => {
        _inlineLyricsSearchResults = null;
        _inlineLyricsScrollPausedUntil = 0;
        _inlineLyricsLastActiveIdx = -1;
        if (!_isOpen) return;
        syncTrackMetaUI();
        renderSidePanel();
        if (_mode === 'player' && _activeTab === 'lyrics') {
          GP.Lyrics?.ensureLyricsForTrack?.(getCurrentTrack());
        }
      });
      root.addEventListener('gp:playstate-changed', () => {
        if (!_isOpen) return;
        syncTrackMetaUI();
      });
      root.addEventListener('gp:time-updated', (e) => {
        if (!_isOpen) return;
        const d = e.detail || {};
        syncProgressUI(d.current, d.duration, d.pct);
        if (_mode === 'player' && _activeTab === 'lyrics') {
          syncInlineLyricsActiveLine(d.current);
        }
      });
      root.addEventListener('gp:lyrics-updated', () => {
        if (_isOpen && _mode === 'player' && _activeTab === 'lyrics') {
          renderSidePanel();
        }
      });
      root.addEventListener('gp:queue-changed', () => {
        if (!_isOpen) return;
        syncTrackMetaUI();
        renderSidePanel();
      });
      root.addEventListener('gp:wave-updated', () => {
        if (_isOpen) {
          syncHeaderAndModeUI();
          syncTrackMetaUI();
          renderSidePanel();
        }
      });
      root.addEventListener('gp:theme-applied', () => {
        refreshThemeCache();
      });
      root.addEventListener('resize', () => {
        if (_isOpen) resizeWaveCanvas();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopWaveCanvas();
        else if (_isOpen) startWaveCanvas();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !_isOpen) return;
        // Let higher-z-index lyrics overlay or modals handle Escape first
        const lyrics = document.getElementById('lyrics-overlay');
        if (lyrics && !lyrics.classList.contains('hidden')) return;
        const openModal = document.querySelector('.modal:not(.hidden)');
        if (openModal) return;
        close();
      });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  GP.ExpandedPlayer = {
    init,
    open,
    close,
    switchMode,
    switchTab,
    isOpen: () => _isOpen,
    getMode: () => _mode,
    getActiveTab: () => _activeTab,
    moveTrackToPlayNext,
    removeTrackFromQueue,
    insertTrackNext,
    renderSidePanel,
    refreshThemeCache,
    stopWaveCanvas
  };

})(typeof window !== 'undefined' ? window : global);
