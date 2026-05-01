# Sample Stage SQL

### Stage 1 — HEADLINE + KPI SNAPSHOT
```sql
WITH periodized AS (
  SELECT CASE WHEN year(order_date) = 2017 THEN 'current' ELSE 'prior' END AS period,
         sales, profit, quantity, discount
  FROM superstore_sales
  WHERE year(order_date) IN (2016, 2017)
)
SELECT period, ROUND(SUM(sales), 2) AS sales, ROUND(SUM(profit), 2) AS profit,
       ROUND(SUM(profit) / NULLIF(SUM(sales), 0), 4) AS profit_margin,
       COUNT(DISTINCT order_id) AS orders
FROM periodized
GROUP BY period
LIMIT 50;
```

### Stage 2 — TRENDS
```sql
SELECT year(order_date) AS order_year,
       month(order_date) AS order_month,
       ROUND(SUM(sales), 2) AS sales,
       ROUND(SUM(profit), 2) AS profit,
       COUNT(DISTINCT order_id) AS orders
FROM superstore_sales
WHERE year(order_date) IN (2016, 2017)
GROUP BY year(order_date), month(order_date)
ORDER BY order_year, order_month
LIMIT 50;
```

### Stage 3 — REGIONAL BREAKDOWN
```sql
SELECT region,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END), 2) AS current_sales,
       ROUND(SUM(CASE WHEN year(order_date) = 2016 THEN sales ELSE 0 END), 2) AS prior_sales,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END), 2) AS current_profit,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END) /
             NULLIF(SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END), 0), 4) AS current_margin
FROM superstore_sales
WHERE year(order_date) IN (2016, 2017)
GROUP BY region
ORDER BY current_profit ASC
LIMIT 50;
```

### Stage 4 — CATEGORY MIX
```sql
SELECT category, sub_category,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END), 2) AS current_sales,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END), 2) AS current_profit,
       ROUND(AVG(CASE WHEN year(order_date) = 2017 THEN discount END), 4) AS avg_discount,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END) /
             NULLIF(SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END), 0), 4) AS profit_margin
FROM superstore_sales
WHERE year(order_date) IN (2016, 2017)
GROUP BY category, sub_category
ORDER BY current_profit ASC
LIMIT 50;
```

### Stage 5 — OPPORTUNITIES
```sql
WITH by_segment AS (
  SELECT segment, category, SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END) AS current_sales,
         SUM(CASE WHEN year(order_date) = 2016 THEN sales ELSE 0 END) AS prior_sales,
         SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END) AS current_profit
  FROM superstore_sales
  WHERE year(order_date) IN (2016, 2017)
  GROUP BY segment, category
)
SELECT segment, category, ROUND(current_sales, 2) AS current_sales, ROUND(current_profit, 2) AS current_profit,
       ROUND((current_sales - prior_sales) / NULLIF(prior_sales, 0), 4) AS sales_growth
FROM by_segment
WHERE current_profit > 0
ORDER BY sales_growth DESC, current_profit DESC
LIMIT 50;
```

### Stage 6 — RISKS
```sql
SELECT region, category, sub_category,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END), 2) AS sales,
       ROUND(SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END), 2) AS profit,
       ROUND(AVG(CASE WHEN year(order_date) = 2017 THEN discount END), 4) AS avg_discount,
       ROUND(AVG(CASE WHEN year(order_date) = 2017 THEN CAST(is_returned AS INT) END), 4) AS return_rate
FROM superstore_sales
WHERE year(order_date) IN (2016, 2017)
GROUP BY region, category, sub_category
HAVING SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END) < 0
   OR AVG(CASE WHEN year(order_date) = 2017 THEN discount END) > 0.25
   OR AVG(CASE WHEN year(order_date) = 2017 THEN CAST(is_returned AS INT) END) > 0.08
ORDER BY profit ASC, avg_discount DESC
LIMIT 50;
```

### Stage 7 — RECOMMENDED ACTIONS
```sql
WITH score AS (
  SELECT region, category, SUM(CASE WHEN year(order_date) = 2017 THEN sales ELSE 0 END) AS sales,
         SUM(CASE WHEN year(order_date) = 2017 THEN profit ELSE 0 END) AS profit,
         AVG(CASE WHEN year(order_date) = 2017 THEN discount END) AS discount
  FROM superstore_sales
  WHERE year(order_date) IN (2016, 2017)
  GROUP BY region, category
)
SELECT region, category, ROUND(sales, 2) AS sales, ROUND(profit, 2) AS profit,
       CASE WHEN profit < 0 THEN 'Reduce discounting and review price floors'
            WHEN discount > 0.20 THEN 'Audit promotion approvals'
            ELSE 'Scale profitable demand' END AS recommended_action
FROM score
ORDER BY profit ASC, discount DESC
LIMIT 50;
```
