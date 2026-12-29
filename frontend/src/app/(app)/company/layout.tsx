"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { COMPANY_PAGES } from "@/lib/company";

/**
 * The company: its parts side by side, one page each. Everyone reads
 * and changes them.
 */
export default function CompanyLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="company-page">
      <h1>Entreprise</h1>
      <nav className="company-nav" aria-label="Rubriques de l'entreprise">
        {COMPANY_PAGES.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
