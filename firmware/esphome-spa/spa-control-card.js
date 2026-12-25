/*
Spa Control Card — an 8-bit side-scroller Lovelace card for the esp32-spa firmware.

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
high_setting: 103         # optional, adds a Set High button
low_setting: 98           # optional, adds a Set Low button
show_mode_buttons: true   # optional
compact: true             # optional, a short card with just the scene and four buttons

Notes:
- The scene shows the tub's state: flames while heating, bubbles with the jets
  on, pink water with the light on.
- Set High, Set Low and the mode buttons press tub buttons until the display
  shows the right value, so they are off while there is no reading to check.
- Entity IDs are built from device_name. Override any of them with the
  *_entity options assigned in setConfig().
*/

// "Press Start 2P" by CodeMan38, SIL Open Font License 1.1, cut down to the
// characters used here. Embedded so the card needs no internet access. It is
// registered on the document because @font-face is ignored in a shadow root.
const SPA_FONT = 'data:font/woff2;base64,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';
if (window.FontFace && !window.__spaPixelFont) {
  window.__spaPixelFont = new FontFace('Spa Pixel', `url(${SPA_FONT})`);
  window.__spaPixelFont.load().then(f => document.fonts.add(f)).catch(() => {});
}

const SPA_COLORS = {
  sky: ['#5b3fd1', '#8a4fd8', '#d765c4', '#ff9f7a'], moon: '#fff3b8', hill: '#6a3aa6', tree: '#33235e', ground: '#58c94b',
  wood: '#c9793a', wood2: '#a65c2a', rim: '#eba75c', hoop: '#5b3a52', water: '#2f8fd6', lit: '#ff6ad5', foam: '#ffffff',
  fire: '#ff5a36', fire2: '#ffe45c', k: '#1c1038', y: '#ffe45c', h: '#e0a92c', o: '#ff7a2f',
};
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

// Draws one frame. state: { heater, jets, light, moon } booleans.
function drawSpaScene(canvas, state, f) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const p = SPA_COLORS, W = canvas.width, H = canvas.height, cx = W >> 1, cy = H - 41;
  const rect = (color, x, y, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const ellipse = (rx, ry, color) => {
    for (let y = -ry; y <= ry; y++) {
      const w = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.5)) ** 2));
      rect(color, cx - w, cy + y, w * 2);
    }
  };

  p.sky.forEach((color, i) => rect(color, 0, i * H / 4, W, H / 4 + 1));
  if (state.moon) [[4, 8], [2, 12], [0, 16], [0, 16], [0, 16], [0, 16], [2, 12], [4, 8]]
    .forEach(([x, w], i) => rect(p.moon, W - 34 + x, 8 + i * 2, w, 2));
  for (let x = 0; x < W; x++) {
    const h = Math.round(16 + 9 * Math.sin(x / 15) + 5 * Math.sin(x / 6));
    rect(p.hill, x, H - 8 - h, 1, h);
  }
  [8, 24, 134, 150].forEach((x, i) => {
    for (let r = 0; r < 26 - i % 2 * 6; r++) {
      const half = (r % 7 >> 1) + (r >> 3) * 2;
      rect(p.tree, x - half, H - 34 + i % 2 * 6 + r, half * 2 + 1);
    }
  });
  rect(p.ground, 0, H - 8, W, 8);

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
      const a = i * 2.4 + f * 0.7, r = 8 + (i * 7 + f * 3) % 25;
      rect(p.foam, cx + Math.cos(a) * r, cy + Math.sin(a) * r / 6.5, 2, 1);
    }
  }

  const duckY = cy - 9 + (f >> 1) % 2;
  SPA_DUCK.forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') rect(p[k], cx - 6 + x, duckY + y); }));

  [-24, 16, 26].forEach((x, i) => {
    for (let y = 0; y < 9; y++) {
      if ((y + f + i * 2) % 7 < 5) rect(p.foam, cx + x + Math.round(Math.sin((y + f) / 1.6 + i) * 2), cy - 11 - y * 2, 2, 2);
    }
  });
}

class SpaControlCard extends HTMLElement {
  setConfig(config) {
    // Copy the config into a mutable object — Home Assistant may pass an immutable/frozen object
    this.config = Object.assign({}, config || {});
    if (!this._container) this._render();

    const titleEl = this.querySelector('#card_title');
    titleEl.textContent = this.config.title || '';
    titleEl.hidden = !this.config.title;
    this.querySelector('.spa8').classList.toggle('compact', !!this.config.compact);
    this.querySelector('.set-label').textContent = this.config.set_label || 'Set';

    // Device name (required); if missing, show inline message rather than throwing so UI remains stable
    const device = this.config.device_name || this.config.esp_device || this.config.device;
    this._device_norm = device ? this._normalizeDeviceName(device) : '';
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
    };
    for (const key in defaults) if (!this.config[key]) this.config[key] = defaults[key];

    this.querySelector('#set_high_btn').hidden = typeof this.config.high_setting === 'undefined';
    this.querySelector('#set_low_btn').hidden = typeof this.config.low_setting === 'undefined';
    this._update();
  }

  _render() {
    this._container = document.createElement('div');
    this._container.innerHTML = `
      <ha-card class="spa8-card">
        <style>
          /* 20px matches the larger Home Hub cards; themes like Noctis set 5px */
          .spa8-card { border:none; border-radius:20px; overflow:hidden; }
          .spa8 { container-type:inline-size; container-name:spa8; overflow:hidden; border-radius:inherit; background:#1c1038; color:#fff; font-family:'Spa Pixel','Press Start 2P',monospace; font-size:12px; line-height:1.5; -webkit-font-smoothing:none; }
          .spa8 [hidden] { display:none !important; }
          .spa8 #card_title { padding:16px 16px 0; font-size:14px; overflow-wrap:anywhere; }
          .spa8 .hud { display:grid; grid-template-columns:1.25fr 1.1fr 1.1fr; gap:8px; padding:12px 16px; }
          .spa8 .hud > div { min-width:0; }
          .spa8 .hud b { display:block; font-weight:400; font-size:18px; line-height:28px; color:#ffe45c; white-space:nowrap; }
          .spa8 .hud #mode-label { font-size:12px; }
          .spa8 canvas { display:block; width:100%; image-rendering:pixelated; }
          .spa8 .msg { min-height:58px; box-sizing:border-box; padding:11px 16px; border-top:6px solid #58c94b; background:#1c1038; font-size:11px; line-height:1.6; }
          .spa8 .keys { display:grid; gap:10px; padding:14px; background:#7a4a26; }
          .spa8 .row { display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); gap:8px; }
          .spa8 button { min-height:44px; margin:0; padding:4px 0; border:0; border-radius:20px; font:inherit; font-size:10px; cursor:pointer; touch-action:manipulation; background:#4d2c14; color:#ffdcae; }
          .spa8 .main button { min-height:58px; font-size:11px; color:#1c1038; background:var(--c); box-shadow:inset 4px 4px 0 #ffffff90, inset -4px -4px 0 #00000045; }
          .spa8 button.tap { transform:translateY(4px); }
          .spa8 .main button.tap { box-shadow:inset 4px 4px 0 #00000045; }
          .spa8 button[aria-pressed=true] { background:#fff; color:#1c1038; }
          .spa8 button:disabled { opacity:.5; cursor:not-allowed; }
          .spa8 button:focus-visible { outline:3px solid #fff; outline-offset:1px; }
          .spa8.busy .keys { opacity:.6; }
          @container spa8 (max-width: 420px) {
            .spa8 .hud { padding:12px 14px; gap:6px; }
            .spa8 .hud > div { font-size:10px; }
            .spa8 .hud b { font-size:14px; }
            .spa8 .hud #mode-label { font-size:10px; }
            .spa8 .keys { padding:10px; }
            .spa8 .main button { font-size:9px; }
            .spa8 button { font-size:8px; }
          }
          @container spa8 (max-width: 310px) {
            .spa8 .hud b { font-size:11px; }
            .spa8 .hud #mode-label { font-size:8px; }
            .spa8 .main .row { grid-auto-flow:row; grid-template-columns:1fr 1fr; }
          }
          /* Compact: scene with the temperatures over it on the left, buttons on the right */
          .spa8.compact { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); position:relative; }
          .spa8.compact #card_title, .spa8.compact #set-strip, .spa8.compact #mode-strip, .spa8.compact .hud > div:last-child { display:none; }
          .spa8.compact .hud { position:absolute; top:0; left:0; width:56.5%; box-sizing:border-box; display:flex; justify-content:space-between; padding:11px 10px 0 14px; pointer-events:none; }
          .spa8.compact .hud > div { font-size:9px; }
          .spa8.compact .hud b { font-size:13px; line-height:20px; }
          .spa8.compact canvas { grid-area:1/1; height:100%; object-fit:cover; object-position:bottom; }
          .spa8.compact .keys { grid-area:1/2; padding:8px; }
          .spa8.compact .main, .spa8.compact .main .row { height:100%; }
          .spa8.compact .main .row { grid-auto-flow:row; grid-template-columns:minmax(0,1fr) minmax(0,1fr); grid-auto-rows:minmax(52px,1fr); }
          .spa8.compact .main button { font-size:10px; min-height:52px; }
          .spa8.compact .msg { grid-area:2/1/3/3; min-height:0; padding:9px 14px 10px; border-top-width:4px; font-size:9px; }
          @container spa8 (max-width: 420px) {
            .spa8.compact .hud b { font-size:11px; }
            .spa8.compact .main button { font-size:8px; }
          }
        </style>
        <div class="spa8">
          <div id="card_title" hidden></div>
          <div class="hud">
            <div>Water<b class="meas">--</b></div>
            <div><span class="set-label">Set</span><b class="set">--</b></div>
            <div>Mode<b id="mode-label">--</b></div>
          </div>
          <canvas width="160" height="84" role="img"></canvas>
          <div class="msg" id="config_msg" aria-live="polite"></div>
          <div class="keys">
            <div class="main"><div class="row">
              <button id="temp_up_btn" style="--c:#ff7a59">Warmer</button>
              <button id="temp_down_btn" style="--c:#62c8ff">Cooler</button>
              <button id="lights_btn" style="--c:#ffe45c">Light</button>
              <button id="pump_btn" style="--c:#7fe0b0">Jets</button>
            </div></div>
            <div class="row" id="set-strip">
              <button id="set_low_btn" hidden>Set Low</button>
              <button id="set_high_btn" hidden>Set High</button>
            </div>
            <div class="row" id="mode-strip" hidden>
              <button id="eco_btn" data-mode="eco">Economy</button>
              <button id="standard_btn" data-mode="standard">Standard</button>
              <button id="sleep_btn" data-mode="sleep">Sleep</button>
            </div>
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
    setupBtn('#temp_up_btn', this._onTempUp);
    setupBtn('#temp_down_btn', this._onTempDown);
    setupBtn('#set_high_btn', this._onSetHigh);
    setupBtn('#set_low_btn', this._onSetLow);
    setupBtn('#pump_btn', this._onPump);
    setupBtn('#lights_btn', this._onLights);
    setupBtn('#eco_btn', this._onEco);
    setupBtn('#standard_btn', this._onStandard);
    setupBtn('#sleep_btn', this._onSleep);

    this._frame = 0;
    this._scene = { heater: false, jets: false, light: false, moon: true };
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

    this.querySelector('.meas').textContent = water;
    this.querySelector('.set').textContent = now.set;
    this.querySelector('#mode-label').textContent = modeName;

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
    this.querySelectorAll('#set-strip button').forEach(b => { b.disabled = noSet; });
    this.querySelector('#set-strip').hidden = !this.querySelector('#set-strip button:not([hidden])');
    this.querySelectorAll('.main button').forEach(b => { b.disabled = offline; });
    this.querySelector('.spa8').classList.toggle('busy', !!this._working);

    this._scene = { heater: !!now.heater, jets: !!now.jets, light: !!now.light, moon: !this.config.compact };
    const word = v => (v === null ? 'unknown' : v ? 'on' : 'off');
    this.querySelector('canvas').setAttribute('aria-label',
      `Hot tub. Heater ${word(now.heater)}, jets ${word(now.jets)}, light ${word(now.light)}.`);
    this._draw();

    // Say what changed since the last reading
    const was = this._seen;
    this._seen = now;
    if (was && !this._working) {
      const turned = (key, on, off) => {
        if (was[key] !== null && now[key] !== null && was[key] !== now[key]) this._message = now[key] ? on : off;
      };
      if (was.set !== now.set && now.set !== '--') this._message = `Set to ${now.set}.`;
      if (was.mode !== mode && mode) this._message = `${modeName} mode.`;
      turned('heater', 'The heater fires up.', 'The heater rests.');
      turned('light', 'The water begins to glow.', 'The light goes out.');
      turned('jets', 'The jets roar to life!', 'The water grows still.');
    }

    let text = this._message;
    if (!button) text = `Can't find ${this.config.temp_up_entity}. Check the device name.`;
    else if (offline) text = 'The spa controller is offline.';
    else if (!text) text = water === '--' ? (this.config.compact ? 'No temperature yet. Buttons still work.' : 'No temperature yet. The top buttons still work.') : 'The duck approves.';
    this._setText(text);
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

  _showConfigMessage(msg) {
    this._message = msg;
    this._setText(msg);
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
    return this._hass.callService('button', 'press', { entity_id: entityId });
  }

  // One press of one tub button
  async _pressOnce(name, entityId) {
    if (this._busy || !this._hass || !this._device_norm) return;
    this._busy = true;
    this._showConfigMessage(`${name} pressed.`);
    try {
      await this._pressEntity(entityId);
    } catch (e) {
      console.warn('spa-control-card: press failed', entityId, e);
      this._showConfigMessage(`${name} didn't go through. Try again.`);
    } finally {
      this._busy = false;
    }
  }

  // Runs a many-press job with the card dimmed, then shows the message it returns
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
    this._message = result;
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
        if (diff === 0) return `Set to ${target}.`;
        for (let i = 0; i < Math.abs(diff); i++) {
          await this._pressEntity(diff > 0 ? this.config.temp_up_entity : this.config.temp_down_entity);
          await this._sleep(280);
        }
        await this._sleep(500);
      }
      const final = current();
      return final !== null && Math.round(final) === Math.round(target)
        ? `Set to ${target}.` : `Couldn't reach ${target}. Check the spa display.`;
    });
  }

  async _onSetHigh()  { await this._setToTarget(this.config.high_setting, 'Set High'); }
  async _onSetLow()   { await this._setToTarget(this.config.low_setting, 'Set Low'); }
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
        if (current() === targetMode) return `${name} mode.`;
        if (current() === null) return 'Lost the reading, so I stopped. Check the spa display.';
      }
      return `Couldn't switch to ${name}. Check the spa display.`;
    });
  }

  async _onEco()      { await this._setToMode('eco', 'Economy'); }
  async _onStandard() { await this._setToMode('standard', 'Standard'); }
  async _onSleep()    { await this._setToMode('sleep', 'Sleep'); }

  getCardSize() {
    return this.config && this.config.compact ? 4 : 9;
  }

  /* Lovelace editor integration: provide a simple schema-based editor using <ha-form>
     The editor will ask for:
       - device_name (required)
       - title (optional)
       - high_setting (optional)
       - low_setting (optional)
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
              show_mode_buttons: modeToggleInput.checked,
              compact: compactInput.checked || undefined,
            });
            this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg } }));
          };
          const schedule = () => {
            if (timeout) clearTimeout(timeout);
            timeout = setTimeout(dispatch, 250);
          };

          [devField.input, titleField.input, highField.input, lowField.input].forEach(i => {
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