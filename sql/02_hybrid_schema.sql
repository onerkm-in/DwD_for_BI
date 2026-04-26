-- =============================================================================
-- Superstore Hybrid Schema (snowflake + constellation)
-- Target: workspace.databrickspractice
-- Companion to 01_star_schema_views.sql — adds snowflaked product hierarchy,
-- returns fact, synthetic monthly sales targets table, and refreshed flat view.
-- =============================================================================
-- New / refactored objects:
--   vw_smpl_dim_category         NEW     (snowflake root — 3 rows)
--   vw_smpl_dim_sub_category     NEW     (snowflake mid — 17 rows, FK→category)
--   vw_smpl_dim_product          REFACTOR(snowflake leaf — 1,862 rows, FK→sub_cat)
--   vw_smpl_fct_returns          NEW     (returns fact at order grain — 296 rows)
--   sample_sales_targets_monthly NEW     (synthetic Delta table — ~576 rows)
--   vw_smpl_fct_sales_targets    NEW     (targets fact wrapper with date/category)
--   vw_smpl_flat_superstore      UPDATE  (traverses snowflake; same output schema)
--
-- Synthetic target rules (deterministic — safe to re-run):
--   growth_factor      = 0.05 + (ABS(HASH(region, category, year, month)) % 130) / 1000.0  -> [0.05 .. 0.18]
--   target_margin_pct  = 0.12 + (ABS(HASH(region, category)) % 80)  / 1000.0              -> [0.12 .. 0.19]
--   target_sales  = prior_year(actual_sales) * (1 + growth_factor)
--                   first-year seed = GREATEST(actual_sales, 1000) * 1.12
--   target_profit = target_sales * target_margin_pct
-- =============================================================================


-- ── DIM: Category (snowflake root) ───────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_category (
    category_id    COMMENT 'Surrogate key — 16-char prefix of SHA-256(category). Deterministic and stable.',
    category       COMMENT 'Top-level product category. One of Furniture, Office Supplies, Technology.'
)
COMMENT 'Category dimension (snowflake root). 3 rows. Referenced by vw_smpl_dim_sub_category.category_id.'
AS
SELECT DISTINCT
    SUBSTR(SHA2(Category, 256), 1, 16)  AS category_id,
    Category                             AS category
FROM workspace.databrickspractice.sample_superstore;


-- ── DIM: Sub-Category (snowflake mid) ────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_sub_category (
    sub_category_id   COMMENT 'Surrogate key — 16-char prefix of SHA-256(Category|Sub-Category). Stable and unique.',
    sub_category      COMMENT 'Second-level product category (e.g. Chairs, Phones, Binders).',
    category_id       COMMENT 'FK → vw_smpl_dim_category.category_id.',
    category          COMMENT 'Denormalized category label for convenience (matches parent row).'
)
COMMENT 'Sub-Category dimension (snowflake mid level). 17 rows. Each sub-category rolls up to exactly one category.'
AS
SELECT DISTINCT
    SUBSTR(SHA2(CONCAT_WS('|', Category, `Sub-Category`), 256), 1, 16) AS sub_category_id,
    `Sub-Category`                                                     AS sub_category,
    SUBSTR(SHA2(Category, 256), 1, 16)                                 AS category_id,
    Category                                                           AS category
FROM workspace.databrickspractice.sample_superstore;


-- ── DIM: Product (snowflake leaf — refactored) ───────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_product (
    product_id        COMMENT 'Business key for the product SKU (e.g. "FUR-BO-10001798").',
    product_name      COMMENT 'Product display name (MAX() used to resolve 32 name-drift cases in raw data).',
    sub_category_id   COMMENT 'FK → vw_smpl_dim_sub_category.sub_category_id.',
    sub_category      COMMENT 'Second-level product category (restored for backwards compatibility).',
    category          COMMENT 'Top-level product category (restored for backwards compatibility).'
)
COMMENT 'Product dimension (snowflake leaf). 1,862 rows. Includes denormalized Category/Sub-Category labels for compatibility with Star-schema reports.'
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


-- ── FACT: Returns (order grain) ──────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_fct_returns (
    order_id            COMMENT 'Business order identifier that was returned. FK → vw_smpl_fct_orders.order_id.',
    return_flag         COMMENT 'Raw return flag from source — always "Yes" in this dataset.',
    returned_sales      COMMENT 'Sum of line-item sales (USD) across all rows of the returned order.',
    returned_profit     COMMENT 'Sum of line-item profit (USD) across all rows of the returned order (can be negative).',
    returned_quantity   COMMENT 'Sum of units across all returned line-items for the order.',
    line_item_count     COMMENT 'Number of line-items (fact rows) in the returned order.',
    first_order_date    COMMENT 'Earliest order_date across the order''s line-items — grain proxy when order placed over multiple days is not expected.',
    region              COMMENT 'Region where the order shipped (ANY_VALUE — single region per order).'
)
COMMENT 'Returns fact at order grain. 296 rows. Aggregated from sample_superstore_returns joined to sample_superstore line-items.'
AS
SELECT
    r.`Order ID`                                                 AS order_id,
    ANY_VALUE(r.Returned)                                        AS return_flag,
    SUM(s.Sales)                                                 AS returned_sales,
    SUM(s.Profit)                                                AS returned_profit,
    SUM(s.Quantity)                                              AS returned_quantity,
    COUNT(*)                                                     AS line_item_count,
    MIN(DATE(s.`Order Date`))                                    AS first_order_date,
    ANY_VALUE(s.Region)                                          AS region
FROM workspace.databrickspractice.sample_superstore_returns r
JOIN workspace.databrickspractice.sample_superstore         s
      ON r.`Order ID` = s.`Order ID`
GROUP BY r.`Order ID`;


-- ── TABLE: Synthetic monthly sales targets (Delta) ───────────────────────────
-- Deterministic HASH-based generation — re-running produces identical values.
CREATE OR REPLACE TABLE workspace.databrickspractice.sample_sales_targets_monthly (
    region             STRING  COMMENT 'US region — East, West, Central, South.',
    category           STRING  COMMENT 'Top-level product category — Furniture, Office Supplies, Technology.',
    target_year        INT     COMMENT 'Calendar year of the target.',
    target_month       INT     COMMENT 'Calendar month (1–12).',
    target_sales       DECIMAL(18,2) COMMENT 'Target sales in USD for the (region, category, year, month) slice.',
    target_profit      DECIMAL(18,2) COMMENT 'Target profit in USD for the same slice (= target_sales * target_margin_pct).',
    target_margin_pct  DECIMAL(6,4)  COMMENT 'Target profit margin, deterministic HASH-derived in [0.12, 0.19].',
    growth_factor      DECIMAL(6,4)  COMMENT 'Growth factor vs. prior-year actual, deterministic HASH-derived in [0.05, 0.18].'
)
USING DELTA
COMMENT 'Synthetic monthly sales targets by region × category. Generated deterministically from HASH() of the slice keys so results are stable across re-runs. 4 regions × 3 categories × 48 months ≈ 576 rows (months with no prior-year activity are still emitted with seeded values).';

INSERT OVERWRITE workspace.databrickspractice.sample_sales_targets_monthly
WITH actuals AS (
    SELECT Region                                   AS region,
           Category                                 AS category,
           YEAR(`Order Date`)                       AS yr,
           MONTH(`Order Date`)                      AS mo,
           SUM(Sales)                               AS actual_sales
    FROM workspace.databrickspractice.sample_superstore
    GROUP BY Region, Category, YEAR(`Order Date`), MONTH(`Order Date`)
),
bounds AS (
    SELECT MIN(yr) AS min_yr, MAX(yr) AS max_yr FROM actuals
),
months AS (
    SELECT EXPLODE(SEQUENCE(min_yr, max_yr))       AS yr,
           EXPLODE(SEQUENCE(1, 12))                AS mo
    FROM bounds
),
regions AS (SELECT DISTINCT Region   AS region   FROM workspace.databrickspractice.sample_superstore),
cats    AS (SELECT DISTINCT Category AS category FROM workspace.databrickspractice.sample_superstore),
grid AS (
    SELECT r.region, c.category, m.yr, m.mo
    FROM regions r CROSS JOIN cats c CROSS JOIN months m
),
with_prior AS (
    SELECT g.region,
           g.category,
           g.yr,
           g.mo,
           a_cur.actual_sales                                   AS cur_actual,
           a_prev.actual_sales                                  AS prev_actual,
           0.05 + (ABS(HASH(g.region, g.category, g.yr, g.mo)) % 130) / 1000.0 AS growth_factor,
           0.12 + (ABS(HASH(g.region, g.category)) % 80)  / 1000.0            AS target_margin_pct
    FROM grid g
    LEFT JOIN actuals a_cur
           ON a_cur.region = g.region AND a_cur.category = g.category
          AND a_cur.yr     = g.yr     AND a_cur.mo       = g.mo
    LEFT JOIN actuals a_prev
           ON a_prev.region = g.region AND a_prev.category = g.category
          AND a_prev.yr     = g.yr - 1 AND a_prev.mo       = g.mo
)
SELECT
    region,
    category,
    CAST(yr AS INT)                                             AS target_year,
    CAST(mo AS INT)                                             AS target_month,
    CAST(
        CASE
            WHEN prev_actual IS NOT NULL THEN prev_actual * (1 + growth_factor)
            ELSE GREATEST(COALESCE(cur_actual, 1000), 1000) * 1.12
        END
    AS DECIMAL(18,2))                                           AS target_sales,
    CAST(
        (CASE
            WHEN prev_actual IS NOT NULL THEN prev_actual * (1 + growth_factor)
            ELSE GREATEST(COALESCE(cur_actual, 1000), 1000) * 1.12
         END) * target_margin_pct
    AS DECIMAL(18,2))                                           AS target_profit,
    CAST(target_margin_pct AS DECIMAL(6,4))                     AS target_margin_pct,
    CAST(growth_factor     AS DECIMAL(6,4))                     AS growth_factor
FROM with_prior;


-- ── FACT: Sales Targets (view wrapper with date + category surrogate) ────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_fct_sales_targets (
    region             COMMENT 'US region — FK → vw_smpl_dim_region_manager.region and vw_smpl_dim_geography.region.',
    category           COMMENT 'Category label — FK → vw_smpl_dim_category.category.',
    category_id        COMMENT 'Category surrogate — FK → vw_smpl_dim_category.category_id.',
    target_year        COMMENT 'Calendar year of the target.',
    target_month       COMMENT 'Calendar month 1–12.',
    target_date        COMMENT 'First-of-month DATE — use for joining to vw_smpl_dim_date.',
    target_sales       COMMENT 'Planned sales (USD) for the region × category × month.',
    target_profit      COMMENT 'Planned profit (USD) for the same slice.',
    target_margin_pct  COMMENT 'Planned profit margin (0–1) for the slice.',
    growth_factor      COMMENT 'Planned YoY growth factor (0–1) used to derive target_sales.'
)
COMMENT 'Sales-targets fact at region × category × month grain. Thin wrapper over sample_sales_targets_monthly that adds a DATE key and category surrogate for joining.'
AS
SELECT
    t.region,
    t.category,
    SUBSTR(SHA2(t.category, 256), 1, 16)                    AS category_id,
    t.target_year,
    t.target_month,
    MAKE_DATE(t.target_year, t.target_month, 1)             AS target_date,
    t.target_sales,
    t.target_profit,
    t.target_margin_pct,
    t.growth_factor
FROM workspace.databrickspractice.sample_sales_targets_monthly t;


-- ── FLAT: Updated denormalized view (traverses snowflake) ────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_flat_superstore (
    row_id            COMMENT 'Unique line-item identifier (fact grain).',
    order_id          COMMENT 'Business order identifier. Multiple rows per order_id when an order has multiple products.',
    order_date        COMMENT 'Date the order was placed.',
    ship_date         COMMENT 'Date the order was shipped.',
    days_to_ship      COMMENT 'ship_date minus order_date in days.',
    order_year        COMMENT 'Year of order_date (convenience column).',
    order_quarter     COMMENT 'Year-quarter label of order_date (e.g. "2017-Q3").',
    order_month       COMMENT 'Year-month label of order_date (e.g. "2017-07").',
    customer_id       COMMENT 'Customer business key.',
    customer_name     COMMENT 'Full customer name.',
    segment           COMMENT 'Customer segment — Consumer, Corporate, Home Office.',
    product_id        COMMENT 'Product business key.',
    product_name      COMMENT 'Product display name.',
    category          COMMENT 'Top-level product category (resolved through snowflake: product→sub_category→category).',
    sub_category      COMMENT 'Second-level product category (resolved through snowflake: product→sub_category).',
    country           COMMENT 'Customer country.',
    region            COMMENT 'US region — East, West, Central, South.',
    state             COMMENT 'US state (full name).',
    city              COMMENT 'City within the state.',
    postal_code       COMMENT 'Postal / ZIP code.',
    manager_name      COMMENT 'Regional sales manager assigned to this region.',
    ship_mode         COMMENT 'Shipping method.',
    ship_mode_priority COMMENT 'Ordinal — 1=fastest (Same Day) to 4=slowest (Standard Class).',
    sales             COMMENT 'Gross sales in USD for this line-item.',
    quantity          COMMENT 'Units sold on this line-item.',
    discount          COMMENT 'Fractional discount (0–1).',
    profit            COMMENT 'Net profit in USD for this line-item (can be negative).',
    profit_margin     COMMENT 'Derived: profit / sales, NULL when sales = 0.',
    is_returned       COMMENT 'TRUE if the parent order_id appears in the returns fact.'
)
COMMENT 'Denormalized view over the hybrid schema. Output shape matches the pre-snowflake version; internally the category/sub-category labels are resolved via the snowflake dimensions so the physical model stays normalized.'
AS
SELECT
    f.row_id,
    f.order_id,
    f.order_date,
    f.ship_date,
    f.days_to_ship,
    YEAR(f.order_date)                                          AS order_year,
    CONCAT(YEAR(f.order_date), '-Q', QUARTER(f.order_date))     AS order_quarter,
    DATE_FORMAT(f.order_date, 'yyyy-MM')                        AS order_month,
    c.customer_id,
    c.customer_name,
    c.segment,
    p.product_id,
    p.product_name,
    cat.category,
    sc.sub_category,
    g.country,
    g.region,
    g.state,
    g.city,
    g.postal_code,
    rm.manager_name,
    f.ship_mode,
    sm.ship_mode_priority,
    f.sales,
    f.quantity,
    f.discount,
    f.profit,
    CASE WHEN f.sales = 0 THEN NULL ELSE f.profit / f.sales END AS profit_margin,
    f.is_returned
FROM workspace.databrickspractice.vw_smpl_fct_orders          f
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_customer        c   ON f.customer_id     = c.customer_id
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_product         p   ON f.product_id      = p.product_id
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_sub_category    sc  ON p.sub_category_id = sc.sub_category_id
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_category        cat ON sc.category_id    = cat.category_id
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_geography       g   ON f.geo_key         = g.geo_key
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_ship_mode       sm  ON f.ship_mode       = sm.ship_mode
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_region_manager  rm  ON f.region          = rm.region;
