-- =============================================================================
-- Multi-Genie-Space Demo Views for SampleSuperStoreHSE
-- Target: workspace.databrickspractice
--
-- Purpose:
--   Provide three governed, business-friendly Unity Catalog surfaces that map
--   cleanly to three separate Genie spaces:
--     1. Sales Performance
--     2. Customer & Returns
--     3. Targets, Fulfillment & Synthetic HSE
--
-- The synthetic tables are deterministic and derived from Sample Superstore
-- dimensions/time grains. No external or real personal data is introduced.
-- =============================================================================

CREATE OR REPLACE TABLE workspace.databrickspractice.sample_customer_experience_monthly (
    region                 STRING COMMENT 'US region aligned to Sample Superstore region.',
    segment                STRING COMMENT 'Customer segment aligned to Sample Superstore segment.',
    experience_year        INT    COMMENT 'Calendar year of the synthetic customer-experience metric.',
    experience_month       INT    COMMENT 'Calendar month number 1-12.',
    experience_date        DATE   COMMENT 'First day of the month.',
    survey_responses       INT    COMMENT 'Synthetic survey response count for the slice.',
    complaint_count        INT    COMMENT 'Synthetic customer complaint count for the slice.',
    detractor_count        INT    COMMENT 'Synthetic detractor count, derived from complaints and survey volume.',
    promoter_count         INT    COMMENT 'Synthetic promoter count, derived from survey volume and deterministic hash.',
    nps_score              DOUBLE COMMENT 'Synthetic Net Promoter Score on -100 to +100 scale.',
    churn_risk_score       DOUBLE COMMENT 'Synthetic churn risk score on 0 to 1 scale.'
)
USING DELTA
COMMENT 'Synthetic customer-experience metrics by region x segment x month. Deterministic and parallel to Sample Superstore dimensions.';

INSERT OVERWRITE workspace.databrickspractice.sample_customer_experience_monthly
WITH actuals AS (
    SELECT
        region,
        segment,
        YEAR(order_date) AS yr,
        MONTH(order_date) AS mo,
        COUNT(DISTINCT order_id) AS orders,
        SUM(CASE WHEN is_returned THEN 1 ELSE 0 END) AS returned_lines,
        SUM(sales) AS sales,
        SUM(CASE WHEN profit < 0 THEN 1 ELSE 0 END) AS loss_lines
    FROM workspace.databrickspractice.vw_smpl_flat_superstore
    GROUP BY region, segment, YEAR(order_date), MONTH(order_date)
),
scored AS (
    SELECT
        region,
        segment,
        yr,
        mo,
        GREATEST(8, CAST(ROUND(orders * (0.18 + (ABS(HASH(region, segment, yr, mo)) % 28) / 100.0)) AS INT)) AS survey_responses,
        GREATEST(0, CAST(ROUND(returned_lines * 0.35 + loss_lines * 0.08 + (ABS(HASH(segment, region, mo)) % 4)) AS INT)) AS complaint_count,
        sales
    FROM actuals
)
SELECT
    region,
    segment,
    CAST(yr AS INT) AS experience_year,
    CAST(mo AS INT) AS experience_month,
    MAKE_DATE(yr, mo, 1) AS experience_date,
    survey_responses,
    complaint_count,
    LEAST(survey_responses, complaint_count + CAST(ABS(HASH(region, segment, yr)) % 5 AS INT)) AS detractor_count,
    LEAST(
        survey_responses,
        GREATEST(0, CAST(ROUND(survey_responses * (0.46 + (ABS(HASH(region, segment)) % 24) / 100.0)) AS INT) - complaint_count)
    ) AS promoter_count,
    ROUND(
        100.0 * (
            LEAST(survey_responses, GREATEST(0, CAST(ROUND(survey_responses * (0.46 + (ABS(HASH(region, segment)) % 24) / 100.0)) AS INT) - complaint_count))
            - LEAST(survey_responses, complaint_count + CAST(ABS(HASH(region, segment, yr)) % 5 AS INT))
        ) / survey_responses,
        2
    ) AS nps_score,
    ROUND(LEAST(1.0, GREATEST(0.0, complaint_count / survey_responses + CASE WHEN sales < 2500 THEN 0.08 ELSE 0.0 END)), 4) AS churn_risk_score
FROM scored;


CREATE OR REPLACE TABLE workspace.databrickspractice.sample_fulfillment_hse_monthly (
    region                 STRING COMMENT 'US region aligned to Sample Superstore region.',
    category               STRING COMMENT 'Top-level product category aligned to Sample Superstore category.',
    hse_year               INT    COMMENT 'Calendar year of the synthetic operations/HSE metric.',
    hse_month              INT    COMMENT 'Calendar month number 1-12.',
    hse_date               DATE   COMMENT 'First day of the month.',
    shipment_count         INT    COMMENT 'Distinct order count in the slice.',
    delayed_shipment_count INT    COMMENT 'Synthetic delayed shipment count, based on days_to_ship and deterministic hash.',
    near_miss_count        INT    COMMENT 'Synthetic near-miss count for operational risk analysis.',
    incident_count         INT    COMMENT 'Synthetic recordable incident count for HSE-style analysis.',
    on_time_rate           DOUBLE COMMENT 'Synthetic on-time shipment rate.',
    hse_risk_score         DOUBLE COMMENT 'Synthetic operational/HSE risk score on 0 to 100 scale.'
)
USING DELTA
COMMENT 'Synthetic fulfillment and HSE-style operational metrics by region x category x month. Deterministic and parallel to Sample Superstore dimensions.';

INSERT OVERWRITE workspace.databrickspractice.sample_fulfillment_hse_monthly
WITH actuals AS (
    SELECT
        region,
        category,
        YEAR(order_date) AS yr,
        MONTH(order_date) AS mo,
        COUNT(DISTINCT order_id) AS shipments,
        SUM(CASE WHEN days_to_ship > 5 THEN 1 ELSE 0 END) AS slow_lines,
        SUM(quantity) AS units,
        SUM(CASE WHEN is_returned THEN 1 ELSE 0 END) AS returned_lines
    FROM workspace.databrickspractice.vw_smpl_flat_superstore
    GROUP BY region, category, YEAR(order_date), MONTH(order_date)
),
scored AS (
    SELECT
        region,
        category,
        yr,
        mo,
        CAST(shipments AS INT) AS shipment_count,
        LEAST(CAST(shipments AS INT), CAST(ROUND(slow_lines * 0.30 + (ABS(HASH(region, category, yr, mo)) % 5)) AS INT)) AS delayed_shipment_count,
        CAST(ROUND(units * 0.003 + returned_lines * 0.04 + (ABS(HASH(category, mo)) % 3)) AS INT) AS near_miss_count,
        CAST(CASE WHEN ABS(HASH(region, category, yr, mo, 'incident')) % 100 < 9 THEN 1 ELSE 0 END AS INT) AS incident_count
    FROM actuals
)
SELECT
    region,
    category,
    CAST(yr AS INT) AS hse_year,
    CAST(mo AS INT) AS hse_month,
    MAKE_DATE(yr, mo, 1) AS hse_date,
    shipment_count,
    delayed_shipment_count,
    near_miss_count,
    incident_count,
    ROUND(1.0 - delayed_shipment_count / NULLIF(shipment_count, 0), 4) AS on_time_rate,
    ROUND(LEAST(100.0, delayed_shipment_count * 1.5 + near_miss_count * 4.0 + incident_count * 18.0), 2) AS hse_risk_score
FROM scored;


CREATE OR REPLACE VIEW workspace.databrickspractice.vw_genie_sales_performance (
    order_id COMMENT 'Business order identifier.',
    row_id COMMENT 'Unique line-item identifier.',
    order_date COMMENT 'Date when the order was placed.',
    order_year COMMENT 'Calendar year of order_date.',
    order_month COMMENT 'Year-month label, suitable for trend charts.',
    region COMMENT 'US sales region.',
    state COMMENT 'US state.',
    city COMMENT 'City.',
    segment COMMENT 'Customer segment.',
    customer_name COMMENT 'Customer display name.',
    category COMMENT 'Top-level product category.',
    sub_category COMMENT 'Product sub-category.',
    product_name COMMENT 'Product display name.',
    sales COMMENT 'Gross sales amount in USD.',
    profit COMMENT 'Net profit in USD.',
    quantity COMMENT 'Units sold.',
    discount COMMENT 'Discount fraction from 0 to 1.',
    profit_margin COMMENT 'Line-level profit divided by sales.',
    is_returned COMMENT 'True when the parent order was returned.'
)
COMMENT 'Genie-ready sales-performance surface at line-item grain. Use for sales, profit, margin, products, customers, region, and trend questions.'
AS
SELECT
    order_id,
    row_id,
    order_date,
    order_year,
    order_month,
    region,
    state,
    city,
    segment,
    customer_name,
    category,
    sub_category,
    product_name,
    sales,
    profit,
    quantity,
    discount,
    profit_margin,
    is_returned
FROM workspace.databrickspractice.vw_smpl_flat_superstore;


CREATE OR REPLACE VIEW workspace.databrickspractice.vw_genie_customer_returns (
    order_id COMMENT 'Business order identifier.',
    order_date COMMENT 'Date when the order was placed.',
    order_year COMMENT 'Calendar year of order_date.',
    order_month COMMENT 'Year-month label.',
    customer_id COMMENT 'Customer business key.',
    customer_name COMMENT 'Customer display name.',
    segment COMMENT 'Customer segment.',
    region COMMENT 'US sales region.',
    state COMMENT 'US state.',
    category COMMENT 'Top-level product category.',
    sales COMMENT 'Gross sales amount in USD.',
    profit COMMENT 'Net profit in USD.',
    is_returned COMMENT 'True when the parent order was returned.',
    survey_responses COMMENT 'Synthetic monthly survey responses for the region x segment.',
    complaint_count COMMENT 'Synthetic monthly customer complaint count.',
    detractor_count COMMENT 'Synthetic monthly detractor count.',
    promoter_count COMMENT 'Synthetic monthly promoter count.',
    nps_score COMMENT 'Synthetic monthly Net Promoter Score.',
    churn_risk_score COMMENT 'Synthetic monthly churn risk score from 0 to 1.'
)
COMMENT 'Genie-ready customer and returns surface. Joins Sample Superstore orders with deterministic synthetic customer-experience metrics.'
AS
SELECT
    f.order_id,
    f.order_date,
    f.order_year,
    f.order_month,
    f.customer_id,
    f.customer_name,
    f.segment,
    f.region,
    f.state,
    f.category,
    f.sales,
    f.profit,
    f.is_returned,
    cx.survey_responses,
    cx.complaint_count,
    cx.detractor_count,
    cx.promoter_count,
    cx.nps_score,
    cx.churn_risk_score
FROM workspace.databrickspractice.vw_smpl_flat_superstore f
LEFT JOIN workspace.databrickspractice.sample_customer_experience_monthly cx
       ON cx.region = f.region
      AND cx.segment = f.segment
      AND cx.experience_year = YEAR(f.order_date)
      AND cx.experience_month = MONTH(f.order_date);


CREATE OR REPLACE VIEW workspace.databrickspractice.vw_genie_targets_fulfillment_hse (
    metric_date COMMENT 'First day of the month.',
    metric_year COMMENT 'Calendar year.',
    metric_month COMMENT 'Calendar month number.',
    region COMMENT 'US sales region.',
    category COMMENT 'Top-level product category.',
    actual_sales COMMENT 'Actual monthly sales in USD.',
    actual_profit COMMENT 'Actual monthly profit in USD.',
    order_count COMMENT 'Distinct order count.',
    target_sales COMMENT 'Synthetic monthly sales target in USD.',
    target_profit COMMENT 'Synthetic monthly profit target in USD.',
    target_attainment COMMENT 'Actual sales divided by target sales.',
    shipment_count COMMENT 'Distinct shipment/order count.',
    delayed_shipment_count COMMENT 'Synthetic delayed shipment count.',
    near_miss_count COMMENT 'Synthetic operational near-miss count.',
    incident_count COMMENT 'Synthetic recordable incident count.',
    on_time_rate COMMENT 'Synthetic on-time shipment rate.',
    hse_risk_score COMMENT 'Synthetic operational/HSE risk score on 0 to 100 scale.'
)
COMMENT 'Genie-ready targets, fulfillment, and HSE-style operations surface at region x category x month grain.'
AS
WITH actuals AS (
    SELECT
        region,
        category,
        YEAR(order_date) AS metric_year,
        MONTH(order_date) AS metric_month,
        MAKE_DATE(YEAR(order_date), MONTH(order_date), 1) AS metric_date,
        SUM(sales) AS actual_sales,
        SUM(profit) AS actual_profit,
        COUNT(DISTINCT order_id) AS order_count
    FROM workspace.databrickspractice.vw_smpl_flat_superstore
    GROUP BY region, category, YEAR(order_date), MONTH(order_date)
)
SELECT
    a.metric_date,
    a.metric_year,
    a.metric_month,
    a.region,
    a.category,
    CAST(a.actual_sales AS DECIMAL(18,2)) AS actual_sales,
    CAST(a.actual_profit AS DECIMAL(18,2)) AS actual_profit,
    a.order_count,
    t.target_sales,
    t.target_profit,
    ROUND(a.actual_sales / NULLIF(t.target_sales, 0), 4) AS target_attainment,
    h.shipment_count,
    h.delayed_shipment_count,
    h.near_miss_count,
    h.incident_count,
    h.on_time_rate,
    h.hse_risk_score
FROM actuals a
LEFT JOIN workspace.databrickspractice.vw_smpl_fct_sales_targets t
       ON t.region = a.region
      AND t.category = a.category
      AND t.target_year = a.metric_year
      AND t.target_month = a.metric_month
LEFT JOIN workspace.databrickspractice.sample_fulfillment_hse_monthly h
       ON h.region = a.region
      AND h.category = a.category
      AND h.hse_year = a.metric_year
      AND h.hse_month = a.metric_month;
