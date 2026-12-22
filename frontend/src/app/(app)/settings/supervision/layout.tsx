"use client";

import type { ReactNode } from "react";

import { AdminOnly } from "@/components/AdminOnly";

/** The supervision pages, for an administrator alone. */
export default function SupervisionLayout({ children }: { children: ReactNode }) {
  return <AdminOnly>{children}</AdminOnly>;
}
