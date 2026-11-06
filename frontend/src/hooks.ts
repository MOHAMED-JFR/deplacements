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
