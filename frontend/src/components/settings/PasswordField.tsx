"use client";

import { useState } from "react";

import { Icon } from "@/components/Icon";

/** A password being typed, that can be shown to check it. */
export function PasswordField({
  label,
  value,
  onChange,
  current = false,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The password in use, that the browser may fill in; a new one otherwise. */
  current?: boolean;
  autoFocus?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  return (
    <label>
      <span className="field-name">{label}</span>
      <span className="password-field">
        <input
          type={shown ? "text" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
          onBlur={() => setCapsLock(false)}
          autoFocus={autoFocus}
          maxLength={128}
          // Empty on purpose: it tells the login page whether something is typed.
          placeholder=" "
          required
        />
        <button
          type="button"
          className="icon-button"
          aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          title={shown ? "Masquer" : "Afficher"}
          onClick={() => setShown(!shown)}
        >
          <Icon name={shown ? "eye" : "eyeOff"} size={20} />
        </button>
      </span>
      {capsLock && <span className="hint">Verr. Maj est activé.</span>}
    </label>
  );
}
