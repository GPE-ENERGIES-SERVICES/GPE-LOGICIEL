"use client";

import { Fragment } from "react";

import { formatMoney, formatNumber } from "@/lib/estimate";
import { byChapter, workTotals } from "@/lib/estimateWork";
import type { Estimate } from "@/types/estimate";

const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

/** What is left of a sale, in euros then in share of it; in red when the line loses money. */
function Gain({ gain, sale }: { gain: number | null; sale: number | null }) {
  const tone = gain !== null && gain < 0 ? "number nowrap gain-loss" : "number nowrap";
  return (
    <>
      <td className={tone}>{formatMoney(gain)}</td>
      <td className={tone}>{gain === null || !sale ? "—" : percent.format(gain / sale)}</td>
    </>
  );
}

/**
 * The price schedule for ourselves, never sent, as read on a phone: what each
 * line costs, sells and leaves. Prices are changed in the costing sheet.
 */
export function EstimateWork({ estimate }: { estimate: Estimate }) {
  const totals = workTotals(estimate.items);
  const chapters = byChapter(estimate.items);
  const site = estimate.siteCostsHt;
  const typed = estimate.items.some((item) => !item.option && item.priceMode !== "COMPOSED" && item.gain !== null);
  return (
    <>
      <p className="estimate-legend">
        <span>Réservé à l&apos;entreprise : ce tableau n&apos;est pas dans le DPGF rendu.</span>
      </p>
      <div className="estimate-scroll">
        <table className="estimate-work">
          <thead>
            <tr>
              <th>Réf.</th>
              <th>Désignation</th>
              <th className="number">Quantité</th>
              <th className="number">Coût unitaire</th>
              <th className="number">Coût total</th>
              <th className="number">Vente HT</th>
              <th className="number">Gain</th>
              <th className="number">%</th>
            </tr>
          </thead>
          <tbody>
            {chapters.map((chapter, index) => {
              const sums = workTotals(chapter.items);
              return (
                <Fragment key={index}>
                  {chapter.chapter && (
                    <tr className="work-chapter">
                      <th colSpan={4}>{chapter.chapter}</th>
                      <td className="number nowrap">{formatMoney(sums.cost)}</td>
                      <td className="number nowrap">{formatMoney(sums.sale)}</td>
                      <Gain gain={sums.gain} sale={sums.sale} />
                    </tr>
                  )}
                  {chapter.items.map((item) => (
                    <tr key={item.id} className={item.option ? "work-item row-muted" : "work-item"}>
                      <td>{item.reference ?? ""}</td>
                      <td>
                        {item.designation} {item.option && <span className="badge">Option</span>}
                      </td>
                      <td className="number nowrap">
                        {item.quantity === null ? "" : `${formatNumber(item.quantity)} ${item.unit ?? ""}`}
                      </td>
                      <td className="number nowrap">{formatMoney(item.unitCost)}</td>
                      <td className="number nowrap">{formatMoney(item.totalCost)}</td>
                      <td className="number nowrap">
                        {item.priceMode === "TEXT" ? item.textPrice : formatMoney(item.amount)}
                      </td>
                      <Gain gain={item.gain} sale={item.amount} />
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            {site > 0 && (
              <tr>
                <th colSpan={4}>Frais chantier (vendus sans marge)</th>
                <td className="number nowrap">{formatMoney(site)}</td>
                <td className="number nowrap">{formatMoney(site)}</td>
                <Gain gain={0} sale={site} />
              </tr>
            )}
            <tr className="work-total">
              <th colSpan={4}>
                Total aux coûts connus · {formatNumber(totals.hours)} h de main-d&apos;œuvre
              </th>
              <td className="number nowrap">{formatMoney(totals.cost + site)}</td>
              <td className="number nowrap">{formatMoney(totals.sale + site)}</td>
              <Gain gain={totals.gain} sale={totals.sale + site} />
            </tr>
          </tfoot>
        </table>
      </div>
      {(totals.unknown > 0 || typed) && (
        <p className="hint">
          {totals.unknown > 0 &&
            `${totals.unknown} ligne(s) sans coût ou sans prix : leur gain n'est pas connu et ne compte pas dans le total. `}
          {typed &&
            "Les prix saisis à la main dont le coût est connu comptent ici, pas dans le récapitulatif affiché sur ordinateur, qui ne lit que les lignes calculées."}
        </p>
      )}
    </>
  );
}
