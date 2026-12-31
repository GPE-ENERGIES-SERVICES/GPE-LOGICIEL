"use client";

import { useState, type ReactNode } from "react";

import { Fold } from "@/components/Fold";
import { usePaged } from "@/components/Pager";
import { formatAmount, lotTitle } from "@/lib/format";
import type { NoticeDetails as Details } from "@/types/notice";
import type { TenderDetail } from "@/types/tender";

const SHORT = 320;

/** While the notice is read, or when it says nothing more. */
export const NOTHING_MORE: Details = { contacts: [], visit: null, criteria: [], facts: [], lotContents: {} };

/** A text of the notice, its beginning only when it is long. */
function LongText({ text }: { text: string }) {
  const [whole, setWhole] = useState(false);
  if (text.length <= SHORT * 1.3) {
    return <span className="notice-text">{text}</span>;
  }
  return (
    <span className="notice-text">
      {whole ? text : `${text.slice(0, text.lastIndexOf(" ", SHORT) || SHORT)}…`}{" "}
      <button type="button" className="link-button" aria-expanded={whole} onClick={() => setWhole(!whole)}>
        {whole ? "Réduire" : "Lire la suite"}
      </button>
    </span>
  );
}

function lotsLabel(lots: string[]): string {
  return `${lots.length > 1 ? "Lots" : "Lot"} ${lots.join(", ")}`;
}

function CriteriaGroup({ group }: { group: Details["criteria"][number] }) {
  return (
    <div className="notice-criteria">
      {group.items.length > 0 && (
        <ul>
          {group.items.map((item, index) => (
            <li key={index}>
              <span>
                <strong>{item.label}</strong>
                {item.detail && (
                  <div className="small muted">
                    <LongText text={item.detail} />
                  </div>
                )}
              </span>
              <strong className="score">{item.weight ?? <span className="muted">non pondéré</span>}</strong>
            </li>
          ))}
        </ul>
      )}
      {group.text && (
        <p>
          <LongText text={group.text} />
        </p>
      )}
    </div>
  );
}

/** One line for the lots judged the same way, opened for what each criterion asks. */
function CriteriaBlock({ criteria }: { criteria: Details["criteria"] }) {
  const paged = usePaged(criteria, "Pages des critères", "", 10);
  return (
    <section className="notice-block tone-info">
      <h2>Critères de jugement</h2>
      {paged.rows.map((group, index) =>
        criteria.length === 1 ? (
          <CriteriaGroup key={index} group={group} />
        ) : (
          <Fold
            key={group.lots.join()}
            title={group.lots.length > 0 ? lotsLabel(group.lots) : "Tous les lots"}
            count={group.items.map((item) => [item.label, item.weight].filter(Boolean).join(" ")).join(" · ")}
          >
            <CriteriaGroup group={group} />
          </Fold>
        ),
      )}
      {paged.pager}
    </section>
  );
}

/** The same fact for the lots that differ, one line for each. */
function LotFacts({ label, facts }: { label: string; facts: Details["facts"] }) {
  const paged = usePaged(facts, `Pages : ${label}`, "", 10);
  return (
    <>
      {paged.rows.map((fact, index) => (
        <div key={index}>
          {fact.lots.length > 0 && <strong>{lotsLabel(fact.lots)} : </strong>}
          <LongText text={fact.text} />
        </div>
      ))}
      {paged.pager}
    </>
  );
}

function Contacts({ contacts }: { contacts: Details["contacts"] }) {
  const paged = usePaged(contacts, "Pages des contacts", "", 10);
  return (
    <section className="notice-block tone-info">
      <h2>{contacts.length > 1 ? "Contacts" : "Contact"}</h2>
      <div className="notice-contacts">
        {paged.rows.map((contact, index) => {
          const site = contact.website && (/^https?:\/\//i.test(contact.website) ? contact.website : `https://${contact.website}`);
          const lines: ReactNode[] = [
            contact.person,
            contact.address,
            contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{contact.phone}</a>,
            contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>,
            site && (
              <a href={site} target="_blank" rel="noopener noreferrer">
                Site internet
              </a>
            ),
          ];
          return (
            <address key={index}>
              <span className="muted small">{contact.role}</span>
              {contact.name && <strong>{contact.name}</strong>}
              {lines.map((line, at) => line && <span key={at}>{line}</span>)}
            </address>
          );
        })}
      </div>
      {paged.pager}
    </section>
  );
}

/** What the notice says of the visit, the lots, the criteria, the conditions and whom to ask. */
export function NoticeDetails({ details, lots }: { details: Details; lots: ReactNode }) {
  const facts = [...Map.groupBy(details.facts, (fact) => fact.label)];
  return (
    <div className="notice-more">
      {details.visit && (
        <section className="notice-block tone-warning">
          <h2>Visite du site{details.visit.required && <span className="badge urgent">Obligatoire</span>}</h2>
          <LongText text={details.visit.text} />
        </section>
      )}
      {lots}
      {details.criteria.length > 0 && <CriteriaBlock criteria={details.criteria} />}
      {facts.length > 0 && (
        <section className="notice-block tone-info">
          <h2>Conditions</h2>
          <dl className="notice-facts">
            {facts.map(([label, group]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <LotFacts label={label} facts={group} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {details.contacts.length > 0 && <Contacts contacts={details.contacts} />}
    </div>
  );
}

/** The lots, what each one covers, and who won it. */
export function NoticeLots({
  lots,
  contents,
  award,
}: {
  lots: TenderDetail["lots"];
  contents: Details["lotContents"];
  /** Who won a lot; null while no lot is awarded. */
  award: ((number: string) => string) | null;
}) {
  const paged = usePaged(lots, "Pages des lots");
  const amounts = lots.map((lot) => lot.estimatedAmount);
  const known = amounts.filter((amount) => amount !== null);
  return (
    <section className="notice-block tone-info">
      <h2>{lots.length} lots</h2>
      <table>
        <thead>
          <tr>
            <th>N°</th>
            <th>Intitulé</th>
            <th className="number">Montant estimé</th>
            {award && <th>Attribution</th>}
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((lot) => (
            <tr key={lot.number}>
              <td>{lot.number}</td>
              <td>
                {lotTitle(lot.number, lot.title) ?? "Sans intitulé"}
                {contents[lot.number] && (
                  <div className="small muted">
                    <LongText text={contents[lot.number]} />
                  </div>
                )}
              </td>
              <td className="number nowrap">{formatAmount(lot.estimatedAmount)}</td>
              {award && <td>{award(lot.number)}</td>}
            </tr>
          ))}
        </tbody>
        {known.length > 0 && (
          <tfoot>
            <tr>
              <td />
              <td>{known.length === lots.length ? "Total" : "Total des montants indiqués"}</td>
              <td className="number nowrap">{formatAmount(known.reduce((sum, amount) => sum + amount, 0))}</td>
              {award && <td />}
            </tr>
          </tfoot>
        )}
      </table>
      {paged.pager}
    </section>
  );
}
