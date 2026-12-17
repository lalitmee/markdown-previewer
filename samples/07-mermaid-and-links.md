---
date: 2026-12-17
status: Draft
tags: [mermaid, links, anchors]
---

# Mermaid Diagrams & Document Links

## Quick Jump

- [Sequence Diagram](#sequence-diagram)
- [Entity Relationship Diagram](#entity-relationship-diagram)
- Related sample: [YAML Front Matter Sample](01-frontmatter-yaml.md)
- Related sample: [Cursor Plan Sample](05-cursor-plan.md)

## Sequence Diagram

Click any rendered diagram to open the zoom modal, or hover to download as SVG.

```mermaid
sequenceDiagram
  actor User
  participant Kong
  participant Spring
  participant FastAPI
  User->>Kong: HTTPS Request (Cookie)
  Kong->>Spring: Validate session & permissions
  Spring-->>Kong: Signed short-lived assertion
  Kong->>FastAPI: Forward trusted assertion
  FastAPI-->>User: Scoped analytics response
```

## Entity Relationship Diagram

```mermaid
erDiagram
  USER ||--o{ JOB : submits
  JOB ||--o{ RESULT : produces
  USER {
    string id PK
    string business_unit
  }
  JOB {
    string id PK
    string status
    string scope
  }
```
