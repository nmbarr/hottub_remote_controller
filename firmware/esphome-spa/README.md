# ESPHome fork (experimental)

Replaces `firmware/v1`'s custom `esp-mqtt` firmware (now deleted): instead of
writing the Balboa display decode from scratch, this vendors
[kgstorm/Balboa-GS100-with-VL260-topside][kg] and runs it as upstream
intended: talking to Home Assistant, controlled from the HA phone app, rather
than through this project's Mosquitto/Node-RED stack.

**Status: working on the tub**, a Mach 7 (RS-81) pack with a VL240 panel.
Water and set temperature, jets and light are read from the display, and
all four buttons work from Home Assistant. The jets status comes from a
recording of the display and hasn't been checked live yet. The heater status
stays unknown. The set temperature is unknown after a restart until a Warm or
Cool press makes the panel show it.

This tub also starts its jets by itself after power-up, with or without the
board, and Jets presses did nothing while they ran.

About 8% of frames arrive damaged and are dropped, and now and then a wrong
reading gets through for a second. So don't automate heating on these values
yet, and **don't use Spa Heating Mode or Spa Filter Cycle**: they press buttons
until the display shows the requested value, and that hasn't been tested on
this panel. Set Spa High/Low can press up to 30 times. The four plain buttons
press once each.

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
  temperature. Those are real presses on the tub. Buttons are now pressed
  only on a command from HA; mode, filter cycle and set temperature stay
  unknown or go stale there until the panel shows them.
- **Read the light from the last status bit.** The VL240 sends it there.
  Upstream reads the bit before it, and rejects any frame whose last bit is 1,
  which froze every reading while the light was on.
- **Read the jets from the bit upstream calls the heater.** On the VL240 it
  follows the Jets button. Spa Heater Status is no longer published, because
  its bit isn't known.
- **Read the VL240's 9**, which has a bottom segment that upstream's doesn't.
  Without it, no temperature from 90 to 99 could be read.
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

A build reports itself to Home Assistant as version 0.1 unless you say
otherwise. To build a released version, check out its tag and pass the
number: `esphome -s version 0.4 run esp32-spa.yaml`.

The binaries on the releases page are built with the placeholder secrets from
`secrets.yaml.example`. Don't put them on a board that's already set up: Home
Assistant would lose its connection. Build your own instead.

## Home Assistant setup

Home Assistant is separate from this build step. This project's runs in
Docker on a home server, but any install that can reach the ESP32 works:

1. Install Home Assistant — [HA Container](https://www.home-assistant.io/installation/linux#docker-compose)
   suits a machine that already runs other services; HA OS is the
   alternative if you'd rather give it the whole disk.
2. Flash the ESP32 over USB, disconnected from the tub:
   `esphome run esp32-spa.yaml`.
3. Put it on your Wi-Fi. The network isn't in `secrets.yaml`: when the ESP32
   can't join one it knows, it starts its own, **Esp32-Spa Fallback Hotspot**.
   Join that from a phone with the `ap_password` from `secrets.yaml`, and
   pick your Wi-Fi on the page that opens (or go to `http://192.168.4.1`).
   It remembers the network through later flashes.
4. In HA, go to **Settings → Devices & services**. Add the discovered
   **esp32-spa**, or choose **Add integration → ESPHome** and enter its IP
   address. The encryption key it asks for is `api_key` from `secrets.yaml`.
5. **Check the entity IDs.** If you give the device an area, HA may put the
   area in front of them: `button.esp32_spa_spa_warm` becomes
   `button.back_porch_esp32_spa_spa_warm`. Either is fine, but the card and
   the iPhone widget must be told which (see below).
6. On the device's page, set **Spa Display Unit** to match the tub's panel.
   It starts on °C, which makes a Fahrenheit tub's temperatures wrong.

Later firmware updates can go over Wi-Fi, but not from HA: its ESPHome
integration doesn't build firmware. Run
`esphome run esp32-spa.yaml --device <the ESP32's IP address>`.

### Frontend

`spa-control-card.js` (based on upstream's) is a custom Lovelace card
purpose-built for this firmware's entities. The scene shows the tub's state:
flames while heating, bubbles with the jets on, pink water with the light on.
The flames don't appear for now, because the heater status is unknown. The sky
follows HA's `sun.sun` entity and the scenery follows the season. To preview
one, set `season: autumn` or `time_of_day: dusk`.

1. Copy `spa-control-card.js` into HA's `config/www/` folder.
2. In the dashboard you want it on: **⋮ menu → Manage resources → Add
   resource**, URL `/local/spa-control-card.js`, type **JavaScript Module**.
3. **Add Card → Spa Control Card**, or add this YAML directly:

   ```yaml
   type: 'custom:spa-control-card'
   device_name: 'esp32-spa'   # see below if your entity IDs start differently
   title: 'Hot Tub Control'
   # compact: true   # about 175px tall: just the scene and the four buttons
   ```

`device_name` is what your entity IDs have before `_spa_warm`. If yours is
`button.back_porch_esp32_spa_spa_warm`, use `back_porch_esp32_spa`.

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
   script in Scriptable. If your entity IDs have an area in front, change
   `DEVICE` too, such as to `back_porch_esp32_spa_spa`.
2. In HA, create a long-lived access token (your name → **Security**). It
   gives full access to your account, so don't put it in the script.
3. Run the script in Scriptable and paste the token when asked. It's kept in
   the iPhone's keychain.
4. Add a Scriptable widget to the Home Screen and choose the script under
   **Edit Widget**. The script draws small, medium and large sizes.

If it says "Not connected yet", `DEVICE` doesn't match your entity IDs. To check
a fix without waiting for iOS, run the script and choose a preview.

[kg]: https://github.com/kgstorm/Balboa-GS100-with-VL260-topside
