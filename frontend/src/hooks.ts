import { useEffect, useState } from 'react';

/** Renvoie la valeur seulement après une pause de frappe (évite un appel au serveur à chaque touche). */
export function useDiffere<T>(valeur: T, delai = 300): T {
  const [v, setV] = useState(valeur);
  useEffect(() => {
    const t = setTimeout(() => setV(valeur), delai);
    return () => clearTimeout(t);
  }, [valeur, delai]);
  return v;
}

/** Paramètres de l'adresse de la page (lus une seule fois au chargement) */
export function parametresUrl(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

/**
 * Vrai quand la page est rendue par le serveur pour fabriquer un PDF (?pdf=1).
 * Elle affiche alors toutes les lignes et signale quand elle est prête.
 */
export const modePdf = () => parametresUrl().get('pdf') === '1';

/**
 * Indique au générateur de PDF du serveur que la page a fini de charger ses données
 * (ou qu'une erreur l'en empêche). Sans effet en utilisation normale.
 */
export function useSignalPdf(pret: boolean, erreur?: string | null) {
  useEffect(() => {
    if (!modePdf()) return;
    if (erreur) document.body.dataset.pdfErreur = erreur;
    else if (pret) {
      // Laisse le navigateur dessiner la page (graphiques, polices) avant la capture
      requestAnimationFrame(() => requestAnimationFrame(() => (document.body.dataset.pdfPret = '1')));
    }
  }, [pret, erreur]);
}
