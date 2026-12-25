# Cour des comptes — Indemnités de déplacement

Application intranet de gestion des ordres de mission et des indemnités de déplacement (intérieur et étranger).

## Technologies

| Partie | Outil |
|---|---|
| Écrans | React 19 + TypeScript + Vite + Tailwind CSS (`frontend/`) |
| Serveur | NestJS 12 + TypeScript (`backend/`) |
| Base de données | MySQL 8.4 via Prisma 7 (`backend/prisma/schema.prisma`) |
| Tests | Vitest (`backend/src/**/*.spec.ts`) |

## Démarrer en développement

Prérequis : Node.js 22 ou plus, MySQL démarré (Laragon → *Start All*).

```bash
npm install                 # une seule fois, depuis la racine
cp backend/.env.example backend/.env   # puis remplir les valeurs
npm run db:migrate          # crée la base si besoin, les tables, puis le client Prisma (backend/src/generated)
npm run db:seed             # grades, barème, juridictions, rôles, compte admin.national
npm run dev                 # serveur (port 3000) + écrans (http://localhost:5173)
```

## Commandes utiles

| Commande | Rôle |
|---|---|
| `npm test` | Tests du calcul (taux, jours, montants) |
| `npm run test:api` | Tests de l'API complète sur la base `indemnites_test` (droits, cycle des ordres, numérotation) |
| `npm run db:demo` | Développement uniquement : 60 agents fictifs + compte `responsable.casa` |
| `npm run db:generate` | Régénère le client Prisma seul (déjà fait par `db:migrate`) |
| `npm run build` | Compile le tout pour la production |
| `npm start` | Lance la version compilée (sert aussi les écrans) |
| `cd backend && node ../node_modules/prisma/build/index.js migrate dev --name <nom>` | Après une modification du schéma de la base |
| `cd backend && node ../node_modules/prisma/build/index.js studio` | Explorer la base dans le navigateur |

## Où se trouve quoi

- **Règles des 3 taux** : `backend/src/indemnites/regles-taux.ts`
- **Calcul des taux / jours** : `backend/src/indemnites/calculateur-taux.ts`
- **Calcul d'un ordre complet (plusieurs étapes, plafond 3 taux/jour)** : `backend/src/indemnites/calcul-ordre.ts`
- **Ordres de mission (numérotation, visa, règlement, suppression)** : `backend/src/ordres/`
- **Connexion, droits** : `backend/src/auth/` — sessions stockées en base via Prisma : `backend/src/session.ts`
- **Situation et export Excel** : `backend/src/situation/`
- **Documents imprimables (OM, état des sommes dues)** : `frontend/src/pages/ordres/impression/`
- **PDF** : `backend/src/pdf/` — le serveur ouvre la page A4 avec Chrome (ou Edge) sans écran, avec la session de l'utilisateur, et renvoie le PDF (affiché dans le lecteur PDF du navigateur)
- **Données de départ (barème, grades, juridictions)** : `backend/prisma/seed.ts`

## Logo officiel

Fichiers dans `frontend/public/`, tirés du logo publié sur courdescomptes.ma (`logo-fr-1.png`, 3454 × 886) :

- `sceau-cdc.png` (256 × 256) : sceau seul, pour l'en-tête, la page de connexion et les documents imprimés ;
- `favicon.png` (64 × 64) : icône de l'onglet ;
- `logo-cdc.png` (1200 px) : logo complet (sceau + « Royaume du Maroc / Cour des comptes »), réservé aux futurs modèles officiels.

À remplacer par les fichiers fournis par le service de communication de la Cour s'ils existent (mêmes noms).

## Règles importantes

- Toutes les routes du serveur exigent une connexion, sauf celles marquées `@Public()`.
- Session : fin après `SESSION_DUREE_MINUTES` (60) sans activité. Souris, clavier, défilement et actions relancent la durée (`frontend/src/composants/SurveillanceSession.tsx`), avec un avertissement 2 minutes avant la fin ; un appel automatique par minuterie doit utiliser `api.getArrierePlan` pour ne pas la prolonger.
- Une action protégée se déclare avec `@Permission('ordres.viser')`.
- Le rôle `responsable` peut être limité à une juridiction (« Aucune » = toutes) et à des chambres / sections / groupes désignés par leur nom : « Première Chambre » couvre la Première Chambre de chaque juridiction de son périmètre (aucune cochée = pas de limite). Règles dans `backend/src/commun/perimetre.ts` ; un ordre garde la chambre de l'agent au moment de la mission.
- Cycle d'un ordre : brouillon → enregistré (verrouillé, numéroté) → visé → réglé (par le régisseur).
- Pour corriger un ordre enregistré : suppression avec motif, puis nouvel ordre. Un ordre réglé ne peut être supprimé que par l'administrateur national, qui confirme avec son mot de passe.
- Deux numéros : affichage `42/2026-CRC-CASA` (repart à 1 par juridiction et par année) et traçabilité `OM-2026-000123` (unique).
- Viser ou régler en lot (liste des ordres) : 100 ordres au maximum, traités un par un avec les mêmes contrôles et une ligne de journal chacun ; un ordre refusé n'empêche pas les autres.
- Un agent ne peut pas avoir deux ordres enregistrés qui se chevauchent (anti double paiement).
- Date de l'ordre de mission : le jour du premier départ ou avant.
- « Fait à … » de l'ordre de mission : ville du compte qui crée l'ordre (agent lié au compte, sinon juridiction du compte, sinon siège), copiée dans l'ordre.
- Crédits annuels (`backend/src/credits/`) : un crédit intérieur et un crédit étranger par année, pour toute la Cour. L'année est celle de la date de l'ordre. L'enregistrement est refusé au-delà du disponible (crédit − engagé − réglé) ; un brouillon ne consomme rien, une suppression libère le montant.
- Sans exercice ouvert, rien n'est limité ; à partir du premier exercice ouvert, chaque année doit avoir ses crédits. Clôture : plus aucun nouvel ordre à cette année, solde non reporté. La clôture, la réouverture et la modification d'un crédit demandent le mot de passe de l'administrateur. **À décider avec la Cour :** les ordres non réglés à la clôture (aujourd'hui : circuit inchangé).
- Les dates/heures sont des heures marocaines « murales », saisies au pas de 15 minutes.

## Dépendances : alertes connues et acceptées

`npm audit --omit=dev` signale 11 alertes (décembre 2026), toutes dans `exceljs` (lecture de fichiers zip, `uuid` avec tampon : non utilisés ici) ou dans les outils de Prisma (configuration, pas les requêtes). Leur seule « correction » est un retour à une version majeure plus ancienne : à refuser. Relancer l'audit chaque mois et appliquer les mises à jour simples après les tests.

## Production

```bash
npm ci                      # dépendances exactes du package-lock.json
npm run db:migrate          # tables + client Prisma (à chaque mise à jour)
npm run db:seed             # première installation seulement
npm run build               # frontend/dist + backend/dist
npm start                   # http://127.0.0.1:3000 (écrans + API)
```

Avec npm 12, les avertissements « install-scripts … blocked » à l'installation sont normaux : argon2 fournit son module compilé, et le client Prisma est produit par `db:migrate`.

### Checklist

- `NODE_ENV=production`, `SESSION_SECRET` long et aléatoire, compte MySQL dédié (pas `root`).
- Servir en HTTPS derrière Nginx ou IIS (le serveur écoute seulement sur 127.0.0.1).
- Sauvegarde quotidienne de la base MySQL, avec un test de restauration régulier.
- **Google Chrome installé sur le serveur** pour les PDF (Edge en secours ; sur certains postes Edge ne démarre pas en mode sans écran). Chemin forcé possible avec `NAVIGATEUR_PDF`.
