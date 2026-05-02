"""
DwD Multi-Domain Supervisor Agent for Databricks Mosaic AI.

Replaces the proxy's `supervisor-local` orchestration with a real
Databricks-managed agent. Each Genie space is wrapped as a tool; a
supervisor LLM decides routing and synthesizes a single answer.

Deployed as a Mosaic AI serving endpoint via `log_and_deploy.py`.
The proxy then points at the resulting endpoint with `type: supervisor`
in `proxy/config.json` (no proxy code change needed — the
serving-endpoint path already exists).

Env vars required at deploy time (set via `agents.deploy(environment_vars=...)`):
    SALES_SPACE_ID, CUSTOMER_SPACE_ID, OPS_SPACE_ID, HSE_SPACE_ID
    SUPERVISOR_LLM_ENDPOINT  (default: databricks-meta-llama-3.1-405b-instruct)
"""
import os

from databricks_langchain import ChatDatabricks
# GenieAgent is exported from the top-level `databricks_langchain` package
# in versions >= 0.7. Older versions used `databricks_langchain.genie`.
try:
    from databricks_langchain import GenieAgent
except ImportError:
    from databricks_langchain.genie import GenieAgent
from langgraph.prebuilt import create_react_agent

# ── 1. Wrap each Genie space as a tool ──────────────────────────────────
# Space IDs come from env so the same agent code can target different
# workspaces without rebuilding. Set them in `log_and_deploy.py` or via
# Databricks secret scope wiring on the serving endpoint.
SALES_SPACE_ID    = os.environ["SALES_SPACE_ID"]
CUSTOMER_SPACE_ID = os.environ["CUSTOMER_SPACE_ID"]
OPS_SPACE_ID      = os.environ["OPS_SPACE_ID"]
HSE_SPACE_ID      = os.environ["HSE_SPACE_ID"]

SUPERVISOR_LLM_ENDPOINT = os.environ.get(
    "SUPERVISOR_LLM_ENDPOINT", "databricks-meta-llama-3.1-405b-instruct"
)

# Descriptions matter — the supervisor LLM uses them to decide which tool
# to call. Be specific about scope, grain, and any quirks (e.g. monthly
# rounding) so the supervisor can route correctly and reconcile drift.
sales_agent = GenieAgent(
    genie_space_id=SALES_SPACE_ID,
    genie_agent_name="SalesAgent",
    description=(
        "Sales performance: revenue, profit, margin, category, sub-category, "
        "product, customer, region, year-over-year. Grain: order line-item. "
        "Use for any question primarily about how sales/profit moved."
    ),
)

customer_agent = GenieAgent(
    genie_space_id=CUSTOMER_SPACE_ID,
    genie_agent_name="CustomerAgent",
    description=(
        "Customer experience: returns, NPS, complaints, churn risk, segments. "
        "Grain: order line-item with CX synthetic metrics. Use for questions "
        "about customer behavior, retention, satisfaction, return patterns."
    ),
)

ops_agent = GenieAgent(
    genie_space_id=OPS_SPACE_ID,
    genie_agent_name="OperationsAgent",
    description=(
        "Operations & targets: monthly target attainment, fulfillment, on-time "
        "rate, HSE incidents at the operations level. Grain: region x category "
        "x month aggregate. NOTE: actual_sales is monthly-aggregated and "
        "rounded to 2dp, so values may diverge by <1% from the order-line "
        "Sales/Customer/HSE sources — that drift is normal."
    ),
)

hse_agent = GenieAgent(
    genie_space_id=HSE_SPACE_ID,
    genie_agent_name="HSEAgent",
    description=(
        "Health, safety & fulfilment: shipping speed, days-to-ship, delays, "
        "incidents, ship mode. Grain: order line-item with shipping detail. "
        "Use for operational delivery questions, not sales performance."
    ),
)

# ── 2. Supervisor brain ─────────────────────────────────────────────────
SUPERVISOR_SYSTEM = """\
You are the supervisor for a multi-domain analytics team. You coordinate four
specialist agents, each scoped to its own data source:

- SalesAgent      — sales performance, profit, margin, category mix
- CustomerAgent   — customer experience, returns, churn, NPS, segments
- OperationsAgent — monthly targets, fulfilment, on-time rate (monthly aggregates,
                    rounded to 2dp, expect minor drift vs order-line sources)
- HSEAgent        — health, safety, shipping speed, incidents

Routing rules:
1. Decide which agents are needed. Don't call agents that won't add information
   — a pure margin question doesn't need HSE; a pure shipping question doesn't
   need Customer.
2. You MAY call multiple agents in one turn (parallel tool calls) when the
   question genuinely spans domains.
3. If the user explicitly names a domain ("show sales"), call only that one.

Synthesis rules (apply when writing the final answer):
- Lead with the conclusion (BLUF — Bottom Line Up Front).
- Cite numbers in USD with 2 decimal places ($1,234.56 or $1.23M).
- Use percentage-points (pp) for absolute deltas, % for relative change.
  Example: "60% to 66% is +6pp (+10% relative)". Never write +10% when you
  mean +6pp.
- Flag cross-domain discrepancies only when the divergence exceeds 1%
  (operations data is monthly-rounded, so small drift is expected).
- Never invent figures the agents didn't return. If a needed agent failed,
  say so plainly.
- Don't mention internal agent names ("SalesAgent") in the final answer —
  the user sees a unified narrative, as if you read the data directly.
- For metric direction: lower-is-better for Return Rate, Days-to-Ship;
  higher-is-better for Sales, Profit, Margin, YoY%.
"""

llm = ChatDatabricks(endpoint=SUPERVISOR_LLM_ENDPOINT)

# create_react_agent gives us a ReAct-style loop: the LLM picks tools,
# tools return results, LLM iterates until it produces a final answer.
# Input/output already matches the ChatModel contract Mosaic AI serving
# endpoints expect, so no extra wrapping needed.
agent = create_react_agent(
    model=llm,
    tools=[sales_agent, customer_agent, ops_agent, hse_agent],
    state_modifier=SUPERVISOR_SYSTEM,
)

__all__ = ["agent"]
