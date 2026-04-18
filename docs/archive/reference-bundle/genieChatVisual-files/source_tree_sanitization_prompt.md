# Source Tree Sanitization Prompt

Paste this prompt into Claude Code from your project root. It scans every file for organizational references and replaces them with generic placeholders or runtime configuration.

---

```
Act as a senior engineer performing a sanitization pass on this codebase.

GOAL
Make the entire source tree tenant-agnostic. No organization name, logo,
branded color value, real email, real workspace URL, or real PAT token
should appear hardcoded anywhere in source code. All organization identity
must enter the system only at runtime via:

1. Format pane settings (Power BI)
2. Database list-of-values (LOV) responses
3. User-configurable fields in the setup wizard
4. Environment variables (for proxy/infrastructure)

SCAN SCOPE
Read every file under these paths, including subdirectories:
- genieChatVisual/src/
- genieChatVisual/style/
- genieChatVisual/capabilities.json
- genieChatVisual/pbiviz.json
- tools/
- Any .md, .ts, .tsx, .less, .json, .mjs, .js files at project root

PATTERNS TO FIND AND REPORT

1. Organization name references
   - Any organization name, parent company name, subsidiary, or brand name
   - Product names owned by the organization
   - Internal project codenames
   - Report on every occurrence — do not auto-replace without review

2. Real email addresses
   - Any pattern matching an email (/\S+@\S+\.\S+/)
   - Classify each as: placeholder (ok to keep), team email (replace with generic),
     or personal email (replace with placeholder)
   - Flag: admin@databricks.local is a stock pbiviz scaffold placeholder — fine to
     replace with a real team email in pbiviz.json but do NOT replace it in docs
     or code comments that reference it as an example

3. Real workspace URLs
   - Patterns: *.databricks.com, *.azuredatabricks.net, *.cloud.databricks.com
   - If URL contains a real workspace ID (format: adb-<digits>.<digit>.azuredatabricks.net),
     flag as potentially sensitive
   - If URL is a documented placeholder (e.g., adb-1234567.8.azuredatabricks.net,
     adb-xxxx.azuredatabricks.net), leave as-is

4. Real tokens
   - Any literal string starting with "dapi" followed by 32+ hex characters
   - Any variable named TOKEN, PAT, SECRET, KEY, API_KEY with a string assignment
     longer than 10 characters (excluding placeholders like "dapi...", "<YOUR_TOKEN>")
   - Any environment variable usage that might have a committed default value

5. Real phone numbers or personal identifiers
   - Phone number patterns (including +1, +44 international formats)
   - Any employee ID or user ID patterns

6. Internal hostnames, IP addresses
   - Any non-public IP (10.*.*.*, 172.16-31.*.*, 192.168.*.*, 127.*)
   - Any hostname with an organization domain suffix

7. Organization-specific business data in sample/test data
   - If sample datasets contain real customer names, product codes, SKUs,
     or other potentially sensitive values, flag the file

8. Hardcoded brand colors
   - Any hex color outside the agreed generic palette (see OUTPUT FORMAT below)
   - Any color in a comment claiming to be a specific brand's color

OUTPUT FORMAT

## Summary
- Total files scanned: N
- Files with findings: N
- Critical findings (real secrets): N
- Medium findings (org names in source): N
- Low findings (placeholders to standardize): N

## Per-file findings (grouped by severity)

### Critical — real secrets in source
For each:
- **File:** path:line
- **Finding:** what was found (redacted in the report itself — do not echo the
  actual secret value back)
- **Why it's sensitive:** concrete reason
- **Recommended fix:** exact change to make
- **Replacement value:** what to substitute (for non-secret context values)

### Medium — org references hardcoded
For each:
- **File:** path:line
- **Current code:**
  ```
  [exact line, quoted]
  ```
- **Finding:** what org reference is present
- **Recommended fix:**
  ```
  [replacement code]
  ```
- **Migration path:** how org identity re-enters at runtime (format pane, LOV,
  env var, or setup wizard field)

### Low — placeholders and comments
For each:
- **File:** path:line
- **Note:** what to standardize
- **Suggested text:** generic replacement

## Global replacements to execute
Numbered list of sed-style or find-and-replace operations that are safe to
apply in bulk (no context-dependent decisions needed).

Example format:
1. In genieChatVisual/pbiviz.json: replace "author.name": "Databricks Explorer"
   with "author.name": "<YOUR_TEAM_NAME>"
2. In genieChatVisual/pbiviz.json: replace "author.email": "admin@databricks.local"
   with "author.email": "<YOUR_TEAM_EMAIL>"

## Runtime configuration surface
List the settings/env vars where org-specific values MUST enter at runtime.
These are the legitimate tenant-customization points:

- Format pane settings (from src/settings.ts):
  - accentColorOverride — for brand color
  - [list others that carry org identity]
- Proxy environment variables:
  - INJECT_TOKEN — Databricks PAT (never in source)
  - VISUAL_ENABLED — operator kill switch
- Databricks LOV query results — for any dynamic organizational dropdown values

## Tenant-agnostic checklist for future commits
Provide a 10-item checklist that the developer can run through before any PR to
prevent re-introduction of org-specific values.

RULES
- Do not modify any file without explicit approval. Produce a report only.
- Never echo a real token or secret value in the output. Mask as "dapi****" or
  "[REDACTED-32-CHARS]".
- Sample data that is clearly public (e.g., Superstore demo dataset names like
  "Kelly Williams", "Anna Andreadi") is NOT a finding — flag it as "public
  demo data" and move on.
- Variable names that coincidentally match org patterns (e.g., a variable
  named "pepper" in an unrelated context) are not findings.
- Distinguish between code (must be sanitized) and documentation (can reference
  organization name for context if appropriate).

DEFAULT GENERIC PALETTE (use these for any brand color replacement)
--accent-primary: #0096D6    (rich blue)
--accent-send: #28458E       (deep navy)
--accent-teal: #00B4A6       (peacock teal)
--bg-base: #F5F7FA           (light)
--bg-surface: #FFFFFF
Corresponding dark mode tokens exist in style/visual.less under .dark class.

These are general enterprise-analytics colors with no organizational ownership.
They are the intended default. Any organization override happens at runtime
via accentColorOverride setting, never by editing source.

Start the scan now.
```

---

## How to use this prompt

**From your project root:**

```bash
cd path/to/your/project
claude
```

Paste the entire prompt above. Claude Code will read every file and produce a report — it won't modify anything until you explicitly approve each finding.

**Review phase:**
Go through the Critical section first. Any real secrets (tokens, real URLs tied to a specific tenant) need rotation if they've been committed — don't just delete from source, revoke the credential itself.

**Apply phase:**
After reviewing the report, ask Claude Code:

```
Apply the global replacements from section "Global replacements to execute"
only. Show me each change as a diff before writing. Skip Critical findings —
I'll handle those manually after rotating credentials.
```

**Verification phase:**
After changes, re-run the same sanitization prompt. A clean second pass should show zero findings. If anything reappears, you have an automated process (CI/CD, templating) that reintroduces it — fix that process, not the file.

**Keep forever:**
Add the "Tenant-agnostic checklist for future commits" from the report into your repo as `CONTRIBUTING.md` or a pre-commit hook checklist. This prevents re-introduction.
