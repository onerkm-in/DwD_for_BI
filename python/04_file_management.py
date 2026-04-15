"""
04_file_management.py — Explore Databricks File Management APIs
Covers: DBFS, Files (UC Volumes)
API Ref: https://docs.databricks.com/api/workspace/dbfs
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. DBFS — List root
# ────────────────────────────────────────────────
print("=" * 60)
print("DBFS — Root Contents")
print("=" * 60)
root = api_get("/api/2.0/dbfs/list", params={"path": "/"})
for f in root.get("files", []):
    size  = f.get("file_size", 0)
    ftype = "DIR " if f["is_dir"] else f"FILE ({size:,} B)"
    print(f"  {ftype:<20}  {f['path']}")

# ────────────────────────────────────────────────
# 2. DBFS — FileStore (common shared area)
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("DBFS — /FileStore")
print("=" * 60)
try:
    fs = api_get("/api/2.0/dbfs/list", params={"path": "/FileStore"})
    for f in fs.get("files", [])[:20]:
        ftype = "DIR " if f["is_dir"] else "FILE"
        print(f"  {ftype}  {f['path']}")
except Exception as e:
    print(f"  /FileStore not accessible or empty: {e}")

# ────────────────────────────────────────────────
# 3. FILES API (Unity Catalog Volumes — Public Preview)
# Lists volumes available under /Volumes
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("FILES API — /Volumes (Unity Catalog)")
print("=" * 60)
try:
    vol = api_get("/api/2.0/fs/directories/%2FVolumes")
    for entry in vol.get("contents", []):
        print(f"  {entry.get('name')}")
except Exception as e:
    print(f"  Unity Catalog Volumes not available: {e}")
