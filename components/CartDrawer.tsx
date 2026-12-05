"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowRight,
  faBagShopping,
  faCheck,
  faCircleExclamation,
  faCopy,
  faMinus,
  faPlus,
  faSpinner,
  faTrashCan,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { MAX_CART_ITEM_QTY, useCart } from "@/lib/cart";
import { oneLine } from "@/lib/keychain-text";
import { materialName } from "@/lib/materials";

const fieldClass =
  "w-full px-4 rounded-xl border border-border-subtle bg-surface text-base text-primary-navy placeholder:text-muted focus:outline-none focus:border-primary-navy focus:ring-4 focus:ring-primary-navy/10 transition-colors";

export default function CartDrawer() {
  const router = useRouter();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { items, itemCount, subtotal, isOpen, updateQuantity, removeItem, clearCart, closeCart } =
    useCart();

  const [step, setStep] = useState<"cart" | "checkout">("cart");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [orderResult, setOrderResult] = useState<{
    id: string;
    orderCode: string;
    phone: string;
    totalPrice: number;
    itemCount: number;
    summaryLabel: string;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [isOpen]);

  // Return to cart view automatically if all items are removed while on checkout step
  useEffect(() => {
    if (step === "checkout" && items.length === 0 && !orderResult) {
      setStep("cart");
    }
  }, [items.length, orderResult, step]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (loading) return;
    setStep("cart");
    setError(null);
    setOrderResult(null);
    closeCart();
  };

  const goToStudio = () => {
    handleClose();
    if (pathname === "/") {
      document.getElementById("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      router.push("/#studio");
    }
  };

  const handleCopyId = () => {
    if (!orderResult) return;
    navigator.clipboard.writeText(orderResult.orderCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (!phone.trim()) {
      setError("Please enter your phone number so we can reach you.");
      return;
    }
    if (!address.trim()) {
      setError("Please enter your delivery address.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Please enter your email address for the order confirmation.");
      return;
    }

    setLoading(true);
    setError(null);

    const snapshotCount = itemCount;
    const snapshotTotal = subtotal;
    const snapshotLabel =
      items.length === 1
        ? `“${oneLine(items[0].customText)}” × ${items[0].quantity}`
        : `${snapshotCount} keychains (${items.length} designs)`;

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({
            customText: i.customText,
            styleId: i.styleId,
            colorId: i.colorId,
            baseColorId: i.baseColorId,
            fontStyle: i.fontStyle,
            material: i.material,
            quantity: i.quantity,
          })),
          customerName: name.trim() || "Customer",
          customerEmail: email.trim(),
          customerPhone: phone.trim(),
          shippingAddress: address.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to place order. Please try again.");
        return;
      }

      clearCart();
      setPhone("");
      setAddress("");
      setName("");
      setEmail("");
      setOrderResult({
        id: data.id,
        orderCode: data.orderCode || `PX-${data.id.slice(0, 8).toUpperCase()}`,
        phone: phone.trim(),
        totalPrice: Number(data.totalPrice || snapshotTotal),
        itemCount: snapshotCount,
        summaryLabel: snapshotLabel,
      });
    } catch {
      setError("Network problem. Check your internet and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cart-drawer-title"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="ml-auto mr-0 my-0 h-dvh max-h-dvh w-full max-w-md bg-surface text-primary-navy p-0 shadow-2xl sm:rounded-l-3xl backdrop:bg-primary-navy/50 backdrop:backdrop-blur-sm"
    >
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === "checkout" && !orderResult && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep("cart");
                }}
                disabled={loading}
                aria-label="Back to cart"
                className="w-9 h-9 -ml-1.5 rounded-lg flex items-center justify-center text-secondary-slate hover:text-primary-navy hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faArrowLeft} className="text-sm" />
              </button>
            )}
            <h2 id="cart-drawer-title" className="text-lg font-extrabold tracking-tight truncate">
              {orderResult
                ? "Order placed"
                : step === "checkout"
                  ? "Where should we deliver?"
                  : "Your cart"}
            </h2>
            {step === "cart" && !orderResult && itemCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-brand-tint text-brand text-xs font-bold tabular-nums">
                {itemCount}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            aria-label="Close cart"
            className="-mr-2 w-10 h-10 rounded-lg flex items-center justify-center text-secondary-slate hover:text-primary-navy hover:bg-surface-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-navy/30"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        {/* Body */}
        {orderResult ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="text-center space-y-3 pt-2">
              <div className="w-14 h-14 rounded-full bg-success/15 text-tertiary-sage flex items-center justify-center mx-auto text-xl">
                <FontAwesomeIcon icon={faCheck} />
              </div>
              <p className="text-sm text-secondary-slate">Your order code</p>
              <div className="flex items-center justify-center gap-2">
                <span className="text-2xl font-bold font-mono tracking-tight">
                  {orderResult.orderCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="h-9 px-3 rounded-lg border border-border hover:bg-bg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FontAwesomeIcon icon={copied ? faCheck : faCopy} className="text-xs" />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="text-sm text-secondary-slate" aria-live="polite">
                Save this code to track your order. We&apos;ll call{" "}
                <strong className="text-primary-navy">{orderResult.phone}</strong> before delivery.
              </p>
            </div>

            <dl className="text-sm divide-y divide-border border-y border-border">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-secondary-slate">Items</dt>
                <dd className="font-medium text-right">{orderResult.summaryLabel}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-secondary-slate">Pay on delivery</dt>
                <dd className="font-semibold tabular-nums">৳{orderResult.totalPrice.toFixed(2)}</dd>
              </div>
            </dl>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleClose}
                className="h-12 rounded-full border border-border-subtle hover:bg-cream font-bold text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-navy/20"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = orderResult.id;
                  handleClose();
                  router.push(`/track/${id}`);
                }}
                className="h-12 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
              >
                Track order
                <FontAwesomeIcon icon={faArrowRight} className="text-xs" />
              </button>
            </div>
          </div>
        ) : step === "checkout" ? (
          <form onSubmit={handlePlaceOrder} className="flex-1 flex flex-col min-h-0" noValidate>
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-bg text-sm">
                <span className="font-semibold text-primary-navy">
                  {itemCount} {itemCount === 1 ? "keychain" : "keychains"}
                </span>
                <span className="font-bold tabular-nums">৳{subtotal.toFixed(2)}</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cart-phone" className="block text-sm font-semibold">
                  Phone number
                </label>
                <input
                  id="cart-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  autoFocus
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01700-000000"
                  className={`${fieldClass} h-12`}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cart-address" className="block text-sm font-semibold">
                  Delivery address
                </label>
                <textarea
                  id="cart-address"
                  required
                  rows={2}
                  autoComplete="street-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House, road, area, city"
                  className={`${fieldClass} py-3 resize-none`}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cart-name" className="block text-sm font-semibold">
                  Name <span className="font-normal text-secondary-slate">(optional)</span>
                </label>
                <input
                  id="cart-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`${fieldClass} h-12`}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cart-email" className="block text-sm font-semibold">
                  Email <span className="font-normal text-secondary-slate">(for your order confirmation)</span>
                </label>
                <input
                  id="cart-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="For order confirmation"
                  className={`${fieldClass} h-12`}
                />
              </div>

              {error && (
                <p role="alert" className="text-sm font-medium text-error-ink flex items-start gap-2">
                  <FontAwesomeIcon icon={faCircleExclamation} className="mt-0.5" />
                  {error}
                </p>
              )}
            </div>

            <div className="p-5 sm:px-6 border-t border-border bg-surface space-y-2.5 shrink-0">
              <button
                type="submit"
                disabled={loading || !phone.trim() || !address.trim() || !email.trim()}
                className="w-full h-12 rounded-full bg-brand hover:bg-brand-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
              >
                {loading ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} spin />
                    Placing order…
                  </>
                ) : (
                  <>Place order · ৳{subtotal.toFixed(2)}</>
                )}
              </button>
              <p className="text-xs text-center text-secondary-slate">
                Cash on delivery · Keyrings included
              </p>
            </div>
          </form>
        ) : items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
            <div className="w-14 h-14 rounded-full bg-brand-tint text-brand flex items-center justify-center text-xl">
              <FontAwesomeIcon icon={faBagShopping} />
            </div>
            <div className="space-y-1">
              <p className="font-bold text-base">Your cart is empty</p>
              <p className="text-sm text-secondary-slate">
                Design a custom keychain and add it here.
              </p>
            </div>
            <button
              type="button"
              onClick={goToStudio}
              className="h-11 px-6 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
            >
              Design yours
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto divide-y divide-border px-5 sm:px-6">
              {items.map((item) => (
                <div key={item.key} className="py-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        aria-hidden
                        className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center border border-black/10 mt-0.5"
                        style={{ backgroundColor: item.baseColorHex }}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-black/10"
                          style={{ backgroundColor: item.colorHex }}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold truncate">&ldquo;{oneLine(item.customText)}&rdquo;</div>
                        <div className="text-xs text-secondary-slate">
                          {item.colorName} on {item.baseColorName}
                        </div>
                        <div className="text-xs text-secondary-slate">
                          {item.styleName} · {item.fontName} · {materialName(item.material) || item.material}
                        </div>
                      </div>
                    </div>

                    <div className="font-bold text-sm tabular-nums shrink-0">
                      ৳{(item.unitPrice * item.quantity).toFixed(2)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pl-13">
                    <div
                      role="group"
                      aria-label={`Quantity for ${oneLine(item.customText)}`}
                      className="inline-flex items-center rounded-lg border border-border bg-bg"
                    >
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.key, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="w-8 h-8 flex items-center justify-center text-primary-navy hover:bg-surface rounded-l-lg transition-colors cursor-pointer"
                      >
                        <FontAwesomeIcon icon={faMinus} className="text-[11px]" />
                      </button>
                      <span className="w-7 text-center text-xs font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.key, item.quantity + 1)}
                        disabled={item.quantity >= MAX_CART_ITEM_QTY}
                        aria-label="Increase quantity"
                        className="w-8 h-8 flex items-center justify-center text-primary-navy hover:bg-surface rounded-r-lg disabled:opacity-30 transition-colors cursor-pointer"
                      >
                        <FontAwesomeIcon icon={faPlus} className="text-[11px]" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      aria-label={`Remove ${oneLine(item.customText)}`}
                      className="h-8 px-2.5 rounded-lg text-xs font-semibold text-secondary-slate hover:text-error-ink hover:bg-error/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FontAwesomeIcon icon={faTrashCan} className="text-xs" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-5 sm:px-6 border-t border-border bg-surface space-y-3 shrink-0">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-secondary-slate">Total</span>
                <span className="font-display text-2xl font-extrabold tabular-nums">
                  ৳{subtotal.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={goToStudio}
                  className="h-12 px-4 rounded-full border border-border-subtle hover:bg-cream font-bold text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-navy/20"
                >
                  Add another
                </button>
                <button
                  type="button"
                  onClick={() => setStep("checkout")}
                  className="h-12 px-4 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
                >
                  Checkout
                  <FontAwesomeIcon icon={faArrowRight} className="text-xs" />
                </button>
              </div>
              <p className="text-xs text-center text-secondary-slate">
                Cash on delivery · Keyring included
              </p>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
