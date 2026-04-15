"""
01_compute.py — Explore Databricks Compute APIs
Covers: Clusters, Cluster Policies, Instance Pools, Global Init Scripts, Policy Families
API Ref: https://docs.databricks.com/api/workspace/clusters
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. CLUSTERS — List all clusters
# ────────────────────────────────────────────────
print("=" * 60)
print("CLUSTERS — List All")
print("=" * 60)
clusters = api_get("/api/2.0/clusters/list")
for c in clusters.get("clusters", []):
    print(f"  {c['cluster_id']:<20}  {c['cluster_name']:<35}  State: {c['state']}")

# ────────────────────────────────────────────────
# 2. CLUSTERS — List available Spark versions
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("SPARK VERSIONS — Available DBR Versions")
print("=" * 60)
versions = api_get("/api/2.0/clusters/spark-versions")
for v in versions.get("versions", [])[:10]:   # show first 10
    print(f"  {v['key']:<35}  {v['name']}")

# ────────────────────────────────────────────────
# 3. CLUSTERS — List available node types
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("NODE TYPES — Available Instance Types")
print("=" * 60)
nodes = api_get("/api/2.0/clusters/list-node-types")
for n in nodes.get("node_types", [])[:10]:    # show first 10
    print(f"  {n['node_type_id']:<25}  Memory: {n.get('memory_mb',0)//1024} GB  vCPUs: {n.get('num_cores')}")

# ────────────────────────────────────────────────
# 4. CLUSTER POLICIES
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("CLUSTER POLICIES")
print("=" * 60)
policies = api_get("/api/2.0/policies/clusters/list")
for p in policies.get("policies", []):
    print(f"  {p['policy_id']:<20}  {p['name']}")

# ────────────────────────────────────────────────
# 5. INSTANCE POOLS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("INSTANCE POOLS")
print("=" * 60)
pools = api_get("/api/2.0/instance-pools/list")
for p in pools.get("instance_pools", []):
    print(f"  {p['instance_pool_id']:<25}  {p['instance_pool_name']:<30}  State: {p.get('state')}")

# ────────────────────────────────────────────────
# 6. GLOBAL INIT SCRIPTS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("GLOBAL INIT SCRIPTS")
print("=" * 60)
scripts = api_get("/api/2.0/global-init-scripts")
for s in scripts.get("scripts", []):
    print(f"  {s['script_id']:<30}  {s['name']:<30}  Enabled: {s.get('enabled')}")
