
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const API_URL = "http://localhost:5050";

type OrderItem = {
  product_id: number;
  name: string;
  quantity: number;
  unit_price: number | string;
};

type TrackingHistory = {
  status: string;
  description: string;
  updated_at: string;
};

type Order = {
  id: number;
  user_id: number;
  customer_name: string;
  customer_email: string;
  status: string;
  total_amount: number | string;
  shipping_address: string;
  created_at: string;
  expected_delivery_date: string | null;
  delivered_at: string | null;
  tracking_number: string | null;
  courier_name: string | null;
  items: OrderItem[];
  tracking_history: TrackingHistory[];
};

type User = {
  id: number;
  name: string;
  email: string;
  role: string;
  created_at: string;
};

const transitions: Record<string, string[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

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

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminOrdersPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  const [loading, setLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [selectedUserId, setSelectedUserId] = useState<number | null>(
    null
  );

  const [selectedStatuses, setSelectedStatuses] = useState<
    Record<number, string>
  >({});

  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  async function loadOrders() {
    const token = localStorage.getItem("authToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/admin/orders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("authToken");
        localStorage.removeItem("userData");
        router.replace("/login");
        return;
      }

      if (response.status === 403) {
        throw new Error(
          "Access denied. This page is only available to administrators."
        );
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not load orders.");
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

  async function loadUsers() {
    const token = localStorage.getItem("authToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/admin/users`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("authToken");
        localStorage.removeItem("userData");
        router.replace("/login");
        return;
      }

      if (response.status === 403) {
        throw new Error(
          "Access denied. This page is only available to administrators."
        );
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not load users.");
      }

      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load users."
      );
    } finally {
      setUsersLoading(false);
    }
  }

  async function refreshDashboard() {
    setError("");
    setMessage("");
    setLoading(true);
    setUsersLoading(true);

    await Promise.all([loadOrders(), loadUsers()]);
  }

  useEffect(() => {
    loadOrders();
    loadUsers();
  }, []);

  async function updateStatus(order: Order) {
    const newStatus = selectedStatuses[order.id];

    if (!newStatus || newStatus === order.status) return;

    const token = localStorage.getItem("authToken");

    if (!token) {
      setError("Please log in again.");
      return;
    }

    setUpdatingId(order.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/orders/${order.id}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update order status.");
      }

      setOrders((previousOrders) =>
        previousOrders.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: data.order.status,
                delivered_at: data.order.delivered_at,
                tracking_history: [
                  ...(item.tracking_history || []),
                  {
                    status: data.order.status,
                    description:
                      data.order.status === "confirmed"
                        ? "Order has been confirmed"
                        : data.order.status === "shipped"
                        ? "Order has been shipped"
                        : data.order.status === "out_for_delivery"
                        ? "Order is out for delivery"
                        : data.order.status === "delivered"
                        ? "Order has been successfully delivered"
                        : data.order.status === "cancelled"
                        ? "Order has been cancelled"
                        : "Order status has been updated",
                    updated_at: new Date().toISOString(),
                  },
                ],
              }
            : item
        )
      );

      setSelectedStatuses((previous) => ({
        ...previous,
        [order.id]: data.order.status,
      }));

      setMessage(`Order #${order.id} updated successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update status."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  // Show customer accounts, not the administrator account.
  const customers = users.filter(
    (user) => user.role.toLowerCase() !== "admin"
  );

  const selectedUser = customers.find(
    (user) => user.id === selectedUserId
  );

  // Only show orders belonging to the selected customer.
  const customerOrders = useMemo(() => {
    if (selectedUserId === null) return [];

    return orders.filter(
      (order) => order.user_id === selectedUserId
    );
  }, [orders, selectedUserId]);

  const customerOrderTotal = customerOrders.reduce(
    (sum, order) => sum + Number(order.total_amount),
    0
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <a href="/" className="text-2xl font-bold">
            <span className="text-indigo-600">S</span>emanticShop
            <span className="ml-2 text-sm font-medium text-slate-400">
              Admin
            </span>
          </a>

          <div className="flex items-center gap-3">
        

            <button
              onClick={refreshDashboard}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Refresh
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
            Store management
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Admin Dashboard
          </h1>

          <p className="mt-2 text-slate-500">
            Manage customers and their orders.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {message && (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        {/* CUSTOMER LIST */}

        {selectedUserId === null ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-6 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  All Customers
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Select a customer to view and manage their orders.
                </p>
              </div>

              <span className="whitespace-nowrap text-sm font-semibold text-indigo-600">
                {customers.length} Customers
              </span>
            </div>

            {usersLoading ? (
              <p className="py-10 text-center text-slate-500">
                Loading customers...
              </p>
            ) : customers.length === 0 ? (
              <p className="py-10 text-center text-slate-500">
                No customers found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-4">ID</th>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4">Email</th>
                      <th className="p-4">Registered On</th>
                      <th className="p-4 text-right">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {customers.map((user) => {
                      const userOrderCount = orders.filter(
                        (order) => order.user_id === user.id
                      ).length;

                      return (
                        <tr
                          key={user.id}
                          className="border-b last:border-0 hover:bg-slate-50"
                        >
                          <td className="p-4">{user.id}</td>

                          <td className="p-4 font-semibold">
                            {user.name}
                          </td>

                          <td className="p-4 text-slate-600">
                            {user.email}
                          </td>

                          <td className="p-4 text-slate-600">
                            {formatDate(user.created_at)}
                          </td>

                          <td className="p-4 text-right">
                            <button
                              onClick={() => {
                                setSelectedUserId(user.id);
                                setExpandedId(null);
                                setError("");
                                setMessage("");
                              }}
                              className="whitespace-nowrap rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                            >
                              View Orders ({userOrderCount})
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* SELECTED CUSTOMER'S ORDERS */

          <div>
            <button
              onClick={() => {
                setSelectedUserId(null);
                setExpandedId(null);
                setError("");
                setMessage("");
              }}
              className="mb-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
            >
              ← Back to Customers
            </button>

            {selectedUser ? (
              <>
                <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
                    Customer Details
                  </p>

                  <h2 className="mt-2 text-2xl font-bold">
                    {selectedUser.name}
                  </h2>

                  <p className="mt-1 text-slate-500">
                    {selectedUser.email}
                  </p>

                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-sm text-slate-500">
                        Total Orders
                      </p>
                      <p className="mt-1 text-2xl font-bold">
                        {customerOrders.length}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-sm text-slate-500">
                        Total Order Value
                      </p>
                      <p className="mt-1 text-2xl font-bold text-indigo-600">
                        ₹{formatPrice(customerOrderTotal)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-sm text-slate-500">
                        Active Orders
                      </p>
                      <p className="mt-1 text-2xl font-bold">
                        {
                          customerOrders.filter(
                            (order) =>
                              !["delivered", "cancelled"].includes(
                                order.status
                              )
                          ).length
                        }
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="mb-6">
                    <h2 className="text-xl font-bold">
                      Orders of {selectedUser.name}
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      View order details and update order status.
                    </p>
                  </div>

                  {loading ? (
                    <p className="py-10 text-center text-slate-500">
                      Loading orders...
                    </p>
                  ) : customerOrders.length === 0 ? (
                    <p className="py-10 text-center text-slate-500">
                      This customer has not placed any orders yet.
                    </p>
                  ) : (
                    <div className="space-y-5">
                      {customerOrders.map((order) => {
                        const nextStatuses =
                          transitions[order.status] || [];

                        const selectedStatus =
                          selectedStatuses[order.id] ?? order.status;

                        return (
                          <article
                            key={order.id}
                            className="rounded-xl border border-slate-200 p-5"
                          >
                            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                              <div>
                                <h3 className="text-lg font-bold">
                                  Order #{order.id}
                                </h3>

                                <p className="mt-2 text-sm text-slate-500">
                                  Placed on {formatDate(order.created_at)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-3">
                                <span
                                  className={`rounded-full px-3 py-2 text-sm font-semibold ${
                                    order.status === "cancelled"
                                      ? "bg-red-50 text-red-700"
                                      : order.status === "delivered"
                                      ? "bg-green-50 text-green-700"
                                      : "bg-indigo-50 text-indigo-700"
                                  }`}
                                >
                                  {formatStatus(order.status)}
                                </span>

                                <p className="text-lg font-bold">
                                  ₹{formatPrice(order.total_amount)}
                                </p>
                              </div>
                            </div>

                            {/* STATUS CONTROLS */}

                            <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                              <select
                                value={selectedStatus}
                                disabled={nextStatuses.length === 0}
                                onChange={(event) =>
                                  setSelectedStatuses((previous) => ({
                                    ...previous,
                                    [order.id]: event.target.value,
                                  }))
                                }
                                className="rounded-xl border border-slate-300 px-4 py-3 disabled:bg-slate-100"
                              >
                                <option value={order.status}>
                                  Current: {formatStatus(order.status)}
                                </option>

                                {nextStatuses.map((status) => (
                                  <option key={status} value={status}>
                                    {formatStatus(status)}
                                  </option>
                                ))}
                              </select>

                              <button
                                onClick={() => updateStatus(order)}
                                disabled={
                                  updatingId === order.id ||
                                  selectedStatus === order.status ||
                                  nextStatuses.length === 0
                                }
                                className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                              >
                                {updatingId === order.id
                                  ? "Updating..."
                                  : "Update Status"}
                              </button>

                              <button
                                onClick={() =>
                                  setExpandedId(
                                    expandedId === order.id
                                      ? null
                                      : order.id
                                  )
                                }
                                className="rounded-xl border border-slate-200 px-5 py-3 font-semibold hover:bg-slate-50"
                              >
                                {expandedId === order.id
                                  ? "Hide Details"
                                  : "View Details"}
                              </button>
                            </div>

                            {/* EXPANDED ORDER DETAILS */}

                            {expandedId === order.id && (
                              <div className="mt-5 space-y-6 border-t border-slate-100 pt-5">
                                <div>
                                  <h4 className="mb-3 font-semibold">
                                    Order Items
                                  </h4>

                                  {order.items?.length ? (
                                    <div className="space-y-3">
                                      {order.items.map((item, index) => (
                                        <div
                                          key={`${item.product_id}-${index}`}
                                          className="flex justify-between gap-4 text-sm"
                                        >
                                          <span>
                                            {item.name} × {item.quantity}
                                          </span>

                                          <span className="font-medium">
                                            ₹
                                            {formatPrice(
                                              Number(item.unit_price) *
                                                item.quantity
                                            )}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-sm text-slate-500">
                                      No item details available.
                                    </p>
                                  )}
                                </div>

                                <div>
                                  <h4 className="font-semibold">
                                    Shipping Address
                                  </h4>

                                  <p className="mt-1 text-sm text-slate-600">
                                    {order.shipping_address || "Not available"}
                                  </p>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                  <div>
                                    <h4 className="font-semibold">
                                      Courier
                                    </h4>
                                    <p className="mt-1 text-sm text-slate-600">
                                      {order.courier_name || "Not assigned"}
                                    </p>
                                  </div>

                                  <div>
                                    <h4 className="font-semibold">
                                      Tracking Number
                                    </h4>
                                    <p className="mt-1 text-sm text-slate-600">
                                      {order.tracking_number || "Not available"}
                                    </p>
                                  </div>

                                  <div>
                                    <h4 className="font-semibold">
                                      Expected Delivery
                                    </h4>
                                    <p className="mt-1 text-sm text-slate-600">
                                      {order.expected_delivery_date
                                        ? formatDate(
                                            order.expected_delivery_date
                                          )
                                        : "Not available"}
                                    </p>
                                  </div>

                                  <div>
                                    <h4 className="font-semibold">
                                      Delivered On
                                    </h4>
                                    <p className="mt-1 text-sm text-slate-600">
                                      {order.delivered_at
                                        ? formatDate(order.delivered_at)
                                        : "Not delivered yet"}
                                    </p>
                                  </div>
                                </div>

                                <div>
                                  <h4 className="font-semibold">
                                    Tracking History
                                  </h4>

                                  {order.tracking_history?.length ? (
                                    <div className="mt-3 space-y-4">
                                      {order.tracking_history.map(
                                        (history, index) => (
                                          <div
                                            key={`${history.status}-${index}`}
                                            className="border-l-2 border-indigo-200 pl-4"
                                          >
                                            <p className="font-medium">
                                              {formatStatus(history.status)}
                                            </p>

                                            <p className="text-sm text-slate-500">
                                              {history.description}
                                            </p>

                                            <p className="text-xs text-slate-400">
                                              {new Date(
                                                history.updated_at
                                              ).toLocaleString("en-IN")}
                                            </p>
                                          </div>
                                        )
                                      )}
                                    </div>
                                  ) : (
                                    <p className="mt-2 text-sm text-slate-500">
                                      No tracking history available.
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-slate-500">
                Customer not found. Please return to the customer list.
              </p>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
