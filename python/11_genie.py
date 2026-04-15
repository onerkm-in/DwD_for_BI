"""
11_genie.py — Explore Databricks AI/BI Genie API
Covers: Start conversation, send message, poll for result
Genie Room: https://<your-workspace>.cloud.databricks.com/genie/rooms/<your-genie-space-id>
API Ref: https://docs.databricks.com/api/workspace/genie
"""

import time
from utils import api_get, api_post, pretty

SPACE_ID = "<your-genie-space-id>"
BASE     = f"/api/2.0/genie/spaces/{SPACE_ID}"

# ────────────────────────────────────────────────
# 1. START A CONVERSATION
# ────────────────────────────────────────────────
print("=" * 60)
print("GENIE — Start Conversation")
print("=" * 60)

USER_QUESTION = (
    "[Power BI Context]\n"
    "• Category: Technology\n"
    "• Region: West\n\n"
    "User question: What are the top 3 sub-categories by profit in the West region?"
)

start_resp = api_post(f"{BASE}/start-conversation", payload={"content": USER_QUESTION})
CONV_ID = start_resp.get("conversation_id") or start_resp.get("conversation", {}).get("id")
MSG_ID  = start_resp.get("message_id")      or start_resp.get("message", {}).get("id")
print(f"  Conversation ID : {CONV_ID}")
print(f"  Message ID      : {MSG_ID}")

# ────────────────────────────────────────────────
# 2. POLL FOR RESULT
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("GENIE — Polling for Response…")
print("=" * 60)

MAX_ATTEMPTS = 40
for attempt in range(MAX_ATTEMPTS):
    time.sleep(1.5)
    msg_resp = api_get(f"{BASE}/conversations/{CONV_ID}/messages/{MSG_ID}")
    status   = (msg_resp.get("status") or "").upper()
    print(f"  Attempt {attempt+1:2d} → Status: {status}")
    if status in ("COMPLETED", "FAILED", "CANCELLED"):
        break

print()
if status == "COMPLETED":
    # Extract text response
    text = None
    sql  = None
    for att in msg_resp.get("attachments", []):
        if att.get("text", {}).get("content"):
            text = att["text"]["content"]
        if att.get("query", {}).get("query"):
            sql = att["query"]["query"]

    if not text and msg_resp.get("content"):
        text = msg_resp["content"]

    print("GENIE RESPONSE:")
    print("-" * 60)
    print(text or "(no text response)")
    if sql:
        print("\nGenerated SQL:")
        print("-" * 60)
        print(sql)
else:
    print(f"Genie did not complete successfully. Final status: {status}")
    print(pretty(msg_resp))

# ────────────────────────────────────────────────
# 3. FOLLOW-UP: List all conversations in this space
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("GENIE — All Conversations in Space")
print("=" * 60)
try:
    convs = api_get(f"{BASE}/conversations")
    for c in convs.get("conversations", []):
        print(f"  {c.get('id','?')[:20]}  Title: {c.get('title','?')[:50]}")
except Exception as e:
    print(f"  Could not list conversations: {e}")

# ────────────────────────────────────────────────
# 4. SEND A FOLLOW-UP MESSAGE
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("GENIE — Send Follow-up Message")
print("=" * 60)
follow_up = api_post(
    f"{BASE}/conversations/{CONV_ID}/messages",
    payload={"content": "Now show me the same for the East region."}
)
FU_MSG_ID = follow_up.get("id") or follow_up.get("message_id")
print(f"  Follow-up message ID: {FU_MSG_ID}")

for attempt in range(MAX_ATTEMPTS):
    time.sleep(1.5)
    fu_resp = api_get(f"{BASE}/conversations/{CONV_ID}/messages/{FU_MSG_ID}")
    fu_status = (fu_resp.get("status") or "").upper()
    print(f"  Attempt {attempt+1:2d} → Status: {fu_status}")
    if fu_status in ("COMPLETED", "FAILED", "CANCELLED"):
        break

if fu_status == "COMPLETED":
    for att in fu_resp.get("attachments", []):
        if att.get("text", {}).get("content"):
            print("\nGENIE FOLLOW-UP RESPONSE:")
            print("-" * 60)
            print(att["text"]["content"])
