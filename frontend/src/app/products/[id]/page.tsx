import { Suspense } from "react";
import ProductDetailsClient from "./ProductDetailsClient";

export default function ProductDetailsPage() {
  return (
    <Suspense
      fallback={<div className="p-10 text-center">Loading product...</div>}
    >
      <ProductDetailsClient />
    </Suspense>
  );
}
