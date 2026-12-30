"use client";

import { useState } from "react";

import { describeDepartments } from "@/lib/regions";

import { DepartmentMap } from "./DepartmentMap";

/** Departments chosen on the map; sent with the form under the name given, separated by commas. */
export function DepartmentPicker({
  name,
  initial,
  onChange,
}: {
  name: string;
  initial: string[];
  onChange?: (codes: string[]) => void;
}) {
  const [codes, setCodes] = useState(initial);
  const [mapOpen, setMapOpen] = useState(false);
  const choose = (chosen: string[]) => {
    setCodes(chosen);
    onChange?.(chosen);
  };
  return (
    <div className="department-picker">
      <span className="department-picker-label">Départements et régions</span>
      <input type="hidden" name={name} value={codes.join(",")} />
      <div className="department-picker-row">
        <span className={codes.length ? undefined : "muted"}>{codes.length ? describeDepartments(codes) : "Toute la France"}</span>
        <button type="button" onClick={() => setMapOpen(true)}>
          {codes.length ? "Modifier sur la carte" : "Choisir sur la carte"}
        </button>
        {codes.length > 0 && (
          <button type="button" className="link-button" onClick={() => choose([])}>
            Effacer
          </button>
        )}
      </div>
      {mapOpen && <DepartmentMap initial={codes} onApply={choose} onClose={() => setMapOpen(false)} />}
    </div>
  );
}
