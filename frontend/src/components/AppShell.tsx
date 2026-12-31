"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Fragment,
  Suspense,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { BRAND, PRODUCT_NAME } from "@/lib/brand";
import { useLoader } from "@/lib/useLoader";
import { getAlerts } from "@/services/alertApi";
import { companyFileUrl, getOverview, getProfile } from "@/services/companyApi";
import { getIncidents, INCIDENTS } from "@/services/incidentApi";
import { getAdministrativeForms } from "@/services/responseApi";
import { available } from "@/services/http";

import { AiCountdown } from "./AiCountdown";
import { AiWorksPanel } from "./AiWorksPanel";
import { AskBox } from "./AskBox";
import { useAuth } from "./AuthProvider";
import { useSeesCosts } from "./CostsOnly";
import { Icon, type IconName } from "./Icon";
import { PhoneTables } from "./PhoneTables";

/**
 * @param group the part of the menu that unfolds to show it, or none
 * @param separator a line above it, apart from what precedes
 */
type Section = {
  href: string;
  label: string;
  icon: IconName;
  group?: string;
  separator?: boolean;
};

/** Main sections, in the order of the work; a section is active on its page and on the pages below it. */
const SECTIONS: Section[] = [
  { href: "/", label: "Tableau de bord", icon: "dashboard" },
  {
    href: "/tenders",
    label: "Tous les AO",
    icon: "tenders",
    group: "Appels d'offres",
  },
  {
    href: "/upcoming",
    label: "AO à venir",
    icon: "clock",
    group: "Appels d'offres",
  },
  {
    href: "/follows",
    label: "Mes suivis",
    icon: "star",
    group: "Appels d'offres",
  },
  {
    href: "/alerts",
    label: "Mes veilles",
    icon: "alerts",
    group: "Appels d'offres",
  },
  {
    href: "/tenders/new",
    label: "Nouvel AO",
    icon: "plus",
    group: "Appels d'offres",
  },
  {
    href: "/awards",
    label: "Marchés attribués",
    icon: "award",
    group: "Appels d'offres",
  },
  {
    href: "/archives",
    label: "Archives",
    icon: "archive",
    group: "Appels d'offres",
  },
  {
    href: "/estimates",
    label: "Chiffrages",
    icon: "list",
    group: "Chiffrage",
  },
  {
    href: "/price-library",
    label: "Bibliothèque de prix",
    icon: "archive",
    group: "Chiffrage",
  },
  {
    href: "/suppliers",
    label: "Tarifs fournisseurs",
    icon: "tag",
    group: "Chiffrage",
  },
  {
    href: "/estimate-settings",
    label: "Paramètres du chiffrage",
    icon: "sliders",
    group: "Chiffrage",
  },
  {
    href: "/memoirs",
    label: "Mémoires",
    icon: "file",
    group: "Mémoire technique",
  },
  {
    href: "/memoirs/library",
    label: "Bibliothèque",
    icon: "archive",
    group: "Mémoire technique",
  },
  {
    href: "/administrative",
    label: "Administratif",
    icon: "clipboard",
    group: "Réponse",
  },
  {
    href: "/equipment-sheets",
    label: "Fiches techniques",
    icon: "file",
    group: "Réponse",
  },
  {
    href: "/responses",
    label: "Dossiers de réponse",
    icon: "archive",
    group: "Réponse",
  },
  { href: "/company", label: "Entreprise", icon: "building", separator: true },
  { href: "/settings", label: "Paramètres", icon: "settings", separator: true },
];

const GROUP_ICONS: Record<string, IconName> = {
  "Appels d'offres": "briefcase",
  Chiffrage: "calculator",
  "Mémoire technique": "pen",
  Réponse: "send",
};

const NAV_COLLAPSED_KEY = "gpe-nav-collapsed";
const NAV_COLLAPSED_EVENT = "gpe-nav-collapsed-change";

export function subscribeNavCollapsed(onChange: () => void) {
  window.addEventListener(NAV_COLLAPSED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(NAV_COLLAPSED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readNavCollapsed(): boolean {
  try {
    return localStorage.getItem(NAV_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

/** The menu reduced to its icons, kept in this browser. */
export function chooseNavCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(NAV_COLLAPSED_KEY, String(collapsed));
  } catch {
    // not kept: the menu stays as it is
  }
  window.dispatchEvent(new Event(NAV_COLLAPSED_EVENT));
}

/** The section of the current page, or of the page a tender was opened from. */
function activeSection(
  sections: Section[],
  current: string,
): Section | undefined {
  const isActive = (href: string) =>
    href === "/" ? current === "/" : current.startsWith(href);
  // The most precise entry: /memoirs/library before /memoirs.
  return sections
    .filter(({ href }) => isActive(href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Work waiting behind an entry, or in a closed group. */
function NavBadge({ count }: { count: number }) {
  return count > 0 ? (
    <span className="nav-badge" aria-label={`${count} à traiter`}>
      {count}
    </span>
  ) : null;
}

function SectionNav({
  sections,
  origin,
  onNavigate,
  badges = {},
  collapsed,
}: {
  sections: Section[];
  origin: string | null;
  onNavigate: () => void;
  /** A count shown beside an entry, by its href: work waiting there. */
  badges?: Record<string, number>;
  /** Only the icons show: the label comes as a tooltip. */
  collapsed: boolean;
}) {
  const pathname = usePathname();
  const active = activeSection(sections, origin ?? pathname);
  // A group stays as the user left it; that of the page shown opens by itself, and nothing closes in return.
  const current = active?.group ?? "Appels d'offres";
  const [groups, setGroups] = useState<{ page: string; open: string[] }>({ page: current, open: [current] });
  if (groups.page !== current) {
    setGroups({ page: current, open: [...groups.open.filter((group) => group !== current), current] });
  }
  const isOpen = (group: string) => groups.open.includes(group);
  const toggle = (group: string) =>
    setGroups({
      page: current,
      open: isOpen(group) ? groups.open.filter((other) => other !== group) : [...groups.open, group],
    });
  const link = ({ href, label, icon }: Section) => (
    <Link
      key={href}
      href={href}
      className={active?.href === href ? "active" : undefined}
      aria-current={active?.href === href ? "page" : undefined}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
    >
      <Icon name={icon} />
      <span className="nav-label">{label}</span>
      <NavBadge count={badges[href] ?? 0} />
    </Link>
  );
  return (
    <nav className="app-nav" aria-label="Rubriques">
      {sections.map((section, index) => {
        const { group } = section;
        if (!group) {
          return (
            <Fragment key={section.href}>
              {section.separator && <span className="app-nav-group" aria-hidden="true" />}
              {link(section)}
            </Fragment>
          );
        }
        if (group === sections[index - 1]?.group) {
          return null;
        }
        const entries = sections.filter((entry) => entry.group === group);
        const waiting = entries.reduce((sum, entry) => sum + (badges[entry.href] ?? 0), 0);
        const here = active?.group === group;
        return (
          <Fragment key={group}>
            <button
              type="button"
              className={`nav-group${here ? " current" : ""}`}
              aria-expanded={isOpen(group)}
              onClick={() => toggle(group)}
            >
              <Icon name={GROUP_ICONS[group]} />
              <span className="nav-label">{group}</span>
              {!isOpen(group) && <NavBadge count={waiting} />}
            </button>
            {isOpen(group) && <div className="nav-tree">{entries.map(link)}</div>}
            {/* The menu reduced to its icons: one per group, to its first page. */}
            <Link
              href={section.href}
              className={`nav-rail${here ? " active" : ""}`}
              onClick={onNavigate}
              title={group}
            >
              <Icon name={GROUP_ICONS[group]} />
              <span className="nav-label">{group}</span>
              <NavBadge count={waiting} />
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}

/** The details of a tender belong to the section they were opened from (?from=…). */
function useOrigin(sections: Section[]) {
  const pathname = usePathname();
  const from = useSearchParams().get("from")?.split("?")[0] ?? null;
  return pathname.startsWith("/tenders/") &&
    sections.some(({ href }) => href === from)
    ? from
    : null;
}

function SectionNavWithOrigin({
  sections,
  onNavigate,
  badges,
  collapsed,
}: {
  sections: Section[];
  onNavigate: () => void;
  badges: Record<string, number>;
  collapsed: boolean;
}) {
  return (
    <SectionNav
      sections={sections}
      origin={useOrigin(sections)}
      onNavigate={onNavigate}
      badges={badges}
      collapsed={collapsed}
    />
  );
}

/** What is opened every day, under the thumb on a phone; the rest is in the menu. */
const PHONE_PAGES: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Accueil", icon: "dashboard" },
  { href: "/tenders", label: "AO", icon: "briefcase" },
  { href: "/follows", label: "Suivis", icon: "star" },
  { href: "/alerts", label: "Veilles", icon: "alerts" },
];

function PhoneBar({
  sections,
  badges,
  menuOpen,
  onMenu,
}: {
  sections: Section[];
  badges: Record<string, number>;
  menuOpen: boolean;
  onMenu: () => void;
}) {
  const pathname = usePathname();
  const active = activeSection(sections, useOrigin(sections) ?? pathname)?.href;
  const elsewhere = !PHONE_PAGES.some(({ href }) => href === active);
  return (
    <nav className="phone-bar" aria-label="Accès rapide">
      {PHONE_PAGES.map(({ href, label, icon }) => (
        <Link key={href} href={href} className={href === active ? "active" : undefined} aria-current={href === active ? "page" : undefined}>
          <Icon name={icon} size={22} />
          {label}
          <NavBadge count={badges[href] ?? 0} />
        </Link>
      ))}
      <button type="button" className={elsewhere ? "active" : undefined} aria-controls="app-sidebar" aria-expanded={menuOpen} onClick={onMenu}>
        <Icon name="menu" size={22} />
        Menu
      </button>
    </nav>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    words.length > 1
      ? words[0][0] + words[words.length - 1][0]
      : name.slice(0, 2)
  ).toUpperCase();
}

/** The pages of purchase prices and margins, out of the menu of who may not see them. */
const COST_PAGES = ["/suppliers", "/estimate-settings"];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const seesCosts = useSeesCosts();
  const sections = seesCosts ? SECTIONS : SECTIONS.filter(({ href }) => !COST_PAGES.includes(href));
  // The logo entered in Entreprise; the one built with the application until there is one.
  const profile = useLoader(() => getProfile(), "company-profile");
  const logo = profile.data?.logo ? companyFileUrl(profile.data.logo.id) : BRAND.logo.src;
  // shortcut: read when the application opens, not again after each change; a reload updates it.
  const alerts = useLoader(
    () => (available("alerts") ? getAlerts() : Promise.resolve([])),
    "nav-alerts",
  );
  // shortcut: read when the application opens, not again after each change; a reload updates it.
  const forms = useLoader(() => getAdministrativeForms(), "nav-administrative");
  // shortcut: read when the application opens, not again after each change; a reload updates it.
  const company = useLoader(() => getOverview(), "nav-company");
  const incidents = useLoader(() => (user.role === "ADMIN" ? getIncidents() : Promise.resolve([])), INCIDENTS);
  const badges = {
    "/settings": incidents.data?.length ?? 0,
    "/company": company.data?.expiries.length ?? 0,
    "/administrative": (forms.data ?? []).filter(
      (form) => form.status === "TO_VALIDATE",
    ).length,
    "/alerts": (alerts.data ?? [])
      .filter((alert) => alert.active)
      .reduce((sum, alert) => sum + alert.newCount, 0),
  };
  // The navigation is a drawer on small screens only.
  const [menuOpen, setMenuOpen] = useState(false);
  // On large screens: the menu reduced to its icons, or unfolded.
  const collapsed = useSyncExternalStore(
    subscribeNavCollapsed,
    readNavCollapsed,
    () => false,
  );
  const closeButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setMenuOpen(false);
  const openMenu = () => {
    setMenuOpen(true);
    // Keyboard users land in the drawer they opened.
    requestAnimationFrame(() => closeButton.current?.focus());
  };

  return (
    <div
      className={`app-shell${menuOpen ? " menu-open" : ""}${collapsed ? " nav-collapsed" : ""}`}
      onKeyDown={(e) => {
        if (menuOpen && e.key === "Escape") {
          closeMenu();
        }
      }}
    >
      <aside id="app-sidebar" className="app-sidebar">
        <div className="app-brand">
          <button
            type="button"
            className="icon-button menu-toggle"
            aria-label={collapsed ? "Déplier le menu" : "Réduire le menu"}
            title={collapsed ? "Déplier le menu" : "Réduire le menu"}
            aria-controls="app-sidebar"
            aria-expanded={!collapsed}
            onClick={() => chooseNavCollapsed(!collapsed)}
          >
            <Icon name="menu" />
          </button>
          <Link href="/" className="app-title" onClick={closeMenu}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a file served by the backend */}
            <img src={logo} alt={PRODUCT_NAME} className="app-logo" />
          </Link>
          <button
            ref={closeButton}
            type="button"
            className="icon-button menu-close"
            aria-label="Fermer le menu"
            onClick={closeMenu}
          >
            <Icon name="close" />
          </button>
        </div>
        <Suspense
          fallback={
            <SectionNav
              sections={sections}
              origin={null}
              onNavigate={closeMenu}
              badges={badges}
              collapsed={collapsed}
            />
          }
        >
          <SectionNavWithOrigin
            sections={sections}
            onNavigate={closeMenu}
            badges={badges}
            collapsed={collapsed}
          />
        </Suspense>
        <div className="app-user">
          <Link
            href="/settings/account"
            className="app-user-link"
            onClick={closeMenu}
            aria-label={`Mon compte : ${user.displayName}`}
            title="Mon compte"
          >
            <span className="avatar" aria-hidden="true">
              {initials(user.displayName)}
            </span>
            <span className="app-user-name">
              <strong>{user.displayName}</strong>
            </span>
          </Link>
          <button
            type="button"
            className="icon-button"
            onClick={logout}
            aria-label="Se déconnecter"
            title="Se déconnecter"
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      {menuOpen && (
        <div className="app-backdrop" onClick={closeMenu} aria-hidden="true" />
      )}

      <div className="app-body">
        {/* Small screens only: it holds the button of the menu. */}
        <header className="app-topbar">
          <button
            type="button"
            className="icon-button menu-open-button"
            aria-label="Ouvrir le menu"
            aria-controls="app-sidebar"
            aria-expanded={menuOpen}
            onClick={openMenu}
          >
            <Icon name="menu" />
          </button>
        </header>
        <main className="app-main">
          {children}
        </main>
      </div>
      <Suspense>
        <PhoneBar sections={sections} badges={badges} menuOpen={menuOpen} onMenu={openMenu} />
      </Suspense>
      <PhoneTables />
      <AiWorksPanel />
      <AiCountdown />
      <AskBox />
    </div>
  );
}
