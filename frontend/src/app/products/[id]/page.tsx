"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

const API_URL = "http://localhost:5050";

type Product = {
  id: number;
  name: string;
  description: string;
  image_url: string;
  price: string;
};

export default function ProductDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id;

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartLoading, setCartLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const response = await fetch(`${API_URL}/api/products/${id}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to fetch product");
        }

        setProduct(data.product);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong"
        );
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchProduct();
    }
  }, [id]);

  const addToCart = async (buyNow = false) => {
    if (!product) return;

    const token = localStorage.getItem("authToken");

    if (!token) {
      setMessage("Please login first to add products to your cart.");
      return;
    }

    try {
      setCartLoading(true);
      setMessage("");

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
        throw new Error(data.error || "Failed to add product to cart");
      }

      if (buyNow) {
        router.push("/?checkout=1");
      } else {
        setMessage("Product successfully added to cart!");
      }
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setCartLoading(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center">Loading product...</div>;
  }

  if (error || !product) {
    return (
      <div className="p-10 text-center text-red-600">
        {error || "Product not found"}
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-100 p-6">
      <div className="mx-auto max-w-5xl rounded-lg bg-white p-8 shadow">
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-96 w-full rounded-lg object-contain"
              />
            ) : (
              <div className="flex h-96 items-center justify-center bg-gray-100">
                No image available
              </div>
            )}
          </div>

          <div>
            <h1 className="mb-4 text-3xl font-bold text-gray-800">
              {product.name}
            </h1>

            <p className="mb-4 text-gray-600">
              {product.description}
            </p>

            <p className="mb-6 text-2xl font-bold text-green-700">
              ₹{Number(product.price).toFixed(2)}
            </p>

            <div className="mb-5 flex flex-wrap gap-3">
              <button
                onClick={() => addToCart(false)}
                disabled={cartLoading}
                className="rounded-lg bg-orange-500 px-6 py-3 text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cartLoading ? "Please wait..." : "Add to Cart"}
              </button>

              <button
                onClick={() => addToCart(true)}
                disabled={cartLoading}
                className="rounded-lg bg-indigo-600 px-6 py-3 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Buy Now
              </button>
            </div>

            {message && (
              <p className="mb-4 text-sm font-medium text-indigo-700">
                {message}
              </p>
            )}

            <button
              onClick={() => window.history.back()}
              className="rounded-lg border border-gray-300 px-6 py-3 text-gray-700 hover:bg-gray-100"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}