"""
05_sql_warehouses.py — Explore Databricks SQL APIs
Covers: SQL Warehouses, Statement Execution, Query History, Alerts, Queries
API Ref: https://docs.databricks.com/api/workspace/warehouses
"""

import time
from utils import api_get, api_post, pretty

# ────────────────────────────────────────────────
# 1. SQL WAREHOUSES — List all
# ────────────────────────────────────────────────
print("=" * 60)
print("SQL WAREHOUSES")
print("=" * 60)
warehouses = api_get("/api/2.0/sql/warehouses")
whs = warehouses.get("warehouses", [])
for wh in whs:
    print(f"  {wh['id']:<25}  {wh['name']:<30}  State: {wh['state']:<12}  Size: {wh.get('cluster_size','?')}")

# ────────────────────────────────────────────────
# 2. STATEMENT EXECUTION — Run a quick SQL query
#    Uses the FIRST running warehouse found, or skips if none.
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("STATEMENT EXECUTION — Sample Query")
print("=" * 60)

running_wh = next((wh["id"] for wh in whs if wh["state"] == "RUNNING"), None)

if running_wh:
    stmt_payload = {
        "warehouse_id": running_wh,
        "statement": "SELECT current_timestamp() AS now, current_user() AS me, current_catalog() AS catalog",
        "wait_timeout": "30s",
    }
    result = api_post("/api/2.0/sql/statements", payload=stmt_payload)
    status = result.get("status", {}).get("state")
    print(f"  Statement ID : {result.get('statement_id')}")
    print(f"  State        : {status}")
    if status == "SUCCEEDED":
        cols = [c["name"] for c in result["manifest"]["schema"]["columns"]]
        row  = result["result"]["data_array"][0]
        print("  " + "  |  ".join(f"{c}: {v}" for c, v in zip(cols, row)))
else:
    print("  No RUNNING SQL warehouse found. Start one and re-run.")

# ────────────────────────────────────────────────
# 3. QUERY HISTORY — Recent queries
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("QUERY HISTORY — Last 10 Queries")
print("=" * 60)
history = api_post("/api/2.0/sql/history/queries", payload={"max_results": 10})
for q in history.get("res", []):
    print(f"  [{q.get('status'):<12}]  Duration: {q.get('duration',0)//1000:>5}s  "
          f"User: {q.get('executed_as_user_name','?'):<25}  "
          f"WH: {q.get('warehouse_id','?')}")

# ────────────────────────────────────────────────
# 4. ALERTS — List
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("SQL ALERTS")
print("=" * 60)
alerts = api_get("/api/2.0/sql/alerts")
if alerts:
    for a in (alerts if isinstance(alerts, list) else alerts.get("alerts", [])):
        print(f"  {a.get('id','?'):<30}  {a.get('name','?')}")
else:
    print("  No alerts configured.")

# ────────────────────────────────────────────────
# 5. SAVED QUERIES — List
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("SAVED SQL QUERIES")
print("=" * 60)
queries = api_get("/api/2.0/sql/queries", params={"page_size": 10})
for q in queries.get("results", []):
    print(f"  {q.get('id','?'):<30}  {q.get('name','?')}")
