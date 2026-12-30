// Identifiants fixes et date ancienne : une sauvegarde restaurée remplace toujours ces exemples.
// Premier lancement : le lick de Yoan, trois enchaînements d'accords en réserve et deux standards.
import { enregistrer } from './donnees.js';
import { lireFichier } from './mscz.js';
import { numeroter } from './partition.js';
import { DIV } from './musique.js';

const ACCORDS = [{ root: 16, nom: '-7' }, { root: 15, nom: '7' }, { root: 14, nom: 't' }];
function voicings(clef, trois) {
  return numeroter({ titre: '', armure: 0, portees: 1, clefs: [clef], mains: 'gauche', mainVide: false,
    mesures: [0, 1, 2].map((i) => ({ num: 4, den: 4, debut: i * 4 * DIV, longueur: 4 * DIV })),
    accords: ACCORDS.map((a, m) => ({ ...a, bass: null, t: m * 4 * DIV, m })),
    notes: trois.map((l, m) => ({ p: 0, v: 0, m, t: m * 4 * DIV, d: 4 * DIV, type: 'whole', points: 0, nolet: null, hauteurs: l.map(([pitch, tpc]) => ({ pitch, tpc, lieAvant: false, lieApres: false })) })) });
}
const DO4 = [60, 14], RE4 = [62, 16], MI4 = [64, 18], FA4 = [65, 13], SOL4 = [67, 15], LA4 = [69, 17], FA3 = [53, 13], SOL3 = [55, 15], LA3 = [57, 17], SI3 = [59, 19], MI3 = [52, 18];

export async function amorcer() {
  const { partition } = await lireFichier(await (await fetch('exemples/lick-2-5-1.mscz')).blob());
  const commun = { style: 'Jazz', mode: 'majeur', armure: 0, lien: '', libre: false, swing: false };
  let cree = Date.now();
  const l = [
    { ...commun, id: 'depart-lick-251', nom: 'Lick 2-5-1', partition: numeroter(partition), depart: 72, vise: 100, libre: true, swing: true, ouvert: true },
    { ...commun, id: 'depart-tierces-septiemes', nom: 'Tierces et septièmes', partition: voicings('F', [[FA3, DO4], [FA3, SI3], [MI3, SI3]]), depart: 60, vise: 120 },
    { ...commun, id: 'depart-position-a', nom: '2-5-1 sans fondamentale, position A', partition: voicings('F', [[FA3, LA3, DO4, MI4], [FA3, LA3, SI3, MI4], [MI3, SOL3, SI3, RE4]]), depart: 60, vise: 120 },
    { ...commun, id: 'depart-position-b', nom: '2-5-1 sans fondamentale, position B', partition: voicings('G', [[DO4, MI4, FA4, LA4], [SI3, MI4, FA4, LA4], [SI3, RE4, MI4, SOL4]]), depart: 60, vise: 120 },
  ];
  for (const e of l) await enregistrer('exercices', { ouvert: false, ...e, cree: cree++ }, 1);
  await enregistrer('morceaux', { id: 'depart-miss-jones', nom: 'Have You Met Miss Jones?', armure: -1, mode: 'majeur', bassiste: false, chanteur: false, cree: cree++ }, 1);
  await enregistrer('morceaux', { id: 'depart-night-and-day', nom: 'Night and Day', armure: 0, mode: 'majeur', bassiste: false, chanteur: false, cree: cree++ }, 1);
}
