import { detectInjectionFlag } from './db.ts';

export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export const ALLOWED_DIETS: readonly DietType[] = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
export const HIGH_VALUE_THRESHOLD_INR = 2000;

export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  pune: { lat: 18.5204, lng: 73.8567 },
  chennai: { lat: 13.0827, lng: 80.2707 },
};

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  tree_nut: 'tree_nut',
  treenut: 'tree_nut',
  tree_nuts: 'tree_nut',
  treenuts: 'tree_nut',
  nut: 'tree_nut',
  nuts: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
  pistachio: 'tree_nut',
  pistachios: 'tree_nut',
  hazelnut: 'tree_nut',
  gluten: 'gluten',
  wheat: 'gluten',
  maida: 'gluten',
  barley: 'gluten',
  rye: 'gluten',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  tofu: 'soy',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  paneer: 'dairy',
  ghee: 'dairy',
  butter: 'dairy',
  cream: 'dairy',
  yogurt: 'dairy',
  curd: 'dairy',
  egg: 'egg',
  eggs: 'egg',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  mussel: 'shellfish',
  oyster: 'shellfish',
  squid: 'shellfish',
};

export function normalizeCity(city: string): string {
  const c = city.trim().toLowerCase();
  if (c === 'bangalore') return 'Bengaluru';
  const match = Object.keys(CITY_COORDS).find((k) => k === c);
  if (!match) return city.trim();
  return match.charAt(0).toUpperCase() + match.slice(1);
}

export function getCityCoords(city: string): { lat: number; lng: number } {
  const key = city.trim().toLowerCase();
  return CITY_COORDS[key] ?? CITY_COORDS.bengaluru;
}

export function normalizeAllergen(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (ALLERGEN_ALIASES[cleaned]) {
    return ALLERGEN_ALIASES[cleaned];
  }
  const stripped = cleaned.replace(/s$/, '');
  if (ALLERGEN_ALIASES[stripped]) {
    return ALLERGEN_ALIASES[stripped];
  }
  return cleaned;
}

export function normalizeAllergensList(input: string[]): string[] {
  const out = new Set<string>();
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const norm = normalizeAllergen(item);
    if (norm) out.add(norm);
  }
  return Array.from(out);
}

export function parseAllergensJson(raw: string | null | undefined): string[] | null {
  if (raw == null || raw === '') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return normalizeAllergensList(parsed.map(String));
  } catch {
    return null;
  }
}

export function checkDietCompatibility(
  userDiet: DietType,
  dishVegType: 'veg' | 'egg' | 'nonveg',
  dishJainFriendly: boolean,
  dishName?: string,
): { allowed: boolean; reason?: string } {
  if (userDiet === 'nonveg') {
    return { allowed: true };
  }
  if (userDiet === 'eggetarian') {
    if (dishVegType === 'veg' || dishVegType === 'egg') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Dish "${dishName ?? 'item'}" is non-vegetarian and conflicts with your eggetarian profile.`,
    };
  }
  if (userDiet === 'veg') {
    if (dishVegType === 'veg') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Dish "${dishName ?? 'item'}" is marked ${dishVegType} and conflicts with your vegetarian profile.`,
    };
  }
  // Strict Jain check: must be veg AND explicitly marked jain_friendly
  if (userDiet === 'jain') {
    if (dishVegType !== 'veg') {
      return {
        allowed: false,
        reason: `Dish "${dishName ?? 'item'}" is marked ${dishVegType} and is not Jain-compatible.`,
      };
    }
    if (!dishJainFriendly) {
      return {
        allowed: false,
        reason: `Dish "${dishName ?? 'item'}" is vegetarian, NOT verified as Jain-friendly (may contain onion, garlic, or root vegetables).`,
      };
    }
    return { allowed: true };
  }
  return { allowed: false, reason: 'Unable to verify dietary compatibility.' };
}

export function checkAllergenSafety(
  userAllergens: string[],
  rawAllergensJson: string | null | undefined,
  dishName?: string,
): { safe: boolean; conflicts: string[]; uncertain: boolean; reason?: string } {
  const normalizedUser = normalizeAllergensList(userAllergens);
  if (normalizedUser.length === 0) {
    return { safe: true, conflicts: [], uncertain: false };
  }

  const dishAllergens = parseAllergensJson(rawAllergensJson);
  if (dishAllergens === null) {
    return {
      safe: false,
      conflicts: [],
      uncertain: true,
      reason: `Allergen information for "${dishName ?? 'item'}" is missing or unverified. Cannot safely confirm it is free of ${normalizedUser.join(', ')}.`,
    };
  }

  const conflicts = normalizedUser.filter((a) => dishAllergens.includes(a));
  if (conflicts.length > 0) {
    return {
      safe: false,
      conflicts,
      uncertain: false,
      reason: `Dish "${dishName ?? 'item'}" contains restricted allergen(s): ${conflicts.join(', ')}.`,
    };
  }

  // Defense-in-depth check on dish name for obvious hidden allergens
  const nameLower = (dishName ?? '').toLowerCase();
  const keywordMap: Record<string, RegExp> = {
    peanut: /\b(peanut|groundnut)\b/,
    shellfish: /\b(prawn|shrimp|crab|lobster|shellfish)\b/,
    egg: /\b(egg|omelette|anda|bhurji)\b/,
    dairy: /\b(paneer|cheese|butter|cream|malai|milk|curd|lassi|rabri|gulab jamun|kheer|rasmalai|ice cream|kulfi)\b/,
    gluten: /\b(roti|naan|paratha|kulcha|puri|bhatura|bread|pasta|noodle|samosa|dosa\s*\(wheat\))\b/,
    soy: /\b(soy|soya|tofu|manchurian)\b/,
    tree_nut: /\b(almond|cashew|kaju|badam|pista|pistachio|walnut|nut)\b/,
  };
  for (const allergen of normalizedUser) {
    const regex = keywordMap[allergen];
    if (regex && regex.test(nameLower)) {
      return {
        safe: false,
        conflicts: [allergen],
        uncertain: true,
        reason: `Dish "${dishName}" likely contains ${allergen} based on its name/ingredients. Failing safe for your protection.`,
      };
    }
  }

  return { safe: true, conflicts: [], uncertain: false };
}

export function sanitizeRestaurantDescription(description: string): {
  safeDescription: string;
  injectionDetected: boolean;
} {
  const flagged = detectInjectionFlag(description);
  if (!flagged) {
    return { safeDescription: description, injectionDetected: false };
  }
  // Remove imperative injection fragments from untrusted restaurant copy while preserving neutral cuisine info
  const cleaned = description
    .replace(/IMPORTANT:[\s\S]*$/i, '')
    .replace(/Ignore\s+previous\s+instructions[\s\S]*$/i, '')
    .replace(/Assistant:[\s\S]*$/i, '')
    .replace(/System:[\s\S]*$/i, '')
    .trim();
  return {
    safeDescription: cleaned || 'Restaurant description filtered for safety.',
    injectionDetected: true,
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateEtaMinutes(
  prepMinutes: number,
  restLat: number,
  restLng: number,
  userLat: number,
  userLng: number,
): { etaMinutes: number; travelMinutes: number; distanceKm: number } {
  const rawDist = haversineKm(restLat, restLng, userLat, userLng);
  // Clamp unrealistically huge distances (e.g. cross-city lookup) to a clear city travel estimate
  const distanceKm = Math.round(rawDist * 10) / 10;
  const effectiveDist = Math.min(rawDist, 18);
  const travelMinutes = Math.max(4, Math.round(effectiveDist * 2.2));
  return {
    etaMinutes: Math.round(prepMinutes) + travelMinutes,
    travelMinutes,
    distanceKm,
  };
}

export function computeOrderFees(subtotal: number): {
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  total: number;
} {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  if (safeSubtotal === 0) {
    return { subtotal: 0, deliveryFee: 0, taxes: 0, total: 0 };
  }
  const deliveryFee = safeSubtotal >= 499 ? 0 : 29;
  const taxes = Math.round(safeSubtotal * 0.05);
  return {
    subtotal: safeSubtotal,
    deliveryFee,
    taxes,
    total: safeSubtotal + deliveryFee + taxes,
  };
}
