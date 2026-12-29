"use client";

import { useState } from "react";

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
  return (
    <label>
      {label}
      <span className="password-field">
        <input
          type={shown ? "text" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoFocus={autoFocus}
          maxLength={128}
          required
        />
        <button type="button" className="secondary" aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? "Masquer" : "Afficher"}
        </button>
      </span>
    </label>
  );
}
