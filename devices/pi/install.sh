#!/usr/bin/env bash
set -euo pipefail

VENV=/opt/casper-pi/venv
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Casper Pi installer ==="

# Config directory
mkdir -p /etc/casper

# Python venv
mkdir -p /opt/casper-pi
python3 -m venv "$VENV"
"$VENV/bin/pip" install --upgrade pip
"$VENV/bin/pip" install pvporcupine pyaudio websockets

# casper-wake systemd service (always running, listens for wake word)
cat > /etc/systemd/system/casper-wake.service << EOF
[Unit]
Description=Casper wake-word detector
After=network.target sound.target
Wants=sound.target

[Service]
Type=simple
User=pi
EnvironmentFile=/etc/casper/casper.env
ExecStart=$VENV/bin/python3 $SCRIPT_DIR/wake.py
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

# casper-client systemd service (NOT enabled; wake.py spawns it on demand)
cat > /etc/systemd/system/casper-client.service << EOF
[Unit]
Description=Casper voice client
After=network.target

[Service]
Type=simple
User=pi
EnvironmentFile=/etc/casper/casper.env
ExecStart=$VENV/bin/python3 $SCRIPT_DIR/client.py
Restart=no
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now casper-wake

echo ""
echo "=== Setup complete ==="
echo ""
echo "Fill in /etc/casper/casper.env with the following variables:"
echo ""
echo "  PICOVOICE_ACCESS_KEY=<your Picovoice Console access key>"
echo "  CASPER_WS_ENDPOINT=wss://casper-bot.run.app/voice"
echo "  CASPER_DEVICE_TOKEN=<JWT from /device/pair>"
echo "  # Optional:"
echo "  PORCUPINE_KEYWORD_PATH=/path/to/custom.ppn"
echo "  PORCUPINE_KEYWORD=hey computer"
echo "  CASPER_AUDIO_DEVICE_INDEX=0"
echo "  LED_IDLE_PIN=17"
echo "  LED_LISTEN_PIN=27"
echo "  LED_THINK_PIN=22"
echo "  LED_SPEAK_PIN=23"
echo ""
echo "Then get a pairing code from Telegram (/pair command) and run:"
echo "  python3 $SCRIPT_DIR/pair.py <6-char-code>"
echo ""
echo "After pairing, restart the service:"
echo "  systemctl restart casper-wake"
