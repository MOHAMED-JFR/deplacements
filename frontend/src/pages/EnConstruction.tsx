import { Construction } from 'lucide-react';

export default function EnConstruction({ titre }: { titre: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <Construction className="mx-auto mb-3 h-10 w-10 text-or-500" />
      <h1 className="text-xl font-bold text-slate-900">{titre}</h1>
      <p className="mt-2 text-sm text-slate-500">Cet écran sera développé dans une prochaine étape.</p>
    </section>
  );
}
