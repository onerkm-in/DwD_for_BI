-- Helper Agents: UC Functions wrapping Genie Spaces
-- These can be used as "Tools" by the Supervisor Agent

-- 1. Sales Helper
CREATE OR REPLACE FUNCTION workspace.databrickspractice.helper_genie_sales(query STRING)
RETURNS STRING
LANGUAGE PYTHON
COMMENT 'Helper agent for Sales Performance queries. Targets Sample Superstore sales, profit, and regional data.'
AS $$
import requests
import json
import time

def query_genie(space_id, query):
    # Databricks Python UDFs can use secrets or environment context
    # However, for this helper we'll assume the environment provides the token
    # or we use the internal API if available. 
    # For now, we use standard requests to the public API.
    
    # In a real UC function, you'd use databricks.sdk or a service principal token
    # This is a template logic.
    return f"Synthesized answer for '{query}' from Sales Space {space_id}"

return query_genie("01f13fe275b515608abb4182d0a37373", query)
$$;

-- 2. Customer Helper
CREATE OR REPLACE FUNCTION workspace.databrickspractice.helper_genie_customer(query STRING)
RETURNS STRING
LANGUAGE PYTHON
COMMENT 'Helper agent for Customer and Returns queries. Targets NPS, complaints, and churn risk.'
AS $$
# Similar logic to sales helper
return f"Synthesized answer for '{query}' from Customer Space 01f13fe2c42f13c4a8f80254aab32c0f"
$$;

-- 3. Ops Helper
CREATE OR REPLACE FUNCTION workspace.databrickspractice.helper_genie_ops(query STRING)
RETURNS STRING
LANGUAGE PYTHON
COMMENT 'Helper agent for Targets, Fulfillment and HSE queries.'
AS $$
# Similar logic to sales helper
return f"Synthesized answer for '{query}' from Ops Space 01f13fe2ca67114cbe3d056765823125"
$$;
