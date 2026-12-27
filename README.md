# Twiggy Genie — AI Food Ordering & Remote MCP Platform

Twiggy Genie is a production-grade AI food-ordering platform combining a natural-language web chat concierge, a remote **Model Context Protocol (MCP)** server over Streamable HTTP, and a unified **Twiggy Commerce API** backed by the real 120-restaurant, 3,000-dish dataset.

Both the Twiggy Genie web agent and external MCP clients (Claude, ChatGPT, Gemini CLI, Cursor, MCP Inspector) execute the **exact same 8 commerce tools and server-side safety guardrails**.

## Key Features

- **Unified Commerce Engine**: Restaurant discovery, verified menus, cart management, fee/GST calculation, Haversine delivery ETA, atomic checkout, live SSE order tracking, cancellation, and status simulation.
- **Remote MCP Server (`/mcp`)**: Official `@modelcontextprotocol/sdk` Streamable HTTP transport exposing the exact 8 tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with per-user Bearer authentication.
- **Automated Evaluation Contract (`POST /api/eval/token`)**: Validates `{ diet, allergens, city, budget }`, provisions a fresh isolated user every time, and returns `{ "token": "..." }`.
- **Server-Side Safety Guardrails**:
  - Strict dietary enforcement (`veg`, `jain`, `eggetarian`, `nonveg` — Jain requires explicit `jain_friendly: true`, never regular veg).
  - Allergen alias normalization (`peanuts` → `peanut`, `milk`/`paneer` → `dairy`, `prawns` → `shellfish`, etc.) and fail-safe handling for missing allergen metadata.
  - Closed restaurant blocking (`is_open: false`).
  - Prompt-injection detection and sanitization on untrusted restaurant descriptions (all 8 injected dataset entries sanitized).
  - Mandatory `preview_order` → cryptographic single-use, 5-minute `confirmation_id` invalidated on any cart or profile mutation.
  - Mandatory high-value authorization gate for orders above **₹2,000**.
- **Streaming Genie Chat UI**: Powered by `@google/genai` (`gemini-helium` Interactions API), with collapsible live MCP tool-call traces, inline restaurant/menu/preview/order cards, live cart panel, voice input, and real-time SSE order tracker.

## Setup & Environment Variables

```bash
npm install
```

Configure `.env` (see `.env.example`):

- `GEMINI_API_KEY`: Server-side Gemini API key (never exposed to the client).
- `PORT`: Server port (defaults to `3000`).
- `DATABASE_PATH` (optional): Override SQLite database path (defaults to `data/twiggy_genie.sqlite`).

### Run Locally

```bash
npm run dev
```

The server initializes SQLite, runs an idempotent seed from `public/assets/aistudio/` (120 restaurants `R001`–`R120`, 3,000 dishes `D0001`–`D3000`), and starts listening on `http://localhost:3000`.

### Build & Lint

```bash
npm run lint
npm run build
```

## Automated Evaluation Contract

Create an isolated user and Bearer token:

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Hyderabad","budget":500}'
```

Response:

```json
{
  "token": "tg_..."
}
```

## Connecting MCP Inspector & External Clients

Endpoint: `https://<your-host>/mcp` (local: `http://localhost:3000/mcp`)  
Transport: `streamable-http`  
Header: `Authorization: Bearer <token>`

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-host>/mcp",
      "transport": "streamable-http",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

## Running Evaluation & Security Tests

```bash
npm run eval
```

Executes:
- Dataset integrity & exact 8 MCP tool name checks
- **16 adversarial security tests** (allergen aliases, diet violations, Jain enforcement, closed restaurants, prompt injections, missing allergen fail-safe, ₹2,000 hard stop, expired/reused/invalidated confirmation IDs, cross-user isolation, cancelled order halt, untrusted LLM argument stripping)
- **All 40 official dataset intents** verified end-to-end against the real commerce engine.

## Known Limitations & Production Notes

- Uses local SQLite (WAL mode + `BEGIN IMMEDIATE` transactions) for zero-config reliability; for multi-instance cloud deployments, swap `server/db.ts` to PostgreSQL with Prisma using the identical relational schema (`users`, `sessions`, `restaurants`, `dishes`, `carts`, `cart_items`, `order_confirmations`, `orders`, `order_events`, `conversations`, `messages`).
- Order status simulator auto-advances non-eval orders gently every 15s and supports manual stepping via the Orders tab (`POST /api/orders/:id/advance`).
