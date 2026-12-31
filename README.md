# Hot Tub Remote Controller

[![CI](https://github.com/nmbarr/hottub_remote_controller/actions/workflows/ci.yml/badge.svg)](https://github.com/nmbarr/hottub_remote_controller/actions/workflows/ci.yml)

Hardware and firmware for a remote monitor/controller that taps into a hot
tub's control system, exposing status and control over WiFi in addition to
the tub's built-in panel.

## Status

A hand-wired prototype is on the tub. Home Assistant shows the water and set
temperatures, jets and light, and can press the buttons. The heater status
stays unknown: how this panel shows it hasn't been found. Rev A boards were
ordered in December 2026, bare, to be soldered by hand. Until they're built
and tested, the prototype stays in use.

The rev A board sits inline on the topside harness: the tub plugs into J1, the
panel into J2, and all eight lines pass straight through. The tap itself is
passive. Two divided inputs read the display clock and data; four
optocouplers bridge the button contacts in parallel with the panel's own,
so the panel keeps working with the ESP32 off or unplugged from its
sockets. Removing the board itself disconnects the panel until the harness
is plugged back together. The optocouplers share the tub's 5V and ground,
so they don't isolate the ESP32 (or a PC on its USB port) from the tub.

`firmware/esphome-spa` is a vendored, adapted fork of
[kgstorm/Balboa-GS100-with-VL260-topside](https://github.com/kgstorm/Balboa-GS100-with-VL260-topside)
(see [`firmware/esphome-spa/README.md`](firmware/esphome-spa/README.md)),
which implements the display-tap decode this tub's interface needs. It
talks directly to Home Assistant, which runs in Docker on a home server.

## Hardware

`hardware/esp32-spa` contains the KiCad project.

`hardware/esp32-spa/make-fab.py` builds the JLCPCB package into the
gitignored `fab/` folder: Gerber zip, BOM and placement file. The BOM is
generated from each symbol's `LCSC` and `MPN` fields, so part numbers are
changed in the schematic, never in the CSV. For assembly by JLCPCB, check
every part in its placement preview before paying. To solder a board
yourself, only the Gerber zip is needed, and LCSC's BOM tool can order the
parts by their LCSC numbers.

- **ESP32-DevKitC** as the main controller. It isn't in the BOM: the board
  has sockets for a 38-pin version with its pin rows 25.4mm apart.
- **Mounting.** Use a nylon screw in the top-right hole, about 8mm from the
  ESP32's antenna, and keep metal enclosure parts away from that end.
- **Enclosure.** `hardware/enclosure` has a 3D-printable box for rev A. A
  test print in PLA came out complete and the lid and a USB plug both fit,
  but it had the mounting ears level with the floor. The version here, with
  the ears just under the lid, hasn't been printed, and the board and screws
  haven't been tried. `spa-bridge-enclosure.f3d` is the Fusion source (sizes
  are under Modify > Change Parameters); re-export the STLs after editing
  it. Print in PETG or ASA, the base floor-down with supports under the two
  ears (from the build plate only), and the lid with its top on the bed. It
  takes seven M3 self-tapping screws: three 6mm long for the board, four
  about 10mm for the lid. For the nylon screw by the antenna, tap that
  standoff to M3 first. The box isn't sealed: mount it inside the cabinet,
  dropped into an opening so the ears rest on the front of the wall and the
  lid stays reachable. With the ears up, the USB cable is at the bottom and
  the RJ45 jacks are on the left; leave room in the opening for their plugs.

<img src="docs/enclosure.png" width="500" alt="3D model of the enclosure with the lid off, showing the rev A board and the ESP32-DevKitC inside">

### Hardware diagram

![Hardware architecture](docs/Hardware_Architecture.drawio.png)

### Hardware roadmap

- **V1 — ESP32 DevKitC.** An ESP32 DevKitC (using its onboard USB-UART and
  3.3V regulator) plugs into the Spa Bridge rev A board, which sits between
  the front panel and the Mach-7 control board on two RJ45 jacks — no cutting
  or splicing of the existing harness. The dividers and optocouplers are on
  the board. The prototype taps the same lines through an off-the-shelf
  RJ45 breakout.
- **V1.5 — + water chemistry sensors.** Same tap and DevKitC, on a new board
  revision that adds a sensor header (rev A has none), with off-the-shelf
  DFRobot pH and ORP probes, each with its own analog conditioning board.
  The sensor support goes into the firmware along with that board.
- **V2 — custom PCB.** Replaces the DevKitC with a purpose-built board: an
  ESP32-WROOM-32UE as the processor and a dedicated buck-converter power
  supply, alongside rev A's dividers and optocouplers. It becomes a parallel
  tap instead of sitting inline, so one RJ45 jack on a splitter off the
  existing harness is enough, and the panel keeps working if the board is
  unplugged. The purchased DFRobot conditioning boards are replaced by a
  custom analog front-end that conditions the raw pH and ORP electrodes
  directly for the ESP32's ADC.

## IoT architecture diagram

![IoT architecture](docs/IOT_Architecture.drawio.png)

The runtime topology: the tap on the harness between the topside panel and
the Mach-7 pack, and the ESP32's API link to Home Assistant.

## Docs

- [`docs/wsl-setup.md`](docs/wsl-setup.md) — building and flashing from
  WSL2: forwarding the DevKitC's USB serial port in with usbipd-win,
  `dialout` permissions, and viewing logs.
- [`docs/logic-analyzer-debug.md`](docs/logic-analyzer-debug.md) — what to
  check when the display doesn't decode, and what was wrong the first time.

## Repository layout

```
hardware/esp32-spa/    KiCad schematic and project for the v1 board
hardware/enclosure/    Fusion design and STLs for the rev A enclosure
firmware/esphome-spa/  ESPHome firmware (fork of kgstorm's), Home Assistant-controlled
docs/                  Hardware and IoT architecture diagrams and design notes
```

## Firmware

`firmware/esphome-spa` is an ESPHome project — see
[`firmware/esphome-spa/README.md`](firmware/esphome-spa/README.md) for
provenance, build, and Home Assistant setup:

```
pip install esphome
esphome run firmware/esphome-spa/esp32-spa.yaml   # first flash, over USB
```

Wiring for the topside tap. The panel harness is an 8-pin RJ45.

| RJ45 pin | Signal | ESP32 | Via |
| ---: | --- | --- | --- |
| 1 | +5V | `5V` | fuse F1, Schottky D1 |
| 4 | GND | `GND` | — |
| 6 | Clock | GPIO35 | divider, 220Ω series |
| 5 | Display data | GPIO34 | divider, 220Ω series |
| 7 | Warm | GPIO25 | optocoupler |
| 3 | Cool | GPIO26 | optocoupler |
| 2 | Light | GPIO27 | optocoupler |
| 8 | Jets/blower | GPIO32 | optocoupler |

Clock and data go on GPIO34/35 because those are input-only. They have no internal pull resistors; each divider's 10k leg pulls its line down.

The signals are 5V. Divide them: 6.8k/10k lands at ~2.98V, with headroom
under the ESP32's 3.6V absolute maximum even if the pack's rail sits high.
(The prototype has 5.1k in place of 6.8k, which gives ~3.3V.)
Buttons go through a PC817B each, 220Ω on the LED, collector to +5V and
emitter to the button line. A 10k pulldown on each button GPIO keeps the
LED off while the pins float during reset.

Don't hang indicator LEDs on the button lines. On the prototype, an LED and
resistor from a line to ground loaded it enough that the tub ignored both the
ESP32's presses and the panel's own.

J3 is a debug header: pins 1-8 mirror the RJ45 pins, 9 and 10 are the
divided clock and data at the ESP32.

If you're developing in WSL2, the board is attached to Windows and its
serial port has to be forwarded in before `esphome` can see it — see
[`docs/wsl-setup.md`](docs/wsl-setup.md).

## CI

The `CI` workflow (`.github/workflows/ci.yml`) runs on every PR, on pushes
to `main`, and weekly against `main` (Mondays). `pull_request`
covers proposed changes and fork PRs; `push` covers what actually lands.

A second push to a branch supersedes its in-flight run. `main` is exempt,
so each landed commit keeps a result of its own.

`hardware` runs KiCad's headless checks: ERC on each project's schematic,
and DRC on its board once one exists, including the schematic parity check
(the board must have the schematic's footprints, nets and fields; any
mismatch fails, though KiCad rates them warnings). Once both pass it runs each
project's `make-fab.py` and uploads the result as the `fab` artifact
(Gerber zip, JLC BOM and placement file), so every run has a fab package
to download.

Firmware and hardware are released separately, each by its own tag:

| Tag | Job | Release contains |
| --- | --- | --- |
| `fw-vMAJOR.MINOR[.PATCH]` | `release-firmware` | firmware binaries, compiled with the tag as their version |
| `hw-revX` | `release-hardware` | the fab package (`spa-bridge-revX-*`), once `hardware` passes |

A hardware tag must match the revision in the board's title block, or
nothing is published. Tag a revision when it is ready to order; after that
it is frozen, and any board change gets a new revision letter. Firmware
lists the board revisions it fits in `board_revs` in `esp32-spa.yaml`,
which goes into its release notes. The notes list only pull requests that
changed that release's own folder, `firmware/` or `hardware/`. A tag that
already has a release is refused, so CI never swaps published files. The
old `v0.1` tag is from before the split and covers both; it has no release.

`esphome-build` compiles `firmware/esphome-spa/esp32-spa.yaml`, installing
ESPHome fresh each run (its ESP-IDF download is cached across runs) and
supplying the committed `secrets.yaml.example` in place of the gitignored
real `secrets.yaml`; it holds no real secrets and never reaches a board
from CI. This is what catches a vendored-component compile break against a
newer ESPHome release.

`esphome-build` is the only job gated on what changed: a `changes` job
reports whether `firmware/esphome-spa/**` (or the workflow itself) was
touched, and the build is skipped otherwise. The gate is on the job, never
on the workflow's triggers.

`hardware` is a required status check on `main`, which is why no job has a
paths filter — a required check skipped by a path filter never reports at
all, and GitHub blocks the merge on it forever. Skipping a job with `if:`
is different and safe: the workflow still triggers and the job still
reports, just with a skipped conclusion, which branch protection accepts.
That is why `esphome-build` is gated that way rather than with a paths
filter.

The `hardware` job seeds KiCad's default global library tables before
running so stock libraries resolve the same as on a normal install. Apart
from the parity check, only error-severity findings fail the build, and
remaining warnings (currently just `PCM_Espressif`, a library installed
locally via KiCad's Plugin & Content Manager rather than vendored into the
repo) print to the log for visibility but don't block.
