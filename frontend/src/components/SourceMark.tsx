"use client";

import { useState } from "react";

import { Icon } from "@/components/Icon";

/**
 * Where a piece of information was read, as in the fiche IA: a ✓ only,
 * the file and its page shown on a click, the page opened from there.
 */
export function SourceMark({ name, page, href }: { name: string; page?: number | null; href?: string | null }) {
  const [open, setOpen] = useState(false);
  const where = `${name.replace(/^.*\//, "")}${page ? `, page ${page}` : ""}`;
  return (
    <span className="field-check">
      <button
        type="button"
        className="field-toggle quiet"
        aria-expanded={open}
        aria-label={`Source : ${open ? "masquer" : "afficher"} ${where}`}
        title={open ? "Masquer la source" : "Afficher la source"}
        onClick={() => setOpen(!open)}
      >
        ✓
        <span className="badge-chevron">
          <Icon name={open ? "chevronUp" : "chevronDown"} size={12} />
        </span>
      </button>
      {open && (
        <span className="field-details">
          <span className="source">
            Source :{" "}
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {where}
              </a>
            ) : (
              where
            )}
          </span>
        </span>
      )}
    </span>
  );
}
