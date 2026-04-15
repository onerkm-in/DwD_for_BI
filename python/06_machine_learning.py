"""
06_machine_learning.py — Explore MLflow / Machine Learning APIs
Covers: Experiments, Runs, Registered Models, Model Versions
API Ref: https://docs.databricks.com/api/workspace/experiments
"""

from utils import api_get, api_post, pretty

# ────────────────────────────────────────────────
# 1. EXPERIMENTS — List all MLflow experiments
# ────────────────────────────────────────────────
print("=" * 60)
print("MLFLOW EXPERIMENTS")
print("=" * 60)
expts = api_get("/api/2.0/mlflow/experiments/list", params={"max_results": 20})
for e in expts.get("experiments", []):
    print(f"  {e['experiment_id']:<15}  {e['name']:<50}  LC: {e.get('lifecycle_stage')}")

# ────────────────────────────────────────────────
# 2. RUNS — Recent runs across any experiment (search)
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("MLFLOW RUNS — Recent 10 Runs")
print("=" * 60)
try:
    runs = api_post(
        "/api/2.0/mlflow/runs/search",
        payload={"max_results": 10, "order_by": ["start_time DESC"]}
    )
    for r in runs.get("runs", []):
        info = r["info"]
        print(f"  [{info.get('status'):<12}]  "
              f"Run: {info['run_id'][:8]}…  "
              f"Experiment: {info.get('experiment_id'):<12}  "
              f"User: {info.get('user_id','?')}")
except Exception as e:
    print(f"  Error searching runs: {e}")

# ────────────────────────────────────────────────
# 3. REGISTERED MODELS — Model Registry
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("MODEL REGISTRY — Registered Models")
print("=" * 60)
models = api_get("/api/2.0/mlflow/registered-models/list", params={"max_results": 20})
for m in models.get("registered_models", []):
    print(f"  {m['name']:<40}  Created: {m.get('creation_timestamp','?')}")

# ────────────────────────────────────────────────
# 4. MODEL VERSIONS — Latest versions per model
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("MODEL VERSIONS — Latest Per Model")
print("=" * 60)
for m in models.get("registered_models", []):
    versions = api_get(
        "/api/2.0/mlflow/registered-models/get-latest-versions",
        params={"name": m["name"]}
    )
    for v in versions.get("model_versions", []):
        print(f"  [{m['name'][:30]}]  v{v['version']}  Stage: {v.get('current_stage')}")
