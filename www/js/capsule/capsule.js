(function () {
  'use strict';

  const api = window.capsuleAPI || null;
  const stage = document.getElementById('capsule-stage');
  const shellWrap = document.getElementById('capsule-shell-wrap');
  const shell = document.getElementById('capsule-shell');
  const wakeLip = document.getElementById('capsule-wake-lip');

  const compactCover = document.getElementById('cap-compact-cover');
  const compactTitle = document.getElementById('cap-compact-title');
  const compactArtist = document.getElementById('cap-compact-artist');
  const eqEl = document.getElementById('cap-eq');
  const slimFill = document.getElementById('capsule-slim-fill');

  const expCover = document.getElementById('cap-exp-cover');
  const expTitle = document.getElementById('cap-exp-title');
  const expArtist = document.getElementById('cap-exp-artist');
  const lyricLineEl = document.getElementById('cap-lyric-line');

  const timeCurEl = document.getElementById('cap-time-cur');
  const timeRemEl = document.getElementById('cap-time-rem');
  const progressSlider = document.getElementById('cap-progress-slider');

  const playBtn = document.getElementById('cap-play-btn');
  const playIcon = document.getElementById('cap-play-icon');
  const pauseIcon = document.getElementById('cap-pause-icon');
  const prevBtn = document.getElementById('cap-prev-btn');
  const nextBtn = document.getElementById('cap-next-btn');
  const shuffleBtn = document.getElementById('cap-shuffle-btn');
  const repeatBtn = document.getElementById('cap-repeat-btn');

  const likeBtn = document.getElementById('cap-like-btn');
  const lockBtn = document.getElementById('cap-lock-btn');
  const ghostBtn = document.getElementById('cap-ghost-btn');
  const miniBtn = document.getElementById('cap-mini-btn');
  const restoreBtn = document.getElementById('cap-restore-btn');

  const volHud = document.getElementById('capsule-vol-hud');
  const volHudIcon = document.getElementById('capsule-vol-hud-icon');
  const volHudVal = document.getElementById('capsule-vol-hud-val');

  let state = {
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

  let theme = {
    shape: 'drop',
    anchor: 'top-center',
    surface: 'sync',
    locked: true,
    peekOnTrack: true,
    showLyrics: true,
    slimIdle: false,
    idleOpacity: 96,
    tone: 'dark',
    accent: '#ffffff',
    onAccent: '#0a0a0c',
    bg1: '#141520',
    bg2: '#090a10',
    text: '#f5f5f7',
    blur: 24,
    bgImage: ''
  };

  let isGhost = false;
  let pointerCaptured = false;
  let leaveTimer = null;
  let peekTimer = null;
  let volHudTimer = null;
  let marqueeTimer = null;
  let dragRafId = 0;
  let isHovering = false;
  let isSeeking = false;
  let isPointerDown = false;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragLastX = 0;
  let dragLastY = 0;
  let lastTrackSignature = '';
  let lastVolFeedbackNonce = 0;
  let lockedPreviewState = null;

  function setCapture(next) {
    if (!api) return;
    const val = isGhost ? false : Boolean(next);
    if (val === pointerCaptured) return;
    pointerCaptured = val;
    api.setPointerCapture(val);
  }

  function isCursorInsideCapsule(clientX, clientY) {
    if (typeof clientX !== 'number' || typeof clientY !== 'number') return false;
    if (shell) {
      const r = shell.getBoundingClientRect();
      const pad = stage && stage.dataset.state === 'expanded' ? 4 : 2;
      if (r.width > 0 && r.height > 0 &&
          clientX >= r.left - pad && clientX <= r.right + pad &&
          clientY >= r.top - pad && clientY <= r.bottom + pad) {
        return true;
      }
    }
    if (wakeLip && theme.slimIdle && stage && stage.dataset.state === 'idle') {
      const wr = wakeLip.getBoundingClientRect();
      if (wr.width > 0 && wr.height > 0 &&
          clientX >= wr.left && clientX <= wr.right &&
          clientY >= wr.top && clientY <= wr.bottom) {
        return true;
      }
    }
    return false;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function effectiveShape() {
    if (theme.anchor !== 'top-center') return 'pill';
    return theme.shape === 'pill' ? 'pill' : 'drop';
  }

  function setVisualState(nextState) {
    if (!stage) return;
    if (lockedPreviewState && nextState !== lockedPreviewState && !isHovering) {
      stage.dataset.state = lockedPreviewState;
      return;
    }
    const prev = stage.dataset.state;
    stage.dataset.state = nextState;
    if (nextState !== 'expanded') {
      clearTimeout(marqueeTimer);
      marqueeTimer = null;
      if (expTitle) {
        expTitle.classList.remove('is-marquee');
        expTitle.style.removeProperty('--marquee-shift');
      }
    } else if (prev !== 'expanded') {
      syncExpandedFields();
      updateMarquee(true);
    }
  }

  function applyThemeToDOM() {
    if (!stage) return;
    const effShape = effectiveShape();
    stage.dataset.anchor = theme.anchor || 'top-center';
    stage.dataset.shape = effShape;
    stage.dataset.surface = theme.surface || 'sync';
    stage.dataset.tone = theme.tone === 'light' ? 'light' : 'dark';
    stage.dataset.slim = String(Boolean(theme.slimIdle));
    stage.dataset.unlocked = String(!theme.locked);
    stage.dataset.ghost = String(Boolean(isGhost));

    const rootStyle = document.documentElement.style;
    const bg1 = theme.bg1 || '#141520';
    const bg2 = theme.bg2 || '#090a10';
    const isLight = theme.tone === 'light';
    const surf = theme.surface || 'sync';
    let earColor = bg1;
    if (surf === 'oled') {
      earColor = '#000000';
    } else if (surf === 'glass') {
      earColor = isLight ? 'rgba(244, 247, 252, 0.86)' : 'rgba(16, 18, 28, 0.82)';
    } else if (surf === 'sync' && isLight) {
      earColor = '#f5f8ff';
    } else if (surf === 'cover' || surf === 'custom') {
      earColor = isLight ? '#eef2fa' : '#0b0d14';
    }
    rootStyle.setProperty('--cap-bg1', bg1);
    rootStyle.setProperty('--cap-bg2', bg2);
    rootStyle.setProperty('--cap-ear-color', earColor);
    rootStyle.setProperty('--cap-accent', theme.accent || '#ffffff');
    rootStyle.setProperty('--cap-on-accent', theme.onAccent || '#0a0a0c');
    rootStyle.setProperty('--cap-text', theme.text || (theme.tone === 'light' ? '#141826' : '#f5f5f7'));
    rootStyle.setProperty('--cap-blur', `${Math.max(0, Math.min(48, Number(theme.blur) || 24))}px`);
    rootStyle.setProperty('--cap-idle-opacity', String(Math.max(0.55, Math.min(1, (Number(theme.idleOpacity) || 96) / 100))));
    if (theme.bgImage) {
      rootStyle.setProperty('--cap-bg-image', `url("${String(theme.bgImage).replace(/"/g, '%22')}")`);
    } else {
      rootStyle.setProperty('--cap-bg-image', 'none');
    }

    if (lockBtn) {
      lockBtn.classList.toggle('active', !theme.locked);
      lockBtn.querySelector('.icon-locked')?.classList.toggle('hidden', !theme.locked);
      lockBtn.querySelector('.icon-unlocked')?.classList.toggle('hidden', Boolean(theme.locked));
      lockBtn.title = theme.locked ? 'Открепить для перемещения' : 'Закрепить позицию';
    }
    if (ghostBtn) {
      ghostBtn.classList.toggle('active', Boolean(isGhost));
    }

    updateLyricLine();
  }

  function updateMarquee(waitForTransition = false) {
    clearTimeout(marqueeTimer);
    marqueeTimer = null;
    if (!expTitle) return;
    expTitle.classList.remove('is-marquee');
    expTitle.style.removeProperty('--marquee-shift');
    if (!stage || stage.dataset.state !== 'expanded') return;
    const delay = waitForTransition ? 350 : 60;
    marqueeTimer = setTimeout(() => {
      marqueeTimer = null;
      requestAnimationFrame(() => {
        if (!expTitle || !stage || stage.dataset.state !== 'expanded') return;
        const parent = expTitle.parentElement;
        if (!parent) return;
        const avail = parent.clientWidth;
        if (avail < 70) return;
        const overflow = expTitle.scrollWidth - avail;
        if (overflow > 8) {
          const shift = Math.min(overflow + 12, expTitle.scrollWidth);
          expTitle.style.setProperty('--marquee-shift', `${-shift}px`);
          expTitle.classList.add('is-marquee');
        }
      });
    }, delay);
  }

  function updateLyricLine() {
    if (!lyricLineEl) return;
    const text = String(state.lyricLine || '').trim();
    const shouldShow = Boolean(theme.showLyrics && text);
    lyricLineEl.textContent = shouldShow ? text : '';
    lyricLineEl.classList.toggle('hidden', !shouldShow);
  }

  function syncExpandedFields() {
    if (!isSeeking) {
      const pct = Math.max(0, Math.min(100, Number(state.progress) || 0));
      if (progressSlider) {
        progressSlider.value = String(pct);
        progressSlider.style.setProperty('--cap-progress', `${pct}%`);
      }
    }
    const cur = Math.max(0, Number(state.currentTime) || 0);
    const dur = Math.max(0, Number(state.duration) || 0);
    const curStr = formatTime(cur);
    const remStr = `-${formatTime(Math.max(0, dur - cur))}`;
    if (timeCurEl && timeCurEl.textContent !== curStr) timeCurEl.textContent = curStr;
    if (timeRemEl && timeRemEl.textContent !== remStr) timeRemEl.textContent = remStr;
    updateLyricLine();
  }

  function applyStateToDOM() {
    const title = state.title || 'Ничего не играет';
    const artist = state.artist || 'GlassPlayer';
    const sig = `${title}|${artist}`;
    const trackChanged = lastTrackSignature && sig !== lastTrackSignature && title !== 'Ничего не играет';
    lastTrackSignature = sig;

    if (compactTitle && compactTitle.textContent !== title) compactTitle.textContent = title;
    if (compactArtist && compactArtist.textContent !== artist) compactArtist.textContent = artist;
    if (expTitle && expTitle.textContent !== title) {
      expTitle.textContent = title;
      if (stage && stage.dataset.state === 'expanded') updateMarquee();
    }
    if (expArtist && expArtist.textContent !== artist) expArtist.textContent = artist;

    if (state.coverUrl) {
      if (compactCover && compactCover.src !== state.coverUrl) compactCover.src = state.coverUrl;
      if (expCover && expCover.src !== state.coverUrl) expCover.src = state.coverUrl;
      const nextCoverCss = `url("${String(state.coverUrl).replace(/"/g, '%22')}")`;
      if (document.documentElement.style.getPropertyValue('--cap-cover-image') !== nextCoverCss) {
        document.documentElement.style.setProperty('--cap-cover-image', nextCoverCss);
      }
    } else if (document.documentElement.style.getPropertyValue('--cap-cover-image') !== 'none') {
      document.documentElement.style.setProperty('--cap-cover-image', 'none');
    }

    const playing = Boolean(state.isPlaying);
    if (eqEl) eqEl.classList.toggle('is-playing', playing);
    if (playIcon) playIcon.classList.toggle('hidden', playing);
    if (pauseIcon) pauseIcon.classList.toggle('hidden', !playing);

    const isExpanded = Boolean(stage && stage.dataset.state === 'expanded');
    if (isExpanded) {
      syncExpandedFields();
    } else if (theme.slimIdle && slimFill && !isSeeking) {
      const pct = Math.max(0, Math.min(100, Number(state.progress) || 0));
      slimFill.style.width = `${pct}%`;
    }

    if (likeBtn) {
      const liked = Boolean(state.liked);
      likeBtn.classList.toggle('liked', liked);
      likeBtn.setAttribute('aria-pressed', String(liked));
      const svg = likeBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', liked ? 'currentColor' : 'none');
    }

    if (shuffleBtn) {
      shuffleBtn.classList.toggle('active', Boolean(state.shuffle));
      shuffleBtn.setAttribute('aria-pressed', String(Boolean(state.shuffle)));
    }

    if (repeatBtn) {
      const mode = state.repeatMode || 'off';
      repeatBtn.dataset.repeatMode = mode;
      repeatBtn.classList.toggle('active', mode !== 'off');
      repeatBtn.title = mode === 'one' ? 'Повтор трека' : mode === 'all' ? 'Повтор очереди' : 'Повтор выключен';
    }

    const fbNonce = Number(state.volFeedbackNonce) || 0;
    if (fbNonce > lastVolFeedbackNonce) {
      lastVolFeedbackNonce = fbNonce;
      showVolumeHud(state.volume, Boolean(state.muted));
    }

    if (trackChanged && theme.peekOnTrack && !isHovering && !lockedPreviewState) {
      clearTimeout(peekTimer);
      setVisualState('peek');
      peekTimer = setTimeout(() => {
        if (!isHovering) setVisualState('idle');
      }, 2600);
    }
  }

  function showVolumeHud(vol, isMuted = false) {
    if (!volHud || !volHudVal) return;
    const rounded = Math.max(0, Math.min(100, Math.round(Number(vol) || 0)));
    const mutedState = Boolean(isMuted) || rounded <= 0;
    volHudVal.textContent = mutedState ? 'Звук выкл' : `${rounded}%`;
    volHud.classList.toggle('is-muted', mutedState);
    if (volHudIcon) {
      volHudIcon.innerHTML = mutedState
        ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>'
        : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>';
    }
    volHud.classList.add('is-visible');
    clearTimeout(volHudTimer);
    volHudTimer = setTimeout(() => volHud.classList.remove('is-visible'), 1200);
  }

  function enterHover() {
    if (isGhost) return;
    isHovering = true;
    clearTimeout(leaveTimer);
    clearTimeout(peekTimer);
    setCapture(true);
    setVisualState('expanded');
  }

  function scheduleLeave() {
    isHovering = false;
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => {
      if (isHovering || isDragging || isSeeking) return;
      setVisualState('idle');
      setCapture(false);
    }, 220);
  }

  if (shell) {
    shell.addEventListener('mouseenter', enterHover);
    shell.addEventListener('pointerenter', enterHover);
    shell.addEventListener('mouseleave', (e) => {
      // Guard against synthetic Win32 WM_MOUSELEAVE fired when toggling WS_EX_TRANSPARENT
      if (e && typeof e.clientX === 'number' && isCursorInsideCapsule(e.clientX, e.clientY)) return;
      scheduleLeave();
    });
    shell.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'width' && stage && stage.dataset.state === 'expanded') {
        updateMarquee(false);
      }
    });
    shell.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 5 : -5;
      state.volume = Math.max(0, Math.min(100, (Number(state.volume) || 0) + delta));
      showVolumeHud(state.volume);
      if (api) api.sendAction({ type: 'volume-delta', delta });
    }, { passive: false });

    shell.addEventListener('mousedown', (e) => {
      if (theme.locked || e.button !== 0) return;
      if (e.target.closest('button, input, a')) return;
      isPointerDown = true;
      isDragging = false;
      dragStartX = e.screenX;
      dragStartY = e.screenY;
      dragLastX = e.screenX;
      dragLastY = e.screenY;
      setCapture(true);
      e.preventDefault();
    });
  }

  if (wakeLip) {
    wakeLip.addEventListener('mouseenter', enterHover);
  }

  document.addEventListener('mousemove', (e) => {
    if (isPointerDown && !isDragging) {
      const dist = Math.hypot(e.screenX - dragStartX, e.screenY - dragStartY);
      if (dist >= 4) {
        isDragging = true;
        if (stage) stage.dataset.dragging = 'true';
        if (api && typeof api.startDrag === 'function') api.startDrag();
      } else {
        return;
      }
    }
    if (isDragging) {
      if (api && typeof api.moveDrag === 'function') {
        if (!dragRafId) {
          dragRafId = requestAnimationFrame(() => {
            dragRafId = 0;
            if (isDragging) api.moveDrag();
          });
        }
      } else {
        const dx = e.screenX - dragLastX;
        const dy = e.screenY - dragLastY;
        dragLastX = e.screenX;
        dragLastY = e.screenY;
        if ((dx || dy) && api) api.dragDelta(dx, dy);
      }
      return;
    }
    if (isGhost) return;
    if (isCursorInsideCapsule(e.clientX, e.clientY)) {
      enterHover();
    } else if (isHovering && !isSeeking) {
      scheduleLeave();
    }
  });

  document.addEventListener('mouseleave', () => {
    if (!isDragging && !isPointerDown && !isSeeking) scheduleLeave();
  });

  window.addEventListener('mouseup', () => {
    if (!isPointerDown && !isDragging) return;
    const wasDragging = isDragging;
    isPointerDown = false;
    isDragging = false;
    if (dragRafId) {
      cancelAnimationFrame(dragRafId);
      dragRafId = 0;
    }
    if (wasDragging) {
      if (api && typeof api.endDrag === 'function') api.endDrag();
      if (api) api.snapAnchor();
      else if (stage) stage.dataset.dragging = 'false';
    }
  });

  // Action buttons
  const bindAct = (el, type) => {
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (api) {
        api.sendAction({ type });
      } else if (type === 'play-pause') {
        state.isPlaying = !state.isPlaying;
        applyStateToDOM();
      } else if (type === 'toggle-like') {
        state.liked = !state.liked;
        applyStateToDOM();
      } else if (type === 'toggle-shuffle') {
        state.shuffle = !state.shuffle;
        applyStateToDOM();
      } else if (type === 'toggle-repeat') {
        state.repeatMode = state.repeatMode === 'off' ? 'all' : state.repeatMode === 'all' ? 'one' : 'off';
        applyStateToDOM();
      } else if (type === 'toggle-lock') {
        theme.locked = !theme.locked;
        applyThemeToDOM();
      } else if (type === 'toggle-ghost') {
        isGhost = !isGhost;
        applyThemeToDOM();
      }
    });
  };

  bindAct(playBtn, 'play-pause');
  bindAct(prevBtn, 'prev');
  bindAct(nextBtn, 'next');
  bindAct(shuffleBtn, 'toggle-shuffle');
  bindAct(repeatBtn, 'toggle-repeat');
  bindAct(likeBtn, 'toggle-like');
  bindAct(lockBtn, 'toggle-lock');
  bindAct(ghostBtn, 'toggle-ghost');
  bindAct(miniBtn, 'open-mini');
  bindAct(restoreBtn, 'restore-main');

  if (progressSlider) {
    progressSlider.addEventListener('input', () => {
      isSeeking = true;
      const pct = Math.max(0, Math.min(100, parseFloat(progressSlider.value) || 0));
      progressSlider.style.setProperty('--cap-progress', `${pct}%`);
      if (slimFill) slimFill.style.width = `${pct}%`;
      if (state.duration > 0) {
        const cur = (pct / 100) * state.duration;
        if (timeCurEl) timeCurEl.textContent = formatTime(cur);
        if (timeRemEl) timeRemEl.textContent = `-${formatTime(Math.max(0, state.duration - cur))}`;
      }
    });
    progressSlider.addEventListener('change', () => {
      isSeeking = false;
      const pct = Math.max(0, Math.min(100, parseFloat(progressSlider.value) || 0));
      if (api) api.sendAction({ type: 'seek-percent', percent: pct });
    });
  }

  if (api) {
    api.onStateUpdate((incoming) => {
      state = { ...state, ...(incoming || {}) };
      applyStateToDOM();
    });
    api.onThemeUpdate((incoming) => {
      theme = { ...theme, ...(incoming || {}) };
      applyThemeToDOM();
    });
    api.onGhostChanged((ghostFlag) => {
      isGhost = Boolean(ghostFlag);
      if (isGhost) pointerCaptured = false;
      applyThemeToDOM();
    });
    api.onDockSettled?.((payload) => {
      if (payload && payload.anchor) theme.anchor = payload.anchor;
      if (stage) stage.dataset.dragging = 'false';
      applyThemeToDOM();
    });
    api.onLifecyclePhase?.((phase) => {
      if (!shellWrap) return;
      shellWrap.classList.remove('is-entering', 'is-exiting');
      if (phase === 'entering') {
        void shellWrap.offsetWidth;
        shellWrap.classList.add('is-entering');
      } else if (phase === 'exiting') {
        shellWrap.classList.add('is-exiting');
      }
    });
  } else {
    // Browser Preview Mode (for visual QA)
    const params = new URLSearchParams(window.location.search);
    document.body.classList.add('is-browser-preview');

    const tone = params.get('tone') === 'light' ? 'light' : 'dark';
    document.body.dataset.previewTone = tone;

    theme.shape = params.get('shape') === 'pill' ? 'pill' : 'drop';
    theme.anchor = ['top-center', 'top-left', 'top-right', 'bottom-center'].includes(params.get('anchor'))
      ? params.get('anchor')
      : 'top-center';
    theme.surface = ['sync', 'cover', 'oled', 'glass', 'custom'].includes(params.get('surface'))
      ? params.get('surface')
      : 'sync';
    theme.slimIdle = params.get('slim') === '1' || params.get('slim') === 'true';
    isGhost = params.get('ghost') === '1' || params.get('ghost') === 'true';
    theme.tone = tone;

    if (tone === 'light') {
      theme.bg1 = '#eef2fa';
      theme.bg2 = '#d7e0f0';
      theme.text = '#141826';
      theme.accent = '#2563eb';
      theme.onAccent = '#ffffff';
    } else {
      theme.bg1 = '#161724';
      theme.bg2 = '#0a0b12';
      theme.text = '#f5f5f7';
      theme.accent = '#f43f5e';
      theme.onAccent = '#ffffff';
    }

    state = {
      title: 'Midnight Reflections — Extended Mix',
      artist: 'Glass Collective',
      isPlaying: true,
      progress: 42,
      currentTime: 84,
      duration: 215,
      liked: true,
      shuffle: true,
      repeatMode: 'one',
      volume: 78,
      coverUrl: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4f46e5"/><stop offset="0.55" stop-color="#ec4899"/><stop offset="1" stop-color="#0ea5e9"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><circle cx="60" cy="60" r="24" fill="rgba(255,255,255,0.18)"/><circle cx="60" cy="60" r="8" fill="rgba(255,255,255,0.75)"/></svg>'),
      lyricLine: 'Огни ночного города плывут сквозь тишину'
    };

    const reqState = params.get('state');
    if (reqState && ['idle', 'peek', 'expanded'].includes(reqState)) {
      lockedPreviewState = reqState;
      setVisualState(reqState);
    }
  }

  applyThemeToDOM();
  applyStateToDOM();
  if (stage && stage.dataset.state === 'expanded') {
    updateMarquee(false);
  }
})();
