"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { CodeField } from "@/components/settings/CodeField";
import { PasswordField } from "@/components/settings/PasswordField";
import { PRODUCT_NAME } from "@/lib/brand";
import { readStartPage } from "@/lib/startPage";
import { confirmLogin, forgotPassword, login } from "@/services/authApi";

type Step = "password" | "code" | "forgot" | "sent";

/** Signing in, step by step: the password, then the code by mail when the account asks for one. */
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const go = (next: Step) => {
    setStep(next);
    setCode("");
    setError(null);
    setNotice(null);
  };

  const enter = () => {
    const next = searchParams.get("next");
    // Only local paths: never redirect to another site.
    router.replace(next && next.startsWith("/") && !next.startsWith("//") && next !== "/" ? next : readStartPage());
  };

  const run = async (action: () => Promise<void>) => {
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible.");
    } finally {
      setWorking(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      if (step === "forgot") {
        await forgotPassword(email);
        go("sent");
      } else if (step === "code") {
        await confirmLogin(code);
        enter();
      } else if ((await login(email, password)).codeRequired) {
        go("code");
      } else {
        enter();
      }
    });
  };

  const back = (
    <button
      type="button"
      className="link-button"
      onClick={() => {
        setPassword("");
        go("password");
      }}
    >
      Retour à la connexion
    </button>
  );
  const emailField = (
    <label>
      <span className="field-name">Adresse e-mail</span>
      <input
        type="email"
        autoComplete="username"
        required
        maxLength={255}
        placeholder=" "
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
    </label>
  );
  const problem = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );

  if (step === "sent") {
    return (
      <div className="login-card" role="status">
        <div className="login-brand">
          <h1>Regardez vos mails</h1>
          <p className="muted">
            Si {email} a un compte, un lien pour choisir un nouveau mot de passe vient de partir. Il est valable 30
            minutes.
          </p>
        </div>
        <p className="hint">
          Rien reçu ? Regardez dans les indésirables, ou demandez un nouveau mot de passe à un administrateur.
        </p>
        {back}
      </div>
    );
  }

  return (
    <form className="login-card" onSubmit={submit}>
      {step === "password" && (
        <>
          <div className="login-brand">
            <h1>Se connecter à {PRODUCT_NAME}</h1>
          </div>
          {emailField}
          <PasswordField label="Mot de passe" value={password} onChange={setPassword} current />
          {problem}
          <button type="submit" className="primary" disabled={working}>
            {working ? "Connexion…" : "Se connecter"}
          </button>
          <button type="button" className="link-button" onClick={() => go("forgot")}>
            Mot de passe oublié ?
          </button>
        </>
      )}
      {step === "forgot" && (
        <>
          <div className="login-brand">
            <h1>Mot de passe oublié</h1>
            <p className="muted">Donnez l&apos;adresse de votre compte : un lien vous est envoyé par mail.</p>
          </div>
          {emailField}
          {problem}
          <button type="submit" className="primary" disabled={working}>
            {working ? "Envoi…" : "Recevoir le lien"}
          </button>
          {back}
        </>
      )}
      {step === "code" && (
        <>
          <div className="login-brand">
            <h1>Vérification</h1>
            <p className="muted">Un code a été envoyé à {email}. Il est valable 10 minutes.</p>
          </div>
          <CodeField value={code} onChange={setCode} />
          {problem}
          {notice && (
            <p className="hint" role="status">
              {notice}
            </p>
          )}
          <button type="submit" className="primary" disabled={working || code.length !== 6}>
            {working ? "Vérification…" : "Valider"}
          </button>
          <button
            type="button"
            className="link-button"
            disabled={working}
            onClick={() =>
              run(async () => {
                await login(email, password);
                setCode("");
                setNotice("Un nouveau code est parti ; l'ancien ne marche plus.");
              })
            }
          >
            Renvoyer un code
          </button>
          {back}
        </>
      )}
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
