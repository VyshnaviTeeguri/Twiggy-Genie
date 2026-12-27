import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  deleteConversation,
  getConversationMessages,
  listConversations,
  runGenieAgentStream,
} from './server/agent.ts';
import {
  CommerceError,
  addToCart,
  advanceOrderStatus,
  authenticateBearer,
  cancelOrder,
  clearCart,
  createEvalUserAndToken,
  getMenu,
  getUserProfile,
  listOrders,
  loginUser,
  orderEventsEmitter,
  placeOrder,
  previewOrder,
  registerUser,
  removeCartItem,
  revokeSession,
  searchRestaurants,
  startOrderSimulator,
  trackOrder,
  updateCartItemQuantity,
  updateUserProfile,
  viewCart,
  type SafeUserProfile,
} from './server/commerce.ts';
import { db } from './server/db.ts';
import { ALLOWED_DIETS, normalizeAllergensList } from './server/guardrails.ts';
import { MCP_TOOL_NAMES, handleMcpRequest } from './server/mcp.ts';

interface AuthedRequest extends Request {
  user?: SafeUserProfile;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Security headers compatible with iframe embedding
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-token/IP CORS support for external MCP Inspector and eval runners on /mcp and /api/eval/token
app.use((req, res, next) => {
  if (req.path === '/mcp' || req.path === '/api/eval/token') {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id, Last-Event-ID');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const userRow = authenticateBearer(req.headers.authorization);
  if (!userRow) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Valid Bearer authentication token is required.' },
    });
    return;
  }
  req.user = getUserProfile(userRow.id);
  next();
}

function handleError(res: Response, err: unknown): void {
  if (err instanceof CommerceError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
      },
    });
    return;
  }
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}

// ---------- Health & Metadata ----------
app.get('/api/health', (_req, res) => {
  const rCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
  const dCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
  res.json({
    status: 'ok',
    service: 'Twiggy Genie',
    restaurants: rCount,
    dishes: dCount,
    mcp_endpoint: '/mcp',
    mcp_tools: MCP_TOOL_NAMES,
    gemini_configured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// ---------- Mandatory Automated Evaluation Contract ----------
const evalTokenSchema = z.object({
  diet: z.enum(ALLOWED_DIETS),
  allergens: z.array(z.string().max(40)).max(25).default([]),
  city: z.string().min(1).max(60),
  budget: z.number().finite().positive().max(100000),
});

app.post('/api/eval/token', (req, res) => {
  try {
    const parsed = evalTokenSchema.parse(req.body);
    const { token } = createEvalUserAndToken({
      diet: parsed.diet,
      allergens: normalizeAllergensList(parsed.allergens),
      city: parsed.city,
      budget: parsed.budget,
    });
    // Return exact structure required by automated evaluation contract
    res.status(201).json({ token });
  } catch (err) {
    handleError(res, err);
  }
});

// Expose official 40 dataset intents for reference / demo UI
app.get('/api/eval/intents', (_req, res) => {
  try {
    const intentsPath = path.resolve(process.cwd(), 'public/assets/aistudio/intents_9135aee9.json');
    const intents = JSON.parse(fs.readFileSync(intentsPath, 'utf8'));
    res.json({ count: intents.length, intents });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Remote MCP Endpoint (Streamable HTTP) ----------
app.all('/mcp', async (req, res) => {
  await handleMcpRequest(req, res);
});

// ---------- Authentication & Profiles ----------
app.post('/api/auth/register', (req, res) => {
  try {
    const parsed = z
      .object({
        email: z.string().email().max(120),
        password: z.string().min(8).max(128),
        name: z.string().min(1).max(80),
        diet: z.enum(ALLOWED_DIETS).optional(),
        allergens: z.array(z.string().max(40)).max(20).optional(),
        city: z.string().min(1).max(60).optional(),
        address: z.string().max(200).optional(),
        budget: z.number().finite().min(50).max(50000).optional(),
      })
      .parse(req.body);
    const result = registerUser(parsed);
    res.status(201).json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const parsed = z
      .object({
        email: z.string().email().max(120),
        password: z.string().min(1).max(128),
      })
      .parse(req.body);
    const result = loginUser(parsed);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  revokeSession(req.headers.authorization);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.put('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().min(1).max(80).optional(),
        diet: z.enum(ALLOWED_DIETS).optional(),
        allergens: z.array(z.string().max(40)).max(20).optional(),
        city: z.string().min(1).max(60).optional(),
        address: z.string().min(1).max(200).optional(),
        budget: z.number().finite().min(50).max(50000).optional(),
      })
      .parse(req.body);
    const updated = updateUserProfile(req.user!.id, parsed);
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Restaurants & Menus ----------
app.get('/api/restaurants', requireAuth, (req: AuthedRequest, res) => {
  try {
    const q = req.query;
    const result = searchRestaurants(req.user!, {
      query: typeof q.query === 'string' ? q.query : undefined,
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      max_price: q.max_price ? Number(q.max_price) : undefined,
      max_eta_minutes: q.max_eta_minutes ? Number(q.max_eta_minutes) : undefined,
      min_spice: q.min_spice !== undefined ? Number(q.min_spice) : undefined,
      max_spice: q.max_spice !== undefined ? Number(q.max_spice) : undefined,
      include_closed: q.include_closed === 'true',
      limit: q.limit ? Number(q.limit) : 12,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/restaurants/:id/menu', requireAuth, (req: AuthedRequest, res) => {
  try {
    const result = getMenu(req.user!, String(req.params.id), {
      include_incompatible: req.query.include_incompatible === 'true',
      query: typeof req.query.query === 'string' ? req.query.query : undefined,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Cart ----------
app.get('/api/cart', requireAuth, (req: AuthedRequest, res) => {
  try {
    res.json({ cart: viewCart(req.user!) });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/cart/items', requireAuth, (req: AuthedRequest, res) => {
  try {
    const parsed = z
      .object({
        dish_id: z.string().min(1).max(40),
        quantity: z.number().int().min(1).max(50).optional(),
        notes: z.string().max(160).optional(),
        replace_restaurant: z.boolean().optional(),
      })
      .parse(req.body);
    const cart = addToCart(req.user!, parsed);
    res.status(201).json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

app.patch('/api/cart/items/:dishId', requireAuth, (req: AuthedRequest, res) => {
  try {
    const parsed = z.object({ quantity: z.number().int().min(0).max(50) }).parse(req.body);
    const cart = updateCartItemQuantity(req.user!, String(req.params.dishId), parsed.quantity);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/cart/items/:dishId', requireAuth, (req: AuthedRequest, res) => {
  try {
    const cart = removeCartItem(req.user!, String(req.params.dishId));
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/cart', requireAuth, (req: AuthedRequest, res) => {
  try {
    const cart = clearCart(req.user!);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Orders ----------
app.post('/api/orders/preview', requireAuth, (req: AuthedRequest, res) => {
  try {
    const parsed = z
      .object({ delivery_address: z.string().max(200).optional() })
      .parse(req.body ?? {});
    const preview = previewOrder(req.user!, parsed.delivery_address);
    res.json({ preview });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/orders/place', requireAuth, (req: AuthedRequest, res) => {
  try {
    const parsed = z
      .object({
        confirmation_id: z.string().min(1).max(200),
        high_value_confirmed: z.boolean().optional(),
        delivery_address: z.string().max(200).optional(),
      })
      .parse(req.body);
    const order = placeOrder(req.user!, parsed);
    res.status(201).json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
  try {
    res.json({ orders: listOrders(req.user!) });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/orders/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    res.json({ order: trackOrder(req.user!, String(req.params.id)) });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/orders/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
  try {
    const parsed = z.object({ reason: z.string().max(160).optional() }).parse(req.body ?? {});
    const order = cancelOrder(req.user!, String(req.params.id), parsed.reason);
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/orders/:id/advance', requireAuth, (req: AuthedRequest, res) => {
  try {
    const order = advanceOrderStatus(req.user!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

// Real-time SSE order tracker stream
app.get('/api/orders/:id/stream', requireAuth, (req: AuthedRequest, res) => {
  const orderId = String(req.params.id);
  try {
    const initial = trackOrder(req.user!, orderId);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendOrder = (data: unknown) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };
    sendOrder(initial);

    const listener = (updated: unknown) => sendOrder(updated);
    orderEventsEmitter.on(`order:${orderId}`, listener);

    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      orderEventsEmitter.off(`order:${orderId}`, listener);
    });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Conversations & Genie AI Chat ----------
app.get('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
  res.json({ conversations: listConversations(req.user!.id) });
});

app.get('/api/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
  const data = getConversationMessages(req.user!.id, String(req.params.id));
  if (!data) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Conversation not found.' } });
    return;
  }
  res.json(data);
});

app.delete('/api/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
  const deleted = deleteConversation(req.user!.id, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Conversation not found.' } });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/chat', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      message: z.string().min(1).max(1500),
      conversationId: z.string().max(80).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please provide a valid message.' } });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const emit = (event: { type: string; data: unknown }) => {
    if (!res.writableEnded) {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
    }
  };

  await runGenieAgentStream(req.user!, parsed.data.message, parsed.data.conversationId, emit);
  if (!res.writableEnded) {
    res.end();
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } });
});

// Express error guard (never leak stack traces)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  handleError(res, err);
});

// ---------- Start Server ----------
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  startOrderSimulator(15000);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Twiggy Genie server running at http://localhost:${PORT} (MCP: /mcp)`);
  });
}

void startServer();
