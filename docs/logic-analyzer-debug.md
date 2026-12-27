# Display tap: logic analyzer troubleshooting

**Solved on the prototype, without a logic analyzer.** The breadboard was
wired wrong: the display lines didn't cross its middle gap, and clock and data
were swapped. Check the wiring first, with the tub and USB
unplugged:

| Between | 6.8k/10k divider | 5.1k/10k (the prototype) |
| --- | --- | --- |
| RJ45 pin 6 and GPIO35 (clock) | 7k | 5.3k |
| RJ45 pin 5 and GPIO34 (data) | 7k | 5.3k |
| Either RJ45 pin and GND | 16.8k | 15.1k |
| Either GPIO and GND | 10.2k | 10.2k |

The rest of this guide is for when the wiring checks out and it still doesn't
decode.

## Symptom

No temperature in Home Assistant. With the tub running, the log repeats this
roughly every 19 ms and never shows `Frame received`:

```
[W][esp32-spa:283]: Dropped 3 partial/incomplete frames (gaps before 21 bits)
```

The ISR counts rising edges on GPIO35 as clock bits. A gap longer than
`FRAME_GAP_MS` (5 ms) ends a frame, and a frame needs at least 21 bits.
Every burst it sees is shorter than that. If the lines aren't connected at all,
swapping RJ45 pins 5 and 6 changes nothing.

With nothing connected to GPIO34/35, the log looks similar but isn't the same:
the open inputs pick up noise, about 59 lines a second (every 17 ms), nearly
all `Dropped 1`. It can also show `Frame fails p1 checksum`. If you see that
pattern on the tub, check the clock and data wiring first.

Goal: find out what's actually on pins 5 and 6.

## Setup

- PulseView (sigrok) on Windows, since WSL2 can't see the analyzer without
  `usbipd`. Cheap 8-channel analyzers use the `fx2lafw` driver.
- Analyzer GND → RJ45 pin 4.
- D0 → RJ45 pin 6, D1 → RJ45 pin 5. Probe at the RJ45 breakout, not the
  ESP32 side of the dividers.
- Sample rate 12–24 MHz, capture 1 s (about 50 display cycles).
- Tub running, panel showing the water temperature, nobody touching buttons.

Make two captures: one with the ESP32 board connected and one with it
unplugged. If the edges differ between the two, the board is loading the
lines.

## What to measure

For one ~19 ms display cycle on each channel:

| Measure | VL260 (what the firmware expects) |
| --- | --- |
| Which channel toggles regularly (clock) | one steady burst per cycle |
| Rising edges per burst | 21–24 |
| Bursts per cycle | 1 |
| Gap between bursts | ~15 ms (well over 5 ms) |
| Clock frequency within a burst | note it |
| Data stable on clock rising edge? | yes (firmware samples ~1 µs after rising) |

PulseView's SPI decoder (CLK = clock channel, MOSI = data channel, CPOL 0,
CPHA 0, 8 bits) gives a quick readout of the bits. Write the bit pattern down
next to what the panel is showing.

## Reading the result

| You see | Means | Fix |
| --- | --- | --- |
| One burst of 21–24 edges, ~15 ms gap, clean edges | The protocol matches. The problem is on our side. | Check the voltage at GPIO34/35 with a meter. It needs to be about 2.5 V or more when high. The 6.8k/10k divider may be pulling a weakly driven line too low. |
| The same frame split into 2–3 bursts | Gaps inside a frame are longer than 5 ms | Set `FRAME_GAP_MS` between the longest gap inside a frame and the gap between frames |
| More than 24 edges, or a different structure | A different frame format from the VL260 | The decode in `esp32-spa.h` needs adapting to it |
| Doubled or very narrow edges | Noise or ringing | RC filter or a Schmitt buffer on the clock input |
| Clean with the board unplugged, broken with it connected | The board is loading the lines | Use higher-value divider resistors, or a buffer |

## Afterwards

- On this tub, RJ45 pin 6 is the clock and pin 5 the data, as in the root
  README's wiring table. If yours differ, change the wiring to match.
- To chase the "30" the panel shows after repeated COOL presses, capture
  while pressing COOL until it appears, then decode those frames.
