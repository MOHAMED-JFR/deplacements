import {
  Activity,
  FileStack,
  FileText,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth';
import { totalEnAttente, useEnAttente } from '../pages/ordres/enAttente';
import BoiteConfirmation from './BoiteConfirmation';
import Fenetre from './Fenetre';
import FormulaireMotDePasse from './FormulaireMotDePasse';
import { useNotifier } from './Notifications';

interface Lien {
  vers: string;
  libelle: string;
  icone: LucideIcon;
  permission: string;
}

const LIENS: Lien[] = [
  { vers: '/', libelle: 'Ordres de mission', icone: FileStack, permission: 'ordres.voir' },
  { vers: '/fonctionnaires', libelle: 'Fonctionnaires & Magistrats', icone: UserRound, permission: 'fonctionnaires.voir' },
  { vers: '/situation', libelle: 'Situation des déplacements', icone: FileText, permission: 'situation.voir' },
  { vers: '/parametres', libelle: 'Paramètres & Permissions', icone: ShieldCheck, permission: 'utilisateurs.gerer' },
  { vers: '/journal', libelle: 'Journal d’audit', icone: Activity, permission: 'journal.voir' },
];

const LIBELLE_ROLE = {
  admin: 'Administrateur',
  responsable_admin: 'Responsable admin',
  responsable: 'Responsable',
} as const;

export default function Gabarit() {
  const { utilisateur, peut, deconnexion } = useAuth();
  const [menuOuvert, setMenuOuvert] = useState(false);
  const [confirmerSortie, setConfirmerSortie] = useState(false);
  const [motDePasse, setMotDePasse] = useState(false);
  const notifier = useNotifier();
  const liens = LIENS.filter((l) => peut(l.permission));
  // Pastille du menu : ordres qui attendent une action de l'utilisateur
  const aTraiter = totalEnAttente(useEnAttente().data);
  const pastille = (l: Lien) =>
    l.vers === '/' && aTraiter > 0 ? (
      <span className="rounded-full bg-or-500 px-1.5 text-xs font-bold text-slate-900" title={`${aTraiter} ordre(s) à traiter`}>
        {aTraiter}<span className="sr-only"> ordre(s) à traiter</span>
      </span>
    ) : null;

  const classeLien = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition ${
      isActive ? 'border-or-500 text-or-400' : 'border-transparent text-cdc-50 hover:text-white'
    }`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print bg-cdc-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <img src="/sceau-cdc.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold leading-tight">Cour des comptes</p>
            <p className="truncate text-xs text-cdc-100">Indemnités de déplacement</p>
          </div>
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium">{utilisateur?.nomComplet}</p>
            <p className="text-xs text-or-400">{utilisateur && LIBELLE_ROLE[utilisateur.role]}</p>
          </div>
          <button
            type="button"
            onClick={() => setMotDePasse(true)}
            title="Changer mon mot de passe"
            className="hidden items-center gap-1 rounded-lg px-3 py-2 text-sm text-cdc-50 hover:bg-cdc-800 sm:flex"
          >
            <KeyRound className="h-4 w-4" /> <span className="hidden lg:inline">Mot de passe</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmerSortie(true)}
            className="hidden items-center gap-1 rounded-lg px-3 py-2 text-sm text-cdc-50 hover:bg-cdc-800 sm:flex"
          >
            <LogOut className="h-4 w-4" /> Déconnexion
          </button>
          <button
            type="button"
            className="rounded-lg p-2 hover:bg-cdc-800 md:hidden"
            onClick={() => setMenuOuvert((o) => !o)}
            aria-label="Menu"
            aria-expanded={menuOuvert}
          >
            {menuOuvert ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Navigation : onglets sur ordinateur, menu déroulant sur mobile */}
        <nav className="border-t border-cdc-800 bg-cdc-800">
          <div className="mx-auto hidden max-w-7xl overflow-x-auto px-2 [scrollbar-width:none] md:flex">
            {liens.map((l) => (
              <NavLink key={l.vers} to={l.vers} end={l.vers === '/'} className={classeLien}>
                <l.icone className="h-4 w-4" /> {l.libelle} {pastille(l)}
              </NavLink>
            ))}
          </div>
          {menuOuvert && (
            <div className="flex flex-col px-2 pb-2 md:hidden">
              {liens.map((l) => (
                <NavLink
                  key={l.vers}
                  to={l.vers}
                  end={l.vers === '/'}
                  className={classeLien}
                  onClick={() => setMenuOuvert(false)}
                >
                  <l.icone className="h-4 w-4" /> {l.libelle} {pastille(l)}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMenuOuvert(false);
                  setMotDePasse(true);
                }}
                className="flex items-center gap-2 px-3 py-3 text-sm text-cdc-50"
              >
                <KeyRound className="h-4 w-4" /> Changer mon mot de passe
              </button>
              <button
                type="button"
                onClick={() => setConfirmerSortie(true)}
                className="flex items-center gap-2 px-3 py-3 text-sm text-cdc-50"
              >
                <LogOut className="h-4 w-4" /> Déconnexion ({utilisateur?.identifiant})
              </button>
            </div>
          )}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 print:max-w-none print:p-0">
        <Outlet />
      </main>

      <BoiteConfirmation
        ouvert={confirmerSortie}
        titre="Se déconnecter ?"
        message="Vous devrez saisir à nouveau votre identifiant et votre mot de passe."
        libelleConfirmer="Se déconnecter"
        onConfirmer={async () => {
          await deconnexion();
          setConfirmerSortie(false);
        }}
        onAnnuler={() => setConfirmerSortie(false)}
      />

      {motDePasse && (
        <Fenetre titre="Changer mon mot de passe" onFermer={() => setMotDePasse(false)}>
          <FormulaireMotDePasse
            onAnnuler={() => setMotDePasse(false)}
            onTermine={() => {
              setMotDePasse(false);
              notifier('succes', 'Mot de passe changé. Vos autres sessions ont été fermées.');
            }}
          />
        </Fenetre>
      )}
    </div>
  );
}
