import requests
import json
import os

# Configuration - these will be replaced by environment variables or params during deployment
WORKSPACE_URL = os.environ.get("DATABRICKS_HOST", "https://dbc-f88d29ce-4aa2.cloud.databricks.com")
DATABRICKS_TOKEN = os.environ.get("DATABRICKS_TOKEN")

# Space IDs from manifest
SPACES = {
    "sales": "01f13fe275b515608abb4182d0a37373",
    "customer": "01f13fe2c42f13c4a8f80254aab32c0f",
    "ops": "01f13fe2ca67114cbe3d056765823125"
}

def query_genie_space(space_key: str, query: str) -> str:
    """
    Internal helper to query a specific Genie space via REST API.
    """
    space_id = SPACES.get(space_key)
    if not space_id:
        return f"Error: Space '{space_key}' not found."
    
    url = f"{WORKSPACE_URL}/api/2.0/genie/spaces/{space_id}/start-conversation"
    headers = {
        "Authorization": f"Bearer {DATABRICKS_TOKEN}",
        "Content-Type": "application/json"
    }
    payload = {"content": query}
    
    try:
        # Start conversation
        resp = requests.post(url, headers=headers, json=payload, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        
        conversation_id = data.get("conversation_id")
        message_id = data.get("message_id")
        
        if not conversation_id or not message_id:
            return "Error: Failed to start Genie conversation."
        
        # Poll for completion
        poll_url = f"{WORKSPACE_URL}/api/2.0/genie/spaces/{space_id}/conversations/{conversation_id}/messages/{message_id}"
        
        import time
        for _ in range(30): # 30 attempts, ~1 second apart
            time.sleep(1)
            poll_resp = requests.get(poll_url, headers=headers, timeout=10)
            poll_resp.raise_for_status()
            poll_data = poll_resp.json()
            
            status = poll_data.get("status", "UNKNOWN").upper()
            if status == "COMPLETED":
                # Extract text content
                attachments = poll_data.get("attachments", [])
                text_content = ""
                for att in attachments:
                    if "text" in att and "content" in att["text"]:
                        text_content += att["text"]["content"] + "\n"
                return text_content.strip() or "Genie returned an empty response."
            
            if status in ["FAILED", "CANCELLED"]:
                return f"Error: Genie query {status.lower()}."
                
        return "Error: Genie query timed out."
        
    except Exception as e:
        return f"Error calling Genie API: {str(e)}"

# --- Exposed Tools for the Agent ---

def query_sales_performance(query: str) -> str:
    """
    Query the Sales Performance Genie space. 
    Use this for questions about sales, profit, margin, products, categories, customers, and regional performance.
    """
    return query_genie_space("sales", query)

def query_customer_and_returns(query: str) -> str:
    """
    Query the Customer and Returns Genie space.
    Use this for questions about customer experience, NPS, complaints, returns, and churn risk.
    """
    return query_genie_space("customer", query)

def query_ops_and_fulfillment(query: str) -> str:
    """
    Query the Targets, Fulfillment and HSE Genie space.
    Use this for questions about target attainment, delayed shipments, incidents, near misses, and operational risk.
    """
    return query_genie_space("ops", query)
