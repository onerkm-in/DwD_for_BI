# Renderer Edge-Case Synthetic Outputs

### Sample 1 — Standard happy path (Sample Superstore)

## HEADLINE
Sales rose to $742,180 in 2017, up 14.2% from prior year, while profit improved faster at 19.6%. Technology led profitable growth, but Furniture margin remains the largest drag.

## KPI SNAPSHOT
| Metric | Current | Prior | Change | Status |
|---|---:|---:|---:|---|
| Sales | $742,180 | $649,220 | ▲ 14.2% | 🟢 |
| Profit | $93,440 | $78,120 | ▲ 19.6% | 🟢 |
| Profit Margin | 12.6% | 12.0% | ▲ 0.6pp | 🟢 |
| Avg Order Value | $231 | $218 | ▲ 6.0% | 🟡 |

## TRENDS
- Q4 contributed $241,900 in sales, the strongest quarter of the year.
- Profit growth outpaced sales growth because discounting improved in Technology and Office Supplies.
- Furniture sales grew 7.1%, but profit remained pressured by Tables and Bookcases.

## REGIONAL BREAKDOWN
| Region | Sales | Profit | Margin | Status |
|---|---:|---:|---:|---|
| West | $231,400 | $37,920 | 16.4% | 🟢 |
| East | $213,700 | $28,640 | 13.4% | 🟢 |
| Central | $154,900 | $8,210 | 5.3% | 🔴 |
| South | $142,180 | $18,670 | 13.1% | 🟡 |

## CATEGORY MIX
| Category | Sales | Profit | Margin | Status |
|---|---:|---:|---:|---|
| Technology | $271,600 | $49,850 | 18.4% | 🟢 |
| Office Supplies | $224,300 | $31,120 | 13.9% | 🟢 |
| Furniture | $246,280 | $12,470 | 5.1% | 🔴 |

## OPPORTUNITIES
- Expand Corporate Technology bundles in the West where profit margin exceeded 20%.
- Reduce Furniture discount depth in Central before scaling volume.
- Use Office Supplies attach offers for Consumer customers with repeat orders.

## RISKS
- Central Furniture combines high sales with weak profit, indicating margin leakage.
- Discount levels above 25% remain concentrated in Tables and Bookcases.
- South has solid margin but lower order growth than the national trend.

## RECOMMENDED ACTIONS
1. Tighten Furniture discount approvals in Central for the next campaign cycle.
2. Promote Technology accessories to Corporate accounts in West and East.
3. Review sub-category pricing for Tables, Bookcases, and Chairs.

### Sample 2 — Single-period (no prior data)

## HEADLINE
Sales totaled $128,420 in the available period. No prior period is available, so trend comparisons are suppressed.

## KPI SNAPSHOT
| Metric | Current | Prior | Change | Status |
|---|---:|---:|---:|---|
| Sales | $128,420 | N/A (no prior data) | *vs no prior period* | 🟡 |
| Profit | $14,880 | N/A (no prior data) | *vs no prior period* | 🟡 |
| Profit Margin | 11.6% | N/A (no prior data) | *vs no prior period* | 🟡 |
| Orders | 562 | N/A (no prior data) | *vs no prior period* | 🟡 |

## TRENDS
- Monthly sales cannot be compared because the Prior column is N/A (no prior data).
- Profitability is visible for the current period only.
- Use a wider date filter to enable prior-period comparisons.

## REGIONAL BREAKDOWN
| Region | Current Sales | Prior | Change | Status |
|---|---:|---:|---:|---|
| West | $42,900 | N/A (no prior data) | *vs no prior period* | 🟡 |
| East | $38,110 | N/A (no prior data) | *vs no prior period* | 🟡 |
| Central | $25,700 | N/A (no prior data) | *vs no prior period* | 🟡 |
| South | $21,710 | N/A (no prior data) | *vs no prior period* | 🟡 |

## CATEGORY MIX
| Category | Current Sales | Prior | Margin | Status |
|---|---:|---:|---:|---|
| Technology | $49,280 | N/A (no prior data) | 17.9% | 🟡 |
| Office Supplies | $39,640 | N/A (no prior data) | 13.0% | 🟡 |
| Furniture | $39,500 | N/A (no prior data) | 4.8% | 🔴 |

## OPPORTUNITIES
- Use current-period category mix to identify initial focus areas.
- Technology has the strongest current margin and may support expansion.

## RISKS
- Furniture margin is weak even without prior-period context.
- Current filters may be too narrow for trend analysis.

## RECOMMENDED ACTIONS
1. Expand the date range to include a prior period.
2. Keep Furniture pricing under review until trend context is available.

### Sample 3 — Mixed currency drift (intentional bug)

## HEADLINE
Sales reached $515,300 with profit of $61,780, but one trend line below intentionally includes a currency drift.

## KPI SNAPSHOT
| Metric | Current | Prior | Change | Status |
|---|---:|---:|---:|---|
| Sales | $515,300 | $492,100 | ▲ 4.7% | 🟡 |
| Profit | $61,780 | $55,910 | ▲ 10.5% | 🟢 |
| Profit Margin | 12.0% | 11.4% | ▲ 0.6pp | 🟢 |
| Discount % | 15.2% | 16.1% | ▼ -0.9pp | 🟢 |

## TRENDS
- Q3 sales improved by $22,400, led by Technology accessories.
- Furniture profit declined by £4,200 despite all other financial values using dollars.
- Office Supplies margin improved to 14.1% after lower discounting.

## REGIONAL BREAKDOWN
| Region | Sales | Profit | Margin | Status |
|---|---:|---:|---:|---|
| East | $168,220 | $21,410 | 12.7% | 🟢 |
| West | $161,900 | $24,880 | 15.4% | 🟢 |
| Central | $103,600 | $3,490 | 3.4% | 🔴 |
| South | $81,580 | $12,000 | 14.7% | 🟡 |

## CATEGORY MIX
| Category | Sales | Profit | Margin | Status |
|---|---:|---:|---:|---|
| Technology | $204,300 | $38,900 | 19.0% | 🟢 |
| Office Supplies | $160,800 | $22,620 | 14.1% | 🟢 |
| Furniture | $150,200 | $260 | 0.2% | 🔴 |

## OPPORTUNITIES
- Shift promotional weight toward Technology bundles in East and West.
- Expand Office Supplies repeat-purchase campaigns for Consumer accounts.

## RISKS
- Currency drift appears in the trend narrative and should be highlighted.
- Central profitability is below acceptable range.

## RECOMMENDED ACTIONS
1. Validate currency formatting before publishing this insight.
2. Investigate Central Furniture discounting.

### Sample 4 — Inverted-good metrics

## HEADLINE
Operational KPIs improved overall, but inverted-good metrics require direction-aware color handling.

## KPI SNAPSHOT
| Metric | Current | Prior | Change | Status |
|---|---:|---:|---:|---|
| Sales | $688,900 | $641,300 | ▲ 7.4% | 🟢 |
| Return Rate | 4.8% | 5.5% | ▼ -0.7pp | 🟢 |
| Avg Days To Ship | 4.9 | 2.8 | ▲ +2.1 days | 🔴 |
| Profit Margin | 11.2% | 10.9% | ▲ 0.3pp | 🟡 |

## TRENDS
- Return Rate declined despite higher order volume, which is favorable.
- Avg Days To Ship rose sharply, which is unfavorable even though the arrow points up.
- Profit Margin improved modestly but remains below the target band.

## REGIONAL BREAKDOWN
| Region | Return Rate | Avg Days To Ship | Profit | Status |
|---|---:|---:|---:|---|
| West | 3.9% | 3.1 | $31,220 | 🟢 |
| East | 4.4% | 4.0 | $24,900 | 🟡 |
| Central | 6.2% | 6.8 | $6,140 | 🔴 |
| South | 5.1% | 5.6 | $14,300 | 🔴 |

## CATEGORY MIX
| Category | Sales | Return Rate | Avg Days To Ship | Status |
|---|---:|---:|---:|---|
| Technology | $244,800 | 3.7% | 3.3 | 🟢 |
| Office Supplies | $216,900 | 4.5% | 4.2 | 🟡 |
| Furniture | $227,200 | 6.8% | 6.1 | 🔴 |

## OPPORTUNITIES
- Apply the Technology fulfillment pattern to Office Supplies in East.
- Tighten Furniture quality checks in Central and South.

## RISKS
- Rising ship time can erode customer satisfaction even when sales are growing.
- Furniture combines high return rate and slow shipping.

## RECOMMENDED ACTIONS
1. Confirm metricDirectionRules marks Return Rate and Avg Days To Ship as lower-is-better.
2. Prioritize fulfillment fixes for Central Furniture orders.

### Sample 5 — Empty section heading dropped (intentional bug)

## HEADLINE
Profit improved to $82,600, but one section below intentionally omits its expected heading.

## KPI SNAPSHOT
| Metric | Current | Prior | Change | Status |
|---|---:|---:|---:|---|
| Sales | $612,400 | $590,200 | ▲ 3.8% | 🟡 |
| Profit | $82,600 | $71,300 | ▲ 15.8% | 🟢 |
| Profit Margin | 13.5% | 12.1% | ▲ 1.4pp | 🟢 |
| Orders | 2,620 | 2,510 | ▲ 4.4% | 🟡 |

West produced the strongest profit at $33,900 on $201,700 in sales. Central remained the weakest region with $4,600 in profit and a 3.2% margin, mostly because Furniture discounts stayed high.

## CATEGORY MIX
| Category | Sales | Profit | Margin | Status |
|---|---:|---:|---:|---|
| Technology | $225,900 | $43,400 | 19.2% | 🟢 |
| Office Supplies | $193,300 | $27,100 | 14.0% | 🟢 |
| Furniture | $193,200 | $12,100 | 6.3% | 🔴 |

## OPPORTUNITIES
- Expand Technology in West and East where both sales and margin are healthy.
- Reduce Central Furniture discounting before the next promotion cycle.

## RISKS
- Missing REGIONAL BREAKDOWN heading should trigger heading recovery.
- Furniture margin is still below target.

## RECOMMENDED ACTIONS
1. Reinsert the dropped regional section heading during parse recovery.
2. Route Central Furniture to the margin review queue.

### Sample 6 — Overstuffed pipe table

## HEADLINE
The scorecard below intentionally contains many columns to test horizontal scrolling and table overflow behavior.

## SCORECARD
| Rank | Region | State | Segment | Category | Sub-Category | Sales | Profit | Margin % | Discount % | Orders | Return Rate |
|---:|---|---|---|---|---|---:|---:|---:|---:|---:|---:|
| 1 | West | California | Corporate | Technology | Phones | $88,420 | $18,320 | 20.7% | 8.1% | 312 | 2.8% |
| 2 | East | New York | Consumer | Office Supplies | Binders | $64,210 | $9,840 | 15.3% | 10.4% | 286 | 3.6% |
| 3 | South | Florida | Home Office | Technology | Accessories | $41,780 | $7,920 | 19.0% | 7.7% | 144 | 2.1% |
| 4 | Central | Texas | Consumer | Furniture | Tables | $57,300 | -$8,460 | -14.8% | 31.2% | 178 | 7.4% |
| 5 | West | Washington | Corporate | Office Supplies | Paper | $29,640 | $4,230 | 14.3% | 5.2% | 205 | 1.9% |
| 6 | East | Pennsylvania | Consumer | Furniture | Bookcases | $35,910 | -$3,140 | -8.7% | 24.6% | 96 | 6.8% |
| 7 | South | Georgia | Corporate | Furniture | Chairs | $44,200 | $3,760 | 8.5% | 16.1% | 121 | 4.9% |
| 8 | Central | Illinois | Home Office | Office Supplies | Storage | $22,880 | $1,950 | 8.5% | 18.4% | 88 | 5.5% |

## RECOMMENDED ACTIONS
1. Ensure the renderer preserves all 12 columns without compressing text into unreadable cells.
2. Verify sticky headers, wrapping, and scroll affordance at narrow widths.

### Sample 7 — Bullets with embedded code spans

## HEADLINE
Inline formatting stress test for bullets, code spans, bold emphasis, and dash punctuation.

## RISKS
- `profit_margin` fell below **8%** in Central Furniture — review discount policy before the next campaign.
- The `currency_symbol` field shows **mixed values** — normalize `$` before rendering executive output.
- `avg_days_to_ship` increased by **2.1 days** — treat this as unfavorable under lower-is-better rules.
- The parser saw `##REGIONAL BREAKDOWN` without a space — recover heading intent if confidence is high.
- **High discounting** in `sub_category = "Tables"` — isolate whether the issue is pricing, freight, or returns.

## RECOMMENDED ACTIONS
1. Confirm inlineFormat preserves code spans and bold text together.
2. Verify em-dash handling in bullets without breaking markdown parsing.

### Sample 8 — Mostly-empty response

## HEADLINE
Sales moved slightly higher, but Genie returned no additional sections for this run.
