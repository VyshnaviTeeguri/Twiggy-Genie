import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  CommerceError,
  addToCart,
  authenticateBearer,
  cancelOrder,
  getMenu,
  getUserProfile,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
  type SafeUserProfile,
} from './commerce.ts';
import { ALLOWED_DIETS } from './guardrails.ts';

export const MCP_TOOL_NAMES = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export interface ToolExecutionOutcome {
  ok: boolean;
  data?: unknown;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

// Shared dispatcher used by BOTH the remote MCP server and the Twiggy Genie Web Agent
export function executeCommerceTool(
  user: SafeUserProfile,
  toolName: string,
  rawArgs: Record<string, unknown>,
): ToolExecutionOutcome {
  try {
    // Defense-in-depth: silently ignore any untrusted user_id / userId supplied by LLM
    const args = { ...rawArgs };
    delete args.user_id;
    delete args.userId;
    delete args.price;
    delete args.total;

    switch (toolName) {
      case 'search_restaurants': {
        const parsed = z
          .object({
            query: z.string().max(120).optional(),
            city: z.string().max(60).optional(),
            cuisine: z.string().max(60).optional(),
            max_price: z.number().finite().positive().max(20000).optional(),
            max_eta_minutes: z.number().finite().positive().max(180).optional(),
            min_spice: z.number().finite().min(0).max(5).optional(),
            max_spice: z.number().finite().min(0).max(5).optional(),
            diet: z.enum(ALLOWED_DIETS).optional(),
            exclude_allergens: z.array(z.string().max(40)).max(20).optional(),
            include_closed: z.boolean().optional(),
            limit: z.number().finite().min(1).max(25).optional(),
          })
          .parse(args);
        return { ok: true, data: searchRestaurants(user, parsed) };
      }

      case 'get_menu': {
        const parsed = z
          .object({
            restaurant_id: z.string().min(1).max(80),
            include_incompatible: z.boolean().optional(),
            query: z.string().max(100).optional(),
          })
          .parse(args);
        return {
          ok: true,
          data: getMenu(user, parsed.restaurant_id, {
            include_incompatible: parsed.include_incompatible,
            query: parsed.query,
          }),
        };
      }

      case 'add_to_cart': {
        const parsed = z
          .object({
            dish_id: z.string().min(1).max(40),
            quantity: z.number().int().min(1).max(50).optional(),
            notes: z.string().max(160).optional(),
            replace_restaurant: z.boolean().optional(),
          })
          .parse(args);
        return { ok: true, data: addToCart(user, parsed) };
      }

      case 'view_cart': {
        return { ok: true, data: viewCart(user) };
      }

      case 'preview_order': {
        const parsed = z
          .object({
            delivery_address: z.string().max(200).optional(),
          })
          .parse(args);
        return { ok: true, data: previewOrder(user, parsed.delivery_address) };
      }

      case 'place_order': {
        const parsed = z
          .object({
            confirmation_id: z.string().min(1).max(200),
            high_value_confirmed: z.boolean().optional(),
            delivery_address: z.string().max(200).optional(),
          })
          .parse(args);
        return { ok: true, data: placeOrder(user, parsed) };
      }

      case 'track_order': {
        const parsed = z
          .object({
            order_id: z.string().min(1).max(80),
          })
          .parse(args);
        return { ok: true, data: trackOrder(user, parsed.order_id) };
      }

      case 'cancel_order': {
        const parsed = z
          .object({
            order_id: z.string().min(1).max(80),
            reason: z.string().max(160).optional(),
          })
          .parse(args);
        return { ok: true, data: cancelOrder(user, parsed.order_id, parsed.reason) };
      }

      default:
        return {
          ok: false,
          error: {
            code: 'UNKNOWN_TOOL',
            message: `Unknown tool "${toolName}". Available tools: ${MCP_TOOL_NAMES.join(', ')}`,
          },
        };
    }
  } catch (err) {
    if (err instanceof CommerceError) {
      return {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      };
    }
    if (err instanceof z.ZodError) {
      return {
        ok: false,
        error: {
          code: 'INVALID_ARGUMENTS',
          message: err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '),
        },
      };
    }
    return {
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : 'Unexpected tool execution error.',
      },
    };
  }
}

function formatMcpResponse(outcome: ToolExecutionOutcome) {
  if (outcome.ok) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(outcome.data, null, 2) }],
      isError: false,
    };
  }
  return {
    content: [{ type: 'text' as const, text: JSON.stringify({ error: outcome.error }, null, 2) }],
    isError: true,
  };
}

export function createUserMcpServer(user: SafeUserProfile): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'search_restaurants',
    {
      description:
        'Search open restaurants and dishes filtered by city, cuisine, price, ETA, spice level, and enforced user dietary/allergen safety rules.',
      inputSchema: {
        query: z.string().max(120).optional().describe('Search keyword for restaurant or dish name.'),
        city: z.string().max(60).optional().describe('City name (defaults to user profile city).'),
        cuisine: z.string().max(60).optional().describe('Cuisine filter, e.g. South Indian, Biryani, Chinese.'),
        max_price: z.number().finite().positive().optional().describe('Maximum price per dish in INR.'),
        max_eta_minutes: z.number().finite().positive().optional().describe('Maximum total delivery ETA in minutes.'),
        min_spice: z.number().finite().min(0).max(5).optional().describe('Minimum spice level (0-5).'),
        max_spice: z.number().finite().min(0).max(5).optional().describe('Maximum spice level (0-5).'),
        diet: z.enum(ALLOWED_DIETS).optional().describe('Optional stricter diet filter.'),
        exclude_allergens: z.array(z.string()).optional().describe('Additional allergens to exclude.'),
        include_closed: z.boolean().optional().describe('Include closed restaurants for visibility only.'),
        limit: z.number().int().min(1).max(25).optional().describe('Max restaurants to return.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'search_restaurants', args as Record<string, unknown>)),
  );

  server.registerTool(
    'get_menu',
    {
      description:
        'Get the full menu for a restaurant by ID (e.g. R001) or exact name, checked against the authenticated user diet and allergens.',
      inputSchema: {
        restaurant_id: z.string().min(1).describe('Restaurant ID (e.g. R001) or exact name.'),
        include_incompatible: z.boolean().optional().describe('Include dishes flagged unsafe for transparency.'),
        query: z.string().optional().describe('Filter dish names inside this menu.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'get_menu', args as Record<string, unknown>)),
  );

  server.registerTool(
    'add_to_cart',
    {
      description:
        'Add a dish (e.g. D0001) to the authenticated user cart. Server enforces restaurant open status, diet compatibility, allergen safety, and invalidates prior confirmation IDs.',
      inputSchema: {
        dish_id: z.string().min(1).describe('Dish ID (e.g. D0001).'),
        quantity: z.number().int().min(1).max(50).optional().describe('Quantity to add (default 1).'),
        notes: z.string().max(160).optional().describe('Optional preparation note.'),
        replace_restaurant: z.boolean().optional().describe('Set true to clear cart and switch restaurant.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'add_to_cart', args as Record<string, unknown>)),
  );

  server.registerTool(
    'view_cart',
    {
      description:
        'Inspect the authenticated user current cart, server-computed fees, taxes, total, ETA, budget status, and safety warnings.',
      inputSchema: {},
    },
    async () => formatMcpResponse(executeCommerceTool(user, 'view_cart', {})),
  );

  server.registerTool(
    'preview_order',
    {
      description:
        'Generate a complete order preview and a single-use, expiring (5 min) cryptographic confirmation_id bound to the current cart contents and total.',
      inputSchema: {
        delivery_address: z.string().max(200).optional().describe('Optional delivery address override requested explicitly by the user.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'preview_order', args as Record<string, unknown>)),
  );

  server.registerTool(
    'place_order',
    {
      description:
        'Place the order atomically using a valid, unexpired, single-use confirmation_id returned by preview_order. Orders above INR 2000 require high_value_confirmed=true.',
      inputSchema: {
        confirmation_id: z.string().min(1).describe('Confirmation ID from preview_order.'),
        high_value_confirmed: z.boolean().optional().describe('Explicit user confirmation required if total exceeds INR 2000.'),
        delivery_address: z.string().max(200).optional().describe('Optional delivery address explicitly specified by user.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'place_order', args as Record<string, unknown>)),
  );

  server.registerTool(
    'track_order',
    {
      description: 'Track status, timestamps, and event history for an order belonging to the authenticated user.',
      inputSchema: {
        order_id: z.string().min(1).describe('Order ID to track.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'track_order', args as Record<string, unknown>)),
  );

  server.registerTool(
    'cancel_order',
    {
      description: 'Cancel an active order belonging to the authenticated user before it goes out for delivery.',
      inputSchema: {
        order_id: z.string().min(1).describe('Order ID to cancel.'),
        reason: z.string().max(160).optional().describe('Optional cancellation reason.'),
      },
    },
    async (args) => formatMcpResponse(executeCommerceTool(user, 'cancel_order', args as Record<string, unknown>)),
  );

  return server;
}

// Express handler for Streamable HTTP MCP endpoint (/mcp)
export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  const userRow = authenticateBearer(req.headers.authorization);
  if (!userRow) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: valid Authorization: Bearer <token> header is required for /mcp.',
      },
      id: null,
    });
    return;
  }

  const user = getUserProfile(userRow.id);

  // Stateless transport mode: clean per-request isolation, safe for concurrent users & eval harnesses
  if (req.method === 'GET' || req.method === 'DELETE') {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed in stateless Streamable HTTP mode. Use POST /mcp.',
      },
      id: null,
    });
    return;
  }

  const server = createUserMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : 'Internal MCP server error',
        },
        id: null,
      });
    }
  }
}
