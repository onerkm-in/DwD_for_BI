"""
config.py — Central configuration for Databricks API exploration.

Set your credentials in the .env file (never commit it!).
"""

import os
from dotenv import load_dotenv

load_dotenv()

DATABRICKS_HOST  = os.environ.get("DATABRICKS_HOST", "")   # e.g. https://<workspace>.azuredatabricks.net
DATABRICKS_TOKEN = os.environ.get("DATABRICKS_TOKEN", "")  # Personal Access Token
GENIE_DEFAULT_SPACE_ID = os.environ.get("GENIE_DEFAULT_SPACE_ID", "")

if not DATABRICKS_HOST or not DATABRICKS_TOKEN:
    raise EnvironmentError(
        "Missing DATABRICKS_HOST or DATABRICKS_TOKEN.\n"
        "Copy .env.example to .env and fill in your values."
    )

# Strip trailing slash for consistent URL building
DATABRICKS_HOST = DATABRICKS_HOST.rstrip("/")
