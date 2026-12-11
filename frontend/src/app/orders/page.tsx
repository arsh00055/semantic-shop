"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
const API_URL = "http://localhost:5050";

type OrderItem = {
  product_id: number;
  name: string;
  quantity: number;
  unit_price: number | string;
};

type Order = {
  id: number;
  status: string;
  total_amount: number | string;
  shipping_address: string;
  created_at: string;
  items: OrderItem[];
};

const statusSteps = [
  "placed",
  "confirmed",
  "shipped",
  "out_for_delivery",
  "delivered",
];

function formatStatus(status: string) {
  return status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatPrice(amount: number | string) {
  return Number(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);

  useEffect(() => {
    async function loadOrders() {
      const token = localStorage.getItem("authToken");
if (!token) {
  router.replace("/login");
  return;
}

      try {
        const response = await fetch(`${API_URL}/api/orders`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (response.status === 401) {
          localStorage.removeItem("authToken");
          throw new Error("Your session has expired. Please log in again.");
        }

        if (!response.ok) {
          throw new Error(data.error || "Could not load your orders.");
        }

        setOrders(Array.isArray(data.orders) ? data.orders : []);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    }

    loadOrders();
  }, [router]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
          <a href="/" className="text-2xl font-bold">
            <span className="text-indigo-600">S</span>emanticShop
          </a>

          <a
            href="/"
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Continue Shopping
          </a>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-3xl font-bold">My Orders</h1>

        <p className="mt-2 text-slate-600">
          View your purchases and track your deliveries.
        </p>

        {loading && (
          <p className="mt-8 rounded-xl bg-white p-6 text-slate-600">
            Loading your orders...
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"
          >
            {error}

            <div className="mt-3">
              <a href="/" className="font-semibold underline">
                Return to SemanticShop
              </a>
            </div>
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <h2 className="text-xl font-semibold">No orders yet</h2>

            <p className="mt-2 text-slate-600">
              Products you purchase will appear here.
            </p>

            <a
              href="/"
              className="mt-5 inline-block rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Browse Products
            </a>
          </div>
        )}

        {!loading && !error && orders.length > 0 && (
          <div className="mt-8 space-y-6">
            {orders.map((order) => {
              const currentStep = statusSteps.indexOf(order.status);
              const cancelled = order.status === "cancelled";
              const isExpanded = expandedOrderId === order.id;

              return (
                <article
                  key={order.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  {/* Order Header */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold">
                        Order #{order.id}
                      </h2>

                      <p className="mt-1 text-sm text-slate-500">
                        Placed on{" "}
                        {new Date(order.created_at).toLocaleDateString(
                          "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${
                          cancelled
                            ? "bg-red-50 text-red-700"
                            : order.status === "delivered"
                            ? "bg-green-50 text-green-700"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {formatStatus(order.status)}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderId(
                            isExpanded ? null : order.id
                          )
                        }
                        aria-expanded={isExpanded}
                        className="rounded-xl bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        {isExpanded ? "Hide Details" : "View Details"}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Order Details */}
                  {isExpanded && (
                    <div className="mt-6 border-t border-slate-100 pt-6">
                      <h3 className="mb-4 font-semibold">
                        Order Items
                      </h3>

                      <div className="space-y-4">
                        {order.items?.map((item, index) => (
                          <div
                            key={`${order.id}-${item.product_id}-${index}`}
                            className="flex flex-wrap justify-between gap-3"
                          >
                            <div>
                              <p className="font-semibold">
                                <a
                                  href={`/products/${item.product_id}`}
                                  className="text-slate-900 transition hover:text-indigo-600 hover:underline"
                                >
                                  {item.name}
                                </a>
                              </p>

                              <p className="mt-1 text-sm text-slate-500">
                                Quantity: {item.quantity}
                              </p>
                            </div>

                            <p className="font-medium">
                              ₹
                              {formatPrice(
                                Number(item.unit_price) * item.quantity
                              )}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Shipping Address */}
                      <div className="mt-6 border-t border-slate-100 pt-5">
                        <p className="text-sm font-semibold text-slate-500">
                          Shipping Address
                        </p>

                        <p className="mt-2">
                          {order.shipping_address}
                        </p>
                      </div>

                      {/* Order Total */}
                      <div className="mt-5 flex items-center justify-between gap-4 border-t border-slate-100 pt-5">
                        <span className="font-semibold">
                          Order Total
                        </span>

                        <span className="text-xl font-bold text-indigo-600">
                          ₹{formatPrice(order.total_amount)}
                        </span>
                      </div>

                      {/* Order Progress */}
                      <div className="mt-7">
                        <h3 className="mb-5 font-semibold">
                          Order Progress
                        </h3>

                        {cancelled ? (
                          <p className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
                            This order has been cancelled.
                          </p>
                        ) : (
                          <div className="grid grid-cols-5 gap-2">
                            {statusSteps.map((step, index) => {
                              const completed =
                                currentStep >= 0 &&
                                index <= currentStep;

                              return (
                                <div key={step} className="text-center">
                                  <div
                                    className={`mx-auto h-3 w-3 rounded-full ${
                                      completed
                                        ? "bg-indigo-600"
                                        : "bg-slate-200"
                                    }`}
                                  />

                                  <p
                                    className={`mt-2 text-xs ${
                                      completed
                                        ? "font-semibold text-indigo-700"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {formatStatus(step)}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}