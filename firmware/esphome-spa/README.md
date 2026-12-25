# ESPHome fork (experimental)

Replaces `firmware/v1`'s custom `esp-mqtt` firmware (now deleted): instead of
writing the Balboa display decode from scratch, this vendors
[kgstorm/Balboa-GS100-with-VL260-topside][kg] and runs it as upstream
intended: talking to Home Assistant, controlled from the HA phone app, rather
than through this project's Mosquitto/Node-RED stack.

**Status: buttons work, display decode doesn't.** Flashed and on the tub.
Warm/Cool/Light/Jets presses from Home Assistant reach the panel. The display
tap decodes nothing yet: every frame arrives fragmented (`Dropped N
partial/incomplete frames`), so there's no temperature in HA. kgstorm's decode
was verified on a GS100 pack with VL200/VL400-series panels; this tub is a
Mach 7 (RS-81) with a VL240.
See [`docs/logic-analyzer-debug.md`](../../docs/logic-analyzer-debug.md).

**Until the decode works, don't use Spa Heating Mode or Spa Filter Cycle in
Home Assistant.** They press buttons until the display shows the requested
value, which it never does, so they run through all 8 tries. Set Spa High/Low
do nothing while the set temperature is unknown, but a wrong reading could
make them press up to 30 times, so leave those alone too. The four plain
buttons are fine: one press each.

## Provenance

- Upstream: <https://github.com/kgstorm/Balboa-GS100-with-VL260-topside>
- Pinned commit: `044e87d746f30bd3202a3a62683cf3b95865d6b5`
- License: MIT — see `LICENSE.upstream` (copied verbatim from upstream)

Vendored, not pulled live via `external_components: source: github://...`,
so the panel-decode logic (`esp32-spa/inputs/esp32-spa.h`) stays put even if
upstream changes, and this fork's edits are easy to diff against a known
base.

## What was changed vs. upstream

- **`api:` left as-is.** Entities are controlled through Home Assistant and
  the `spa-control-card.js` Lovelace card (see Frontend, below) — not
  MQTT.
- **Removed the `update:`/second `ota:` platform** that polled kgstorm's
  hosted `manifest.json` for firmware updates — meaningless once this fork
  diverges from upstream, and undesirable to leave pointed at someone else's
  release feed.
- **Removed the automatic button presses.** Upstream pressed WARM/LIGHT and
  COOL/JETS after every boot to read the heating mode and filter cycle, and
  COOL/LIGHT at boot in Sleep mode and whenever 6 hours passed without a set
  temperature. Those are real presses on the tub, and without a working
  display decode their effect can't be seen. Buttons are now pressed only on
  a command from HA; mode, filter cycle and set temperature stay unknown or
  go stale there until the panel shows them.
- **Restyled the Lovelace card** around a pixel-art scene, in the dashboard's
  own colours, with a message line. It turns off the mode and Set High/Low
  buttons while there is no reading, because they press until the display
  matches; upstream's mode buttons pressed blindly. Upstream's config options
  and entity names still work.
- **GPIO pins left as upstream's** (CLK=35, DATA=34, WARM=25, COOL=26,
  LIGHT=27, PUMP=32) — and these turn out to already match
  `hardware/esp32-spa`'s wiring table (see the root README's Firmware
  section), so no pin remapping was actually needed here.

## Building

```
pip install esphome   # or the Docker image, see project notes
cp secrets.yaml.example secrets.yaml   # fill in real values
esphome compile esp32-spa.yaml
```

## Home Assistant setup

Home Assistant is separate from this build step. This project's runs in
Docker on a home server, but any install that can reach the ESP32 works:

1. Install Home Assistant — [HA Container](https://www.home-assistant.io/installation/linux#docker-compose)
   suits a machine that already runs other services; HA OS is the
   alternative if you'd rather give it the whole disk.
2. First flash is over USB (`esphome run esp32-spa.yaml`); after that, HA's
   **ESPHome** integration (Settings → Devices & Services → Add Integration
   → ESPHome) discovers the device on the network via `api:` and handles
   OTA updates from then on — no need to keep running `esphome` by hand.
3. `secrets.yaml`'s `api_key` is the noise-encryption PSK HA and the device
   share; HA will ask for it (or auto-fill it if it discovered the key from
   the device) when you add the integration.

### Frontend

`spa-control-card.js` (based on upstream's) is a custom Lovelace card
purpose-built for this firmware's entities. The scene shows the tub's state:
flames while heating, bubbles with the jets on, pink water with the light on.
Its sky follows HA's `sun.sun` entity and its scenery follows the season. To
preview one, set `season: autumn` or `time_of_day: dusk`.

1. Copy `spa-control-card.js` into HA's `config/www/` folder.
2. In the dashboard you want it on: **⋮ menu → Manage resources → Add
   resource**, URL `/local/spa-control-card.js`, type **JavaScript Module**.
3. **Add Card → Spa Control Card**, or add this YAML directly:

   ```yaml
   type: 'custom:spa-control-card'
   device_name: 'esp32-spa'   # matches esphome: name: in esp32-spa.yaml
   title: 'Hot Tub Control'
   # compact: true   # about 175px tall: just the scene and the four buttons
   ```

With `compact: true` and the [browser_mod](https://github.com/thomasloven/hass-browser_mod)
integration installed, tapping the scene opens a large version of the card in a
pop-up, with every button and a graph of the last 24 hours.

`low_setting: 102` and `high_setting: 104` add "Set to 102°" and "Set to 104°"
buttons, and `away_setting: 90` an "Away 90°" one, in the unit your Home
Assistant shows. They press Warmer or Cooler until the tub's
display matches, so they're off while there is no reading.

If the tub's display shows an error code, the card's message line says so.

If the card doesn't show up, hard-refresh the dashboard
(Ctrl/Cmd+Shift+R) — HA aggressively caches Lovelace resources. After
updating the file, change the resource URL to `/local/spa-control-card.js?v=2`
(then `?v=3`, and so on) so phones pick it up too.

### iPhone widget

`ios-hot-tub-widget.js` draws the same scene as a Home Screen widget, using
the free [Scriptable](https://scriptable.app) app. It shows the temperature,
set temperature and status. iOS refreshes it about every 15 minutes at best,
nothing in it moves, and it has no buttons: use the Home Assistant app's own
widgets for those.

1. Set `HA_URL` and `OPEN` at the top of the script, then paste it into a new
   script in Scriptable.
2. In HA, create a long-lived access token (your name → **Security**). It
   gives full access to your account, so don't put it in the script.
3. Run the script in Scriptable and paste the token when asked. It's kept in
   the iPhone's keychain.
4. Add a Scriptable widget to the Home Screen and choose the script under
   **Edit Widget**. The script draws small, medium and large sizes.

[kg]: https://github.com/kgstorm/Balboa-GS100-with-VL260-topside
