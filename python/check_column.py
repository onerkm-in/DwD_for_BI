import sys
import os
from utils import api_get, api_post, pretty

def main():
    print("=" * 60)
    print("Checking SQL warehouse connectivity...")
    try:
        warehouses = api_get("/api/2.0/sql/warehouses")
    except Exception as e:
        print(f"Failed to connect to Databricks API: {e}")
        return

    whs = warehouses.get("warehouses", [])
    
    running_wh = next((wh["id"] for wh in whs if wh["state"] == "RUNNING"), None)
    
    if not running_wh:
        if whs:
            print(f"No running warehouse found. Found {len(whs)} warehouses.")
            for wh in whs:
                print(f"  {wh["id"]} - {wh["name"]} ({wh["state"]})")
        else:
            print("No warehouses found.")
        return

    print(f"Using Warehouse ID: {running_wh}")
    
    query = "DESCRIBE databrickspractice.vw_smpl_dim_product"
    print(f"Running query: {query}")

    stmt_payload = {
        "warehouse_id": running_wh,
        "statement": query,
        "wait_timeout": "30s",
    }
    
    try:
        result = api_post("/api/2.0/sql/statements", payload=stmt_payload)
        status = result.get("status", {}).get("state")
        
        if status == "SUCCEEDED":
            columns_schema = result["manifest"]["schema"]["columns"]
            data = result["result"]["data_array"]
            
            col_name_idx = -1
            for i, col in enumerate(columns_schema):
                if col["name"].lower() == "col_name":
                    col_name_idx = i
                    break
            
            if col_name_idx == -1:
                col_name_idx = 0

            found_category = False
            print("\nColumns in "vw_smpl_dim_product":")
            for row in data:
                print(f" - {row[col_name_idx]}")
                if str(row[col_name_idx]).lower() == "category":
                    found_category = True
            
            if found_category:
                print("\nSUCCESS: The "category" column exists.")
            else:
                print("\nFAILURE: The "category" column was NOT found.")
        else:
            print(f"Query failed with state: {status}")
            print(pretty(result))
            
    except Exception as e:
        print(f"An error occurred: {e}")

if __name__ == "__main__":
    main()
