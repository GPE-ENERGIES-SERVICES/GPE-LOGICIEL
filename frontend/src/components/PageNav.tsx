"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

export type PageNavItem = { href: string; label: string; icon: IconName; badge?: ReactNode };
export type PageNavGroup = { title?: string; items: PageNavItem[] };

/**
 * A section of several pages (Paramètres, Supervision): its own menu on the
 * left, the open page on the right; on a phone the menu goes above the page.
 */
export function PageWithNav({ title, groups, children }: { title: string; groups: PageNavGroup[]; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="page-with-nav">
      <aside className="page-nav">
        <h1>{title}</h1>
        <nav aria-label={title}>
          {groups.map((group, index) => (
            <div key={group.title ?? index} className="page-nav-group">
              {group.title && <span className="page-nav-title">{group.title}</span>}
              {group.items.map((item) => (
                <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && <span className="page-nav-badge">{item.badge}</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="page-nav-content">{children}</div>
    </div>
  );
}

/** The head of a page of such a section: its title and what it is for. */
export function PageHead({ title, lead, children }: { title: string; lead: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h2>{title}</h2>
        <p className="muted">{lead}</p>
      </div>
      {children}
    </header>
  );
}

/** A block of settings: a title and its explanation, the fields, then its actions at the bottom. */
export function SettingsCard({
  title,
  lead,
  children,
  footer,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="card settings-card">
      <header className="settings-card-head">
        <h3>{title}</h3>
        {lead && <p className="muted">{lead}</p>}
      </header>
      <div className="settings-card-body">{children}</div>
      {footer && <footer className="settings-card-foot">{footer}</footer>}
    </section>
  );
}
