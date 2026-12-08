"use client";

import { useState } from "react";
import { useShop } from "./ShopProvider";

type Message = { role: "user" | "assistant"; content: string };

const welcome: Message = {
  role: "assistant",
  content: "Hi! I can help with Design Studio, saving and submitting designs, design slots and demo subscription plans, published designs and prices, orders, pickup, measurements, payments, and account settings.",
};

const suggestions = ["How much is Permanent Unlimited?", "How many designs can I save for free?", "Can I submit my own design for review?"];

export default function Assistant() {
  const { state, user } = useShop();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([welcome]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function send(text = input) {
    const content = text.trim();
    if (!content || loading) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.slice(-12),
          ...(user.demo
            ? {
                context: {
                  designs: state.designs
                    .filter((design) => design.is_published)
                    .map((design) => ({
                      name: design.name,
                      category: design.category,
                      description: design.description,
                      price: design.base_price,
                      fabric: design.fabric,
                      available_sizes: design.available_sizes,
                    })),
                  own_orders: [],
                },
              }
            : {}),
        }),
      });
      const data = (await response.json()) as { message?: string; error?: string };
      if (!response.ok || !data.message) throw new Error(data.error || "The assistant could not respond.");
      setMessages((current) => [...current, { role: "assistant", content: data.message! }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The assistant could not respond.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button className="assistant-launcher btn btn-accent" onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-controls="shop-assistant">
        {open ? "Close help" : "AI help"}
      </button>
      {open && (
        <section id="shop-assistant" className="assistant-panel glass" aria-label="Quijada Tailors AI help">
          <div className="assistant-header">
            <div><strong>Quijada AI help</strong><span>Shop guidance only</span></div>
            <button className="btn btn-ghost icon-btn" onClick={() => setOpen(false)} aria-label="Close AI help">×</button>
          </div>
          <div className="assistant-messages" aria-live="polite">
            {messages.map((message, index) => <p key={`${message.role}-${index}`} className={`assistant-message ${message.role}`}>{message.content}</p>)}
            {loading && <p className="assistant-message assistant">Thinking…</p>}
          </div>
          {messages.length === 1 && <div className="assistant-suggestions">{suggestions.map((suggestion) => <button key={suggestion} className="btn btn-ghost" onClick={() => void send(suggestion)}>{suggestion}</button>)}</div>}
          <form className="assistant-form" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <input className="input" value={input} onChange={(event) => setInput(event.target.value)} maxLength={1500} placeholder="Ask about using the shop…" aria-label="Ask the AI assistant" />
            <button className="btn btn-primary" type="submit" disabled={loading || !input.trim()}>Send</button>
          </form>
          {error && <p className="field-error" role="alert">{error}</p>}
        </section>
      )}
    </>
  );
}
