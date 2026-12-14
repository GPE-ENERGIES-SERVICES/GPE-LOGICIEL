"use client";

import type { ReactNode } from "react";

import { useAuth } from "./AuthProvider";

/** A page an administrator alone may open; others read why. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user.role === "ADMIN" ? children : <p className="banner error">Cette page est réservée aux administrateurs.</p>;
}
