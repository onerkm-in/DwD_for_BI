"""
09_settings.py — Explore Workspace Settings, Security & Notifications
Covers: IP Access Lists, Notification Destinations, Workspace Conf, Token Settings
API Ref: https://docs.databricks.com/api/workspace/ipaccesslists
"""

from utils import api_get, pretty

# ────────────────────────────────────────────────
# 1. IP ACCESS LISTS
# ────────────────────────────────────────────────
print("=" * 60)
print("SETTINGS — IP Access Lists")
print("=" * 60)
try:
    ip_lists = api_get("/api/2.0/ip-access-lists")
    for ip in ip_lists.get("ip_access_lists", []):
        print(f"  {ip['list_id']:<30}  {ip['label']:<30}  Enabled: {ip.get('enabled')}")
except Exception as e:
    print(f"  IP Access Lists: {e}")

# ────────────────────────────────────────────────
# 2. NOTIFICATION DESTINATIONS
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("SETTINGS — Notification Destinations")
print("=" * 60)
try:
    notifs = api_get("/api/2.0/notification-destinations")
    for n in notifs.get("notification_destinations", []):
        print(f"  {n.get('id','?'):<30}  {n.get('display_name','?'):<30}  Type: {n.get('destination_type','?')}")
except Exception as e:
    print(f"  Notification Destinations: {e}")

# ────────────────────────────────────────────────
# 3. WORKSPACE CONF — Key workspace flags
# ────────────────────────────────────────────────
print("\n" + "=" * 60)
print("WORKSPACE CONF — Key Configuration Flags")
print("=" * 60)
keys = [
    "enableTokensConfig",
    "enableIpAccessLists",
    "enableProjectTypeInWorkspace",
    "enableNotebookTableClipboard",
    "enableDatabricksAutologging",
]
try:
    conf = api_get("/api/2.0/workspace-conf", params={"keys": ",".join(keys)})
    for k, v in conf.items():
        print(f"  {k:<45}  {v}")
except Exception as e:
    print(f"  Workspace Conf: {e}")
