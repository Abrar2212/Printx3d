import { useSyncExternalStore } from "react";
import { keychainText } from "./keychain-text";

export const MAX_CART_ITEM_QTY = 20;
const STORAGE_KEY = "printx3d_cart_v1";

export interface CartItem {
  key: string;
  customText: string;
  styleId: string;
  styleName: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  baseColorId: string | null;
  baseColorName: string;
  baseColorHex: string;
  fontStyle: string;
  fontName: string;
  material: string;
  unitPrice: number;
  quantity: number;
}

export interface CartItemDraft {
  customText: string;
  styleId: string;
  styleName: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  baseColorId: string | null;
  baseColorName: string;
  baseColorHex: string;
  fontStyle: string;
  fontName: string;
  material: string;
  unitPrice: number;
  maxLines?: number;
}

/** Deterministic identity key so identical designs merge quantity instead of duplicating rows. */
export function cartItemKey(draft: {
  customText: string;
  styleId: string;
  colorId: string;
  baseColorId: string | null;
  fontStyle: string;
  material: string;
  maxLines?: number;
}): string {
  const cleanText = keychainText(draft.customText, draft.maxLines);
  return [
    draft.styleId,
    draft.material,
    draft.fontStyle,
    draft.colorId,
    draft.baseColorId ?? "",
    cleanText,
  ].join("::");
}

export function addItemToCart(items: CartItem[], draft: CartItemDraft, addQty = 1): CartItem[] {
  const cleanText = keychainText(draft.customText, draft.maxLines);
  const key = cartItemKey({ ...draft, customText: cleanText });
  const delta = Math.max(1, Math.min(MAX_CART_ITEM_QTY, Math.floor(addQty)));

  const existingIndex = items.findIndex((i) => i.key === key);
  if (existingIndex >= 0) {
    return items.map((item, idx) =>
      idx === existingIndex
        ? {
            ...item,
            styleName: draft.styleName,
            colorName: draft.colorName,
            colorHex: draft.colorHex,
            baseColorName: draft.baseColorName,
            baseColorHex: draft.baseColorHex,
            fontName: draft.fontName,
            unitPrice: draft.unitPrice,
            quantity: Math.min(MAX_CART_ITEM_QTY, item.quantity + delta),
          }
        : item
    );
  }

  const next: CartItem = {
    key,
    customText: cleanText,
    styleId: draft.styleId,
    styleName: draft.styleName,
    colorId: draft.colorId,
    colorName: draft.colorName,
    colorHex: draft.colorHex,
    baseColorId: draft.baseColorId,
    baseColorName: draft.baseColorName,
    baseColorHex: draft.baseColorHex,
    fontStyle: draft.fontStyle,
    fontName: draft.fontName,
    material: draft.material,
    unitPrice: draft.unitPrice,
    quantity: delta,
  };

  return [...items, next];
}

export function setItemQuantity(items: CartItem[], key: string, quantity: number): CartItem[] {
  const nextQty = Math.floor(quantity);
  if (nextQty <= 0) return items.filter((i) => i.key !== key);
  return items.map((i) =>
    i.key === key ? { ...i, quantity: Math.min(MAX_CART_ITEM_QTY, nextQty) } : i
  );
}

export function removeItemFromCart(items: CartItem[], key: string): CartItem[] {
  return items.filter((i) => i.key !== key);
}

export function cartTotals(items: CartItem[]): { itemCount: number; subtotal: number } {
  let itemCount = 0;
  let subtotal = 0;
  for (const item of items) {
    itemCount += item.quantity;
    subtotal += item.unitPrice * item.quantity;
  }
  return { itemCount, subtotal };
}

function isValidCartItem(v: unknown): v is CartItem {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.key === "string" &&
    typeof o.customText === "string" &&
    typeof o.styleId === "string" &&
    typeof o.colorId === "string" &&
    typeof o.fontStyle === "string" &&
    typeof o.material === "string" &&
    typeof o.unitPrice === "number" &&
    typeof o.quantity === "number" &&
    o.quantity >= 1
  );
}

export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCartItem);
  } catch {
    return [];
  }
}

// ─── Reactive Client Store (localStorage + drawer state) ──────

const EMPTY_ITEMS: CartItem[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_ITEMS;
let drawerOpen = false;
let storageListenerBound = false;

function emit() {
  for (const listener of listeners) listener();
}

function bindStorageListener() {
  if (storageListenerBound || typeof window === "undefined") return;
  storageListenerBound = true;
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      cachedRaw = null;
      emit();
    }
  });
}

function readItemsSnapshot(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_ITEMS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    const parsed = parseStoredCart(raw);
    cachedItems = parsed.length === 0 ? EMPTY_ITEMS : parsed;
    return cachedItems;
  } catch {
    return cachedItems;
  }
}

function writeItems(next: CartItem[]) {
  cachedItems = next.length === 0 ? EMPTY_ITEMS : next;
  if (typeof window !== "undefined") {
    try {
      if (next.length === 0) {
        window.localStorage.removeItem(STORAGE_KEY);
        cachedRaw = null;
      } else {
        const serialized = JSON.stringify(next);
        window.localStorage.setItem(STORAGE_KEY, serialized);
        cachedRaw = serialized;
      }
    } catch {
      // Ignore storage quota / private-browsing write failures; keep in-memory state
    }
  }
  emit();
}

function subscribe(listener: () => void) {
  bindStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const cartActions = {
  addItem(draft: CartItemDraft, qty = 1) {
    const current = readItemsSnapshot();
    writeItems(addItemToCart(current, draft, qty));
  },
  updateQuantity(key: string, quantity: number) {
    const current = readItemsSnapshot();
    writeItems(setItemQuantity(current, key, quantity));
  },
  removeItem(key: string) {
    const current = readItemsSnapshot();
    writeItems(removeItemFromCart(current, key));
  },
  clearCart() {
    writeItems(EMPTY_ITEMS);
  },
  openCart() {
    if (!drawerOpen) {
      drawerOpen = true;
      emit();
    }
  },
  closeCart() {
    if (drawerOpen) {
      drawerOpen = false;
      emit();
    }
  },
};

export function useCart() {
  const items = useSyncExternalStore(subscribe, readItemsSnapshot, () => EMPTY_ITEMS);
  const isOpen = useSyncExternalStore(
    subscribe,
    () => drawerOpen,
    () => false
  );
  const { itemCount, subtotal } = cartTotals(items);

  return {
    items,
    itemCount,
    subtotal,
    isOpen,
    ...cartActions,
  };
}
