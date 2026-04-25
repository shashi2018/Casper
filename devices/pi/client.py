#!/usr/bin/env python3
"""Casper Pi voice client — streams mic audio to Casper WebSocket, plays TTS audio."""
import asyncio
import os
import sys

import pyaudio
import websockets

WS_ENDPOINT = os.environ['CASPER_WS_ENDPOINT']
DEVICE_TOKEN = os.environ['CASPER_DEVICE_TOKEN']
AUDIO_DEVICE_INDEX = os.environ.get('CASPER_AUDIO_DEVICE_INDEX')

SAMPLE_RATE = 16000
CHANNELS = 1
CHUNK = 1024
FORMAT = pyaudio.paInt16

LED_IDLE_PIN = int(os.environ.get('LED_IDLE_PIN', 17))
LED_LISTEN_PIN = int(os.environ.get('LED_LISTEN_PIN', 27))
LED_THINK_PIN = int(os.environ.get('LED_THINK_PIN', 22))
LED_SPEAK_PIN = int(os.environ.get('LED_SPEAK_PIN', 23))

# ---------------------------------------------------------------------------
# GPIO — silently no-op if not on a Pi
# ---------------------------------------------------------------------------

try:
    import RPi.GPIO as GPIO
    GPIO.setmode(GPIO.BCM)
    for pin in (LED_IDLE_PIN, LED_LISTEN_PIN, LED_THINK_PIN, LED_SPEAK_PIN):
        GPIO.setup(pin, GPIO.OUT)
    _gpio_available = True
except ImportError:
    _gpio_available = False


STATUS_LEDS = {
    'idle': LED_IDLE_PIN,
    'listening': LED_LISTEN_PIN,
    'thinking': LED_THINK_PIN,
    'speaking': LED_SPEAK_PIN,
}


def set_led_status(status):
    if not _gpio_available:
        return
    active_pin = STATUS_LEDS.get(status)
    for pin in STATUS_LEDS.values():
        GPIO.output(pin, GPIO.HIGH if pin == active_pin else GPIO.LOW)


# ---------------------------------------------------------------------------
# Audio playback
# ---------------------------------------------------------------------------

def play_audio_bytes(data, pa):
    stream = pa.open(
        rate=SAMPLE_RATE,
        channels=CHANNELS,
        format=FORMAT,
        output=True,
    )
    stream.write(data)
    stream.stop_stream()
    stream.close()


# ---------------------------------------------------------------------------
# Main client loop
# ---------------------------------------------------------------------------

async def run():
    uri = f"{WS_ENDPOINT}?auth_token={DEVICE_TOKEN}"
    pa = pyaudio.PyAudio()

    open_kwargs = {}
    if AUDIO_DEVICE_INDEX is not None:
        open_kwargs['input_device_index'] = int(AUDIO_DEVICE_INDEX)

    mic_stream = pa.open(
        rate=SAMPLE_RATE,
        channels=CHANNELS,
        format=FORMAT,
        input=True,
        frames_per_buffer=CHUNK,
        **open_kwargs,
    )

    tts_buffer = bytearray()
    set_led_status('idle')

    _stop = asyncio.Event()

    try:
        async with websockets.connect(uri) as ws:
            async def send_audio():
                try:
                    loop = asyncio.get_event_loop()
                    while not _stop.is_set():
                        chunk = await loop.run_in_executor(
                            None,
                            lambda: mic_stream.read(CHUNK, exception_on_overflow=False),
                        )
                        if _stop.is_set():
                            break
                        await ws.send(chunk)
                except Exception as exc:
                    print(f'Audio send error: {exc}', file=sys.stderr)
                finally:
                    _stop.set()

            async def receive_messages():
                nonlocal tts_buffer
                import json
                try:
                    async for message in ws:
                        if isinstance(message, bytes):
                            tts_buffer.extend(message)
                        else:
                            try:
                                msg = json.loads(message)
                            except json.JSONDecodeError:
                                continue

                            msg_type = msg.get('type')
                            if msg_type == 'status':
                                status = msg.get('status', 'idle')
                                set_led_status(status)
                                if status == 'idle' and tts_buffer:
                                    play_audio_bytes(bytes(tts_buffer), pa)
                                    tts_buffer = bytearray()
                            elif msg_type == 'response':
                                tts_buffer = bytearray()
                            elif msg_type == 'error':
                                print(f"Server error: {msg.get('message')}", file=sys.stderr)
                                set_led_status('idle')
                except Exception as exc:
                    print(f'Receive error: {exc}', file=sys.stderr)
                finally:
                    _stop.set()

            # Cancel whichever task is still running after one finishes
            send_task = asyncio.create_task(send_audio())
            recv_task = asyncio.create_task(receive_messages())
            try:
                done, pending = await asyncio.wait(
                    {send_task, recv_task},
                    return_when=asyncio.FIRST_COMPLETED,
                )
                for task in pending:
                    task.cancel()
                    try:
                        await task
                    except (asyncio.CancelledError, Exception):
                        pass
            except Exception:
                send_task.cancel()
                recv_task.cancel()
    except Exception as exc:
        print(f'WebSocket error: {exc}', file=sys.stderr)
        sys.exit(1)
    finally:
        mic_stream.stop_stream()
        mic_stream.close()
        pa.terminate()
        if _gpio_available:
            GPIO.cleanup()


if __name__ == '__main__':
    asyncio.run(run())
