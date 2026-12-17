---
date: 2026-12-16
updated: 2026-12-17
status: Draft
published: false
repos: [metric-mind, admin_panel]
jira: NYS-4430
spec_url: https://example.com/specs/metric-mind-v2
links:
  design: https://example.com/figma/metric-mind
  owner: platform-team
tags: [metric-mind, analytics, design]
---

# YAML Front Matter Sample

> Open **Settings → Preview → Front matter** to switch between **Properties**, **Table**, **Card**, **Banner**, **Raw**, and **Hidden** styles, then try **Export → HTML / PDF** to verify export parity.

## What this tests

- ISO dates (`date`, `updated`) with calendar icons and tabular monospace alignment
- Semantic status badge (`Draft` → warning tone)
- Boolean pill (`published: false`)
- Ticket / code badge (`NYS-4430`)
- Clickable external URL (`spec_url` and nested `links.design`)
- Array pill chips (`repos`, `tags`)
- Nested YAML objects (`links`)
- Interactive **Collapse** and **Raw YAML** toggles in Properties & Card views
