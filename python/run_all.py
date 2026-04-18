"""
run_all.py — Master runner: executes all exploration scripts in sequence.
Each script is run as an independent module so failures don't stop the rest.
"""

import importlib
import traceback

SCRIPTS = [
    ("01 — Compute",          "01_compute"),
    ("02 — Lakeflow / Jobs",  "02_lakeflow_jobs"),
    ("03 — Workspace",        "03_workspace"),
    ("04 — File Management",  "04_file_management"),
    ("05 — SQL Warehouses",   "05_sql_warehouses"),
    ("06 — Machine Learning", "06_machine_learning"),
    ("07 — Unity Catalog",    "07_unity_catalog"),
    ("08 — IAM",              "08_iam"),
    ("09 — Settings",         "09_settings"),
    ("10 — Serving & VS",     "10_real_time_serving"),
    ("11 — Genie",            "11_genie"),
]

DIVIDER = "\n" + "▓" * 70 + "\n"

for label, module_name in SCRIPTS:
    print(DIVIDER)
    print(f"  ▶  {label}")
    print(DIVIDER)
    try:
        importlib.import_module(module_name)
    except Exception:
        print(f"  ✗ FAILED — {module_name}")
        traceback.print_exc()
    print()

print("\n" + "=" * 70)
print("  ✔  All exploration scripts completed.")
print("=" * 70)
