# LLM Cost Autopilot

## Architecture

```mermaid
flowchart TD
    Client[Client application] --> API

    subgraph P1["Phase 1 · Build the request path"]
        API["FastAPI · POST /v1/completions"] --> Router["Rules-based classifier<br/>Simple, moderate, or complex"]
        Config["Model registry<br/>Tier, capabilities, pricing, fallback"] --> Router
        Router --> Adapter["Unified provider adapter"]
        Adapter --> Model["Selected model"]
        Model --> Validate["Validate output and apply safety checks"]
        Adapter -->|Retryable provider error| Fallback["Configured fallback<br/>Within retry and time budgets"]
        Validate -->|Invalid output and retry available| Fallback
        Fallback --> Adapter
        Validate -->|Accepted| Log["Record result and usage"]
        Log --> Response["Return answer, model, cost, and latency"]
    end

    subgraph P2["Phase 2 · Add background quality checks"]
        DB[("SQLite<br/>Requests, model calls, verification jobs")]
        Worker["Python verification worker"] --> Premium["Get a premium reference answer"]
        Premium --> Score["Score with task checks or a judge"]
        Score --> Save["Save score and flag routing misses"]
    end

    Log -->|Save result and queue sampled requests| DB
    DB -->|Claim queued jobs| Worker
    Save --> DB

    subgraph P3["Phase 3 · Measure cost and quality"]
        Benchmark["Run the same test prompts through<br/>the router and the premium-only baseline"]
        Report["Dashboard<br/>Net savings, quality, fallback rate, and p95 latency"]
    end

    Benchmark -->|Routed requests| API
    Benchmark -->|Baseline costs and scores| Report
    DB -->|Usage and verification results| Report
    Save -.->|Reviewed failures inform rule updates| Router
```
