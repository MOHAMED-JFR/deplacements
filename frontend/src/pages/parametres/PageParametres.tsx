import { useAuth } from '../../auth';
import SectionBareme from './SectionBareme';
import SectionComptes from './SectionComptes';
import SectionCredits from './SectionCredits';

export default function PageParametres() {
  const { peut } = useAuth();
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Paramètres système & contrôle des permissions</h1>
        <p className="mt-1 text-sm text-slate-500">
          Crédits annuels, barème légal des indemnités et comptes utilisateurs. Chaque modification est enregistrée dans le journal d’audit.
        </p>
      </section>
      {peut('credits.gerer') && <SectionCredits />}
      {peut('baremes.modifier') && <SectionBareme />}
      {peut('utilisateurs.gerer') && <SectionComptes />}
    </div>
  );
}
