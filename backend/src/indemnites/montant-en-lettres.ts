/**
 * Montant en toutes lettres (orthographe traditionnelle, usage des documents comptables).
 * Ex : "985.50" → "Neuf cent quatre-vingt-cinq dirhams et cinquante centimes"
 */

const UNITES = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize',
];
const DIZAINES = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

/** 0 à 99 */
function moinsDeCent(n: number): string {
  if (n <= 16) return UNITES[n];
  if (n < 20) return `dix-${UNITES[n - 10]}`;

  const d = Math.floor(n / 10);
  const u = n % 10;

  if (d === 7 || d === 9) {
    // 70-79 = soixante-dix…, 90-99 = quatre-vingt-dix…
    const base = d === 7 ? 'soixante' : 'quatre-vingt';
    if (d === 7 && u === 1) return 'soixante et onze';
    return `${base}-${moinsDeCent(10 + u)}`;
  }
  if (d === 8) return u === 0 ? 'quatre-vingts' : `quatre-vingt-${UNITES[u]}`;
  if (u === 0) return DIZAINES[d];
  if (u === 1) return `${DIZAINES[d]} et un`;
  return `${DIZAINES[d]}-${UNITES[u]}`;
}

/** 0 à 999 */
function moinsDeMille(n: number): string {
  const c = Math.floor(n / 100);
  const reste = n % 100;
  if (c === 0) return moinsDeCent(reste);

  const centaine = c === 1 ? 'cent' : `${UNITES[c]} cent${reste === 0 ? 's' : ''}`;
  return reste === 0 ? centaine : `${centaine} ${moinsDeCent(reste)}`;
}

/** Entier positif jusqu'à 999 999 999 */
export function entierEnLettres(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) throw new RangeError(`Montant hors limites : ${n}`);
  if (n === 0) return 'zéro';

  const millions = Math.floor(n / 1_000_000);
  const milliers = Math.floor((n % 1_000_000) / 1000);
  const reste = n % 1000;
  const parties: string[] = [];

  if (millions) parties.push(millions === 1 ? 'un million' : `${moinsDeMille(millions)} millions`);
  if (milliers) {
    // "mille" est invariable ; "cents" et "quatre-vingts" perdent leur s devant "mille"
    const avant = milliers === 1 ? '' : `${moinsDeMille(milliers).replace(/(cent|vingt)s$/, '$1')} `;
    parties.push(`${avant}mille`);
  }
  if (reste) parties.push(moinsDeMille(reste));

  return parties.join(' ');
}

export function montantEnLettres(montant: string): string {
  const [entier, dec = ''] = montant.split('.');
  const dirhams = Number(entier);
  const centimes = Number(dec.padEnd(2, '0').slice(0, 2));

  let texte = `${entierEnLettres(dirhams)} dirham${dirhams > 1 ? 's' : ''}`;
  // "un million de dirhams", "deux millions de dirhams"
  if (dirhams >= 1_000_000 && dirhams % 1_000_000 === 0) texte = texte.replace(/ dirhams$/, ' de dirhams');
  if (centimes) texte += ` et ${entierEnLettres(centimes)} centime${centimes > 1 ? 's' : ''}`;

  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
