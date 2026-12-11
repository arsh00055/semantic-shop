"use client";
import { useRouter } from "next/navigation";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import OrderAssistant from "./components/OrderAssistant";

type Product = {
  id: number;
  name: string;
  description: string;
  image_url: string | null;
  price?: number | string;
  similarity?: number;
};

type CartItem = {
  cart_item_id: number;
  product_id: number;
  quantity: number;
  name: string;
  description: string;
  image_url: string | null;
  price: number | string;
};

const API_URL = "http://localhost:5050";

function formatPrice(value: number | string | undefined) {
  const price = Number(value ?? 0);

  return `₹${(Number.isFinite(price) ? price : 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getToken() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("authToken") ?? "";
}

export default function Home() {
  const router = useRouter();
const [authChecking, setAuthChecking] = useState(true);

useEffect(() => {
  const token = getToken();

  if (!token) {
    router.replace("/login");
  } else {
    setAuthChecking(false);
  }
}, [router]);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState("");
  const [message, setMessage] = useState("");

  const [shippingAddress, setShippingAddress] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const cartCount = useMemo(
    () => cartItems.reduce((total, item) => total + item.quantity, 0),
    [cartItems]
  );

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (total, item) =>
          total + Number(item.price ?? 0) * item.quantity,
        0
      ),
    [cartItems]
  );

  const loadCart = useCallback(async () => {
    const token = getToken();

    if (!token) {
      setCartItems([]);
      setCartError("Please log in before using your cart.");
      return;
    }

    setCartLoading(true);
    setCartError("");

    try {
      const response = await fetch(`${API_URL}/api/cart`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load your cart.");
      }

      setCartItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setCartError(
        err instanceof Error ? err.message : "Could not load your cart."
      );
    } finally {
      setCartLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getToken()) {
      void loadCart();
    }
  }, [loadCart]);

  useEffect(() => {
    if (!cartOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCartOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => window.removeEventListener("keydown", handleEscape);
  }, [cartOpen]);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const searchText = query.trim();

    if (!searchText) {
      setError("Please enter what you are looking for.");
      return;
    }

    setLoading(true);
    setError("");
    setSearched(true);
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/search?q=${encodeURIComponent(searchText)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Search failed. Please try again.");
      }

      setProducts(data.results ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to the search API. Check that the backend is running."
      );

      setProducts([]);
    } finally {
      setLoading(false);
    }
  }

  async function addToCart(product: Product) {
    const token = getToken();

    if (!token) {
      setMessage("Please log in before adding products to your cart.");
      return;
    }

    setMessage("");
    setCartError("");

    try {
      const response = await fetch(`${API_URL}/api/cart/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId: product.id,
          quantity: 1,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not add this product to cart.");
      }

      setMessage(`${product.name} added to your cart.`);
      await loadCart();
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Could not add product to cart."
      );
    }
  }

  async function updateQuantity(item: CartItem, quantity: number) {
    if (quantity < 1) return;

    const token = getToken();

    if (!token) {
      setCartError("Please log in again.");
      return;
    }

    setCartError("");

    try {
      const response = await fetch(
        `${API_URL}/api/cart/items/${item.cart_item_id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ quantity }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update quantity.");
      }

      await loadCart();
    } catch (err) {
      setCartError(
        err instanceof Error ? err.message : "Could not update quantity."
      );
    }
  }

  async function removeFromCart(item: CartItem) {
    const token = getToken();

    if (!token) {
      setCartError("Please log in again.");
      return;
    }

    setCartError("");

    try {
      const response = await fetch(
        `${API_URL}/api/cart/items/${item.cart_item_id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not remove this product.");
      }

      setMessage(`${item.name} removed from your cart.`);
      await loadCart();
    } catch (err) {
      setCartError(
        err instanceof Error ? err.message : "Could not remove product."
      );
    }
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!shippingAddress.trim()) {
      setCartError("Please enter your shipping address.");
      return;
    }

    if (cartItems.length === 0) {
      setCartError("Your cart is empty.");
      return;
    }

    const token = getToken();

    if (!token) {
      setCartError("Please log in before placing an order.");
      return;
    }

    setCheckoutLoading(true);
    setCartError("");

    try {
      const response = await fetch(`${API_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shippingAddress: shippingAddress.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not place your order.");
      }

      setCartItems([]);
      setShippingAddress("");
      setMessage(`Order #${data.order?.id ?? ""} placed successfully!`);
      setCartOpen(false);

      await loadCart();
    } catch (err) {
      setCartError(
        err instanceof Error ? err.message : "Could not place your order."
      );
    } finally {
      setCheckoutLoading(false);
    }
  }

  async function openCart() {
    setCartOpen(true);
    setCartError("");
    await loadCart();
  }
  useEffect(() => {
  const params = new URLSearchParams(window.location.search);

  if (params.get("checkout") === "1") {
    setCartOpen(true);
    setCartError("");
    void loadCart();

    // Remove checkout parameter from URL
    window.history.replaceState({}, "", "/");
  }
}, [loadCart]);

  const suggestions = [
    "shoes for morning jogging",
    "something for home workouts",
    "a device for gaming",
  ];

  function handleLogout() {
  localStorage.removeItem("authToken");
  localStorage.removeItem("userData");

  window.location.href = "/login";
}
if (authChecking) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <p className="text-lg font-medium text-slate-600">
        Checking login...
      </p>
    </main>
  );
}
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-5">
          <a href="/" className="text-2xl font-bold tracking-tight">
            <span className="text-indigo-600">S</span>emanticShop
          </a>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 sm:inline-block">
              AI-Powered Search
            </span>

            {/* My Orders button */}
            <a
              href="/orders"
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
            >
              My Orders
            </a>

            <button
              type="button"
              onClick={() => void openCart()}
              className="relative z-40 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200"
              aria-expanded={cartOpen}
              aria-controls="shopping-cart-panel"
            >
              🛒 Cart

              <span className="rounded-full bg-white px-2 py-0.5 text-sm font-bold text-indigo-700">
                {cartCount}
              </span>
            </button>
            <button
  type="button"
  onClick={handleLogout}
  className="rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50"
>
  Logout
</button>
          </div>
        </div>
      </header>

      {/* Fixed cart modal */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 px-4 py-6 sm:px-8"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setCartOpen(false);
            }
          }}
        >
          <section
            id="shopping-cart-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            className="relative mx-auto my-4 w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:my-10 sm:p-8"
          >
            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 id="cart-title" className="text-2xl font-bold">
                Your Shopping Cart
              </h2>

              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            {cartLoading && (
              <p className="py-5 text-slate-500">Loading your cart...</p>
            )}

            {cartError && (
              <p
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {cartError}
              </p>
            )}

            {!cartLoading && cartItems.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-8 text-center text-slate-600">
                Your cart is empty. Add a product to get started.
              </p>
            )}

            {cartItems.length > 0 && (
              <>
                <div className="divide-y divide-slate-200">
                  {cartItems.map((item) => (
                    <article
                      key={item.cart_item_id}
                      className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center"
                    >
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-24 w-24 rounded-xl bg-slate-100 object-cover"
                        />
                      ) : (
                        <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-400">
                          No image
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold">{item.name}</h3>

                        <p className="mt-1 text-sm text-slate-500">
                          {item.description}
                        </p>

                        <p className="mt-2 font-semibold text-indigo-600">
                          {formatPrice(item.price)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={item.quantity <= 1}
                          onClick={() =>
                            void updateQuantity(item, item.quantity - 1)
                          }
                          aria-label={`Decrease ${item.name} quantity`}
                          className="h-10 w-10 cursor-pointer rounded-lg border border-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          −
                        </button>

                        <span className="min-w-5 text-center font-semibold">
                          {item.quantity}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            void updateQuantity(item, item.quantity + 1)
                          }
                          aria-label={`Increase ${item.name} quantity`}
                          className="h-10 w-10 cursor-pointer rounded-lg border border-slate-200 hover:bg-slate-50"
                        >
                          +
                        </button>

                        <button
                          type="button"
                          onClick={() => void removeFromCart(item)}
                          className="cursor-pointer px-2 py-2 text-sm font-medium text-red-600 hover:text-red-800"
                        >
                          Remove
                        </button>
                      </div>

                      <p className="min-w-24 text-right font-bold">
                        {formatPrice(
                          Number(item.price ?? 0) * item.quantity
                        )}
                      </p>
                    </article>
                  ))}
                </div>

                <div className="mt-5 border-t border-slate-200 pt-6">
                  <div className="mb-6 flex items-center justify-between gap-4">
                    <span className="text-lg font-bold">Cart total</span>

                    <span className="text-2xl font-bold text-indigo-600">
                      {formatPrice(cartTotal)}
                    </span>
                  </div>

                  <form onSubmit={placeOrder} className="space-y-4">
                    <label
                      htmlFor="shippingAddress"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Shipping address
                    </label>

                    <textarea
                      id="shippingAddress"
                      value={shippingAddress}
                      onChange={(event) =>
                        setShippingAddress(event.target.value)
                      }
                      placeholder="Enter your full delivery address"
                      rows={3}
                      required
                      className="w-full rounded-xl border border-slate-200 p-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />

                    <button
                      type="submit"
                      disabled={checkoutLoading || cartItems.length === 0}
                      className="w-full cursor-pointer rounded-xl bg-indigo-600 px-6 py-4 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {checkoutLoading
                        ? "Placing order..."
                        : "Proceed to Checkout"}
                    </button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <section className="mx-auto max-w-5xl px-6 pb-12 pt-20 text-center sm:pt-28">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-600">
          Find products by meaning
        </p>

        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
          Search naturally.
          <br />
          <span className="text-indigo-600">Find the right product.</span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
          Describe what you need in your own words. Our AI understands your
          search and finds relevant products.
        </p>

        <form
          onSubmit={handleSearch}
          className="mx-auto mt-10 flex max-w-3xl flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex-row"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="e.g. shoes for morning jogging"
            aria-label="Describe the product you want"
            className="min-w-0 flex-1 rounded-xl px-4 py-4 text-base outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-200"
          />

          <button
            type="submit"
            disabled={loading}
            className="cursor-pointer rounded-xl bg-indigo-600 px-8 py-4 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Searching..." : "Search products"}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <span className="py-2 text-sm text-slate-500">Try:</span>

          {suggestions.map((suggestion) => (
            <button
              type="button"
              key={suggestion}
              onClick={() => setQuery(suggestion)}
              className="cursor-pointer rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </section>

      <OrderAssistant />

      <section className="mx-auto max-w-7xl px-6 pb-20">
        {error && (
          <p
            role="alert"
            className="mx-auto mb-6 max-w-3xl rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {message && (
          <p
            role="status"
            className="mx-auto mb-6 max-w-3xl rounded-xl bg-indigo-50 p-4 text-center text-sm font-medium text-indigo-700"
          >
            {message}
          </p>
        )}

        {loading && (
          <p className="py-10 text-center text-slate-500">
            Understanding your search and finding matching products...
          </p>
        )}

        {!loading && searched && !error && (
          <>
            <div className="mb-8">
              <h2 className="text-2xl font-bold">Search results</h2>

              <p className="mt-2 text-slate-500">
                Results for &ldquo;{query}&rdquo;
              </p>
            </div>

            {products.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
                No matching products found.
              </p>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => (
                  <article
                    key={product.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                  >{product.image_url ? (
  <a href={`/products/${product.id}`}>
    <img
      src={product.image_url}
      alt={product.name}
      className="h-56 w-full cursor-pointer bg-slate-100 object-cover"
    />
  </a>
) : (
  <a
    href={`/products/${product.id}`}
    className="flex h-56 cursor-pointer items-center justify-center bg-slate-100 text-slate-400"
  >
    No image available
  </a>
)}
                  

                    <div className="p-5">
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <h3 className="text-lg font-bold">
  <a
    href={`/products/${product.id}`}
    className="hover:text-indigo-600"
  >
    {product.name}
  </a>
</h3>

                        {typeof product.similarity === "number" && (
                          <span className="shrink-0 rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                            {(
                              Math.max(
                                0,
                                Math.min(1, product.similarity)
                              ) * 100
                            ).toFixed(0)}
                            % match
                          </span>
                        )}
                      </div>

                      <p className="text-sm leading-6 text-slate-600">
                        {product.description}
                      </p>

                      <p className="mt-4 text-lg font-bold text-indigo-600">
                        {formatPrice(product.price)}
                      </p>

                      <button
                        type="button"
                        onClick={() => void addToCart(product)}
                        className="mt-4 w-full cursor-pointer rounded-xl bg-indigo-600 px-5 py-4 font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200"
                      >
                        Add to Cart
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {!searched && (
          <div className="py-6 text-center text-sm text-slate-500">
            Describe a product above to discover relevant results.
          </div>
        )}
      </section>

      <footer className="border-t border-slate-200 bg-white px-6 py-6 text-center text-sm text-slate-500">
        Powered by Gemini embeddings and PostgreSQL pgvector
      </footer>
    </main>
  );
}