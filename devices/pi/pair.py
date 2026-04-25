#!/usr/bin/env python3
"""
One-time pairing script for the Casper Pi device.

Usage:
    python3 pair.py <6-char-code>

Calls POST /device/pair with a one-time code issued by the Telegram bot (/pair),
then writes CASPER_DEVICE_TOKEN to /etc/casper/casper.env.

Get the code: send /pair to Casper on Telegram.
"""
import os
import sys
import json
import uuid
import urllib.request

CONFIG_DIR = '/etc/casper'
ENV_FILE = os.path.join(CONFIG_DIR, 'casper.env')
DEVICE_ID_FILE = os.path.join(CONFIG_DIR, 'device_id')

DEFAULT_ENDPOINT = os.environ.get('CASPER_BASE_URL', 'https://casper-bot.run.app')


def get_or_create_device_id() -> str:
    if os.path.exists(DEVICE_ID_FILE):
        with open(DEVICE_ID_FILE) as f:
            return f.read().strip()
    device_id = uuid.uuid4().hex
    os.makedirs(CONFIG_DIR, exist_ok=True)
    with open(DEVICE_ID_FILE, 'w') as f:
        f.write(device_id)
    return device_id


def read_env() -> dict:
    env = {}
    if os.path.exists(ENV_FILE):
        with open(ENV_FILE) as f:
            for line in f:
                line = line.strip()
                if '=' in line and not line.startswith('#'):
                    k, _, v = line.partition('=')
                    env[k.strip()] = v.strip()
    return env


def write_env(env: dict) -> None:
    os.makedirs(CONFIG_DIR, exist_ok=True)
    with open(ENV_FILE, 'w') as f:
        for k, v in env.items():
            f.write(f'{k}={v}\n')


def pair(code: str) -> None:
    device_id = get_or_create_device_id()
    base_url = os.environ.get('CASPER_BASE_URL', DEFAULT_ENDPOINT).rstrip('/')
    url = f'{base_url}/device/pair'

    payload = json.dumps({'deviceId': device_id, 'code': code}).encode()
    req = urllib.request.Request(
        url,
        data=payload,
        headers={'Content-Type': 'application/json'},
        method='POST',
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        body = json.loads(e.read())
        print(f'Pairing failed ({e.code}): {body.get("error", "unknown")}')
        sys.exit(1)

    token = body['token']
    ws_endpoint = body['endpoint']

    env = read_env()
    env['CASPER_DEVICE_TOKEN'] = token
    env['CASPER_WS_ENDPOINT'] = ws_endpoint
    write_env(env)

    print(f'Paired successfully! Device ID: {device_id}')
    print(f'WebSocket endpoint: {ws_endpoint}')
    print(f'Token written to {ENV_FILE}')
    print('Restart the casper-wake service: sudo systemctl restart casper-wake')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print('Usage: python3 pair.py <6-char-code>')
        sys.exit(1)
    pair(sys.argv[1])
