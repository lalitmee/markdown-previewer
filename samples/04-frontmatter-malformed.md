---
title: Unterminated array example
tags: [one, two
status: Draft
---

# Malformed Front Matter Fallback

Because the YAML front matter above has a syntax error (`[one, two` is missing its closing `]`), the renderer safely falls back to a collapsible raw source block instead of breaking into a setext heading or crashing the preview.

All body content below continues to render normally.
