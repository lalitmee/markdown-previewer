---
date: 2026-12-17
status: Approved
tags: [tables, code, gfm]
---

# Tables, Task Lists & Code Blocks

## Wide Table (Resize, Hide, Filter & Expand)

| Service | Runtime | Owner | Region | Latency P95 | Status | Notes |
| :--- | :--- | :--- | :---: | ---: | :---: | :--- |
| Gateway | Kong 3.8 | Platform | us-east-1 | 12 ms | Healthy | Strips client identity headers |
| Web UI | Next.js 15 | Frontend | us-east-1 | 84 ms | Healthy | SSR + streaming responses |
| Analytics API | FastAPI 0.115 | Data Eng | us-east-1 | 145 ms | Healthy | Scoped DB + job cancellation |
| Model Proxy | LiteLLM | AI Infra | us-west-2 | 410 ms | Degraded | Elevated upstream queue depth |
| Auth Service | Spring Boot | Identity | us-east-1 | 28 ms | Healthy | Authoritative permission check |

## GFM Task List

- [x] Interactive column resize and hide controls
- [x] Fullscreen table modal with column filtering
- [ ] Export to standalone HTML and PDF

## Syntax-Highlighted Code

```python
async def cancel_stale_jobs(user_id: str, scope: str) -> int:
    jobs = await fetch_active_jobs(user_id)
    cancelled = [j for j in jobs if j.scope != scope]
    for job in cancelled:
        await job.cancel()
    return len(cancelled)
```

```bash
pnpm check
```
