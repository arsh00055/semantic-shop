
"use client";

import { FormEvent, useState } from "react";

const API_URL = "http://localhost:5050";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

export default function OrderAssistant() {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const question = query.trim();

    if (!question || loading) return;

    const token = localStorage.getItem("authToken");

    if (!token) {
      setError("Please log in to ask questions about your orders.");
      return;
    }

    // Keep the previous conversation for follow-up questions.
    const conversationHistory = messages.slice(-8);

    // Display the new question immediately.
    setMessages((previous) => [
      ...previous,
      { role: "user", text: question },
    ]);

    setQuery("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/api/orders/assistant`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            query: question,
            history: conversationHistory,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not get an answer. Please try again."
        );
      }

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: data.answer || "I couldn't generate an answer.",
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
  <>
    {/* Floating AI Chat Window */}
    {isOpen && (
      <div className="fixed bottom-24 right-5 z-50 flex h-[520px] w-[calc(100%-40px)] max-w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-2xl">
              ✨
            </div>

            <div>
              <h2 className="font-bold">ShopMate AI</h2>
              <p className="text-xs text-indigo-100">
                <span className="mr-1 inline-block h-2 w-2 rounded-full bg-green-400" />
                Your personal shopping assistant
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded-lg px-3 py-1 text-2xl hover:bg-white/20"
          >
            ×
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4">

          {messages.length === 0 && (
            <div className="rounded-xl border border-indigo-100 bg-white p-4 text-sm text-slate-700 shadow-sm">
              <p className="font-semibold text-indigo-700">
                Hi! Welcome to ShopMate AI 👋
              </p>

              <p className="mt-2">
                I can help you explore your orders, purchases, cart and delivery information.
              </p>

              <p className="mt-4 font-semibold">
                Try asking:
              </p>

              <div className="mt-2 space-y-2">
                {[
                  "How many orders have I placed?",
                  "What did I purchase last week?",
                  "Which orders are confirmed?",
                  "What products are in my cart?",
                ].map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => setQuery(question)}
                    className="block w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-left text-xs text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message, index) => (
            <div
              key={index}
              className={`max-w-[90%] rounded-xl p-3 text-sm leading-6 ${
                message.role === "user"
                  ? "ml-auto bg-indigo-600 text-white"
                  : "mr-auto bg-white text-slate-800 shadow-sm"
              }`}
            >
              <p className="mb-1 text-xs font-semibold opacity-75">
                {message.role === "user" ? "You" : "ShopMate AI"}
              </p>

              <p className="whitespace-pre-wrap">{message.text}</p>
            </div>
          ))}

          {loading && (
            <div className="mr-auto rounded-xl bg-white p-3 text-sm text-slate-500 shadow-sm">
              ShopMate AI is thinking...
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </p>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ask ShopMate anything..."
            className="min-w-0 flex-1 rounded-full border border-slate-300 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />

          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "..." : "➤"}
          </button>
        </form>
      </div>
    )}

    {/* Floating Launcher */}
    <button
      type="button"
      onClick={() => setIsOpen(!isOpen)}
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-3 text-white shadow-xl transition hover:scale-105 hover:shadow-2xl ${
  isOpen ? "" : "animate-bounce"
}`}
    >
      <span className="text-2xl">✨</span>

      <span className="text-left">
        <span className="block text-sm font-bold">
          ShopMate AI
        </span>
        <span className="block text-[10px] text-indigo-100">
          Ask me anything
        </span>
      </span>
    </button>
  </>
);
}
