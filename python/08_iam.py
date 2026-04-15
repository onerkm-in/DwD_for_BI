"""
08_iam.py — Explore Identity & Access Management APIs
Covers: Current User, Users, Groups, Service Principals, Permissions, Token Management
API Ref: https://docs.databricks.com/api/workspace/users
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. CURRENT USER
# ────────────────────────────────────────────────
print("=" * 60)
print("IAM — Current User")
print("=" * 60)
me = api_get("/api/2.0/preview/scim/v2/Me")
print(f"  ID       : {me.get('id')}")
print(f"  Username : {me.get('userName')}")
print(f"  Display  : {me.get('displayName')}")
print(f"  Groups   : {[g['display'] for g in me.get('groups', [])]}")

# ────────────────────────────────────────────────
# 2. USERS — List
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("IAM — Users (first 20)")
print("=" * 60)
users = api_get("/api/2.0/preview/scim/v2/Users", params={"count": 20})
for u in users.get("Resources", []):
    print(f"  {u['id']:<10}  {u['userName']:<40}  Active: {u.get('active')}")

# ────────────────────────────────────────────────
# 3. GROUPS — List
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("IAM — Groups")
print("=" * 60)
groups = api_get("/api/2.0/preview/scim/v2/Groups", params={"count": 20})
for g in groups.get("Resources", []):
    members = len(g.get("members", []))
    print(f"  {g['id']:<10}  {g.get('displayName'):<40}  Members: {members}")

# ────────────────────────────────────────────────
# 4. SERVICE PRINCIPALS — List
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("IAM — Service Principals")
print("=" * 60)
sps = api_get("/api/2.0/preview/scim/v2/ServicePrincipals", params={"count": 20})
for sp in sps.get("Resources", []):
    print(f"  {sp['id']:<10}  {sp.get('displayName'):<40}  Active: {sp.get('active')}")

# ────────────────────────────────────────────────
# 5. TOKENS — List all tokens for current user
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("TOKENS — Active PATs in Workspace")
print("=" * 60)
try:
    tokens = api_get("/api/2.0/token-management/tokens", params={"created_by_id": me.get("id")})
    for t in tokens.get("token_infos", []):
        print(f"  {t['token_id'][:30]}…  Comment: {t.get('comment','(none)'):<30}  "
              f"Expires: {t.get('expiry_time','never')}")
except Exception as e:
    print(f"  Token management: {e}")
