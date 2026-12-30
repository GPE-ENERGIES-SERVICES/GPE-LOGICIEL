"use client";

/** The six digits received by mail. */
export function CodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      Code à 6 chiffres
      <input
        className="code-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        // Pasted from the mail, it may carry spaces.
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
        autoFocus
        required
      />
    </label>
  );
}
