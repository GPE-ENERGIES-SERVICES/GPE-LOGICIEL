"use client";

import { useEffect, useRef, useState } from "react";

import { REGIONS } from "@/lib/regions";

type Shape = { code: string; name: string; d: string };

/** Region of each department code. */
const REGION_OF: Record<string, string> = Object.fromEntries(
  Object.entries(REGIONS).flatMap(([region, codes]) => codes.map((code) => [code, region])),
);

/** Regions wholly selected, then the departments left over: « Bretagne, 13, 83 ». */
export function describeDepartments(codes: string[]): string {
  const chosen = new Set(codes);
  const regions = Object.entries(REGIONS).filter(([, members]) => members.every((code) => chosen.has(code)));
  const covered = new Set(regions.flatMap(([, members]) => members));
  return [...regions.map(([name]) => name), ...codes.filter((code) => !covered.has(code))].join(", ");
}

type Props = {
  initial: string[];
  onApply: (codes: string[]) => void;
  onClose: () => void;
};

/** The map of France: a click picks a department, or a whole region in the region mode. */
export function DepartmentMap({ initial, onApply, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shapes, setShapes] = useState<Shape[] | null>(null);
  const [byRegion, setByRegion] = useState(false);
  const [selected, setSelected] = useState(() => new Set(initial));
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    // The outlines weigh about 150 KB: loaded only when the map opens.
    import("@/lib/departmentShapes").then((module) => setShapes(module.DEPARTMENT_SHAPES));
  }, []);

  const names = Object.fromEntries((shapes ?? []).map((shape) => [shape.code, shape.name]));

  const toggle = (code: string) => {
    const next = new Set(selected);
    const codes = byRegion ? REGIONS[REGION_OF[code]] : [code];
    const all = codes.every((member) => next.has(member));
    for (const member of codes) {
      if (all) next.delete(member);
      else next.add(member);
    }
    setSelected(next);
  };

  const remove = (codes: string[]) => setSelected(new Set([...selected].filter((code) => !codes.includes(code))));

  const groups = Object.entries(REGIONS)
    .map(([region, codes]) => ({ region, codes: codes.filter((code) => selected.has(code)), whole: codes.every((code) => selected.has(code)) }))
    .filter((group) => group.codes.length > 0);

  return (
    <dialog ref={dialog} className="map-dialog" onClose={onClose} aria-labelledby="map-title">
      <header className="map-dialog-head">
        <h2 id="map-title">Choisir les zones</h2>
        <button type="button" className="secondary" onClick={() => dialog.current?.close()} aria-label="Fermer">
          ×
        </button>
      </header>

      <div className="map-dialog-body">
        <div className="map-pane">
          <div className="map-modes" role="radiogroup" aria-label="Sélection">
            <label className="radio">
              <input type="radio" checked={!byRegion} onChange={() => setByRegion(false)} /> Par département
            </label>
            <label className="radio">
              <input type="radio" checked={byRegion} onChange={() => setByRegion(true)} /> Par région
            </label>
          </div>
          {shapes ? (
            <svg viewBox="0 0 600 660" className="france-map" onMouseLeave={() => setHoveredRegion(null)}>
              {shapes.map((shape) => {
                const region = REGION_OF[shape.code];
                const classes = ["department"];
                if (selected.has(shape.code)) classes.push("selected");
                if (byRegion && hoveredRegion === region) classes.push("hovered");
                return (
                  <path
                    key={shape.code}
                    d={shape.d}
                    className={classes.join(" ")}
                    role="checkbox"
                    aria-checked={selected.has(shape.code)}
                    aria-label={`${shape.code} ${shape.name}`}
                    tabIndex={0}
                    onClick={() => toggle(shape.code)}
                    onMouseEnter={() => setHoveredRegion(region)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        toggle(shape.code);
                      }
                    }}
                  >
                    <title>{byRegion ? region : `${shape.code} – ${shape.name}`}</title>
                  </path>
                );
              })}
            </svg>
          ) : (
            <p className="page-message">Chargement de la carte…</p>
          )}
        </div>

        <aside className="map-selection">
          <h3>Ma sélection</h3>
          {groups.length === 0 && <p className="muted">Toute la France</p>}
          {groups.map((group) => (
            <div key={group.region} className="map-selection-group">
              <div className="map-selection-region">
                <strong>{group.region}</strong>
                <button type="button" className="link-button" onClick={() => remove(group.codes)} aria-label={`Retirer ${group.region}`}>
                  Retirer
                </button>
              </div>
              {group.whole ? (
                <span className="muted">Toute la région</span>
              ) : (
                <ul>
                  {group.codes.map((code) => (
                    <li key={code}>
                      {code} – {names[code] ?? ""}
                      <button type="button" className="link-button" onClick={() => remove([code])} aria-label={`Retirer ${code}`}>
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </aside>
      </div>

      <footer className="form-actions map-dialog-foot">
        <button type="button" className="secondary" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
          Vider la sélection
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>
          Annuler
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            onApply([...selected].sort());
            dialog.current?.close();
          }}
        >
          Appliquer
        </button>
      </footer>
    </dialog>
  );
}
