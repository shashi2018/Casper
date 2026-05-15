# Casper - Personal Assistant Starter

A minimal but real personal assistant skeleton. Starts cloud-first with Claude,
designed to migrate to local Ollama later with a one-line config change.

## What's here

- `main.py` - FastAPI server. iPhone Shortcuts (or anything that speaks HTTP) hits this.
- `llm_client.py` - The portability layer. Switch Claude/OpenAI/Ollama with one env var.
- `memory.py` - Persistent memory via Chroma.
- `requirements.txt` - Python dependencies.
- `.env.example` - Copy to `.env` and fill in your keys.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env, add your ANTHROPIC_API_KEY
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Test:

```bash
curl -X POST http://localhost:8000/ask \
  -H "Content-Type: application/json" \
  -d '{"text":"Hello Casper, what can you do?"}'
```

## iPhone Shortcut

1. Shortcuts app -> New Shortcut
2. Add: Dictate Text -> Get Contents of URL (POST to http://YOUR-IP:8000/ask
   with JSON body {"text": Dictated Text}) -> Get Dictionary Value (key: response)
   -> Speak Text
3. Name it "Ask Casper". Then say "Hey Siri, Ask Casper".

## Migrate to local

When the Mac mini arrives:
- `brew install ollama`
- `ollama pull qwen2.5:72b`  (or llama3.1:70b)
- In `.env`: `LLM_PROVIDER=ollama`
- Restart. No code changes.
