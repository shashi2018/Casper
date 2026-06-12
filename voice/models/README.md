# voice/models/

Drop custom openWakeWord `.onnx` model files here.

## How model resolution works

`VOICE_WAKE_MODELS` is a comma-separated list of model specs.  Each entry is
resolved in this order:

1. **Absolute path** — used as-is.  Skip + warn if the file doesn't exist.
2. **Relative `.onnx` path** — used as-is.  Skip + warn if missing.
3. **Bare name** — looks for `voice/models/<name>.onnx` first.  If found, that
   file is used.  If not found, checks whether the name is a built-in
   openWakeWord pretrained model (e.g. `hey_jarvis`).  If neither, skips with
   a warning.

This means you can add `hey_casper` to `VOICE_WAKE_MODELS` before training is
done — the loop will start without it and activate the model automatically the
next time the service restarts after the file arrives.

## Custom model training

Train via the official openWakeWord Colab using synthetic Piper TTS data.
Export the final model as `hey_casper.onnx` and drop it here.

## Per-model threshold

Set `VOICE_WAKE_THRESHOLD_<MODELNAME>` (upper-cased) to tune each model
independently.  Custom models often score on a different curve than pretrained
ones.

Example `.env` entries:

```
VOICE_WAKE_MODELS=hey_jarvis,hey_casper
VOICE_WAKE_THRESHOLD=0.5
VOICE_WAKE_THRESHOLD_HEY_CASPER=0.45
```
