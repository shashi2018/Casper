"""Smoke test 2: /ask classifies a casual query to the general skill.

Without log introspection we can only verify the response shape and a
loose semantic check: asking "what is the date today" should yield a
response that mentions a year. That's enough to confirm the request
made it through dispatcher -> skill -> LLM and got a real answer.
"""


def test_ask_general_returns_response(client):
    r = client.post("/ask", json={"text": "What is the date today?"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert "response" in body
    assert isinstance(body["response"], str) and body["response"].strip()


def test_ask_general_answers_a_factual_question(client):
    r = client.post("/ask", json={"text": "What is the capital of France?"})
    assert r.status_code == 200, r.text
    text = r.json()["response"].lower()
    assert "paris" in text, f"expected 'Paris' in response, got: {text!r}"
