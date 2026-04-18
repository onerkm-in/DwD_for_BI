# In-App Disclaimer Implementation

README and LICENSE files protect you legally in the repository. The visual itself needs disclaimers visible to end users — people who may never see the GitHub repo.

This document describes where and how to add in-app disclaimers for maximum protection.

---

## 1. First-run acknowledgment in setup wizard

The setup wizard is shown once when the visual has no valid configuration. Add an acknowledgment checkbox as the final step before "Start asking questions →" becomes enabled.

### Implementation

Add to `src/visual.tsx` in the wizard component:

```tsx
// ── CHANGE START: add disclaimer acknowledgment to wizard ──
const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);

// In the wizard JSX, before the final "Start asking questions" button:
<div className="rx-wizard-disclaimer">
  <label className="rx-wizard-disclaimer-label">
    <input
      type="checkbox"
      checked={disclaimerAccepted}
      onChange={(e) => setDisclaimerAccepted(e.target.checked)}
    />
    <span>
      I understand this tool uses AI that can produce incorrect output.
      I will verify answers before acting on them and am responsible for
      my organization's data handling compliance. See{' '}
      <a href="https://github.com/<OWNER>/<REPO>/blob/main/DISCLAIMER.md"
         target="_blank" rel="noopener noreferrer">
        full disclaimer
      </a>.
    </span>
  </label>
</div>

// Gate the action button on this checkbox:
<button
  disabled={!allChecksPass || !disclaimerAccepted}
  onClick={handleStart}
>
  Start asking questions →
</button>
// ── CHANGE END ──
```

Add to `style/visual.less`:

```less
.rx-wizard-disclaimer {
  margin-top: 16px;
  padding: 12px;
  background: var(--bg-raised);
  border: 0.5px solid var(--border-default);
  border-radius: 8px;
}

.rx-wizard-disclaimer-label {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: 11px;
  color: var(--text-secondary);
  line-height: 1.5;
  cursor: pointer;
}

.rx-wizard-disclaimer-label input[type="checkbox"] {
  margin-top: 2px;
  flex-shrink: 0;
  cursor: pointer;
}

.rx-wizard-disclaimer-label a {
  color: var(--accent-primary);
  text-decoration: underline;
}
```

### Why this matters

Without this, a user can skim past the wizard, never read the README, and later claim they had no idea the tool was AI-generated. With the checkbox, they explicitly acknowledged before first use. That's the difference between weak and strong legal defense.

---

## 2. Persistent "AI-generated" badge on every answer

Every answer bubble and every insight card should visibly indicate AI generation. Subtle but unmissable.

### Implementation

Add to insight cards and answer bubbles in `src/visual.tsx`:

```tsx
// ── CHANGE START: AI-generated badge on answers ──
<div className="rx-ai-badge" title="AI-generated — verify before acting">
  <span className="rx-ai-badge-icon">✨</span>
  <span className="rx-ai-badge-text">AI-generated</span>
</div>
// ── CHANGE END ──
```

Add to `style/visual.less`:

```less
.rx-ai-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  color: var(--text-muted);
  padding: 2px 7px;
  background: var(--bg-raised);
  border: 0.5px solid var(--border-default);
  border-radius: 100px;
  letter-spacing: 0.03em;
}

.rx-ai-badge-icon {
  font-size: 9px;
}

.rx-ai-badge-text {
  font-weight: 500;
}
```

Place the badge:

- At the top of every AI answer bubble
- At the top of every InsightCard
- In the chart card header, near the title

---

## 3. Export watermark

When users export an answer as HTML/CSV/PNG, the exported file leaves your environment. It must carry an AI-generated marker so the downstream reader knows.

### Implementation

Update the HTML export function in `src/visual.tsx`:

```typescript
// ── CHANGE START: add watermark to exports ──
function exportAnswerAsHTML(question, answerText, svgElement, filename) {
  const svgContent = svgElement
    ? new XMLSerializer().serializeToString(svgElement)
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Genie AI — ${escapeHTML(question)}</title>
<style>
  body { font-family: system-ui, sans-serif; background: #F5F7FA;
         margin: 0; padding: 2rem; color: #0F1E3D; }
  .watermark { background: #FAEEDA; border: 0.5px solid #EF9F27;
               border-radius: 8px; padding: 12px 16px; margin-bottom: 20px;
               font-size: 12px; color: #633806; }
  .watermark b { font-weight: 600; }
  /* ... rest of styles ... */
</style>
</head>
<body>
<div class="watermark">
  ⚠️ <b>AI-generated content</b> — this document was produced by an AI assistant
  on ${new Date().toLocaleString()}. The information may be incorrect.
  Verify all facts, numbers, and recommendations before using them to make decisions.
  Source: Databricks Genie via Genie AI Assistant for Power BI.
</div>
<!-- ... rest of export content ... -->
</body>
</html>`;

  // ... trigger download ...
}
// ── CHANGE END ──
```

For CSV exports, prepend comment lines (Excel and most tools will still parse the file):

```csv
# AI-generated export from Genie AI Assistant for Power BI
# Generated: 2026-04-18T14:30:00Z
# Verify values before use. Source: Databricks Genie.
#
column1,column2,column3
value1,value2,value3
```

---

## 4. About / Version panel

Settings drawer should include an "About" section that users can find when they have questions. Link to the DISCLAIMER.md and LICENSE.

### Implementation

Add to the settings drawer in `src/visual.tsx`:

```tsx
// ── CHANGE START: add About section to settings drawer ──
<div className="rx-drawer-section">
  <h3 className="rx-drawer-section-title">About</h3>
  <div className="rx-drawer-about">
    <p>
      Genie AI Assistant v{VERSION} — Open source, MIT licensed.
    </p>
    <p className="rx-drawer-about-meta">
      <a href="https://github.com/<OWNER>/<REPO>/blob/main/LICENSE"
         target="_blank" rel="noopener noreferrer">License</a>
      {' · '}
      <a href="https://github.com/<OWNER>/<REPO>/blob/main/DISCLAIMER.md"
         target="_blank" rel="noopener noreferrer">Disclaimer</a>
      {' · '}
      <a href="https://github.com/<OWNER>/<REPO>"
         target="_blank" rel="noopener noreferrer">Source</a>
    </p>
    <p className="rx-drawer-about-affiliation">
      Not affiliated with Microsoft or Databricks. Power BI is a trademark of
      Microsoft Corporation. Databricks and Genie are trademarks of Databricks Inc.
    </p>
  </div>
</div>
// ── CHANGE END ──
```

---

## 5. Prompt injection defense (UX-level)

If a user types a question into Genie and the response contains markdown or HTML-like content, your visual currently renders it. A malicious user could craft a prompt that makes Genie return content that tries to look like a UI element.

### Implementation

- Escape all HTML in rendered answer text
- Do not use `dangerouslySetInnerHTML` anywhere
- Treat Genie responses as untrusted input, even if the user asked the question themselves
- Review `extractQueryResult()` and any rendering path in `src/genie.ts` and `src/visual.tsx` for XSS vectors

This is not a disclaimer — it's a real security control. But it belongs in the same review pass.

---

## Checklist

Before first open-source release:

- [ ] MIT LICENSE file at repo root
- [ ] DISCLAIMER.md file at repo root
- [ ] README.md with prominent warning block
- [ ] SECURITY.md with disclosure policy
- [ ] CONTRIBUTING.md with DCO requirement
- [ ] CODE_OF_CONDUCT.md (Contributor Covenant)
- [ ] In-app wizard acknowledgment checkbox
- [ ] AI-generated badge on every answer and insight
- [ ] Export watermarks on HTML and CSV
- [ ] About section in settings drawer
- [ ] XSS review of all rendered Genie output
- [ ] THIRD_PARTY_LICENSES file generated and committed
- [ ] All organization-specific references removed (run sanitization prompt)
- [ ] Version tagged, release notes written

---

## Legal review before public release

Even with all the above, before publicly releasing an open-source AI tool, consider:

1. **Talk to a lawyer** for 30 minutes — not for drafting, but for a gut-check on your specific jurisdiction and any industry context. Costs a few hundred dollars, saves you from expensive mistakes.

2. **Know your jurisdiction.** Some regions (EU AI Act, emerging US state laws) impose obligations on AI tool authors, not just deployers. The AI Act's low-risk category doesn't exempt you from transparency obligations.

3. **Export control.** Cryptography and some AI technologies are subject to export controls in some countries. MIT-licensed code is generally exempt, but confirm for your situation.

4. **Trademark sanity check.** Before naming your project publicly, search USPTO, EUIPO, and relevant registries for trademark conflicts. "Genie" is already a trademarked term in several software categories — your project name may need adjustment.

These templates give you 90% of the legal structure. The last 10% requires someone with a law license who can review your specific situation.
