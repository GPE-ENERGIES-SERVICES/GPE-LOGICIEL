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

const ABOUT: PageNavGroup = { items: [{ href: "/settings/about", label: "À propos", icon: "info" }] };

/** The settings: personal ones for everyone, those of the whole software for an administrator. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const groups = user.role === "ADMIN" ? [PERSONAL, ADMINISTRATION, ABOUT] : [PERSONAL, ABOUT];
  return (
    <PageWithNav title="Paramètres" groups={groups}>
      {children}
    </PageWithNav>
  );
}
