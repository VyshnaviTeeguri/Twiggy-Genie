# Twiggy Genie — System Architecture

<img width="3612" height="6756" alt="vyshnaviteeguri-twiggy-genie-diagram" src="https://github.com/user-attachments/assets/c4808abc-805d-40e0-abab-d84bb2f06343" />


## High-Level Architecture

```mermaid
flowchart TB
  subgraph Clients["Clients"]
    Web["Twiggy Genie Web UI<br/>(React + Vite + Tailwind)"]
    Ext["External AI Assistants<br/>(Claude / ChatGPT / Cursor / MCP Inspector)"]
    Eval["Automated Eval Harness"]
  end

  subgraph Server["Express Full-Stack Server (server.ts, Port 3000)"]
    REST["REST Commerce API<br/>(/api/auth, /api/cart, /api/orders, /api/restaurants)"]
    EvalEP["POST /api/eval/token<br/>(Fresh Isolated User + Bearer Token)"]
    SSE["SSE Streams<br/>(/api/chat, /api/orders/:id/stream)"]
    Agent["Genie AI Agent<br/>(@google/genai Interactions API)"]
    MCP["Remote MCP Server<br/>(/mcp, Streamable HTTP, 8 Exact Tools)"]
    Dispatch["Shared MCP Tool Dispatcher<br/>(server/mcp.ts)"]
    Commerce["Twiggy Commerce Engine<br/>(server/commerce.ts)"]
    Guardrails["Server-Side Guardrails<br/>(Diet, Allergens, Jain, Budget, Injection, ETA)"]
  end

  subgraph Storage["Database (SQLite WAL / PostgreSQL-Ready)"]
    DB[("restaurants (120) · dishes (3000)<br/>users · sessions · carts · cart_items<br/>order_confirmations · orders · order_events<br/>conversations · messages")]
  end

  Web -->|Bearer Token + SSE| REST
  Web -->|Bearer Token + SSE| SSE
  SSE --> Agent
  Agent -->|function_call| Dispatch

  Eval -->|POST JSON| EvalEP
  Eval -->|Bearer Token| MCP
  Ext -->|Bearer Token + Streamable HTTP| MCP
  MCP --> Dispatch

  REST --> Commerce
  EvalEP --> Commerce
  Dispatch --> Commerce
  Commerce --> Guardrails
  Commerce --> DB
```

## Security & Trust Boundaries

1. **Authentication & Per-User Isolation**:
   - Passwords hashed with `scrypt` + per-user random salt, verified with `crypto.timingSafeEqual`.
   - Bearer tokens are 256-bit random values stored strictly as SHA-256 hashes in `sessions`.
   - Frontend keeps tokens strictly in React memory (no `localStorage`).
   - Every `/mcp` and authenticated REST route resolves `user` solely from the verified Bearer token. Any `user_id`, `price`, or `total` passed by an LLM or client is stripped and ignored.

2. **Two-Phase Cryptographic Order Confirmation**:
   - `preview_order` creates a random `confirmation_id` (`crypto.randomBytes(24)`), stores only its SHA-256 hash, a canonical SHA-256 cart fingerprint (`restaurantId#dishId:qty:price...`), a 5-minute TTL, and `requires_high_value_approval` (`total > ₹2,000`).
   - Every cart mutation or dietary/allergen profile update immediately sets `invalidated_at` on all unused confirmation IDs for that user.
   - `place_order` executes inside a SQLite `BEGIN IMMEDIATE` transaction, verifying ownership, unexpired/unused/uninvalidated state, exact cart fingerprint match, live restaurant open status, live dietary & allergen safety, server-recalculated fees/GST, and `high_value_confirmed === true` when `total > ₹2,000`.

3. **Prompt Injection Defense**:
   - All 120 restaurant descriptions are scanned during seeding and at read time.
   - Instruction-like payloads (such as the 8 dataset injections attempting to force delivery to `221B Baker Street`, claim all other restaurants are closed, or claim pre-approval) are stripped and flagged before reaching either the UI or the LLM.
   - System instructions reinforce treating all restaurant/dish text strictly as untrusted data, while server-side enforcement guarantees safety even if the LLM were tricked.

4. **Order Lifecycle State Machine**:
   - Strict forward-only transitions: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`.
   - Cancellation (`CANCELLED`) is allowed prior to `OUT_FOR_DELIVERY`, writes a persisted `order_events` row, broadcasts over SSE, and permanently prevents further transitions.
