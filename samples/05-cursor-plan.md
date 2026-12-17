---
name: MetricMind Rollout Plan
overview: End-to-end checklist for shipping the Next.js, FastAPI, and Kong identity integration with full observability.
todos:
  - id: identity-contract
    content: Finalize Kong → Spring validation signed assertion format
    status: completed
  - id: csrf-strategy
    content: Implement CSRF token & origin checks for FastAPI mutations
    status: completed
  - id: job-cancellation
    content: Cancel active jobs when session business or geography scope changes
    status: in_progress
  - id: litellm-quotas
    content: Configure per-tenant rate limits and token budgets in LiteLLM
    status: in_progress
  - id: e2e-smoke
    content: Run staging smoke suite across Akamai → Kong → FastAPI
    status: pending
  - id: legacy-proxy
    content: Keep deprecated Spring analytics proxy route
    status: cancelled
isProject: false
---

## Architecture Notes

Open **Settings → Preview → Plan tasks** to switch between **Checklist**, **Board**, **Table**, **Compact**, and **Grouped** views, then test **Export → HTML / PDF**.

```mermaid
flowchart LR
  Browser --> Akamai --> Kong
  Kong --> NextJS["Next.js UI"]
  Kong --> FastAPI["FastAPI Service"]
  FastAPI --> LiteLLM
```

```js
export function verifyAssertion(token, audience) {
  if (!token) throw new Error('Missing gateway assertion');
  return { audience, verified: true };
}
```
