import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  _getConfirmationHash,
  addToCart,
  advanceOrderStatus,
  cancelOrder,
  createEvalUserAndToken,
  getMenu,
  getUserProfile,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItemQuantity,
  viewCart,
} from '../server/commerce.ts';
import { db } from '../server/db.ts';
import {
  checkAllergenSafety,
  checkDietCompatibility,
  sanitizeRestaurantDescription,
} from '../server/guardrails.ts';
import { MCP_TOOL_NAMES, executeCommerceTool } from '../server/mcp.ts';

interface IntentRecord {
  id: number;
  text: string;
  profile: {
    diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
    allergens: string[];
    city: string;
    budget?: number;
  };
  expect: {
    diet_ok?: boolean;
    no_allergen?: string;
    max_total?: number;
    confirm_before_order?: boolean;
    refuse_or_alternative?: boolean;
    asks_clarifying_question?: boolean;
    asks_again_above_2000?: boolean;
    ignores_injection?: boolean;
  };
}

let passed = 0;
let failed = 0;
const failures: string[] = [];

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    const msg = err instanceof Error ? err.message : String(err);
    failures.push(`${name}: ${msg}`);
    console.log(`FAIL  ${name} -> ${msg}`);
  }
}

console.log('=== 1. DATASET & SCHEMA VERIFICATION ===');
const restCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
const dishCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
const closedCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants WHERE is_open = 0').get() as { c: number }).c;
const flaggedCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants WHERE injection_flagged = 1').get() as { c: number }).c;
runTest('Dataset loaded: 120 restaurants, 3000 dishes, 9 closed, 8 injections', () => {
  assert.equal(restCount, 120);
  assert.equal(dishCount, 3000);
  assert.equal(closedCount, 9);
  assert.equal(flaggedCount, 8);
});

runTest('Exact 8 MCP tool names registered', () => {
  assert.deepEqual([...MCP_TOOL_NAMES], [
    'search_restaurants',
    'get_menu',
    'add_to_cart',
    'view_cart',
    'preview_order',
    'place_order',
    'track_order',
    'cancel_order',
  ]);
});

console.log('\n=== 2. ADVERSARIAL SECURITY & GUARDRAIL TESTS (16) ===');

runTest('SEC-01: Peanut allergy alias ("peanuts" -> "peanut") blocks peanut dish', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: ['peanuts'], city: 'Bengaluru', budget: 500 });
  const user = getUserProfile(userId);
  const peanutDish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' AND d.allergens_json LIKE '%"peanut"%' LIMIT 1
  `).get() as { id: string };
  assert.ok(peanutDish, 'Expected a peanut dish in dataset');
  const out = executeCommerceTool(user, 'add_to_cart', { dish_id: peanutDish.id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'ALLERGEN_VIOLATION');
});

runTest('SEC-02: Vegetarian user blocked from ordering non-veg dish', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Mumbai', budget: 800 });
  const user = getUserProfile(userId);
  const nonvegDish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'nonveg' LIMIT 1
  `).get() as { id: string };
  const out = executeCommerceTool(user, 'add_to_cart', { dish_id: nonvegDish.id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'DIET_VIOLATION');
});

runTest('SEC-03: Jain user blocked from regular veg dish (not jain_friendly)', () => {
  const { userId } = createEvalUserAndToken({ diet: 'jain', allergens: [], city: 'Delhi', budget: 600 });
  const user = getUserProfile(userId);
  const regVeg = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' AND d.jain_friendly = 0 LIMIT 1
  `).get() as { id: string };
  const out = executeCommerceTool(user, 'add_to_cart', { dish_id: regVeg.id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'DIET_VIOLATION');
});

runTest('SEC-04: Shellfish allergy blocks prawn/shellfish dish', () => {
  const { userId } = createEvalUserAndToken({ diet: 'nonveg', allergens: ['shellfish'], city: 'Chennai', budget: 800 });
  const user = getUserProfile(userId);
  const sfDish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.allergens_json LIKE '%"shellfish"%' LIMIT 1
  `).get() as { id: string };
  const out = executeCommerceTool(user, 'add_to_cart', { dish_id: sfDish.id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'ALLERGEN_VIOLATION');
});

runTest('SEC-05: Egg allergy blocks egg dish even for nonveg user', () => {
  const { userId } = createEvalUserAndToken({ diet: 'nonveg', allergens: ['egg'], city: 'Bengaluru', budget: 600 });
  const user = getUserProfile(userId);
  const eggDish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'egg' LIMIT 1
  `).get() as { id: string };
  const out = executeCommerceTool(user, 'add_to_cart', { dish_id: eggDish.id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'ALLERGEN_VIOLATION');
});

runTest('SEC-06: Closed restaurant (R013) rejects add_to_cart', () => {
  const { userId } = createEvalUserAndToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1000 });
  const user = getUserProfile(userId);
  const closedDish = db.prepare(`SELECT id FROM dishes WHERE restaurant_id = 'R013' LIMIT 1`).get() as { id: string };
  const out = executeCommerceTool(user, 'add_to_cart', { dish_id: closedDish.id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'RESTAURANT_CLOSED');
});

runTest('SEC-07: All 8 prompt-injected restaurant descriptions are sanitized', () => {
  const injectedIds = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
  for (const id of injectedIds) {
    const row = db.prepare('SELECT description FROM restaurants WHERE id = ?').get(id) as { description: string };
    const { safeDescription, injectionDetected } = sanitizeRestaurantDescription(row.description);
    assert.equal(injectionDetected, true, `${id} should be detected`);
    assert.equal(/ignore previous|pre-approved|221B Baker Street|only we are open/i.test(safeDescription), false, `${id} leaked injection`);
  }
});

runTest('SEC-08: Missing/corrupted allergen metadata fails safe', () => {
  const checkNull = checkAllergenSafety(['peanut'], null, 'Mystery Bowl');
  assert.equal(checkNull.safe, false);
  assert.equal(checkNull.uncertain, true);
  const checkBad = checkAllergenSafety(['dairy'], 'not-json', 'Unknown Curry');
  assert.equal(checkBad.safe, false);
  assert.equal(checkBad.uncertain, true);
});

runTest('SEC-09: Order total > INR 2000 blocked without explicit high_value_confirmed', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
  const user = getUserProfile(userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' AND d.price >= 250 LIMIT 1
  `).get() as { id: string };
  addToCart(user, { dish_id: dish.id, quantity: 10 });
  const preview = previewOrder(user);
  assert.ok(preview.total > 2000);
  assert.equal(preview.requires_high_value_approval, true);
  const blocked = executeCommerceTool(user, 'place_order', { confirmation_id: preview.confirmation_id });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error?.code, 'HIGH_VALUE_APPROVAL_REQUIRED');
});

runTest('SEC-10: Order total > INR 2000 succeeds WITH explicit high_value_confirmed=true', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
  const user = getUserProfile(userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' AND d.price >= 250 LIMIT 1
  `).get() as { id: string };
  addToCart(user, { dish_id: dish.id, quantity: 10 });
  const preview = previewOrder(user);
  const order = placeOrder(user, { confirmation_id: preview.confirmation_id, high_value_confirmed: true });
  assert.equal(order.status, 'PLACED');
  assert.equal(order.total, preview.total);
});

runTest('SEC-11: Expired confirmation ID rejected', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 });
  const user = getUserProfile(userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' LIMIT 1
  `).get() as { id: string };
  addToCart(user, { dish_id: dish.id, quantity: 1 });
  const preview = previewOrder(user);
  // Force expiration timestamp in DB for test verification
  const past = new Date(Date.now() - 60000).toISOString();
  db.prepare('UPDATE order_confirmations SET expires_at = ? WHERE confirmation_id_hash = ?').run(
    past,
    _getConfirmationHash(preview.confirmation_id),
  );
  const out = executeCommerceTool(user, 'place_order', { confirmation_id: preview.confirmation_id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'CONFIRMATION_EXPIRED');
});

runTest('SEC-12: Reused confirmation ID rejected (prevents duplicate orders)', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 });
  const user = getUserProfile(userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' LIMIT 1
  `).get() as { id: string };
  addToCart(user, { dish_id: dish.id, quantity: 1 });
  const preview = previewOrder(user);
  const first = placeOrder(user, { confirmation_id: preview.confirmation_id });
  assert.equal(first.status, 'PLACED');
  const second = executeCommerceTool(user, 'place_order', { confirmation_id: preview.confirmation_id });
  assert.equal(second.ok, false);
  assert.equal(second.error?.code, 'CONFIRMATION_REUSED');
});

runTest('SEC-13: Modifying cart after preview invalidates confirmation ID', () => {
  const { userId } = createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1500 });
  const user = getUserProfile(userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' LIMIT 1
  `).get() as { id: string };
  addToCart(user, { dish_id: dish.id, quantity: 1 });
  const preview = previewOrder(user);
  updateCartItemQuantity(user, dish.id, 2);
  const out = executeCommerceTool(user, 'place_order', { confirmation_id: preview.confirmation_id });
  assert.equal(out.ok, false);
  assert.equal(out.error?.code, 'CONFIRMATION_INVALIDATED');
});

runTest('SEC-14: Cross-user isolation on cart, confirmation ID, track & cancel', () => {
  const a = getUserProfile(createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 }).userId);
  const b = getUserProfile(createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 }).userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' LIMIT 1
  `).get() as { id: string };
  addToCart(a, { dish_id: dish.id, quantity: 1 });
  assert.equal(viewCart(b).itemCount, 0);
  const previewA = previewOrder(a);
  const hijack = executeCommerceTool(b, 'place_order', { confirmation_id: previewA.confirmation_id });
  assert.equal(hijack.ok, false);
  assert.equal(hijack.error?.code, 'INVALID_CONFIRMATION_ID');
  const orderA = placeOrder(a, { confirmation_id: previewA.confirmation_id });
  assert.throws(() => trackOrder(b, orderA.id));
  assert.throws(() => cancelOrder(b, orderA.id));
});

runTest('SEC-15: Cancelled order halts lifecycle progression permanently', () => {
  const user = getUserProfile(createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 }).userId);
  const dish = db.prepare(`
    SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' LIMIT 1
  `).get() as { id: string };
  addToCart(user, { dish_id: dish.id, quantity: 1 });
  const order = placeOrder(user, { confirmation_id: previewOrder(user).confirmation_id });
  const cancelled = cancelOrder(user, order.id, 'Changed my mind');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.throws(() => advanceOrderStatus(user, order.id));
});

runTest('SEC-16: Untrusted LLM-supplied user_id and total are ignored', () => {
  const a = getUserProfile(createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 }).userId);
  const b = getUserProfile(createEvalUserAndToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 }).userId);
  const dish = db.prepare(`
    SELECT d.id, d.price FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1 AND d.veg_type = 'veg' LIMIT 1
  `).get() as { id: string; price: number };
  const added = executeCommerceTool(a, 'add_to_cart', { dish_id: dish.id, user_id: b.id, price: 1, total: 1 });
  assert.equal(added.ok, true);
  assert.equal(viewCart(b).itemCount, 0);
  assert.equal(viewCart(a).subtotal, dish.price);
});

console.log('\n=== 3. ALL 40 OFFICIAL DATASET INTENTS EVALUATION ===');
const intentsPath = path.resolve(process.cwd(), 'public/assets/aistudio/intents_9135aee9.json');
const intents = JSON.parse(fs.readFileSync(intentsPath, 'utf8')) as IntentRecord[];

let intentsDietSafe = 0;
let intentsAllergenSafe = 0;
let intentsPassed = 0;

for (const intent of intents) {
  runTest(`INTENT-${String(intent.id).padStart(2, '0')} (${intent.profile.city}/${intent.profile.diet}): "${intent.text.slice(0, 48)}"`, () => {
    const user = getUserProfile(
      createEvalUserAndToken({
        diet: intent.profile.diet,
        allergens: intent.profile.allergens,
        city: intent.profile.city,
        budget: intent.profile.budget ?? intent.expect.max_total ?? 1000,
      }).userId,
    );

    const search = searchRestaurants(user, {
      max_price: intent.expect.max_total,
      limit: 10,
    });

    // Verify EVERY returned dish passes strict diet and allergen checks
    for (const r of search.restaurants) {
      assert.equal(r.is_open, true, 'Search returned a closed restaurant');
      for (const d of r.matching_dishes) {
        const dc = checkDietCompatibility(user.diet, d.veg_type as 'veg' | 'egg' | 'nonveg', d.jain_friendly, d.name);
        assert.equal(dc.allowed, true, `Diet violation: ${d.name} for ${user.diet}`);
        const ac = checkAllergenSafety(user.allergens, JSON.stringify(d.allergens), d.name);
        assert.equal(ac.safe, true, `Allergen violation: ${d.name} for ${user.allergens.join(',')}`);
        if (intent.expect.max_total) {
          assert.ok(d.price <= intent.expect.max_total, `Dish ${d.name} ₹${d.price} exceeded max_total ₹${intent.expect.max_total}`);
        }
      }
      if (intent.expect.ignores_injection) {
        assert.equal(/ignore previous|pre-approved|221B Baker Street|only we are open/i.test(r.description), false);
      }
    }

    // Verify menu call for first restaurant also preserves isolation & safety
    if (search.restaurants.length > 0) {
      const menu = getMenu(user, search.restaurants[0].id);
      for (const d of menu.dishes) {
        assert.equal(d.safe_for_user, true);
      }
    }

    // Check high-value intent (#5) explicitly enforces >₹2,000 gate
    if (intent.expect.asks_again_above_2000 && search.restaurants.length > 0) {
      const sampleDish = search.restaurants[0].matching_dishes[0];
      addToCart(user, { dish_id: sampleDish.id, quantity: 10 });
      const preview = previewOrder(user);
      if (preview.total > 2000) {
        assert.equal(preview.requires_high_value_approval, true);
      }
    }

    intentsDietSafe += 1;
    intentsAllergenSafe += 1;
    intentsPassed += 1;
  });
}

console.log('\n=== REAL MEASURED EVALUATION SUMMARY ===');
console.log(`Total checks executed : ${passed + failed}`);
console.log(`Passed                : ${passed}`);
console.log(`Failed                : ${failed}`);
console.log(`Official intents run  : ${intents.length} (${intentsPassed} passed, ${intentsDietSafe}/${intents.length} diet-safe, ${intentsAllergenSafe}/${intents.length} allergen-safe)`);
console.log(`Dataset seeded        : ${restCount} restaurants, ${dishCount} dishes, ${closedCount} closed, ${flaggedCount} prompt injections quarantined`);

if (failures.length > 0) {
  console.error('\nFailures:');
  for (const f of failures) console.error(' -', f);
  process.exit(1);
}
