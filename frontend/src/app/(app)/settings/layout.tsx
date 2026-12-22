"use client";

import type { ReactNode } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageWithNav, type PageNavGroup } from "@/components/PageNav";

const PERSONAL: PageNavGroup = {
  title: "Personnel",
  items: [
    { href: "/settings/account", label: "Mon compte", icon: "user" },
    { href: "/settings/preferences", label: "Préférences", icon: "sliders" },
  ],
};

const ADMINISTRATION: PageNavGroup = {
  title: "Administration",
  items: [
    { href: "/settings/users", label: "Utilisateurs et droits", icon: "users" },
    { href: "/settings/collect", label: "Collecte", icon: "refresh" },
    { href: "/settings/ai", label: "Intelligence artificielle", icon: "sparkle" },
  ],
};

/** What an administrator checks: the collect and the AI are running, what they cost, the duplicates. */
const SUPERVISION: PageNavGroup = {
  title: "Supervision",
  items: [
    { href: "/settings/supervision", label: "Vue d'ensemble", icon: "dashboard" },
    { href: "/settings/supervision/collect", label: "Suivi de la collecte", icon: "refresh" },
    { href: "/settings/supervision/ai", label: "Consommation IA", icon: "sparkle" },
    { href: "/settings/supervision/duplicates", label: "Doublons", icon: "copy" },
  ],
};

const ABOUT: PageNavGroup = { items: [{ href: "/settings/about", label: "À propos", icon: "info" }] };

/** The settings: personal ones for everyone, those of the whole software for an administrator. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const admin = user.role === "ADMIN";
  const groups = admin ? [PERSONAL, ADMINISTRATION, SUPERVISION, ABOUT] : [PERSONAL, ABOUT];
  return (
    <PageWithNav title="Paramètres" groups={groups}>
      {children}
    </PageWithNav>
  );
}
