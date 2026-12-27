export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'] as const;
export const CUISINES = [
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
] as const;
export const COMMON_ALLERGENS = [
  { id: 'peanut', label: 'Peanuts' },
  { id: 'tree_nut', label: 'Tree Nuts' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'gluten', label: 'Gluten' },
  { id: 'soy', label: 'Soy' },
  { id: 'egg', label: 'Eggs' },
  { id: 'shellfish', label: 'Shellfish' },
] as const;

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  diet: DietType;
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  isEval: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DishSummary {
  id: string;
  restaurant_id?: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  safe_for_user?: boolean;
  compatibility_note?: string | null;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  travel_minutes: number;
  estimated_min_eta?: number;
  data_safety_note?: string;
  matching_dishes?: DishSummary[];
}

export interface CartItem {
  dishId: string;
  dishName: string;
  restaurantId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  prepMinutes: number;
  notes: string | null;
}

export interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  restaurantOpen: boolean;
  restaurantCity: string | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  total: number;
  etaMinutes: number | null;
  withinBudget: boolean;
  userBudget: number;
  requiresHighValueApproval: boolean;
  safetyWarnings: string[];
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  expires_in_seconds: number;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  delivery_address: string;
  delivery_city: string;
  diet_verified: boolean;
  allergens_verified: boolean;
  within_budget: boolean;
  user_budget: number;
  requires_high_value_approval: boolean;
  high_value_message: string | null;
  prompt_message: string;
}

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderRecord {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  total: number;
  deliveryAddress: string;
  deliveryCity: string;
  etaMinutes: number;
  placedAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  events: Array<{ status: string; note: string; createdAt: string }>;
}

export interface ToolTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  ok?: boolean;
  result?: unknown;
  durationMs?: number;
  pending?: boolean;
}

export type ChatCard =
  | { type: 'restaurants'; items: RestaurantSummary[] }
  | { type: 'menu'; restaurant: RestaurantSummary; items: DishSummary[] }
  | { type: 'preview'; preview: OrderPreview }
  | { type: 'order'; order: OrderRecord };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls: ToolTrace[];
  cards: ChatCard[];
  createdAt: string;
  streaming?: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type AppView = 'chat' | 'explore' | 'orders' | 'profile' | 'mcp';
