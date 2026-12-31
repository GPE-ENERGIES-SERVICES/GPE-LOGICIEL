"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageHead, SettingsCard } from "@/components/PageNav";
import {
  chooseDesktopNotice,
  readDesktopNotice,
  subscribeDesktopNotice,
  type DesktopNotice,
} from "@/lib/desktopNotice";
import { formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getNotificationSettings, saveNotificationSettings, sendTestMail } from "@/services/notificationApi";
import type { NotificationSettings } from "@/types/notification";

const DELAYS = [15, 30, 60, 90];

/** What the signed-in user receives by mail: the documents to renew, the new tenders of the saved searches. */
export default function NotificationsPage() {
  const settings = useLoader(getNotificationSettings, "notification-settings");
  return (
    <>
      <PageHead title="Notifications" lead="Ce dont le logiciel vous prévient, à l'écran et par mail. Chacun règle les siennes." />
      <DesktopNoticeCard />
      {settings.error && <p className="banner error">{settings.error}</p>}
      {settings.data && <Settings initial={settings.data} />}
    </>
  );
}

const DESKTOP: Record<DesktopNotice, string> = {
  on: "Activées sur ce navigateur.",
  off: "Désactivées sur ce navigateur.",
  "never-asked": "Pas encore activées : le navigateur vous demandera l'autorisation.",
  blocked: "Bloquées par le navigateur : autorisez-les avec l'icône à gauche de l'adresse du logiciel, puis rechargez la page.",
  unsupported: "Pas possibles à cette adresse : le navigateur les réserve aux connexions sécurisées (https).",
};

/** Said by the computer when a work of the AI ends while another window is in front; kept in this browser. */
function DesktopNoticeCard() {
  const state = useSyncExternalStore(subscribeDesktopNotice, readDesktopNotice, () => null);
  if (state === null) {
    return null;
  }
  return (
    <SettingsCard
      title="Travaux de l'IA"
      lead="Une notification de l'ordinateur quand une analyse, un mémoire ou un chiffrage se termine pendant que vous êtes sur une autre fenêtre."
    >
      <p>{DESKTOP[state]}</p>
      {(state === "on" || state === "off" || state === "never-asked") && (
        <button type="button" className="secondary" onClick={() => chooseDesktopNotice(state !== "on")}>
          {state === "on" ? "Désactiver" : "Activer"}
        </button>
      )}
    </SettingsCard>
  );
}

function Settings({ initial }: { initial: NotificationSettings }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await action(), error: false });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Action impossible.", error: true });
    } finally {
      setBusy(false);
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(async () => {
      setSaved(
        await saveNotificationSettings({
          email: String(form.get("email") ?? "").trim() || null,
          expiryDays: Number(form.get("expiryDays")) || null,
        }),
      );
      return "Réglages enregistrés.";
    });
  };

  return (
    <form onSubmit={save}>
      {!saved.ready && (
        <p className="banner warning">
          Aucun mail ne peut partir : la boîte d&apos;envoi du logiciel n&apos;est pas encore configurée.
          {user.role === "ADMIN" && " Renseignez les lignes MAIL_… du fichier .env, puis relancez le logiciel."}
        </p>
      )}
      {saved.lastError && <p className="banner error">Dernier envoi échoué : {saved.lastError}</p>}

      <SettingsCard
        title="Documents de l'entreprise"
        lead="Kbis, assurances, attestations, certifications, habilitations et contrôles du matériel."
      >
        <div className="settings-fields">
          <label>
            Me prévenir avant l&apos;échéance
            <select name="expiryDays" defaultValue={saved.expiryDays ?? ""}>
              <option value="">Ne pas m&apos;écrire</option>
              {DELAYS.map((days) => (
                <option key={days} value={days}>
                  {days} jours avant
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hint">Un nouveau rappel part 7 jours avant, puis un dernier quand le document a expiré.</p>
      </SettingsCard>

      <SettingsCard title="Mes veilles">
        <p>
          Les jours d&apos;envoi se cochent sur chaque veille, dans <Link href="/alerts">Mes veilles</Link>. Un mail ne part que
          s&apos;il y a du nouveau.
        </p>
      </SettingsCard>

      <SettingsCard title="Adresse">
        <div className="settings-fields">
          <label>
            Envoyer à
            <input
              type="email"
              name="email"
              maxLength={255}
              defaultValue={saved.email ?? ""}
              placeholder={saved.accountEmail}
            />
          </label>
        </div>
        <p className="hint">
          Vide : l&apos;adresse de votre compte.
          {saved.lastSentAt && ` Dernier rappel envoyé le ${formatDateTime(saved.lastSentAt)}.`}
        </p>
      </SettingsCard>

      {message && (
        <p className={message.error ? "banner error" : "banner success"} role="status">
          {message.text}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="primary" disabled={busy}>
          Enregistrer
        </button>
        {saved.ready && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await sendTestMail();
                return `Mail d'essai envoyé à ${saved.email ?? saved.accountEmail}.`;
              })
            }
          >
            Envoyer un mail d&apos;essai
          </button>
        )}
      </div>
    </form>
  );
}
