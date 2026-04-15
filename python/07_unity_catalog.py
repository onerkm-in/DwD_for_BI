"""
07_unity_catalog.py — Explore Unity Catalog APIs
Covers: Catalogs, Schemas, Tables, Volumes, Functions, Grants, Connections
API Ref: https://docs.databricks.com/api/workspace/catalogs
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. CATALOGS — List all catalogs
# ────────────────────────────────────────────────
print("=" * 60)
print("UNITY CATALOG — Catalogs")
print("=" * 60)
catalogs = api_get("/api/2.1/unity-catalog/catalogs")
for cat in catalogs.get("catalogs", []):
    print(f"  {cat['name']:<30}  Type: {cat.get('catalog_type','?'):<20}  Owner: {cat.get('owner','?')}")

# ────────────────────────────────────────────────
# 2. SCHEMAS — For each catalog, list schemas
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("UNITY CATALOG — Schemas per Catalog")
print("=" * 60)
for cat in catalogs.get("catalogs", []):
    cname = cat["name"]
    try:
        schemas = api_get("/api/2.1/unity-catalog/schemas", params={"catalog_name": cname})
        for sch in schemas.get("schemas", []):
            print(f"  [{cname}]  →  {sch['name']:<30}  Owner: {sch.get('owner','?')}")
    except Exception as e:
        print(f"  [{cname}] Error: {e}")

# ────────────────────────────────────────────────
# 3. TABLES — Sample (first catalog.schema)
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("UNITY CATALOG — Tables (First Schema)")
print("=" * 60)
try:
    first_cat = catalogs.get("catalogs", [{}])[0].get("name")
    if first_cat:
        schemas = api_get("/api/2.1/unity-catalog/schemas", params={"catalog_name": first_cat})
        first_schema = schemas.get("schemas", [{}])[0].get("name")
        if first_schema:
            tables = api_get("/api/2.1/unity-catalog/tables",
                             params={"catalog_name": first_cat, "schema_name": first_schema})
            for t in tables.get("tables", [])[:10]:
                print(f"  {t['full_name']:<60}  Type: {t.get('table_type','?')}")
except Exception as e:
    print(f"  Tables query failed: {e}")

# ────────────────────────────────────────────────
# 4. VOLUMES
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("UNITY CATALOG — Volumes")
print("=" * 60)
try:
    vols = api_get("/api/2.1/unity-catalog/volumes")
    for v in vols.get("volumes", []):
        print(f"  {v['full_name']:<55}  Type: {v.get('volume_type','?')}")
except Exception as e:
    print(f"  Volumes: {e}")

# ────────────────────────────────────────────────
# 5. CONNECTIONS (External data sources)
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("UNITY CATALOG — External Connections")
print("=" * 60)
try:
    conns = api_get("/api/2.1/unity-catalog/connections")
    for c in conns.get("connections", []):
        print(f"  {c['name']:<30}  Type: {c.get('connection_type','?')}")
except Exception as e:
    print(f"  Connections: {e}")

# ────────────────────────────────────────────────
# 6. EXTERNAL LOCATIONS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("UNITY CATALOG — External Locations")
print("=" * 60)
ext_locs = api_get("/api/2.1/unity-catalog/external-locations")
for loc in ext_locs.get("external_locations", []):
    print(f"  {loc['name']:<30}  URL: {loc.get('url','?')}")

# ────────────────────────────────────────────────
# 7. METASTORE SUMMARY
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("UNITY CATALOG — Metastore Summary")
print("=" * 60)
try:
    meta = api_get("/api/2.1/unity-catalog/metastore_summary")
    print(f"  Metastore ID   : {meta.get('metastore_id','?')}")
    print(f"  Name           : {meta.get('name','?')}")
    print(f"  Region         : {meta.get('region','?')}")
    print(f"  Default Root   : {meta.get('default_data_access_config_id','?')}")
    print(f"  Storage Root   : {meta.get('storage_root','?')}")
except Exception as e:
    print(f"  Metastore: {e}")
