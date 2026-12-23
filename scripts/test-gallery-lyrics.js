/**
 * Unit tests for GlassPlayer v1.24.0:
 *  - Headless Lyrics Engine snapshot, setters, offset, font scale & events
 *  - Background Gallery SFW filter, RU->EN translator, masonry distribution, web library CRUD
 *  - SVG icon CSS fix & zero-emoji static audit
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
let passed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    process.exit(1);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    process.exit(1);
  }
}

(async () => {
  // Minimal browser sandbox
  const lsStore = {};
  const dispatchedEvents = [];
  const mockLocalStorage = {
    getItem: (k) => Object.prototype.hasOwnProperty.call(lsStore, k) ? lsStore[k] : null,
    setItem: (k, v) => { lsStore[k] = String(v); },
    removeItem: (k) => { delete lsStore[k]; }
  };

  const mockWindow = {
    GP: {
      Utils: {
        parseLRC: (lrc) => String(lrc).split('\n').map(line => {
          const m = line.match(/\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)/);
          return m ? { time: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text: m[3] } : null;
        }).filter(Boolean),
        escapeHtml: (s) => String(s || '')
      },
      Theme: {
        applyTheme: () => {},
        applyBackgroundImage: () => {},
        applyMiniBackgroundImage: () => {},
        getStoredCustomTheme: () => ({}),
        commitCustomTheme: () => {},
        extractPaletteFromImage: async () => null
      }
    },
    localStorage: mockLocalStorage,
    CustomEvent: function CustomEvent(type, init) {
      this.type = type;
      this.detail = init?.detail;
    },
    dispatchEvent: (evt) => { dispatchedEvents.push(evt); },
    addEventListener: () => {},
    removeEventListener: () => {},
    showToastNotification: () => {},
    document: {
      readyState: 'complete',
      getElementById: () => null,
      addEventListener: () => {},
      documentElement: { style: { setProperty: () => {} }, classList: { contains: () => false } }
    }
  };

  global.window = mockWindow;
  global.localStorage = mockLocalStorage;
  global.CustomEvent = mockWindow.CustomEvent;
  global.document = mockWindow.document;

  eval(fs.readFileSync(path.join(rootDir, 'js/lyrics/lyrics-engine.js'), 'utf8'));
  eval(fs.readFileSync(path.join(rootDir, 'js/theme/background-gallery.js'), 'utf8'));

  const lyrics = mockWindow.GP.Lyrics;
  const gallery = mockWindow.GP.BackgroundGallery;

  test('GP.Lyrics exports headless inline APIs', () => {
    ['getLyricsSnapshot', 'ensureLyricsForTrack', 'computeActiveLineIndex', 'parsePlainTextLines',
     'setAutoSync', 'setAutoPacing', 'adjustOffset', 'setFontScale', 'selectCandidate', 'resetPinnedLyrics']
      .forEach(fn => assert.strictEqual(typeof lyrics[fn], 'function', `Missing ${fn}`));
  });

  test('parsePlainTextLines classifies headers, lines, and gaps cleanly', () => {
    const parsed = lyrics.parsePlainTextLines('[Verse 1]\nLine one\n\nПрипев\nLine two');
    assert.strictEqual(parsed.length, 5);
    assert.strictEqual(parsed[0].isSection, true);
    assert.strictEqual(parsed[1].isSection, false);
    assert.strictEqual(parsed[2].isGap, true);
    assert.strictEqual(parsed[3].isSection, true);
    assert.strictEqual(parsed[4].text, 'Line two');
  });

  test('computeActiveLineIndex respects timing and offsetSec', () => {
    const st = lyrics.getState();
    st.lrcLines = [
      { time: 5, text: 'A' },
      { time: 12, text: 'B' },
      { time: 20, text: 'C' }
    ];
    st.offsetSec = 0;
    assert.strictEqual(lyrics.computeActiveLineIndex(4), -1);
    assert.strictEqual(lyrics.computeActiveLineIndex(6), 0);
    assert.strictEqual(lyrics.computeActiveLineIndex(14), 1);
    assert.strictEqual(lyrics.computeActiveLineIndex(25), 2);
    st.offsetSec = 2; // shifted later
    assert.strictEqual(lyrics.computeActiveLineIndex(13), 0);
    st.offsetSec = 0;
  });

  test('setAutoSync, setAutoPacing, adjustOffset, setFontScale emit gp:lyrics-updated', () => {
    dispatchedEvents.length = 0;
    lyrics.setAutoSync(false);
    assert.strictEqual(lyrics.getLyricsSnapshot().autoSync, false);
    lyrics.setAutoSync(true);
    assert.strictEqual(lyrics.getLyricsSnapshot().autoSync, true);

    lyrics.setFontScale(1.2);
    assert.strictEqual(lyrics.getLyricsSnapshot().fontScale, 1.2);
    lyrics.setFontScale(99);
    assert.strictEqual(lyrics.getLyricsSnapshot().fontScale, 1.35);

    lyrics.adjustOffset(0.5);
    assert.strictEqual(lyrics.getLyricsSnapshot().offsetSec, 0.5);
    lyrics.adjustOffset(-0.5);
    assert.strictEqual(lyrics.getLyricsSnapshot().offsetSec, 0);

    const st = lyrics.getState();
    st.plainText = 'Hello world\nSecond line\nThird line\nFourth line';
    st.isTrueLrc = false;
    lyrics.setAutoPacing(true);
    assert.strictEqual(lyrics.getLyricsSnapshot().format, 'lrc');
    assert.ok(lyrics.getLyricsSnapshot().lrcLines.length >= 4);
    lyrics.setAutoPacing(false);
    assert.strictEqual(lyrics.getLyricsSnapshot().format, 'plain');

    assert.ok(dispatchedEvents.some(e => e.type === 'gp:lyrics-updated'));
  });

  test('BackgroundGallery translates Russian queries to English', () => {
    assert.strictEqual(gallery.translateQuery('аниме киберпанк дождь'), 'anime cyberpunk rain');
    assert.strictEqual(gallery.translateQuery('сакура ночь'), 'cherry blossoms night');
    assert.strictEqual(gallery.translateQuery('dark neon'), 'dark neon');
  });

  test('BackgroundGallery strictly filters unsafe booru tags', () => {
    assert.strictEqual(gallery.isSafeTags('scenic clouds night stars original'), true);
    assert.strictEqual(gallery.isSafeTags('cherry_blossoms cleavage school_uniform'), false);
    assert.strictEqual(gallery.isSafeTags('landscape swimsuit sunset'), false);
    assert.strictEqual(gallery.isSafeTags('night_sky pantyhose'), false);
    assert.strictEqual(gallery.isSafeTags('nsfw anime'), false);
  });

  test('distributeIntoMasonry balances items across columns without empty overflow', () => {
    const sample = Array.from({ length: 10 }, (_, i) => ({
      id: `it_${i}`,
      width: 1600,
      height: i % 2 === 0 ? 1800 : 900
    }));
    const cols = gallery.distributeIntoMasonry(sample, 3);
    assert.strictEqual(cols.length, 3);
    const total = cols.reduce((s, c) => s + c.length, 0);
    assert.strictEqual(total, 10);
    cols.forEach(c => assert.ok(c.length >= 2));
  });

  await testAsync('BackgroundGallery web library save, favorite, delete, and apply emit events', async () => {
    dispatchedEvents.length = 0;
    const item = gallery.WEB_STARTER_ITEMS[0];
    const saved = await gallery.saveItemToLibrary(item, 'main');
    assert.strictEqual(saved.id, item.id);
    assert.strictEqual(gallery.getLibrary().length, 1);

    await gallery.toggleFavoriteItem(item.id);
    assert.strictEqual(gallery.getLibrary()[0].favorite, true);

    await gallery.applyBackgroundItem(item, 'mini');
    assert.ok(dispatchedEvents.some(e => e.type === 'gp:background-changed' && e.detail.target === 'mini'));

    await gallery.deleteLibraryItem(item.id);
    assert.strictEqual(gallery.getLibrary().length, 0);
    assert.ok(dispatchedEvents.some(e => e.type === 'gp:bg-library-changed'));
  });

  test('CSS fix: .my-wave-icon-wrap svg uses fill: none (not fill: currentColor)', () => {
    const css = fs.readFileSync(path.join(rootDir, 'css/views/home-recommendations.css'), 'utf8');
    const match = css.match(/\.my-wave-icon-wrap svg\s*\{([^}]+)\}/);
    assert.ok(match, 'Rule .my-wave-icon-wrap svg not found');
    assert.ok(match[1].includes('fill: none'), 'Expected fill: none on .my-wave-icon-wrap svg');
    assert.ok(!match[1].includes('fill: currentColor'), 'fill: currentColor must be removed');
  });

  test('Zero emojis in changelog.js, background-gallery.js, and expanded-player.js', () => {
    const emojiRe = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
    ['js/components/changelog.js', 'js/theme/background-gallery.js', 'js/player/expanded-player.js'].forEach(rel => {
      const text = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.strictEqual(emojiRe.test(text), false, `Emoji found in ${rel}`);
    });
  });

  console.log(`\nALL GALLERY & LYRICS TESTS PASSED (${passed}/${passed})`);
})();
