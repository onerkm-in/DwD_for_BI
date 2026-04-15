"""
utils.py — Shared HTTP helper for all Databricks REST API calls.
"""

import json
import requests
from config import DATABRICKS_HOST, DATABRICKS_TOKEN

HEADERS = {
    "Authorization": f"Bearer {DATABRICKS_TOKEN}",
    "Content-Type": "application/json",
}


def api_get(endpoint: str, params: dict = None) -> dict:
    """GET request against a Databricks REST endpoint."""
    url = f"{DATABRICKS_HOST}{endpoint}"
    resp = requests.get(url, headers=HEADERS, params=params, timeout=30)
    resp.raise_for_status()
    return resp.json()


def api_post(endpoint: str, payload: dict = None) -> dict:
    """POST request against a Databricks REST endpoint."""
    url = f"{DATABRICKS_HOST}{endpoint}"
    resp = requests.post(url, headers=HEADERS, json=payload or {}, timeout=30)
    resp.raise_for_status()
    return resp.json()


def pretty(data) -> str:
    """Format JSON nicely for printing."""
    return json.dumps(data, indent=2, default=str)
