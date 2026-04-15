# Databricks API Explorer

A structured Python project to explore **every major Databricks Workspace API** category programmatically.  
Based on the official reference: https://docs.databricks.com/api/workspace

---

## 🗂 Project Structure

```
Databricks_Explore/
│
├── .env.example          ← Template — copy to .env and fill in credentials
├── .gitignore
├── config.py             ← Reads DATABRICKS_HOST + DATABRICKS_TOKEN from .env
├── utils.py              ← Shared GET/POST HTTP helpers
├── requirements.txt
│
├── run_all.py            ← 🚀 Master runner: executes all scripts below
│
├── 01_compute.py         ← Clusters, Policies, Instance Pools, Init Scripts, Node Types
├── 02_lakeflow_jobs.py   ← Jobs (v2.2), Job Runs, Declarative Pipelines (DLT)
├── 03_workspace.py       ← Notebooks/Folders, Repos, Git Credentials, Secrets
├── 04_file_management.py ← DBFS, Files API (UC Volumes)
├── 05_sql_warehouses.py  ← SQL Warehouses, Statement Execution, Query History, Alerts
├── 06_machine_learning.py← MLflow Experiments, Runs, Registered Models, Versions
├── 07_unity_catalog.py   ← Catalogs, Schemas, Tables, Volumes, Connections, Metastore
├── 08_iam.py             ← Current User, Users, Groups, Service Principals, PATs
├── 09_settings.py        ← IP Access Lists, Notification Destinations, Workspace Conf
└── 10_real_time_serving.py← Serving Endpoints, Vector Search Endpoints & Indexes
```

---

## ⚙️ Setup

### 1. Install dependencies
```powershell
cd D:\Working_Folder\Projects\Databricks_Explore
pip install -r requirements.txt
```

### 2. Configure credentials
```powershell
copy .env.example .env
# Then edit .env:
#   DATABRICKS_HOST=https://<workspace>.azuredatabricks.net
#   DATABRICKS_TOKEN=<your-personal-access-token>
```

**How to get a PAT:** Databricks workspace → Settings → Developer → Access tokens → Generate new token.

---

## 🚀 Run

### Run everything
```powershell
python run_all.py
```

### Run a single category
```powershell
python 01_compute.py
python 05_sql_warehouses.py
```

---

## 📋 API Categories Covered

| Script | API Area | Key Capabilities |
|---|---|---|
| `01_compute.py` | **Compute** | List clusters, Spark versions, node types, policies, instance pools, init scripts |
| `02_lakeflow_jobs.py` | **Lakeflow / Jobs** | List jobs (v2.2), active runs, DLT pipelines |
| `03_workspace.py` | **Workspace** | Workspace tree, repos, git credentials, secret scopes/keys |
| `04_file_management.py` | **File Management** | DBFS listing, Files API (UC Volumes) |
| `05_sql_warehouses.py` | **Databricks SQL** | Warehouses, execute SQL statements, query history, alerts, saved queries |
| `06_machine_learning.py` | **Machine Learning** | MLflow experiments, run search, model registry, model versions |
| `07_unity_catalog.py` | **Unity Catalog** | Catalogs, schemas, tables, volumes, connections, external locations, metastore |
| `08_iam.py` | **IAM** | Current user, all users/groups/service principals, active PATs |
| `09_settings.py` | **Settings** | IP access lists, notification destinations, workspace config flags |
| `10_real_time_serving.py` | **Real-time Serving / AI** | Serving endpoints, vector search endpoints & indexes |

---

## 🔑 Authentication

Uses **Personal Access Token (PAT)** via `Authorization: Bearer <token>` header.  
For production use, consider **OAuth** (M2M) via the `databricks-sdk` which is already in `requirements.txt`.

---

## 📌 Notes

- Scripts are **read-only** — no resources are created or deleted.  
- `05_sql_warehouses.py` will execute a live SQL query **only** if a running warehouse is found.  
- APIs marked *(Public preview / Beta)* in the docs may require feature flags to be enabled in your workspace.
