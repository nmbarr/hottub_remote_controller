/*
Spa Control Card — a Lovelace card for the esp32-spa firmware, with a pixel-art
scene that follows the season and the time of day.

Based on the card from kgstorm/Balboa-GS100-with-VL260-topside (MIT, see
LICENSE.upstream), with its look and status handling rewritten.

Install:
1. Copy this file to your config/www/ directory (e.g., /config/www/spa-control-card.js)
2. Add the resource (Settings → Dashboards → ⋮ → Resources):
   - URL: /local/spa-control-card.js
   - Type: JavaScript module
3. Add the card using the UI "Add Card" and search for "Spa Control Card", or use raw YAML:

type: 'custom:spa-control-card'
device_name: 'esp32-spa'
title: 'Hot tub'          # optional
high_setting: 104         # optional, adds a preset button (not on the compact card)
low_setting: 102          # optional, adds a second one
away_setting: 90          # optional, adds an Away button for when nobody's home
show_mode_buttons: true   # optional
compact: true             # optional, just the scene and the four buttons
                          # (with browser_mod, tapping the scene opens a full view)
large: true               # optional, a taller scene, bigger text and buttons, and a
                          # graph of the last 24 hours
season: 'winter'          # optional, fixes the season (spring, summer, autumn, winter)
time_of_day: 'night'      # optional, fixes the sky (dawn, day, dusk, night)

Notes:
- The scene shows the tub's state: flames while heating, bubbles with the jets
  on, pink water with the light on.
- The sky follows Home Assistant's sun.sun entity, so dawn and dusk match your
  home. Seasons go by month, flipped in the southern hemisphere.
- Colours and type come from the dashboard theme.
- Set High, Set Low and the mode buttons press tub buttons until the display
  shows the right value, so they are off while there is no reading to check.
- Entity IDs are built from device_name. Override any of them with the
  *_entity options assigned in setConfig().
*/

const SPA_COLORS = {
  wood: '#c9793a', wood2: '#a65c2a', rim: '#eba75c', hoop: '#5b3a52', water: '#2f8fd6', lit: '#ff6ad5', foam: '#ffffff',
  fire: '#ff5a36', fire2: '#ffe45c', k: '#1c1038', y: '#ffe45c', h: '#e0a92c', o: '#ff7a2f',
};
// Land colours in plain daylight
const SPA_LAND = {
  spring: { hill: '#7fbf7a', pine: '#2f7a4f', leaf: '#ff9ec7', leaf2: '#ffd0e4', grass: '#6fd65a', blade: '#36a34a', soil: '#6b3d1e', dot: '#ffe45c' },
  summer: { hill: '#5fa866', pine: '#1f6b45', leaf: '#3fae4e', leaf2: '#7ed957', grass: '#58c94b', blade: '#2f9a45', soil: '#6b3d1e', dot: '#a8703f' },
  autumn: { hill: '#c08a4e', pine: '#3d6b45', leaf: '#e8662c', leaf2: '#ffb03a', grass: '#b9ab45', blade: '#8a7a2c', soil: '#5c3219', dot: '#e8662c' },
  winter: { hill: '#b9cdea', pine: '#3a6672', leaf: '', leaf2: '#ffffff', grass: '#ffffff', blade: '#c6d6f5', soil: '#6a4a3c', dot: '#c6d6f5' },
};
// Four sky bands from the top, then the tint the light puts on the land and how strongly
const SPA_SKY = {
  dawn: { bands: ['#5a78c8', '#a98fd0', '#ffab9a', '#ffd9a0'], tint: '#ff9d86', amount: 0.22 },
  day: { bands: ['#2b78d0', '#3f93e0', '#63b1ee', '#9ad4f7'], tint: '#ffffff', amount: 0 },
  dusk: { bands: ['#3d3a9a', '#8a4aa8', '#e8637e', '#ffa95c'], tint: '#5a2a80', amount: 0.38 },
  night: { bands: ['#0b1240', '#141d59', '#1f2c74', '#2f3f8c'], tint: '#0b1240', amount: 0.62 },
};
const spaMix = (a, b, t) => '#' + [1, 3, 5].map(i =>
  Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const spaWorlds = {};
function spaWorld(season, time) {
  const key = season + time;
  if (!spaWorlds[key]) {
    const sky = SPA_SKY[time], w = { sky: sky.bands };
    for (const k in SPA_LAND[season]) {
      const color = SPA_LAND[season][k];
      // Snow stays bright in low light
      const amount = season === 'winter' && k !== 'soil' ? sky.amount * 0.5 : sky.amount;
      w[k] = color && spaMix(color, sky.tint, amount);
    }
    w.trunk = spaMix(w.soil, '#140b34', 0.2);
    spaWorlds[key] = w;
  }
  return spaWorlds[key];
}

function spaSeason(date, latitude) {
  const i = Math.floor(((date.getMonth() + 1) % 12) / 3); // Dec-Feb = 0
  const north = ['winter', 'spring', 'summer', 'autumn'];
  return north[latitude < 0 ? (i + 2) % 4 : i];
}
function spaTimeOfDay(sun, date) {
  const a = (sun && sun.attributes) || {};
  if (typeof a.elevation === 'number') {
    if (a.elevation > 8) return 'day';
    if (a.elevation < -6) return 'night';
    return a.rising ? 'dawn' : 'dusk';
  }
  const h = date.getHours();
  return h < 6 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 18 ? 'day' : 'dusk';
}

// k outline, y body, h wing shade, o beak
const SPA_DUCK = [
  '....kkkkk...',
  '...kyyyyyk..',
  '...kyyykyoo.',
  '...kyyyyyoo.',
  'kk..kyyyk...',
  'kykkyyyyyk..',
  'kyyyyyyyyyk.',
  'kyyhhyyyyyk.',
  '.kyyhyyyyk..',
  '..kkkkkkk...',
];

// Draws one frame, with the tub on the right so text can sit over the sky.
// state: { heater, jets, light } booleans, season and time.
function drawSpaScene(canvas, state, f) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const p = SPA_COLORS, w = spaWorld(state.season, state.time);
  const W = canvas.width, H = canvas.height, cx = W - 80, cy = H - 41, skyX = W - 150;
  const night = state.time === 'night', snow = state.season === 'winter';
  const rect = (color, x, y, rw = 1, rh = 1) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), rw, rh); };
  const ellipse = (rx, ry, color) => {
    for (let y = -ry; y <= ry; y++) {
      const half = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.5)) ** 2));
      rect(color, cx - half, cy + y, half * 2);
    }
  };

  // Sky
  w.sky.forEach((color, i) => rect(color, 0, i * H / 4, W, H / 4 + 1));
  if (night) for (let i = 0; i < H / 2.1; i++) if ((i * 5 + f) % 23 > 2) rect(i % 4 ? '#c9d2ff' : '#ffffff', (i * 47 + 11) % W, (i * 29 + 3) % (H - 36));
  const [ox, oy, orb] = { dawn: [cx - 46, H - 54, '#ffe9a0'], day: [skyX, 6, '#fff07a'], dusk: [cx - 46, H - 50, '#ffd25c'], night: [skyX, 6, '#fff3d0'] }[state.time];
  [[4, 6], [2, 10], [1, 12], [0, 14], [0, 14], [0, 14], [1, 12], [2, 10], [4, 6]].forEach(([x, n], i) => rect(orb, ox - 7 + x, oy + i * 1.6, n, 2));
  if (night) { rect('#d9cfae', ox - 3, oy + 4, 3, 2); rect('#d9cfae', ox + 2, oy + 9, 2, 2); }
  if (state.time === 'day') [[16, 27, 20], [118, 23, 26], [230, 12, 22]].forEach(([x, y, n]) => {
    const at = (x + f / 6) % (W + 30) - 15;
    rect('#ffffff', at, y, n, 3);
    rect('#ffffff', at + 4, y - 2, n - 10, 2);
  });

  // Land
  for (let x = 0; x < W; x++) {
    const h = Math.round(16 + 9 * Math.sin(x / 15) + 5 * Math.sin(x / 6));
    rect(w.hill, x, H - 8 - h, 1, h);
  }
  [cx - 72, cx + 70].forEach(x => {
    for (let i = 0; i < 26; i++) {
      const half = (i % 7 >> 1) + (i >> 3) * 2;
      rect(snow && i % 7 < 2 ? w.leaf2 : w.pine, x - half, H - 34 + i, half * 2 + 1);
    }
  });
  [cx - 54, cx + 53].forEach((x, i) => {
    const y = H - 27 + i * 2;
    rect(w.trunk, x - 1, y + 6, 2, 14);
    if (w.leaf) {
      [[4, 6], [2, 10], [0, 14], [0, 14], [0, 14], [2, 10]].forEach(([o, n], k) => rect(w.leaf, x - 7 + o, y - 4 + k * 2, n, 2));
      [[-4, -2], [1, 0], [-2, 3], [4, 4], [-6, 4]].forEach(([dx, dy]) => rect(w.leaf2, x + dx, y + dy, 2, 2));
    } else {
      for (let k = 0; k < 6; k++) { rect(w.trunk, x - 2 - k, y + 7 - k); rect(w.trunk, x + 1 + k, y + 6 - k); }
      rect(w.trunk, x - 1, y - 2, 1, 8);
      rect(w.leaf2, x - 7, y + 1, 3, 1);
      rect(w.leaf2, x + 4, y, 3, 1);
    }
  });
  rect(w.grass, 0, H - 8, W, 4);
  rect(w.soil, 0, H - 4, W, 4);
  for (let x = 0; x < W; x++) {
    const n = (x * 7 + (x >> 2) * 5) % 11;
    if (n < 4) rect(w.grass, x, H - 4, 1, 1 + (n & 1));
    if (snow && Math.sin(x / 9) + Math.sin(x / 4) > 0.4) rect(w.grass, x, H - 9);
  }
  if (!snow) for (let x = 3; x < W; x += 9 + x % 5) { rect(w.blade, x, H - 10, 1, 4); rect(w.blade, x + 2, H - 11, 1, 5); rect(w.blade, x + 4, H - 9, 1, 3); }
  if (state.season === 'spring') for (let x = 6; x < W; x += 15) { rect(w.leaf2, x, H - 11, 3, 1); rect(w.leaf2, x + 1, H - 12, 1, 3); rect(w.dot, x + 1, H - 11); }
  if (state.season === 'autumn') for (let x = 5; x < W; x += 11) rect(x % 2 ? w.leaf : w.leaf2, x, H - 7 + x % 3, 2, 1);

  // Tub
  if (state.heater) {
    for (let i = -3; i <= 3; i++) {
      const h = 5 + ((f + i * 3 + 30) % 3) * 2, x = cx + i * 9, y = cy + 40;
      rect(p.fire, x - 3, y - h + 3, 6, h - 3);
      rect(p.fire, x - 2, y - h + 1, 4, 2);
      rect(p.fire, x - 1 + (f + i & 1), y - h - 1, 1, 2);
      rect(p.fire2, x - 1, y - (h >> 1), 2, h >> 1);
    }
  }
  for (let x = -40; x < 40; x++) {
    const top = cy + Math.round(8 * Math.sqrt(1 - (x / 40) ** 2));
    rect((x + 40 >> 3) % 2 ? p.wood2 : p.wood, cx + x, top, 1, 24);
    rect(p.hoop, cx + x, top + 6, 1, 2);
    rect(p.hoop, cx + x, top + 17, 1, 2);
  }
  ellipse(40, 8, p.rim);
  ellipse(36, 6, state.light ? p.lit : p.water);
  if (state.jets) {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + f * 0.7, dist = 8 + (i * 7 + f * 3) % 25;
      rect(p.foam, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist / 6.5, 2, 1);
    }
  }
  const duckY = cy - 9 + (f >> 1) % 2;
  SPA_DUCK.forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') rect(p[k], cx - 6 + x, duckY + y); }));

  // Snow, petals, leaves and fireflies, then steam
  if (snow) for (let i = 0; i < 44; i++) rect('#ffffff', (i * 37 + Math.sin((f + i * 9) / 5) * 4 + W) % W, (i * 23 + f * (1 + i % 2)) % (H - 8));
  if (w.leaf && state.season !== 'summer') for (let i = 0; i < 15; i++) rect(i % 2 ? w.leaf : w.leaf2, (i * 41 + f * 1.2 + Math.sin((f + i * 7) / 3) * 4 + W) % W, (i * 27 + f * 1.4) % (H - 8), 2, 1);
  if (state.season === 'summer' && (night || state.time === 'dusk')) {
    for (let i = 0; i < 15; i++) if ((f + i * 5) % 9 < 5) rect('#f4ff7a', (i * 43 + 9 + Math.sin((f + i * 6) / 6) * 5) % W, H - 14 - (i * 13) % 24 + Math.sin((f + i) / 5) * 2);
  }
  [-24, 16, 26].forEach((x, i) => {
    for (let y = 0; y < 9; y++) {
      if ((y + f + i * 2) % 7 < 5) rect(p.foam, cx + x + Math.round(Math.sin((y + f) / 1.6 + i) * 2), cy - 11 - y * 2, 2, 2);
    }
  });
}

const SPA_ICONS = {
  up: 'M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z',
  down: 'M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z',
  light: 'M12,2A7,7 0 0,0 5,9C5,11.38 6.19,13.47 8,14.74V17A1,1 0 0,0 9,18H15A1,1 0 0,0 16,17V14.74C17.81,13.47 19,11.38 19,9A7,7 0 0,0 12,2M9,21A1,1 0 0,0 10,22H14A1,1 0 0,0 15,21V20H9V21Z',
  jets: 'M8 9a5 5 0 1 0 .01 0ZM17 3a3.5 3.5 0 1 0 .01 0ZM18 14a2.5 2.5 0 1 0 .01 0Z',
};
const spaIcon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SPA_ICONS[name]}"/></svg>`;

// Steps for one line: a reading holds until the next one, and gaps stay empty.
function spaSteps(points, x, y, end) {
  let d = '', open = false, last = 0;
  points.forEach(([t, v]) => {
    if (v === null) { if (open) d += `H${x(t)}`; open = false; return; }
    d += open ? `H${x(t)}V${y(v)}` : `M${x(t)} ${y(v)}`;
    open = true;
    last = t;
  });
  return open && last < end ? d + `H${x(end)}` : d;
}
const spaAt = (points, t) => {
  let v = null;
  for (const p of points) { if (p[0] > t) break; v = p[1]; }
  return v;
};

class SpaControlCard extends HTMLElement {
  setConfig(config) {
    // Copy the config into a mutable object — Home Assistant may pass an immutable/frozen object
    this.config = Object.assign({}, config || {});
    this._given = config || {};
    if (!this._container) this._render();

    const titleEl = this.querySelector('#card_title');
    titleEl.textContent = this.config.title || '';
    titleEl.hidden = !this.config.title;
    this.querySelector('.spa-sky').classList.toggle('compact', !!this.config.compact);
    this.querySelector('.spa-sky').classList.toggle('large', !!this.config.large);
    this.querySelector('canvas').height = this.config.large ? 112 : 84;
    this.querySelector('.set-label').textContent = this.config.set_label || 'Set to';

    // Device name (required); if missing, show inline message rather than throwing so UI remains stable
    const device = this.config.device_name || this.config.esp_device || this.config.device;
    this._device_norm = device ? this._normalizeDeviceName(device) : '';
    clearTimeout(this._sayTimer);
    this._message = '';
    this._seen = null;
    if (!device) {
      this._showConfigMessage('Add a device name in the card settings.');
      return;
    }

    // Deterministic entity IDs based on device name, unless given explicitly
    const d = this._device_norm;
    const defaults = {
      set_entity: `sensor.${d}_spa_set_temp`,
      measured_entity: `sensor.${d}_spa_measured_temp`,
      heater_entity: `binary_sensor.${d}_spa_heater_status`,
      pump_entity: `binary_sensor.${d}_spa_pump_status`,
      light_entity: `binary_sensor.${d}_spa_light_status`,
      temp_up_entity: `button.${d}_spa_warm`,
      temp_down_entity: `button.${d}_spa_cool`,
      pump_button_entity: `button.${d}_spa_pumps`,
      lights_button_entity: `button.${d}_spa_lights`,
      mode_entity: `sensor.${d}_spa_mode`,
      error_entity: `sensor.${d}_spa_error_code`,
    };
    for (const key in defaults) if (!this.config[key]) this.config[key] = defaults[key];

    [['#set_high_btn', this.config.high_setting, 'Set High'], ['#set_low_btn', this.config.low_setting, 'Set Low'], ['#set_away_btn', this.config.away_setting, 'Away']].forEach(([id, value, name]) => {
      const b = this.querySelector(id);
      b.hidden = typeof value === 'undefined';
      b.textContent = !Number.isFinite(Number(value)) ? name : `${name === 'Away' ? 'Away' : 'Set to'} ${Number(value)}°`;
    });
    this.querySelector('.graph').hidden = !this.config.large;
    this._history = null;
    this._historyAt = 0;
    this._update();
  }

  _render() {
    this._container = document.createElement('div');
    this._container.innerHTML = `
      <ha-card class="spa-sky-card">
        <style>
          /* 20px matches the larger Home Hub cards; themes like Noctis set 5px */
          .spa-sky-card { display:block; border:none; border-radius:20px; overflow:hidden; background:color-mix(in srgb, var(--primary-text-color,#fff) 3%, transparent); box-shadow:0 2px 8px rgba(0,0,0,.2); }
          .spa-sky { container-type:inline-size; container-name:spa-sky; color:var(--primary-text-color,#fff); font-size:14px; line-height:1.3; --key:color-mix(in srgb, currentColor 7%, transparent); }
          .spa-sky [hidden] { display:none !important; }
          .spa-sky .scene { position:relative; display:flex; width:100%; aspect-ratio:3.7; min-height:112px; background:#141d59; }
          .spa-sky canvas { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:right bottom; image-rendering:pixelated; }
          .spa-sky .text { position:relative; box-sizing:border-box; width:100%; padding:12px 54% 12px 16px; color:#fff; text-shadow:0 1px 4px #0b1240, 0 0 2px #0b1240; background:linear-gradient(90deg, #1a212ed9, #1a212e99 35%, #1a212e00 62%); overflow-wrap:anywhere; }
          .spa-sky #card_title { font-weight:700; margin-bottom:4px; }
          .spa-sky .meas { font-size:27px; font-weight:700; line-height:1.05; white-space:nowrap; }
          .spa-sky .set-row, .spa-sky .msg { font-size:13px; }
          .spa-sky .set-row { margin-top:2px; }
          .spa-sky .msg { margin-top:5px; }
          .spa-sky .keys { display:grid; gap:8px; padding:9px 10px 10px; }
          .spa-sky .row { display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); gap:8px; }
          .spa-sky button { display:flex; align-items:center; justify-content:center; gap:5px; min-width:0; min-height:44px; margin:0; padding:0 4px; border:0; border-radius:14px; background:var(--key); color:inherit; font:inherit; cursor:pointer; touch-action:manipulation; transition:background .15s; }
          .spa-sky button svg { width:18px; height:18px; flex:none; fill:currentColor; }
          .spa-sky button.tap { background:color-mix(in srgb, currentColor 20%, transparent); }
          .spa-sky button[aria-pressed=true] { background:color-mix(in srgb, #26a69a 32%, transparent); }
          .spa-sky button[aria-pressed=true] svg { fill:#26c6b5; }
          .spa-sky button:disabled { opacity:.45; cursor:not-allowed; }
          .spa-sky button:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
          .spa-sky.busy .keys { opacity:.6; }
          .spa-sky .scene .open { position:absolute; inset:0; z-index:1; border-radius:0; background:none; }
          .spa-sky .scene .open:focus-visible { outline-offset:-3px; border-radius:20px 20px 0 0; }
          .spa-sky .scene .open:active { background:rgba(255,255,255,.08); }
          .spa-sky.large .scene { aspect-ratio:2.6; max-height:40vh; }
          .spa-sky .msg.alert { color:#ffc46b; font-weight:700; }
          .spa-sky .graph { padding:2px 12px 12px; font-size:13px; color:var(--secondary-text-color,#bac0c6); }
          .spa-sky .graph .head { display:flex; flex-wrap:wrap; justify-content:space-between; gap:2px 14px; margin-bottom:4px; }
          .spa-sky .graph b { color:var(--primary-text-color,#fff); }
          .spa-sky .graph .key { display:inline-block; width:16px; height:0; margin:0 5px 0 12px; vertical-align:middle; border-top:2px solid #1fae9e; }
          .spa-sky .graph .key.to { border-top:2px dashed currentColor; }
          .spa-sky .graph .plot { height:120px; touch-action:pan-y; }
          .spa-sky .graph svg { display:block; width:100%; height:100%; overflow:visible; }
          .spa-sky .graph text { fill:currentColor; font-size:12px; }
          .spa-sky .graph .grid { stroke:currentColor; stroke-opacity:.18; }
          .spa-sky .graph path { fill:none; stroke-width:2; stroke-linejoin:round; }
          .spa-sky .graph .empty { padding:4px 4px 2px; }
          @container spa-sky (min-width: 560px) {
            .spa-sky.large .text { padding:24px 54% 20px 28px; }
            .spa-sky.large .meas { font-size:68px; }
            .spa-sky.large .set-row, .spa-sky.large .msg { font-size:22px; }
            .spa-sky.large .keys { display:flex; flex-wrap:wrap; gap:12px; padding:14px; }
            .spa-sky.large .main { flex:1 0 100%; }
            .spa-sky.large #set-strip { flex:3; }
            .spa-sky.large #mode-strip { flex:3; }
            .spa-sky.large .graph { padding:4px 18px 14px; }
            .spa-sky.large .graph .plot { height:150px; }
            .spa-sky.large .row { gap:12px; }
            .spa-sky.large button:not(.open) { min-height:68px; gap:9px; font-size:19px; }
            .spa-sky.large button svg { width:26px; height:26px; }
          }
          .spa-sky.compact #card_title, .spa-sky.compact #set-strip, .spa-sky.compact #mode-strip { display:none; }
          @container spa-sky (max-width: 375px) {
            .spa-sky .text { padding:10px 52% 10px 13px; }
            .spa-sky .meas { font-size:24px; }
            .spa-sky .set-row, .spa-sky .msg { font-size:12px; }
            .spa-sky .row { gap:6px; }
            .spa-sky .main button { flex-direction:column; gap:0; min-height:46px; font-size:12px; }
          }
        </style>
        <div class="spa-sky">
          <div class="scene">
            <canvas width="292" height="84" role="img"></canvas>
            <button class="open" aria-label="Open the full hot tub view" hidden></button>
            <div class="text">
              <div id="card_title" hidden></div>
              <div class="meas">--</div>
              <div class="set-row" hidden><span class="set-label">Set to</span> <span class="set">--</span></div>
              <div class="msg" id="config_msg" aria-live="polite"></div>
            </div>
          </div>
          <div class="keys">
            <div class="row main">
              <button id="temp_up_btn">${spaIcon('up')}Warmer</button>
              <button id="temp_down_btn">${spaIcon('down')}Cooler</button>
              <button id="lights_btn">${spaIcon('light')}Light</button>
              <button id="pump_btn">${spaIcon('jets')}Jets</button>
            </div>
            <div class="row" id="set-strip">
              <button id="set_away_btn" hidden>Away</button>
              <button id="set_low_btn" hidden>Set Low</button>
              <button id="set_high_btn" hidden>Set High</button>
            </div>
            <div class="row" id="mode-strip" hidden>
              <button id="eco_btn" data-mode="eco">Economy</button>
              <button id="standard_btn" data-mode="standard">Standard</button>
              <button id="sleep_btn" data-mode="sleep">Sleep</button>
            </div>
          </div>
          <div class="graph" hidden>
            <div class="head"><span><b>Last 24 hours</b><span class="keys-text"><i class="key"></i>Water<i class="key to"></i>Set to</span></span><span class="read"></span></div>
            <div class="plot" role="img"></div>
            <div class="empty"></div>
          </div>
        </div>
      </ha-card>
    `;
    this.appendChild(this._container);

    const setupBtn = (sel, handler) => {
      const el = this.querySelector(sel);
      el.addEventListener('click', () => {
        el.classList.add('tap');
        clearTimeout(el.__tapTimeout);
        el.__tapTimeout = setTimeout(() => el.classList.remove('tap'), 140);
        handler.call(this);
      });
    };
    this.querySelector('.open').addEventListener('click', () => this._openFull());
    const plot = this.querySelector('.plot');
    const point = e => { this._pointer = e.clientX - plot.getBoundingClientRect().left; this._drawGraph(); };
    plot.addEventListener('pointerdown', point);
    plot.addEventListener('pointermove', point);
    plot.addEventListener('pointerleave', () => { this._pointer = null; this._drawGraph(); });
    if (window.ResizeObserver) new ResizeObserver(() => this._drawGraph()).observe(plot);
    setupBtn('#temp_up_btn', this._onTempUp);
    setupBtn('#temp_down_btn', this._onTempDown);
    setupBtn('#set_high_btn', this._onSetHigh);
    setupBtn('#set_low_btn', this._onSetLow);
    setupBtn('#set_away_btn', this._onSetAway);
    setupBtn('#pump_btn', this._onPump);
    setupBtn('#lights_btn', this._onLights);
    setupBtn('#eco_btn', this._onEco);
    setupBtn('#standard_btn', this._onStandard);
    setupBtn('#sleep_btn', this._onSleep);

    this._frame = 0;
    this._scene = { heater: false, jets: false, light: false, season: spaSeason(new Date(), 1), time: spaTimeOfDay(null, new Date()) };
    this._draw();
  }

  connectedCallback() {
    clearInterval(this._timer);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this._timer = setInterval(() => {
      if (document.hidden || !this._container) return;
      this._frame++;
      this._draw();
    }, 260);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    clearTimeout(this._sayTimer);
    this._message = '';
  }

  _draw() {
    drawSpaScene(this.querySelector('canvas'), this._scene, this._frame);
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  _update() {
    if (!this._hass || !this._container || !this._device_norm) return;

    const raw = id => (this._hass.states && this._hass.states[id]) || null;
    const known = id => {
      const s = raw(id);
      return s && s.state !== 'unknown' && s.state !== 'unavailable' && s.state !== '' ? s : null;
    };
    const temp = id => {
      const s = known(id);
      if (!s) return '--';
      const n = Number(s.state);
      if (!Number.isFinite(n)) return String(s.state);
      return `${Math.round(n * 10) / 10}${(s.attributes && s.attributes.unit_of_measurement) || ''}`;
    };
    const flag = id => { const s = known(id); return s ? s.state === 'on' : null; };

    // What the panel currently says. null means no reading.
    const modeState = known(this.config.mode_entity);
    const modeVal = modeState ? modeState.state.toLowerCase() : '';
    const mode = ['eco', 'standard', 'sleep'].find(m => this._modeMatches(modeVal, m)) || null;
    const now = {
      heater: flag(this.config.heater_entity),
      jets: flag(this.config.pump_entity),
      light: flag(this.config.light_entity),
      set: temp(this.config.set_entity),
      mode,
    };
    const water = temp(this.config.measured_entity);
    const modeName = { eco: 'Economy', standard: 'Standard', sleep: 'Sleep' }[mode] || '--';

    this.querySelector('.open').hidden = !this.config.compact || !window.browser_mod;
    this.querySelector('.meas').textContent = water;
    this.querySelector('.set').textContent = now.set;
    this.querySelector('.set-row').hidden = now.set === '--';

    const button = raw(this.config.temp_up_entity);
    const offline = !button || button.state === 'unavailable';

    // The buttons that press until the display matches need a display to read.
    const strip = this.querySelector('#mode-strip');
    strip.hidden = this.config.show_mode_buttons === false || !raw(this.config.mode_entity);
    strip.querySelectorAll('button').forEach(b => {
      b.disabled = offline || !mode;
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
    const noSet = offline || this._getNumericState(raw(this.config.set_entity)) === null;
    const setNow = this._getNumericState(raw(this.config.set_entity));
    [['#set_high_btn', this.config.high_setting], ['#set_low_btn', this.config.low_setting], ['#set_away_btn', this.config.away_setting]].forEach(([id, value]) => {
      const b = this.querySelector(id);
      b.disabled = noSet;
      b.setAttribute('aria-pressed', String(setNow !== null && Math.round(setNow) === Number(value)));
    });
    this.querySelector('#set-strip').hidden = !this.querySelector('#set-strip button:not([hidden])');
    this.querySelectorAll('.main button').forEach(b => { b.disabled = offline; });
    this.querySelector('.spa-sky').classList.toggle('busy', !!this._working);

    this.querySelector('#lights_btn').setAttribute('aria-pressed', String(!!now.light));
    this.querySelector('#pump_btn').setAttribute('aria-pressed', String(!!now.jets));

    const today = new Date();
    const latitude = (this._hass.config && this._hass.config.latitude) || 0;
    this._scene = {
      heater: !!now.heater, jets: !!now.jets, light: !!now.light,
      season: SPA_LAND[this.config.season] ? this.config.season : spaSeason(today, latitude),
      time: SPA_SKY[this.config.time_of_day] ? this.config.time_of_day : spaTimeOfDay(raw('sun.sun'), today),
    };
    const word = v => (v === null ? 'unknown' : v ? 'on' : 'off');
    this.querySelector('canvas').setAttribute('aria-label',
      `Hot tub. Heater ${word(now.heater)}, jets ${word(now.jets)}, light ${word(now.light)}.`);
    this._draw();

    // Say what changed since the last reading
    const was = this._seen;
    this._seen = now;
    if (was && !this._working) {
      const turned = (key, name) => {
        if (was[key] !== null && now[key] !== null && was[key] !== now[key]) this._say(`${name} ${now[key] ? 'on' : 'off'}`);
      };
      if (was.mode !== mode && mode) this._say(`${modeName} mode`);
      turned('light', 'Light');
      turned('jets', 'Jets');
    }

    // Codes the firmware knows come with an explanation; others may be a misread
    const error = known(this.config.error_entity);
    let text = this._message, alert = false;
    if (!button) text = 'Can\'t find the spa controller. Check the device name.';
    else if (offline) text = 'The spa controller is offline.';
    else if (!text && error) {
      const [code, ...why] = error.state.split(' - ');
      text = why.length ? `${why.join(' - ').replace(/^./, c => c.toUpperCase())} (${code})` : `The display shows "${code}"`;
      alert = why.length > 0;
    } else if (!text) {
      const w = this._getNumericState(raw(this.config.measured_entity)), t = this._getNumericState(raw(this.config.set_entity));
      if (w === null) text = 'No temperature yet. Buttons still work.';
      else if (now.heater) text = 'Heating';
      else if (now.heater === false) text = t !== null && w < t ? 'Heater off' : 'Up to temperature';
    }
    this._setText(text);
    this.querySelector('#config_msg').classList.toggle('alert', alert);
    if (this.config.large) this._loadHistory();
  }

  // Reads the last day from Home Assistant's history, at most every 5 minutes
  async _loadHistory() {
    const water = this.config.measured_entity, set = this.config.set_entity, now = Date.now();
    if (!this._hass.callWS || now - this._historyAt < 300000) { this._drawGraph(); return; }
    this._historyAt = now;
    try {
      const got = await this._hass.callWS({
        type: 'history/history_during_period',
        start_time: new Date(now - 86400000).toISOString(), end_time: new Date(now).toISOString(),
        entity_ids: [water, set], minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      const points = id => ((got && got[id]) || []).map(p => {
        const n = p.s === '' ? NaN : Number(p.s);
        return [Math.max((p.lc || p.lu) * 1000, now - 86400000), Number.isFinite(n) ? n : null];
      });
      this._history = { water: points(water), set: points(set) };
      this._historyFailed = false;
    } catch (e) {
      console.warn('spa-control-card: history failed', e);
      this._historyFailed = true;
    }
    this._drawGraph();
  }

  _drawGraph() {
    if (!this.config || !this.config.large || !this._hass) return;
    const plot = this.querySelector('.plot'), empty = this.querySelector('.empty'), read = this.querySelector('.read');
    const end = Date.now(), start = end - 86400000;
    // End each line with what the card is showing now
    const line = (points, id) => {
      const now = this._getNumericState(this._hass.states[id]);
      const all = (points || []).slice();
      const last = all.length ? all[all.length - 1][1] : null;
      return last === now ? all : all.concat([[end, now]]);
    };
    const h = this._history || {};
    const water = line(h.water, this.config.measured_entity), set = line(h.set, this.config.set_entity);
    const values = water.concat(set).map(p => p[1]).filter(v => v !== null);
    const has = water.some(p => p[1] !== null) && !!this._history;
    plot.hidden = this.querySelector('.graph .keys-text').hidden = !has;
    empty.hidden = has;
    if (!has) {
      read.textContent = '';
      empty.textContent = this._historyFailed ? 'The temperature history couldn\'t be loaded.' : 'The temperature graph starts once there are readings.';
      return;
    }
    const W = plot.clientWidth, H = plot.clientHeight;
    if (!W || !H) return;

    const step = [2, 5, 10, 20, 50].find(n => (Math.max(...values) - Math.min(...values)) / n <= 3) || 100;
    const lo = Math.floor((Math.min(...values) - 0.5) / step) * step, hi = Math.max(lo + step * 2, Math.ceil((Math.max(...values) + 0.5) / step) * step);
    const left = 34, bottom = H - 20;
    const x = t => Math.round((left + (t - start) / 86400000 * (W - left - 4)) * 10) / 10;
    const y = v => Math.round((6 + (hi - v) / (hi - lo) * (bottom - 6)) * 10) / 10;
    let svg = '';
    for (let v = lo; v <= hi; v += step) svg += `<line class="grid" x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}°</text>`;
    const tick = new Date(start);
    tick.setMinutes(0, 0, 0);
    for (let i = 0; i < 26; i++) {
      const t = tick.getTime();
      if (tick.getHours() % 6 === 0 && x(t) > left + 14 && x(t) < W - 20) svg += `<text x="${x(t)}" y="${H - 3}" text-anchor="middle">${tick.toLocaleTimeString([], { hour: 'numeric' })}</text>`;
      tick.setHours(tick.getHours() + 1);
    }
    svg += `<path d="${spaSteps(set, x, y, end)}" stroke="currentColor" stroke-dasharray="5 4"/><path d="${spaSteps(water, x, y, end)}" stroke="#1fae9e"/>`;

    const seen = water.map(p => p[1]).filter(v => v !== null), deg = v => (v === null ? '--' : `${Math.round(v * 10) / 10}°`);
    const range = `Low ${deg(Math.min(...seen))}, high ${deg(Math.max(...seen))}`;
    if (typeof this._pointer === 'number') {
      const t = Math.min(end, Math.max(start, start + (this._pointer - left) / (W - left - 4) * 86400000)), v = spaAt(water, t);
      svg += `<line x1="${x(t)}" x2="${x(t)}" y1="4" y2="${bottom}" stroke="currentColor"/>`;
      if (v !== null) svg += `<circle cx="${x(t)}" cy="${y(v)}" r="4.5" fill="#1fae9e" stroke="#fff" stroke-width="2"/>`;
      read.innerHTML = `${new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} <b>${deg(v)}</b>, set to ${deg(spaAt(set, t))}`;
    } else read.textContent = range;
    plot.setAttribute('aria-label', `Water temperature over the last 24 hours. ${range}. Now ${deg(spaAt(water, end))}.`);
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${svg}</svg>`;
  }

  // The same card, large and with every button, in a browser_mod pop-up
  _openFull() {
    const { view_layout, grid_options, layout_options, visibility, title, ...given } = this._given;
    this.dispatchEvent(new CustomEvent('ll-custom', { bubbles: true, composed: true, detail: {
      action: 'fire-dom-event',
      browser_mod: { service: 'browser_mod.popup', data: {
        title: title || 'Hot tub',
        size: 'wide',
        content: { ...given, type: 'custom:spa-control-card', compact: false, large: true },
      } },
    } }));
  }

  _setText(text) {
    // Only touch the live region when it changes, so screen readers don't repeat it
    const el = this.querySelector('#config_msg');
    if (el && el.textContent !== text) el.textContent = text;
  }

  _normalizeDeviceName(name) {
    // normalize by replacing non-alphanum with underscore, collapses multiple underscores
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }

  // Stays until something else happens
  _showConfigMessage(msg) {
    clearTimeout(this._sayTimer);
    this._message = msg;
    this._setText(msg);
  }

  // Shows for a few seconds, then gives way to the tub's status
  _say(msg) {
    this._showConfigMessage(msg);
    this._sayTimer = setTimeout(() => { this._message = ''; this._update(); }, 6000);
  }

  // Helpers for button interactions and target-setting behavior
  _getNumericState(stateObj) {
    if (!stateObj || stateObj.state === 'unknown' || stateObj.state === 'unavailable' || stateObj.state === '') return null;
    const n = Number(stateObj.state);
    return Number.isFinite(n) ? n : null;
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  _pressEntity(entityId) {
    // Once the card is off the page its readings stop, so a long job must stop too
    if (this._working && !this.isConnected) throw new Error('card closed');
    return this._hass.callService('button', 'press', { entity_id: entityId });
  }

  // One press of one tub button
  async _pressOnce(name, entityId) {
    if (this._busy || !this._hass || !this._device_norm) return;
    this._busy = true;
    this._say(`${name} pressed`);
    try {
      await this._pressEntity(entityId);
    } catch (e) {
      console.warn('spa-control-card: press failed', entityId, e);
      this._showConfigMessage(`${name} didn't go through. Try again.`);
    } finally {
      this._busy = false;
    }
  }

  // Runs a many-press job with the card dimmed. The job returns { ok: message }, or a
  // plain message that stays up when it didn't work out
  async _work(startMsg, job) {
    if (this._busy || !this._hass) return;
    this._busy = this._working = true;
    this._showConfigMessage(startMsg);
    this._update();
    let result;
    try {
      result = await job();
    } catch (e) {
      console.warn('spa-control-card: press failed', e);
      result = 'A press didn\'t go through. Check the spa display.';
    }
    this._busy = this._working = false;
    if (result.ok) this._say(result.ok); else this._showConfigMessage(result);
    this._update();
  }

  async _setToTarget(value, name) {
    if (!this._hass || !this._device_norm) return;
    const target = Number(value);
    if (!Number.isFinite(target)) { this._showConfigMessage(`${name} needs a number in the card settings.`); return; }
    const current = () => this._getNumericState(this._hass.states[this.config.set_entity]);
    if (current() === null) return;
    await this._work(`Setting to ${target}...`, async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        const cur = current();
        if (cur === null) return 'Lost the reading, so I stopped. Check the spa display.';
        const diff = Math.round(target - cur);
        if (diff === 0) return { ok: 'Done' };
        for (let i = 0; i < Math.abs(diff); i++) {
          await this._pressEntity(diff > 0 ? this.config.temp_up_entity : this.config.temp_down_entity);
          await this._sleep(280);
        }
        await this._sleep(500);
      }
      const final = current();
      return final !== null && Math.round(final) === Math.round(target)
        ? { ok: 'Done' } : `Couldn't reach ${target}. Check the spa display.`;
    });
  }

  async _onSetHigh()  { await this._setToTarget(this.config.high_setting, 'Set High'); }
  async _onSetLow()   { await this._setToTarget(this.config.low_setting, 'Set Low'); }
  async _onSetAway()  { await this._setToTarget(this.config.away_setting, 'Away'); }
  async _onTempUp()   { await this._pressOnce('Warmer', this.config.temp_up_entity); }
  async _onTempDown() { await this._pressOnce('Cooler', this.config.temp_down_entity); }
  async _onPump()     { await this._pressOnce('Jets', this.config.pump_button_entity); }
  async _onLights()   { await this._pressOnce('Light', this.config.lights_button_entity); }

  // Returns true if a mode state string matches the given target ('eco', 'standard', 'sleep')
  _modeMatches(stateStr, target) {
    if (target === 'eco')      return /economy|eco|^ec$/.test(stateStr);
    if (target === 'standard') return /std|standard|^st$/.test(stateStr);
    if (target === 'sleep')    return /sleep|^sl$|slp/.test(stateStr);
    return false;
  }

  // Set heating mode by pressing Warm then cycling Light until the target mode appears.
  // Cycle order (manufacturer confirmed): St -> Ec -> SL -> St
  async _setToMode(targetMode, name) {
    if (!this._hass || !this._device_norm) return;
    const current = () => {
      const s = this._hass.states[this.config.mode_entity];
      const v = s ? s.state.toLowerCase() : '';
      return ['eco', 'standard', 'sleep'].find(m => this._modeMatches(v, m)) || null;
    };
    // Already there, or no reading to steer by: pressing would only change something else
    if (current() === null || current() === targetMode) return;
    await this._work(`Switching to ${name}...`, async () => {
      // Each attempt: press Warm, wait 500ms, press Light, wait 1000ms, check mode
      for (let i = 0; i < 8; i++) {
        await this._pressEntity(this.config.temp_up_entity);
        await this._sleep(500);
        await this._pressEntity(this.config.lights_button_entity);
        await this._sleep(1000); // allow firmware to detect stable mode code and HA to propagate
        if (current() === targetMode) return { ok: `${name} mode` };
        if (current() === null) return 'Lost the reading, so I stopped. Check the spa display.';
      }
      return `Couldn't switch to ${name}. Check the spa display.`;
    });
  }

  async _onEco()      { await this._setToMode('eco', 'Economy'); }
  async _onStandard() { await this._setToMode('standard', 'Standard'); }
  async _onSleep()    { await this._setToMode('sleep', 'Sleep'); }

  getCardSize() {
    return this.config && this.config.compact ? 4 : 6;
  }

  /* Lovelace editor integration: provide a simple schema-based editor using <ha-form>
     The editor will ask for:
       - device_name (required)
       - title (optional)
       - high_setting (optional)
       - low_setting (optional)
       - away_setting (optional)
  */
  static async getConfigElement() {
    if (!customElements.get('spa-control-card-editor')) {
      class SpaControlCardEditor extends HTMLElement {
        setConfig(config) {
          this._config = config || {};
          // render once; subsequent setConfig calls update existing inputs to preserve caret/focus
          if (!this._inited) {
            this.render();
            this._inited = true;
            return;
          }

          // update input values in-place without re-rendering (preserve selection/caret)
          const dev = this.querySelector('#device_name');
          if (dev && document.activeElement !== dev && dev.value !== (this._config.device_name || '')) dev.value = this._config.device_name || '';
          const title = this.querySelector('#title');
          if (title && document.activeElement !== title && title.value !== (this._config.title || '')) title.value = this._config.title || '';
          const high = this.querySelector('#high_setting');
          const highVal = typeof this._config.high_setting !== 'undefined' ? String(this._config.high_setting) : '';
          if (high && document.activeElement !== high && high.value !== highVal) high.value = highVal;
          const low = this.querySelector('#low_setting');
          const lowVal = typeof this._config.low_setting !== 'undefined' ? String(this._config.low_setting) : '';
          if (low && document.activeElement !== low && low.value !== lowVal) low.value = lowVal;
          const away = this.querySelector('#away_setting');
          const awayVal = typeof this._config.away_setting !== 'undefined' ? String(this._config.away_setting) : '';
          if (away && document.activeElement !== away && away.value !== awayVal) away.value = awayVal;
          const modeToggle = this.querySelector('#show_mode_buttons');
          if (modeToggle) modeToggle.checked = this._config.show_mode_buttons !== false;
          const compact = this.querySelector('#compact');
          if (compact) compact.checked = !!this._config.compact;
        }
        render() {
          this.innerHTML = '';
          const container = document.createElement('div');
          container.style.padding = '8px';
          container.style.display = 'flex';
          container.style.flexDirection = 'column';
          container.style.gap = '8px';

          const makeField = (labelText, id, type = 'text', required = false) => {
            const wrapper = document.createElement('div');
            wrapper.style.display = 'flex';
            wrapper.style.flexDirection = 'column';

            const label = document.createElement('label');
            label.textContent = labelText;
            label.style.fontSize = '13px';
            label.style.marginBottom = '4px';
            wrapper.appendChild(label);

            const input = document.createElement('input');
            input.id = id;
            input.type = type;
            input.style.padding = '6px 8px';
            input.style.fontSize = '14px';
            input.style.border = '1px solid rgba(0,0,0,0.12)';
            input.required = !!required;
            if (type === 'number') input.step = '1';

            wrapper.appendChild(input);
            return { wrapper, input };
          };

          const devField = makeField('Device name (required)', 'device_name', 'text', true);
          const titleField = makeField('Title (optional)', 'title', 'text', false);
          const highField = makeField('High setting (optional)', 'high_setting', 'number', false);
          const lowField = makeField('Low setting (optional)', 'low_setting', 'number', false);
          const awayField = makeField('Away setting (optional)', 'away_setting', 'number', false);

          // Toggle: show/hide mode buttons
          const modeToggleWrapper = document.createElement('div');
          modeToggleWrapper.style.display = 'flex';
          modeToggleWrapper.style.alignItems = 'center';
          modeToggleWrapper.style.gap = '8px';
          modeToggleWrapper.style.marginTop = '4px';
          const modeToggleInput = document.createElement('input');
          modeToggleInput.id = 'show_mode_buttons';
          modeToggleInput.type = 'checkbox';
          modeToggleInput.style.width = '18px';
          modeToggleInput.style.height = '18px';
          modeToggleInput.style.cursor = 'pointer';
          const modeToggleLabel = document.createElement('label');
          modeToggleLabel.htmlFor = 'show_mode_buttons';
          modeToggleLabel.textContent = 'Show Economy / Standard / Sleep mode buttons';
          modeToggleLabel.style.fontSize = '13px';
          modeToggleLabel.style.cursor = 'pointer';
          modeToggleWrapper.appendChild(modeToggleInput);
          modeToggleWrapper.appendChild(modeToggleLabel);

          container.appendChild(devField.wrapper);
          container.appendChild(titleField.wrapper);
          container.appendChild(highField.wrapper);
          container.appendChild(lowField.wrapper);
          container.appendChild(awayField.wrapper);
          container.appendChild(modeToggleWrapper);

          // Toggle: compact layout
          const compactWrapper = modeToggleWrapper.cloneNode(true);
          const compactInput = compactWrapper.querySelector('input');
          compactInput.id = 'compact';
          const compactLabel = compactWrapper.querySelector('label');
          compactLabel.htmlFor = 'compact';
          compactLabel.textContent = 'Compact (scene and four buttons only)';
          container.appendChild(compactWrapper);

          // populate values
          devField.input.value = this._config.device_name || '';
          titleField.input.value = this._config.title || '';
          highField.input.value = typeof this._config.high_setting !== 'undefined' ? this._config.high_setting : '';
          lowField.input.value = typeof this._config.low_setting !== 'undefined' ? this._config.low_setting : '';
          awayField.input.value = typeof this._config.away_setting !== 'undefined' ? this._config.away_setting : '';
          modeToggleInput.checked = this._config.show_mode_buttons !== false;
          compactInput.checked = !!this._config.compact;

          // dispatch change events (debounced)
          let timeout = null;
          const dispatch = () => {
            // start from the current config so options without a field here survive
            const cfg = Object.assign({}, this._config, {
              type: 'custom:spa-control-card',
              device_name: devField.input.value.trim(),
              // preserve spaces the user types in the title field; only convert empty -> undefined
              title: titleField.input.value !== '' ? titleField.input.value : undefined,
              high_setting: highField.input.value !== '' ? Number(highField.input.value) : undefined,
              low_setting: lowField.input.value !== '' ? Number(lowField.input.value) : undefined,
              away_setting: awayField.input.value !== '' ? Number(awayField.input.value) : undefined,
              show_mode_buttons: modeToggleInput.checked,
              compact: compactInput.checked || undefined,
            });
            this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg } }));
          };
          const schedule = () => {
            if (timeout) clearTimeout(timeout);
            timeout = setTimeout(dispatch, 250);
          };

          [devField.input, titleField.input, highField.input, lowField.input, awayField.input].forEach(i => {
            i.addEventListener('input', schedule);
          });
          modeToggleInput.addEventListener('change', dispatch);
          compactInput.addEventListener('change', dispatch);

          this.appendChild(container);
        }
      }
      customElements.define('spa-control-card-editor', SpaControlCardEditor);
    }
    return document.createElement('spa-control-card-editor');
  }

  static getStubConfig() {
    return { type: 'custom:spa-control-card', device_name: '', title: '', high_setting: undefined, low_setting: undefined, show_mode_buttons: true };
  }
}

if (!customElements.get('spa-control-card')) {
  customElements.define('spa-control-card', SpaControlCard);
} else {
  console.warn('spa-control-card already defined; skipping re-definition');
}

// Make it show up in the "Add Card" UI
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'spa-control-card',
  name: 'Spa Control Card',
  description: 'Control Spa: set temps, lights, pumps, and view status',
  preview: true,
  documentationURL: 'https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/'
});