/* ==========================================================================
   GlassPlayer Flagship Site — Interactive Engine
   1. Real Web Audio API Ambient Synth + Live DSP Chain (5-Band EQ, Pro Bass,
      Reverb, Lo-Fi Filter, Speed/Pitch, 8D Stereo Auto-Panner, FFT Analyser)
   2. Live Interactive Hero GlassPlayer Window (Tabs, Themes, Queue, Scrubber)
   3. Live Visual Studio 2.0 Lab with Real WCAG 2.1 Composite Contrast Math
   4. Synced Lyrics Demo, Friend Activity Listen-Along, Smooth Scroll Reveals
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Demo Data (Clearly labeled interactive preview) ---------- */
  const DEMO_TRACKS = [
    {
      id: 'mercury',
      title: 'Mercury Refraction',
      artist: 'Kaito Vance',
      source: 'SoundCloud Direct',
      duration: 214,
      cover: './assets/cover-1.jpg',
      chords: [
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 392.0],
        [164.81, 196.0, 246.94, 329.63]
      ],
      lyrics: [
        'Сквозь тонкий лёд расходится сигнал',
        'Частоты тают в матовом стекле',
        'Без лишних стен, без шума и преград',
        'Ночной эфир ложится в тишине'
      ]
    },
    {
      id: 'monolith',
      title: 'Amber Monolith (Slowed)',
      artist: 'Sora & Nocturne',
      source: 'Spotify Stream',
      duration: 188,
      cover: './assets/cover-2.jpg',
      chords: [
        [196.0, 233.08, 293.66, 349.23],
        [155.56, 196.0, 233.08, 293.66],
        [174.61, 207.65, 261.63, 349.23],
        [146.83, 174.61, 220.0, 293.66]
      ],
      lyrics: [
        'Тёплый винил отражается в воде',
        'Янтарный свет скользит по глубине',
        'Ползунок баса качает горизонт',
        'Вся комната становится волной'
      ]
    },
    {
      id: 'quartz',
      title: 'Velvet Horizon 04',
      artist: 'Lina Mirelle',
      source: 'SoundCloud Direct',
      duration: 242,
      cover: './assets/cover-3.jpg',
      chords: [
        [246.94, 293.66, 369.99, 440.0],
        [196.0, 246.94, 293.66, 369.99],
        [220.0, 261.63, 329.63, 440.0],
        [185.0, 220.0, 277.18, 369.99]
      ],
      lyrics: [
        'Три слоя света на тёмном бархате',
        'Контраст выверен до каждой линии',
        'Один клик — и друзья уже в сети',
        'Слушаем вместе на одной волне'
      ]
    }
  ];

  const SITE_THEMES = {
    obsidian: {
      wallpaper: './assets/wallpaper-velvet.jpg',
      mode: 'dark',
      label: 'Obsidian'
    },
    ocean: {
      wallpaper: './assets/wallpaper-ocean.jpg',
      mode: 'dark',
      label: 'Midnight Ocean'
    },
    amber: {
      wallpaper: './assets/wallpaper-amber.jpg',
      mode: 'dark',
      label: 'Amber Vinyl'
    },
    porcelain: {
      wallpaper: './assets/wallpaper-ocean.jpg',
      mode: 'porcelain',
      label: 'Porcelain Light'
    }
  };

  const STUDIO_PRESETS = {
    obsidian: {
      name: 'Obsidian',
      bg1: '#151423',
      bg2: '#090a10',
      cardHex: '#1a1b2a',
      playerHex: '#11121d',
      accent: '#d8b4fe',
      wallpaper: './assets/wallpaper-velvet.jpg',
      transparency: 42,
      blur: 14,
      radius: 16
    },
    velvet: {
      name: 'Velvet Dusk',
      bg1: '#23132b',
      bg2: '#0d0914',
      cardHex: '#281834',
      playerHex: '#180f22',
      accent: '#f4a5d6',
      wallpaper: './assets/wallpaper-velvet.jpg',
      transparency: 48,
      blur: 16,
      radius: 18
    },
    ocean: {
      name: 'Midnight Ocean',
      bg1: '#0c1f33',
      bg2: '#070e19',
      cardHex: '#11263d',
      playerHex: '#0a1829',
      accent: '#67e8f9',
      wallpaper: './assets/wallpaper-ocean.jpg',
      transparency: 45,
      blur: 12,
      radius: 16
    },
    porcelain: {
      name: 'Porcelain Frost',
      bg1: '#e6ecf6',
      bg2: '#d5dfef',
      cardHex: '#f8faff',
      playerHex: '#eef3fc',
      accent: '#4f46e5',
      wallpaper: './assets/wallpaper-ocean.jpg',
      transparency: 26,
      blur: 18,
      radius: 16
    },
    amber: {
      name: 'Amber Vinyl',
      bg1: '#261a0e',
      bg2: '#100b07',
      cardHex: '#2b1e12',
      playerHex: '#19110a',
      accent: '#f7c580',
      wallpaper: './assets/wallpaper-amber.jpg',
      transparency: 40,
      blur: 10,
      radius: 14
    },
    sakura: {
      name: 'Sakura Haze',
      bg1: '#2a1622',
      bg2: '#120a10',
      cardHex: '#331d2b',
      playerHex: '#1d1018',
      accent: '#fda4af',
      wallpaper: './assets/wallpaper-velvet.jpg',
      transparency: 52,
      blur: 18,
      radius: 20
    }
  };

  const DSP_PRESETS = {
    original: { label: 'Original', eq: [0, 0, 0, 0, 0], bass: 0, bassFreq: 55, speed: 1.0, reverb: 0.14, spatial: false, lofi: false },
    slowed: { label: 'Slowed + Reverb', eq: [2, 1, -1, 1, 2], bass: 4, bassFreq: 55, speed: 0.84, reverb: 0.62, spatial: false, lofi: false },
    nightcore: { label: 'Nightcore 1.25×', eq: [1, 0, 1, 3, 4], bass: 2, bassFreq: 100, speed: 1.24, reverb: 0.12, spatial: false, lofi: false },
    bass808: { label: '808 Bass Slam', eq: [7, 3, -1, 1, 2], bass: 14, bassFreq: 55, speed: 1.0, reverb: 0.18, spatial: false, lofi: false },
    lofi: { label: 'Lo-Fi Tape', eq: [3, 2, -2, -5, -7], bass: 3, bassFreq: 100, speed: 0.94, reverb: 0.35, spatial: false, lofi: true },
    spatial8d: { label: '8D Spatial', eq: [2, 0, 1, 2, 3], bass: 5, bassFreq: 55, speed: 1.0, reverb: 0.50, spatial: true, lofi: false }
  };

  /* ---------- WCAG 2.1 Composite Contrast Math (Matches theme-engine.js) ---------- */
  function hexToRgb(hex) {
    const clean = String(hex || '#111218').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function mixRgb(fg, bg, alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    return {
      r: Math.round(fg.r * a + bg.r * (1 - a)),
      g: Math.round(fg.g * a + bg.g * (1 - a)),
      b: Math.round(fg.b * a + bg.b * (1 - a))
    };
  }

  function relLuminance(rgb) {
    const chan = [rgb.r, rgb.g, rgb.b].map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
  }

  function contrastRatio(rgbA, rgbB) {
    const l1 = relLuminance(rgbA);
    const l2 = relLuminance(rgbB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function pickReadableInk(surfaceRgb) {
    const white = { r: 245, g: 247, b: 252 };
    const dark = { r: 15, g: 18, b: 28 };
    const cWhite = contrastRatio(surfaceRgb, white);
    const cDark = contrastRatio(surfaceRgb, dark);
    return cWhite >= cDark
      ? { hex: '#f5f7fc', muted: 'rgba(245,247,252,0.72)', rgb: white, ratio: cWhite, isLight: false }
      : { hex: '#0f121c', muted: 'rgba(15,18,28,0.68)', rgb: dark, ratio: cDark, isLight: true };
  }

  /* ---------- Real Web Audio API Demo Synth + DSP Chain ---------- */
  class DemoAudioEngine {
    constructor() {
      this.ctx = null;
      this.isPlaying = false;
      this.trackIndex = 0;
      this.chordStep = 0;
      this.stepTimer = null;
      this.panPhase = 0;
      this.panFrame = null;

      this.state = {
        eq: [0, 0, 0, 0, 0],
        bass: 0,
        bassFreq: 55,
        speed: 1.0,
        reverb: 0.14,
        spatial: false,
        lofi: false,
        preset: 'original'
      };
    }

    ensureContext() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.inputGain = this.ctx.createGain();
      this.inputGain.gain.value = 0.42;

      const freqs = [60, 230, 910, 3600, 14000];
      this.eqFilters = freqs.map((f, idx) => {
        const filter = this.ctx.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
        filter.frequency.value = f;
        filter.Q.value = 1.1;
        filter.gain.value = this.state.eq[idx];
        return filter;
      });

      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = this.state.bassFreq;
      this.bassFilter.gain.value = this.state.bass;

      this.lofiFilter = this.ctx.createBiquadFilter();
      this.lofiFilter.type = 'lowpass';
      this.lofiFilter.frequency.value = 18000;

      // Subtle delay-based reverb tail
      this.dryGain = this.ctx.createGain();
      this.wetGain = this.ctx.createGain();
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.24;
      this.feedbackGain = this.ctx.createGain();
      this.feedbackGain.gain.value = 0.34;

      this.panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.65;

      // Wire chain
      let node = this.inputGain;
      this.eqFilters.forEach(f => {
        node.connect(f);
        node = f;
      });
      node.connect(this.bassFilter);
      this.bassFilter.connect(this.lofiFilter);

      this.lofiFilter.connect(this.dryGain);
      this.lofiFilter.connect(this.delayNode);
      this.delayNode.connect(this.feedbackGain);
      this.feedbackGain.connect(this.delayNode);
      this.delayNode.connect(this.wetGain);

      const postMix = this.panner || this.analyser;
      this.dryGain.connect(postMix);
      this.wetGain.connect(postMix);
      if (this.panner) {
        this.panner.connect(this.analyser);
      }
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyDspParams();
    }

    applyDspParams() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.eqFilters.forEach((f, i) => {
        f.gain.setTargetAtTime(this.state.eq[i] || 0, now, 0.04);
      });
      this.bassFilter.frequency.setTargetAtTime(this.state.bassFreq, now, 0.04);
      this.bassFilter.gain.setTargetAtTime(this.state.bass * 0.7, now, 0.04);
      this.lofiFilter.frequency.setTargetAtTime(this.state.lofi ? 2200 : 18500, now, 0.06);
      this.wetGain.gain.setTargetAtTime(this.state.reverb * 0.65, now, 0.05);
      this.dryGain.gain.setTargetAtTime(1.0 - this.state.reverb * 0.25, now, 0.05);
      if (this.panner && !this.state.spatial) {
        this.panner.pan.setTargetAtTime(0, now, 0.08);
      }
    }

    triggerChord() {
      if (!this.ctx || !this.isPlaying) return;
      const track = DEMO_TRACKS[this.trackIndex] || DEMO_TRACKS[0];
      const chord = track.chords[this.chordStep % track.chords.length];
      this.chordStep++;

      const now = this.ctx.currentTime;
      const speed = this.state.speed || 1.0;
      const dur = 1.85 / speed;

      // Warm sub-bass note
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.value = (chord[0] * 0.5) * speed;
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(0.32, now + 0.06);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      subOsc.connect(subGain);
      subGain.connect(this.inputGain);
      subOsc.start(now);
      subOsc.stop(now + dur + 0.05);

      // Soft glass pad voices
      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freq * speed;
        osc.detune.value = (idx - 1.5) * 4;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.095, now + 0.14 + idx * 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        osc.connect(g);
        g.connect(this.inputGain);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      });

      this.stepTimer = setTimeout(() => this.triggerChord(), Math.max(650, Math.round((1750 / speed))));
    }

    startSpatialLoop() {
      if (this.panFrame) cancelAnimationFrame(this.panFrame);
      const tick = () => {
        if (!this.isPlaying) return;
        if (this.panner && this.state.spatial && this.ctx) {
          this.panPhase += 0.022;
          this.panner.pan.setTargetAtTime(Math.sin(this.panPhase) * 0.85, this.ctx.currentTime, 0.05);
        }
        this.panFrame = requestAnimationFrame(tick);
      };
      this.panFrame = requestAnimationFrame(tick);
    }

    toggle() {
      if (this.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
      return this.isPlaying;
    }

    play() {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.isPlaying = true;
      clearTimeout(this.stepTimer);
      this.triggerChord();
      this.startSpatialLoop();
    }

    pause() {
      this.isPlaying = false;
      clearTimeout(this.stepTimer);
      if (this.panFrame) cancelAnimationFrame(this.panFrame);
    }

    getSpectrum(barCount) {
      const out = new Array(barCount).fill(0);
      if (this.isPlaying && this.analyser && this.freqData) {
        this.analyser.getByteFrequencyData(this.freqData);
        const step = Math.max(1, Math.floor((this.freqData.length * 0.65) / barCount));
        for (let i = 0; i < barCount; i++) {
          out[i] = Math.max(0.08, this.freqData[Math.min(this.freqData.length - 1, i * step)] / 255);
        }
      } else {
        const t = performance.now() * 0.0014;
        for (let i = 0; i < barCount; i++) {
          const wave = Math.sin(t + i * 0.42) * 0.5 + 0.5;
          const eqBoost = this.state.eq[Math.min(4, Math.floor((i / barCount) * 5))] || 0;
          out[i] = Math.max(0.08, Math.min(0.95, 0.14 + wave * 0.22 + (eqBoost / 30)));
        }
      }
      return out;
    }
  }

  const audio = new DemoAudioEngine();

  /* ---------- Utilities ---------- */
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function updateSliderFill(el) {
    if (!el) return;
    const min = parseFloat(el.min) || 0;
    const max = parseFloat(el.max) || 100;
    const val = parseFloat(el.value) || 0;
    const pct = ((val - min) / (max - min)) * 100;
    el.style.setProperty('--pct', `${pct.toFixed(1)}%`);
  }

  /* ---------- 1. Sticky Header & Subtle Backdrop Parallax ---------- */
  const header = document.getElementById('site-header');
  const backdropImg = document.getElementById('site-backdrop-img');

  window.addEventListener('scroll', () => {
    if (header) {
      header.classList.toggle('is-scrolled', window.scrollY > 24);
    }
  }, { passive: true });

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.addEventListener('pointermove', (e) => {
      if (!backdropImg) return;
      const x = (e.clientX / window.innerWidth - 0.5) * -14;
      const y = (e.clientY / window.innerHeight - 0.5) * -10;
      backdropImg.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(1.06)`;
    }, { passive: true });
  }

  /* ---------- 2. Hero Interactive GlassPlayer Window ---------- */
  const appWindow = document.getElementById('hero-app-window');
  const appWindowBg = document.getElementById('hero-window-bg');
  const heroThemeBtns = document.querySelectorAll('[data-site-theme-btn]');
  const winTabs = document.querySelectorAll('[data-win-tab]');
  const winPanels = document.querySelectorAll('[data-win-panel]');
  const queueItems = document.querySelectorAll('[data-demo-track]');
  const playButtons = document.querySelectorAll('[data-toggle-play]');
  const progressSlider = document.getElementById('hero-progress');
  const elapsedEl = document.getElementById('hero-time-elapsed');
  const totalEl = document.getElementById('hero-time-total');

  let currentProgress = 68; // seconds
  let lyricTick = 0;

  function applySiteTheme(themeKey) {
    const cfg = SITE_THEMES[themeKey] || SITE_THEMES.obsidian;
    document.documentElement.setAttribute('data-site-theme', themeKey);
    if (appWindow) appWindow.setAttribute('data-mode', cfg.mode);
    if (backdropImg && cfg.wallpaper) backdropImg.src = cfg.wallpaper;
    if (appWindowBg && cfg.wallpaper) appWindowBg.src = cfg.wallpaper;

    heroThemeBtns.forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.siteThemeBtn === themeKey);
    });
  }

  heroThemeBtns.forEach(btn => {
    btn.addEventListener('click', () => applySiteTheme(btn.dataset.siteThemeBtn));
  });

  winTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.winTab;
      winTabs.forEach(t => {
        const active = t.dataset.winTab === target;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      winPanels.forEach(p => p.classList.toggle('is-active', p.dataset.winPanel === target));
    });
  });

  function renderActiveTrack(index) {
    const track = DEMO_TRACKS[index] || DEMO_TRACKS[0];
    audio.trackIndex = index;
    currentProgress = Math.min(currentProgress, track.duration - 10);

    const heroCover = document.getElementById('hero-track-cover');
    const heroTitle = document.getElementById('hero-track-title');
    const heroArtist = document.getElementById('hero-track-artist');
    const heroSource = document.getElementById('hero-track-source');
    const barCover = document.getElementById('bar-track-cover');
    const barTitle = document.getElementById('bar-track-title');
    const barArtist = document.getElementById('bar-track-artist');
    const discordCover = document.getElementById('discord-cover');
    const discordTitle = document.getElementById('discord-title');
    const discordSub = document.getElementById('discord-sub');

    if (heroCover) heroCover.src = track.cover;
    if (heroTitle) heroTitle.textContent = track.title;
    if (heroArtist) heroArtist.textContent = track.artist;
    if (heroSource) heroSource.textContent = track.source;
    if (barCover) barCover.src = track.cover;
    if (barTitle) barTitle.textContent = track.title;
    if (barArtist) barArtist.textContent = track.artist;
    if (discordCover) discordCover.src = track.cover;
    if (discordTitle) discordTitle.textContent = track.title;
    if (discordSub) discordSub.textContent = `by ${track.artist} · GlassPlayer v1.22.2`;

    if (progressSlider) {
      progressSlider.max = String(track.duration);
      progressSlider.value = String(currentProgress);
      updateSliderFill(progressSlider);
    }
    if (elapsedEl) elapsedEl.textContent = formatTime(currentProgress);
    if (totalEl) totalEl.textContent = formatTime(track.duration);

    queueItems.forEach(item => {
      item.classList.toggle('is-playing', Number(item.dataset.demoTrack) === index);
    });

    renderLyrics(track);
  }

  function renderLyrics(track) {
    const container = document.getElementById('lyrics-demo-stage');
    if (!container) return;
    const activeIdx = lyricTick % track.lyrics.length;
    container.innerHTML = track.lyrics
      .map((line, i) => `<div class="lyric-line${i === activeIdx ? ' is-current' : ''}">${line}</div>`)
      .join('');
  }

  function syncPlayButtons() {
    const playing = audio.isPlaying;
    playButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(playing));
      const iconPlay = btn.querySelector('.icon-play');
      const iconPause = btn.querySelector('.icon-pause');
      const label = btn.querySelector('.play-label');
      if (iconPlay) iconPlay.style.display = playing ? 'none' : 'block';
      if (iconPause) iconPause.style.display = playing ? 'block' : 'none';
      if (label) label.textContent = playing ? 'Пауза (демо-звук)' : 'Послушать демо';
    });
    const dspPlayLabel = document.getElementById('dsp-play-label');
    if (dspPlayLabel) dspPlayLabel.textContent = playing ? 'Пауза DSP' : 'Включить демо-звук';
  }

  playButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      audio.toggle();
      syncPlayButtons();
    });
  });

  queueItems.forEach(item => {
    item.addEventListener('click', () => {
      const idx = Number(item.dataset.demoTrack) || 0;
      currentProgress = 24;
      renderActiveTrack(idx);
      if (!audio.isPlaying) {
        audio.play();
        syncPlayButtons();
      }
    });
  });

  document.querySelectorAll('[data-listen-along]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.listenAlong) || 0;
      currentProgress = 42;
      renderActiveTrack(idx);
      if (!audio.isPlaying) {
        audio.play();
        syncPlayButtons();
      }
      const heroEl = document.getElementById('hero-app-window');
      if (heroEl && btn.dataset.scrollHero === 'true') {
        heroEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });

  const prevBtn = document.getElementById('hero-prev-btn');
  const nextBtn = document.getElementById('hero-next-btn');
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      currentProgress = 12;
      renderActiveTrack((audio.trackIndex + DEMO_TRACKS.length - 1) % DEMO_TRACKS.length);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      currentProgress = 12;
      renderActiveTrack((audio.trackIndex + 1) % DEMO_TRACKS.length);
    });
  }

  if (progressSlider) {
    progressSlider.addEventListener('input', () => {
      currentProgress = Number(progressSlider.value) || 0;
      if (elapsedEl) elapsedEl.textContent = formatTime(currentProgress);
      updateSliderFill(progressSlider);
    });
  }

  // Advance scrubber + synced lyrics gently
  setInterval(() => {
    const track = DEMO_TRACKS[audio.trackIndex] || DEMO_TRACKS[0];
    if (audio.isPlaying) {
      currentProgress += audio.state.speed || 1;
      if (currentProgress >= track.duration) currentProgress = 0;
      if (progressSlider) {
        progressSlider.value = String(Math.floor(currentProgress));
        updateSliderFill(progressSlider);
      }
      if (elapsedEl) elapsedEl.textContent = formatTime(currentProgress);
    }
    lyricTick++;
    renderLyrics(track);
  }, 2400);

  /* ---------- 3. Visual Studio 2.0 Interactive Lab ---------- */
  const studioState = { ...STUDIO_PRESETS.obsidian };

  const studioStage = document.getElementById('studio-stage');
  const studioWpImg = document.getElementById('studio-stage-wp');
  const transSlider = document.getElementById('studio-transparency');
  const blurSlider = document.getElementById('studio-blur');
  const radiusSlider = document.getElementById('studio-radius');

  function applyStudioState() {
    if (!studioStage) return;

    // Honest glass transparency math: 0% = opaque (~0.84), 100% = sheer glass (~0.14)
    const t = Math.max(0, Math.min(100, studioState.transparency)) / 100;
    const cardAlpha = 0.84 - t * 0.70;
    const playerAlpha = 0.90 - t * 0.56;

    const bgRgb = mixRgb(hexToRgb(studioState.bg1), hexToRgb(studioState.bg2), 0.5);
    const cardRgb = hexToRgb(studioState.cardHex);
    const playerRgb = hexToRgb(studioState.playerHex);
    const accentRgb = hexToRgb(studioState.accent);

    const effectiveCard = mixRgb(cardRgb, bgRgb, cardAlpha);
    const effectivePlayer = mixRgb(playerRgb, bgRgb, playerAlpha);

    const cardInk = pickReadableInk(effectiveCard);
    const playerInk = pickReadableInk(effectivePlayer);
    const pageInk = pickReadableInk(bgRgb);
    const onAccent = pickReadableInk(accentRgb);

    const minRatio = Math.min(cardInk.ratio, playerInk.ratio, pageInk.ratio);
    const grade = minRatio >= 7 ? 'AAA' : minRatio >= 4.5 ? 'AA' : 'Check';

    studioStage.style.setProperty('--studio-bg-1', studioState.bg1);
    studioStage.style.setProperty('--studio-bg-2', studioState.bg2);
    studioStage.style.setProperty('--studio-card-bg', `rgba(${cardRgb.r}, ${cardRgb.g}, ${cardRgb.b}, ${cardAlpha.toFixed(2)})`);
    studioStage.style.setProperty('--studio-player-bg', `rgba(${playerRgb.r}, ${playerRgb.g}, ${playerRgb.b}, ${playerAlpha.toFixed(2)})`);
    studioStage.style.setProperty('--studio-text', cardInk.hex);
    studioStage.style.setProperty('--studio-text-muted', cardInk.muted);
    studioStage.style.setProperty('--studio-accent', studioState.accent);
    studioStage.style.setProperty('--studio-on-accent', onAccent.hex);
    studioStage.style.setProperty('--studio-edge', cardInk.isLight ? 'rgba(15,18,28,0.14)' : 'rgba(255,255,255,0.15)');
    studioStage.style.setProperty('--studio-blur', `${studioState.blur}px`);
    studioStage.style.setProperty('--studio-radius', `${studioState.radius}px`);

    if (studioWpImg && studioState.wallpaper) {
      studioWpImg.src = studioState.wallpaper;
    }

    const transVal = document.getElementById('studio-trans-val');
    const blurVal = document.getElementById('studio-blur-val');
    const radVal = document.getElementById('studio-radius-val');
    const gradeBadge = document.getElementById('wcag-grade-pill');
    const ratioLabel = document.getElementById('wcag-min-ratio');
    const metricsLabel = document.getElementById('wcag-metrics');

    if (transVal) transVal.textContent = `${studioState.transparency}%`;
    if (blurVal) blurVal.textContent = `${studioState.blur}px`;
    if (radVal) radVal.textContent = `${studioState.radius}px`;
    if (gradeBadge) gradeBadge.textContent = `WCAG ${grade}`;
    if (ratioLabel) ratioLabel.textContent = `${minRatio.toFixed(1)}:1`;
    if (metricsLabel) {
      metricsLabel.textContent = `Card ${cardInk.ratio.toFixed(1)}:1 · Player ${playerInk.ratio.toFixed(1)}:1`;
    }

    if (transSlider) { transSlider.value = String(studioState.transparency); updateSliderFill(transSlider); }
    if (blurSlider) { blurSlider.value = String(studioState.blur); updateSliderFill(blurSlider); }
    if (radiusSlider) { radiusSlider.value = String(studioState.radius); updateSliderFill(radiusSlider); }
  }

  document.querySelectorAll('[data-studio-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.studioPreset;
      const preset = STUDIO_PRESETS[key];
      if (!preset) return;
      Object.assign(studioState, preset);
      document.querySelectorAll('[data-studio-preset]').forEach(b => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('[data-studio-wp]').forEach(w => w.classList.toggle('is-active', w.dataset.studioWp === preset.wallpaper));
      applyStudioState();
    });
  });

  document.querySelectorAll('[data-studio-wp]').forEach(btn => {
    btn.addEventListener('click', () => {
      studioState.wallpaper = btn.dataset.studioWp;
      document.querySelectorAll('[data-studio-wp]').forEach(b => b.classList.toggle('is-active', b === btn));
      applyStudioState();
    });
  });

  if (transSlider) {
    transSlider.addEventListener('input', () => {
      studioState.transparency = Number(transSlider.value);
      applyStudioState();
    });
  }
  if (blurSlider) {
    blurSlider.addEventListener('input', () => {
      studioState.blur = Number(blurSlider.value);
      applyStudioState();
    });
  }
  if (radiusSlider) {
    radiusSlider.addEventListener('input', () => {
      studioState.radius = Number(radiusSlider.value);
      applyStudioState();
    });
  }

  const harmonyBtn = document.getElementById('studio-harmony-btn');
  if (harmonyBtn) {
    const harmonyHues = [
      { bg1: '#141d2e', bg2: '#090c14', cardHex: '#18243b', playerHex: '#0e1624', accent: '#7dd3fc' },
      { bg1: '#231626', bg2: '#0e0911', cardHex: '#2b1b30', playerHex: '#18101c', accent: '#f0abfc' },
      { bg1: '#15241e', bg2: '#08100d', cardHex: '#1b3028', playerHex: '#0f1c17', accent: '#6ee7b7' },
      { bg1: '#291b14', bg2: '#110b08', cardHex: '#332219', playerHex: '#1d130e', accent: '#fdba74' },
      { bg1: '#eaedf5', bg2: '#dbe2f0', cardHex: '#ffffff', playerHex: '#f2f5fb', accent: '#2563eb' }
    ];
    let hIdx = 0;
    harmonyBtn.addEventListener('click', () => {
      const next = harmonyHues[hIdx % harmonyHues.length];
      hIdx++;
      Object.assign(studioState, next);
      document.querySelectorAll('[data-studio-preset]').forEach(b => b.classList.remove('is-active'));
      applyStudioState();
    });
  }

  /* ---------- 4. Studio Audio Remixer 2.0 Console ---------- */
  const eqSliders = document.querySelectorAll('[data-eq-band]');
  const bassSlider = document.getElementById('dsp-bass-slider');
  const bassValEl = document.getElementById('dsp-bass-val');
  const speedSlider = document.getElementById('dsp-speed-slider');
  const speedValEl = document.getElementById('dsp-speed-val');
  const dspStatusHud = document.getElementById('dsp-status-hud');
  const heroDspPill = document.getElementById('hero-dsp-pill');

  function syncDspUI() {
    eqSliders.forEach((s, i) => {
      const v = audio.state.eq[i] || 0;
      s.value = String(v);
      const readout = document.getElementById(`eq-val-${i}`);
      if (readout) readout.textContent = `${v > 0 ? '+' : ''}${v} dB`;
    });
    if (bassSlider) {
      bassSlider.value = String(audio.state.bass);
      updateSliderFill(bassSlider);
    }
    if (bassValEl) bassValEl.textContent = `+${audio.state.bass} dB · ${audio.state.bassFreq} Hz`;
    if (speedSlider) {
      speedSlider.value = String(Math.round(audio.state.speed * 100));
      updateSliderFill(speedSlider);
    }
    if (speedValEl) speedValEl.textContent = `${audio.state.speed.toFixed(2)}×`;

    const activePreset = DSP_PRESETS[audio.state.preset];
    const hudText = activePreset ? activePreset.label : 'Custom DSP';
    if (dspStatusHud) {
      dspStatusHud.textContent = `${hudText} · Bass +${audio.state.bass} dB (${audio.state.bassFreq}Hz)${audio.state.spatial ? ' · 8D PAN' : ''}`;
    }
    if (heroDspPill) {
      heroDspPill.textContent = `DSP: ${hudText}`;
    }

    document.querySelectorAll('[data-bass-freq]').forEach(b => {
      b.classList.toggle('is-active', Number(b.dataset.bassFreq) === audio.state.bassFreq);
    });
  }

  document.querySelectorAll('[data-dsp-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.dspPreset;
      const preset = DSP_PRESETS[key];
      if (!preset) return;
      audio.state = {
        ...audio.state,
        eq: [...preset.eq],
        bass: preset.bass,
        bassFreq: preset.bassFreq,
        speed: preset.speed,
        reverb: preset.reverb,
        spatial: preset.spatial,
        lofi: preset.lofi,
        preset: key
      };
      document.querySelectorAll('[data-dsp-preset]').forEach(b => b.classList.toggle('is-active', b === btn));
      audio.applyDspParams();
      syncDspUI();
    });
  });

  eqSliders.forEach(slider => {
    slider.addEventListener('input', () => {
      const idx = Number(slider.dataset.eqBand);
      audio.state.eq[idx] = Number(slider.value);
      audio.state.preset = 'custom';
      document.querySelectorAll('[data-dsp-preset]').forEach(b => b.classList.remove('is-active'));
      audio.applyDspParams();
      syncDspUI();
    });
  });

  if (bassSlider) {
    bassSlider.addEventListener('input', () => {
      audio.state.bass = Number(bassSlider.value);
      audio.state.preset = 'custom';
      document.querySelectorAll('[data-dsp-preset]').forEach(b => b.classList.remove('is-active'));
      audio.applyDspParams();
      syncDspUI();
    });
  }

  if (speedSlider) {
    speedSlider.addEventListener('input', () => {
      audio.state.speed = Number(speedSlider.value) / 100;
      audio.state.preset = 'custom';
      document.querySelectorAll('[data-dsp-preset]').forEach(b => b.classList.remove('is-active'));
      audio.applyDspParams();
      syncDspUI();
    });
  }

  document.querySelectorAll('[data-bass-freq]').forEach(btn => {
    btn.addEventListener('click', () => {
      audio.state.bassFreq = Number(btn.dataset.bassFreq);
      audio.applyDspParams();
      syncDspUI();
    });
  });

  /* ---------- 5. 60fps Canvas Visualizers (Hero Window + DSP Console) ---------- */
  const heroVizCanvas = document.getElementById('hero-viz-canvas');
  const dspVizCanvas = document.getElementById('dsp-spectrum-canvas');

  function drawBars(canvas, barCount, styleMode) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const accentRgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '216, 180, 254';
    const bars = audio.getSpectrum(barCount);
    const gap = Math.max(2 * dpr, w * 0.008);
    const barW = (w - gap * (barCount + 1)) / barCount;

    for (let i = 0; i < barCount; i++) {
      const amp = bars[i];
      const barH = Math.max(4 * dpr, amp * (h * (styleMode === 'dsp' ? 0.78 : 0.72)));
      const x = gap + i * (barW + gap);
      const y = h - barH;
      const alpha = 0.28 + amp * 0.68;

      ctx.fillStyle = `rgba(${accentRgb}, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      const r = Math.min(barW * 0.45, 4 * dpr);
      ctx.roundRect(x, y, barW, barH, [r, r, 0, 0]);
      ctx.fill();
    }
  }

  function animateVisualizers() {
    drawBars(heroVizCanvas, 42, 'hero');
    drawBars(dspVizCanvas, 52, 'dsp');
    requestAnimationFrame(animateVisualizers);
  }

  /* ---------- 6. Copy SHA-256 Button ---------- */
  const shaCopyBtn = document.getElementById('sha-copy-btn');
  if (shaCopyBtn) {
    shaCopyBtn.addEventListener('click', () => {
      const sha = shaCopyBtn.dataset.sha || '';
      if (navigator.clipboard && sha) {
        navigator.clipboard.writeText(sha).then(() => {
          shaCopyBtn.textContent = 'Скопировано';
          setTimeout(() => { shaCopyBtn.textContent = 'Копировать'; }, 1800);
        }).catch(() => {});
      }
    });
  }

  /* ---------- 7. Graceful Scroll Reveals (Never stuck invisible) ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('is-pre');
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

    revealEls.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.95) {
        el.classList.add('is-pre');
        io.observe(el);
      } else {
        el.classList.add('is-visible');
      }
    });
  }

  /* ---------- Initialize ---------- */
  applySiteTheme('obsidian');
  renderActiveTrack(0);
  applyStudioState();
  syncDspUI();
  syncPlayButtons();
  requestAnimationFrame(animateVisualizers);
})();
