"use client";

export type LocalOrder = {
  id: string;
  productSlug: string;
  productName: string;
  quantity: number;
  sizeLabel: string;
  turnaround: "standard" | "express";
  delivery: "pickup" | "courier";
  totalCents: number;
  status: "awaiting_payment";
  createdAt: string;
};

const KEY = "printhub-local-orders";

export function saveLocalOrder(order: LocalOrder) {
  try {
    const existing = getLocalOrders();
    localStorage.setItem(
      KEY,
      JSON.stringify([order, ...existing.filter((o) => o.id !== order.id)]),
    );
  } catch {}
}

export function getLocalOrders(): LocalOrder[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalOrder[]) : [];
  } catch {
    return [];
  }
}

export function getLocalOrder(id: string): LocalOrder | null {
  return getLocalOrders().find((o) => o.id === id) ?? null;
}
