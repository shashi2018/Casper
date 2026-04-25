#!/usr/bin/env python3
"""Casper wake-word detection using Porcupine."""
import os
import struct
import subprocess
import signal
import sys

import pvporcupine
import pyaudio

ACCESS_KEY = os.environ['PICOVOICE_ACCESS_KEY']
KEYWORD_PATH = os.environ.get('PORCUPINE_KEYWORD_PATH')
KEYWORD = os.environ.get('PORCUPINE_KEYWORD', 'hey computer')


def main():
    kwargs = {'access_key': ACCESS_KEY}
    if KEYWORD_PATH:
        kwargs['keyword_paths'] = [KEYWORD_PATH]
    else:
        kwargs['keywords'] = [KEYWORD]

    porcupine = pvporcupine.create(**kwargs)
    pa = pyaudio.PyAudio()
    stream = pa.open(
        rate=porcupine.sample_rate,
        channels=1,
        format=pyaudio.paInt16,
        input=True,
        frames_per_buffer=porcupine.frame_length,
    )

    print('Casper is listening for wake word...')
    client_proc = None

    def cleanup(signum=None, frame=None):
        if client_proc and client_proc.poll() is None:
            client_proc.terminate()
        stream.close()
        pa.terminate()
        porcupine.delete()
        sys.exit(0)

    signal.signal(signal.SIGTERM, cleanup)
    signal.signal(signal.SIGINT, cleanup)

    while True:
        pcm = stream.read(porcupine.frame_length, exception_on_overflow=False)
        pcm = struct.unpack_from('h' * porcupine.frame_length, pcm)
        if porcupine.process(pcm) >= 0:
            print('Wake word detected')
            if client_proc is None or client_proc.poll() is not None:
                script = os.path.join(os.path.dirname(__file__), 'client.py')
                client_proc = subprocess.Popen([sys.executable, script])


if __name__ == '__main__':
    main()
