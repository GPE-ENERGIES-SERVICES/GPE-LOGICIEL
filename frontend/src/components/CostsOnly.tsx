"use client";

import type { ReactNode } from "react";

import { useAuth } from "./AuthProvider";

/** Whether the person signed in sees the purchase prices and the margins (Paramètres > Utilisateurs). */
export function useSeesCosts(): boolean {
  return useAuth().user.seesCosts !== false;
}

/** A page of purchase prices or margins; others read why it is closed to them. */
export function CostsOnly({ children }: { children: ReactNode }) {
  return useSeesCosts() ? (
    children
  ) : (
    <p className="banner info">Cette page montre des prix d&apos;achat et des marges. Demandez l&apos;accès à un administrateur.</p>
  );
}
