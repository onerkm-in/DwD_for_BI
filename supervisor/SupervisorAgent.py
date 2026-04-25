# Databricks Notebook: Supervisor Agent for Multi-Space Genie
# This agent coordinates queries across Sales, Customer, and Ops Genie spaces.

import requests
import json
import os
import time

# --- 1. Helper for Genie REST API ---

def query_genie_space(space_id: str, query: str) -> str:
    """
    Internal helper to query a specific Genie space via REST API.
    """
    # Use the notebook's auth context
    from databricks.sdk import WorkspaceClient
    w = WorkspaceClient()
    host = w.config.host
    token = w.config.token
    
    url = f"{host}/api/2.0/genie/spaces/{space_id}/start-conversation"
    headers = {
        "Authorization": f"Bearer {token}",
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
        poll_url = f"{host}/api/2.0/genie/spaces/{space_id}/conversations/{conversation_id}/messages/{message_id}"
        
        for _ in range(60): # 60 attempts, ~1 second apart
            time.sleep(1)
            poll_resp = requests.get(poll_url, headers=headers, timeout=10)
            poll_resp.raise_for_status()
            poll_data = poll_resp.json()
            
            status = poll_data.get("status", "UNKNOWN").upper()
            if status == "COMPLETED":
                # Extract text content from attachments
                attachments = poll_data.get("attachments", [])
                text_content = ""
                for att in attachments:
                    if "text" in att and "content" in att["text"]:
                        text_content += att["text"]["content"] + "\n"
                
                # Also include SQL if available for transparency
                sql = ""
                for att in attachments:
                    if "query" in att and "query" in att["query"]:
                        sql = f"\n\n[SQL]: {att['query']['query']}"
                
                return (text_content.strip() or "Genie returned an empty response.") + sql
            
            if status in ["FAILED", "CANCELLED"]:
                return f"Error: Genie query {status.lower()}."
                
        return "Error: Genie query timed out."
        
    except Exception as e:
        return f"Error calling Genie API: {str(e)}"

# --- 2. Tool Definitions ---

# Space IDs from manifest
SPACE_SALES = "01f13fe275b515608abb4182d0a37373"
SPACE_CUSTOMER = "01f13fe2c42f13c4a8f80254aab32c0f"
SPACE_OPS = "01f13fe2ca67114cbe3d056765823125"

def query_sales_performance(query: str) -> str:
    """
    Query the Sales Performance Genie space. 
    Use this for questions about sales, profit, margin, products, categories, customers, and regional performance.
    """
    return query_genie_space(SPACE_SALES, query)

def query_customer_and_returns(query: str) -> str:
    """
    Query the Customer and Returns Genie space.
    Use this for questions about customer experience, NPS, complaints, returns, and churn risk.
    """
    return query_genie_space(SPACE_CUSTOMER, query)

def query_ops_and_fulfillment(query: str) -> str:
    """
    Query the Targets, Fulfillment and HSE Genie space.
    Use this for questions about target attainment, delayed shipments, incidents, near misses, and operational risk.
    """
    return query_genie_space(SPACE_OPS, query)

# --- 3. Agent Implementation ---

# We can use MLflow or databricks-agents to wrap this.
# For a simple notebook-ready supervisor, we can use a basic LLM call with tools.

import mlflow.pyfunc
from mlflow.models import infer_signature

class SupervisorAgent(mlflow.pyfunc.PythonModel):
    def __init__(self):
        pass

    def load_context(self, context):
        # Initialize any resources here
        pass

    def predict(self, context, model_input):
        # For simplicity in this demo, we'll just implement the logic to route.
        # In a real Mosaic AI Agent, you would use databricks-agents.agent.Agent
        
        # This is a mock/placeholder for the agent logic
        question = model_input[0] if isinstance(model_input, list) else model_input
        
        # Simple routing logic based on keywords (for demo)
        # In production, use an LLM to decide the tool call.
        q_lower = question.lower()
        
        if any(w in q_lower for w in ["sale", "profit", "margin", "region"]):
            return query_sales_performance(question)
        elif any(w in q_lower for w in ["nps", "return", "customer", "complaint"]):
            return query_customer_and_returns(question)
        elif any(w in q_lower for w in ["target", "fulfillment", "incident", "hse", "risk"]):
            return query_ops_and_fulfillment(question)
        else:
            return "I'm not sure which domain this question belongs to. Please ask about Sales, Customers, or Operations."

# --- 4. Deployment ---

# To deploy as a Mosaic AI Agent:
# 1. Install databricks-agents
# 2. Define tools as UC functions (if preferred)
# 3. Use databricks.agents.deploy()

print("Supervisor Agent logic defined. Ready for deployment.")
