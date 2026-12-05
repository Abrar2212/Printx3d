"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBagShopping } from "@fortawesome/free-solid-svg-icons";
import { useCart } from "@/lib/cart";
import CartDrawer from "./CartDrawer";

export default function HeaderCartButton() {
  const { itemCount, openCart } = useCart();

  return (
    <>
      <button
        type="button"
        onClick={openCart}
        aria-label={itemCount > 0 ? `Open cart (${itemCount} items)` : "Open cart"}
        className="h-10 px-3 sm:px-3.5 inline-flex items-center gap-2 rounded-full text-sm font-bold text-primary-navy hover:bg-primary-navy/5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-navy/30"
      >
        <FontAwesomeIcon icon={faBagShopping} className="text-sm" />
        <span className="hidden sm:inline">Cart</span>
        {itemCount > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-brand text-white text-xs font-extrabold inline-flex items-center justify-center tabular-nums">
            {itemCount}
          </span>
        )}
      </button>
      <CartDrawer />
    </>
  );
}
