"""
10_real_time_serving.py — Explore Model Serving & Vector Search APIs
Covers: Serving Endpoints, Vector Search Endpoints & Indexes
API Ref: https://docs.databricks.com/api/workspace/servingendpoints
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. MODEL SERVING ENDPOINTS
# ────────────────────────────────────────────────
print("=" * 60)
print("REAL-TIME SERVING — Endpoints")
print("=" * 60)
try:
    endpoints = api_get("/api/2.0/serving-endpoints")
    for ep in endpoints.get("endpoints", []):
        state = ep.get("state", {}).get("ready", "?")
        print(f"  {ep['name']:<40}  State: {state:<15}  Config: {ep.get('config',{}).get('traffic_config','N/A')}")
except Exception as e:
    print(f"  Serving Endpoints: {e}")

# ────────────────────────────────────────────────
# 2. VECTOR SEARCH ENDPOINTS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("VECTOR SEARCH — Endpoints")
print("=" * 60)
try:
    vs_eps = api_get("/api/2.0/vector-search/endpoints")
    for ep in vs_eps.get("endpoints", []):
        print(f"  {ep['name']:<40}  State: {ep.get('endpoint_status',{}).get('state','?')}")
except Exception as e:
    print(f"  Vector Search Endpoints: {e}")

# ────────────────────────────────────────────────
# 3. VECTOR SEARCH INDEXES
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("VECTOR SEARCH — Indexes")
print("=" * 60)
try:
    vs_idx = api_get("/api/2.0/vector-search/indexes")
    for idx in vs_idx.get("vector_indexes", []):
        print(f"  {idx.get('name','?'):<50}  Status: {idx.get('status',{}).get('ready_for_query','?')}")
except Exception as e:
    print(f"  Vector Search Indexes: {e}")
