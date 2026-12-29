"use client";

import { useSyncExternalStore } from "react";

import { chooseNavCollapsed, readNavCollapsed, subscribeNavCollapsed } from "@/components/AppShell";
import { Icon, type IconName } from "@/components/Icon";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { chooseAskBox, readAskBox, subscribeAskBox } from "@/lib/askBox";
import { chooseStartPage, readStartPage, START_PAGES, subscribeStartPage } from "@/lib/startPage";
import { chooseTheme, readTheme, subscribeTheme, type Theme } from "@/components/ThemeToggle";

const THEMES: { value: Theme; label: string; hint: string; icon: IconName }[] = [
  { value: "light", label: "Clair", hint: "Fond blanc", icon: "sun" },
  { value: "dark", label: "Sombre", hint: "Fond foncé, moins de lumière", icon: "moon" },
  { value: "system", label: "Comme l'ordinateur", hint: "Suit le réglage de Windows", icon: "system" },
];

/** How the software looks on this computer; applied at once, kept in this browser. */
export default function PreferencesPage() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as Theme);
  const collapsed = useSyncExternalStore(subscribeNavCollapsed, readNavCollapsed, () => false);

  const askBox = useSyncExternalStore(subscribeAskBox, readAskBox, () => true);
  const startPage = useSyncExternalStore(subscribeStartPage, readStartPage, () => "/");

  return (
    <>
      <PageHead
        title="Préférences"
        lead="L'affichage sur cet ordinateur. Chaque choix s'applique tout de suite et reste dans ce navigateur."
      />

      <SettingsCard title="Thème" lead="Les couleurs de l'interface.">
        <div className="choice-tiles" role="radiogroup" aria-label="Thème">
          {THEMES.map((option) => (
            <label key={option.value} className="choice-tile">
              <input
                type="radio"
                name="theme"
                checked={theme === option.value}
                onChange={() => chooseTheme(option.value)}
              />
              <Icon name={option.icon} size={20} />
              <span>
                <strong>{option.label}</strong>
                <span className="muted">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title="Menu" lead="Le menu de gauche, entier ou réduit à ses icônes pour laisser plus de place aux pages.">
        <label className="switch-row">
          <input type="checkbox" checked={collapsed} onChange={(event) => chooseNavCollapsed(event.target.checked)} />
          <span>Réduire le menu à ses icônes</span>
        </label>
      </SettingsCard>

      <SettingsCard title="Boîte de questions" lead="Le bouton en bas à droite : il répond par mots-clés, sans IA et sans rien dépenser.">
        <label className="switch-row">
          <input type="checkbox" checked={askBox} onChange={(event) => chooseAskBox(event.target.checked)} />
          <span>Afficher « Poser une question »</span>
        </label>
      </SettingsCard>

      <SettingsCard title="Ouverture" lead="La page affichée juste après la connexion.">
        <div className="settings-fields">
          <label>
            Ouvrir le logiciel sur
            <select value={startPage} onChange={(event) => chooseStartPage(event.target.value)}>
              {START_PAGES.map((page) => (
                <option key={page.href} value={page.href}>
                  {page.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </SettingsCard>
    </>
  );
}
