import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addItemToCart,
  cartItemKey,
  cartTotals,
  MAX_CART_ITEM_QTY,
  parseStoredCart,
  removeItemFromCart,
  setItemQuantity,
  type CartItemDraft,
} from "./cart";

const sampleDraft: CartItemDraft = {
  customText: "Imran",
  styleId: "style-keychain",
  styleName: "Keychain",
  colorId: "col-orange",
  colorName: "Flame Orange",
  colorHex: "#FF6600",
  baseColorId: "col-black",
  baseColorName: "Matte Black",
  baseColorHex: "#111111",
  fontStyle: "helvetiker_bold",
  fontName: "Bold Block",
  material: "PLA",
  unitPrice: 120,
};

test("addItemToCart merges identical designs and separates distinct names/colors", () => {
  let cart = addItemToCart([], sampleDraft, 1);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 1);

  // Whitespace-equivalent text merges into the same cart row
  cart = addItemToCart(cart, { ...sampleDraft, customText: "  Imran  " }, 2);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 3);

  // Different name adds a second row
  cart = addItemToCart(cart, { ...sampleDraft, customText: "Abrar" }, 1);
  assert.equal(cart.length, 2);

  const totals = cartTotals(cart);
  assert.equal(totals.itemCount, 4);
  assert.equal(totals.subtotal, 480);
});

test("setItemQuantity clamps to MAX_CART_ITEM_QTY and removes on 0", () => {
  const key = cartItemKey(sampleDraft);
  let cart = addItemToCart([], sampleDraft, 1);

  cart = setItemQuantity(cart, key, 99);
  assert.equal(cart[0].quantity, MAX_CART_ITEM_QTY);

  cart = setItemQuantity(cart, key, 0);
  assert.equal(cart.length, 0);
});

test("removeItemFromCart removes only matching key and parseStoredCart handles bad JSON", () => {
  let cart = addItemToCart([], sampleDraft, 1);
  cart = addItemToCart(cart, { ...sampleDraft, customText: "Sara" }, 2);
  const firstKey = cart[0].key;

  cart = removeItemFromCart(cart, firstKey);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].customText, "Sara");

  assert.deepEqual(parseStoredCart("not-json"), []);
  assert.deepEqual(parseStoredCart(JSON.stringify({ nope: true })), []);
  assert.equal(parseStoredCart(JSON.stringify(cart)).length, 1);
});
