"use client";

import type { ReactNode } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageWithNav, type PageNavGroup } from "@/components/PageNav";
import { useLoader } from "@/lib/useLoader";
import { getIncidents, INCIDENTS } from "@/services/incidentApi";

const PERSONAL: PageNavGroup = {
  title: "Personnel",
  items: [
    { href: "/settings/account", label: "Mon compte", icon: "user" },
    { href: "/settings/preferences", label: "Préférences", icon: "sliders" },
    { href: "/settings/notifications", label: "Notifications", icon: "alerts" },
  ],
};

const ADMINISTRATION: PageNavGroup = {
  title: "Administration",
  items: [
    { href: "/settings/users", label: "Utilisateurs et droits", icon: "users" },
    { href: "/settings/ai", label: "Intelligence artificielle", icon: "sparkle" },
    { href: "/settings/collect", label: "Collecte", icon: "refresh" },
  ],
};

const INCIDENTS_PAGE = "/settings/supervision/incidents";

/** What an administrator checks: the collect and the AI are running, what they cost, the duplicates. */
const SUPERVISION: PageNavGroup = {
  title: "Supervision",
  items: [
    { href: "/settings/supervision", label: "Vue d'ensemble", icon: "dashboard" },
    { href: "/settings/supervision/ai", label: "Consommation IA", icon: "sparkle" },
    { href: "/settings/supervision/collect", label: "Suivi de la collecte", icon: "refresh" },
    { href: INCIDENTS_PAGE, label: "Pannes", icon: "warning" },
    { href: "/settings/supervision/duplicates", label: "Doublons", icon: "copy" },
  ],
};

/** Seldom opened, by everyone. */
const MORE: PageNavGroup = {
  items: [
    { href: "/settings/guides", label: "Guides de l'IA", icon: "file" },
    { href: "/settings/about", label: "À propos", icon: "info" },
  ],
};

/** The most useful first. The settings: personal ones for everyone, those of the whole software for an administrator. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const admin = user.role === "ADMIN";
  const incidents = useLoader(() => (admin ? getIncidents() : Promise.resolve([])), INCIDENTS);
  const count = incidents.data?.length || null;
  const supervision = {
    ...SUPERVISION,
    items: SUPERVISION.items.map((item) => (item.href === INCIDENTS_PAGE ? { ...item, badge: count } : item)),
  };
  const groups = admin ? [PERSONAL, ADMINISTRATION, supervision, MORE] : [PERSONAL, MORE];
  return (
    <PageWithNav title="Paramètres" groups={groups}>
      {children}
    </PageWithNav>
  );
}
