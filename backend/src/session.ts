import session from 'express-session';
import type { RequestHandler } from 'express';
import type { PrismaService } from './prisma/prisma.service.js';

export const NOM_COOKIE_SESSION = 'cdc_session';

const NETTOYAGE_MS = 15 * 60 * 1000;

/**
 * Sessions stockées côté serveur dans MySQL (table "sessions"), via Prisma.
 * Le navigateur ne reçoit qu'un identifiant aléatoire dans un cookie HttpOnly.
 */
class StoreSessionsPrisma extends session.Store {
  private readonly minuteur: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dureeMs: number,
  ) {
    super();
    // Suppression régulière des sessions expirées
    this.minuteur = setInterval(() => void this.nettoyer(), NETTOYAGE_MS);
    this.minuteur.unref();
  }

  private expiration(s: session.SessionData): number {
    const fin = s.cookie?.expires ? new Date(s.cookie.expires).getTime() : Date.now() + this.dureeMs;
    return Math.floor(fin / 1000);
  }

  override get(sid: string, cb: (err: unknown, s?: session.SessionData | null) => void) {
    this.prisma.sessionHttp
      .findUnique({ where: { sessionId: sid } })
      .then((ligne) => {
        if (!ligne?.data || ligne.expires * 1000 < Date.now()) return cb(null, null);
        cb(null, JSON.parse(ligne.data) as session.SessionData);
      })
      .catch((e) => cb(e));
  }

  override set(sid: string, s: session.SessionData, cb?: (err?: unknown) => void) {
    const donnees = { expires: this.expiration(s), data: JSON.stringify(s) };
    this.prisma.sessionHttp
      .upsert({ where: { sessionId: sid }, update: donnees, create: { sessionId: sid, ...donnees } })
      .then(() => cb?.())
      .catch((e) => cb?.(e));
  }

  override destroy(sid: string, cb?: (err?: unknown) => void) {
    this.prisma.sessionHttp
      .deleteMany({ where: { sessionId: sid } })
      .then(() => cb?.())
      .catch((e) => cb?.(e));
  }

  override touch(sid: string, s: session.SessionData, cb?: () => void) {
    this.prisma.sessionHttp
      .updateMany({ where: { sessionId: sid }, data: { expires: this.expiration(s) } })
      .then(() => cb?.())
      .catch(() => cb?.());
  }

  async nettoyer() {
    await this.prisma.sessionHttp
      .deleteMany({ where: { expires: { lt: Math.floor(Date.now() / 1000) } } })
      .catch(() => undefined);
  }

  fermer() {
    clearInterval(this.minuteur);
  }
}

export function creerSession(opts: {
  prisma: PrismaService;
  secret: string;
  dureeMinutes: number;
  production: boolean;
}): { middleware: RequestHandler; fermer: () => Promise<void> } {
  const dureeMs = opts.dureeMinutes * 60 * 1000;
  const store = new StoreSessionsPrisma(opts.prisma, dureeMs);

  const middleware = session({
    name: NOM_COOKIE_SESSION,
    secret: opts.secret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true, // la durée repart à chaque requête (expiration après inactivité)
    cookie: {
      httpOnly: true,
      sameSite: 'strict',
      secure: opts.production,
      maxAge: dureeMs,
    },
  });

  return { middleware, fermer: async () => store.fermer() };
}
