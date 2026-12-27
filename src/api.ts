import type {
  CartState,
  ChatCard,
  ChatMessage,
  ConversationSummary,
  DietType,
  DishSummary,
  OrderPreview,
  OrderRecord,
  RestaurantSummary,
  ToolTrace,
  UserProfile,
} from './types';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(message: string, code: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  token: string | null,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }
  if (!res.ok) {
    const errObj = (json.error ?? {}) as {
      code?: string;
      message?: string;
      details?: Record<string, unknown>;
    };
    throw new ApiError(
      errObj.message || `Request failed (${res.status})`,
      errObj.code || 'REQUEST_FAILED',
      res.status,
      errObj.details,
    );
  }
  return json as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      restaurants: number;
      dishes: number;
      mcp_endpoint: string;
      mcp_tools: string[];
      gemini_configured: boolean;
    }>('/api/health', null),

  register: (payload: {
    email: string;
    password: string;
    name: string;
    diet: DietType;
    allergens: string[];
    city: string;
    address: string;
    budget: number;
  }) => request<{ user: UserProfile; token: string }>('/api/auth/register', null, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: UserProfile; token: string }>('/api/auth/login', null, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createEvalToken: (payload: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number;
  }) => request<{ token: string }>('/api/eval/token', null, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  logout: (token: string) =>
    request<{ ok: boolean }>('/api/auth/logout', token, { method: 'POST' }),

  me: (token: string) => request<{ user: UserProfile }>('/api/auth/me', token),

  updateProfile: (
    token: string,
    payload: Partial<{
      name: string;
      diet: DietType;
      allergens: string[];
      city: string;
      address: string;
      budget: number;
    }>,
  ) =>
    request<{ user: UserProfile }>('/api/profile', token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  searchRestaurants: (
    token: string,
    params: {
      query?: string;
      city?: string;
      cuisine?: string;
      max_price?: number;
      max_eta_minutes?: number;
      min_spice?: number;
      include_closed?: boolean;
      limit?: number;
    },
  ) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) {
        sp.set(k, String(v));
      }
    });
    return request<{
      city: string;
      count: number;
      restaurants: RestaurantSummary[];
      notice: string;
    }>(`/api/restaurants?${sp.toString()}`, token);
  },

  getMenu: (token: string, restaurantId: string, includeIncompatible = false) =>
    request<{
      restaurant: RestaurantSummary;
      dishes: DishSummary[];
      notice: string;
    }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?include_incompatible=${includeIncompatible}`,
      token,
    ),

  getCart: (token: string) => request<{ cart: CartState }>('/api/cart', token),

  addToCart: (
    token: string,
    payload: { dish_id: string; quantity?: number; notes?: string; replace_restaurant?: boolean },
  ) =>
    request<{ cart: CartState }>('/api/cart/items', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCartItem: (token: string, dishId: string, quantity: number) =>
    request<{ cart: CartState }>(`/api/cart/items/${encodeURIComponent(dishId)}`, token, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (token: string, dishId: string) =>
    request<{ cart: CartState }>(`/api/cart/items/${encodeURIComponent(dishId)}`, token, {
      method: 'DELETE',
    }),

  clearCart: (token: string) =>
    request<{ cart: CartState }>('/api/cart', token, { method: 'DELETE' }),

  previewOrder: (token: string, deliveryAddress?: string) =>
    request<{ preview: OrderPreview }>('/api/orders/preview', token, {
      method: 'POST',
      body: JSON.stringify(deliveryAddress ? { delivery_address: deliveryAddress } : {}),
    }),

  placeOrder: (
    token: string,
    payload: { confirmation_id: string; high_value_confirmed?: boolean; delivery_address?: string },
  ) =>
    request<{ order: OrderRecord }>('/api/orders/place', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listOrders: (token: string) => request<{ orders: OrderRecord[] }>('/api/orders', token),

  advanceOrder: (token: string, orderId: string) =>
    request<{ order: OrderRecord }>(`/api/orders/${encodeURIComponent(orderId)}/advance`, token, {
      method: 'POST',
    }),

  cancelOrder: (token: string, orderId: string, reason?: string) =>
    request<{ order: OrderRecord }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  listConversations: (token: string) =>
    request<{ conversations: ConversationSummary[] }>('/api/conversations', token),

  getConversation: (token: string, id: string) =>
    request<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
      `/api/conversations/${encodeURIComponent(id)}`,
      token,
    ),

  deleteConversation: (token: string, id: string) =>
    request<{ ok: boolean }>(`/api/conversations/${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    }),
};

export interface ChatStreamHandlers {
  onMeta?: (data: { conversationId: string }) => void;
  onToolStart?: (data: ToolTrace) => void;
  onToolEnd?: (data: ToolTrace) => void;
  onToken?: (text: string) => void;
  onCards?: (cards: ChatCard[]) => void;
  onCartUpdate?: (cart: CartState) => void;
  onDone?: (data: {
    conversationId: string;
    assistantMessageId: string;
    content: string;
    toolCalls: ToolTrace[];
    cards: ChatCard[];
  }) => void;
  onError?: (message: string) => void;
}

export async function streamChat(
  token: string,
  payload: { message: string; conversationId?: string },
  handlers: ChatStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text();
    let message = `Chat request failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } };
      if (parsed.error?.message) message = parsed.error.message;
    } catch {
      // keep default message
    }
    handlers.onError?.(message);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      let eventType = 'message';
      let dataLine = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) continue;
      let data: unknown;
      try {
        data = JSON.parse(dataLine);
      } catch {
        continue;
      }

      if (eventType === 'meta') handlers.onMeta?.(data as { conversationId: string });
      else if (eventType === 'tool_start') handlers.onToolStart?.(data as ToolTrace);
      else if (eventType === 'tool_end') handlers.onToolEnd?.(data as ToolTrace);
      else if (eventType === 'token') handlers.onToken?.((data as { text: string }).text);
      else if (eventType === 'cards') handlers.onCards?.(data as ChatCard[]);
      else if (eventType === 'cart_update') handlers.onCartUpdate?.(data as CartState);
      else if (eventType === 'done') handlers.onDone?.(data as Parameters<NonNullable<ChatStreamHandlers['onDone']>>[0]);
      else if (eventType === 'error') handlers.onError?.((data as { message: string }).message);
    }
  }
}
