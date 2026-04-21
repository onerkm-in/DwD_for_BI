"""Deploy sql/02_hybrid_schema.sql to Databricks + mkdir Genie workspace folder + validate."""
from __future__ import annotations
import json, re, sys, time, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CFG  = json.loads((ROOT / "proxy" / "config.json").read_text(encoding="utf-8"))
PROF = CFG["profiles"]["default"]
HOST = PROF["host"].replace("https://", "").replace("http://", "").rstrip("/")
TOK  = PROF["token"]
WH   = PROF["warehouseId"]
FOLDER = "/Users/onerkm@gmail.com/genie-star-experiment"

def call(method: str, path: str, body=None):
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

def run_sql(stmt: str, label: str):
    code, resp = call("POST", "/api/2.0/sql/statements/", {
        "warehouse_id": WH, "statement": stmt,
        "wait_timeout": "50s", "on_wait_timeout": "CONTINUE",
    })
    if code != 200:
        print(f"[FAIL] {label} submit HTTP {code}: {resp}")
        return None
    sid = resp.get("statement_id")
    state = resp.get("status", {}).get("state")
    while state in ("PENDING", "RUNNING"):
        time.sleep(2)
        code, resp = call("GET", f"/api/2.0/sql/statements/{sid}")
        state = resp.get("status", {}).get("state")
    if state == "SUCCEEDED":
        print(f"[OK]   {label}")
        return resp
    err = resp.get("status", {}).get("error", {})
    print(f"[FAIL] {label} state={state} err={err.get('message','')[:400]}")
    return None

# ─── Step 1: mkdirs ──────────────────────────────────────────────────────────
print("=" * 70)
print("STEP 1: mkdirs Genie workspace folder")
print("=" * 70)
code, resp = call("POST", "/api/2.0/workspace/mkdirs", {"path": FOLDER})
print(f"  mkdirs {FOLDER} → HTTP {code} {resp}")
code, resp = call("GET", "/api/2.0/workspace/list?path=/Users/onerkm@gmail.com")
objs = resp.get("objects", [])
found = any(o.get("path") == FOLDER for o in objs)
print(f"  list parent → {len(objs)} items, target present: {found}")

# ─── Step 2: split DDL on CREATE OR REPLACE boundaries ───────────────────────
print()
print("=" * 70)
print("STEP 2: Parse sql/02_hybrid_schema.sql")
print("=" * 70)
raw = (ROOT / "sql" / "02_hybrid_schema.sql").read_text(encoding="utf-8")
# Strip line comments and blank-out block comments to avoid split-mid-comment.
# But we need CREATE OR REPLACE to remain. Keep comments; just split on top-level
# "CREATE OR REPLACE" or "INSERT OVERWRITE" anchored at line start.
lines = raw.splitlines()
chunks, cur = [], []
for ln in lines:
    head = ln.lstrip()
    if re.match(r"^(CREATE OR REPLACE|INSERT OVERWRITE)\b", head):
        if cur and any(l.strip() and not l.lstrip().startswith("--") for l in cur):
            chunks.append("\n".join(cur))
        cur = [ln]
    else:
        cur.append(ln)
if cur and any(l.strip() and not l.lstrip().startswith("--") for l in cur):
    chunks.append("\n".join(cur))

stmts = []
for c in chunks:
    s = c.strip().rstrip(";").strip()
    if not s: continue
    first = next((l for l in s.splitlines() if l.strip() and not l.lstrip().startswith("--")), "")
    m = re.match(r"\s*(CREATE OR REPLACE (?:VIEW|TABLE)|INSERT OVERWRITE)\s+([\w.]+)", first)
    label = f"{m.group(1)} {m.group(2)}" if m else first[:60]
    stmts.append((label, s))
print(f"  parsed {len(stmts)} statements")
for lbl, _ in stmts:
    print(f"    • {lbl}")

# ─── Step 3: Deploy ──────────────────────────────────────────────────────────
print()
print("=" * 70)
print("STEP 3: Deploy DDL")
print("=" * 70)
ok = True
for lbl, s in stmts:
    if run_sql(s, lbl) is None:
        ok = False
        break
if not ok:
    print("\n[ABORT] deploy failed — skipping validation")
    sys.exit(1)

# ─── Step 4: Validate ────────────────────────────────────────────────────────
print()
print("=" * 70)
print("STEP 4: Validate")
print("=" * 70)

def fetch(sql: str):
    r = run_sql(sql, sql[:80].replace("\n", " "))
    if not r: return None
    return r.get("result", {}).get("data_array", [])

checks = [
    ("dim_category rows",           "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_dim_category"),
    ("dim_sub_category rows",       "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_dim_sub_category"),
    ("dim_product rows",            "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_dim_product"),
    ("fct_returns rows",            "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_fct_returns"),
    ("sales_targets_monthly rows",  "SELECT COUNT(*) FROM workspace.databrickspractice.sample_sales_targets_monthly"),
    ("fct_sales_targets rows",      "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_fct_sales_targets"),
    ("flat rows",                   "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_flat_superstore"),
    ("sales reconciliation (flat)", "SELECT ROUND(SUM(sales),2) FROM workspace.databrickspractice.vw_smpl_flat_superstore"),
    ("profit reconciliation (flat)","SELECT ROUND(SUM(profit),2) FROM workspace.databrickspractice.vw_smpl_flat_superstore"),
    ("returns sales total",         "SELECT ROUND(SUM(returned_sales),2) FROM workspace.databrickspractice.vw_smpl_fct_returns"),
    ("orphan sub_cat→cat",          "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_dim_sub_category s LEFT JOIN workspace.databrickspractice.vw_smpl_dim_category c ON s.category_id=c.category_id WHERE c.category_id IS NULL"),
    ("orphan product→sub_cat",      "SELECT COUNT(*) FROM workspace.databrickspractice.vw_smpl_dim_product p LEFT JOIN workspace.databrickspractice.vw_smpl_dim_sub_category s ON p.sub_category_id=s.sub_category_id WHERE s.sub_category_id IS NULL"),
    ("targets regions distinct",    "SELECT COUNT(DISTINCT region) FROM workspace.databrickspractice.sample_sales_targets_monthly"),
    ("targets categories distinct", "SELECT COUNT(DISTINCT category) FROM workspace.databrickspractice.sample_sales_targets_monthly"),
    ("targets growth range",        "SELECT ROUND(MIN(growth_factor),4), ROUND(MAX(growth_factor),4) FROM workspace.databrickspractice.sample_sales_targets_monthly"),
    ("targets margin range",        "SELECT ROUND(MIN(target_margin_pct),4), ROUND(MAX(target_margin_pct),4) FROM workspace.databrickspractice.sample_sales_targets_monthly"),
    ("targets year span",           "SELECT MIN(target_year), MAX(target_year) FROM workspace.databrickspractice.sample_sales_targets_monthly"),
]
print()
print("  VALIDATION RESULTS")
print("  " + "-" * 66)
for name, sql in checks:
    rows = fetch(sql)
    val  = rows[0] if rows else "?"
    print(f"  {name:<35} {val}")
print()
print("[DONE] hybrid schema deployment complete")
