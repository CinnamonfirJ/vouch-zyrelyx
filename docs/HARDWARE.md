# Assemble the physical box

The reference build uses a classic ESP32 DevKit, a DS18B20 with three leads, a 128×64 SH1106 I2C OLED and an SG90. The SSD1306 build changes the display controller. All pin definitions and servo angles are in firmware/include/config.h.

## The latch mechanism

Mount the servo and the bolt guide to the BOX BODY near its front edge. The receiving eye attaches to the LID. When the lid is shut, the two channel openings must line up.

Front elevation with the lid closed

```text
                  LID
------------------+-----------------------
                  | receiving eye
                  |   [====]  <- bolt enters
                      ======== sliding bolt
             [ bolt guide on box body ]
                      o pin
                      |
                 slotted link
                      |
                 o---+ servo horn
                 [SG90 on box body]
---------------- BOX BODY ----------------
```

The eye carries the opening force through the bolt and guide. The servo moves the bolt horizontally. Its horn is connected to the bolt pin by a slotted link. It must not be positioned randomly on the lid, pull a heavy lid, or carry the force of someone tugging on the box.

The STL source in hardware/latch.scad provides printable guide, bolt, eye, link and servo mounting cradle. Select one part at a time in OpenSCAD, render and export STL. The assembly view shows the slider interface. Servo body and linkage angles must be checked against the actual SG90. The supplied dimensions are a starting fit for a bench prototype, not a tested production mechanism.

1. Screw the guide to the box and the eye to the lid. Use washers, slots and a small backing plate.
2. Fit the bolt by hand before attaching the servo. It should slide without binding and enter the eye with clearance.
3. Fit the stock servo horn and slotted link so the servo rotation pulls the bolt completely clear of the eye. Hand-test with power off and the linkage disconnected first.
4. Adjust SERVO_LOCKED and SERVO_OPEN gradually using an empty box. The firmware defaults are 10° and 85°. Stop if the servo buzzes against an end stop.
5. Leave the bolt finger tab accessible as a mechanical release. A switch on GPIO 26 should close when this tab is used. That records a gap and HOLD.
6. Calibrate the lid reed switch on GPIO 27 so a closed lid pulls the input LOW. An unexpected opening adds HOLD.
7. Check that the lid can close without hitting the servo, wiring or display. Keep all electronics in a dry bay separated from gel packs.

The physical firmware relocks after five seconds. The receiving eye must not obstruct the bolt when relocking with the lid open. Align the geometry or add a spring-loaded bolt tip. Until this fit has been checked on your box, keep the servo linkage disconnected.

## Wiring

| Part | ESP32 |
| --- | --- |
| DS18B20 data | GPIO 4, 4.7 kΩ pull-up to 3.3 V |
| DS18B20 power / ground | 3.3 V / GND |
| OLED SDA / SCL | GPIO 21 / 22 |
| OLED VCC / GND | 3.3 V / GND |
| SD CS / SCK / MOSI / MISO | GPIO 5 / 18 / 23 / 19 |
| SD supply | Follow the adapter's actual regulator and logic labels |
| SG90 signal | GPIO 13 |
| SG90 power | Separate regulated 5 V supply with common ESP32 GND |
| Lid switch | GPIO 27 to GND when closed |
| Manual-release switch | GPIO 26 to GND when used |
| Light sensor analog output | GPIO 34, at most 3.3 V |
| Optional MPU6050 | I2C GPIO 21/22, 3.3 V, address 0x68 |

Do not power the servo from an ESP32 GPIO or 3.3 V regulator. Confirm probe wire functions from its actual documentation rather than colour alone.

## Build and flash

```sh
python -m platformio run -d firmware -e esp32dev
python -m platformio run -d firmware -e physical
python -m platformio run -d firmware -e ssd1306
python -m platformio run -d firmware -e physical -t upload
```

esp32dev is bench mode and does not drive the actuator. physical uses SH1106 and the real DS18B20. ssd1306 selects the alternate OLED. The huge_app partition reserves one application slot and a flash filesystem; this build does not offer OTA.

## OLED screens

```text
Vouch          BENCH
--------------------
HOLD
Temp: --
Pair 123456
Start a shipment
```

After pairing, trusted time, a reviewed profile and a valid reading

```text
Vouch          PROBE
--------------------
WITHIN LABEL
4.20 C
672 h budget
Offline logging
```

A first valid reading needs a trusted profile and clock. Restart gaps remain HOLD. The displayed temperature is from the probe space beside the pen. Freezing takes priority over other faults.

## Trust setup and commands

Create untracked firmware/include/secrets.h from the example. Provision reviewed profile and pharmacist public keys on the board. An unsigned profile never starts a physical journey.

Commands are JSON objects followed by a newline. Pair through the OLED PIN after holding BOOT for two seconds, or during the initial 60-second boot window.

```json
{"command":"HELLO"}
{"command":"PAIR","pin":"123456"}
{"command":"TIME_SET","token":"returned-pair-token","time":1798714800}
{"command":"START_SHIPMENT","token":"returned-pair-token","shipment":"a-new-unique-uuid","profile":"demo"}
{"command":"REPLAY","token":"returned-pair-token","value":420}
{"command":"REQUEST_OPEN"}
{"command":"SYNC","token":"returned-pair-token","offset":0}
```

The demo profile and REPLAY are only accepted in bench builds. The physical START_SHIPMENT profile is an object with payload and signature, issued by a reviewed pharmacist. REPLAY values use centi-degrees. Signed log reading values use degrees Celsius. All channels use the same canonical JSON log format defined in lib/canonical.mjs and firmware/include/crypto_log.h.

## What still requires the actual build

Check OLED address and contrast, probe placement, servo end stops, common ground, supply current, reed-switch alignment, actual lid clearances, reset behaviour, SD durability and mechanical release. Compiling these drivers cannot prove those measurements. Film the actual board only after these bench checks succeed.

