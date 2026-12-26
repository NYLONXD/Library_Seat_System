# ESP32 card reader

Reads a card, asks the library what to do, and opens the gate through a relay. If there is no answer
it opens the gate anyway, keeps the tap in flash memory and sends it later, in order.

## Parts and wiring

An ESP32 DevKit, an RC522 reader, a relay board with a 3.3 V input, two LEDs with 220 Ω resistors, an
active buzzer and, at exits, a push button and a third LED.

| Part | ESP32 pin |
| --- | --- |
| RC522 SDA (SS) | 5 |
| RC522 SCK | 18 |
| RC522 MISO | 19 |
| RC522 MOSI | 23 |
| RC522 RST | 22 |
| RC522 3.3V, GND | 3V3, GND. Never 5 V, it destroys the RC522. |
| Relay input | 26 |
| Green LED (go) | 25 |
| Red LED (stop) | 33 |
| Buzzer | 27 |
| Break button, other side to GND | 32 |
| Break LED | 21 |

The relay closes for 0.8 seconds, like the push button most gate controllers have an input for.
Other pins can be set in `config.h`.

## Set it up

1. Add the gate and note its key: `npm run gate:add -- NORTH-1 "North door"`
2. Copy `include/config.example.h` to `include/config.h` and fill it in. If a gate agent runs at this
   gate, use its address and set `HOST=0.0.0.0` in the agent's settings. A kiosk page opened through
   that agent then also shows the taps of this reader.
3. Install [PlatformIO](https://platformio.org) and run `pio run -t upload` in this folder.
4. `pio device monitor` shows each tap and the answer.

One reader is either an entry or an exit. At an exit, pressing Break lights its LED, and the next card
within 15 seconds starts a break. Readers beside the sofas are entry readers.
