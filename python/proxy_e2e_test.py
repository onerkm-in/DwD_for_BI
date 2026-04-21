"""End-to-end proxy test: drive both 'default' and 'hse' profiles through
the local proxy at :8787 the same way the PBI visual does."""
from __future__ import annotations
import json, time, urllib.request, urllib.error

BASE = "http://localhost:8787"

def http(method, path, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{BASE}{path}", data=data, method=method,
        headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            raw = r.read().decode()
            return r.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        return e.code, (json.loads(e.read().decode()) if e.headers.get("content-type","").startswith("application/json") else {})

def ask(profile_name, question, conv_id=None):
    body = {"assistantProfile": profile_name, "content": question}
    if conv_id is None:
        code, resp = http("POST", "/assistant/conversations/start", body)
    else:
        code, resp = http("POST", f"/assistant/conversations/{conv_id}/messages", body)
    if code != 200:
        return None, None, f"submit HTTP {code}: {resp}"
    cid = resp.get("conversation_id") or resp.get("conversation", {}).get("id") or conv_id
    mid = resp.get("message_id") or resp.get("message", {}).get("id") or resp.get("id")
    # poll
    t0 = time.time()
    while True:
        code, resp = http("GET", f"/assistant/conversations/{cid}/messages/{mid}?assistantProfile={profile_name}")
        if code != 200:
            return cid, None, f"poll HTTP {code}: {resp}"
        status = resp.get("status")
        if status in ("COMPLETED", "FAILED", "CANCELLED"):
            return cid, resp, status
        if time.time() - t0 > 240:
            return cid, resp, "TIMEOUT"
        time.sleep(3)

def summarize(result):
    if not result: return "<no result>"
    atts = result.get("attachments") or []
    lines = []
    for a in atts:
        if "text" in a:
            lines.append(f"  TEXT: {a['text'].get('content','')[:260]}")
        elif "query" in a:
            q = a["query"]
            sql = q.get("query", "")[:260].replace("\n", " ")
            lines.append(f"  SQL : {sql}")
            # inline data?
            r = q.get("result") or {}
            dt = r.get("data_table") or r.get("data_array") or []
            cols = r.get("columns") or []
            if cols and dt:
                lines.append(f"  COLS: {[c.get('name') for c in cols]}")
                for row in dt[:6]:
                    lines.append(f"    -> {row}")
    return "\n".join(lines) or "<empty>"

print("=" * 74)
print("End-to-end PROXY test (same path the PBI visual takes)")
print("=" * 74)

# Health / capabilities probe per profile
for prof in ("default", "hse"):
    code, r = http("GET", f"/assistant/capabilities?assistantProfile={prof}")
    print(f"[capabilities] profile={prof} HTTP {code}  spaceId={r.get('spaceId')}")
    code, r = http("GET", f"/warehouse/status?assistantProfile={prof}")
    print(f"[warehouse]    profile={prof} HTTP {code}  state={r.get('state')}")

questions_basic = [
    "How many orders are in the dataset?",
    "What are total sales and profit?",
]
questions_hard = [
    # The constellation stress test — crosses fct_orders, fct_returns, fct_sales_targets
    # and traverses snowflake (product -> sub_category -> category).
    "Show net profit after returns by category for 2017, and compare it against the planned target profit from the sales targets table. Which category missed its profit target by the biggest absolute dollar amount?",
]

for prof in ("default", "hse"):
    print()
    print("-" * 74)
    print(f"### PROFILE: {prof}")
    print("-" * 74)
    conv = None
    for i, q in enumerate(questions_basic, 1):
        print(f"\nQ{i} ({prof}): {q}")
        t0 = time.time()
        conv, res, status = ask(prof, q, conv)
        print(f"  conv={conv}  status={status}  elapsed={time.time()-t0:.1f}s")
        print(summarize(res))

# Hard KPI only on HSE (default/metric-view space doesn't have targets)
print()
print("-" * 74)
print("### HARD KPI stress — HSE constellation")
print("-" * 74)
q = questions_hard[0]
print(f"\nQhard: {q}")
t0 = time.time()
conv, res, status = ask("hse", q)
print(f"  conv={conv}  status={status}  elapsed={time.time()-t0:.1f}s")
print(summarize(res))

print()
print("[DONE]")
