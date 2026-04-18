"""
11_genie.py - Explore Databricks AI/BI Genie API
Covers: Start conversation, send message, poll for result
API Ref: https://docs.databricks.com/api/workspace/genie
"""

import time

from config import GENIE_DEFAULT_SPACE_ID
from utils import api_get, api_post, pretty

SPACE_ID = GENIE_DEFAULT_SPACE_ID.strip()
BASE = f"/api/2.0/genie/spaces/{SPACE_ID}" if SPACE_ID else ""
MAX_ATTEMPTS = 40


def extract_text_and_sql(message: dict) -> tuple[str | None, str | None]:
    text = None
    sql = None

    for attachment in message.get("attachments", []):
        if attachment.get("text", {}).get("content"):
            text = attachment["text"]["content"]
        if attachment.get("query", {}).get("query"):
            sql = attachment["query"]["query"]

    if not text and message.get("content"):
        text = message["content"]

    return text, sql


def wait_for_message(conversation_id: str, message_id: str) -> dict:
    latest_response = {}
    for attempt in range(MAX_ATTEMPTS):
        time.sleep(1.5)
        latest_response = api_get(f"{BASE}/conversations/{conversation_id}/messages/{message_id}")
        status = (latest_response.get("status") or "").upper()
        print(f"  Attempt {attempt + 1:2d} -> Status: {status}")
        if status in ("COMPLETED", "FAILED", "CANCELLED"):
            return latest_response

    return latest_response


if not SPACE_ID:
    print("=" * 60)
    print("GENIE - Skipped")
    print("=" * 60)
    print("  Set GENIE_DEFAULT_SPACE_ID in .env to enable the Genie explorer.")
else:
    print("=" * 60)
    print("GENIE - Start Conversation")
    print("=" * 60)

    user_question = (
        "[Power BI Context]\n"
        "- Category: Technology\n"
        "- Region: West\n\n"
        "User question: What are the top 3 sub-categories by profit in the West region?"
    )

    start_response = api_post(f"{BASE}/start-conversation", payload={"content": user_question})
    conversation_id = start_response.get("conversation_id") or start_response.get("conversation", {}).get("id")
    message_id = start_response.get("message_id") or start_response.get("message", {}).get("id")

    print(f"  Conversation ID : {conversation_id}")
    print(f"  Message ID      : {message_id}")

    print("\n" + "=" * 60)
    print("GENIE - Polling for Response")
    print("=" * 60)

    message_response = wait_for_message(conversation_id, message_id)
    status = (message_response.get("status") or "").upper()

    if status == "COMPLETED":
        text, sql = extract_text_and_sql(message_response)
        print("\nGENIE RESPONSE:")
        print("-" * 60)
        print(text or "(no text response)")
        if sql:
            print("\nGenerated SQL:")
            print("-" * 60)
            print(sql)
    else:
        print(f"\nGenie did not complete successfully. Final status: {status or 'UNKNOWN'}")
        print(pretty(message_response))

    print("\n" + "=" * 60)
    print("GENIE - All Conversations in Space")
    print("=" * 60)
    try:
        conversations = api_get(f"{BASE}/conversations")
        for conversation in conversations.get("conversations", []):
            print(f"  {conversation.get('id', '?')[:20]}  Title: {conversation.get('title', '?')[:50]}")
    except Exception as error:
        print(f"  Could not list conversations: {error}")

    print("\n" + "=" * 60)
    print("GENIE - Send Follow-up Message")
    print("=" * 60)
    follow_up = api_post(
        f"{BASE}/conversations/{conversation_id}/messages",
        payload={"content": "Now show me the same for the East region."}
    )
    follow_up_message_id = follow_up.get("id") or follow_up.get("message_id")
    print(f"  Follow-up message ID: {follow_up_message_id}")

    follow_up_response = wait_for_message(conversation_id, follow_up_message_id)
    follow_up_status = (follow_up_response.get("status") or "").upper()
    if follow_up_status == "COMPLETED":
        follow_up_text, _ = extract_text_and_sql(follow_up_response)
        if follow_up_text:
            print("\nGENIE FOLLOW-UP RESPONSE:")
            print("-" * 60)
            print(follow_up_text)
    else:
        print(f"  Follow-up did not complete successfully. Final status: {follow_up_status or 'UNKNOWN'}")
