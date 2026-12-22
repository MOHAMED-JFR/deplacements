import { existsSync } from 'node:fs';
import {
  GatewayTimeoutException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import puppeteer, { type Browser, type BrowserContext, type Page } from 'puppeteer-core';
import { NOM_COOKIE_SESSION } from '../session.js';

/**
 * Emplacements habituels de Chrome et Edge (Windows puis Linux), essayés dans cet ordre.
 * Chrome d'abord : sur certains postes, Edge refuse de démarrer en mode sans écran.
 */
const NAVIGATEURS_CONNUS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
];

const MAX_SIMULTANES = 3;
const DELAI_MS = 30_000;
/** Attente avant de réessayer de préparer une page (les écrans ne sont pas encore servis au démarrage) */
const REESSAI_PREPARATION_MS = 3_000;
const MAX_ESSAIS_PREPARATION = 10;

export interface OptionsPdf {
  /** Paysage pour les tableaux larges (situation, journal) */
  paysage?: boolean;
  /** Sans balisage d'accessibilité : bien plus léger et rapide pour un registre de centaines de lignes */
  sansBalises?: boolean;
}

/** Page isolée (contexte privé), utilisée pour un seul PDF puis fermée */
interface PageIsolee {
  contexte: BrowserContext;
  page: Page;
}

/**
 * Transforme une page de l'application en PDF avec le navigateur installé sur le serveur (Edge ou Chrome).
 * La page est rendue avec la session de l'utilisateur qui demande le PDF : il n'y voit que ce qu'il a le droit de voir.
 *
 * Pour répondre vite, le navigateur démarre avec le serveur et une page d'avance est gardée prête, application déjà
 * chargée mais SANS session. Elle ne reçoit la session d'un utilisateur qu'au moment de sa demande, ne sert qu'une fois,
 * puis est fermée : rien n'est partagé entre utilisateurs.
 */
@Injectable()
export class PdfService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PdfService.name);
  private navigateur?: Promise<Browser>;
  private enCours = 0;
  private readonly attente: (() => void)[] = [];
  private readonly base: URL;
  /** Page d'avance, prête à servir (null : aucune) */
  private avance: PageIsolee | null = null;
  private preparation = false;
  private arret = false;

  constructor(private readonly config: ConfigService) {
    const production = config.get('NODE_ENV') === 'production';
    const port = config.get('API_PORT') ?? 3000;
    // Adresse où le navigateur sans écran trouve les pages : Vite en développement, le serveur lui-même en production
    this.base = new URL(config.get<string>('URL_PAGES_PDF') ?? (production ? `http://127.0.0.1:${port}` : 'http://localhost:5173'));
  }

  /** Prépare le navigateur dès le démarrage, sans retarder ni bloquer le serveur (inutile pendant les tests) */
  onApplicationBootstrap() {
    if (this.config.get('NODE_ENV') !== 'test') void this.preparerAvance();
  }

  /** Navigateurs installés, dans l'ordre d'essai (NAVIGATEUR_PDF en premier s'il est indiqué) */
  private candidats(): string[] {
    const choisi = this.config.get<string>('NAVIGATEUR_PDF');
    if (choisi) {
      if (!existsSync(choisi)) throw new ServiceUnavailableException(`Navigateur PDF introuvable : ${choisi} (variable NAVIGATEUR_PDF).`);
      return [choisi];
    }
    const trouves = NAVIGATEURS_CONNUS.filter((c) => existsSync(c));
    if (trouves.length === 0) {
      throw new ServiceUnavailableException(
        'Génération PDF indisponible : installez Google Chrome ou Microsoft Edge sur le serveur, ou indiquez son chemin dans NAVIGATEUR_PDF.',
      );
    }
    return trouves;
  }

  /** Lance le premier navigateur qui démarre correctement */
  private async lancer(): Promise<Browser> {
    const echecs: string[] = [];
    for (const executablePath of this.candidats()) {
      try {
        const b = await puppeteer.launch({
          executablePath,
          headless: true,
          pipe: true, // le navigateur s'arrête avec le serveur, même si celui-ci est interrompu brutalement
          timeout: 20_000,
          args: ['--disable-extensions', '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-background-networking'],
        });
        this.logger.log(`Navigateur PDF prêt : ${executablePath}`);
        return b;
      } catch (e) {
        echecs.push(executablePath);
        this.logger.warn(`Navigateur PDF non utilisable (${executablePath}) : ${String((e as Error).message).split('\n')[0]}`);
      }
    }
    throw new ServiceUnavailableException(
      `Génération PDF indisponible : aucun navigateur n'a pu démarrer (${echecs.join(', ')}). Installez Google Chrome ou indiquez un autre navigateur dans NAVIGATEUR_PDF.`,
    );
  }

  /** Un seul navigateur, lancé à la première demande puis réutilisé */
  private obtenirNavigateur(): Promise<Browser> {
    if (!this.navigateur) {
      this.navigateur = this.lancer()
        .then((b) => {
          b.on('disconnected', () => {
            this.navigateur = undefined;
            this.avance = null;
          });
          return b;
        })
        .catch((e) => {
          this.navigateur = undefined;
          throw e;
        });
    }
    return this.navigateur;
  }

  private async place() {
    if (this.enCours >= MAX_SIMULTANES) await new Promise<void>((ok) => this.attente.push(ok));
    this.enCours++;
  }

  private liberer() {
    this.enCours--;
    this.attente.shift()?.();
  }

  /** Ouvre une page dans un contexte privé : aucun cookie partagé entre utilisateurs */
  private async ouvrirPage(): Promise<PageIsolee> {
    const navigateur = await this.obtenirNavigateur();
    const contexte = await navigateur.createBrowserContext();
    try {
      const page = await contexte.newPage();
      page.setDefaultTimeout(DELAI_MS);

      // La page ne peut charger que des ressources de l'application elle-même
      await page.setRequestInterception(true);
      page.on('request', (r) => {
        const cible = r.url();
        if (cible.startsWith(`${this.base.origin}/`) || cible.startsWith('data:') || cible.startsWith('blob:')) void r.continue().catch(() => undefined);
        else void r.abort().catch(() => undefined);
      });
      await page.emulateMediaType('print');
      return { contexte, page };
    } catch (e) {
      await contexte.close().catch(() => undefined);
      throw e;
    }
  }

  /** Prépare la page d'avance : l'écran de connexion charge toute l'application, sans aucune session */
  private async preparerAvance(essai = 1): Promise<void> {
    if (this.arret || this.avance || (this.preparation && essai === 1)) return;
    this.preparation = true;
    let p: PageIsolee | undefined;
    try {
      p = await this.ouvrirPage();
      await p.page.goto(new URL('/connexion', this.base).toString(), { waitUntil: 'networkidle0' });
      if (this.arret) await p.contexte.close();
      else this.avance = p;
      this.preparation = false;
    } catch (e) {
      await p?.contexte.close().catch(() => undefined);
      if (!this.arret && essai < MAX_ESSAIS_PREPARATION) {
        setTimeout(() => void this.preparerAvance(essai + 1), REESSAI_PREPARATION_MS).unref();
        return;
      }
      // Sans gravité : le prochain PDF ouvrira sa propre page (un peu plus lent) et relancera la préparation
      this.preparation = false;
      if (!this.arret) this.logger.warn(`Page PDF d'avance non préparée : ${String((e as Error).message).split('\n')[0]}`);
    }
  }

  /** Donne la page d'avance si elle est prête, sinon en ouvre une */
  private async prendrePage(): Promise<PageIsolee> {
    const p = this.avance;
    this.avance = null;
    return p && !p.page.isClosed() ? p : this.ouvrirPage();
  }

  /**
   * @param chemin chemin de la page à imprimer, ex : /ordres/abc/imprimer/ordre-mission?pdf=1
   * @param enTeteCookie en-tête Cookie de la requête de l'utilisateur
   */
  async generer(chemin: string, enTeteCookie: string | undefined, options: OptionsPdf = {}): Promise<Buffer> {
    const session = lireCookie(enTeteCookie, NOM_COOKIE_SESSION);
    if (!session) throw new ServiceUnavailableException('Session introuvable.');

    const url = new URL(chemin, this.base);
    if (url.origin !== this.base.origin) throw new ServiceUnavailableException('Adresse de page refusée.');

    await this.place();
    let contexte: BrowserContext | undefined;
    try {
      const p = await this.prendrePage();
      contexte = p.contexte;
      const page = p.page;
      await contexte.setCookie({
        name: NOM_COOKIE_SESSION,
        value: session,
        domain: this.base.hostname,
        path: '/',
        httpOnly: true,
        sameSite: 'Strict',
      });

      await page.setViewport(options.paysage ? { width: 1400, height: 900 } : { width: 900, height: 1200 });
      await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });

      // La page signale qu'elle a fini de charger ses données (ou qu'elle a rencontré une erreur)
      await page.waitForSelector('body[data-pdf-pret], body[data-pdf-erreur]');
      const erreur = await page.$eval('body', (b) => b.getAttribute('data-pdf-erreur'));
      if (erreur) throw new ServiceUnavailableException(erreur);
      // … puis on attend les polices et les images (sceau) réellement présentes dans le document
      await page.waitForFunction('document.fonts.status === "loaded" && [...document.images].every((i) => i.complete)');

      const pdf = await page.pdf({
        printBackground: true,
        tagged: !options.sansBalises,
        ...(options.paysage
          ? {
              format: 'A4',
              landscape: true,
              margin: { top: '10mm', bottom: '14mm', left: '10mm', right: '10mm' },
              // Pied de page « Page X / Y » sur chaque page des rapports
              displayHeaderFooter: true,
              headerTemplate: '<span></span>',
              footerTemplate:
                '<div style="width:100%;font-size:8px;color:#64748b;padding:0 10mm;display:flex;justify-content:space-between;font-family:system-ui,sans-serif">' +
                '<span>Cour des comptes — Indemnités de déplacement</span>' +
                '<span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
            }
          : { preferCSSPageSize: true }),
      });
      return Buffer.from(pdf);
    } catch (e) {
      if (e instanceof Error && e.name === 'TimeoutError') {
        throw new GatewayTimeoutException('La génération du PDF a pris trop de temps. Réessayez.');
      }
      throw e;
    } finally {
      await contexte?.close().catch(() => undefined);
      this.liberer();
      if (this.enCours === 0) void this.preparerAvance();
    }
  }

  async onModuleDestroy() {
    this.arret = true;
    const b = await this.navigateur?.catch(() => undefined);
    await b?.close().catch(() => undefined);
  }
}

function lireCookie(entete: string | undefined, nom: string): string | null {
  for (const morceau of (entete ?? '').split(';')) {
    const [cle, ...reste] = morceau.trim().split('=');
    if (cle === nom) return reste.join('=');
  }
  return null;
}
