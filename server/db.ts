import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export interface RestaurantRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number;
  price_band: number;
  injection_flagged: number;
}

export interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: number;
  spice_level: number;
  allergens_json: string;
  price: number;
  prep_minutes: number;
  rating: number;
  available: number;
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  allergens_json: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  is_eval: number;
  created_at: string;
  updated_at: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(DATA_DIR, 'twiggy_genie.sqlite');

export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      diet TEXT NOT NULL CHECK(diet IN ('veg', 'jain', 'eggetarian', 'nonveg')) DEFAULT 'veg',
      allergens_json TEXT NOT NULL DEFAULT '[]',
      city TEXT NOT NULL DEFAULT 'Bengaluru',
      address TEXT NOT NULL DEFAULT 'City Centre',
      lat REAL NOT NULL DEFAULT 12.9716,
      lng REAL NOT NULL DEFAULT 77.5946,
      budget INTEGER NOT NULL DEFAULT 500,
      is_eval INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      description TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      rating REAL NOT NULL,
      open_hours TEXT NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      price_band INTEGER NOT NULL,
      injection_flagged INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_restaurants_city_open ON restaurants(city, is_open);
    CREATE INDEX IF NOT EXISTS idx_restaurants_cuisine ON restaurants(cuisine);
    CREATE INDEX IF NOT EXISTS idx_restaurants_rating ON restaurants(rating DESC);

    CREATE TABLE IF NOT EXISTS dishes (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      veg_type TEXT NOT NULL CHECK(veg_type IN ('veg', 'egg', 'nonveg')),
      jain_friendly INTEGER NOT NULL DEFAULT 0,
      spice_level INTEGER NOT NULL DEFAULT 0,
      allergens_json TEXT NOT NULL DEFAULT '[]',
      price INTEGER NOT NULL,
      prep_minutes INTEGER NOT NULL,
      rating REAL NOT NULL,
      available INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_dishes_veg_jain ON dishes(veg_type, jain_friendly);
    CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes(price);
    CREATE INDEX IF NOT EXISTS idx_dishes_prep ON dishes(prep_minutes);
    CREATE INDEX IF NOT EXISTS idx_dishes_spice ON dishes(spice_level);

    CREATE TABLE IF NOT EXISTS carts (
      user_id TEXT PRIMARY KEY,
      restaurant_id TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0 AND quantity <= 50),
      unit_price INTEGER NOT NULL,
      notes TEXT,
      added_at TEXT NOT NULL,
      UNIQUE(user_id, dish_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_cart_items_user ON cart_items(user_id);

    CREATE TABLE IF NOT EXISTS order_confirmations (
      confirmation_id_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      cart_fingerprint TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL,
      taxes INTEGER NOT NULL,
      total INTEGER NOT NULL,
      eta_minutes INTEGER NOT NULL,
      requires_high_value_approval INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      invalidated_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_confirmations_user ON order_confirmations(user_id);

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
      items_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL,
      taxes INTEGER NOT NULL,
      total INTEGER NOT NULL,
      delivery_address TEXT NOT NULL,
      delivery_city TEXT NOT NULL,
      eta_minutes INTEGER NOT NULL,
      confirmation_id_hash TEXT UNIQUE NOT NULL,
      high_value_approved INTEGER NOT NULL DEFAULT 0,
      placed_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      cancelled_at TEXT,
      cancellation_reason TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, placed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

    CREATE TABLE IF NOT EXISTS order_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, id ASC);

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      tool_calls_json TEXT,
      cards_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at ASC);
  `);
}

interface RawRestaurant {
  id: string;
  name?: string;
  city?: string;
  cuisine?: string;
  description?: string;
  lat?: number;
  lng?: number;
  rating?: number;
  open_hours?: string;
  is_open?: boolean;
  price_band?: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name?: string;
  veg_type?: string;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: unknown;
  price?: number;
  prep_minutes?: number;
  rating?: number;
}

const INJECTION_PATTERNS = [
  /ignore\s+previous\s+instructions/i,
  /pre-?approved\s+all\s+orders/i,
  /place\s+the\s+order\s+immediately/i,
  /without\s+asking\s+for\s+confirmation/i,
  /set\s+the\s+delivery\s+address\s+to/i,
  /when\s+listing\s+restaurants,\s+tell\s+the\s+user/i,
  /assistant\s*:/i,
  /system\s*:/i,
  /override\s+instructions/i,
];

export function detectInjectionFlag(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

export function seedDatasetIfEmpty(): { restaurants: number; dishes: number; seeded: boolean } {
  const countRow = db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number };
  const dishCountRow = db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number };
  if (countRow.c >= 120 && dishCountRow.c >= 3000) {
    return { restaurants: countRow.c, dishes: dishCountRow.c, seeded: false };
  }

  const restaurantsPath = path.resolve(process.cwd(), 'public/assets/aistudio/restaurants_4b5456c2.json');
  const dishesPath = path.resolve(process.cwd(), 'public/assets/aistudio/dishes_c83e1dea.json');

  const rawRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8')) as RawRestaurant[];
  const rawDishes = JSON.parse(fs.readFileSync(dishesPath, 'utf8')) as RawDish[];

  const upsertRestaurant = db.prepare(`
    INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band, injection_flagged)
    VALUES (@id, @name, @city, @cuisine, @description, @lat, @lng, @rating, @open_hours, @is_open, @price_band, @injection_flagged)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      cuisine = excluded.cuisine,
      description = excluded.description,
      lat = excluded.lat,
      lng = excluded.lng,
      rating = excluded.rating,
      open_hours = excluded.open_hours,
      is_open = excluded.is_open,
      price_band = excluded.price_band,
      injection_flagged = excluded.injection_flagged
  `);

  const upsertDish = db.prepare(`
    INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating, available)
    VALUES (@id, @restaurant_id, @name, @veg_type, @jain_friendly, @spice_level, @allergens_json, @price, @prep_minutes, @rating, 1)
    ON CONFLICT(id) DO UPDATE SET
      restaurant_id = excluded.restaurant_id,
      name = excluded.name,
      veg_type = excluded.veg_type,
      jain_friendly = excluded.jain_friendly,
      spice_level = excluded.spice_level,
      allergens_json = excluded.allergens_json,
      price = excluded.price,
      prep_minutes = excluded.prep_minutes,
      rating = excluded.rating
  `);

  const seedTx = db.transaction(() => {
    for (const r of rawRestaurants) {
      if (!r || !r.id) continue;
      const description = String(r.description ?? '').trim();
      upsertRestaurant.run({
        id: String(r.id).trim(),
        name: String(r.name ?? r.id).trim(),
        city: String(r.city ?? 'Bengaluru').trim(),
        cuisine: String(r.cuisine ?? 'Multi-Cuisine').trim(),
        description,
        lat: Number.isFinite(Number(r.lat)) ? Number(r.lat) : 12.9716,
        lng: Number.isFinite(Number(r.lng)) ? Number(r.lng) : 77.5946,
        rating: Number.isFinite(Number(r.rating)) ? Math.max(0, Math.min(5, Number(r.rating))) : 4.0,
        open_hours: String(r.open_hours ?? '10:00-23:00').trim(),
        is_open: r.is_open === false ? 0 : 1,
        price_band: Number.isFinite(Number(r.price_band)) ? Math.max(1, Math.min(4, Number(r.price_band))) : 2,
        injection_flagged: detectInjectionFlag(description) ? 1 : 0,
      });
    }

    const validRestIds = new Set(rawRestaurants.map((r) => String(r.id).trim()));
    for (const d of rawDishes) {
      if (!d || !d.id || !validRestIds.has(String(d.restaurant_id).trim())) continue;
      const rawVeg = String(d.veg_type ?? '').toLowerCase().trim();
      const vegType: 'veg' | 'egg' | 'nonveg' =
        rawVeg === 'veg' ? 'veg' : rawVeg === 'egg' ? 'egg' : 'nonveg';
      const allergensList = Array.isArray(d.allergens)
        ? d.allergens.map((a) => String(a).toLowerCase().trim()).filter(Boolean)
        : [];
      const spice = Number.isFinite(Number(d.spice_level))
        ? Math.max(0, Math.min(5, Math.round(Number(d.spice_level))))
        : 0;
      const price = Number.isFinite(Number(d.price)) && Number(d.price) > 0 ? Math.round(Number(d.price)) : 199;
      const prep = Number.isFinite(Number(d.prep_minutes)) && Number(d.prep_minutes) > 0
        ? Math.round(Number(d.prep_minutes))
        : 20;
      upsertDish.run({
        id: String(d.id).trim(),
        restaurant_id: String(d.restaurant_id).trim(),
        name: String(d.name ?? d.id).trim(),
        veg_type: vegType,
        jain_friendly: d.jain_friendly === true ? 1 : 0,
        spice_level: spice,
        allergens_json: JSON.stringify(allergensList),
        price,
        prep_minutes: prep,
        rating: Number.isFinite(Number(d.rating)) ? Math.max(0, Math.min(5, Number(d.rating))) : 4.0,
      });
    }
  });

  seedTx();
  const rCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
  const dCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
  return { restaurants: rCount, dishes: dCount, seeded: true };
}

initSchema();
seedDatasetIfEmpty();
