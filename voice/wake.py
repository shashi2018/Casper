"""Wake-word listener wrapping openWakeWord.

openWakeWord ships with several pretrained models; v1 uses 'hey_jarvis'
as a stand-in for "Hey Casper" until a custom model is trained.
Architecture is unchanged for either.

The listener is stateful (rolling buffer internally) — feed it 30ms
frames sequentially and check the return of process().
"""
import logging

from openwakeword.model import Model

from voice.audio import AudioFrame

log = logging.getLogger("casper.voice.wake")


class WakeListener:
    def __init__(
        self,
        *,
        model_name: str,
        threshold: float,
        threshold_during_playback: float,
    ):
        self._model = Model(wakeword_models=[model_name], inference_framework="onnx")
        self._model_name = model_name
        self._threshold = threshold
        self._threshold_during_playback = threshold_during_playback
        self._playing = False

    def set_playing(self, playing: bool) -> None:
        """Tell the listener whether TTS is currently being played to
        speakers. When True, raises the wake threshold to suppress
        self-feedback."""
        self._playing = playing

    def process(self, frame: AudioFrame) -> bool:
        """Feed one frame; return True if the wake word was detected
        on this frame."""
        scores = self._model.predict(frame.samples)
        score = float(scores.get(self._model_name, 0.0))
        threshold = self._threshold_during_playback if self._playing else self._threshold
        fired = score >= threshold
        if fired:
            log.debug("wake fired (score=%.3f, threshold=%.3f, playing=%s)",
                      score, threshold, self._playing)
        return fired
