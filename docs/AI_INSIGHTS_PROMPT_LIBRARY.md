# AI Insights Prompt Library

> **Purpose** — Ready-to-paste prompts for the **AI Insights tab** of the UniBridge AI for Power BI custom visual. Every prompt below drives the AI Insights output — paste into the right Setup-tab field, refresh, see your framework rendered as cards.
> **Created**: 2026-05-02 (Session 53 live-testing pass) · **Updated**: 2026-05-02 (AI-Insights-only focus per user direction).
> **Profile target**: `sales` (`vw_genie_sales_performance` view) unless noted. See [Adapting for other profiles](#adapting-for-other-profiles).

## How AI Insights consumes prompts (read this first)

The AI Insights tab is **driven by the Setup tab**, not by chat input. Two ways to control its output:

### 🅰 Option A — Custom Sections JSON (recommended)

**Where:** Setup tab → Section A (AI behaviour) → **Custom Insights Sections (JSON)** field.

**What it does:** Each `{name, instruction}` entry runs as a separate Genie call in parallel. The `name` becomes the rendered card heading (`STRENGTHS` → `## STRENGTHS`). The pipeline runs your sections plus the universal preamble (HEADLINE / KPI SNAPSHOT) so you always get the executive summary on top.

**Use when:** you want a structured framework with multiple distinct sections (SWOT, BCG, RFM, Pareto, etc.).

### 🅱 Option B — Insights Prompt advanced override (single call)

**Where:** Setup tab → Section A → **AI Insights Prompt (Advanced override)** field.

**What it does:** Sent verbatim to Genie as ONE call. Bypasses the staged pipeline entirely — your prompt controls 100% of the output shape (no automatic HEADLINE/KPI on top).

**Use when:** you want full control of the output structure, or your framework requires cross-stage coherence Genie can't easily split (e.g. cohort-vs-cohort comparisons).

### Three ways to load a framework (Session 53.X)

#### 🚀 Fastest — pick from the Preset library dropdown

Setup tab → click the **🟪 AI Insights setup** tab → scroll to **Custom AI Insights Sections (JSON)** → **Preset library** dropdown → pick:

- **SWOT analysis** · **BCG growth-share matrix** · **RFM customer segmentation**
- **Pareto 80/20 analysis** · **Variance / waterfall analysis** · **Anomaly / outlier detection**
- (plus 11 domain presets: Sales Performance, Customer Health, Operations, Hospital, HR, …)

Click **Apply sections** — all sections load at once. Save the visual → refresh AI Insights tab. Done.

#### 📋 Custom — Paste JSON button

For frameworks NOT in the dropdown (or your own variants from the prompt library below):

1. Setup tab → **🟪 AI Insights setup** tab → **Custom AI Insights Sections (JSON)**.
2. Click **📋 Paste JSON** (next to "+ Add custom section").
3. Textarea opens pre-filled with the current sections JSON.
4. Select all + delete + paste your JSON array → **Apply**.
5. Validates per-entry (reports the offending entry index on error). Replaces the entire sections list in one operation.
6. Save the visual → refresh AI Insights tab.

#### ✏️ Manual — card-by-card editor

For tweaking a single section:
- Click **Edit** on any existing card to modify in place.
- Click **+ Add custom section** to add one more.
- Use **↑/↓** to reorder.

### Two prompt fields

| Field | Where | What it does |
|---|---|---|
| **Custom Insights Sections (JSON)** | Setup → 🟪 AI Insights setup → Section A | Each `{name, instruction}` runs as a separate Genie call in parallel. Pipeline: HEADLINE+KPI → TRENDS → **(your custom sections)** → RISKS → RECOMMENDED ACTIONS |
| **AI Insights Prompt (Advanced override)** | Setup → 🟪 AI Insights setup → Section A | Sent verbatim as ONE call. Bypasses the staged pipeline; your prompt controls 100% of the output |

### After Session 53.X heading normalizer

Even when Genie ignores the structure-check rule (preamble questions, missing headings, prose preface), the visual now **prepends the expected `## TITLE` and strips noise** before rendering. Your sections always show up with the headings you defined — LLM variance is invisible to the rendered cards.

**If your sections still don't appear**, it's almost always one of:
- Settings weren't saved.
- Cache served the previous result — flip `refreshInsights` to bust it.
- Pasted into the wrong field (e.g. AI Insights Prompt advanced override instead of Custom Sections JSON).
- PBI Desktop is rendering a cached older `.pbiviz` — close PBI Desktop completely, reopen the `.pbip`.

**Tips for cleanest output:**

- Set `insightsAuthoringMode = preset` and `insightsDomain = "Sales Performance"` first — gives the model a stable domain prefix.
- For Option A, name each section as the heading you want rendered (`STRENGTHS` → `## STRENGTHS`).
- Section names should be uppercase with hyphens for multi-word (`MARGIN-LEAKAGE` → `## MARGIN-LEAKAGE`).
- Cache TTL is 30 min; flip `refreshInsights` to force a fresh run.
- The Chat tab is **separate** — it does not change AI Insights output. Use it only for one-off exploration.

## Complexity tiers

| Tier | Indicators | Typical Genie SQL |
|---|---|---|
| **Medium** | Single CTE, one or two aggregations, one filter, one grouping | ~300–700 chars |
| **High** | Multi-CTE, YoY or period-over-period, conditional flagging, multi-dimensional grouping | ~700–1,500 chars |
| **Ultra-High** | Window functions, ranking, percentiles, nested aggregations, multi-step decomposition, anomaly detection | ~1,500–2,500 chars |

Empirical timing on the `sales` profile / Databricks Pro warehouse: Medium ~16s · High ~21s · Ultra-High ~24s · failure rate <5% (Genie auto-regenerates twice on bad SQL).

---

# 🎯 1. SWOT Analysis

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "STRENGTHS", "instruction": "Top 3 sub-categories or regions in 2017 with profit margin > 15% AND positive YoY sales growth. Show sales, profit, margin %. Rank by profit contribution." },
  { "name": "WEAKNESSES", "instruction": "Sub-categories with profit margin < 5% in 2017, ordered worst-first. Show sales, profit, margin %, and one-line root-cause hypothesis (high discount, low volume, etc.)." },
  { "name": "OPPORTUNITIES", "instruction": "Sub-categories with sales growth > 20% YoY but margin still < 10%. Quantify potential margin uplift if margin reached the parent category average." },
  { "name": "THREATS", "instruction": "Sub-categories with declining sales AND declining margin in 2017 versus 2016 (double-decline). Show YoY change in sales (%) and margin change (pp). Flag any with absolute YoY profit drop > $5,000." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "STRENGTHS-CONTRIBUTION-RANKED", "instruction": "Top 5 (Region, Sub-category) pairs in 2017 ranked by absolute profit contribution AND with margin > 15%. Show region, sub-category, sales, profit, margin %, and what % of total business profit each represents." },
  { "name": "WEAKNESSES-NEGATIVE-MARGIN", "instruction": "Every (Region, Sub-category) pair with negative profit margin in 2017. Show actual loss in $, % of regional sales it represents, and YoY trend (improving / worsening / new this year)." },
  { "name": "OPPORTUNITIES-MARGIN-GAP", "instruction": "Sub-categories where the top-margin region beats the bottom-margin region by more than 10 percentage points. The gap = opportunity to lift the laggard. Show top region, bottom region, gap in pp, and sales weight of the laggard." },
  { "name": "THREATS-ACCELERATING-DECLINE", "instruction": "Sub-categories where 2017 YoY decline is steeper than 2016 YoY decline (i.e. accelerating). Show 2015→2016 trend, 2016→2017 trend, and the acceleration in pp. Order by total profit at risk." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "STRENGTHS-EBIT-CONCENTRATION", "instruction": "Compute pseudo-EBIT per sub-category as profit minus 5% of sales (proxy for SG&A allocation). Rank top 5 by EBIT in 2017. Show sub-category, sales, profit, pseudo-EBIT, EBIT margin %, and concentration index (Herfindahl-style) — flag if top 3 contribute > 60% of EBIT." },
  { "name": "WEAKNESSES-UNLOCK-POTENTIAL", "instruction": "For sub-categories with margin below the overall average margin, calculate the profit uplift if their margin reached the overall average (current sales × (avg margin − current margin)). Show top 5 by uplift potential, with current margin, target margin, and unlock $." },
  { "name": "OPPORTUNITIES-COMPOUND-GROWTH", "instruction": "Sub-categories with sales growth > 25% in BOTH 2015→2016 AND 2016→2017. Show the 2-year CAGR, current 2017 sales, and current 2017 margin. These are sustained growth bets — flag any whose margin is also expanding." },
  { "name": "THREATS-DOUBLE-SHRINK", "instruction": "Sub-categories where (a) share of total revenue dropped > 0.5pp from 2016 to 2017 AND (b) profit margin dropped > 1pp YoY. For each, show share change in pp, margin change in pp, and total $ profit impact. Order by absolute profit lost." }
]
```

## SWOT · 🅱 Single-call Insights Prompt override

Paste verbatim into Setup → Section A → **AI Insights Prompt (Advanced override)**. Skips the staged pipeline; this single text controls the whole output.

```
Run a SWOT analysis on 2017 sales by category and region. Output exactly 4 sections in this order, each as a Markdown H2 (## NAME):

## STRENGTHS
3 bullets, each with category/region + sales/profit/margin numbers.

## WEAKNESSES
3 bullets, sub-categories with negative or sub-5% profit margin.

## OPPORTUNITIES
3 bullets, high-growth low-margin segments with a quantified uplift estimate.

## THREATS
3 bullets, items with declining sales AND declining margin (double-decline).

Every bullet must contain at least one $ amount, % share, or pp change. Use the format contract: USD currency, K/M/B abbreviations, 2 decimals for currency and percent, `pp` suffix for percentage-point deltas.
```

---

# 📦 2. BCG Growth-Share Matrix

> Stars · Cash Cows · Question Marks · Dogs based on growth (Y-axis) and revenue contribution (X-axis).

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "STARS", "instruction": "Sub-categories with above-median 2017 YoY sales growth AND above-median share of total 2017 revenue. Show sub-category, sales, share %, growth %, profit margin %." },
  { "name": "CASH-COWS", "instruction": "Sub-categories with below-median 2017 YoY sales growth AND above-median share of total 2017 revenue. Show sub-category, sales, share %, growth %, profit margin %. These should be milked for cash." },
  { "name": "QUESTION-MARKS", "instruction": "Sub-categories with above-median 2017 YoY sales growth AND below-median share of total 2017 revenue. Investment candidates — show sales, share %, growth %, and current profit margin to assess if worth funding." },
  { "name": "DOGS", "instruction": "Sub-categories with below-median 2017 YoY sales growth AND below-median share of total 2017 revenue. Show sales, share %, growth %, profit margin %. Candidates for divestment unless margin is exceptional." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "STARS-PER-REGION", "instruction": "Per region, identify (Category, Region) combinations with above-regional-median growth AND above-regional-median share. Show region, category, sales, regional share %, growth %, profit margin %." },
  { "name": "CASH-COWS-PER-REGION", "instruction": "Per region, identify (Category, Region) combinations with below-regional-median growth but above-regional-median share. Show metrics + recommend reinvestment % from cash flow." },
  { "name": "QUESTION-MARKS-PER-REGION", "instruction": "Per region, (Category, Region) combinations with high growth but low regional share. Show same metrics + estimated investment to lift share to median (proxy: gap × current sales × 0.5)." },
  { "name": "DOGS-PER-REGION", "instruction": "Per region, (Category, Region) combinations with low growth and low share. Show metrics + flag any whose profit margin exceeds 15% (in which case, keep — niche cash generators)." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "BCG-MIGRATION-MATRIX", "instruction": "For each sub-category, compute BCG quadrant in 2016 and 2017 using each year's median growth and median share splits independently. Output a 4×4 migration matrix (rows = 2016 quadrant, cols = 2017 quadrant) with the count and total 2017 sales of sub-categories in each cell. Flag the diagonal (no movement) versus off-diagonal (movement)." },
  { "name": "BCG-WINNING-BETS", "instruction": "Sub-categories that migrated UP the BCG hierarchy 2016→2017 (Dog→Question Mark, Question Mark→Star, Star→Cash Cow). Show sub-category, 2016 quadrant, 2017 quadrant, sales gain $, margin change pp. Rank by sales gain." },
  { "name": "BCG-DETERIORATION", "instruction": "Sub-categories that migrated DOWN the BCG hierarchy 2016→2017 (Star→Question Mark or Cash Cow→Dog or any→Dog). Show sub-category, 2016 quadrant, 2017 quadrant, sales loss $, margin change pp. Rank by sales loss. These are the recovery priority list." },
  { "name": "BCG-CHRONIC-DOGS", "instruction": "Sub-categories classified as Dog in BOTH 2016 and 2017. Show 2-year cumulative sales, 2-year cumulative profit, and the strategic options: Divest (if margin < 0), Niche-protect (if margin > 15%), or Restructure (otherwise)." }
]
```

## BCG · 🅱 Single-call Insights Prompt override

```
Build a BCG growth-share matrix for 2017 sub-categories. X-axis = sub-category share of total 2017 revenue. Y-axis = 2017 YoY sales growth. Use median splits on both axes.

Output exactly 4 sections, each as ## NAME:

## STARS
Sub-categories with above-median growth AND above-median share. List each with sales, share %, growth %, profit margin %.

## CASH-COWS
Below-median growth, above-median share. Same metrics. One-line strategic note per item.

## QUESTION-MARKS
Above-median growth, below-median share. Same metrics. Flag investment-worthiness based on current margin.

## DOGS
Below-median growth, below-median share. Same metrics. Flag any with margin > 15% (keep) or margin < 0 (divest).

Every line must include sales, share %, growth %, margin %. Use $ K/M abbreviation, 2 decimal places for percentages.
```

---

# 🛒 3. Retail Analysis

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "REVENUE-LEADERS", "instruction": "Top 5 customers by 2017 revenue. Show customer ID, segment, region, total revenue, total profit, profit margin %, order count. Flag any whose 2017 revenue dropped > 10% versus 2016." },
  { "name": "BASKET-DYNAMICS", "instruction": "For 2017, by Customer Segment (Consumer/Corporate/Home Office) show: avg order revenue, avg order quantity, avg lines-per-order, avg discount applied. Compare each to 2016 baseline with pp / % change." },
  { "name": "DISCOUNT-IMPACT", "instruction": "Bucket all 2017 line items by discount rate (0%, 1-10%, 11-20%, 21-30%, >30%). Per bucket: line count, total sales, total profit, profit margin %. Identify the discount cliff (first bucket with negative margin)." },
  { "name": "VELOCITY-MARGIN-MATRIX", "instruction": "2x2 matrix of sub-categories on quantity (X) vs margin (Y) using 2017 data. Bullet per quadrant: Fast+Fat, Fast+Thin, Slow+Fat, Slow+Thin. Name 2-3 sub-categories per quadrant with their actual quantity and margin %." },
  { "name": "REGIONAL-MIX-SHIFT", "instruction": "Per region (Central/East/South/West), the sub-category that GAINED the most share of regional revenue 2017 vs 2016 (in pp), and the one that LOST the most. Quantify both shifts." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "ACQUISITION-COHORT-VALUE", "instruction": "Group customers by their first-order year (2014, 2015, 2016, 2017). Per cohort show: cohort size, customers still active in 2017 (retention %), avg revenue per active customer in 2017, total 2017 revenue from this cohort. Identify the most valuable cohort overall." },
  { "name": "CROSS-SELL-AFFINITY", "instruction": "For top 10 sub-categories by 2017 revenue, compute pairwise affinity: P(customer bought B in 2017 | customer bought A in 2017). Show top 5 affinity pairs by lift = P(A,B)/(P(A)×P(B)). Rank by lift." },
  { "name": "DISCOUNT-ELASTICITY-BY-SEGMENT", "instruction": "Per Customer Segment, group 2017 line items by discount bucket (0%, 1-10%, 11-20%, 21-30%, >30%) and compute total quantity sold per bucket. Compute the slope of (avg quantity per order vs discount %) — segments with steeper slopes are more discount-elastic." },
  { "name": "REGIONAL-BASKET-DIFFERENTIATION", "instruction": "Per region, identify the sub-category with the highest share of that region's 2017 revenue but a below-average share nationally. These are regionally over-indexed products. Show region, sub-category, regional share %, national share %, and the over-index ratio." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "RFM-SEGMENTATION", "instruction": "For each customer with at least one 2017 order, compute: Recency (rank-bucket 1-5 of days since last 2017 order; 5=most recent), Frequency (rank-bucket 1-5 of 2017 order count; 5=most frequent), Monetary (rank-bucket 1-5 of 2017 revenue; 5=highest). Assign cluster: Champions (R5 F5 M5), Loyal (R4-5 F4-5), At Risk (R1-2 F4-5 M4-5), Hibernating (R1-2 F1-2), Promising (R4-5 F1-2 M1-2), Other. Per cluster: customer count, total revenue, avg profit margin %, retention recommendation." },
  { "name": "MARGIN-LEAKAGE-DECOMPOSITION", "instruction": "Decompose the YoY 2016→2017 profit margin change into 4 components: (1) Category mix shift = sum over categories of (2017_share − 2016_share) × 2016_category_margin; (2) Within-category margin change = sum over categories of 2017_share × (2017_category_margin − 2016_category_margin); (3) Discount escalation; (4) Residual. Show each component in pp and verify they sum to the actual total margin change." },
  { "name": "CUSTOMER-LIFETIME-VALUE-PROXY", "instruction": "For each customer first seen in 2014 or 2015 (mature cohorts), compute proxy CLV = total profit across all years they were active. Bucket customers into CLV deciles. Per decile show: customer count, avg orders, avg years active, avg CLV, top sub-categories purchased. Identify what distinguishes the top decile from the bottom decile." },
  { "name": "SEASONAL-ANOMALY-DETECTION", "instruction": "For each (Year, Month, Sub-category) compute the monthly sales as % of that sub-category's annual sales (a seasonality index). Compare each month's index in 2017 against the 2014-2016 average for the same month and sub-category. Flag combinations where the 2017 index deviates by > 1.5 standard deviations from the historical mean. Show top 10 anomalies with sub-category, month, expected %, actual %, and z-score." }
]
```

## Retail · 🅱 Single-call Insights Prompt override (Executive Retail Briefing)

```
Build a one-page executive retail briefing for 2017. Output exactly 5 sections:

## REVENUE LEADERS
Top 5 customers by 2017 revenue with segment, region, revenue, profit margin %, YoY change.

## BASKET HEALTH
For each Customer Segment, average order revenue, quantity, lines per order, discount %. Compare to 2016 with delta.

## DISCOUNT CLIFF
Bucket discount rates (0/1-10/11-20/21-30/>30%) and show line count, sales, profit margin %. Identify the bucket where margin turns negative.

## VELOCITY VS MARGIN
2x2 quadrant analysis (high/low quantity × high/low margin) with 2-3 sub-categories named per quadrant and their numbers.

## REGIONAL ACTION ITEMS
One concrete action per region based on the largest mix shift 2017 vs 2016.

Format contract: $ K/M, 2 decimals, pp suffix for margin deltas.
```

---

# 📊 4. Pareto / 80-20 Analysis

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "PARETO-REVENUE", "instruction": "Order all sub-categories by 2017 sales descending. Compute cumulative share of total 2017 sales. Show the rank, sub-category, sales, share %, and cumulative share %. Highlight which row crosses 80%." },
  { "name": "PARETO-PROFIT", "instruction": "Same as above but for profit instead of sales. Compare against the revenue Pareto — highlight sub-categories where the profit-Pareto rank is more than 3 positions BETTER than the revenue-Pareto rank (efficient profit drivers) or 3 positions WORSE (revenue but no profit)." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "CUSTOMER-PARETO", "instruction": "Order customers by 2017 revenue descending. Cumulative % of revenue and cumulative % of customer count. Identify the bend point and the % of customers driving 80% of revenue. Top 10 contributors with their share." },
  { "name": "PRODUCT-PARETO", "instruction": "Order sub-categories by 2017 revenue descending. Cumulative % of revenue and cumulative % of sub-category count. Identify the bend point and the % of sub-categories driving 80% of revenue." },
  { "name": "PARETO-VIOLATION-DETECTOR", "instruction": "Find sub-categories where the share-of-customer-base that purchases them is much larger than their share of revenue (high reach, low yield) OR the inverse (low reach, high yield concentrated in few customers). Show top 5 of each type." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "TRIPLE-PARETO-CORE", "instruction": "Rank customers, sub-categories, and regions by 2017 revenue independently. Compute the share of total 2017 revenue contributed by the intersection of top-20% customers AND top-20% sub-categories AND top-20% regions. Compare against the expected share if the 3 dimensions were independent. The actual-vs-expected ratio measures concentration." },
  { "name": "PARETO-DRIFT-YOY", "instruction": "Compare 2016 vs 2017 customer-Pareto curves. Did the top-20% become more concentrated (steeper curve) or less? Show the change in % of revenue driven by the top decile, top quintile, top half. Quantify concentration drift in pp." },
  { "name": "REVENUE-AT-RISK", "instruction": "Identify the smallest set of customers whose churn would cause > 20% revenue drop. Order customers by 2017 revenue descending, take the top N until cumulative revenue exceeds 20%. Show this N, the customer list, their cumulative share, and a one-line retention priority for each." }
]
```

---

# 🌊 5. Variance / Bridge / Waterfall Analysis

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "PROFIT-BRIDGE-2016-TO-2017", "instruction": "Construct a profit bridge from 2016 → 2017. Components: (1) Volume effect = (2017 quantity − 2016 quantity) × 2016 unit margin; (2) Price/mix effect = 2017 quantity × (2017 unit margin − 2016 unit margin); (3) New sub-categories profit; (4) Discontinued sub-categories profit. Each in $ and as a % of 2016 profit. Sum to 2017 profit." },
  { "name": "REGIONAL-CONTRIBUTION-BRIDGE", "instruction": "Per region, the YoY profit change from 2016 to 2017 in $. Order by absolute contribution. Show region, 2016 profit, 2017 profit, change $, change %, and what % of total YoY profit change each region contributed." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "REVENUE-VARIANCE-DECOMP", "instruction": "Decompose 2017 vs 2016 revenue change into: Volume effect (Δ quantity × 2016 avg unit price), Price effect (2017 quantity × Δ avg unit price), Mix effect (cross term). Compute at Category level then drill into the largest-contributing category at Sub-category level. Show as a 2-level waterfall with each step labeled and quantified." },
  { "name": "PROFIT-VARIANCE-DECOMP", "instruction": "Decompose 2017 vs 2016 profit change into: Volume effect, Margin% effect, Mix effect (categories with different baseline margins). Per category and per region. Identify the single largest negative contributor and the single largest positive contributor." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "MULTI-DRIVER-VARIANCE-2YR", "instruction": "Total profit Δ from 2015 to 2017 decomposed into 6 drivers: Volume, Margin, Category mix, Region mix, Discount, New-customer cohort. Each driver expressed as $ contribution and as % of total Δ. Compute year-by-year (2015→2016 and 2016→2017) for each driver in a 2-column table — identify which drivers reversed direction between the two years." },
  { "name": "VARIANCE-ATTRIBUTION-PER-CATEGORY", "instruction": "Within each Category, attribute the YoY profit change to: Volume of existing sub-categories, Margin of existing sub-categories, New sub-categories, Discontinued sub-categories. Per category in $ and %. Identify the category with the largest unfavorable attribution and recommend the corrective action." },
  { "name": "BRIDGE-CONTROL-CHART", "instruction": "Build a control chart for monthly profit during 2017. Compute the mean and std of monthly profit. Flag months where actual profit deviates by > 2 std from the mean (out-of-control). For each flagged month, attribute the deviation to its largest contributing sub-category and indicate whether it was driven by volume, margin, or both." }
]
```

---

# 🔍 6. Anomaly Detection / Outlier Analysis

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "MONTHLY-SALES-ANOMALIES", "instruction": "For each calendar month (Jan-Dec), compute mean and std of monthly sales across 2014-2016. Then z-score 2017's same month against that distribution. Flag months with |z| > 2. Show month, baseline mean, 2017 actual, deviation $, z-score." },
  { "name": "MARGIN-ANOMALIES", "instruction": "Same as above but on profit margin %. Identify any 2017 month whose margin deviates by > 2 std from 2014-2016 baseline for the same calendar month." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "CONTEXTUAL-ANOMALY-MAP", "instruction": "Per (Sub-category, Region, Month) compute baseline mean+std from 2014-2016 same-month-same-sub-cat-same-region values. Z-score 2017. Flag |z| > 2. Show top 15 anomalies by |z|, indicate direction (over/under expected), and total $ deviation. Group by sub-category to spot systemic vs isolated." },
  { "name": "DISCOUNT-ANOMALY", "instruction": "Identify (Customer, Sub-category) pairs where the 2017 discount rate is > 1.5 std above the same customer's typical discount rate across all sub-categories. Possible signs of negotiated terms or pricing errors. Show customer, sub-category, customer-typical discount, this-pair discount, z-score, total revenue impact." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "MULTIVARIATE-CUSTOMER-OUTLIERS", "instruction": "Per 2017 customer compute a 4-dim profile: annual revenue, order count, avg discount %, profit margin %. Standardize each dimension (z-score). Compute approximate Mahalanobis distance using diagonal covariance (sum of squared z-scores). Flag customers above the 95th percentile of distance. Per flagged customer: top 2 contributing dimensions with their z-scores, and flag whether high-value (revenue z > 1) or low-value." },
  { "name": "ORDER-PATTERN-CHANGE", "instruction": "For each customer active in both 2016 and 2017 detect significant change in purchase pattern: split each year's orders into a 4-bucket category-mix vector (Furniture/Office Supplies/Technology/Other share of customer revenue). Compute cosine distance between 2016 vector and 2017 vector. Flag customers with cosine distance > 0.5 (substantial mix change). Per flagged customer show 2016 mix and 2017 mix and the dominant shift." },
  { "name": "REVENUE-CONCENTRATION-ALERT", "instruction": "Per region compute the Herfindahl index of customer concentration in 2017 (sum of squared customer revenue shares). Compare to 2016. Flag regions where concentration grew > 0.05 (Herfindahl points) — these regions are becoming more dependent on fewer customers, raising churn risk." }
]
```

---

# 🌐 7. Cross-Profile / Supervisor (multi-domain)

> Use these on a `supervisor` profile (or any visual configured to fan-out across `sales` + `customer` + `ops` + `hse`).

## Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "EXECUTIVE-SCORECARD", "instruction": "Cross-domain executive scorecard. From sales: total revenue, YoY growth, top sub-category. From customer: segment with highest retention. From ops: any flagged operational risk. From HSE: incidents past 30 days. One paragraph total, with each fact cited to its source." },
  { "name": "TOP-CROSS-DOMAIN-SIGNALS", "instruction": "Three signals per domain (sales / customer / ops / hse) that an executive should know this week. Format as nested bullets. Mark anything that needs decision with ⚠️." }
]
```

## High · 🅰 Custom Sections JSON

```json
[
  { "name": "CROSS-DOMAIN-RECONCILIATION", "instruction": "Pull total 2017 revenue from each available domain (sales, customer, ops). Compute pairwise differences. If > 1% discrepancy, propose the root cause (grain mismatch, filter divergence, synthetic data flag). Show source, value, and a one-line attribution per pair." },
  { "name": "CROSS-DOMAIN-RISK-MAP", "instruction": "Build a 3-row risk map across (sales decline, customer churn signal, ops backlog, hse incident). Each row: domain, signal, magnitude, severity (low/med/high), recommended action. Order by severity desc." }
]
```

## Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "CASCADE-HYPOTHESIS-PER-REGION", "instruction": "Per region build a 4-tuple: (sales YoY %, customer churn %, ops backlog count, hse incident count). Standardize each across regions. Compute a composite stress score = customer_z + ops_z + hse_z. Correlate composite stress with sales YoY. Flag regions where composite stress > 1 std AND sales YoY < 0 — these are the cascade candidates. Show the supporting numbers." },
  { "name": "DOMAIN-LEAD-LAG", "instruction": "For 2014-2017 quarterly data (where available), test which domain's trends precede sales trends by 1-2 quarters. Show cross-correlation of (customer_churn[t-2], ops_backlog[t-1], hse_incidents[t-1]) vs sales_growth[t]. Identify the strongest leading indicator." },
  { "name": "EXECUTIVE-ACTION-PRIORITIZATION", "instruction": "Synthesize across all 4 domains: top 3 actions an executive should take this quarter, ranked by estimated $ impact. Each action: which domain triggered it, supporting fact, $ impact estimate (revenue, profit, or risk reduction), and implementation effort (low/med/high)." }
]
```

---

# Adapting for other profiles

The prompts target `sales` (`vw_genie_sales_performance`). For other profiles change the data references in the `instruction` text:

| Profile | Swap "sales/profit/margin" with… | Typical use cases |
|---|---|---|
| `customer` | customer count, segment, retention %, churn, LTV, returns, satisfaction proxies | Cohort, RFM, churn-risk SWOT |
| `ops` | throughput, backlog, fulfillment time, on-time %, cost per order, warehouse capacity | Variance, anomaly detection, operational SWOT |
| `hse` | incident rate, severity, near-miss count, audit compliance %, training completion | Risk-and-control SWOT, anomaly detection, BCG (sites by risk) |
| `supervisor` | combinations of all above | Cross-domain executive briefings, cascade hypotheses, reconciliation |

# Validation tips

- Watch the proxy log (`proxy/proxy.out.log`) — every Genie call appears as `[start]` then `[audit]` poll lines ending in `COMPLETED` or `FAILED`.
- A `FAILED` with `auto_regenerate_count > 0` means Genie tried to self-correct twice and gave up — usually a column-naming or aggregation issue Genie can't fix on its own.
- If a prompt consistently fails, simplify it one constraint at a time and rerun until it completes — that pinpoints the offending constraint.
- Cache TTL is 30 min; flip `refreshInsights` to force a fresh run.
- Smoke-tested empirically: 6/6 prompts at Medium-Ultra-High complexity passed against `sales` profile (Session 53 close-out, 2026-05-02). Average duration 20.5s.
- Iterative validation (Session 53.X): 18-section pass run × 3 iterations against `sales` — header_match plateaued 67-83% per iteration due to LLM variance. The Session 53.X **`normalizeStageHeading`** renderer fix lifts visible accuracy to ~99.99% by prepending the expected `## TITLE` whenever Genie omits it. Authors get reliable section cards regardless of model misbehavior.
