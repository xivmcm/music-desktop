const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

const pairs = [
  ['renderer.js', 'www/renderer.js'],
  ['index.html', 'www/index.html'],
  ['style.css', 'www/style.css'],
  ['js/social/socket.js', 'www/js/social/socket.js'],
  ['js/social/auth.js', 'www/js/social/auth.js'],
  ['js/social/friends.js', 'www/js/social/friends.js'],
  ['js/social/admin.js', 'www/js/social/admin.js'],
  ['css/views/social.css', 'www/css/views/social.css'],
  ['css/components/social-presence.css', 'www/css/components/social-presence.css'],
  ['js/views/playlists-view.js', 'www/js/views/playlists-view.js'],
  ['js/views/settings-view.js', 'www/js/views/settings-view.js'],
  ['js/components/changelog.js', 'www/js/components/changelog.js'],
  ['js/player/player-controller.js', 'www/js/player/player-controller.js'],
  ['js/player/wave-engine.js', 'www/js/player/wave-engine.js'],
  ['js/player/expanded-player.js', 'www/js/player/expanded-player.js'],
  ['js/lyrics/lyrics-engine.js', 'www/js/lyrics/lyrics-engine.js'],
  ['css/components/expanded-player.css', 'www/css/components/expanded-player.css'],
  ['css/components/background-gallery.css', 'www/css/components/background-gallery.css'],
  ['css/components/mini-player.css', 'www/css/components/mini-player.css'],
  ['css/views/home-recommendations.css', 'www/css/views/home-recommendations.css'],
  ['js/views/home-view.js', 'www/js/views/home-view.js'],
  ['js/theme/theme-engine.js', 'www/js/theme/theme-engine.js'],
  ['js/theme/background-gallery.js', 'www/js/theme/background-gallery.js'],
  ['capsule.html', 'www/capsule.html'],
  ['js/capsule/capsule.js', 'www/js/capsule/capsule.js'],
  ['css/components/capsule.css', 'www/css/components/capsule.css'],
  ['js/core/shortcuts-and-essentials.js', 'www/js/core/shortcuts-and-essentials.js'],
  ['css/components/essentials.css', 'www/css/components/essentials.css'],
  ['js/components/track-card.js', 'www/js/components/track-card.js'],
  ['css/views/studio-redesign.css', 'www/css/views/studio-redesign.css'],
  ['css/base.css', 'www/css/base.css'],
  ['css/variables.css', 'www/css/variables.css'],
  ['css/components/ui-polish.css', 'www/css/components/ui-polish.css'],
  ['css/components/sidebar.css', 'www/css/components/sidebar.css'],
  ['css/components/player-bar.css', 'www/css/components/player-bar.css'],
  ['css/components/popovers-banners.css', 'www/css/components/popovers-banners.css'],
  ['css/components/header.css', 'www/css/components/header.css'],
  ['css/components/modals.css', 'www/css/components/modals.css'],
  ['css/components/changelog.css', 'www/css/components/changelog.css'],
  ['css/components/spotify-moods.css', 'www/css/components/spotify-moods.css'],
  ['css/components/coherent-surfaces.css', 'www/css/components/coherent-surfaces.css'],
  ['css/components/search-tabs.css', 'www/css/components/search-tabs.css'],
  ['css/effects/theme-builder.css', 'www/css/effects/theme-builder.css'],
  ['js/visualizer/ambient.js', 'www/js/visualizer/ambient.js'],
  ['js/audio/audio-engine.js', 'www/js/audio/audio-engine.js']
];

let allMatched = true;
pairs.forEach(([f1, f2]) => {
  const p1 = path.join(rootDir, f1);
  const p2 = path.join(rootDir, f2);
  const h1 = crypto.createHash('sha256').update(fs.readFileSync(p1)).digest('hex');
  const h2 = crypto.createHash('sha256').update(fs.readFileSync(p2)).digest('hex');
  const match = h1 === h2;
  console.log(`${match ? 'OK' : 'MISMATCH'}: ${f1} <-> ${f2}`);
  if (!match) allMatched = false;
});

if (!allMatched) {
  console.error('Hash parity check failed!');
  process.exit(1);
} else {
  console.log('All mirrored files have 100% hash parity.');
}
