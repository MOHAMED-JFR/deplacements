/**
 * Appels au serveur. Le cookie de session part automatiquement ;
 * l'en-tête X-Requested-With est exigé par le serveur (protection CSRF).
 */

export class ErreurApi extends Error {
  constructor(
    public readonly statut: number,
    message: string,
  ) {
    super(message);
  }
}

async function requete<T>(methode: string, chemin: string, corps?: unknown, arrierePlan = false): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'cdc',
        ...(arrierePlan ? { 'X-Arriere-Plan': '1' } : {}),
        ...(corps !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: corps !== undefined ? JSON.stringify(corps) : undefined,
    });
  } catch {
    throw new ErreurApi(0, 'Serveur injoignable. Vérifiez votre connexion au réseau.');
  }

  if (reponse.status === 204) return undefined as T;

  const donnees = await reponse.json().catch(() => null);

  if (!reponse.ok) {
    const msg = donnees?.message;
    throw new ErreurApi(
      reponse.status,
      Array.isArray(msg) ? msg.join(' ') : (msg ?? 'Une erreur est survenue.'),
    );
  }

  return donnees as T;
}

export const api = {
  get: <T>(chemin: string) => requete<T>('GET', chemin),
  /** Appel automatique (minuterie), sans action de la personne : ne prolonge pas la session */
  getArrierePlan: <T>(chemin: string) => requete<T>('GET', chemin, undefined, true),
  post: <T>(chemin: string, corps?: unknown) => requete<T>('POST', chemin, corps ?? {}),
  put: <T>(chemin: string, corps?: unknown) => requete<T>('PUT', chemin, corps ?? {}),
  delete: <T>(chemin: string, corps?: unknown) => requete<T>('DELETE', chemin, corps),
};
