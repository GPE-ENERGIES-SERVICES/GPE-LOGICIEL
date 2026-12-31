import Link from "next/link";

export default function NotFound() {
  return (
    <section className="card page-error">
      <h1>Cette page n&apos;existe pas</h1>
      <p>L&apos;adresse est peut-être incomplète, ou la page a changé de place.</p>
      <div className="page-error-actions">
        <Link href="/" className="button primary">
          Tableau de bord
        </Link>
      </div>
    </section>
  );
}
