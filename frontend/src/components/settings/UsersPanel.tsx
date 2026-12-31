"use client";

import { useState, type FormEvent } from "react";

import { ActionError } from "@/components/ActionError";
import { useAuth } from "@/components/AuthProvider";
import { usePaged } from "@/components/Pager";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { formatCost } from "@/lib/aiServices";
import { formatDateTime } from "@/lib/format";
import { generatePassword } from "@/lib/password";
import { refreshData, useLoader } from "@/lib/useLoader";
import { getAiUsageByPerson, saveAiBudget } from "@/services/aiUsageApi";
import { createUser, getUsers, updateUser } from "@/services/settingsApi";
import type { Role, User } from "@/types/user";

export const ROLE_LABELS: Record<Role, string> = { USER: "Utilisateur", ADMIN: "Administrateur" };

const ROLE_HINTS: Record<Role, string> = {
  USER: "Travaille sur tout le logiciel",
  ADMIN: "Gère en plus les comptes et les réglages",
};

const reload = () => refreshData("users", "ai-people");

function RoleChoice({ role, onChange, disabled }: { role: Role; onChange: (role: Role) => void; disabled?: boolean }) {
  return (
    <fieldset className="role-choice" disabled={disabled}>
      <legend>Rôle</legend>
      <div className="choice-tiles">
        {(Object.keys(ROLE_LABELS) as Role[]).map((value) => (
          <label key={value} className="choice-tile">
            <input type="radio" name="role" checked={role === value} onChange={() => onChange(value)} />
            <span>
              <strong>{ROLE_LABELS[value]}</strong>
              <span className="muted">{ROLE_HINTS[value]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function BudgetField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      Plafond IA par mois ($)
      <input
        type="number"
        min={0}
        max={999999}
        step="0.01"
        placeholder="Sans plafond"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="hint">Une fois atteint, la personne garde tout sauf l&apos;IA jusqu&apos;au mois suivant.</span>
    </label>
  );
}

/** The provisional password, shown once to be handed over. */
function PasswordGiven({ user, password, onClose }: { user: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <div className="settings-dialog-body">
        <p>
          Mot de passe provisoire de <strong>{user}</strong>, à lui transmettre maintenant : il ne sera plus affiché.
        </p>
        <p className="password-given">
          <code>{password}</code>
          <button
            type="button"
            onClick={() =>
              navigator.clipboard.writeText(password).then(
                () => setCopied(true),
                // Refused by the browser: the password can still be selected and copied by hand.
                () => undefined,
              )
            }
          >
            {copied ? "Copié" : "Copier"}
          </button>
        </p>
        <p className="hint">La personne pourra choisir le sien dans Paramètres › Mon compte.</p>
      </div>
      <footer className="settings-card-foot">
        <button type="button" className="primary" onClick={onClose}>
          Terminer
        </button>
      </footer>
    </>
  );
}

function NewUserDialog({ onClose }: { onClose: () => void }) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("USER");
  const [budget, setBudget] = useState("");
  const [password] = useState(generatePassword);
  const [created, setCreated] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    let user: User;
    try {
      user = await createUser({ email, displayName, password, role });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création impossible.");
      setWorking(false);
      return;
    }
    // The account exists from here: its password must be shown whatever happens to the ceiling.
    if (budget !== "") {
      await saveAiBudget(user.id, Number(budget)).catch(() =>
        setError("Le compte est créé, mais pas son plafond IA : réglez-le avec « Modifier »."),
      );
    }
    setCreated(user);
    reload();
  };

  return (
    <SettingsDialog title={created ? "Compte créé" : "Ajouter un utilisateur"} onClose={onClose}>
      {created ? (
        <>
          {error && <ActionError message={error} />}
          <PasswordGiven user={created.displayName} password={password} onClose={onClose} />
        </>
      ) : (
        <form onSubmit={submit}>
          <div className="settings-dialog-body">
            <label>
              Prénom et nom
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={100}
                required
              />
            </label>
            <label>
              Adresse e-mail
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <span className="hint">Son identifiant de connexion ; ne se change pas ensuite.</span>
            </label>
            <RoleChoice role={role} onChange={setRole} />
            <BudgetField value={budget} onChange={setBudget} />
            {error && <ActionError message={error} />}
          </div>
          <footer className="settings-card-foot">
            <button type="button" className="secondary" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="primary" disabled={working} aria-busy={working}>
              Créer le compte
            </button>
          </footer>
        </form>
      )}
    </SettingsDialog>
  );
}

function UserDialog({
  user,
  budget: savedBudget,
  self,
  onClose,
}: {
  user: User;
  budget: number | null;
  self: boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState<"edit" | "password" | "given" | "status">("edit");
  const [displayName, setDisplayName] = useState(user.displayName);
  const [role, setRole] = useState<Role>(user.role);
  const savedCosts = user.seesCosts !== false;
  const [seesCosts, setSeesCosts] = useState(savedCosts);
  const [budget, setBudget] = useState(savedBudget === null ? "" : String(savedBudget));
  const [password] = useState(generatePassword);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const nextBudget = budget === "" ? null : Number(budget);
  const accountChanged = displayName.trim() !== user.displayName || role !== user.role || seesCosts !== savedCosts;
  const changed = accountChanged || nextBudget !== savedBudget;

  const run = async (action: () => Promise<unknown>, then: () => void) => {
    setWorking(true);
    setError(null);
    try {
      await action();
      reload();
      then();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setWorking(false);
    }
  };
  // What is typed above and not saved stays out of the two actions below.
  const saved = { displayName: user.displayName, role: user.role, enabled: user.enabled, password: null };
  const back = (
    <button type="button" className="secondary" onClick={() => setStep("edit")}>
      Retour
    </button>
  );

  return (
    <SettingsDialog title={user.displayName} onClose={onClose}>
      {step === "edit" && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              if (accountChanged) {
                await updateUser(user.id, { ...saved, displayName, role, seesCosts });
              }
              if (nextBudget !== savedBudget) {
                await saveAiBudget(user.id, nextBudget);
              }
            }, onClose);
          }}
        >
          <div className="settings-dialog-body">
            <label>
              Prénom et nom
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={100}
                required
              />
            </label>
            <RoleChoice role={role} onChange={setRole} disabled={self} />
            {self && <p className="hint">Votre propre rôle se change depuis un autre compte administrateur.</p>}
            <label className="inline">
              <input
                type="checkbox"
                checked={role === "ADMIN" || seesCosts}
                disabled={role === "ADMIN"}
                onChange={(event) => setSeesCosts(event.target.checked)}
              />{" "}
              Voit les prix d&apos;achat et les marges
            </label>
            <p className="hint">
              {role === "ADMIN"
                ? "Un administrateur les voit toujours."
                : "Sans cet accès, la personne lit les prix de vente des chiffrages, sans pouvoir les modifier."}
            </p>
            {!self && (role !== user.role || seesCosts !== savedCosts) && (
              <p className="hint">Cette personne sera déconnectée et devra se reconnecter avec ses nouveaux droits.</p>
            )}
            <BudgetField value={budget} onChange={setBudget} />
            {error && <ActionError message={error} />}
            {!self && (
              <ul className="setting-lines">
                <li>
                  <div>
                    <strong>Mot de passe</strong>
                    <span className="muted">
                      {user.passwordChangedAt ? "Choisi par la personne" : "Aucun changement de sa part enregistré"}
                    </span>
                  </div>
                  <button type="button" onClick={() => setStep("password")}>
                    En donner un nouveau
                  </button>
                </li>
                <li>
                  <div>
                    <strong>{user.enabled ? "Compte actif" : "Compte désactivé"}</strong>
                    <span className="muted">
                      {user.enabled ? "La personne peut se connecter" : "La personne ne peut plus se connecter"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={user.enabled ? "secondary danger" : ""}
                    onClick={() => setStep("status")}
                  >
                    {user.enabled ? "Désactiver" : "Réactiver"}
                  </button>
                </li>
              </ul>
            )}
          </div>
          <footer className="settings-card-foot">
            <button type="button" className="secondary" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="primary" disabled={working || !changed} aria-busy={working}>
              Enregistrer
            </button>
          </footer>
        </form>
      )}
      {step === "password" && (
        <>
          <div className="settings-dialog-body">
            <p>
              L&apos;ancien mot de passe de <strong>{user.displayName}</strong> ne marchera plus et son compte sera
              déconnecté partout. Un mot de passe provisoire vous sera affiché.
              {user.secondFactor && " Sa double vérification sera aussi désactivée : la personne pourra la remettre."}
            </p>
            {error && <ActionError message={error} />}
          </div>
          <footer className="settings-card-foot">
            {back}
            <button
              type="button"
              className="primary"
              disabled={working}
              aria-busy={working}
              onClick={() => run(() => updateUser(user.id, { ...saved, password }), () => setStep("given"))}
            >
              Donner un nouveau mot de passe
            </button>
          </footer>
        </>
      )}
      {step === "given" && <PasswordGiven user={user.displayName} password={password} onClose={onClose} />}
      {step === "status" && (
        <>
          <div className="settings-dialog-body">
            <p>
              {user.enabled
                ? `Le compte de ${user.displayName} sera fermé tout de suite, partout. Son travail est gardé, et le compte peut être réactivé.`
                : `${user.displayName} pourra de nouveau se connecter avec son mot de passe.`}
            </p>
            {error && <ActionError message={error} />}
          </div>
          <footer className="settings-card-foot">
            {back}
            <button
              type="button"
              className={user.enabled ? "secondary danger" : "primary"}
              disabled={working}
              aria-busy={working}
              onClick={() => run(() => updateUser(user.id, { ...saved, enabled: !user.enabled }), onClose)}
            >
              {user.enabled ? "Désactiver le compte" : "Réactiver le compte"}
            </button>
          </footer>
        </>
      )}
    </SettingsDialog>
  );
}

/** The accounts, read as a list; each one is changed in its own window. */
export function UsersPanel() {
  const { user: me } = useAuth();
  const { data, error } = useLoader(() => getUsers(), "users");
  const paged = usePaged(data ?? [], "Pages des utilisateurs");
  const people = useLoader(() => getAiUsageByPerson(), "ai-people");
  const [open, setOpen] = useState<number | "new" | null>(null);
  const opened = data?.find((user) => user.id === open);
  const aiUse = (id: number) => people.data?.find((person) => person.id === id);

  return (
    <>
      {error && <ActionError message={error} />}
      {people.error && <p className="error">{people.error}</p>}
      <div className="form-actions settings-add">
        <button type="button" className="primary" onClick={() => setOpen("new")}>
          Ajouter un utilisateur
        </button>
      </div>
      {data && (
        <table className="settings-table">
          <thead>
            <tr>
              <th>Personne</th>
              <th>Rôle</th>
              <th>État</th>
              <th>Dernière connexion</th>
              <th className="number">IA ce mois</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((user) => {
              const use = aiUse(user.id);
              return (
                <tr key={user.id} className={user.enabled ? "" : "row-muted"}>
                  <td>
                    <strong>{user.displayName}</strong>
                    {user.id === me.id && <span className="muted"> (vous)</span>}
                    <div className="small muted">{user.email}</div>
                  </td>
                  <td>{ROLE_LABELS[user.role]}</td>
                  <td>
                    <span className={user.enabled ? "badge verified" : "badge"}>
                      {user.enabled ? "Actif" : "Désactivé"}
                    </span>
                  </td>
                  <td>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "–"}</td>
                  <td className="number">
                    {use ? formatCost(use.monthCost ?? 0) : "–"}
                    <div className="small muted">
                      {use && (use.budget === null ? "sans plafond" : `sur ${formatCost(use.budget)}`)}
                    </div>
                  </td>
                  <td className="row-actions">
                    {/* Without its ceiling read, saving could erase it. */}
                    <button type="button" className="secondary" disabled={!use} onClick={() => setOpen(user.id)}>
                      Modifier
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {paged.pager}
      {open === "new" && <NewUserDialog onClose={() => setOpen(null)} />}
      {opened && (
        <UserDialog
          key={opened.id}
          user={opened}
          budget={aiUse(opened.id)?.budget ?? null}
          self={opened.id === me.id}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
