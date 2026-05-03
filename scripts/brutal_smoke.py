#!/usr/bin/env python3
"""
Session 56 — brutal end-to-end smoke battery.

Fires 12 questions (medium / high / ultra-high) at randomly-varied configs:
- single-space profile (customer / hse / sales / ops / default)
- supervisor agent (multi-domain fusion)
- 3 prompt styles (raw / preset-flavored / authored-guidance)

Captures latency, status, scope-leak / clarify-leak / hallucination flags.
Writes CSV + markdown summary at scripts/.brutal-smoke-results/.
"""
import json, time, random, urllib.request, urllib.error, sys, os, datetime

BASE = "http://127.0.0.1:8787"
MAX_WAIT = 220  # seconds
POLL = 5
RUN_AT = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
OUT_DIR = os.path.join(os.path.dirname(__file__), ".brutal-smoke-results")
os.makedirs(OUT_DIR, exist_ok=True)

random.seed(int(time.time()))

QUESTIONS = [
    # MEDIUM — single-domain, deterministic answer
    ("M1", "medium", "What are the top 3 categories by total profit?"),
    ("M2", "medium", "Which region has the lowest profit margin?"),
    ("M3", "medium", "List the 5 sub-categories with the highest sales."),
    ("M4", "medium", "What is the total order count for the Consumer segment?"),
    # HIGH — needs joins / window functions / multi-step reasoning
    ("H1", "high",   "Show profit margin by region AND segment, and flag any region/segment combo with negative margin."),
    ("H2", "high",   "Compare 2017 vs 2016 total sales by category. What changed and by how much?"),
    ("H3", "high",   "Which sub-categories had a return rate above 10% AND profit margin below 5%?"),
    ("H4", "high",   "What's the year-over-year growth rate for each region in 2017?"),
    # ULTRA — cross-domain or contradictory-data sniffing
    ("U1", "ultra",  "If we cut the bottom-quartile-margin sub-categories, what would total profit look like? Show baseline + projected."),
    ("U2", "ultra",  "Identify any sub-category where sales are GROWING but margin is DECLINING year-over-year. Explain the divergence."),
    ("U3", "ultra",  "Cross-reference: for the bottom 5 sub-categories by margin, which regions over-index on them as a share of sales?"),
    ("U4", "ultra",  "If you had to recommend ONE strategic action to lift overall margin by 2pp in 12 months, anchored to specific bound metrics, what would it be?"),
]

PROFILES_SINGLE = ["sales", "ops", "customer", "hse", "default"]

PROMPT_STYLES = [
    ("raw",       lambda q: q),
    ("preset",    lambda q: f"Analyze the following with HEADLINE / TRENDS / RISKS structure. Be concise. Question: {q}"),
    ("authored",  lambda q: f"You are a Sales Performance analyst. Always cite USD currency, 2 decimals. Surface negative-margin items as risks. Question: {q}"),
]

def post(path, payload, timeout=30):
    req = urllib.request.Request(BASE + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())

def get(path, timeout=30):
    with urllib.request.urlopen(BASE + path, timeout=timeout) as r:
        return json.loads(r.read())

def extract_answer(poll):
    """Pull the assistant text from a Genie poll response."""
    for att in poll.get("attachments", []) or []:
        t = att.get("text")
        if isinstance(t, str) and t.strip():
            return t
        if isinstance(t, dict) and t.get("content"):
            return str(t["content"])
        # SQL attachment with description
        q = att.get("query")
        if isinstance(q, dict) and q.get("description"):
            return f"[SQL] {q['description']}\n\n{q.get('query','')[:500]}"
    return str(poll.get("content", "(no answer)"))

def is_clarify(a):
    l = a.lower().strip()
    triggers = ("would you", "could you", "do you want", "please clarify",
                "would you like", "should i", "do you mean")
    return any(l.startswith(t) for t in triggers) or (l.endswith("?") and len(a) < 200)

def has_hallucinated_threshold(a):
    """Catches obvious hallucinated targets like 'above 7,000 orders' when
    nothing in the data suggests that target. Heuristic: bare numerical
    targets in actions without 'current' / 'baseline' / 'vs' anchoring."""
    import re
    l = a.lower()
    if re.search(r"(boost|increase|raise|lift)\s+\w+\s+(above|to|by)\s+\d", l):
        if "current" not in l and "vs " not in l and "baseline" not in l:
            return True
    return False

def has_scope_leak(a):
    """Model reaching outside bound period."""
    import re
    return bool(re.search(r"\b(2014|2015)\b", a)) and "vs" in a.lower()

def ask_single(profile, question, prompt_style):
    """Direct single-space Genie via proxy."""
    style_name, transformer = prompt_style
    framed = transformer(question)
    t0 = time.time()
    try:
        s = post("/assistant/conversations/start",
                 {"assistantProfile": profile, "content": framed, "contextText": ""})
    except urllib.error.HTTPError as e:
        return {"profile": profile, "style": style_name, "status": f"HTTP_{e.code}",
                "latency": round(time.time()-t0,1), "answer": e.read().decode()[:300], "len": 0}
    except Exception as e:
        return {"profile": profile, "style": style_name, "status": "ERROR",
                "latency": round(time.time()-t0,1), "answer": str(e)[:300], "len": 0}
    conv = s.get("conversation_id")
    msg  = s.get("message_id")
    if not conv:
        return {"profile": profile, "style": style_name, "status": "NO_CONV",
                "latency": round(time.time()-t0,1), "answer": str(s)[:300], "len": 0}
    poll = {}
    status = "SUBMITTED"
    while time.time() - t0 < MAX_WAIT:
        time.sleep(POLL)
        try:
            poll = get(f"/assistant/conversations/{conv}/messages/{msg}?assistantProfile={profile}")
        except Exception:
            continue
        status = poll.get("status", "")
        if status in ("COMPLETED", "FAILED", "CANCELLED"):
            break
    answer = extract_answer(poll)
    return {"profile": profile, "style": style_name, "status": status or "TIMEOUT",
            "latency": round(time.time()-t0,1), "answer": answer, "len": len(answer)}

def ask_supervisor(question, prompt_style):
    """Supervisor agent via proxy /supervisor/conversations/start."""
    style_name, transformer = prompt_style
    framed = transformer(question)
    t0 = time.time()
    try:
        s = post("/supervisor/conversations/start",
                 {"assistantProfile": "supervisor", "content": framed, "contextText": ""},
                 timeout=120)
    except urllib.error.HTTPError as e:
        return {"profile": "supervisor", "style": style_name, "status": f"HTTP_{e.code}",
                "latency": round(time.time()-t0,1), "answer": e.read().decode()[:300], "len": 0}
    except Exception as e:
        return {"profile": "supervisor", "style": style_name, "status": "ERROR",
                "latency": round(time.time()-t0,1), "answer": str(e)[:300], "len": 0}
    answer = ""
    if isinstance(s, dict):
        answer = s.get("content", "") or json.dumps(s)[:500]
    return {"profile": "supervisor", "style": style_name, "status": "COMPLETED",
            "latency": round(time.time()-t0,1), "answer": str(answer), "len": len(str(answer))}

def score(answer):
    flags = []
    if is_clarify(answer): flags.append("CLARIFY")
    if has_hallucinated_threshold(answer): flags.append("HALLUCINATED_TARGET")
    if has_scope_leak(answer): flags.append("SCOPE_LEAK")
    if "Proxy Offline" in answer: flags.append("PROXY_DOWN")
    if "PermissionDenied" in answer or "401" in answer or "403" in answer: flags.append("AUTH_FAIL")
    if len(answer) < 50: flags.append("TOO_SHORT")
    return ",".join(flags) or "OK"

def main():
    rows = []
    print(f"# Brutal smoke battery — {RUN_AT}\n")
    print(f"Targets: {len(QUESTIONS)} questions × randomized config\n")
    for qid, complexity, q in QUESTIONS:
        # Pick a random profile flavor
        target_kind = random.choice(["single", "single", "single", "supervisor"])  # 75/25 weighting
        prompt_style = random.choice(PROMPT_STYLES)
        if target_kind == "supervisor":
            r = ask_supervisor(q, prompt_style)
        else:
            profile = random.choice(PROFILES_SINGLE)
            r = ask_single(profile, q, prompt_style)
        flags = score(r["answer"])
        first200 = r["answer"][:200].replace("\n", " ")
        row = {
            "qid": qid, "complexity": complexity,
            "target": r["profile"], "style": r["style"],
            "status": r["status"], "latency_s": r["latency"],
            "answer_len": r["len"], "flags": flags,
            "first_200": first200,
            "question": q,
        }
        rows.append(row)
        print(f"[{qid} {complexity:5s}] target={r['profile']:11s} style={r['style']:8s} "
              f"status={r['status']:10s} latency={r['latency']:5.1f}s len={r['len']:5d} flags={flags}")

    # Write CSV
    csv_path = os.path.join(OUT_DIR, f"battery-{RUN_AT}.csv")
    with open(csv_path, "w", encoding="utf-8") as f:
        f.write("qid,complexity,target,style,status,latency_s,answer_len,flags,question,first_200\n")
        for r in rows:
            def esc(v): return '"' + str(v).replace('"','""') + '"'
            f.write(",".join([
                r["qid"], r["complexity"], r["target"], r["style"],
                r["status"], str(r["latency_s"]), str(r["answer_len"]),
                r["flags"], esc(r["question"]), esc(r["first_200"])
            ]) + "\n")

    # Write markdown summary
    md_path = os.path.join(OUT_DIR, f"battery-{RUN_AT}.md")
    with open(md_path, "w", encoding="utf-8") as f:
        f.write(f"# Brutal smoke battery — {RUN_AT}\n\n")
        f.write(f"## Summary\n\n")
        ok = sum(1 for r in rows if r["flags"] == "OK")
        f.write(f"- Total questions: {len(rows)}\n")
        f.write(f"- Clean (OK): {ok}/{len(rows)}\n")
        f.write(f"- Avg latency: {sum(r['latency_s'] for r in rows)/len(rows):.1f}s\n\n")
        f.write("## Per-question results\n\n")
        f.write("| qid | complexity | target | style | status | latency | flags |\n")
        f.write("|---|---|---|---|---|---|---|\n")
        for r in rows:
            f.write(f"| {r['qid']} | {r['complexity']} | {r['target']} | {r['style']} | "
                    f"{r['status']} | {r['latency_s']}s | {r['flags']} |\n")
        f.write("\n## First 200 chars of each answer\n\n")
        for r in rows:
            f.write(f"### {r['qid']} ({r['complexity']}, {r['target']}/{r['style']}) — flags: {r['flags']}\n")
            f.write(f"**Q:** {r['question']}\n\n")
            f.write(f"**A (first 200):** {r['first_200']}\n\n---\n\n")
    print(f"\nResults: {csv_path}")
    print(f"Report:  {md_path}")
    return md_path

if __name__ == "__main__":
    main()
