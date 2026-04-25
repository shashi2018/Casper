# Casper Pi — Wake-Word Voice Device

A Raspberry Pi that wakes on a keyword, streams mic audio to Casper's voice WebSocket, and plays back TTS audio through a speaker.

## Hardware

| Component | Notes |
|---|---|
| Raspberry Pi 4B (2 GB+) | |
| USB microphone | ReSpeaker 2-Mic Pi HAT works well; any USB mic is fine |
| Speaker (3.5mm) | Connected to the Pi's audio jack |
| 4x LEDs | Idle / Listen / Think / Speak status indicators |
| 4x 220 Ω resistors | One per LED |
| Breadboard + jumper wires | |

## GPIO Pinout

| Physical Pin | GPIO (BCM) | Function |
|---|---|---|
| 11 | GPIO 17 | LED — Idle |
| 13 | GPIO 27 | LED — Listening |
| 15 | GPIO 22 | LED — Thinking |
| 16 | GPIO 23 | LED — Speaking |
| 6 | GND | Shared ground for all LEDs |

Wire each LED in series with its 220 Ω resistor from the GPIO pin to GND.

## Setup

### 1. Flash Pi OS Lite (64-bit)

Use Raspberry Pi Imager. Enable SSH and set a username/password before writing.

### 2. SSH in and clone the repo

```bash
ssh pi@<pi-ip>
git clone https://github.com/your-org/casper.git
cd casper/devices/pi
```

### 3. Run the installer

```bash
sudo bash install.sh
```

This creates a Python venv at `/opt/casper-pi/venv`, installs dependencies, writes systemd unit files, and starts `casper-wake`.

### 4. Fill in /etc/casper/casper.env

```
PICOVOICE_ACCESS_KEY=<your Picovoice Console access key>
CASPER_WS_ENDPOINT=wss://casper-bot.run.app/voice
CASPER_DEVICE_TOKEN=<JWT from pairing — see step 5>
```

Get a free Picovoice access key at https://console.picovoice.ai/

Optional variables (defaults shown):

```
PORCUPINE_KEYWORD=hey computer
CASPER_AUDIO_DEVICE_INDEX=0
LED_IDLE_PIN=17
LED_LISTEN_PIN=27
LED_THINK_PIN=22
LED_SPEAK_PIN=23
```

### 5. Pair the device

In Telegram, message Casper:

```
/pair
```

Casper replies with a 6-character code (e.g. `a3f9c1`) that expires in 10 minutes.

On the Pi, run:

```bash
/opt/casper-pi/venv/bin/python3 pair.py a3f9c1
```

This calls `/device/pair`, receives a JWT, and writes `CASPER_DEVICE_TOKEN` to `/etc/casper/casper.env`.

### 6. Restart the service

```bash
sudo systemctl restart casper-wake
sudo systemctl status casper-wake
```

## Usage

Say the wake word (default: "hey computer"). The Listening LED turns on, Casper transcribes your speech, processes it, and speaks the response back. The service restarts automatically after errors.

## Troubleshooting

- **No audio input detected:** run `arecord -l` to list devices, set `CASPER_AUDIO_DEVICE_INDEX` accordingly.
- **LEDs not lighting:** check wiring with `gpio readall`; confirm BCM pin numbers match your wiring.
- **WebSocket 401:** the device JWT may have expired (30-day lifetime); re-run `pair.py` to get a new token.
- **Service logs:** `journalctl -u casper-wake -f`
