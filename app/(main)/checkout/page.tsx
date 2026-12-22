"use client";

import { FormEvent, useMemo, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatPrice } from "@/data/products";
import { useCartSidebar } from "@/components/shop/CartSidebarContext";
// REUSE: Only import your custom abstractions from firebase.ts
import {
  createDocument,
  createNextOrderNumber,
  getProductDocument,
  fetchActiveCoupon,
  redeemCoupon,
  getServerTimestamp
} from "@/lib/firebase";

const PAYMENT_EMAIL = "ahdigitizing@gmail.com";
const PAYMENT_WHATSAPP_INTL = "923004264955";

type SlipMethod = "whatsapp" | "email";
type PlacedOrder = { orderNo: string; total: number; customerName: string; email: string; method: SlipMethod };

function paymentSlipMessage(order: PlacedOrder) {
  return [
    "Hello AH Digitizing, I am sending the payment slip for my order.",
    `Order No: ${order.orderNo}`,
    `Amount: ${formatPrice(order.total)}`,
    `Name: ${order.customerName}`,
    `Email: ${order.email}`,
  ].join("\n");
}

function buildWhatsAppLink(order: PlacedOrder) {
  return `https://wa.me/${PAYMENT_WHATSAPP_INTL}?text=${encodeURIComponent(paymentSlipMessage(order))}`;
}

function buildEmailLink(order: PlacedOrder) {
  const subject = `Payment Slip - Order ${order.orderNo}`;
  const body = `${paymentSlipMessage(order)}\n\n(Please attach your payment slip to this email.)`;
  return `mailto:${PAYMENT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
type AppliedCoupon = {
  id: string;
  code: string;
  discountValue: string | number;
  type: "percentage" | "fixed";
  usage?: string | number;
  appliesTo?: string;
  selectedProductIds?: string[];
  selectedCategorySlugs?: string[];
} | null;
type CouponData = Exclude<AppliedCoupon, null>;

type CouponLine = { id: string; slug?: string; category?: string; lineTotal: number };

/** Is this cart line covered by the coupon's "Applies To" setting? */
function isLineEligible(coupon: CouponData, line: CouponLine) {
  if (coupon.appliesTo === "selected-products") {
    const ids = coupon.selectedProductIds ?? [];
    return ids.includes(line.id) || (!!line.slug && ids.includes(line.slug));
  }
  if (coupon.appliesTo === "collections") {
    return !!line.category && (coupon.selectedCategorySlugs ?? []).includes(line.category);
  }
  return true;
}

/** Discount only counts the eligible lines; a fixed discount never exceeds what those lines cost. */
function getCouponDiscount(coupon: AppliedCoupon, lines: CouponLine[]) {
  if (!coupon) return { discount: 0, eligibleSubtotal: 0 };
  const eligibleSubtotal = lines.filter((line) => isLineEligible(coupon, line)).reduce((sum, line) => sum + line.lineTotal, 0);
  const value = parseFloat(String(coupon.discountValue)) || 0;
  const raw = coupon.type === "percentage" ? (eligibleSubtotal * value) / 100 : value;
  const discount = Math.max(0, Math.min(raw, eligibleSubtotal));
  return { discount: Math.round(discount * 100) / 100, eligibleSubtotal };
}

export default function CheckoutPage() {
  const { items, clearCart } = useCartSidebar();
  const [submittingWith, setSubmittingWith] = useState<SlipMethod | null>(null);
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  // SECURE: Track verified server prices
  const [verifiedPrices, setVerifiedPrices] = useState<Record<string, number>>({});
  const [loadingPrices, setLoadingPrices] = useState(true);

  const [customerDetails, setCustomerDetails] = useState({
    firstName: "",
    lastName: "",
    email: "",
    company: "",
    deliveryEmail: "",
    instructions: "",
  });

  // SECURE: Verify pricing using the reusable `getProductDocument` wrapper
  useEffect(() => {
    async function fetchVerifiedPrices() {
      if (items.length === 0) {
        setLoadingPrices(false);
        return;
      }
      try {
        const pricesMap: Record<string, number> = {};

        await Promise.all(
          items.map(async (item) => {
            const productData = await getProductDocument(String(item.product.id));
            if (productData) {
              pricesMap[item.product.id] = productData.price;
            } else {
              pricesMap[item.product.id] = item.product.price; // Fallback
            }
          })
        );

        setVerifiedPrices(pricesMap);
      } catch (err) {
        console.error("Secure pricing verification failed:", err);
      } finally {
        setLoadingPrices(false);
      }
    }

    fetchVerifiedPrices();
  }, [items]);

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const actualPrice = verifiedPrices[item.product.id] ?? item.product.price;
      return sum + actualPrice * item.qty;
    }, 0);
  }, [items, verifiedPrices]);

  const cartLines = useMemo<CouponLine[]>(
    () =>
      items.map((item) => ({
        id: String(item.product.id),
        slug: item.product.slug,
        category: item.product.category,
        lineTotal: (verifiedPrices[item.product.id] ?? item.product.price) * item.qty,
      })),
    [items, verifiedPrices]
  );

  const { discount: couponDiscount, eligibleSubtotal: couponEligibleSubtotal } = useMemo(
    () => getCouponDiscount(appliedCoupon, cartLines),
    [appliedCoupon, cartLines]
  );

  const total = Math.max(0, subtotal - couponDiscount);

  // REUSE: Check coupons with your custom reusable abstraction
  async function handleApplyCoupon() {
    if (!couponCode.trim()) {
      setCouponError("Please enter a coupon code.");
      return;
    }

    setApplyingCoupon(true);
    setCouponError(null);

    try {
      const couponData = await fetchActiveCoupon<CouponData>(couponCode.trim());

      if (!couponData) {
        setCouponError("Invalid or expired coupon code.");
        setAppliedCoupon(null);
        return;
      }

      if (getCouponDiscount(couponData, cartLines).eligibleSubtotal <= 0) {
        setCouponError("This coupon doesn't apply to the items in your cart.");
        setAppliedCoupon(null);
        return;
      }

      setAppliedCoupon(couponData);
      setCouponError(null);
    } catch {
      setCouponError("Error checking coupon. Please try again.");
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const paymentMethod: SlipMethod = submitter?.value === "email" ? "email" : "whatsapp";

    if (items.length === 0) {
      setStatusMessage("Your cart is empty.");
      return;
    }

    // Open the WhatsApp tab during the click itself: once we await the order save,
    // Chrome no longer treats window.open as user-initiated and blocks it.
    const whatsappWindow = paymentMethod === "whatsapp" ? window.open("", "_blank") : null;
    if (whatsappWindow) {
      whatsappWindow.document.title = "Opening WhatsApp...";
      whatsappWindow.document.body.innerHTML =
        '<p style="font-family:sans-serif;text-align:center;margin-top:20vh;color:#374151">Placing your order and opening WhatsApp...</p>';
    }

    setPlacingOrder(true);
    setSubmittingWith(paymentMethod);
    setStatusMessage(null);
    setPlacedOrder(null);

    try {
      // SECURE DOUBLE CHECK: Verify data row snapshots again on execution
      const finalItems = await Promise.all(
        items.map(async (item) => {
          const productData = await getProductDocument(String(item.product.id));
          const truePrice = productData ? productData.price : item.product.price;

          return {
            productId: item.product.id,
            slug: item.product.slug,
            title: item.product.title,
            price: truePrice,
            qty: item.qty,
            lineTotal: truePrice * item.qty,
            image: item.product.heroImage,
          };
        })
      );

      const finalSubtotal = finalItems.reduce((sum, item) => sum + item.lineTotal, 0);
      const { discount: finalDiscount } = getCouponDiscount(
        appliedCoupon,
        finalItems.map((item, index) => ({
          id: String(item.productId),
          slug: item.slug,
          category: items[index]?.product.category,
          lineTotal: item.lineTotal,
        }))
      );
      const finalTotal = Math.max(0, finalSubtotal - finalDiscount);

      const orderNo = await createNextOrderNumber();
      const customerName = `${customerDetails.firstName} ${customerDetails.lastName}`.trim();

      // REUSE: Custom update usage handler from firebase.ts
      if (appliedCoupon) {
        await redeemCoupon(appliedCoupon.id);
      }

      // REUSE: Create database records securely via helper
      const orderId = await createDocument("orders", {
        orderNo,
        customerName,
        customerEmail: customerDetails.email,
        company: customerDetails.company || null,
        deliveryEmail: customerDetails.deliveryEmail || customerDetails.email,
        instructions: customerDetails.instructions || null,
        paymentMethod,
        paymentSlipVia: paymentMethod,
        paymentStatus: "Pending",
        orderStatus: "Ready",
        subtotal: finalSubtotal,
        total: finalTotal,
        couponApplied: appliedCoupon
          ? {
              id: appliedCoupon.id,
              code: appliedCoupon.code,
              discountValue: appliedCoupon.discountValue,
              appliesTo: appliedCoupon.appliesTo || "all-products",
              discountAmount: finalDiscount,
            }
          : null,
        items: finalItems,
        createdAt: getServerTimestamp(),
        updatedAt: getServerTimestamp(),
      });

      // Admin "new order" notification. Not awaited, so WhatsApp / email opens right away;
      // keepalive lets the request finish even if this tab navigates.
      fetch("/api/order/notify", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "place",
          orderId,
          customerEmail: customerDetails.email,
          orderType: "Shop",
        }),
      }).catch(() => {
        // Notification failure should not block the order.
      });

      const placed: PlacedOrder = { orderNo, total: finalTotal, customerName, email: customerDetails.email, method: paymentMethod };
      setPlacedOrder(placed);
      if (paymentMethod === "whatsapp") {
        const link = buildWhatsAppLink(placed);
        if (whatsappWindow && !whatsappWindow.closed) {
          whatsappWindow.opener = null;
          whatsappWindow.location.href = link;
        } else {
          // Popup was blocked: open WhatsApp in this tab instead.
          window.location.href = link;
        }
      } else {
        window.location.href = buildEmailLink(placed);
      }
      clearCart();
      setAppliedCoupon(null);
      setCouponCode("");
      setCustomerDetails({
        firstName: "",
        lastName: "",
        email: "",
        company: "",
        deliveryEmail: "",
        instructions: "",
      });
      setStatusMessage(`Thank you! Your order ${orderNo} has been placed. Please send your payment slip to confirm it.`);
    } catch (error) {
      whatsappWindow?.close();
      console.error("Checkout process pipeline error:", error);
      setStatusMessage("We could not complete your layout transaction.");
    } finally {
      setPlacingOrder(false);
      setSubmittingWith(null);
    }
  }

  return (
    <main className="bg-[#f1f2f4] pb-16">
      <section className="mx-auto w-full max-w-7xl px-4 pt-10">
        <div className="rounded-3xl bg-white p-8 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">
                Checkout
              </p>
              <h1 className="text-3xl font-bold text-gray-900">Checkout</h1>
            </div>
            <Link
              href="/cart"
              className="rounded-full border border-primary px-5 py-2 text-sm font-semibold cursor-pointer text-primary transition hover:bg-primary hover:text-white"
            >
              Back to Cart
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[1.4fr_1fr]">
            {loadingPrices ? (
              <div className="flex h-64 items-center justify-center sm:col-span-2">
                <p className="text-sm text-gray-500 font-medium">Verifying dynamic server pricing schema...</p>
              </div>
            ) : (
              <>
                <form className="space-y-8" onSubmit={handlePlaceOrder}>
                  {/* Customer Details */}
                  <div className="rounded-2xl border border-gray-200 p-6">
                    <h2 className="text-lg font-semibold text-gray-900">Customer Details</h2>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <label className="text-sm font-semibold text-gray-700">First Name</label>
                        <input
                          required
                          type="text"
                          value={customerDetails.firstName}
                          onChange={(event) => setCustomerDetails((current) => ({ ...current, firstName: event.target.value }))}
                          className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary"
                          placeholder="eg: Jason"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-semibold text-gray-700">Last Name</label>
                        <input
                          required
                          type="text"
                          value={customerDetails.lastName}
                          onChange={(event) => setCustomerDetails((current) => ({ ...current, lastName: event.target.value }))}
                          className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary"
                          placeholder="eg: Smith"
                        />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <label className="text-sm font-semibold text-gray-700">Email</label>
                        <input
                          required
                          type="email"
                          value={customerDetails.email}
                          onChange={(event) => setCustomerDetails((current) => ({ ...current, email: event.target.value }))}
                          className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary"
                          placeholder="eg: you@example.com"
                        />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <label className="text-sm font-semibold text-gray-700">Company</label>
                        <input
                          type="text"
                          value={customerDetails.company}
                          onChange={(event) => setCustomerDetails((current) => ({ ...current, company: event.target.value }))}
                          className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary"
                          placeholder="eg: AH Digitizing"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Project Details */}
                  <div className="rounded-2xl border border-gray-200 p-6">
                    <h2 className="text-lg font-semibold text-gray-900">Project Details</h2>
                    <div className="mt-4 grid gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-semibold text-gray-700">Delivery Email</label>
                        <input
                          type="email"
                          value={customerDetails.deliveryEmail}
                          onChange={(event) => setCustomerDetails((current) => ({ ...current, deliveryEmail: event.target.value }))}
                          className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary"
                          placeholder="eg: delivery@example.com"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-semibold text-gray-700">Instructions</label>
                        <textarea
                          rows={4}
                          value={customerDetails.instructions}
                          onChange={(event) => setCustomerDetails((current) => ({ ...current, instructions: event.target.value }))}
                          className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary"
                          placeholder="eg: Thread choices, specific dimensions, formatting..."
                        />
                      </div>
                    </div>
                  </div>

                  {statusMessage ? (
                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-700">
                      {statusMessage}
                    </div>
                  ) : null}
                  {placedOrder ? (
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 text-sm text-gray-700">
                      <p className="font-semibold text-gray-900">
                        Next step: send your payment slip for order {placedOrder.orderNo} ({formatPrice(placedOrder.total)})
                      </p>
                      <p className="mt-1">Your order will be processed once we receive and verify the payment slip.</p>
                      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                        {placedOrder.method === "whatsapp" ? (
                        <a
                          href={buildWhatsAppLink(placedOrder)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 rounded-full bg-[#25D366] px-5 py-3 text-center font-semibold text-white transition hover:opacity-90"
                        >
                          Send Slip on WhatsApp
                        </a>
                        ) : (
                        <a
                          href={buildEmailLink(placedOrder)}
                          className="flex-1 rounded-full border border-primary px-5 py-3 text-center font-semibold text-primary transition hover:bg-primary hover:text-white"
                        >
                          Send Slip by Email
                        </a>
                        )}
                      </div>
                    </div>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="submit"
                      name="slipMethod"
                      value="whatsapp"
                      disabled={placingOrder}
                      className="w-full rounded-full cursor-pointer bg-[#25D366] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submittingWith === "whatsapp" ? "Placing Order..." : "Submit with WhatsApp"}
                    </button>
                    <button
                      type="submit"
                      name="slipMethod"
                      value="email"
                      disabled={placingOrder}
                      className="w-full rounded-full cursor-pointer bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submittingWith === "email" ? "Placing Order..." : "Submit with Email"}
                    </button>
                  </div>
                </form>

                <aside className="h-fit rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-semibold text-gray-900">Order Summary</h2>
                  <div className="mt-4 space-y-4">
                    {items.map((item) => {
                      const truePrice = verifiedPrices[item.product.id] ?? item.product.price;
                      return (
                        <div key={item.product.id} className="flex items-center gap-3">
                          <div className="relative h-14 w-14 overflow-hidden rounded-lg bg-gray-100">
                            <Image
                              src={item.product.heroImage?.trim() || "/logo.png"}
                              alt={item.product.title}
                              fill
                              className="object-cover"
                              sizes="56px"
                            />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm font-semibold text-gray-900">
                              {item.product.title}
                            </p>
                            <p className="text-xs text-gray-500">Qty {item.qty}</p>
                          </div>
                          <span className="text-sm font-semibold text-gray-900">
                            {formatPrice(truePrice * item.qty)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Coupon section */}
                  <div className="mt-6 rounded-2xl border border-gray-200 p-4">
                    <label className="text-sm font-semibold text-gray-900">Coupon Code</label>
                    <div className="mt-3 flex gap-3">
                      <input
                        type="text"
                        value={couponCode}
                        disabled={!!appliedCoupon || applyingCoupon}
                        onChange={(event) => setCouponCode(event.target.value)}
                        placeholder={appliedCoupon ? `Applied: ${appliedCoupon.code}` : "Enter coupon code"}
                        className="flex-1 rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-primary disabled:bg-gray-50 disabled:text-gray-400"
                      />
                      <button
                        type="button"
                        onClick={appliedCoupon ? () => { setAppliedCoupon(null); setCouponCode(""); } : handleApplyCoupon}
                        disabled={applyingCoupon}
                        className="rounded-xl border cursor-pointer border-primary px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary hover:text-white disabled:opacity-50"
                      >
                        {applyingCoupon ? "..." : appliedCoupon ? "Remove" : "Apply"}
                      </button>
                    </div>
                    {couponError && (
                      <p className="mt-2 text-xs font-semibold text-red-500">{couponError}</p>
                    )}
                    {appliedCoupon && (
                      <p className="mt-2 text-xs font-semibold text-emerald-600">
                        Success! Discount applied.
                      </p>
                    )}
                  </div>

                  <div className="mt-6 space-y-3 text-sm text-gray-600">
                    <div className="flex items-center justify-between">
                      <span>Subtotal</span>
                      <span className="font-semibold text-gray-900">
                        {formatPrice(subtotal)}
                      </span>
                    </div>
                    {appliedCoupon && (
                      <div className="flex items-center justify-between text-emerald-600">
                        <span>
                          Discount ({appliedCoupon.code}
                          {appliedCoupon.type === "percentage" ? ` · ${appliedCoupon.discountValue}%` : ""})
                          {appliedCoupon.appliesTo && appliedCoupon.appliesTo !== "all-products" ? (
                            <span className="block text-[11px] font-normal text-emerald-700/80">
                              On eligible items ({formatPrice(couponEligibleSubtotal)})
                            </span>
                          ) : null}
                        </span>
                        <span>-{formatPrice(couponDiscount)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span>Processing</span>
                      <span className="font-semibold text-gray-900">$0.00</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-gray-200 pt-3 text-base font-semibold text-gray-900">
                      <span>Total</span>
                      <span>{formatPrice(total)}</span>
                    </div>
                  </div>
                  <p className="mt-4 text-xs text-gray-500">
                    We will confirm details by email before production begins.
                  </p>
                </aside>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
