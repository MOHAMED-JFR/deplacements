import { ArrowLeft, FileQuestion, ShieldX, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';

function PageMessage({ icone: Icone, classe, titre, texte }: { icone: LucideIcon; classe: string; titre: string; texte: string }) {
  return (
    <section className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
      <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${classe}`}><Icone className="h-7 w-7" /></span>
      <h1 className="mt-4 text-xl font-bold text-slate-900">{titre}</h1>
      <p className="mt-2 text-sm text-slate-600">{texte}</p>
      <Link to="/" replace className="mt-6 inline-flex items-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800">
        <ArrowLeft className="h-4 w-4" /> Retour à l’accueil
      </Link>
    </section>
  );
}

/** Page existante, mais hors des droits du compte (le serveur refuse aussi les données) */
export const AccesRefuse = () => (
  <PageMessage icone={ShieldX} classe="bg-red-50 text-red-600" titre="Accès refusé"
    texte="Votre compte n’a pas le droit d’ouvrir cette page. Si vous en avez besoin pour votre travail, contactez l’administrateur." />
);

/** Adresse inconnue */
export const PageIntrouvable = () => (
  <PageMessage icone={FileQuestion} classe="bg-amber-50 text-amber-700" titre="Page introuvable"
    texte="Cette adresse n’existe pas ou a changé. Vérifiez-la, ou repartez de l’accueil." />
);
