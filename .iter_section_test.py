"""
Iterative validation: replicate the visual's hybrid Insights pipeline
section-by-section against the proxy. For each framework's Custom Sections
JSON, verify the Genie response begins with the user-defined `## NAME`
heading (not a default `## TRENDS` / `## RISKS` / etc.).

Pass criteria per section: response.content begins with `## <NAME>` (case-
insensitive, leading whitespace tolerated). Pass criteria per iteration:
all sections across all frameworks pass.

Runs N iterations until 99% pass rate (or hits MAX_ITER). Each iteration
re-runs every framework to capture model variance.
"""
import json, sys, time, re, urllib.request, urllib.error, io
from datetime import datetime

# Session 53.X — force stdout to tolerate non-ASCII chars on Windows console
# (Genie often returns ▲/▼/🟢/🟡/🔴 in content_preview which crashed the
# v3 run on cp1252 codepage). errors='replace' substitutes `?` for chars
# the console can't render rather than raising UnicodeEncodeError.
try:
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace', line_buffering=True)
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace', line_buffering=True)
except Exception:
    pass

PROXY = "http://127.0.0.1:8787"
PROFILE = "sales"
POLL_INTERVAL = 2.0
POLL_TIMEOUT = 180
MAX_ITER = 5
TARGET_PASS_RATE = 0.99

# 5 frameworks of escalating complexity, each replicating the per-section
# prompt the visual would build (matching buildHybridInsightsStagePrompts
# customStages template).
FRAMEWORKS = [
    {
        "id": "F1-SWOT",
        "complexity": "Medium",
        "domain": "Sales Performance",
        "sections": [
            {"name": "STRENGTHS", "instruction": "Top 3 sub-categories or regions in 2017 with profit margin > 15% AND positive YoY sales growth. Show sales, profit, margin %. Rank by profit contribution."},
            {"name": "WEAKNESSES", "instruction": "Sub-categories with profit margin < 5% in 2017, ordered worst-first. Show sales, profit, margin %, and one-line root-cause hypothesis."},
            {"name": "OPPORTUNITIES", "instruction": "Sub-categories with sales growth > 20% YoY but margin still < 10%. Quantify potential margin uplift."},
            {"name": "THREATS", "instruction": "Sub-categories with declining sales AND declining margin in 2017 vs 2016. Show YoY change in sales (%) and margin change (pp)."},
        ],
    },
    {
        "id": "F2-BCG",
        "complexity": "Medium",
        "domain": "Sales Performance",
        "sections": [
            {"name": "STARS", "instruction": "Sub-categories with above-median 2017 YoY sales growth AND above-median share of total 2017 revenue. Show sales, share %, growth %, margin %."},
            {"name": "CASH-COWS", "instruction": "Sub-categories with below-median 2017 YoY sales growth AND above-median share. Show same metrics."},
            {"name": "QUESTION-MARKS", "instruction": "Sub-categories with above-median growth AND below-median share. Investment candidates."},
            {"name": "DOGS", "instruction": "Sub-categories with below-median growth AND below-median share. Divestment candidates unless margin > 15%."},
        ],
    },
    {
        "id": "F3-PARETO",
        "complexity": "High",
        "domain": "Sales Performance",
        "sections": [
            {"name": "CUSTOMER-PARETO", "instruction": "Order customers by 2017 revenue desc. Cumulative % of revenue and cumulative % of customer count. Identify the bend point — what % of customers drives 80% of revenue."},
            {"name": "PRODUCT-PARETO", "instruction": "Order sub-categories by 2017 revenue desc. Cumulative %. Bend point — what % of sub-categories drives 80% of revenue."},
            {"name": "REVENUE-AT-RISK", "instruction": "Smallest set of customers whose churn would cause > 20% revenue drop. Customer list, cumulative share, retention priority."},
        ],
    },
    {
        "id": "F4-VARIANCE",
        "complexity": "High",
        "domain": "Financial Analysis",
        "sections": [
            {"name": "PROFIT-BRIDGE", "instruction": "Profit bridge from 2016 to 2017. Volume effect, Price/mix effect, New sub-categories profit. Each in $ and as % of 2016 profit."},
            {"name": "REGIONAL-CONTRIBUTION", "instruction": "Per region, YoY profit change in $. Order by absolute contribution. Region, 2016 profit, 2017 profit, change $, change %."},
            {"name": "REVENUE-VARIANCE", "instruction": "Decompose 2017 vs 2016 revenue change into Volume / Price / Mix effects at Category level."},
        ],
    },
    {
        "id": "F5-RFM",
        "complexity": "Ultra-High",
        "domain": "Customer Success",
        "sections": [
            {"name": "CHAMPIONS", "instruction": "Customers in top quintile of Recency, Frequency, Monetary for 2017. Count, total revenue, avg margin, top sub-categories."},
            {"name": "AT-RISK", "instruction": "Customers with bottom-quintile Recency BUT top-2-quintile Frequency and Monetary in prior period. Count, prior revenue, days since last order."},
            {"name": "HIBERNATING", "instruction": "Customers in bottom 2 quintiles for ALL three of R, F, M. Count, total revenue, avg tenure."},
            {"name": "PROMISING", "instruction": "Customers in top quintile of R but bottom 2 quintiles of F and M. Count, current revenue, onboarding play."},
        ],
    },
]

def now():
    return datetime.now().strftime("%H:%M:%S")

def post(path, body):
    req = urllib.request.Request(
        f"{PROXY}{path}",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())

def get(path):
    with urllib.request.urlopen(f"{PROXY}{path}", timeout=30) as resp:
        return json.loads(resp.read())

def build_section_prompt(domain, name, instruction):
    """
    Replicates the customStages template from visualHelpers.ts (the FULL
    primary prompt) so harness output mirrors the visual's first attempt.
    """
    upper = name.upper()
    return (
        f"You are an analytics assistant for a {domain} report.\n"
        f"\n"
        f"RESPONSE STRUCTURE CHECK (load-bearing): your response MUST begin "
        f"with the literal characters `## {upper}` on a line by itself, "
        f"followed by a newline. The heading is non-negotiable. If you start "
        f"writing prose, a clarifying question, OR any other text before this "
        f"heading, the visual will render this section as broken text.\n"
        f"\n"
        f"AMBIGUITY-RESOLUTION CONTRACT (load-bearing): you are running INSIDE "
        f"a non-interactive analytics pipeline — the user is NOT going to read "
        f"your question and reply. NEVER ask `Would you prefer...?` / `Would "
        f"you like to see...?` / `Should I instead...?` / `Do you want me "
        f"to...?` — these phrasings are FORBIDDEN. If the request is "
        f"ambiguous, MAKE A REASONABLE ASSUMPTION and state it inline INSIDE "
        f"the section as a one-line note. Never offer alternatives outside "
        f"the section.\n"
        f"\n"
        f"Number format contract: USD ($), K/M/B abbreviation, 2 decimals, "
        f"`pp` suffix for percentage-point deltas. Time-scope: year-over-year "
        f"if data spans 2+ years.\n"
        f"\n"
        f"Produce EXACTLY one markdown section and nothing else.\n"
        f"\n"
        f"## {upper}\n"
        f"{instruction}\n"
        f"\n"
        f"Rules: Never ask a clarifying question. Never offer alternatives.\n"
        f"MANDATORY: emit `## {upper}` on its own line at the START of the "
        f"response. Do not omit. Do not rephrase. Do not merge into the first "
        f"sentence. Do not include other sections. Do not append a closing "
        f"scope summary or \"Current period: …\" recap after the section "
        f"content — STOP when the section is complete."
    )

def build_retry_prompt(domain, name, instruction):
    """
    Mirrors the auto-retry simplified prompt from visual.tsx runStage
    (Session 53.X commit c7a42eb). Drops format / time-scope / metric-direction
    / self-verify contracts; keeps only heading + instruction + plain-bullet
    ask + naming-fidelity + no-clarifying. Used when the primary attempt
    returns hard-FAILED or empty.
    """
    upper = name.upper()
    return (
        f"You are an analytics assistant for a {domain} report.\n"
        f"\n"
        f"Respond with EXACTLY ONE markdown section starting with the literal "
        f"line \"## {upper}\" — no preamble, no clarifying question, no closing "
        f"summary.\n"
        f"\n"
        f"## {upper}\n"
        f"{instruction}\n"
        f"\n"
        f"Use plain bullets or a short pipe table — keep aggregations simple. "
        f"If a complex computation isn't possible with the bound data, say so "
        f"in one bullet (do NOT ask the user). Use the EXACT data values as "
        f"they appear; never paraphrase a category / sub-category / region / "
        f"segment name. NEVER ask `Would you prefer...?` / `Should I "
        f"instead...?` — the user will not respond.\n"
        f"\n"
        f"Start the response with `## {upper}` on its own line."
    )

def normalize_stage_heading(content, expected_title):
    """
    Mirrors normalizeStageHeading() from rendering/contentSanitizer.ts
    (Session 53.X commit 41a8149). Used to compute the visual's effective
    rendered accuracy after the renderer normalizer absorbs preamble misses.
    """
    if not content or not expected_title:
        return content
    upper = expected_title.strip().upper()
    if not upper:
        return content
    trimmed = content.strip()
    if not trimmed:
        return content
    first_line = trimmed.split("\n", 1)[0]
    leading = re.match(r"^\s*#{1,3}\s+(.+?)\s*$", first_line)
    if leading:
        first_heading = leading.group(1).strip().upper()
        if first_heading == upper:
            return content
        return content  # Different heading — preserve author intent
    pattern = re.compile(rf"^\s*#{{1,3}}\s+{re.escape(upper)}\b", re.IGNORECASE | re.MULTILINE)
    m = pattern.search(content)
    if m and m.start() > 0:
        return content[m.start():].lstrip()
    return f"## {upper}\n\n{content.strip()}"

def _post_and_poll(prompt, started_at, label):
    """Single round-trip helper: POST → poll → return final."""
    try:
        s = post("/assistant/conversations/start", {
            "assistantProfile": PROFILE,
            "content": prompt,
            "contextText": "",
        })
    except Exception as e:
        return None, 0, f"POST_FAIL ({label}): {str(e)[:200]}"
    cid, mid = s["conversation_id"], s["message_id"]
    polls = 0
    while True:
        polls += 1
        if time.time() - started_at > POLL_TIMEOUT:
            return {"status": "TIMEOUT_CLIENT"}, polls, ""
        try:
            r = get(f"/assistant/conversations/{cid}/messages/{mid}?assistantProfile={PROFILE}")
        except Exception as e:
            return {"status": "POLL_ERR"}, polls, str(e)[:200]
        st = r.get("status")
        if st in ("COMPLETED", "FAILED", "CANCELLED"):
            return r, polls, ""
        time.sleep(POLL_INTERVAL)

def run_section(framework_id, domain, section, attempt):
    """
    Mirrors the visual's full reliability stack:
      1. Primary attempt with full customStages prompt
      2. Auto-retry with simplified prompt if hard FAILED or empty
      3. Apply normalizeStageHeading on the final response (any of: primary,
         retry, or original-FAILED). Compute BOTH `header_match_raw` (was
         primary attempt clean?) AND `header_match_visual` (would the visual
         render this section card?).

    Returns extra fields so the rollup can show raw-vs-visual gap, which is
    where the load-bearing normalizer + auto-retry stack adds value.
    """
    name = section["name"].upper()
    instr = section["instruction"]
    started = time.time()

    # Primary attempt — full prompt
    primary_prompt = build_section_prompt(domain, section["name"], instr)
    final, polls_primary, err_primary = _post_and_poll(primary_prompt, started, "primary")
    if err_primary and final is None:
        return {"id": framework_id, "section": name, "status": "POST_FAIL",
                "polls": 0, "dur": 0,
                "header_match_raw": False, "header_match_visual": False,
                "retried": False, "error": err_primary}

    primary_content = (final.get("content") or "").strip() if final else ""
    primary_status = (final or {}).get("status", "?")
    header_re = re.compile(rf"^\s*##\s*{re.escape(name)}\b", re.IGNORECASE | re.MULTILINE)
    header_match_raw = bool(header_re.match(primary_content)) or primary_content.upper().startswith(f"## {name}")

    # Auto-retry on hard failure (matches visual.tsx runStage)
    is_hard_failure = primary_status == "FAILED" or not primary_content
    retried = False
    polls_retry = 0
    if is_hard_failure:
        retried = True
        retry_prompt = build_retry_prompt(domain, section["name"], instr)
        retry_final, polls_retry, err_retry = _post_and_poll(retry_prompt, started, "retry")
        if retry_final:
            retry_content = (retry_final.get("content") or "").strip()
            retry_status = retry_final.get("status", "?")
            if retry_content and retry_status != "FAILED":
                final = retry_final
                primary_content = retry_content
                primary_status = retry_status

    # Normalizer pass (matches normalizeStageHeading)
    normalized = normalize_stage_heading(primary_content, name)
    header_match_visual = bool(header_re.match(normalized.strip()))

    dur = time.time() - started
    err = ""
    if final and final.get("error"):
        err = (final["error"].get("error") or "")[:200]
    return {
        "id": framework_id, "section": name, "status": primary_status,
        "polls": polls_primary + polls_retry, "dur": round(dur, 1),
        "header_match_raw": header_match_raw,
        "header_match_visual": header_match_visual,
        "retried": retried,
        "content_preview": primary_content[:120].replace("\n", " | "),
        "error": err,
    }

def run_iteration(iteration_num):
    print(f"\n========== ITERATION {iteration_num} (started {now()}) ==========", flush=True)
    results = []
    for fw in FRAMEWORKS:
        print(f"\n[{now()}] {fw['id']} ({fw['complexity']}, domain={fw['domain']}) — {len(fw['sections'])} sections", flush=True)
        for sec in fw["sections"]:
            r = run_section(fw["id"], fw["domain"], sec, iteration_num)
            results.append(r)
            raw_ok = r["header_match_raw"] and r["status"] == "COMPLETED"
            vis_ok = r["header_match_visual"]
            # Tag uses visual outcome since that's what the user sees.
            tag = "✅" if vis_ok else "❌"
            retry_tag = " [retried]" if r.get("retried") else ""
            raw_tag = "" if raw_ok == vis_ok else (" (raw=miss → visual=ok)" if vis_ok else " (raw=ok → visual=miss)")
            print(f"  [{now()}] {tag} {r['section']:22s} status={r['status']:10s} polls={r['polls']:2d} dur={r['dur']:5.1f}s raw={raw_ok} vis={vis_ok}{retry_tag}{raw_tag}", flush=True)
            if not vis_ok:
                print(f"        first 120ch of response: {r['content_preview']}", flush=True)
            if r.get("error"):
                print(f"        ERROR: {r['error']}", flush=True)
            time.sleep(1.5)
        time.sleep(2)
    total = len(results)
    completed = sum(1 for r in results if r["status"] == "COMPLETED")
    raw_matched = sum(1 for r in results if r["header_match_raw"] and r["status"] == "COMPLETED")
    visual_matched = sum(1 for r in results if r["header_match_visual"])
    retried = sum(1 for r in results if r.get("retried"))
    raw_rate = raw_matched / total if total else 0
    visual_rate = visual_matched / total if total else 0
    print(f"\n[{now()}] ITERATION {iteration_num} SUMMARY:", flush=True)
    print(f"  completed: {completed}/{total} | raw header_match: {raw_matched}/{total} = {raw_rate:.1%} | visual rendered: {visual_matched}/{total} = {visual_rate:.1%} | retries: {retried}", flush=True)
    return results, visual_rate

def main():
    history = []
    for i in range(1, MAX_ITER + 1):
        results, pass_rate = run_iteration(i)
        history.append({"iteration": i, "results": results, "pass_rate": pass_rate})
        if pass_rate >= TARGET_PASS_RATE:
            print(f"\n[{now()}] TARGET REACHED at iteration {i} (pass rate {pass_rate:.1%} >= {TARGET_PASS_RATE:.0%})", flush=True)
            break
    print("\n========== FINAL ROLLUP ==========", flush=True)
    for h in history:
        print(f"  Iteration {h['iteration']}: pass rate {h['pass_rate']:.1%}", flush=True)
    final = history[-1]
    failures = [r for r in final["results"] if not r["header_match_visual"]]
    if failures:
        print(f"\n  VISUAL FAILURES ({len(failures)} of {len(final['results'])}) — even after auto-retry + normalizer:", flush=True)
        for r in failures:
            print(f"    {r['id']} / {r['section']}: status={r['status']} retried={r.get('retried')} raw={r['header_match_raw']} visual={r['header_match_visual']}", flush=True)
            if r.get("content_preview"):
                print(f"      preview: {r['content_preview']}", flush=True)
    else:
        print(f"\n  ALL {len(final['results'])} sections rendered correctly in iteration {final['iteration']} (visual reality).", flush=True)

if __name__ == "__main__":
    main()
