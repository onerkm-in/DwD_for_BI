-- =============================================================================
-- Superstore Star-Schema Views (workspace.databrickspractice)
-- =============================================================================
-- Naming convention:
--   vw_smpl_dim_*   — dimension (1 row per business key)
--   vw_smpl_fct_*   — fact / transactional grain
--   vw_smpl_flat_*  — denormalized flatten for BI / Genie consumption
--
-- Source tables:
--   workspace.databrickspractice.sample_superstore         (9,994 rows)
--   workspace.databrickspractice.sample_superstore_people  (4 rows)
--   workspace.databrickspractice.sample_superstore_returns (296 rows)
-- =============================================================================


-- ── DIM: Customer ────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_customer (
    customer_id    COMMENT 'Business key assigned to each customer (e.g. "CG-12520"). Stable across the full order history.',
    customer_name  COMMENT 'Full display name of the customer.',
    segment        COMMENT 'Customer market segment. One of Consumer, Corporate, Home Office.'
)
COMMENT 'Customer dimension — one row per distinct Customer ID. Derived from sample_superstore with ANY_VALUE on name/segment (verified 1:1 customer_id → customer_name).'
AS
SELECT
    `Customer ID`                   AS customer_id,
    ANY_VALUE(`Customer Name`)      AS customer_name,
    ANY_VALUE(Segment)              AS segment
FROM workspace.databrickspractice.sample_superstore
GROUP BY `Customer ID`;


-- ── DIM: Product ─────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_product (
    product_id     COMMENT 'Business key assigned to each product SKU (e.g. "FUR-BO-10001798").',
    product_name   COMMENT 'Product display name. Where the same product_id has multiple names in the raw data (32 cases), the alphabetically-max value is chosen for determinism.',
    category       COMMENT 'Top-level product category. One of Furniture, Office Supplies, Technology.',
    sub_category   COMMENT 'Second-level product category within Category (e.g. Chairs, Tables, Phones).'
)
COMMENT 'Product dimension — one row per distinct Product ID. Category/Sub-Category are stable per product; product_name is deduped via MAX to resolve 32 name-drift cases.'
AS
SELECT
    `Product ID`                AS product_id,
    MAX(`Product Name`)         AS product_name,
    ANY_VALUE(Category)         AS category,
    ANY_VALUE(`Sub-Category`)   AS sub_category
FROM workspace.databrickspractice.sample_superstore
GROUP BY `Product ID`;


-- ── DIM: Geography ───────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_geography (
    geo_key        COMMENT 'Surrogate key (SHA-256 hash of Country|Region|State|City|Postal Code) uniquely identifying an address combination.',
    country        COMMENT 'Customer country (single value "United States" in this dataset).',
    region         COMMENT 'US region. One of East, West, Central, South.',
    state          COMMENT 'US state name (full name, e.g. "California").',
    city           COMMENT 'City name within the state.',
    postal_code    COMMENT 'ZIP / postal code as stored (string, may have leading zeros).'
)
COMMENT 'Geography dimension — one row per distinct (Country, Region, State, City, Postal Code) combination (632 rows). Surrogate key avoids ambiguity on postal codes that span multiple cities.'
AS
SELECT DISTINCT
    SHA2(CONCAT_WS('|', Country, Region, State, City, `Postal Code`), 256) AS geo_key,
    Country         AS country,
    Region          AS region,
    State           AS state,
    City            AS city,
    `Postal Code`   AS postal_code
FROM workspace.databrickspractice.sample_superstore;


-- ── DIM: Ship Mode ───────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_ship_mode (
    ship_mode             COMMENT 'Shipping method (Standard Class, Second Class, First Class, Same Day).',
    ship_mode_priority    COMMENT 'Ordinal priority: 1=Same Day (fastest) … 4=Standard Class (slowest). Useful for sorting.'
)
COMMENT 'Ship-mode dimension — 4 rows. Priority column added so reports can sort by delivery speed.'
AS
SELECT `Ship Mode` AS ship_mode,
       CASE `Ship Mode`
           WHEN 'Same Day'        THEN 1
           WHEN 'First Class'     THEN 2
           WHEN 'Second Class'    THEN 3
           WHEN 'Standard Class'  THEN 4
       END AS ship_mode_priority
FROM (SELECT DISTINCT `Ship Mode` FROM workspace.databrickspractice.sample_superstore);


-- ── DIM: Region Manager ──────────────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_region_manager (
    region        COMMENT 'US region (matches vw_smpl_dim_geography.region).',
    manager_name  COMMENT 'Name of the regional sales manager responsible for this region.'
)
COMMENT 'Region-to-manager dimension derived from sample_superstore_people (4 rows).'
AS
SELECT Region AS region,
       Person AS manager_name
FROM workspace.databrickspractice.sample_superstore_people;


-- ── DIM: Date ────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_dim_date (
    date_key      COMMENT 'Date (DATE type) — primary key of the dimension.',
    year          COMMENT 'Calendar year (e.g. 2017).',
    quarter       COMMENT 'Calendar quarter 1–4.',
    year_quarter  COMMENT 'Year-quarter label (e.g. "2017-Q3").',
    month         COMMENT 'Calendar month number 1–12.',
    month_name    COMMENT 'Month full name (e.g. "January").',
    year_month    COMMENT 'Year-month label (e.g. "2017-07") — useful for time-series sorting.',
    day           COMMENT 'Day-of-month 1–31.',
    day_of_week   COMMENT 'Day-of-week number (1=Sunday … 7=Saturday).',
    day_name      COMMENT 'Day-of-week full name (e.g. "Monday").',
    is_weekend    COMMENT 'Boolean — true for Saturday/Sunday.'
)
COMMENT 'Calendar date dimension spanning min(Order Date) .. max(Ship Date)+30d from sample_superstore. ~1,500 rows.'
AS
WITH bounds AS (
    SELECT DATE(DATE_TRUNC('DAY', MIN(`Order Date`)))                  AS start_date,
           DATE(DATE_ADD(DATE_TRUNC('DAY', MAX(`Ship Date`)), 30))     AS end_date
    FROM workspace.databrickspractice.sample_superstore
),
days AS (
    SELECT EXPLODE(SEQUENCE(start_date, end_date, INTERVAL 1 DAY)) AS d
    FROM bounds
)
SELECT
    d                                           AS date_key,
    YEAR(d)                                     AS year,
    QUARTER(d)                                  AS quarter,
    CONCAT(YEAR(d), '-Q', QUARTER(d))           AS year_quarter,
    MONTH(d)                                    AS month,
    DATE_FORMAT(d, 'MMMM')                      AS month_name,
    DATE_FORMAT(d, 'yyyy-MM')                   AS year_month,
    DAY(d)                                      AS day,
    DAYOFWEEK(d)                                AS day_of_week,
    DATE_FORMAT(d, 'EEEE')                      AS day_name,
    DAYOFWEEK(d) IN (1, 7)                      AS is_weekend
FROM days;


-- ── FACT: Orders (line-item grain) ───────────────────────────────────────────
CREATE OR REPLACE VIEW workspace.databrickspractice.vw_smpl_fct_orders (
    row_id           COMMENT 'Primary key of the fact — unique line within an order (1 row per product per order).',
    order_id         COMMENT 'Business order identifier (e.g. "CA-2016-152156"). One order can contain multiple line-items.',
    order_date       COMMENT 'Date when the order was placed. FK to vw_smpl_dim_date.date_key.',
    ship_date        COMMENT 'Date when the order shipped. FK to vw_smpl_dim_date.date_key.',
    days_to_ship     COMMENT 'Derived integer — ship_date minus order_date, expressed in days.',
    customer_id      COMMENT 'FK to vw_smpl_dim_customer.customer_id.',
    product_id       COMMENT 'FK to vw_smpl_dim_product.product_id.',
    geo_key          COMMENT 'FK to vw_smpl_dim_geography.geo_key.',
    region           COMMENT 'Region the order shipped to. FK to both vw_smpl_dim_geography.region and vw_smpl_dim_region_manager.region.',
    ship_mode        COMMENT 'FK to vw_smpl_dim_ship_mode.ship_mode.',
    sales            COMMENT 'Gross sales amount (USD) for this line-item (decimal).',
    quantity         COMMENT 'Units sold on this line-item.',
    discount         COMMENT 'Fractional discount applied (0–1). 0.20 means 20 %% off.',
    profit           COMMENT 'Net profit in USD for this line-item after cost and discount. Can be negative.',
    is_returned      COMMENT 'Boolean — TRUE when the parent order_id appears in sample_superstore_returns. Line-item grain inherits the order-level flag.'
)
COMMENT 'Order fact table at line-item grain. 9,994 rows. Joins to 6 dimensions via natural keys; surrogate geo_key avoids postal-code collisions.'
AS
SELECT
    s.`Row ID`                                                       AS row_id,
    s.`Order ID`                                                     AS order_id,
    DATE(s.`Order Date`)                                             AS order_date,
    DATE(s.`Ship Date`)                                              AS ship_date,
    DATEDIFF(DATE(s.`Ship Date`), DATE(s.`Order Date`))              AS days_to_ship,
    s.`Customer ID`                                                  AS customer_id,
    s.`Product ID`                                                   AS product_id,
    SHA2(CONCAT_WS('|', s.Country, s.Region, s.State, s.City, s.`Postal Code`), 256) AS geo_key,
    s.Region                                                         AS region,
    s.`Ship Mode`                                                    AS ship_mode,
    s.Sales                                                          AS sales,
    s.Quantity                                                       AS quantity,
    s.Discount                                                       AS discount,
    s.Profit                                                         AS profit,
    (r.`Order ID` IS NOT NULL)                                       AS is_returned
FROM workspace.databrickspractice.sample_superstore s
LEFT JOIN workspace.databrickspractice.sample_superstore_returns r
       ON s.`Order ID` = r.`Order ID`;


-- ── FLAT: Fully-joined Genie consumption view ────────────────────────────────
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
    category          COMMENT 'Top-level product category.',
    sub_category      COMMENT 'Second-level product category.',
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
    is_returned       COMMENT 'TRUE if the parent order_id appears in the returns table.'
)
COMMENT 'Denormalized star-schema output (fact + all dimensions). Intended grain = line-item. Use this for AI/BI Genie, dashboards and ad-hoc analysis when a single wide result is preferred.'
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
    p.category,
    p.sub_category,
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
FROM workspace.databrickspractice.vw_smpl_fct_orders       f
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_customer        c  ON f.customer_id = c.customer_id
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_product         p  ON f.product_id  = p.product_id
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_geography       g  ON f.geo_key     = g.geo_key
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_ship_mode       sm ON f.ship_mode   = sm.ship_mode
LEFT JOIN workspace.databrickspractice.vw_smpl_dim_region_manager  rm ON f.region      = rm.region;
