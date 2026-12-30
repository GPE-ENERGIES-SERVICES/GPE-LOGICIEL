"use client";

import { PasswordField } from "@/components/settings/PasswordField";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";

function Rule({ met, children }: { met: boolean; children: string }) {
  return (
    <li className={met ? "met" : ""}>
      <span className="visually-hidden">{met ? "Respecté : " : "À respecter : "}</span>
      {children}
    </li>
  );
}

export function newPasswordValid(value: string, confirmation: string, current?: string): boolean {
  return value.length >= PASSWORD_MIN_LENGTH && value === confirmation && value !== current;
}

/** A new password typed twice, with the rules it must follow. */
export function NewPasswordFields({
  value,
  onChange,
  confirmation,
  onConfirmation,
  current,
}: {
  value: string;
  onChange: (value: string) => void;
  confirmation: string;
  onConfirmation: (value: string) => void;
  /** The one it replaces, when known. */
  current?: string;
}) {
  return (
    <>
      <PasswordField label="Nouveau mot de passe" value={value} onChange={onChange} autoFocus />
      <PasswordField label="Retapez-le" value={confirmation} onChange={onConfirmation} />
      <ul className="password-rules">
        <Rule met={value.length >= PASSWORD_MIN_LENGTH}>{`Au moins ${PASSWORD_MIN_LENGTH} caractères`}</Rule>
        {current !== undefined && <Rule met={value !== "" && value !== current}>{"Différent de l'actuel"}</Rule>}
        <Rule met={value !== "" && value === confirmation}>Les deux saisies sont identiques</Rule>
      </ul>
    </>
  );
}
