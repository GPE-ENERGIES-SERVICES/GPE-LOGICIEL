import assert from "node:assert/strict";
import { test } from "node:test";

import { searchParams, understand } from "./ask.ts";

/** A Tuesday. */
const TODAY = new Date(2026, 11, 29);

const ask = (text: string) => {
  const question = understand(text, TODAY);
  return `${question.topic} ${decodeURIComponent(searchParams(question).toString()).replaceAll("+", " ")}`.trim();
};

const CASES: [question: string, expected: string][] = [
  // Tenders: place, domain and date
  ["Quels sont les AO photovoltaïques dans le 13 avant fin janvier ?", "tenders deadlineTo=2027-01-31&activity=PHOTOVOLTAIC&department=13"],
  ["ao pv 13", "tenders activity=PHOTOVOLTAIC&department=13"],
  ["bornes de recharge en Haute-Savoie", "tenders activity=IRVE&department=74"],
  ["AO dans le 13 et le 83", "tenders department=13,83"],
  ["appels d'offres électricité en PACA", "tenders activity=ELECTRICITY&department=04,05,06,13,83,84"],
  ["marchés dans les Bouches-du-Rhône cette semaine", "tenders deadlineTo=2027-01-03&department=13"],
  ["AO à rendre demain", "tenders deadlineFrom=2026-12-30&deadlineTo=2026-12-30"],
  ["AO urgents", "tenders deadlineTo=2027-01-05"],
  ["ao semaine prochaine", "tenders deadlineFrom=2027-01-04&deadlineTo=2027-01-10"],
  ["ao dans les 10 prochains jours", "tenders deadlineTo=2027-01-08"],
  ["date limite entre le 5 et le 20 janvier", "tenders deadlineFrom=2027-01-05&deadlineTo=2027-01-20"],
  ["AO avant le 15/01", "tenders deadlineTo=2027-01-15"],
  ["AO après le 15 janvier", "tenders deadlineFrom=2027-01-16"],
  ["AO en février", "tenders deadlineFrom=2027-02-01&deadlineTo=2027-02-28"],
  // Publication, status, amounts
  ["AO publiés cette semaine", "tenders publishedWithinDays=1"],
  ["nouveaux AO", "tenders tab=NEW"],
  ["AO publiés depuis 3 jours dans le 69", "tenders publishedWithinDays=3&department=69"],
  ["mes suivis", "tenders tab=FOLLOWED"],
  ["AO de plus de 100 000 € dans le Var", "tenders minAmount=100000&department=83"],
  ["ao entre 50 et 200 k€", "tenders minAmount=50000&maxAmount=200000"],
  // Common words are not places, and numbers are not always departments
  ["AO lot 2 éclairage", "tenders q=lot eclairage"],
  ["AO école à Marseille", "tenders q=ecole marseille"],
  ["AO écoles dans le Nord", "tenders department=59&q=ecole"],
  ["combien d'AO ?", "tenders"],
  // Prices keep every reference
  ["prix câble R2V 3G2,5", "prices q=cable r2v 3g2,5"],
  ["combien coûte une prise RJ45", "prices q=prise rj45"],
  // The rest
  ["qui a gagné le lycée Vauvenargues", "awards q=lycee vauvenargue"],
  ["marchés gagnés par Sudelec", "awards winner=sudelec"],
  ["chiffrage Istres", "estimates q=istre"],
  ["qu'est-ce qui expire bientôt ?", "expiries"],
  // What the team has to do
  ["Qu'est-ce qu'on doit rendre cette semaine ?", "tenders status=RESPONDING&deadlineTo=2027-01-03"],
  ["Quels AO finissent bientôt et on n'a rien décidé ?", "tenders tab=NEW&deadlineTo=2027-01-05"],
  ["Quoi de neuf depuis hier en photovoltaïque et bornes dans le 13 ?", "tenders publishedWithinDays=1&activity=IRVE,PHOTOVOLTAIC&department=13"],
  ["Qu'est-ce qu'il manque pour répondre à Eyragues ?", "progress q=eyrague"],
  ["Qu'est-ce qu'il manque pour nos réponses en cours ?", "progress"],
  ["où en est Eyragues", "progress q=eyrague"],
  ["où en est le chiffrage d'Eyragues", "estimates q=eyrague"],
  ["Quels chiffrages ne sont pas finis ?", "unfinished"],
  ["Quels AO en préparation n'ont pas encore de chiffrage ?", "unestimated"],
  ["À combien on a déjà vendu une prise RJ45 ?", "prices q=prise rj45"],
  ["On a déjà eu affaire à la mairie de Miramas ?", "history q=miramas"],
  ["Est-ce que nos attestations et habilitations sont à jour ?", "expiries"],
  ["Vauvenargues", "search q=vauvenargue"],
  ["bonjour", "empty"],
];

for (const [question, expected] of CASES) {
  test(question, () => assert.equal(ask(question), expected));
}

test("answers how-to questions with the right page", () => {
  const page = (text: string) => understand(text, TODAY).help?.href;
  assert.equal(page("où je change mon mot de passe ?"), "/settings/account");
  assert.equal(page("comment ajouter un utilisateur"), "/settings/users");
  assert.equal(page("comment déposer un DCE"), "/tenders");
  assert.equal(page("où sont les AO dans le 13"), undefined);
});

test("« et » completes the question before", () => {
  const first = understand("AO photovoltaïques dans le 13", TODAY);
  const next = understand("et dans le 83 ?", TODAY, first);
  assert.equal(searchParams(next).toString(), "activity=PHOTOVOLTAIC&department=83");
});
