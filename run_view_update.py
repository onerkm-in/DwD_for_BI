#!/usr/bin/env python
"""
run_view_update.py

Purpose:
    Deploy the updated `vw_smpl_dim_product` view (with restored `category`
    and `sub_category` columns) to the Databricks workspace.

Prerequisites:
    * Python 3.x
    * `requests` library (`pip install -U requests`)

Configuration:
    The script reads `proxy/config.json` for the workspace host and PAT.
    If you prefer env vars, set DATABRICKS_HOST and DATABRICKS_TOKEN.
"""

import json
import os
import sys
from pathlib import Path

import requests

# ----------------------------------------------------------------------
# 1️⃣ Load connection info
# ----------------------------------------------------------------------
CONFIG_PATH = Path("proxy/config.json")

if not CONFIG_PATH.is_file():
    sys.stderr.write(f"⚠️  config file not found at {CONFIG_PATH}\n")
    sys.exit(1)

with CONFIG_PATH.open() as f:
    cfg = json.load(f)

# Use the default profile (you can change this to another profile if needed)
default_profile = cfg["profiles"]["default"]
HOST = os.getenv("DATABRICKS_HOST", default_profile["host"])
TOKEN = os.getenv("DATABRICKS_TOKEN", default_profile["token"])

if not HOST or not TOKEN:
    sys.stderr.write("⚠️  Missing host or token.\n")
    sys.exit(1)

# ----------------------------------------------------------------------
# 2️⃣ Define the view‑creation SQL (exactly as edited in the repo)
# ----------------------------------------------------------------------
VIEW_SQL = """
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_product (
    product_id        COMMENT 'Business key for the product SKU (e.g. "FUR-BO-10001798").',
    product_name      COMMENT 'Product display name (MAX() used to resolve 32 name‑drift cases in raw data).',
    sub_category_id   COMMENT 'FK → vw_smpl_dim_sub_category.sub_category_id.',
    sub_category      COMMENT 'Second‑level product category (restored for backwards compatibility).',
    category          COMMENT 'Top‑level product category (restored for backwards compatibility).'
)
COMMENT 'Product dimension (snowflake leaf). 1,862 rows. Includes denormalized Category/Sub‑Category labels for compatibility with Star‑schema reports.'
AS
SELECT
    p.product_id,
    p.product_name,
    p.sub_category_id,
    sc.sub_category,
    sc.category
FROM (
    SELECT
        `Product ID`                                                            AS product_id,
        MAX(`Product Name`)                                                     AS product_name,
        SUBSTR(SHA2(CONCAT_WS('|', ANY_VALUE(Category), ANY_VALUE(`Sub-Category`)), 256), 1, 16) AS sub_category_id
    FROM workspace.databrickspractice.sample_superstore
    GROUP BY `Product ID`
) p
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_sub_category sc
       ON p.sub_category_id = sc.sub_category_id;
"""

# ----------------------------------------------------------------------
# 3️⃣ Build the Databricks SQL‑Endpoint API request
# ----------------------------------------------------------------------
API_URL = f"{HOST.rstrip('/')}/api/2.0/sql/statements"
payload = {
    "statement": VIEW_SQL,
    "warehouse_id": default_profile["warehouseId"],
    "timeout_seconds": 60,
}
headers = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json",
}

# ----------------------------------------------------------------------
# 4️⃣ Send the request & handle the response
# ----------------------------------------------------------------------
response = requests.post(API_URL, headers=headers, json=payload)

if response.status_code != 200:
    sys.stderr.write(f"❌ API error {response.status_code}: {response.text}\n")
    sys.exit(1)

result = response.json()
status = result.get("status")
message = result.get("error_message") or result.get("message")

print("🚀 Request sent to Databricks.")
print(f"🟢 Status : {status}")
if message:
    print(f"📝 Message: {message}")

# If the statement is still running, you can poll result['statement_id']
# with GET /api/2.0/sql/statements/{statement_id} until `status` becomes "FINISHED".
