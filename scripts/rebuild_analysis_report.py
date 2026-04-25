#!/usr/bin/env python3
"""
Rebuild SampleSuperStoreAnalysis.Report from scratch.
All visual.json structures are modelled on the existing working pivot table
in ef7d59c26810e19d6fda to guarantee correct PBIP schema compliance.

Table entity: vw_superstore_analysis_flat
Aggregation Function codes: 0=Sum, 1=Avg, 2=Min, 3=Count(non-blank), 4=Max, 5=CountDistinct
"""
import json, os, shutil

ENTITY = "vw_superstore_analysis_flat"
REPORT = "SampleSuperStoreAnalysis.Report"
PAGES  = f"{REPORT}/definition/pages"

def col(prop):
    return {"Column": {"Expression": {"SourceRef": {"Entity": ENTITY}}, "Property": prop}}

def agg(prop, fn):
    return {"Aggregation": {"Expression": col(prop)["Column"], "Function": fn}}

def proj_col(prop, ref=None):
    return {"field": col(prop), "queryRef": f"{ENTITY}.{prop}", "nativeQueryRef": ref or prop}

def proj_agg(prop, fn, ref):
    fn_name = {0:"Sum",1:"Average",2:"Min",3:"Count",4:"Max",5:"CountDistinct"}[fn]
    return {"field": agg(prop, fn), "queryRef": f"{fn_name}({ENTITY}.{prop})", "nativeQueryRef": ref}

def sort_agg(prop, fn, direction="Descending"):
    return {"sort": [{"field": agg(prop, fn), "direction": direction}], "isDefaultSort": True}

def sort_col(prop, direction="Ascending"):
    return {"sort": [{"field": col(prop), "direction": direction}], "isDefaultSort": True}

def title(text):
    return {"title": [{"properties": {"show": {"expr": {"Literal": {"Value": "true"}}},
                                       "text": {"expr": {"Literal": {"Value": f"'{text}'"}}}}}]}

def write(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2)

VISUAL_SCHEMA = "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.7.0/schema.json"
PAGE_SCHEMA   = "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/2.1.0/schema.json"

# ── Helper: build a complete visual.json ─────────────────────────
def make_visual(name, vtype, pos, query_state, sort=None, objects=None, drill=True):
    v = {
        "$schema": VISUAL_SCHEMA,
        "name": name,
        "position": pos,
        "visual": {
            "visualType": vtype,
            "query": {"queryState": query_state}
        }
    }
    if sort:
        v["visual"]["query"]["sortDefinition"] = sort
    if objects:
        v["visual"]["objects"] = objects
    if drill:
        v["visual"]["drillFilterOtherVisuals"] = True
    return v

# ══════════════════════════════════════════════════════════════════
# PAGE IDs  (stable — must not change once saved)
# ══════════════════════════════════════════════════════════════════
P_SALES    = "a1b2c3d4e5f60001"   # Sales Performance
P_REGIONAL = "a1b2c3d4e5f60002"   # Regional Deep-Dive
P_SEGMENT  = "a1b2c3d4e5f60003"   # Segment & Returns
P_GENIE    = "a1b2c3d4e5f60004"   # Ask Genie (AI)

# ══════════════════════════════════════════════════════════════════
# WIPE old generated pages, keep Genie page and CustomVisuals
# ══════════════════════════════════════════════════════════════════
for old_page in ["de8721c091cf4f63", "ef7d59c26810e19d6fda", "6f4c2d4827a836046d99"]:
    p = f"{PAGES}/{old_page}"
    if os.path.exists(p):
        shutil.rmtree(p)
        print(f"Removed old page {old_page}")

# ══════════════════════════════════════════════════════════════════
# PAGE 1 — Sales Performance
# Layout: 1280 × 720
#   Row 1 (y=20,h=110): 4 KPI cards at x=20,310,600,890 w=270
#   Row 2 (y=150,h=250): Bar chart x=20 w=590 | Line chart x=630 w=630
#   Row 3 (y=420,h=280): Table x=20 w=1240
# ══════════════════════════════════════════════════════════════════
print("Building Page 1: Sales Performance")

# KPI 1 — Total Sales
write(f"{PAGES}/{P_SALES}/visuals/kpi_sales/visual.json", make_visual(
    "kpi_sales", "card",
    {"x":20,"y":20,"z":0,"height":110,"width":270},
    {"Values": {"projections": [proj_agg("Sales", 0, "Total Sales")]}},
    sort=sort_agg("Sales", 0),
    objects=title("Total Sales"), drill=False
))

# KPI 2 — Total Profit
write(f"{PAGES}/{P_SALES}/visuals/kpi_profit/visual.json", make_visual(
    "kpi_profit", "card",
    {"x":310,"y":20,"z":0,"height":110,"width":270},
    {"Values": {"projections": [proj_agg("Profit", 0, "Total Profit")]}},
    sort=sort_agg("Profit", 0),
    objects=title("Total Profit"), drill=False
))

# KPI 3 — Total Quantity
write(f"{PAGES}/{P_SALES}/visuals/kpi_qty/visual.json", make_visual(
    "kpi_qty", "card",
    {"x":600,"y":20,"z":0,"height":110,"width":270},
    {"Values": {"projections": [proj_agg("Quantity", 0, "Total Quantity")]}},
    sort=sort_agg("Quantity", 0),
    objects=title("Total Units Sold"), drill=False
))

# KPI 4 — Avg Discount
write(f"{PAGES}/{P_SALES}/visuals/kpi_disc/visual.json", make_visual(
    "kpi_disc", "card",
    {"x":890,"y":20,"z":0,"height":110,"width":270},
    {"Values": {"projections": [proj_agg("Discount", 1, "Avg Discount %")]}},
    sort=sort_agg("Discount", 1),
    objects=title("Avg Discount"), drill=False
))

# Bar chart — Sales & Profit by Category
write(f"{PAGES}/{P_SALES}/visuals/bar_cat/visual.json", make_visual(
    "bar_cat", "clusteredBarChart",
    {"x":20,"y":150,"z":0,"height":250,"width":590},
    {
        "Category": {"projections": [proj_col("Category")]},
        "Y": {"projections": [
            proj_agg("Sales",  0, "Total Sales"),
            proj_agg("Profit", 0, "Total Profit"),
        ]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Sales & Profit by Category")
))

# Line chart — Sales trend by Order Date, series = Segment
write(f"{PAGES}/{P_SALES}/visuals/line_trend/visual.json", make_visual(
    "line_trend", "lineChart",
    {"x":630,"y":150,"z":0,"height":250,"width":630},
    {
        "Category": {"projections": [{**proj_col("Order Date"), "active": True}]},
        "Series":   {"projections": [proj_col("Segment")]},
        "Y":        {"projections": [proj_agg("Sales", 0, "Total Sales")]}
    },
    objects=title("Sales Trend by Segment")
))

# Table — Sub-Category performance
write(f"{PAGES}/{P_SALES}/visuals/tbl_subcat/visual.json", make_visual(
    "tbl_subcat", "tableEx",
    {"x":20,"y":420,"z":0,"height":280,"width":1240},
    {
        "Values": {"projections": [
            proj_col("Category",     "Category"),
            proj_col("Sub-Category", "Sub-Category"),
            proj_col("Region",       "Region"),
            proj_agg("Sales",    0, "Total Sales"),
            proj_agg("Profit",   0, "Total Profit"),
            proj_agg("Quantity", 0, "Total Qty"),
            proj_agg("Discount", 1, "Avg Discount"),
        ]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Sub-Category Performance by Region")
))

write(f"{PAGES}/{P_SALES}/page.json", {
    "$schema": PAGE_SCHEMA,
    "name": P_SALES,
    "displayName": "Sales Performance",
    "displayOption": "FitToPage",
    "height": 720, "width": 1280
})

# ══════════════════════════════════════════════════════════════════
# PAGE 2 — Regional Deep-Dive
# Layout:
#   Row 1 (y=20,h=250): Map x=20 w=620 | Donut x=660 w=300 | Bar x=980 w=280
#   Row 2 (y=290,h=400): Pivot table x=20 w=1240
# ══════════════════════════════════════════════════════════════════
print("Building Page 2: Regional Deep-Dive")

# Clustered bar — Sales by Region & Segment
write(f"{PAGES}/{P_REGIONAL}/visuals/bar_region/visual.json", make_visual(
    "bar_region", "clusteredBarChart",
    {"x":20,"y":20,"z":0,"height":250,"width":600},
    {
        "Category": {"projections": [proj_col("Region")]},
        "Series":   {"projections": [proj_col("Segment")]},
        "Y":        {"projections": [proj_agg("Sales", 0, "Total Sales")]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Sales by Region & Segment")
))

# Donut — Sales by Category
write(f"{PAGES}/{P_REGIONAL}/visuals/donut_cat/visual.json", make_visual(
    "donut_cat", "donutChart",
    {"x":640,"y":20,"z":0,"height":250,"width":300},
    {
        "Category": {"projections": [proj_col("Category")]},
        "Y":        {"projections": [proj_agg("Sales", 0, "Total Sales")]}
    },
    objects=title("Sales Mix by Category")
))

# Waterfall — Profit by Region
write(f"{PAGES}/{P_REGIONAL}/visuals/bar_profit_region/visual.json", make_visual(
    "bar_profit_region", "columnChart",
    {"x":960,"y":20,"z":0,"height":250,"width":300},
    {
        "Category": {"projections": [proj_col("Region")]},
        "Y":        {"projections": [proj_agg("Profit", 0, "Total Profit")]}
    },
    sort=sort_agg("Profit", 0),
    objects=title("Profit by Region")
))

# Pivot table — full breakdown
write(f"{PAGES}/{P_REGIONAL}/visuals/pivot_regional/visual.json", make_visual(
    "pivot_regional", "pivotTable",
    {"x":20,"y":290,"z":0,"height":410,"width":1240},
    {
        "Rows": {"projections": [
            proj_col("Region"),
            proj_col("Segment"),
            proj_col("Category"),
            proj_col("Sub-Category"),
        ]},
        "Values": {"projections": [
            proj_agg("Sales",    0, "Total Sales"),
            proj_agg("Profit",   0, "Total Profit"),
            proj_agg("Quantity", 0, "Total Qty"),
        ]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Regional Breakdown — Region › Segment › Category › Sub-Category")
))

write(f"{PAGES}/{P_REGIONAL}/page.json", {
    "$schema": PAGE_SCHEMA,
    "name": P_REGIONAL,
    "displayName": "Regional Deep-Dive",
    "displayOption": "FitToPage",
    "height": 720, "width": 1280
})

# ══════════════════════════════════════════════════════════════════
# PAGE 3 — Segment & Returns Analysis
# Layout:
#   Row 1 (y=20,h=250): Bar segment x=20 w=400 | Bar ship mode x=440 w=400 | Line YoY x=860 w=400
#   Row 2 (y=290,h=400): Table returns x=20 w=1240
# ══════════════════════════════════════════════════════════════════
print("Building Page 3: Segment & Returns")

# Bar — Profit by Segment
write(f"{PAGES}/{P_SEGMENT}/visuals/bar_seg/visual.json", make_visual(
    "bar_seg", "clusteredBarChart",
    {"x":20,"y":20,"z":0,"height":250,"width":390},
    {
        "Category": {"projections": [proj_col("Segment")]},
        "Y":        {"projections": [
            proj_agg("Sales",  0, "Total Sales"),
            proj_agg("Profit", 0, "Total Profit"),
        ]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Sales & Profit by Segment")
))

# Bar — Sales by Ship Mode
write(f"{PAGES}/{P_SEGMENT}/visuals/bar_ship/visual.json", make_visual(
    "bar_ship", "clusteredBarChart",
    {"x":430,"y":20,"z":0,"height":250,"width":390},
    {
        "Category": {"projections": [proj_col("Ship Mode")]},
        "Y":        {"projections": [proj_agg("Sales", 0, "Total Sales")]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Sales by Ship Mode")
))

# Line — Sales trend by Year (Order Date), series = Category
write(f"{PAGES}/{P_SEGMENT}/visuals/line_yoy/visual.json", make_visual(
    "line_yoy", "lineChart",
    {"x":840,"y":20,"z":0,"height":250,"width":420},
    {
        "Category": {"projections": [{**proj_col("Order Date"), "active": True}]},
        "Series":   {"projections": [proj_col("Category")]},
        "Y":        {"projections": [proj_agg("Profit", 0, "Total Profit")]}
    },
    objects=title("Profit Trend by Category (YoY)")
))

# Table — Returns breakdown
write(f"{PAGES}/{P_SEGMENT}/visuals/tbl_returns/visual.json", make_visual(
    "tbl_returns", "tableEx",
    {"x":20,"y":290,"z":0,"height":410,"width":1240},
    {
        "Values": {"projections": [
            proj_col("Region",       "Region"),
            proj_col("Segment",      "Segment"),
            proj_col("Category",     "Category"),
            proj_col("Sub-Category", "Sub-Category"),
            proj_col("Returned",     "Returned"),
            proj_agg("Sales",    0, "Total Sales"),
            proj_agg("Profit",   0, "Total Profit"),
            proj_agg("Quantity", 0, "Total Qty"),
        ]}
    },
    sort=sort_agg("Sales", 0),
    objects=title("Order Detail — use slicers to filter by Returned = Yes")
))

write(f"{PAGES}/{P_SEGMENT}/page.json", {
    "$schema": PAGE_SCHEMA,
    "name": P_SEGMENT,
    "displayName": "Segment & Returns",
    "displayOption": "FitToPage",
    "height": 720, "width": 1280
})

# ══════════════════════════════════════════════════════════════════
# PAGE 4 — Ask Genie (AI)
# Copy config from old Genie page but with correct sales space/profile
# ══════════════════════════════════════════════════════════════════
print("Building Page 4: Ask Genie (AI)")

genie_visual = {
    "$schema": VISUAL_SCHEMA,
    "name": "genie_main",
    "position": {"x": 10, "y": 10, "z": 0, "height": 700, "width": 1260, "tabOrder": 0},
    "visual": {
        "visualType": "genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5",
        "query": {
            "queryState": {
                "category": {
                    "projections": [proj_col("Region")]
                },
                "measure": {
                    "projections": [proj_agg("Sales", 0, "Sum of Sales")]
                }
            },
            "sortDefinition": sort_agg("Sales", 0)
        },
        "objects": {
            "genieSettings": [{
                "properties": {
                    "token":            {"expr": {"Literal": {"Value": "''"}}},
                    "spaceId":          {"expr": {"Literal": {"Value": "'01f13fe275b515608abb4182d0a37373'"}}},
                    "host":             {"expr": {"Literal": {"Value": "'https://dbc-f88d29ce-4aa2.cloud.databricks.com'"}}},
                    "assistantProfile": {"expr": {"Literal": {"Value": "'sales'"}}},
                    "apiBaseUrl":       {"expr": {"Literal": {"Value": "'http://127.0.0.1:8787'"}}},
                    "warehouseId":      {"expr": {"Literal": {"Value": "'6510da50329f1e85'"}}},
                    "genieFields":      {"expr": {"Literal": {"Value": "'Region, Category, Sub-Category, Segment, Sales, Profit, Quantity, Discount'"}}},
                    "showSql":          {"expr": {"Literal": {"Value": "true"}}},
                    "devMode":          {"expr": {"Literal": {"Value": "true"}}},
                    "darkMode":         {"expr": {"Literal": {"Value": "false"}}},
                    "sendContextToGenie": {"expr": {"Literal": {"Value": "true"}}},
                    "allowReportActions": {"expr": {"Literal": {"Value": "true"}}},
                    "showGuidedFilters":  {"expr": {"Literal": {"Value": "true"}}},
                    "kbEnabled":          {"expr": {"Literal": {"Value": "true"}}},
                    "kbChartRules":       {"expr": {"Literal": {"Value": "true"}}},
                    "kbStatRules":        {"expr": {"Literal": {"Value": "true"}}},
                    "kbReportingRules":   {"expr": {"Literal": {"Value": "true"}}},
                    "insightsPrompt":     {"expr": {"Literal": {"Value": "'Summarise the top sales and profit KPIs, highlight the best and worst performing regions and sub-categories, and flag any discount-driven margin risks.'"}}},
                    "domainGuidance":     {"expr": {"Literal": {"Value": "'# Superstore Sales Analysis\\n\\n## Dimensions\\n| Dimension | Values |\\n|---|---|\\n| Region | Central, East, South, West |\\n| Segment | Consumer, Corporate, Home Office |\\n| Category | Furniture, Office Supplies, Technology |\\n| Sub-Category | 17 types |\\n| Ship Mode | First Class, Second Class, Standard Class, Same Day |\\n| Returned | Yes / null |\\n\\n## Measures\\n- Sales, Profit, Quantity, Discount\\n\\n## Rules\\n- Profit Margin = Profit / Sales\\n- Filter nulls in Returned when analysing returns (only Yes = returned)\\n- Use Order Date for time series\\n\\n## Formatting Standards\\n| Range | Format | Example |\\n|---|---|---|\\n| < 1,000 | #,###.## | 567.89 |\\n| >= 1,000 | #,### | 12,345 |\\n| >= 1,000,000 | #.##M | 2.30M |\\n| Percentages | ##.##% | 12.45% |'"}}},
                }
            }]
        },
        "visualContainerObjects": {
            "title": [{"properties": {"show": {"expr": {"Literal": {"Value": "false"}}}}}]
        },
        "drillFilterOtherVisuals": True
    }
}

write(f"{PAGES}/{P_GENIE}/visuals/genie_main/visual.json", genie_visual)

write(f"{PAGES}/{P_GENIE}/page.json", {
    "$schema": PAGE_SCHEMA,
    "name": P_GENIE,
    "displayName": "Ask Genie (AI)",
    "displayOption": "FitToPage",
    "height": 720, "width": 1280
})

# ══════════════════════════════════════════════════════════════════
# pages.json — page order and active page
# ══════════════════════════════════════════════════════════════════
write(f"{PAGES}/pages.json", {
    "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/pagesMetadata/1.0.0/schema.json",
    "pageOrder": [P_SALES, P_REGIONAL, P_SEGMENT, P_GENIE],
    "activePageName": P_SALES
})

print("\nAll pages written. Summary:")
for pid, name in [(P_SALES,"Sales Performance"),(P_REGIONAL,"Regional Deep-Dive"),(P_SEGMENT,"Segment & Returns"),(P_GENIE,"Ask Genie (AI)")]:
    visuals = os.listdir(f"{PAGES}/{pid}/visuals")
    print(f"  [{pid}] {name} — {len(visuals)} visual(s): {', '.join(visuals)}")
