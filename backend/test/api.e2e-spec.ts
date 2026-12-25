import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configurerApp } from '../src/configurer-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/**
 * Tests de bout en bout de l'API, avec la même configuration de sécurité que le vrai serveur.
 * Rien n'est effacé : chaque lancement crée ses propres juridictions, agents et comptes
 * avec un suffixe unique (les numéros d'ordre repartent donc à 1 à chaque lancement).
 *
 * Comptes créés :
 *  - resp.admin : responsable_admin (crée, vise, mais ne règle pas)
 *  - regisseur  : responsable_admin + droit "ordres.regler" accordé individuellement
 *  - resp.casa  : responsable limité à la juridiction de test A (lecture seule)
 */

const MDP = 'Mot-De-Passe-Test-1';
const H = { 'X-Requested-With': 'cdc' };
const RUN = Date.now().toString(36).slice(-6).toUpperCase();
const CODE_A = `TA-${RUN}`;
const CODE_B = `TB-${RUN}`;

let app: NestExpressApplication;
let fermer: () => Promise<void>;
let prisma: PrismaService;
const ids = { a: 0, b: 0, agentA: 0, autreA: 0, agentB: 0 };
const sessions = {} as Record<'admin' | 'respAdmin' | 'regisseur' | 'respA', ReturnType<typeof request.agent>>;

async function connecter(identifiant: string, motDePasse = MDP) {
  const agent = request.agent(app.getHttpServer());
  await agent.post('/api/auth/connexion').set(H).send({ identifiant, motDePasse }).expect(200);
  return agent;
}

function ordre(fonctionnaireId: number, etapes: { departLe: string; retourLe: string; montantAnnexes?: string }[]) {
  return {
    fonctionnaireId,
    dateOrdre: '2026-04-10',
    zone: 'interieur',
    objet: 'Mission de contrôle sur place',
    modeReglement: 'virement',
    etapes: etapes.map((e) => ({
      lieuDepart: 'Casablanca',
      destination: 'Tanger',
      moyenTransport: 'voiture_service',
      montantAnnexes: '0',
      ...e,
    })),
  };
}

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  ({ fermer } = configurerApp(app));
  await app.init();
  prisma = app.get(PrismaService);

  // Juridictions propres à ce lancement
  ids.a = (await prisma.juridiction.create({ data: { code: CODE_A, nom: `Test A ${RUN}`, ville: 'Casablanca', type: 'crc' } })).id;
  ids.b = (await prisma.juridiction.create({ data: { code: CODE_B, nom: `Test B ${RUN}`, ville: 'Rabat', type: 'siege' } })).id;

  const echelle10 = (await prisma.grade.findUniqueOrThrow({ where: { code: 'ECHELLE_10' } })).id;
  const base = parseInt(RUN, 36) % 900_000;
  const nouvelAgent = async (n: number, juridictionId: number) => {
    const ppr = String(9_000_000 + ((base * 3 + n) % 999_999));
    return (await prisma.fonctionnaire.create({
      data: { ppr, cin: `T${ppr}`, nom: 'TEST', prenom: `Agent ${n}`, gradeId: echelle10, juridictionId },
    })).id;
  };
  ids.agentA = await nouvelAgent(0, ids.a);
  ids.autreA = await nouvelAgent(1, ids.a);
  ids.agentB = await nouvelAgent(2, ids.b);

  // Comptes propres à ce lancement
  const hash = await argon2.hash(MDP, { type: argon2.argon2id });
  const role = (code: 'responsable_admin' | 'responsable') => prisma.role.findUniqueOrThrow({ where: { code } });
  const respAdmin = await role('responsable_admin');
  await prisma.utilisateur.create({ data: { identifiant: `resp.admin.${RUN}`, nomComplet: 'Resp Admin', motDePasse: hash, roleId: respAdmin.id } });
  await prisma.utilisateur.create({
    data: { identifiant: `resp.a.${RUN}`, nomComplet: 'Resp A', motDePasse: hash, roleId: (await role('responsable')).id, juridictionId: ids.a },
  });
  const regisseur = await prisma.utilisateur.create({
    data: { identifiant: `regisseur.${RUN}`, nomComplet: 'Régisseur', motDePasse: hash, roleId: respAdmin.id },
  });
  const regler = await prisma.permission.findUniqueOrThrow({ where: { code: 'ordres.regler' } });
  await prisma.utilisateurPermission.create({ data: { utilisateurId: regisseur.id, permissionId: regler.id } });

  // Une connexion par compte (la connexion est limitée à 10 essais / minute)
  sessions.admin = await connecter('admin.national', 'Admin-Test-2026');
  sessions.respAdmin = await connecter(`resp.admin.${RUN}`);
  sessions.regisseur = await connecter(`regisseur.${RUN}`);
  sessions.respA = await connecter(`resp.a.${RUN}`);
});

afterAll(async () => {
  await app?.close();
  await fermer?.();
});

describe('Sécurité générale', () => {
  it('refuse l’accès sans connexion', async () => {
    await request(app.getHttpServer()).get('/api/ordres-mission').expect(401);
    await request(app.getHttpServer()).get('/api/fonctionnaires').expect(401);
  });

  it('refuse une modification sans l’en-tête anti-CSRF', async () => {
    await sessions.admin.post('/api/ordres-mission').send(ordre(ids.agentA, [])).expect(403);
  });

  it('ne révèle pas si un identifiant existe', async () => {
    const a = await request(app.getHttpServer()).post('/api/auth/connexion').set(H).send({ identifiant: `inconnu.${RUN}`, motDePasse: 'x' });
    const b = await request(app.getHttpServer()).post('/api/auth/connexion').set(H).send({ identifiant: `resp.a.${RUN}`, motDePasse: 'faux' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('blocage : mêmes avertissements et même blocage pour un compte existant ou inconnu, puis déblocage par l’administrateur', async () => {
    const existant = `resp.a.${RUN}`;
    const compte = await prisma.utilisateur.update({ where: { identifiant: existant }, data: { tentativesEchouees: 0, bloqueJusqua: null } });
    const essai = async (identifiant: string, motDePasse = 'mauvais-mot') =>
      (await request(app.getHttpServer()).post('/api/auth/connexion').set(H).send({ identifiant, motDePasse }).expect(401)).body.message as string;

    const messagesInconnu: string[] = [];
    const messagesExistant: string[] = [];
    for (let i = 0; i < 5; i++) {
      messagesInconnu.push(await essai(`personne.${RUN}`));
      messagesExistant.push(await essai(existant));
    }
    expect(messagesExistant).toEqual(messagesInconnu);
    expect(messagesInconnu[1]).toBe('Identifiant ou mot de passe incorrect.');
    expect(messagesInconnu[2]).toContain('encore 2 essais');
    expect(messagesInconnu[3]).toContain('encore 1 essai');
    expect(messagesInconnu[4]).toContain('connexion bloquée pendant encore 15 minutes');

    // Bloqué : même le bon mot de passe est refusé, avec le même message que pour l'identifiant inconnu
    expect(await essai(existant, MDP)).toBe(await essai(`personne.${RUN}`));

    // Déblocage : réservé à l'administrateur, inscrit au journal ; la personne se reconnecte aussitôt
    await sessions.respAdmin.post(`/api/parametres/comptes/${compte.id}/deblocage`).set(H).expect(403);
    const r = await sessions.admin.post(`/api/parametres/comptes/${compte.id}/deblocage`).set(H).expect(200);
    expect(r.body.bloqueJusqua).toBeNull();
    await connecter(existant);
    const trace = await prisma.journalAudit.findFirst({ where: { action: 'compte.debloquer', entiteId: compte.id } });
    expect(trace).not.toBeNull();
  });

  it('session : l’activité relance la durée, une requête automatique ne la prolonge pas, fin après inactivité', async () => {
    const compte = await prisma.utilisateur.findUniqueOrThrow({ where: { identifiant: `regisseur.${RUN}` } });
    const s = await connecter(compte.identifiant);
    const lignes = () => prisma.sessionHttp.findMany({ where: { data: { contains: `"utilisateurId":${compte.id},` } }, orderBy: { expires: 'desc' } });
    // La session de ce test : la seule dont on raccourcit la fin (l'autre appartient à « sessions.regisseur »)
    const avant = new Set((await lignes()).map((l) => l.sessionId));
    const autres = await connecter(compte.identifiant);
    const sessionId = (await lignes()).find((l) => !avant.has(l.sessionId))!.sessionId;
    await s.post('/api/auth/deconnexion').set(H).expect(204);
    const maintenant = () => Math.floor(Date.now() / 1000);
    const fin = async () => (await prisma.sessionHttp.findUniqueOrThrow({ where: { sessionId } })).expires;
    const fixer = (secondes: number) => prisma.sessionHttp.update({ where: { sessionId }, data: { expires: maintenant() + secondes } });

    await fixer(120);
    const auto = await autres.get('/api/ordres-mission/en-attente').set('X-Arriere-Plan', '1').expect(200);
    expect(auto.headers['set-cookie']).toBeUndefined();
    expect(await fin()).toBeLessThanOrEqual(maintenant() + 120);

    // Temps restant réel, sans le prolonger
    const { restant, duree } = (await autres.get('/api/auth/session').set('X-Arriere-Plan', '1').expect(200)).body;
    expect(duree).toBe(3600);
    expect(restant).toBeGreaterThan(100);
    expect(restant).toBeLessThanOrEqual(120);
    expect(await fin()).toBeLessThanOrEqual(maintenant() + 120);

    const action = await autres.get('/api/auth/moi').expect(200);
    expect(action.headers['set-cookie']).toBeDefined();
    expect(await fin()).toBeGreaterThan(maintenant() + 3500); // de nouveau 60 minutes

    expect((await autres.get('/api/auth/session').set('X-Arriere-Plan', '1').expect(200)).body.restant).toBeGreaterThan(3500);

    await fixer(-1);
    await autres.get('/api/ordres-mission/en-attente').set('X-Arriere-Plan', '1').expect(401);
    await autres.get('/api/auth/moi').expect(401);
  });

  it('cache la technologie du serveur', async () => {
    const r = await request(app.getHttpServer()).get('/api/sante').expect(200);
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['content-security-policy']).toBeDefined();
  });
});

describe('Ordres de mission : cycle complet', () => {
  let uid = '';

  it('calcule en direct sans rien enregistrer', async () => {
    const avant = await prisma.ordreMission.count();
    const r = await sessions.admin
      .post('/api/ordres-mission/simulation')
      .set(H)
      .send({ fonctionnaireId: ids.agentA, zone: 'interieur', etapes: [{ departLe: '2026-04-11T05:00', retourLe: '2026-04-11T21:00', montantAnnexes: '50' }] })
      .expect(200);
    expect(r.body.nbTaux).toBe(3);
    expect(r.body.totalNet).toBe('230.00'); // 3 taux × 60 DH + 50 DH de frais
    expect(await prisma.ordreMission.count()).toBe(avant);
  });

  it('crée un brouillon sans numéro, modifiable', async () => {
    const r = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-04-11T09:00', retourLe: '2026-04-11T14:00' }])).expect(201);
    expect(r.body.statut).toBe('brouillon');
    expect(r.body.numero).toBeNull();
    expect(r.body.totalNet).toBe('60.00');
    uid = r.body.uid;

    const m = await sessions.respAdmin.put(`/api/ordres-mission/${uid}`).set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-04-11T05:00', retourLe: '2026-04-11T21:00' }])).expect(200);
    expect(m.body.totalNet).toBe('180.00');
  });

  it('enregistre : verrouille et attribue les deux numéros', async () => {
    const r = await sessions.respAdmin.post(`/api/ordres-mission/${uid}/enregistrer`).set(H).expect(200);
    expect(r.body.statut).toBe('enregistre');
    expect(r.body.numero).toBe(`1/2026-${CODE_A}`);
    expect(r.body.numeroTracabilite).toMatch(/^OM-2026-\d{6}$/);
  });

  it('date de l’ordre : le jour du premier départ ou avant', async () => {
    const corps = (dateOrdre: string) => ({
      ...ordre(ids.agentA, [{ departLe: '2023-05-10T05:00', retourLe: '2023-05-11T21:00' }, { departLe: '2023-05-15T05:00', retourLe: '2023-05-15T21:00' }]), dateOrdre,
    });
    for (const chemin of ['', '/enregistrer']) {
      const r = await sessions.respAdmin.post(`/api/ordres-mission${chemin}`).set(H).send(corps('2023-05-11')).expect(400);
      expect(r.body.message).toContain('le premier départ est le 10/05/2023');
    }
    const b = (await sessions.respAdmin.post('/api/ordres-mission').set(H).send(corps('2023-05-10')).expect(201)).body; // le jour même
    await sessions.respAdmin.put(`/api/ordres-mission/${b.uid}`).set(H).send(corps('2023-05-12')).expect(400);
    // Ancien brouillon hors règle : refusé à l'enregistrement
    await prisma.ordreMission.update({ where: { uid: b.uid }, data: { dateOrdre: new Date('2023-05-12T00:00:00Z') } });
    await sessions.respAdmin.post(`/api/ordres-mission/${b.uid}/enregistrer`).set(H).expect(400);
    await sessions.respAdmin.put(`/api/ordres-mission/${b.uid}`).set(H).send(corps('2023-05-01')).expect(200); // avant
    await sessions.respAdmin.delete(`/api/ordres-mission/${b.uid}`).set(H).send({ motif: 'Nettoyage du test' }).expect(204);
  });

  it('« Fait à » : ville du compte qui crée l’ordre, jamais celle de l’agent en mission, et figée dans l’ordre', async () => {
    const compte = { identifiant: `resp.admin.${RUN}` };
    const creer = async (agent: number, jour: string) => (await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send({ ...ordre(agent, [{ departLe: `2024-03-${jour}T05:00`, retourLe: `2024-03-${jour}T21:00` }]), dateOrdre: '2024-03-01' }).expect(201)).body;

    // Compte ouvert à toutes les juridictions, sans agent lié : le siège (Rabat), même pour un agent de Casablanca
    expect((await creer(ids.agentA, '04')).lieuEmission).toBe('Rabat');
    // Sans agent lié : ville de la juridiction du compte (A, Casablanca), même pour un agent de Rabat
    await prisma.utilisateur.update({ where: compte, data: { juridictionId: ids.a } });
    const parJuridiction = await creer(ids.agentB, '05');
    expect(parJuridiction.lieuEmission).toBe('Casablanca');
    // Avec un agent lié : la ville de cet agent (résidence, sinon ville de sa juridiction)
    await prisma.utilisateur.update({ where: compte, data: { fonctionnaireId: ids.agentB } });
    expect((await creer(ids.agentA, '06')).lieuEmission).toBe('Rabat');
    await prisma.fonctionnaire.update({ where: { id: ids.agentB }, data: { residence: 'Fès' } });
    expect((await creer(ids.agentA, '07')).lieuEmission).toBe('Fès');
    // Un ordre déjà créé garde sa ville
    expect((await sessions.admin.get(`/api/ordres-mission/${parJuridiction.uid}`).expect(200)).body.lieuEmission).toBe('Casablanca');

    await prisma.fonctionnaire.update({ where: { id: ids.agentB }, data: { residence: null } });
    await prisma.utilisateur.update({ where: compte, data: { juridictionId: null, fonctionnaireId: null } });
  });

  it('refuse toute modification après enregistrement', async () => {
    await sessions.respAdmin.put(`/api/ordres-mission/${uid}`).set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-04-11T05:00', retourLe: '2026-04-11T22:00' }])).expect(409);
  });

  it('refuse un second ordre qui chevauche le premier (double paiement)', async () => {
    const r = await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-04-11T18:00', retourLe: '2026-04-12T10:00' }])).expect(409);
    expect(r.body.message).toContain(`1/2026-${CODE_A}`);
  });

  it('refuse aussi un brouillon sur la même période, et entre deux brouillons', async () => {
    // Même période qu'un ordre enregistré : refusé dès le brouillon
    await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-04-11T05:00', retourLe: '2026-04-11T21:00' }])).expect(409);

    // Deux brouillons qui se chevauchent
    const b1 = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-06-03T05:00', retourLe: '2026-06-04T21:00' }])).expect(201);
    const b2 = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-06-04T08:00', retourLe: '2026-06-04T18:00' }])).expect(409);
    expect(b2.body.message).toContain('brouillon');

    // Juste après la fin du premier : accepté ; le modifier pour qu'il chevauche : refusé
    const b3 = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-06-05T05:00', retourLe: '2026-06-05T21:00' }])).expect(201);
    await sessions.respAdmin.put(`/api/ordres-mission/${b3.body.uid}`).set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-06-04T20:00', retourLe: '2026-06-05T21:00' }])).expect(409);

    // Le même jour pour un autre agent : accepté
    const autre = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.autreA, [{ departLe: '2026-06-03T05:00', retourLe: '2026-06-04T21:00' }])).expect(201);

    for (const uid of [b1.body.uid, b3.body.uid, autre.body.uid]) {
      await sessions.respAdmin.delete(`/api/ordres-mission/${uid}`).set(H).send({ motif: 'Nettoyage du test' }).expect(204);
    }
  });

  it('numérote par juridiction (chaque juridiction repart à 1)', async () => {
    const a2 = await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send(ordre(ids.autreA, [{ departLe: '2026-04-11T05:00', retourLe: '2026-04-11T21:00' }])).expect(201);
    const b1 = await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send(ordre(ids.agentB, [{ departLe: '2026-04-11T05:00', retourLe: '2026-04-11T21:00' }])).expect(201);
    expect(a2.body.numero).toBe(`2/2026-${CODE_A}`);
    expect(b1.body.numero).toBe(`1/2026-${CODE_B}`);
    expect(a2.body.numeroTracabilite).not.toBe(b1.body.numeroTracabilite);
  });

  it('en attente : compte ce que chacun doit traiter, selon ses droits', async () => {
    const attente = async (s: typeof sessions.admin) => (await s.get('/api/ordres-mission/en-attente').expect(200)).body;

    // Responsable de CRC (consultation seule) : aucune action à lui signaler
    expect(await attente(sessions.respA)).toEqual({ brouillons: null, aViser: null, aRegler: null });
    // Le responsable admin vise mais ne règle pas ; le régisseur règle
    const avant = await attente(sessions.respAdmin);
    expect(avant.aRegler).toBeNull();
    const regisseurAvant = await attente(sessions.regisseur);

    const o = await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send(ordre(ids.agentB, [{ departLe: '2026-07-20T05:00', retourLe: '2026-07-20T21:00' }])).expect(201);
    expect((await attente(sessions.respAdmin)).aViser).toBe(avant.aViser + 1);

    await sessions.respAdmin.post(`/api/ordres-mission/${o.body.uid}/viser`).set(H).expect(200);
    expect((await attente(sessions.respAdmin)).aViser).toBe(avant.aViser);
    expect((await attente(sessions.regisseur)).aRegler).toBe(regisseurAvant.aRegler + 1);

    await sessions.regisseur.post(`/api/ordres-mission/${o.body.uid}/regler`).set(H).expect(200);
    expect((await attente(sessions.regisseur)).aRegler).toBe(regisseurAvant.aRegler);
  });

  it('réglé seulement après visa, et seulement par le régisseur', async () => {
    await sessions.regisseur.post(`/api/ordres-mission/${uid}/regler`).set(H).expect(409); // pas encore visé
    await sessions.respAdmin.post(`/api/ordres-mission/${uid}/viser`).set(H).expect(200);
    await sessions.respAdmin.post(`/api/ordres-mission/${uid}/regler`).set(H).expect(403); // pas régisseur
    const r = await sessions.regisseur.post(`/api/ordres-mission/${uid}/regler`).set(H).expect(200);
    expect(r.body.statut).toBe('regle');
    await sessions.regisseur.post(`/api/ordres-mission/${uid}/regler`).set(H).expect(409); // déjà réglé
  });

  it('en lot : vise et règle plusieurs ordres ; un ordre refusé n’empêche pas les autres', async () => {
    const lot = (s: typeof sessions.admin, action: string, uids: unknown) => s.post(`/api/ordres-mission/lot/${action}`).set(H).send({ uids });
    const creer = async (agent: number, jour: string, chemin = '/enregistrer') => (await sessions.respAdmin.post(`/api/ordres-mission${chemin}`).set(H)
      .send({ ...ordre(agent, [{ departLe: `2024-05-${jour}T05:00`, retourLe: `2024-05-${jour}T21:00` }]), dateOrdre: '2024-05-01' }).expect(201)).body;
    const [a, b, c] = [await creer(ids.agentA, '06'), await creer(ids.autreA, '06'), await creer(ids.agentB, '06')];
    const brouillon = await creer(ids.agentA, '07', '');
    const inconnu = 'z'.repeat(26);
    const cles = (l: { uid: string }[]) => l.map((x) => x.uid);

    // Droits, comme pour une action individuelle
    await lot(sessions.respA, 'viser', [a.uid]).expect(403);
    await lot(sessions.respAdmin, 'regler', [a.uid]).expect(403);
    // Sélection vide, en double, trop longue ou mal formée
    for (const uids of [[], [a.uid, a.uid], Array.from({ length: 101 }, (_, i) => String(i).padStart(26, '0')), ['1'], 'x']) await lot(sessions.respAdmin, 'viser', uids).expect(400);

    // Entre-temps, quelqu'un a déjà visé c
    await sessions.regisseur.post(`/api/ordres-mission/${c.uid}/viser`).set(H).expect(200);
    const v = (await lot(sessions.respAdmin, 'viser', [a.uid, c.uid, brouillon.uid, inconnu, b.uid]).expect(200)).body;
    expect(cles(v.faits)).toEqual([a.uid, b.uid]);
    expect(cles(v.refuses)).toEqual([c.uid, brouillon.uid, inconnu]);
    expect(v.refuses[0]).toMatchObject({ numero: c.numero, raison: expect.stringContaining('doit d\'abord être enregistré') });
    expect(v.refuses[2]).toMatchObject({ numero: null, raison: 'Ordre de mission introuvable.' });
    expect((await prisma.ordreMission.findUniqueOrThrow({ where: { uid: brouillon.uid } })).statut).toBe('brouillon');

    const r = (await lot(sessions.regisseur, 'regler', [a.uid, b.uid, c.uid]).expect(200)).body;
    expect(r.refuses).toEqual([]);
    for (const o of [a, b, c]) {
      expect((await sessions.admin.get(`/api/ordres-mission/${o.uid}`).expect(200)).body.statut).toBe('regle');
      // Une ligne de journal par ordre et par action
      for (const action of ['om.viser', 'om.regler']) expect(await prisma.journalAudit.count({ where: { action, entiteId: o.id } })).toBe(1);
    }
  });

  it('en lot : un ordre hors du périmètre du compte est introuvable', async () => {
    const o = (await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send({ ...ordre(ids.agentB, [{ departLe: '2024-05-08T05:00', retourLe: '2024-05-08T21:00' }]), dateOrdre: '2024-05-01' }).expect(201)).body;
    // Responsable de la juridiction A à qui l'administrateur a donné le droit de viser
    const compte = await prisma.utilisateur.findUniqueOrThrow({ where: { identifiant: `resp.a.${RUN}` } });
    const viser = await prisma.permission.findUniqueOrThrow({ where: { code: 'ordres.viser' } });
    const droit = { utilisateurId: compte.id, permissionId: viser.id };
    await prisma.utilisateurPermission.create({ data: droit });
    const r = (await sessions.respA.post('/api/ordres-mission/lot/viser').set(H).send({ uids: [o.uid] }).expect(200)).body;
    expect(r).toEqual({ faits: [], refuses: [{ uid: o.uid, numero: null, raison: 'Ordre de mission introuvable.' }] });
    await prisma.utilisateurPermission.delete({ where: { utilisateurId_permissionId: droit } });
  });

  it('suppression d’un ordre réglé : administrateur national seulement, avec son mot de passe', async () => {
    const o = (await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send({ ...ordre(ids.agentA, [{ departLe: '2023-09-05T05:00', retourLe: '2023-09-05T21:00' }]), dateOrdre: '2023-09-01' }).expect(201)).body;
    const supprimer = (s: typeof sessions.admin, corps: object) => s.post(`/api/ordres-mission/${o.uid}/suppression-regle`).set(H).send(corps);
    const bon = { motif: 'Mission annulée après paiement', motDePasse: 'Admin-Test-2026' };

    await supprimer(sessions.admin, bon).expect(409); // pas encore réglé : suppression habituelle
    await sessions.regisseur.post(`/api/ordres-mission/${o.uid}/viser`).set(H).expect(200);
    await sessions.regisseur.post(`/api/ordres-mission/${o.uid}/regler`).set(H).expect(200);

    // Aucun autre compte, même avec son propre mot de passe ; l'administrateur ne peut pas éviter la vérification
    for (const s of [sessions.respAdmin, sessions.regisseur, sessions.respA]) await supprimer(s, { ...bon, motDePasse: MDP }).expect(403);
    await sessions.admin.delete(`/api/ordres-mission/${o.uid}`).set(H).send({ motif: bon.motif }).expect(403);
    await supprimer(sessions.admin, { motif: bon.motif }).expect(400);
    await supprimer(sessions.admin, { motDePasse: bon.motDePasse }).expect(400);
    const refus = await supprimer(sessions.admin, { ...bon, motDePasse: 'mauvais-mot' }).expect(400);
    expect(refus.body.message).toBe('Mot de passe incorrect.');
    await sessions.admin.get(`/api/ordres-mission/${o.uid}`).expect(200); // toujours là, session intacte

    await supprimer(sessions.admin, bon).expect(204);
    await sessions.admin.get(`/api/ordres-mission/${o.uid}`).expect(404);
    const traces = await prisma.journalAudit.findMany({ where: { entiteId: o.id, action: { in: ['om.suppression_refusee', 'om.supprimer_regle'] } }, orderBy: { id: 'asc' } });
    expect(traces.map((t) => t.action)).toEqual(['om.suppression_refusee', 'om.supprimer_regle']);
    expect(traces[1].details).toMatchObject({ numero: o.numero, statut: 'regle', motif: bon.motif });
    expect(JSON.stringify(traces)).not.toContain(bon.motDePasse); // le mot de passe n'est jamais écrit
  });

  it('suppression : motif obligatoire, interdite si réglé, tracée dans le journal', async () => {
    await sessions.respAdmin.delete(`/api/ordres-mission/${uid}`).set(H).send({ motif: 'Erreur de saisie' }).expect(403);

    const brouillon = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-05-02T05:00', retourLe: '2026-05-02T21:00' }])).expect(201);
    const u = brouillon.body.uid;
    await sessions.respAdmin.delete(`/api/ordres-mission/${u}`).set(H).send({}).expect(400);
    await sessions.respAdmin.delete(`/api/ordres-mission/${u}`).set(H).send({ motif: 'Erreur de saisie' }).expect(204);
    await sessions.respAdmin.get(`/api/ordres-mission/${u}`).expect(404);

    const trace = await prisma.journalAudit.findFirst({
      where: { action: 'om.supprimer', entiteId: brouillon.body.id },
    });
    expect(trace?.details).toMatchObject({ motif: 'Erreur de saisie' });
  });
});

describe('Impression des documents officiels', () => {
  it('refuse un brouillon, trace l’impression d’un ordre enregistré', async () => {
    const brouillon = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentB, [{ departLe: '2026-07-01T05:00', retourLe: '2026-07-01T21:00' }])).expect(201);
    await sessions.respAdmin.post(`/api/ordres-mission/${brouillon.body.uid}/impression`).set(H)
      .send({ document: 'ordre_mission' }).expect(409);

    const o = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.a, statut: 'regle', deletedAt: null } });
    await sessions.respAdmin.post(`/api/ordres-mission/${o.uid}/impression`).set(H).send({ document: 'inconnu' }).expect(400);
    await sessions.respAdmin.post(`/api/ordres-mission/${o.uid}/impression`).set(H)
      .send({ document: 'etat_sommes_dues' }).expect(204);

    const trace = await prisma.journalAudit.findFirst({ where: { action: 'om.imprimer', entiteId: o.id } });
    expect(trace?.details).toMatchObject({ document: 'etat_sommes_dues' });
  });

  it('fournit le montant en lettres pour l’état des sommes dues', async () => {
    const o = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.a, statut: 'regle', deletedAt: null } });
    const r = await sessions.respAdmin.get(`/api/ordres-mission/${o.uid}`).expect(200);
    expect(r.body.totalNetEnLettres).toBe('Cent quatre-vingts dirhams');
  });

  it('le responsable imprime sa juridiction, pas les autres', async () => {
    const a = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.a, statut: 'regle', deletedAt: null } });
    const b = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.b, statut: 'enregistre', deletedAt: null } });
    await sessions.respA.post(`/api/ordres-mission/${a.uid}/impression`).set(H).send({ document: 'ordre_mission' }).expect(204);
    await sessions.respA.post(`/api/ordres-mission/${b.uid}/impression`).set(H).send({ document: 'ordre_mission' }).expect(404);
  });
});

describe('Périmètre du rôle "responsable"', () => {
  it('ne voit que les ordres et agents de sa juridiction', async () => {
    const ordres = await sessions.respA.get('/api/ordres-mission').expect(200);
    expect(ordres.body.total).toBeGreaterThan(0);
    expect(ordres.body.elements.every((o: { juridiction: { code: string } }) => o.juridiction.code === CODE_A)).toBe(true);

    const agents = await sessions.respA.get('/api/fonctionnaires?taille=100').expect(200);
    expect(agents.body.total).toBe(2);
    expect(agents.body.elements.every((f: { juridiction: { code: string } }) => f.juridiction.code === CODE_A)).toBe(true);
  });

  it('reçoit "introuvable" pour un élément d’une autre juridiction', async () => {
    const autre = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.b } });
    await sessions.respA.get(`/api/ordres-mission/${autre.uid}`).expect(404);
    await sessions.respA.get(`/api/fonctionnaires/${ids.agentB}`).expect(404);
  });

  it('ne peut ni créer, ni viser, ni supprimer', async () => {
    const o = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.a, statut: 'enregistre' } });
    await sessions.respA.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentA, [{ departLe: '2026-06-01T05:00', retourLe: '2026-06-01T21:00' }])).expect(403);
    await sessions.respA.post(`/api/ordres-mission/${o.uid}/viser`).set(H).expect(403);
    await sessions.respA.delete(`/api/ordres-mission/${o.uid}`).set(H).send({ motif: 'test motif' }).expect(403);
    await sessions.respA.post('/api/fonctionnaires').set(H).send({}).expect(403);
  });
});

describe('Périmètre par chambre / section', () => {
  it('« Première Chambre » donne accès à la Première Chambre de chaque juridiction, même sans juridiction', async () => {
    // Même nom de chambre dans deux juridictions, et une autre chambre dans A (ordres de 2025 : les totaux 2026 restent intacts)
    const nom = `Première Chambre ${RUN}`;
    const ch1A = await prisma.service.create({ data: { juridictionId: ids.a, nom } });
    const ch2A = await prisma.service.create({ data: { juridictionId: ids.a, nom: `Deuxième Chambre ${RUN}` } });
    const ch1B = await prisma.service.create({ data: { juridictionId: ids.b, nom } });
    await prisma.fonctionnaire.update({ where: { id: ids.agentA }, data: { serviceId: ch1A.id } });
    await prisma.fonctionnaire.update({ where: { id: ids.autreA }, data: { serviceId: ch2A.id } });
    await prisma.fonctionnaire.update({ where: { id: ids.agentB }, data: { serviceId: ch1B.id } });
    const enregistrer = async (agent: number, jour: string) => (await sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H)
      .send({ ...ordre(agent, [{ departLe: `2025-08-${jour}T05:00`, retourLe: `2025-08-${jour}T21:00` }]), dateOrdre: '2025-08-10' }).expect(201)).body;
    const o1 = await enregistrer(ids.agentA, '17');
    const o2 = await enregistrer(ids.autreA, '18');
    const o3 = await enregistrer(ids.agentB, '19');

    // Compte sans juridiction (« Aucune ») limité à la Première Chambre ; le nom est reconnu sans tenir compte des majuscules
    const compte = {
      nomComplet: 'Resp Premières Chambres', role: 'responsable', juridictionId: null, permissionsSupplementaires: [],
      identifiant: `resp.ch1.${RUN}`.toLowerCase(), motDePasse: 'Provisoire-Ch1-2026',
    };
    await sessions.admin.post('/api/parametres/comptes').set(H).send({ ...compte, servicesNoms: [`Chambre inconnue ${RUN}`] }).expect(400);
    const cree = (await sessions.admin.post('/api/parametres/comptes').set(H).send({ ...compte, servicesNoms: [nom.toLowerCase()] }).expect(201)).body;
    expect(cree.juridiction).toBeNull();
    expect(cree.servicesNoms).toEqual([nom]);
    await prisma.utilisateur.update({
      where: { id: cree.id },
      data: { doitChangerMotDePasse: false, motDePasse: await argon2.hash(MDP, { type: argon2.argon2id }) },
    });
    const s = await connecter(compte.identifiant);
    // Agents de ce lancement que le compte peut ouvrir (chaque lancement en ajoute : on interroge chaque fiche)
    const agentsVus = async () => {
      const vus: number[] = [];
      for (const id of [ids.agentA, ids.autreA, ids.agentB]) if ((await s.get(`/api/fonctionnaires/${id}`)).status === 200) vus.push(id);
      return vus.sort();
    };

    // Les Premières Chambres de A et de B, mais pas la Deuxième Chambre de A
    expect(await agentsVus()).toEqual([ids.agentA, ids.agentB].sort());
    await s.get(`/api/fonctionnaires/${ids.autreA}`).expect(404);
    await s.get(`/api/fonctionnaires/${ids.autreA}/missions`).expect(404);
    await s.get(`/api/ordres-mission/${o1.uid}`).expect(200);
    await s.get(`/api/ordres-mission/${o3.uid}`).expect(200);
    await s.get(`/api/ordres-mission/${o2.uid}`).expect(404);
    await s.get(`/api/pdf/ordres/${o2.uid}/ordre-mission`).expect(404);
    const situation = (await s.get('/api/situation?annee=2025&taille=500').expect(200)).body;
    const uids = situation.registre.elements.map((l: { uid: string }) => l.uid);
    expect(uids).toEqual(expect.arrayContaining([o1.uid, o3.uid]));
    expect(uids).not.toContain(o2.uid);
    const ref = (await s.get('/api/referentiels').expect(200)).body;
    expect(ref.services.map((x: { id: number }) => x.id).sort()).toEqual([ch1A.id, ch1B.id].sort());

    // Rattaché à la juridiction A : seulement la Première Chambre de A
    const maj = (corps: object) => sessions.admin.put(`/api/parametres/comptes/${cree.id}`).set(H)
      .send({ nomComplet: compte.nomComplet, role: 'responsable', permissionsSupplementaires: [], ...corps }).expect(200);
    await maj({ juridictionId: ids.a, servicesNoms: [nom] });
    expect(await agentsVus()).toEqual([ids.agentA]);
    await s.get(`/api/ordres-mission/${o3.uid}`).expect(404);

    // « Aucune » juridiction et aucune chambre : tout est visible (en lecture)
    await maj({ juridictionId: null, servicesNoms: [] });
    expect(await agentsVus()).toEqual([ids.agentA, ids.autreA, ids.agentB].sort());
    await s.get(`/api/ordres-mission/${o2.uid}`).expect(200);

    // Filtre « Chambre / section / groupe » de la situation : par nom (sans tenir compte des majuscules), toutes juridictions
    const registre = async (filtres: string) =>
      (await sessions.admin.get(`/api/situation?annee=2025&taille=500&${filtres}`).expect(200)).body.registre.elements.map((l: { uid: string }) => l.uid);
    const parNom = await registre(`chambre=${encodeURIComponent(nom.toUpperCase())}`);
    expect(parNom).toEqual(expect.arrayContaining([o1.uid, o3.uid]));
    expect(parNom).not.toContain(o2.uid);
    // … et limité à une juridiction quand elle est choisie aussi
    expect(await registre(`chambre=${encodeURIComponent(nom)}&juridictionId=${ids.a}`)).toEqual([o1.uid]);
    expect(await registre(`chambre=${encodeURIComponent(`Deuxième Chambre ${RUN}`)}`)).toEqual([o2.uid]);
    // L'export Excel suit le même filtre
    await sessions.admin.get(`/api/situation/export?annee=2025&chambre=${encodeURIComponent(nom)}`).expect(200);
  });
});

describe('Historique des missions d’un agent', () => {
  it('liste les ordres de l’agent et les cumule par année (brouillons hors cumul)', async () => {
    const r = await sessions.respAdmin.get(`/api/fonctionnaires/${ids.agentA}/missions`).expect(200);
    expect(r.body.agent.id).toBe(ids.agentA);
    expect(r.body.ordres.length).toBeGreaterThan(0);

    const fermes = r.body.ordres.filter((o: { statut: string; annee: number }) => o.statut !== 'brouillon' && o.annee === 2026);
    const annee = r.body.parAnnee.find((a: { annee: number }) => a.annee === 2026);
    expect(annee.nbMissions).toBe(fermes.length);
    const somme = fermes.reduce((t: number, o: { net: string }) => t + Math.round(Number(o.net) * 100), 0) / 100;
    expect(Number(annee.totalNet)).toBe(somme);
    expect(Number(annee.montantRegle) + Number(annee.montantEnCours)).toBeCloseTo(somme, 2);
  });

  it('respecte le périmètre : un responsable ne voit pas un agent d’une autre juridiction', async () => {
    await sessions.respA.get(`/api/fonctionnaires/${ids.agentB}/missions`).expect(404);
    await sessions.respA.get(`/api/fonctionnaires/${ids.agentA}/missions`).expect(200);
  });
});

describe('Situation des déplacements', () => {
  /** Lit une réponse binaire (fichier Excel) */
  const binaire = (res: unknown, cb: (e: Error | null, body: Buffer) => void) => {
    const flux = res as NodeJS.ReadableStream;
    const morceaux: Buffer[] = [];
    flux.on('data', (m: Buffer) => morceaux.push(m));
    flux.on('end', () => cb(null, Buffer.concat(morceaux)));
  };

  it('additionne les montants, sans les brouillons', async () => {
    const r = await sessions.respAdmin.get(`/api/situation?annee=2026&juridictionId=${ids.a}`).expect(200);
    // Juridiction A : un ordre réglé (180 DH) + un ordre enregistré (180 DH) ; brouillon supprimé exclu
    expect(r.body.resume.nbMissions).toBe(2);
    expect(r.body.resume.nbAgents).toBe(2);
    expect(r.body.resume.totalNet).toBe('360.00');
    expect(r.body.resume.montantRegle).toBe('180.00');
    expect(r.body.resume.montantEnCours).toBe('180.00');
    expect(r.body.parMois).toHaveLength(12);
    expect(r.body.parMois.find((m: { mois: string }) => m.mois === '2026-04').nbMissions).toBe(2);
    expect(r.body.registre.elements).toHaveLength(2);
  });

  it('filtre par statut et par trimestre', async () => {
    const regle = await sessions.respAdmin.get(`/api/situation?annee=2026&juridictionId=${ids.a}&statut=regle`).expect(200);
    expect(regle.body.resume.nbMissions).toBe(1);
    const t3 = await sessions.respAdmin.get(`/api/situation?annee=2026&trimestre=3&juridictionId=${ids.a}`).expect(200);
    expect(t3.body.resume.nbMissions).toBe(0);
  });

  it('le responsable ne voit que sa juridiction, même s’il en demande une autre', async () => {
    const propre = await sessions.respA.get('/api/situation').expect(200);
    expect(propre.body.parJuridiction.map((j: { juridiction: string }) => j.juridiction)).toEqual([CODE_A]);
    const autre = await sessions.respA.get(`/api/situation?juridictionId=${ids.b}`).expect(200);
    expect(autre.body.resume.nbMissions).toBe(0);
  });

  it('export Excel : réservé à ceux qui ont le droit, tracé dans le journal', async () => {
    await sessions.respA.get('/api/situation/export').expect(403);

    const r = await sessions.respAdmin
      .get(`/api/situation/export?annee=2026&juridictionId=${ids.a}`)
      .buffer(true)
      .parse(binaire)
      .expect(200);
    expect(r.headers['content-type']).toContain('spreadsheetml');
    expect(r.headers['content-disposition']).toContain('.xlsx');

    const ExcelJS = (await import('exceljs')).default;
    const classeur = new ExcelJS.Workbook();
    await classeur.xlsx.load(Uint8Array.from(r.body as Buffer).buffer);
    expect(classeur.worksheets.map((f) => f.name)).toEqual(['Synthèse', 'Détail', 'Par agent', 'Par juridiction']);
    expect(classeur.getWorksheet('Détail')!.rowCount).toBe(3); // en-tête + 2 ordres
    expect(classeur.getWorksheet('Détail')!.columnCount).toBe(18); // sans choix : toutes les colonnes

    // Colonnes choisies à l'écran : le fichier ne garde qu'elles (le N° d'ordre reste toujours)
    const choix = await sessions.respAdmin
      .get(`/api/situation/export?annee=2026&juridictionId=${ids.a}&colonnes=agent,periode,net`)
      .buffer(true)
      .parse(binaire)
      .expect(200);
    const reduit = new ExcelJS.Workbook();
    await reduit.xlsx.load(Uint8Array.from(choix.body as Buffer).buffer);
    const enTetes = (reduit.getWorksheet('Détail')!.getRow(1).values as unknown[]).filter(Boolean);
    expect(enTetes).toEqual(['N° ordre', 'Bénéficiaire', 'PPR', 'Départ', 'Retour', 'Total net']);
    await sessions.respAdmin.get('/api/situation/export?colonnes=%3Cscript%3E').expect(400);

    const trace = await prisma.journalAudit.findFirst({ where: { action: 'situation.exporter' }, orderBy: { id: 'desc' } });
    expect(trace?.details).toMatchObject({ lignes: 2 });
  });
});

describe('Paramètres : barème historisé', () => {
  let gradeId = 0;
  let agentId = 0;

  beforeAll(async () => {
    // Grade propre à ce lancement : le barème réel n'est jamais modifié par les tests
    const g = await prisma.grade.create({
      data: {
        code: `TEST_${RUN}`,
        libelle: `Grade de test ${RUN}`,
        corps: 'fonctionnaire',
        ordreAffichage: 999,
        baremes: {
          create: [
            { zone: 'interieur', mode: 'par_taux', montant: '60', dateDebut: new Date('2020-01-01T00:00:00Z') },
            { zone: 'etranger', mode: 'par_jour', montant: '900', dateDebut: new Date('2020-01-01T00:00:00Z') },
          ],
        },
      },
    });
    gradeId = g.id;
    const ppr = String(8_000_000 + (parseInt(RUN, 36) % 999_999));
    agentId = (await prisma.fonctionnaire.create({
      data: { ppr, cin: `B${ppr}`, nom: 'BAREME', prenom: 'Test', gradeId, juridictionId: ids.a },
    })).id;
  });

  const simuler = (date: string) =>
    sessions.admin.post('/api/ordres-mission/simulation').set(H)
      .send({ fonctionnaireId: agentId, zone: 'interieur', etapes: [{ departLe: `${date}T05:00`, retourLe: `${date}T21:00`, montantAnnexes: '0' }] })
      .expect(200);

  it('réservé à l’administrateur national', async () => {
    await sessions.respAdmin.post('/api/parametres/baremes').set(H)
      .send({ dateEffet: '2026-06-01', modifications: [{ gradeId, zone: 'interieur', montant: '75' }] }).expect(403);
  });

  it('nouveau montant à partir de la date d’effet, ancien montant avant', async () => {
    await sessions.admin.post('/api/parametres/baremes').set(H)
      .send({ dateEffet: '2026-06-01', referenceTexte: 'Décret de test', modifications: [{ gradeId, zone: 'interieur', montant: '75' }] })
      .expect(200);

    const lignes = await prisma.bareme.findMany({ where: { gradeId, zone: 'interieur' }, orderBy: { dateDebut: 'asc' } });
    expect(lignes.map((l) => [l.montant.toFixed(2), l.dateFin?.toISOString().slice(0, 10) ?? null])).toEqual([
      ['60.00', '2026-05-31'],
      ['75.00', null],
    ]);

    expect((await simuler('2026-05-15')).body.totalNet).toBe('180.00'); // 3 × 60
    expect((await simuler('2026-06-15')).body.totalNet).toBe('225.00'); // 3 × 75
  });

  it('refuse une date d’effet antérieure au barème actuel, ou sans changement', async () => {
    const avant = await sessions.admin.post('/api/parametres/baremes').set(H)
      .send({ dateEffet: '2026-05-01', modifications: [{ gradeId, zone: 'interieur', montant: '80' }] }).expect(400);
    expect(avant.body.message).toContain('postérieure');
    await sessions.admin.post('/api/parametres/baremes').set(H)
      .send({ dateEffet: '2026-09-01', modifications: [{ gradeId, zone: 'interieur', montant: '75' }] }).expect(400);
  });
});

/** Années lointaines : un exercice ouvert impose un crédit aux années suivantes, les autres tests ne doivent pas être concernés. */
describe('Crédits annuels et clôture', () => {
  const AN = 2090;
  const credits = '/api/credits/exercices';
  const net = (n: number) => n.toFixed(2);
  let deja = 0; // ordres laissés dans cette année par les lancements précédents

  // Les seules données retirées par ces tests : leurs propres exercices (sinon le lancement suivant ne pourrait pas les rouvrir)
  const nettoyer = async () => {
    await prisma.creditMouvement.deleteMany({ where: { annee: { gte: AN } } });
    await prisma.exercice.deleteMany({ where: { annee: { gte: AN } } });
  };
  beforeAll(async () => {
    await nettoyer();
    const s = await prisma.ordreMission.aggregate({ where: { annee: AN, zone: 'interieur', deletedAt: null, statut: { not: 'brouillon' } }, _sum: { totalNet: true } });
    deja = Number(s._sum.totalNet ?? 0);
  });
  afterAll(nettoyer);

  /** 180 DH : une journée à 3 taux de 60 DH */
  const mission = (agent: number, jour: string, annee = AN) => ({
    ...ordre(agent, [{ departLe: `${annee}-${jour}T05:00`, retourLe: `${annee}-${jour}T21:00` }]), dateOrdre: `${annee}-01-10`,
  });
  const enregistrer = (agent: number, jour: string, annee = AN) => sessions.respAdmin.post('/api/ordres-mission/enregistrer').set(H).send(mission(agent, jour, annee));
  const solde = async () => (await sessions.admin.get('/api/credits').expect(200)).body.find((e: { annee: number }) => e.annee === AN).soldes.interieur;
  const ajuster = async (montant: number) => sessions.admin.post(`${credits}/${AN}/mouvements`).set(H).send({ zone: 'interieur', montant: net(montant), motif: 'Ajustement de test', motDePasse: 'Admin-Test-2026' });

  it('réservé à l’administrateur ; sans exercice ouvert, rien n’est limité', async () => {
    await sessions.respAdmin.get('/api/credits').expect(403);
    await sessions.respAdmin.post(credits).set(H).send({ annee: AN, interieur: '1', etranger: '1' }).expect(403);
    expect((await sessions.respAdmin.get(`/api/credits/disponible?annee=${AN}&zone=interieur`).expect(200)).body).toEqual({ etat: 'sans_limite', disponible: null });
    await enregistrer(ids.agentA, '02-01').expect(201);
    deja += 180;
  });

  it('ouverture : couvre au moins les ordres déjà enregistrés, une seule fois', async () => {
    await sessions.admin.post(credits).set(H).send({ annee: AN, interieur: net(deja - 1), etranger: '1000' }).expect(400);
    await sessions.admin.post(credits).set(H).send({ annee: AN, interieur: '-5', etranger: '1000' }).expect(400);
    await sessions.admin.post(credits).set(H).send({ annee: AN, interieur: net(deja + 400).replace('.', ','), etranger: '1 000', reference: 'Décision de test' }).expect(201);
    await sessions.admin.post(credits).set(H).send({ annee: AN, interieur: '99999999', etranger: '1000' }).expect(409);
    expect(await solde()).toMatchObject({ credit: net(deja + 400), disponible: '400.00' });
  });

  it('un brouillon ne consomme rien ; l’enregistrement consomme, la suppression libère, le règlement passe en réglé', async () => {
    const b = (await sessions.respAdmin.post('/api/ordres-mission').set(H).send(mission(ids.agentA, '02-02')).expect(201)).body;
    expect((await solde()).disponible).toBe('400.00');
    await sessions.respAdmin.post(`/api/ordres-mission/${b.uid}/enregistrer`).set(H).expect(200);
    expect((await solde()).disponible).toBe('220.00');
    await sessions.respAdmin.delete(`/api/ordres-mission/${b.uid}`).set(H).send({ motif: 'Erreur de saisie' }).expect((r) => expect(r.status).toBeLessThan(300));
    expect((await solde()).disponible).toBe('400.00');

    const o = (await enregistrer(ids.agentA, '02-03').expect(201)).body;
    const avant = await solde();
    await sessions.respAdmin.post(`/api/ordres-mission/${o.uid}/viser`).set(H).expect(200);
    await sessions.regisseur.post(`/api/ordres-mission/${o.uid}/regler`).set(H).expect(200);
    const apres = await solde();
    expect(Number(apres.regle) - Number(avant.regle)).toBe(180);
    expect(apres.disponible).toBe('220.00');
  });

  it('refuse l’ordre qui dépasse, avec le montant manquant ; il peut rester en brouillon', async () => {
    await ajuster(-120).then((r) => expect(r.status).toBe(201)); // il reste 100
    const r = await enregistrer(ids.agentA, '02-04').expect(409);
    expect(r.body.message).toContain('Crédit insuffisant');
    expect(r.body.message).toContain('manque 80,00 DH');
    const b = (await sessions.respAdmin.post('/api/ordres-mission').set(H).send(mission(ids.agentA, '02-04')).expect(201)).body;
    await sessions.respAdmin.post(`/api/ordres-mission/${b.uid}/enregistrer`).set(H).expect(409);
    // Diminution au-delà du disponible refusée ; exactement le montant nécessaire suffit
    expect((await ajuster(-100.01)).status).toBe(400);
    expect((await ajuster(80)).status).toBe(201);
    await sessions.respAdmin.post(`/api/ordres-mission/${b.uid}/enregistrer`).set(H).expect(200);
    expect((await solde()).disponible).toBe('0.00');
  });

  it('ordres simultanés : le crédit ne peut jamais être dépassé', async () => {
    for (const jour of ['03-01', '03-02', '03-03', '03-04']) {
      expect((await ajuster(200)).status).toBe(201); // de quoi payer un seul ordre de 180 DH
      const reste = Number((await solde()).disponible);
      const reponses = await Promise.all([ids.agentA, ids.autreA, ids.agentB].map((a) => enregistrer(a, jour)));
      expect(reponses.map((x) => x.status).sort()).toEqual([201, 409, 409]);
      const fin = Number((await solde()).disponible);
      expect(fin).toBe(reste - 180);
      expect((await ajuster(-fin)).status).toBe(201);
    }
  });

  it('clôture et modification d’un crédit : mot de passe de l’administrateur obligatoire', async () => {
    const mouvement = { zone: 'interieur', montant: '10', motif: 'Ajustement de test' };
    const avant = await solde();
    for (const [chemin, corps] of [['mouvements', mouvement], ['cloture', {}]] as const) {
      const envoyer = (s: typeof sessions.admin, plus: object) => s.post(`${credits}/${AN}/${chemin}`).set(H).send({ ...corps, ...plus });
      await envoyer(sessions.admin, {}).expect(400);
      const r = await envoyer(sessions.admin, { motDePasse: 'mauvais-mot' }).expect(400);
      expect(r.body.message).toBe('Mot de passe incorrect.');
      await envoyer(sessions.respAdmin, { motDePasse: MDP }).expect(403);
    }
    expect(await solde()).toEqual(avant);
    const e = (await sessions.admin.get('/api/credits').expect(200)).body.find((x: { annee: number }) => x.annee === AN);
    expect(e.clotureLe).toBeNull();
    const traces = await prisma.journalAudit.findMany({ where: { action: 'credit.refuse', entiteId: AN }, orderBy: { id: 'desc' }, take: 2 });
    expect(traces).toHaveLength(2);
    expect(JSON.stringify(traces)).not.toContain('mauvais-mot');
  });

  it('renommer un exercice : nom libre, l’année et les crédits ne changent pas', async () => {
    const renommer = (nom: unknown, s = sessions.admin) => s.put(`${credits}/${AN}`).set(H).send({ nom });
    const lire = async () => (await sessions.admin.get('/api/credits').expect(200)).body.find((x: { annee: number }) => x.annee === AN);
    const avant = await lire();
    await renommer('Budget de test', sessions.respAdmin).expect(403);
    await renommer('ab').expect(400);
    await renommer('x'.repeat(81)).expect(400);
    await sessions.admin.put(`${credits}/2099`).set(H).send({ nom: 'Inconnu' }).expect(404);
    await renommer('  Budget   de test ').expect(200);
    expect(await lire()).toEqual({ ...avant, nom: 'Budget de test' });
    await renommer('').expect(200); // retour au nom habituel
    expect((await lire()).nom).toBeNull();
    expect(await prisma.journalAudit.findFirst({ where: { action: 'exercice.renommer', entiteId: AN } })).not.toBeNull();
  });

  it('situation : crédits visibles, sauf pour un compte limité à une juridiction', async () => {
    expect((await sessions.respAdmin.get(`/api/credits/situation?annee=${AN}`).expect(200)).body.exercice.soldes.etranger.disponible).toBe('1000.00');
    expect((await sessions.respA.get(`/api/credits/situation?annee=${AN}`).expect(200)).body.exercice).toBeNull();
  });

  it('clôture : plus d’ordre ni de mouvement ; l’année suivante exige son propre crédit', async () => {
    const enAttente = (await sessions.admin.get('/api/credits').expect(200)).body[0].nonRegles;
    expect(enAttente).toBeGreaterThan(0);
    await sessions.admin.post(`${credits}/${AN}/cloture`).set(H).send({ motDePasse: 'Admin-Test-2026' }).expect(200);
    await enregistrer(ids.agentA, '04-01').expect(409);
    await sessions.respAdmin.post('/api/ordres-mission').set(H).send(mission(ids.agentA, '04-01')).expect(409);
    expect((await ajuster(50)).status).toBe(409);

    // Aucun report : 2091 n'a pas de crédit tant qu'il n'est pas ouvert
    const r = await enregistrer(ids.agentA, '04-01', AN + 1).expect(409);
    expect(r.body.message).toContain(`Aucun crédit n’est ouvert pour l’exercice ${AN + 1}`);
    const s = await prisma.ordreMission.aggregate({ where: { annee: AN + 1, zone: 'interieur', deletedAt: null, statut: { not: 'brouillon' } }, _sum: { totalNet: true } });
    await sessions.admin.post(credits).set(H).send({ annee: AN + 1, interieur: net(Number(s._sum.totalNet ?? 0) + 180), etranger: '0' }).expect(201);
    await enregistrer(ids.agentA, '04-01', AN + 1).expect(201);

    // Réouverture en cas d'erreur, avec un motif ; tout est au journal
    await sessions.admin.post(`${credits}/${AN}/reouverture`).set(H).send({ motif: 'x', motDePasse: 'Admin-Test-2026' }).expect(400);
    await sessions.admin.post(`${credits}/${AN}/reouverture`).set(H).send({ motif: 'Clôture par erreur' }).expect(400);
    await sessions.admin.post(`${credits}/${AN}/reouverture`).set(H).send({ motif: 'Clôture par erreur', motDePasse: 'mauvais-mot' }).expect(400);
    await sessions.respAdmin.post(`${credits}/${AN}/reouverture`).set(H).send({ motif: 'Clôture par erreur', motDePasse: MDP }).expect(403);
    expect((await sessions.admin.get('/api/credits').expect(200)).body.find((x: { annee: number }) => x.annee === AN).clotureLe).not.toBeNull();
    await sessions.admin.post(`${credits}/${AN}/reouverture`).set(H).send({ motif: 'Clôture par erreur', motDePasse: 'Admin-Test-2026' }).expect(200);
    for (const action of ['exercice.ouvrir', 'credit.modifier', 'exercice.cloturer', 'exercice.rouvrir']) {
      expect(await prisma.journalAudit.findFirst({ where: { action, entiteId: AN } })).not.toBeNull();
    }
  });
});

describe('Paramètres : comptes utilisateurs et mots de passe', () => {
  const identifiant = `regis.${RUN.toLowerCase()}`;
  const PROVISOIRE = 'Provisoire-2026-abc';
  const DEFINITIF = 'Definitif-2026-xyz';
  let compteId = 0;

  it('réservé à l’administrateur national', async () => {
    await sessions.respAdmin.get('/api/parametres/comptes').expect(403);
  });

  it('refuse un mot de passe faible, un droit réservé, un rôle interdit', async () => {
    const base = { identifiant, nomComplet: 'Régisseur test', role: 'responsable_admin', permissionsSupplementaires: ['ordres.regler'] };
    const faible = await sessions.admin.post('/api/parametres/comptes').set(H).send({ ...base, motDePasse: 'court1' }).expect(400);
    expect(faible.body.message).toContain('12 caractères');
    await sessions.admin.post('/api/parametres/comptes').set(H)
      .send({ ...base, motDePasse: PROVISOIRE, permissionsSupplementaires: ['utilisateurs.gerer'] }).expect(403);
    await sessions.admin.post('/api/parametres/comptes').set(H)
      .send({ ...base, motDePasse: PROVISOIRE, role: 'admin' }).expect(400);
  });

  it('crée le compte avec un droit supplémentaire et un mot de passe à changer', async () => {
    const r = await sessions.admin.post('/api/parametres/comptes').set(H)
      .send({ identifiant, nomComplet: 'Régisseur test', role: 'responsable_admin', permissionsSupplementaires: ['ordres.regler'], motDePasse: PROVISOIRE })
      .expect(201);
    compteId = r.body.id;
    expect(r.body.doitChangerMotDePasse).toBe(true);
    expect(r.body.permissionsSupplementaires).toEqual(['ordres.regler']);
    await sessions.admin.post('/api/parametres/comptes').set(H)
      .send({ identifiant, nomComplet: 'Doublon', role: 'responsable_admin', permissionsSupplementaires: [], motDePasse: PROVISOIRE }).expect(409);
  });

  it('changement obligatoire, puis les autres sessions du compte sont déconnectées', async () => {
    const s1 = await connecter(identifiant, PROVISOIRE);
    const s2 = await connecter(identifiant, PROVISOIRE);

    const moi = await s1.get('/api/auth/moi').expect(200);
    expect(moi.body.doitChangerMotDePasse).toBe(true);
    expect(moi.body.permissions).toContain('ordres.regler');
    await s1.get('/api/ordres-mission').expect(403); // bloqué tant que le mot de passe n'est pas changé

    await s1.post('/api/auth/mot-de-passe').set(H).send({ actuel: 'faux-mot-de-passe-1', nouveau: DEFINITIF }).expect(400);
    await s1.post('/api/auth/mot-de-passe').set(H).send({ actuel: PROVISOIRE, nouveau: PROVISOIRE }).expect(400);
    await s1.post('/api/auth/mot-de-passe').set(H).send({ actuel: PROVISOIRE, nouveau: DEFINITIF }).expect(200);

    await s1.get('/api/ordres-mission').expect(200); // la session en cours reste ouverte
    await s2.get('/api/auth/moi').expect(401); // l'autre session est fermée
  });

  it('désactivation : déconnecte et bloque la connexion', async () => {
    const session = sessions.regisseur; // compte créé au début des tests
    await session.get('/api/auth/moi').expect(200);
    const cible = await prisma.utilisateur.findUniqueOrThrow({ where: { identifiant: `regisseur.${RUN}` } });

    await sessions.admin.post(`/api/parametres/comptes/${cible.id}/activation`).set(H).send({ actif: false }).expect(200);
    await session.get('/api/auth/moi').expect(401);
    await request(app.getHttpServer()).post('/api/auth/connexion').set(H)
      .send({ identifiant: `regisseur.${RUN}`, motDePasse: MDP }).expect(401);
  });

  it('réinitialisation : mot de passe provisoire à changer, sessions fermées', async () => {
    await sessions.admin.post(`/api/parametres/comptes/${compteId}/mot-de-passe`).set(H)
      .send({ motDePasse: 'Nouveau-Provisoire-77' }).expect(200);
    const c = await prisma.utilisateur.findUniqueOrThrow({ where: { id: compteId } });
    expect(c.doitChangerMotDePasse).toBe(true);
    expect(c.versionSession).toBe(2); // changement personnel + réinitialisation
  });

  it('le compte administrateur ne se modifie pas depuis cet écran', async () => {
    const admin = await prisma.utilisateur.findUniqueOrThrow({ where: { identifiant: 'admin.national' } });
    await sessions.admin.post(`/api/parametres/comptes/${admin.id}/activation`).set(H).send({ actif: false }).expect(403);
  });
});

describe('Journal d’audit', () => {
  it('réservé à l’administrateur national', async () => {
    await sessions.respAdmin.get('/api/journal').expect(403);
    await sessions.respAdmin.get('/api/journal/export').expect(403);
  });

  it('affiche les événements avec libellé, catégorie et lien vers l’ordre', async () => {
    // Suppressions faites plus haut dans les tests, retrouvées par le numéro de traçabilité de leur juridiction
    const r = await sessions.admin.get('/api/journal?categorie=missions&q=' + encodeURIComponent(CODE_A)).expect(200);
    expect(r.body.total).toBeGreaterThan(0);
    expect(r.body.elements.every((e: { categorie: string }) => e.categorie === 'missions')).toBe(true);
    const enregistrement = r.body.elements.find((e: { action: string }) => e.action === 'om.creer_et_enregistrer');
    expect(enregistrement.libelle).toBe('Création et enregistrement d’un ordre de mission');
    expect(enregistrement.lienOrdre).toMatch(/^[0-9a-z]{26}$/);
    expect(enregistrement.utilisateur.identifiant).toBe(`resp.admin.${RUN}`);
    expect(r.body.compteurs.tous).toBeGreaterThanOrEqual(r.body.total);
  });

  it('filtre par rôle de l’auteur, par libellé et par dates', async () => {
    const parRole = await sessions.admin.get(`/api/journal?role=responsable&q=${encodeURIComponent(`resp.a.${RUN}`)}`).expect(200);
    expect(parRole.body.elements.every((e: { utilisateur: { role: string } }) => e.utilisateur.role === 'responsable')).toBe(true);

    const parLibelle = await sessions.admin.get('/api/journal?q=visa&taille=100').expect(200);
    expect(parLibelle.body.elements.some((e: { action: string }) => e.action === 'om.viser')).toBe(true);

    const passe = await sessions.admin.get('/api/journal?du=2000-01-01&au=2000-01-31').expect(200);
    expect(passe.body.total).toBe(0);
  });

  it('export CSV pour Excel, lui-même tracé dans le journal', async () => {
    const r = await sessions.admin.get(`/api/journal/export?q=${encodeURIComponent(`resp.admin.${RUN}`)}`).expect(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.text.charCodeAt(0)).toBe(0xfeff); // BOM : accents corrects dans Excel
    const lignes = r.text.trim().split('\r\n');
    expect(lignes[0]).toContain('"Date et heure (UTC)";"Utilisateur"');
    expect(lignes.length).toBeGreaterThan(3);

    const trace = await prisma.journalAudit.findFirst({ where: { action: 'journal.exporter' }, orderBy: { id: 'desc' } });
    expect(trace?.details).toMatchObject({ lignes: lignes.length - 1 });
  });

  it('un événement : réservé à l’administrateur, avec tous ses détails', async () => {
    const e = await prisma.journalAudit.findFirstOrThrow({ where: { action: 'om.supprimer_regle' }, orderBy: { id: 'desc' } });
    const r = (await sessions.admin.get(`/api/journal/${e.id}`).expect(200)).body;
    expect(r).toMatchObject({ id: e.id, action: 'om.supprimer_regle', utilisateur: { identifiant: 'admin.national' }, details: { statut: 'regle' } });
    for (const chemin of [`/api/journal/${e.id}`, `/api/pdf/journal/${e.id}`]) {
      await sessions.respAdmin.get(chemin).expect(403);
      await request(app.getHttpServer()).get(chemin).expect(401);
    }
    await sessions.admin.get('/api/journal/999999999').expect(404);
    await sessions.admin.get('/api/journal/abc').expect(400);
    await sessions.admin.get('/api/pdf/journal/999999999').expect(404);
  });

  it('aucune route ne permet de modifier ou supprimer le journal', async () => {
    await sessions.admin.delete('/api/journal').set(H).expect(404);
    await sessions.admin.post('/api/journal').set(H).send({}).expect(404);
  });
});

describe('Modes de règlement', () => {
  it('accepte les espèces, refuse un mode inconnu', async () => {
    const corps = ordre(ids.agentB, [{ departLe: '2026-08-03T05:00', retourLe: '2026-08-03T21:00' }]);
    const r = await sessions.respAdmin.post('/api/ordres-mission').set(H).send({ ...corps, modeReglement: 'especes' }).expect(201);
    expect(r.body.modeReglement).toBe('especes');
    await sessions.respAdmin.post('/api/ordres-mission').set(H).send({ ...corps, modeReglement: 'carte' }).expect(400);
  });
});

describe('Pays de destination (texte libre)', () => {
  const etranger = () => ({
    ...ordre(ids.agentB, [{ departLe: '2026-09-07T08:00', retourLe: '2026-09-09T22:00' }]),
    zone: 'etranger',
  });

  it('obligatoire pour une mission à l’étranger', async () => {
    const r = await sessions.respAdmin.post('/api/ordres-mission').set(H).send(etranger()).expect(400);
    expect(r.body.message).toContain('pays');
  });

  it('accepte un pays hors de la liste de suggestions, et le retrouve par la recherche', async () => {
    const r = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send({ ...etranger(), paysDestination: '  Mauritanie  ' }).expect(201);
    expect(r.body.pays).toBe('Mauritanie');
    expect(r.body.totalNet).toBe('2700.00'); // 3 jours × 900 DH (Échelle 10, étranger)

    const liste = await sessions.respAdmin.get(`/api/ordres-mission?q=Mauritanie&juridictionId=${ids.b}`).expect(200);
    expect(liste.body.elements.map((o: { uid: string }) => o.uid)).toContain(r.body.uid);
  });

  it('pas de pays enregistré pour une mission à l’intérieur', async () => {
    const r = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send({ ...ordre(ids.agentB, [{ departLe: '2026-09-14T05:00', retourLe: '2026-09-14T21:00' }]), paysDestination: 'France' }).expect(201);
    expect(r.body.pays).toBeNull();
  });
});

describe('Tri des colonnes', () => {
  const croissant = (v: number[]) => v.every((x, i) => i === 0 || v[i - 1] <= x);
  const decroissant = (v: number[]) => v.every((x, i) => i === 0 || v[i - 1] >= x);

  it('ordres de mission : par montant, dans les deux sens, sur toutes les pages', async () => {
    const asc = await sessions.respAdmin.get(`/api/ordres-mission?juridictionId=${ids.b}&tri=montant&sens=asc&taille=100`).expect(200);
    const desc = await sessions.respAdmin.get(`/api/ordres-mission?juridictionId=${ids.b}&tri=montant&sens=desc&taille=100`).expect(200);
    expect(croissant(asc.body.elements.map((o: { totalNet: string }) => Number(o.totalNet)))).toBe(true);
    expect(decroissant(desc.body.elements.map((o: { totalNet: string }) => Number(o.totalNet)))).toBe(true);
  });

  it('agents : par PPR décroissant', async () => {
    const r = await sessions.respAdmin.get(`/api/fonctionnaires?juridictionId=${ids.a}&tri=ppr&sens=desc`).expect(200);
    expect(decroissant(r.body.elements.map((f: { ppr: string }) => Number(f.ppr)))).toBe(true);
  });

  it('situation : registre trié par montant net', async () => {
    const r = await sessions.respAdmin.get(`/api/situation?juridictionId=${ids.b}&tri=net&sens=desc`).expect(200);
    expect(decroissant(r.body.registre.elements.map((l: { net: string }) => Number(l.net)))).toBe(true);
  });

  it('journal : par action ; une colonne inconnue est refusée', async () => {
    const r = await sessions.admin.get('/api/journal?tri=action&sens=asc&taille=50').expect(200);
    const actions = r.body.elements.map((e: { action: string }) => e.action);
    expect(actions).toEqual([...actions].sort());
    await sessions.admin.get('/api/journal?tri=motDePasse').expect(400);
    await sessions.respAdmin.get('/api/ordres-mission?tri=numero&sens=haut').expect(400);
  });
});

/** Règles d'accès aux PDF (vérifiées avant tout rendu : ces tests n'ont pas besoin de Chrome) */
describe('PDF : droits et refus', () => {
  it('sans connexion ou sans droit : refusé', async () => {
    await request(app.getHttpServer()).get('/api/pdf/journal').expect(401);
    await sessions.respA.get('/api/pdf/journal').expect(403);
  });

  it('brouillon et document inconnu : page d’erreur lisible, pas de PDF', async () => {
    const b = await sessions.respAdmin.post('/api/ordres-mission').set(H)
      .send(ordre(ids.agentB, [{ departLe: '2026-10-05T05:00', retourLe: '2026-10-05T21:00' }])).expect(201);
    const r = await sessions.respAdmin.get(`/api/pdf/ordres/${b.body.uid}/ordre-mission`).expect(409);
    expect(r.headers['content-type']).toContain('text/html');
    expect(r.text).toContain('brouillon');

    const o = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.a, statut: 'regle', deletedAt: null } });
    await sessions.respAdmin.get(`/api/pdf/ordres/${o.uid}/inconnu`).expect(404);
  });

  it('le responsable n’obtient pas le PDF d’une autre juridiction', async () => {
    const autre = await prisma.ordreMission.findFirstOrThrow({ where: { juridictionId: ids.b, statut: 'enregistre', deletedAt: null } });
    await sessions.respA.get(`/api/pdf/ordres/${autre.uid}/ordre-mission`).expect(404);
  });
});

describe('Lieu de retour de chaque déplacement', () => {
  it('aller-retour par défaut ; un autre lieu de retour est conservé', async () => {
    const corps = ordre(ids.agentB, [
      { departLe: '2026-11-02T05:00', retourLe: '2026-11-02T21:00' },
      { departLe: '2026-11-04T05:00', retourLe: '2026-11-04T21:00' },
    ]);
    corps.etapes[0] = { ...corps.etapes[0], lieuDepart: 'Rabat', destination: 'Fès' };
    corps.etapes[1] = { ...corps.etapes[1], lieuDepart: 'Casablanca', destination: 'Marrakech', lieuRetour: 'Rabat' } as typeof corps.etapes[number];

    const r = await sessions.respAdmin.post('/api/ordres-mission').set(H).send(corps).expect(201);
    expect(r.body.deplacements.map((d: { lieuDepart: string; destination: string; lieuRetour: string }) => `${d.lieuDepart}>${d.destination}>${d.lieuRetour}`))
      .toEqual(['Rabat>Fès>Rabat', 'Casablanca>Marrakech>Rabat']);
  });
});
