"""
03_workspace.py — Explore Databricks Workspace API
Covers: Notebooks, Folders, Repos, Git Credentials, Secrets
API Ref: https://docs.databricks.com/api/workspace/workspace
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. WORKSPACE — List root
# ────────────────────────────────────────────────
print("=" * 60)
print("WORKSPACE — Root Contents")
print("=" * 60)
root = api_get("/api/2.0/workspace/list", params={"path": "/"})
for item in root.get("objects", []):
    print(f"  [{item['object_type']:<10}]  {item['path']}")

# ────────────────────────────────────────────────
# 2. WORKSPACE — Current user home folder
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("WORKSPACE — Shared folder")
print("=" * 60)
try:
    shared = api_get("/api/2.0/workspace/list", params={"path": "/Shared"})
    for item in shared.get("objects", [])[:20]:
        print(f"  [{item['object_type']:<10}]  {item['path']}")
except Exception as e:
    print(f"  Could not list /Shared: {e}")

# ────────────────────────────────────────────────
# 3. REPOS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("REPOS — All Repos in Workspace")
print("=" * 60)
repos = api_get("/api/2.0/repos")
for r in repos.get("repos", []):
    print(f"  {r['id']:<10}  {r['path']:<50}  Branch: {r.get('branch','N/A')}")

# ────────────────────────────────────────────────
# 4. GIT CREDENTIALS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("GIT CREDENTIALS")
print("=" * 60)
git_creds = api_get("/api/2.0/git-credentials")
for gc in git_creds.get("credentials", []):
    print(f"  ID: {gc['credential_id']:<5}  Provider: {gc['git_provider']:<15}  Username: {gc.get('git_username','N/A')}")

# ────────────────────────────────────────────────
# 5. SECRETS — List all secret scopes
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("SECRET SCOPES")
print("=" * 60)
scopes = api_get("/api/2.0/secrets/scopes/list")
for s in scopes.get("scopes", []):
    print(f"  {s['name']:<30}  Backend: {s.get('backend_type','N/A')}")

# ────────────────────────────────────────────────
# 6. SECRETS — List keys in each scope (no values exposed)
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("SECRET KEYS per Scope")
print("=" * 60)
for s in scopes.get("scopes", []):
    keys = api_get("/api/2.0/secrets/list", params={"scope": s["name"]})
    for k in keys.get("secrets", []):
        print(f"  [{s['name']}] → {k['key']}  (last updated: {k.get('last_updated_timestamp','N/A')})")
