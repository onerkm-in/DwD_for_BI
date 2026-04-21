"""Smoke test the HSE Genie space by starting a conversation and asking 3 questions."""
from __future__ import annotations
import json, time, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CFG  = json.loads((ROOT / "proxy" / "config.json").read_text(encoding="utf-8"))
PROF = CFG["profiles"]["hse"]
HOST = PROF["host"].replace("https://", "").rstrip("/")
TOK  = PROF["token"]
SPACE = PROF["spaceId"]

QUESTIONS = [
    "How many orders are in the dataset?",
    "What are total sales and profit?",
    "What is the target attainment % by region for 2017?",
]

def call(method, path, body=None):
    url = f"https://{HOST}{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
        headers={"Authorization": f"Bearer {TOK}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read().decode()
            return r.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")

def wait_complete(conv_id, msg_id, tag):
    t0 = time.time()
    while True:
        code, resp = call("GET", f"/api/2.0/genie/spaces/{SPACE}/conversations/{conv_id}/messages/{msg_id}")
        if code != 200:
            return None, f"HTTP {code}"
        status = resp.get("status")
        if status in ("COMPLETED", "FAILED", "CANCELLED"):
            return resp, status
        if time.time() - t0 > 180:
            return resp, "TIMEOUT"
        time.sleep(3)

def query_result(conv_id, msg_id, attachment_id):
    code, resp = call("GET", f"/api/2.0/genie/spaces/{SPACE}/conversations/{conv_id}/messages/{msg_id}/attachments/{attachment_id}/query-result")
    return code, resp

print(f"Smoke test on space {SPACE}")
print("=" * 70)

# Start conversation with first question
code, resp = call("POST", f"/api/2.0/genie/spaces/{SPACE}/start-conversation",
                  {"content": QUESTIONS[0]})
print(f"start-conversation → HTTP {code}")
if code != 200:
    print(json.dumps(resp, indent=2))
    raise SystemExit(1)
conv_id = resp["conversation_id"]
msg_id = resp["message_id"]
print(f"  conversation_id={conv_id}")

def run_question(idx, q, msg_id):
    print()
    print(f"Q{idx}: {q}")
    t0 = time.time()
    result, status = wait_complete(conv_id, msg_id, f"Q{idx}")
    dt = time.time() - t0
    print(f"  status={status}  elapsed={dt:.1f}s")
    if not result:
        return
    atts = result.get("attachments") or []
    for a in atts:
        if "text" in a:
            txt = a["text"].get("content", "")[:400]
            print(f"  [text] {txt}")
        elif "query" in a:
            desc = a["query"].get("description", "")[:200]
            sql = a["query"].get("query", "")[:500]
            print(f"  [query] desc: {desc}")
            print(f"  [query] sql : {sql}")
            aid = a.get("attachment_id")
            if aid:
                qc, qr = query_result(conv_id, msg_id, aid)
                if qc == 200:
                    sr = qr.get("statement_response", {})
                    state = sr.get("status", {}).get("state")
                    data = sr.get("result", {}).get("data_array", [])
                    print(f"  [query] state={state} rows={len(data)}")
                    for row in data[:5]:
                        print(f"      → {row}")

run_question(1, QUESTIONS[0], msg_id)

# Follow-up questions in the same conversation
for i, q in enumerate(QUESTIONS[1:], start=2):
    code, resp = call("POST", f"/api/2.0/genie/spaces/{SPACE}/conversations/{conv_id}/messages",
                      {"content": q})
    if code != 200:
        print(f"  [FAIL] submit Q{i} HTTP {code} {resp}")
        continue
    msg_id = resp["message_id"]
    run_question(i, q, msg_id)

print()
print("[DONE]")
