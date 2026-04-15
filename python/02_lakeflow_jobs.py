"""
02_lakeflow_jobs.py — Explore Databricks Lakeflow / Jobs API
Covers: Jobs, Job Runs, Pipelines
API Ref: https://docs.databricks.com/api/workspace/jobs
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. JOBS — List all jobs
# ────────────────────────────────────────────────
print("=" * 60)
print("JOBS — List All")
print("=" * 60)
jobs = api_get("/api/2.2/jobs/list", params={"expand_tasks": "false", "limit": 25})
for j in jobs.get("jobs", []):
    print(f"  Job ID: {j['job_id']:<10}  {j['settings']['name']}")

# ────────────────────────────────────────────────
# 2. JOBS — Active runs
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("ACTIVE JOB RUNS")
print("=" * 60)
runs = api_get("/api/2.2/jobs/runs/list", params={"active_only": "true", "limit": 10})
active = runs.get("runs", [])
if active:
    for r in active:
        print(f"  Run ID: {r['run_id']:<10}  Job: {r['job_id']:<10}  State: {r['state']['life_cycle_state']}")
else:
    print("  No active runs at this time.")

# ────────────────────────────────────────────────
# 3. PIPELINES (Delta Live Tables / Declarative Pipelines)
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("PIPELINES (Declarative / DLT)")
print("=" * 60)
pipelines = api_get("/api/2.0/pipelines")
for p in pipelines.get("statuses", []):
    print(f"  {p['pipeline_id']:<30}  {p['name']:<35}  State: {p.get('state')}")
