"""Create the 'Sample Super Store HSE' Genie space on the hybrid schema."""
from __future__ import annotations
import json, secrets, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CFG  = json.loads((ROOT / "proxy" / "config.json").read_text(encoding="utf-8"))
PROF = CFG["profiles"]["default"]
HOST = PROF["host"].replace("https://", "").replace("http://", "").rstrip("/")
TOK  = PROF["token"]
WH   = PROF["warehouseId"]
PARENT = "/Users/onerkm@gmail.com/genie-star-experiment"
TITLE  = "Sample Super Store HSE"

def call(method, path, body=None):
    url = f"https://{HOST}{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
        headers={"Authorization": f"Bearer {TOK}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode()
            return r.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")

def hexid():
    return secrets.token_hex(16)

CAT = "workspace.databrickspractice"
tables = [
    (f"{CAT}.vw_smpl_flat_superstore",
        "Denormalized line-item view. Use this for straightforward questions about orders, sales, profit, customers, products, regions, ship mode and returns. Grain = one row per line-item."),
    (f"{CAT}.vw_smpl_fct_orders",
        "Order fact at line-item grain (9,994 rows). Has FKs customer_id, product_id, geo_key, region, ship_mode plus metrics sales/quantity/discount/profit and is_returned flag."),
    (f"{CAT}.vw_smpl_fct_returns",
        "Returns fact at order grain (296 rows). Aggregates returned_sales, returned_profit, returned_quantity per returned order_id. Use to compute net-of-returns metrics."),
    (f"{CAT}.vw_smpl_fct_sales_targets",
        "Monthly sales-targets fact by region × category (576 rows). Columns: region, category, category_id, target_year, target_month, target_date, target_sales, target_profit, target_margin_pct, growth_factor. Use to compute target attainment vs. actuals."),
    (f"{CAT}.vw_smpl_dim_category",
        "Category dimension (snowflake root, 3 rows). PK category_id, label category. Referenced by sub_category via category_id."),
    (f"{CAT}.vw_smpl_dim_sub_category",
        "Sub-category dimension (snowflake mid, 17 rows). PK sub_category_id, FK category_id → dim_category. Carries denormalized category label."),
    (f"{CAT}.vw_smpl_dim_product",
        "Product dimension (snowflake leaf, 1,862 rows). PK product_id, FK sub_category_id → dim_sub_category. Traverse sub_category → category to reach top-level category."),
    (f"{CAT}.vw_smpl_dim_customer",
        "Customer dimension (793 rows). PK customer_id, fields customer_name, segment."),
    (f"{CAT}.vw_smpl_dim_geography",
        "Geography dimension (632 rows). PK geo_key (SHA-256 surrogate). Attributes country, region, state, city, postal_code."),
    (f"{CAT}.vw_smpl_dim_region_manager",
        "Region-to-manager mapping (4 rows). Join on region to get manager_name."),
    (f"{CAT}.vw_smpl_dim_ship_mode",
        "Ship-mode dimension (4 rows). Attributes ship_mode, ship_mode_priority (1=fastest … 4=slowest)."),
    (f"{CAT}.vw_smpl_dim_date",
        "Date dimension. PK date_key. Attributes year, quarter, year_quarter, month, month_name, year_month, day, day_of_week, day_name, is_weekend."),
]

instructions_text = """This Genie space analyses the Sample Superstore dataset using a **hybrid schema**:
a snowflaked product hierarchy (product → sub_category → category), a fact constellation
(vw_smpl_fct_orders, vw_smpl_fct_returns, vw_smpl_fct_sales_targets), and shared conformed
dimensions (customer, geography, region_manager, ship_mode, date).

**Preferred join paths**
- Orders to product hierarchy:
    vw_smpl_fct_orders.product_id → vw_smpl_dim_product.product_id
    vw_smpl_dim_product.sub_category_id → vw_smpl_dim_sub_category.sub_category_id
    vw_smpl_dim_sub_category.category_id → vw_smpl_dim_category.category_id
- Orders to customer: fct_orders.customer_id = dim_customer.customer_id
- Orders to geography: fct_orders.geo_key = dim_geography.geo_key
- Orders to region manager: fct_orders.region = dim_region_manager.region
- Orders to ship mode: fct_orders.ship_mode = dim_ship_mode.ship_mode
- Orders to returns: fct_orders.order_id = fct_returns.order_id
- Targets to actuals: join fct_sales_targets (region, category, target_year, target_month)
  to aggregated fct_orders (region, product.category via snowflake, YEAR(order_date), MONTH(order_date)).

**Quick-answer hint**
For single-table questions on the denormalized schema, prefer `vw_smpl_flat_superstore`
(output-compatible with the old flat shape; labels resolved through the snowflake).

**Metric definitions**
- Sales, Profit, Quantity, Discount: SUM from fct_orders (or flat view).
- Profit margin: SUM(profit) / SUM(sales); NULL when sales = 0.
- Net sales after returns: SUM(sales) − COALESCE(SUM(returned_sales), 0).
- Net profit after returns: SUM(profit) − COALESCE(SUM(returned_profit), 0).
- Return rate (orders): COUNT(DISTINCT fct_returns.order_id) / COUNT(DISTINCT fct_orders.order_id).
- Target attainment: SUM(actual_sales) / SUM(target_sales), expressed as a percentage.
- YoY growth: (current_year_sales − prior_year_sales) / prior_year_sales.

**Time grain**
- Use `order_date` for revenue/profit timing.
- Use `ship_date` only for fulfillment-speed questions (days_to_ship).
- Year/quarter/month columns already exist on the flat view; otherwise derive from order_date.

**Returns handling**
Returns are at order grain, not line-item grain. When combining with fct_orders, either
aggregate orders to order_id first or use the `is_returned` flag on fct_orders for
line-item-level filters.

**Targets granularity**
Targets exist at region × category × month. When comparing to actuals, aggregate actuals
to the same grain. The `growth_factor` and `target_margin_pct` columns are planning inputs,
not actuals."""

sample_questions_text = [
    "How many orders are in the dataset?",
    "What are total sales and profit?",
    "Show top 10 customers by total sales.",
    "Which region has the highest profit margin?",
    "Show monthly sales trend across all years.",
    "Which sub-categories have negative total profit?",
    "What is the return rate by region?",
    "Compare net profit after returns by category and year.",
    "What is the target attainment % by region for 2017?",
    "Which region × category slices missed their monthly sales target most often?",
    "Show YoY sales growth by category.",
    "Rank sub-categories by profit margin (descending).",
    "What is the average days to ship by ship mode?",
    "Top 5 states by sales in the Technology category.",
    "Which customer segment contributes most to returns?",
    "Show sales and target side-by-side for Furniture in the East region by month.",
    "List the 20 most profitable products overall.",
]

serialized_space = {
    "version": 2,
    "config": {
        "sample_questions": [
            {"id": hexid(), "question": [q]} for q in sample_questions_text
        ]
    },
    "data_sources": {
        "tables": [
            {"identifier": ident, "description": [desc]}
            for ident, desc in sorted(tables, key=lambda x: x[0])
        ]
    },
    "instructions": {
        "text_instructions": [
            {"id": hexid(), "content": [instructions_text]}
        ]
    },
}

payload = {
    "title": TITLE,
    "description": ("Experimental Genie space on a hybrid (snowflake + constellation) "
                    "schema over the Sample Superstore dataset. Uses vw_smpl_* views plus "
                    "the synthetic sales-targets table for target-attainment questions."),
    "parent_path": PARENT,
    "warehouse_id": WH,
    "serialized_space": json.dumps(serialized_space),
}

print("=" * 70)
print(f"Creating Genie space: {TITLE!r}")
print(f"  parent: {PARENT}")
print(f"  tables: {len(tables)}")
print(f"  sample_questions: {len(sample_questions_text)}")
print(f"  warehouse: {WH}")
print("=" * 70)

code, resp = call("POST", "/api/2.0/genie/spaces", payload)
print(f"HTTP {code}")
print(json.dumps(resp, indent=2)[:2000])

if code == 200:
    space_id = resp.get("space_id")
    print()
    print(f"[OK] space_id = {space_id}")
    out = ROOT / ".tmp-hse-space.json"
    out.write_text(json.dumps({"payload_echo": payload, "response": resp}, indent=2), encoding="utf-8")
    print(f"[OK] dumped {out}")
else:
    print("[FAIL] creation failed")
