# PepPulse Vocabulary Guide

> **Last updated:** 2026-05-07
>
> A short, opinionated glossary that keeps PepPulse copy consistent across
> docs, the visual UI, marketing, demo decks, and forum write-ups. Use this
> when you're not sure which word to pick.

---

## Why this exists

Earlier copy mixed "tool", "project", "the visual", and "PepPulse"
interchangeably. Live user feedback flagged the disclaimer as **"scary"** and
the self-reference as **"is it even called a tool?"** This guide locks the
vocabulary so every surface speaks with the same voice.

---

## Core terms — when to use which

| Term | Use when… | Don't use when… | Example |
|------|-----------|-----------------|---------|
| **PepPulse** | Viewer-facing, brand, product narrative, executive decks, README hero blurbs, disclaimer intros, marketing pages | The reader is a Power BI tenant admin who needs the platform-class noun | "PepPulse summarizes the data already bound to your report." |
| **the visual** | Technical / developer / contributor docs, code comments, ADRs, internal HANDOVER notes, places where you're describing implementation | Talking to a non-technical viewer or executive | "The visual reads the DataView, then sends a context string to the backend." |
| **the product** | Roadmap, GTM, release notes summaries — when you need a generic noun and "PepPulse" would be repetitive | First mention in a doc; introduce the brand name first | "The product ships behind a feature gate by default." |
| **custom visual** | Microsoft-platform contexts (PBI tenant admin, AppSource, Fabric capacity), install/distribution docs | Talking about features once installed | "Import the custom visual via **…** → **Import a visual from a file**." |
| **Power BI custom visual** | First mention in a long-form doc, when the audience may not know what category PepPulse is | Repeated mentions inside the same doc | "PepPulse is a Power BI custom visual that embeds AI-driven analytics." |

---

## Terms to avoid for self-reference

| Avoid | Why | Use instead |
|-------|-----|-------------|
| **tool** | Generic, undermines product framing, was flagged by live user feedback as confusing | **PepPulse** (brand) or **the visual** (technical) |
| **project** | OK for the open-source repo / community framing, but not for product-facing docs aimed at viewers | **PepPulse** in product docs; "the project" only inside CONTRIBUTING / governance docs |
| **app** | Power BI uses "app" for its own concept (Power BI apps); will confuse PBI users | **the visual** or **PepPulse** |
| **plugin** | PBI extension model is officially "custom visual", not "plugin" | **custom visual** |
| **add-in** | Microsoft Office uses "add-in"; wrong category for PBI | **custom visual** |
| **dashboard** | PBI uses "dashboard" for its own concept (pinned tile collection in the service) | **the visual** or **the report visual** |

---

## When "tool" is OK

"Tool" is fine when referring to **external** tools that PepPulse interacts
with or is built on top of:

- "Power BI is a Microsoft tool for…"
- "Databricks Genie is a natural-language tool…"
- "AI coding tools (GitHub Copilot, Claude) assisted with portions of the
  code."
- "The pbiviz **tool** (powerbi-visuals-tools) packages the visual."

The rule: if the noun refers to **something PepPulse uses**, "tool" is fine.
If it refers to **PepPulse itself**, swap to PepPulse / the visual / the
product.

---

## Voice & tone

- **Action-positive, not warning-negative.** Prefer "verify numbers in
  critical workflows" over "do not use as the sole basis for…"
- **Name what it does first.** Lead with the capability ("summarize and
  explore your bound data"), then any caveat.
- **Acknowledge the escape hatch.** When discussing AI accuracy, mention
  Section H + Custom SQL Mode as the deterministic path — never leave the
  reader thinking "AI might be wrong" without "and here's the high-stakes
  alternative."
- **Pharma-warning vocabulary stays in DISCLAIMER.md.** "Medical",
  "regulatory", "sole basis" remain in the legal full-text where they
  belong; first-touch surfaces (README hero, in-visual banners) use the
  warmer one-line version.

---

## Quick checklist before merging copy

1. Is "tool" referring to PepPulse itself? → swap to PepPulse / the visual.
2. Is "project" appearing in viewer-facing copy? → swap to PepPulse.
3. Does the warning lead with "don't" / "can't" / "shouldn't"? → reframe to
   "verify" / "treat as starting point" / "pair with".
4. Is the deterministic SQL escape hatch acknowledged when AI accuracy is
   discussed? → if not, add "Section H + Custom SQL Mode" mention.
5. Is the brand introduced before the technical noun on first mention? → if
   not, lead with **PepPulse**, follow with **(a Power BI custom visual)**.
