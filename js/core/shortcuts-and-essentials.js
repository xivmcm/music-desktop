/**
 * GlassPlayer - Everyday Player Essentials (v1.25.0)
 * Namespace: window.GP.Essentials
 *
 * Includes:
 *  - In-app Keyboard Shortcuts + '?' Cheat-Sheet Modal
 *  - Mute Toggle (3-state dynamic SVG) & Mouse-Wheel Volume control
 *  - Sleep Timer (15/30/45/60m or end of track) with smooth 8s fade-out
 *  - Audio Output Device Selector (setSinkId)
 *  - Playback Session Resume (gp_last_session_v1)
 *  - Glassmorphic Track Right-Click Context Menu
 */
(function (root) {
  'use strict';

  const GP = root.GP = root.GP || {};

  const SESSION_KEY = 'gp_last_session_v1';
  const AUDIO_SINK_KEY = 'gp_audio_sink_id';
  const MAX_SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  let _lastNonZeroVolume = 0.8;
  let _sleepMode = 0; // 0 | 15 | 30 | 45 | 60 | 'track'
  let _sleepEndsAt = 0;
  let _sleepInterval = null;
  let _sleepSavedVol = null;
  let _sleepFading = false;
  let _lastSessionSaveAt = 0;
  let _sessionRestored = false;
  let _initialized = false;

  function escapeHTML(str) {
    if (GP.Utils?.escapeHtml) return GP.Utils.escapeHtml(str);
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info', title = 'GlassPlayer') {
    if (typeof root.showToastNotification === 'function') {
      root.showToastNotification(msg, type, title);
    }
  }

  function getAudioEl() {
    if (root.audioPlayer) return root.audioPlayer;
    if (typeof document !== 'undefined') return document.getElementById('audio-player');
    return null;
  }

  function getVolumeSlider() {
    return typeof document !== 'undefined' ? document.getElementById('volume-slider') : null;
  }

  // ── Volume, Mute & Mouse-Wheel ───────────────────────────────────────────
  function updateMuteIcon(vol) {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('volume-mute-btn');
    const svg = document.getElementById('volume-icon-svg');
    if (!btn || !svg) return;
    const v = Math.max(0, Math.min(1, Number(vol) || 0));
    btn.classList.toggle('is-muted', v <= 0.001);
    btn.setAttribute('aria-pressed', String(v <= 0.001));
    if (v <= 0.001) {
      svg.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>';
    } else if (v < 0.45) {
      svg.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>';
    } else {
      svg.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>';
    }
  }

  function setVolumeNormalized(nextVol, { rememberNonZero = true, persist = true } = {}) {
    const audio = getAudioEl();
    const clamped = Math.max(0, Math.min(1, Number(nextVol) || 0));
    if (rememberNonZero && clamped > 0.01) {
      _lastNonZeroVolume = clamped;
    }
    if (audio) audio.volume = clamped;
    const slider = getVolumeSlider();
    if (slider) {
      const pct = Math.round(clamped * 100);
      slider.value = String(pct);
      slider.style?.setProperty?.('--range-progress', `${pct}%`);
    }
    updateMuteIcon(clamped);
    if (persist && typeof localStorage !== 'undefined') {
      try { localStorage.setItem('gp_volume', String(clamped)); } catch (_) {}
    }
    return clamped;
  }

  function toggleMute() {
    const audio = getAudioEl();
    const cur = audio ? Number(audio.volume) : 0.8;
    if (cur > 0.01) {
      _lastNonZeroVolume = cur;
      setVolumeNormalized(0, { rememberNonZero: false, persist: false });
      return true;
    }
    setVolumeNormalized(_lastNonZeroVolume > 0.01 ? _lastNonZeroVolume : 0.8, { rememberNonZero: true, persist: true });
    return false;
  }

  function adjustVolumeBy(delta) {
    const audio = getAudioEl();
    const cur = audio ? Number(audio.volume) : 0.8;
    return setVolumeNormalized(cur + delta);
  }

  // ── Sleep Timer with smooth 8s fade-out ──────────────────────────────────
  function getSleepTimerState() {
    if (_sleepMode === 'track') {
      return { mode: 'track', active: true, remainingSec: 0 };
    }
    if (!_sleepMode || !_sleepEndsAt) {
      return { mode: 0, active: false, remainingSec: 0 };
    }
    const rem = Math.max(0, Math.ceil((_sleepEndsAt - Date.now()) / 1000));
    return { mode: _sleepMode, active: rem > 0, remainingSec: rem };
  }

  function updateSleepButtonBadge() {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('expanded-sleep-btn');
    const lbl = document.getElementById('expanded-sleep-label');
    const st = getSleepTimerState();
    if (btn) btn.classList.toggle('is-active', st.active);
    if (lbl) {
      if (st.mode === 'track') lbl.textContent = '1 трек';
      else if (st.active) {
        const m = Math.floor(st.remainingSec / 60);
        const s = st.remainingSec % 60;
        lbl.textContent = m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}с`;
      } else {
        lbl.textContent = 'Сон';
      }
    }
  }

  function clearSleepTimerInterval() {
    if (_sleepInterval) {
      clearInterval(_sleepInterval);
      _sleepInterval = null;
    }
  }

  function cancelSleepTimer({ silent = false } = {}) {
    clearSleepTimerInterval();
    if (_sleepFading && _sleepSavedVol !== null) {
      setVolumeNormalized(_sleepSavedVol, { persist: false });
    }
    _sleepMode = 0;
    _sleepEndsAt = 0;
    _sleepSavedVol = null;
    _sleepFading = false;
    updateSleepButtonBadge();
    if (!silent) showToast('Таймер сна выключен', 'info', 'Таймер сна');
  }

  function tickSleepTimer() {
    if (!_sleepMode || _sleepMode === 'track' || !_sleepEndsAt) return;
    const remMs = _sleepEndsAt - Date.now();
    const audio = getAudioEl();

    if (remMs <= 8000 && remMs > 0 && audio && !audio.paused) {
      if (!_sleepFading) {
        _sleepFading = true;
        _sleepSavedVol = audio.volume;
      }
      const ratio = Math.max(0.02, remMs / 8000);
      audio.volume = Math.max(0, (_sleepSavedVol ?? 0.8) * ratio);
      updateMuteIcon(audio.volume);
    }

    if (remMs <= 0) {
      const restoreVol = _sleepSavedVol;
      clearSleepTimerInterval();
      _sleepMode = 0;
      _sleepEndsAt = 0;
      _sleepFading = false;
      _sleepSavedVol = null;
      if (audio && !audio.paused) audio.pause();
      if (GP.Player?.setPlayState) GP.Player.setPlayState(false);
      else if (typeof root.setPlayState === 'function') root.setPlayState(false);
      if (restoreVol !== null) {
        setVolumeNormalized(restoreVol, { persist: false });
      }
      updateSleepButtonBadge();
      showToast('Таймер сна завершил воспроизведение', 'success', 'Таймер сна');
      return;
    }
    updateSleepButtonBadge();
  }

  function setSleepTimer(mode) {
    clearSleepTimerInterval();
    if (_sleepFading && _sleepSavedVol !== null) {
      setVolumeNormalized(_sleepSavedVol, { persist: false });
    }
    _sleepFading = false;
    _sleepSavedVol = null;

    if (!mode || mode === 0 || mode === '0' || mode === 'off') {
      _sleepMode = 0;
      _sleepEndsAt = 0;
      updateSleepButtonBadge();
      return getSleepTimerState();
    }

    if (mode === 'track') {
      _sleepMode = 'track';
      _sleepEndsAt = 0;
      updateSleepButtonBadge();
      showToast('Воспроизведение остановится после текущего трека', 'info', 'Таймер сна');
      return getSleepTimerState();
    }

    const mins = Math.max(1, parseInt(mode, 10) || 15);
    _sleepMode = mins;
    _sleepEndsAt = Date.now() + mins * 60 * 1000;
    _sleepInterval = setInterval(tickSleepTimer, 500);
    updateSleepButtonBadge();
    showToast(`Таймер сна установлен на ${mins} мин`, 'info', 'Таймер сна');
    return getSleepTimerState();
  }

  function consumeEndOfTrackSleep() {
    if (_sleepMode !== 'track') return false;
    _sleepMode = 0;
    _sleepEndsAt = 0;
    updateSleepButtonBadge();
    showToast('Таймер сна: воспроизведение остановлено', 'info', 'Таймер сна');
    return true;
  }

  function closeSleepPopover() {
    if (typeof document === 'undefined') return;
    document.getElementById('gp-sleep-popover')?.remove();
  }

  function toggleSleepPopover(anchorBtn) {
    if (typeof document === 'undefined' || !anchorBtn) return;
    const existing = document.getElementById('gp-sleep-popover');
    if (existing) {
      existing.remove();
      return;
    }

    const st = getSleepTimerState();
    const pop = document.createElement('div');
    pop.id = 'gp-sleep-popover';
    pop.className = 'gp-sleep-popover';
    const opts = [
      { mode: 0, label: 'Выключен' },
      { mode: 15, label: '15 минут' },
      { mode: 30, label: '30 минут' },
      { mode: 45, label: '45 минут' },
      { mode: 60, label: '60 минут' },
      { mode: 'track', label: 'До конца трека' }
    ];
    pop.innerHTML = `
      <div class="gp-sleep-popover-title">Таймер сна</div>
      ${opts.map(o => `<button type="button" class="gp-sleep-opt${String(st.mode) === String(o.mode) ? ' active' : ''}" data-sleep-opt="${o.mode}">${escapeHTML(o.label)}</button>`).join('')}
    `;

    const rect = anchorBtn.getBoundingClientRect();
    pop.style.top = `${Math.round(rect.bottom + 8)}px`;
    pop.style.right = `${Math.max(12, Math.round(root.innerWidth - rect.right))}px`;

    pop.querySelectorAll('.gp-sleep-opt').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = btn.dataset.sleepOpt;
        setSleepTimer(raw === 'track' ? 'track' : (parseInt(raw, 10) || 0));
        pop.remove();
      });
    });

    document.body.appendChild(pop);
    setTimeout(() => {
      const onOutside = (e) => {
        if (!pop.contains(e.target) && !anchorBtn.contains(e.target)) {
          pop.remove();
          document.removeEventListener('click', onOutside);
        }
      };
      document.addEventListener('click', onOutside);
    }, 0);
  }

  // ── Audio Output Device Selector ─────────────────────────────────────────
  async function listAudioOutputs() {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      return [{ deviceId: 'default', label: 'По умолчанию (система)' }];
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const outs = all
        .filter((d) => d && d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId || 'default',
          label: d.label || (d.deviceId === 'default' ? 'По умолчанию (система)' : `Динамики / Наушники ${idx + 1}`)
        }));
      return outs.length ? outs : [{ deviceId: 'default', label: 'По умолчанию (система)' }];
    } catch (_) {
      return [{ deviceId: 'default', label: 'По умолчанию (система)' }];
    }
  }

  async function setAudioOutputDevice(deviceId, { silent = false } = {}) {
    const id = String(deviceId || 'default');
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(AUDIO_SINK_KEY, id); } catch (_) {}
    }
    let audioOk = false;
    let ctxOk = false;
    let lastErr = null;

    const audio = getAudioEl();
    if (audio && typeof audio.setSinkId === 'function') {
      try {
        await audio.setSinkId(id);
        audioOk = true;
      } catch (err) {
        lastErr = err;
        console.warn('[Audio Output] audio.setSinkId failed:', err?.message);
      }
    }

    if (GP.Audio && typeof GP.Audio.setAudioContextSinkId === 'function') {
      try {
        ctxOk = await GP.Audio.setAudioContextSinkId(id);
      } catch (err) {
        lastErr = err;
      }
    } else {
      const ctx = (GP.Audio && typeof GP.Audio.getAudioContext === 'function' ? GP.Audio.getAudioContext() : null) || root.audioCtx || null;
      if (ctx && typeof ctx.setSinkId === 'function') {
        try {
          await ctx.setSinkId(id === 'default' ? '' : id);
          ctxOk = true;
        } catch (err) {
          lastErr = err;
          console.warn('[Audio Output] audioCtx.setSinkId failed:', err?.message);
        }
      }
    }

    const ok = ctxOk || audioOk;
    if (!silent) {
      if (ok) {
        showToast('Устройство вывода переключено', 'success', 'Звук');
      } else {
        showToast(`Не удалось переключить устройство вывода${lastErr?.message ? `: ${lastErr.message}` : ''}`, 'warning', 'Звук');
      }
    }
    return ok;
  }

  function applySavedAudioOutputDevice() {
    if (typeof localStorage === 'undefined') return;
    const saved = localStorage.getItem(AUDIO_SINK_KEY);
    if (!saved || saved === 'default') return;
    setAudioOutputDevice(saved, { silent: true }).catch(() => {});
  }

  // ── Playback Session Resume ──────────────────────────────────────────────
  function serializeSession(track, currentTime) {
    if (!track || !track.id || track.source === 'local' || String(track.blobUrl || '').startsWith('blob:')) return null;
    return {
      track: {
        id: track.id,
        title: track.title,
        artist: track.artist,
        artistId: track.artistId,
        thumbnail: track.thumbnail,
        duration: track.duration,
        source: track.source || 'soundcloud',
        url: track.url,
        permalink_url: track.permalink_url,
        streamUrl: track.streamUrl,
        mediaTranscodings: track.mediaTranscodings
      },
      currentTime: Math.max(0, Number(currentTime) || 0),
      savedAt: Date.now()
    };
  }

  function savePlaybackSession(force = false) {
    if (typeof localStorage === 'undefined') return null;
    const now = Date.now();
    if (!force && now - _lastSessionSaveAt < 4800) return null;
    const track = GP.Player?.getActivePlayingTrack?.() || root.activePlayingTrack || null;
    const audio = getAudioEl();
    const payload = serializeSession(track, audio ? audio.currentTime : 0);
    if (!payload) return null;
    _lastSessionSaveAt = now;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(payload)); } catch (_) {}
    return payload;
  }

  function readSavedSession() {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.track || !parsed.track.id) return null;
      if (Date.now() - (Number(parsed.savedAt) || 0) > MAX_SESSION_AGE_MS) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function restoreLastSession() {
    if (_sessionRestored || typeof document === 'undefined') return;
    _sessionRestored = true;
    if (GP.Player?.getActivePlayingTrack?.() || root.activePlayingTrack) return;
    const session = readSavedSession();
    if (!session) return;

    const { track, currentTime } = session;
    const pl = GP.Player?.getPlaylist?.() || [];
    if (pl.length === 0) {
      if (GP.Player?.setPlaylist) GP.Player.setPlaylist([track]);
      else root.playlist = [track];
    }
    const titleEl = document.getElementById('current-title');
    const artistEl = document.getElementById('current-artist');
    const coverEl = document.getElementById('current-cover');
    const miniTitleEl = document.getElementById('mini-current-title');
    const miniArtistEl = document.getElementById('mini-current-artist');
    const playerBar = document.querySelector('.player-bar');
    const container = document.querySelector('.container');

    if (titleEl) titleEl.textContent = track.title || 'Unknown Track';
    if (artistEl) artistEl.textContent = track.artist || 'Unknown Artist';
    if (miniTitleEl) miniTitleEl.textContent = track.title || 'Unknown Track';
    if (miniArtistEl) miniArtistEl.textContent = track.artist || 'Unknown Artist';
    if (coverEl && track.thumbnail) {
      const opt = typeof root.getOptimalCoverUrl === 'function' ? root.getOptimalCoverUrl(track.thumbnail, track.source) : track.thumbnail;
      coverEl.src = opt;
    }
    if (playerBar) playerBar.classList.add('active');
    if (container) container.classList.add('player-active');
    const parseDurationSec = (dur) => {
      if (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) return dur;
      if (typeof dur === 'string' && dur.includes(':')) {
        const parts = dur.split(':').map(n => parseInt(n, 10) || 0);
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      }
      return 0;
    };
    const formatSec = (sec) => {
      const s = Math.max(0, Math.floor(Number(sec) || 0));
      const m = Math.floor(s / 60);
      return `${m}:${String(s % 60).padStart(2, '0')}`;
    };

    const curSec = Math.max(0, Number(currentTime) || 0);
    const durSec = parseDurationSec(track.duration);
    const pct = durSec > 0 ? Math.max(0, Math.min(100, (curSec / durSec) * 100)) : 0;

    const curTimeEl = document.getElementById('current-time');
    const totTimeEl = document.getElementById('total-time');
    const progSlider = document.getElementById('progress-slider');
    const miniProgBar = document.getElementById('mini-progress-bar');
    if (curTimeEl) curTimeEl.textContent = formatSec(curSec);
    if (totTimeEl && durSec > 0) totTimeEl.textContent = formatSec(durSec);
    if (progSlider) {
      progSlider.value = String(pct);
      progSlider.style?.setProperty?.('--range-progress', `${pct}%`);
    }
    if (miniProgBar) miniProgBar.style.width = `${pct}%`;

    root.activePlayingTrack = track;
    if (GP.Player?.setCurrentTrackIndex) GP.Player.setCurrentTrackIndex(-1);
    else root.currentTrackIndex = -1;
    if (curSec > 1) {
      root._gpPendingResumeSeek = { trackId: String(track.id), currentTime: curSec };
    } else {
      root._gpPendingResumeSeek = null;
    }
  }

  // ── Hotkeys Cheat-Sheet Modal ────────────────────────────────────────────
  function closeShortcutsModal() {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('gp-shortcuts-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.remove(), 180);
  }

  function openShortcutsModal() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('gp-shortcuts-modal')) {
      closeShortcutsModal();
      return;
    }
    const overlay = document.createElement('div');
    overlay.id = 'gp-shortcuts-modal';
    overlay.className = 'gp-shortcuts-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Горячие клавиши GlassPlayer');

    const renderKeys = (rows) => rows.map(([k, desc]) => `
      <div class="gp-shortcut-row">
        <span class="gp-shortcut-desc">${escapeHTML(desc)}</span>
        <kbd class="gp-kbd">${escapeHTML(k)}</kbd>
      </div>
    `).join('');

    overlay.innerHTML = `
      <div class="gp-shortcuts-card">
        <div class="gp-shortcuts-head">
          <div>
            <h3>Горячие клавиши</h3>
            <p>Быстрое управление внутри плеера и поверх полноэкранных игр</p>
          </div>
          <button type="button" class="gp-shortcuts-close" id="gp-shortcuts-close-btn" aria-label="Закрыть">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
        </div>
        <div class="gp-shortcuts-grid">
          <div class="gp-shortcuts-col">
            <div class="gp-shortcuts-col-title">Внутри приложения</div>
            ${renderKeys([
              ['Space', 'Воспроизведение / Пауза'],
              ['← / →', 'Перемотка −5с / +5с'],
              ['Shift + ← / →', 'Предыдущий / следующий трек'],
              ['↑ / ↓', 'Громкость +5% / −5%'],
              ['M', 'Выключить / включить звук'],
              ['L', 'Добавить трек в избранное'],
              ['F', 'Развёрнутый плеер'],
              ['Ctrl+K или /', 'Перейти к поиску'],
              ['?', 'Открыть эту памятку']
            ])}
          </div>
          <div class="gp-shortcuts-col">
            <div class="gp-shortcuts-col-title">Глобальные и игровые</div>
            ${renderKeys([
              ['Media Play/Pause', 'Пауза в любом окне'],
              ['Media Next/Prev', 'Переключение треков'],
              ['Alt + Shift + P', 'Пауза / Продолжить'],
              ['Alt + Shift + →', 'Следующий трек'],
              ['Alt + Shift + ←', 'Предыдущий трек'],
              [((typeof localStorage !== 'undefined' && localStorage.getItem('gp_global_mute_shortcut')) || 'Alt+Shift+M').replace(/\+/g, ' + '), 'Мут звука плеера (в играх)'],
              ['Alt + Shift + ↑ / ↓', 'Громкость плеера +5% / −5%'],
              ['Alt + Shift + L', 'Лайк текущему треку'],
              ['Alt + Shift + C', 'Динамическая капсула'],
              ['Alt + Shift + G', 'Ghost Mode (сквозной клик)']
            ])}
          </div>
        </div>
      </div>
    `;

    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeShortcutsModal(); });
    overlay.querySelector('#gp-shortcuts-close-btn')?.addEventListener('click', closeShortcutsModal);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  }

  // ── Right-Click Track Context Menu ───────────────────────────────────────
  function closeTrackContextMenu() {
    if (typeof document === 'undefined') return;
    document.getElementById('gp-track-context-menu')?.remove();
  }

  function openTrackContextMenu(event, track) {
    if (!track || typeof document === 'undefined') return;
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();

    closeTrackContextMenu();
    const menu = document.createElement('div');
    menu.id = 'gp-track-context-menu';
    menu.className = 'gp-ctx-menu';
    menu.innerHTML = `
      <button type="button" class="gp-ctx-item" data-ctx="next">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="17 11 12 6 7 11"/><line x1="12" y1="6" x2="12" y2="18"/></svg>
        <span>Играть следующим</span>
      </button>
      <button type="button" class="gp-ctx-item" data-ctx="queue">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="12" y1="18" x2="21" y2="18"/><line x1="3" y1="16" x2="3" y2="20"/><line x1="1" y1="18" x2="5" y2="18"/></svg>
        <span>Добавить в очередь</span>
      </button>
      <button type="button" class="gp-ctx-item" data-ctx="playlist">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        <span>Добавить в плейлист</span>
      </button>
      <div class="gp-ctx-sep"></div>
      <button type="button" class="gp-ctx-item" data-ctx="artist">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        <span>Перейти к исполнителю</span>
      </button>
      <button type="button" class="gp-ctx-item" data-ctx="share">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
        <span>Поделиться ссылкой</span>
      </button>
    `;

    document.body.appendChild(menu);
    const mw = menu.offsetWidth || 210;
    const mh = menu.offsetHeight || 190;
    const x = Math.min(root.innerWidth - mw - 10, Math.max(8, event?.clientX || 120));
    const y = Math.min(root.innerHeight - mh - 10, Math.max(8, event?.clientY || 120));
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    menu.querySelectorAll('.gp-ctx-item').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.ctx;
        menu.remove();
        if (act === 'next') {
          GP.Player?.playNextInQueue?.(track);
        } else if (act === 'queue') {
          GP.Player?.addToQueue?.(track);
        } else if (act === 'playlist') {
          if (typeof root.showPlaylistMenu === 'function') root.showPlaylistMenu(e, track);
          else if (GP.Views?.Playlists?.showPlaylistMenu) GP.Views.Playlists.showPlaylistMenu(e, track);
          else showToast('Откройте вкладку Playlists для добавления', 'info');
        } else if (act === 'artist') {
          const aid = track.artistId || track.artist;
          if (aid && typeof root.loadArtistView === 'function') root.loadArtistView(aid, track.artist);
          else if (aid && GP.Views?.Artist?.loadArtistView) GP.Views.Artist.loadArtistView(aid, track.artist);
        } else if (act === 'share') {
          if (GP.Components?.Share?.copyTrackShareLink) GP.Components.Share.copyTrackShareLink(track);
          else if (typeof root.copyTrackShareLink === 'function') root.copyTrackShareLink(track);
          else if (navigator.clipboard && track.permalink_url) {
            navigator.clipboard.writeText(track.permalink_url).then(() => showToast('Ссылка скопирована', 'success')).catch(() => {});
          }
        }
      });
    });

    setTimeout(() => {
      const onClose = (e) => {
        if (!menu.contains(e.target)) {
          menu.remove();
          document.removeEventListener('click', onClose);
          document.removeEventListener('contextmenu', onClose);
        }
      };
      document.addEventListener('click', onClose);
      document.addEventListener('contextmenu', onClose);
    }, 0);
  }

  // ── Init DOM Listeners ───────────────────────────────────────────────────
  function initEssentials() {
    if (_initialized || typeof document === 'undefined') return;
    _initialized = true;

    const audio = getAudioEl();
    if (audio) {
      if (audio.volume > 0.01) _lastNonZeroVolume = audio.volume;
      updateMuteIcon(audio.volume);
      audio.addEventListener('volumechange', () => {
        if (!_sleepFading) updateMuteIcon(audio.volume);
      });
      audio.addEventListener('timeupdate', () => savePlaybackSession(false));
      audio.addEventListener('pause', () => savePlaybackSession(true));
    }

    document.getElementById('volume-mute-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMute();
    });

    const wheelVolHandler = (e) => {
      if (e.target.closest('input[type="range"]#progress-slider, input[type="range"]#mini-progress-slider')) return;
      e.preventDefault();
      adjustVolumeBy(e.deltaY < 0 ? 0.05 : -0.05);
    };
    document.querySelector('.player-volume-container')?.addEventListener('wheel', wheelVolHandler, { passive: false });
    document.getElementById('mini-player-block')?.addEventListener('wheel', wheelVolHandler, { passive: false });

    document.getElementById('expanded-sleep-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSleepPopover(e.currentTarget);
    });

    if (typeof root.addEventListener === 'function') {
      root.addEventListener('beforeunload', () => savePlaybackSession(true));
      root.addEventListener('gp:app-ready', () => {
        applySavedAudioOutputDevice();
        restoreLastSession();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('gp-shortcuts-modal')) closeShortcutsModal();
        closeTrackContextMenu();
        closeSleepPopover();
        return;
      }

      const tag = (e.target?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(e.target?.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const inp = document.getElementById('search-input');
        if (inp) { inp.focus(); inp.select?.(); }
        return;
      }

      if (isTyping) return;

      if (e.key === '?') {
        e.preventDefault();
        openShortcutsModal();
      } else if (e.key === '/') {
        e.preventDefault();
        const inp = document.getElementById('search-input');
        if (inp) inp.focus();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (typeof root.togglePlay === 'function') root.togglePlay();
        else GP.Player?.togglePlay?.();
      } else if (e.key === 'ArrowLeft' && e.shiftKey) {
        e.preventDefault();
        if (typeof root.playPrev === 'function') root.playPrev();
        else GP.Player?.playPrev?.();
      } else if (e.key === 'ArrowRight' && e.shiftKey) {
        e.preventDefault();
        if (typeof root.playNext === 'function') root.playNext();
        else GP.Player?.playNext?.();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const a = getAudioEl();
        if (a && GP.Player?.seekToSeconds) GP.Player.seekToSeconds(Math.max(0, (a.currentTime || 0) - 5));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const a = getAudioEl();
        if (a && GP.Player?.seekToSeconds) GP.Player.seekToSeconds((a.currentTime || 0) + 5);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        adjustVolumeBy(0.05);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        adjustVolumeBy(-0.05);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
      } else if (e.code === 'KeyL') {
        e.preventDefault();
        const t = GP.Player?.getActivePlayingTrack?.() || root.activePlayingTrack;
        if (t && typeof root.toggleLike === 'function') root.toggleLike(null, t);
        else if (t && GP.Views?.Library?.toggleLike) GP.Views.Library.toggleLike(null, t);
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        GP.ExpandedPlayer?.toggle?.();
      }
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initEssentials);
    } else {
      initEssentials();
    }
  }

  GP.Essentials = {
    toggleMute,
    setVolumeNormalized,
    adjustVolumeBy,
    updateMuteIcon,
    setSleepTimer,
    cancelSleepTimer,
    getSleepTimerState,
    consumeEndOfTrackSleep,
    toggleSleepPopover,
    closeSleepPopover,
    listAudioOutputs,
    setAudioOutputDevice,
    applySavedAudioOutputDevice,
    serializeSession,
    savePlaybackSession,
    readSavedSession,
    restoreLastSession,
    openShortcutsModal,
    closeShortcutsModal,
    openTrackContextMenu,
    closeTrackContextMenu,
    initEssentials
  };
})(typeof window !== 'undefined' ? window : global);
