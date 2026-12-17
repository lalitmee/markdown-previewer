---
date: 2026-12-17
status: Approved
tags: [architecture, diagrams, mermaid, data-flow]
---

# Architecture, Data Flow & Free-Flow Diagrams

Use this file to test dark-mode & light-mode contrast across all major Mermaid diagram types.

## Cloud Architecture (`architecture-beta`)

```mermaid
architecture-beta
  group edge(cloud)[Edge & Gateway]
  service browser(internet)[Browser] in edge
  service kong(server)[Kong Gateway] in edge

  group core(cloud)[Application Core]
  service web(server)[Next.js UI] in core
  service api(server)[FastAPI] in core
  service db(database)[PostgreSQL] in core

  browser:R --> L:kong
  kong:R --> L:web
  kong:B --> T:api
  api:R --> L:db
```

## Data Flow (`flowchart LR` with Subgraphs)

```mermaid
flowchart LR
  subgraph Client["Client Layer"]
    UI["Web App"]
    CLI["CLI Tool"]
  end

  subgraph Ingest["Ingestion Pipeline"]
    GW["API Gateway"]
    Q[("Event Queue")]
    W["Stream Worker"]
  end

  subgraph Store["Storage"]
    PG[("Postgres")]
    CH[("ClickHouse")]
  end

  UI --> GW
  CLI --> GW
  GW --> Q --> W
  W --> PG
  W --> CH
```

## State Machine (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Running: Worker claims job
  Running --> Completed: Result persisted
  Running --> Cancelled: Scope changed
  Running --> Failed: Upstream timeout
  Failed --> Queued: Auto-retry
  Completed --> [*]
  Cancelled --> [*]
```

## Mindmap (`mindmap`)

```mermaid
mindmap
  root((Markdown Previewer))
    Front Matter
      YAML
      TOML
      JSON
    Diagrams
      Architecture
      Data Flow
      Sequence & ER
    Tables
      Auto-fit Columns
      Alignment
      Filtering
    Exports
      Standalone HTML
      Vector PDF
```

## Timeline (`timeline`)

```mermaid
timeline
  title Release Milestones
  2026-Q1 : Core Markdown & GFM
          : Live Split Editor
  2026-Q2 : Interactive Tables
          : Mermaid Diagrams
  2026-Q3 : Front Matter & Plan Views
          : LaTeX Math & Folder Filter
```

## Class Diagram (`classDiagram`)

```mermaid
classDiagram
  class Document {
    +String path
    +String rawText
    +render(theme) String
  }
  class FrontMatter {
    +String format
    +Object data
    +toHtml(style) String
  }
  class Plan {
    +String title
    +Todo[] todos
    +toHtml(style) String
  }
  Document --> FrontMatter : parses
  Document --> Plan : detects
```
