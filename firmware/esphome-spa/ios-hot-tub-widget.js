// Hot Tub: a Home Screen widget for the Scriptable app.
// Draws the same scene as spa-control-card.js, whose drawing code is copied
// here, so change both together. Tapping it opens a dashboard.
// Run it once inside Scriptable to save your Home Assistant access token,
// which is kept in this iPhone's keychain and not in this file.

// Set these two: your Home Assistant address, and the dashboard a tap opens
const HA_URL = 'http://homeassistant.local:8123';
const OPEN = 'homeassistant://navigate/lovelace';
const DEVICE = 'esp32_spa_spa';
// To preview a look, put a value here, such as 'autumn' and 'dusk'
const FIX_SEASON = ''; // spring, summer, autumn, winter
const FIX_TIME = '';   // dawn, day, dusk, night

const KEY = 'hot-tub-widget-ha-token';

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
  const W = canvas.width, H = canvas.height, cx = state.cx, cy = H - 41, skyX = state.skyX;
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
  if (night) for (let i = 0; i < state.stars; i++) if ((i * 5 + f) % 23 > 2) rect(i % 4 ? '#c9d2ff' : '#ffffff', (i * 47 + 11) % W, (i * 29 + 3) % (H - 36));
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

// ---- Reading Home Assistant ----
async function read(token) {
  const get = async id => {
    const req = new Request(`${HA_URL}/api/states/${id}`);
    req.headers = { Authorization: `Bearer ${token}` };
    req.timeoutInterval = 8;
    req.allowInsecureRequest = true; // so a plain http address works
    const text = await req.loadString();
    const code = req.response.statusCode;
    if (code === 404) return null; // not added to Home Assistant yet
    if (code !== 200) throw new Error(code === 401 ? 'token' : `status ${code}`);
    return JSON.parse(text);
  };
  const ids = {
    water: `sensor.${DEVICE}_measured_temp`, set: `sensor.${DEVICE}_set_temp`,
    heater: `binary_sensor.${DEVICE}_heater_status`, jets: `binary_sensor.${DEVICE}_pump_status`, light: `binary_sensor.${DEVICE}_light_status`,
    button: `button.${DEVICE}_warm`, sun: 'sun.sun',
  };
  const names = Object.keys(ids);
  const states = await Promise.all(names.map(n => get(ids[n])));
  return Object.fromEntries(names.map((n, i) => [n, states[i]]));
}

function describe(ha, problem) {
  const known = s => (s && !['unknown', 'unavailable', ''].includes(s.state) ? s : null);
  const temp = s => {
    const k = known(s), n = k ? Number(k.state) : NaN;
    return Number.isFinite(n) ? { n, text: `${Math.round(n * 10) / 10}${k.attributes.unit_of_measurement || '°'}` } : null;
  };
  const on = s => { const k = known(s); return k ? k.state === 'on' : null; };
  const water = temp(ha.water), set = temp(ha.set), heater = on(ha.heater);
  let status = '';
  if (problem) status = problem;
  else if (!ha.button) status = 'Not connected yet';
  else if (ha.button.state === 'unavailable') status = 'Controller is offline';
  else if (!water) status = 'No temperature yet';
  else if (heater) status = 'Heating';
  else if (heater === false) status = set && water.n < set.n ? 'Heater off' : 'Up to temperature';
  return { water: water ? water.text : '--', set: set ? `Set to ${set.text}` : '', status, heater: !!heater, jets: !!on(ha.jets), light: !!on(ha.light) };
}

// ---- Drawing ----
// The scene is painted into a small grid first, then copied to an image as
// solid blocks, which keeps the pixels sharp and the widget quick.
function sceneImage(look, state, frame) {
  const { W, H, scale } = look;
  const grid = new Array(W * H).fill('#000000');
  const canvas = { width: W, height: H, getContext: () => ({
    fillStyle: '#000000',
    fillRect(x, y, w, h) {
      const x0 = Math.max(0, x), x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
      for (let j = Math.max(0, y); j < y1; j++) for (let i = x0; i < x1; i++) grid[j * W + i] = this.fillStyle;
    },
  }) };
  drawSpaScene(canvas, state, frame);

  // Darken behind the text
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = look.shade(x / W, y / H);
    if (a > 0) grid[y * W + x] = spaMix(grid[y * W + x], '#1a212e', Math.round(a * 24) / 24);
  }

  const ctx = new DrawContext();
  ctx.size = new Size(W * scale, H * scale);
  ctx.opaque = true;
  ctx.respectScreenScale = false;
  const colors = {};
  const used = new Array(W * H).fill(false);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (used[y * W + x]) continue;
    const color = grid[y * W + x];
    let w = 1, h = 1;
    while (x + w < W && !used[y * W + x + w] && grid[y * W + x + w] === color) w++;
    grow: while (y + h < H) {
      for (let i = 0; i < w; i++) if (used[(y + h) * W + x + i] || grid[(y + h) * W + x + i] !== color) break grow;
      h++;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used[(y + j) * W + x + i] = true;
    ctx.setFillColor(colors[color] || (colors[color] = new Color(color)));
    ctx.fillRect(new Rect(x * scale, y * scale, w * scale, h * scale));
  }
  return ctx.getImage();
}

const LOOKS = {
  small: { W: 104, H: 104, cx: 52, skyX: 88, stars: 26, scale: 6, big: 27, text: 12, pad: 13, shade: (x, y) => Math.max(0, 0.7 - y * 1.5) },
  medium: { W: 240, H: 112, cx: 164, skyX: 112, stars: 50, scale: 5, big: 34, text: 14, pad: 16, shade: x => Math.max(0, 0.8 - x * 1.45) },
  large: { W: 172, H: 180, cx: 86, skyX: 140, stars: 70, scale: 6, big: 46, text: 17, pad: 20, shade: (x, y) => Math.max(0, 0.65 - y * 1.4) },
};

async function build(family) {
  const look = LOOKS[family] || LOOKS.medium;
  const now = new Date();
  let ha = {}, problem = '';
  if (!Keychain.contains(KEY)) problem = 'Open Scriptable to set up';
  else {
    try { ha = await read(Keychain.get(KEY)); } catch (e) {
      console.warn(String(e));
      problem = e.message === 'token' ? 'Access token was refused' : 'Can\'t reach Home Assistant';
    }
  }
  const info = describe(ha, problem);
  const image = sceneImage(look, {
    heater: info.heater, jets: info.jets, light: info.light, cx: look.cx, skyX: look.skyX, stars: look.stars,
    season: FIX_SEASON || spaSeason(now, 1), time: FIX_TIME || spaTimeOfDay(ha.sun, now),
  }, Math.floor(now.getTime() / 60000) % 1000);

  const w = new ListWidget();
  w.backgroundImage = image;
  w.url = OPEN;
  w.refreshAfterDate = new Date(now.getTime() + 15 * 60000);
  w.setPadding(look.pad, look.pad, look.pad - 3, look.pad);
  const line = (text, font, opacity = 1) => {
    if (!text) return;
    const t = w.addText(text);
    t.font = font;
    t.textColor = new Color('#ffffff', opacity);
    t.shadowColor = new Color('#0b1240');
    t.shadowRadius = 3;
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.7;
  };
  line(info.water, Font.boldSystemFont(look.big));
  line(info.set, Font.systemFont(look.text));
  line(info.status, Font.systemFont(look.text));
  w.addSpacer();
  if (family !== 'small') {
    const time = new DateFormatter();
    time.useNoDateStyle();
    time.useShortTimeStyle();
    line(time.string(now), Font.systemFont(11), 0.75);
  }
  return w;
}

// ---- Running it inside Scriptable ----
async function askToken() {
  const a = new Alert();
  a.title = 'Home Assistant token';
  a.message = 'In Home Assistant, tap your name, then Security, then Create token. Paste it here.';
  a.addSecureTextField('Access token', '');
  a.addAction('Save');
  a.addCancelAction('Cancel');
  if (await a.presentAlert() !== 0) return false;
  const token = a.textFieldValue(0).trim();
  if (!token) return false;
  Keychain.set(KEY, token);
  return true;
}

if (config.runsInWidget) {
  Script.setWidget(await build(config.widgetFamily));
} else {
  let ready = Keychain.contains(KEY) || await askToken();
  if (ready) {
    const menu = new Alert();
    menu.title = 'Hot Tub widget';
    menu.addAction('Preview medium');
    menu.addAction('Preview small');
    menu.addAction('Preview large');
    menu.addAction('Change token');
    menu.addDestructiveAction('Remove token');
    menu.addCancelAction('Close');
    const pick = await menu.presentSheet();
    if (pick === 3) ready = await askToken();
    if (pick === 4) Keychain.remove(KEY);
    if (pick === 0 || (pick === 3 && ready)) await (await build('medium')).presentMedium();
    if (pick === 1) await (await build('small')).presentSmall();
    if (pick === 2) await (await build('large')).presentLarge();
  }
}
Script.complete();
