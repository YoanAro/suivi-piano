// Calcul des niveaux à partir du journal. Rien n'est stocké : tout se recalcule.
import { cycle } from './musique.js';

export const NIVEAUX = ['Nouveau', 'Découvert', 'Propre lentement', 'Au tempo visé', 'Dans les 12 tonalités', 'Dans un vrai morceau'];
export const SERIE = 3;          // réussites de suite pour valider un tempo
export const PALIERS = 4;        // nombre de tempos par défaut, du départ au tempo visé
export const MAX_OUVERTS = 4;    // exercices ouverts en même temps
const JOUR = 86400000;
const DELAIS = [3, 7, 21, 60, 120]; // jours avant de revoir un exercice validé

// Tempos à franchir, du départ au tempo visé compris, à intervalles égaux.
export function tempos(depart, vise, n) {
  if (vise <= depart) return [vise];
  n = Math.min(Math.max(2, n), vise - depart + 1);
  return Array.from({ length: n }, (_, i) => Math.round(depart + (vise - depart) * i / (n - 1)));
}

// evts : événements de cet exercice, du plus ancien au plus récent.
// Chaque palier se joue dans les 12 tonalités avant de monter le tempo.
export function etat(ex, evts) {
  const tons = cycle(ex.armure).map((q, i) => ({ i, q, serie: 0, aTempo: 0, meilleur: 0, essais: 0, dernier: 0 }));
  let depart = ex.depart, vise = ex.vise, nb = PALIERS, affichage = null, lance = false;
  let essais = 0, dernier = 0, place = null, valideLe = 0, revues = 0, derniereRevue = 0, secondes = 0;
  const verifier = (t) => { if (!valideLe && tons.every((x) => x.meilleur >= vise)) valideLe = t; };
  for (const e of evts) {
    if (e.type === 'place') { place = e.morceau; continue; }
    if (e.type === 'parcours') { // réglages choisis avant de lancer ; ce qui est déjà réussi compte toujours
      depart = e.depart; vise = e.vise; affichage = e.affichage;
      if (e.paliers) { nb = e.paliers; lance = true; verifier(e.t); } // sans paliers : version 1.1, réglages à revoir
      continue;
    }
    const t = tons.find((x) => x.q === e.ton);
    if (!t || e.type !== 'essai') continue;
    essais++; dernier = e.t; t.essais++; t.dernier = e.t; secondes += e.s || 0;
    if (valideLe) { if (e.revue) { revues = e.ok ? revues + 1 : 0; derniereRevue = e.t; } continue; }
    if (e.tempo <= t.meilleur) continue;
    if (e.tempo !== t.aTempo) { t.aTempo = e.tempo; t.serie = 0; }
    t.serie = e.ok ? t.serie + 1 : 0;
    if (t.serie >= SERIE) { t.meilleur = e.tempo; t.serie = 0; verifier(e.t); }
  }
  const valide = valideLe > 0, paliers = tempos(depart, vise, nb);
  for (const t of tons) {
    t.faits = valide ? paliers.length : paliers.filter((x) => x <= t.meilleur).length;
    t.valide = t.faits === paliers.length;
    t.tempo = paliers[Math.min(t.faits, paliers.length - 1)];
    if (t.aTempo !== t.tempo) t.serie = 0;
  }
  const palier = Math.min(...tons.map((t) => t.faits));
  const niveau = valide ? (place ? 5 : 4) : tons[0].valide ? 3 : tons[0].meilleur ? 2 : essais ? 1 : 0;
  const aRevoir = valide ? (derniereRevue || valideLe) + DELAIS[Math.min(revues, DELAIS.length - 1)] * JOUR : 0;
  return { tons, depart, vise, nb, paliers, palier, affichage, lance, essais, dernier, secondes, place, valide, valideLe, niveau, aRevoir, nbValides: tons.filter((x) => x.valide).length };
}

// Avancement d'une tonalité entre 0 et 1, pour la roue.
export function avance(et, t) {
  if (t.valide) return 1;
  return t.essais ? Math.min(0.95, Math.max(0.06, (t.faits + t.serie / SERIE) / et.paliers.length)) : 0;
}

// Tonalité à travailler : la première, dans l'ordre du cycle, qui n'a pas fini le palier en cours. Tout validé : la plus ancienne, en révision.
export const choisirTon = (et) => (et.valide ? [...et.tons].sort((a, b) => a.dernier - b.dernier)[0] : et.tons.find((t) => t.faits === et.palier));

// --- Standards ---
export function etapes(mo, bassiste, chanteur) {
  const cle = (bassiste ? 'b' : '-') + (chanteur ? 'c' : '-');
  const l = [];
  if (!chanteur) l.push({ id: 'melodie', nom: 'Mélodie' });
  if (!bassiste) l.push({ id: 'basses', nom: 'Basses' });
  l.push(bassiste ? { id: 'accords-sf', nom: 'Accords sans fondamentale' } : { id: 'accords', nom: 'Accords' });
  if (chanteur) l.push({ id: 'remplissages', nom: 'Remplissages entre les phrases' });
  l.push({ id: 'ensemble' + cle, nom: 'Tout ensemble' }, { id: 'parcoeur' + cle, nom: 'Par cœur' });
  return { cle, liste: l, tons: cycle(mo.armure) };
}
export function etatMorceau(mo, evts, reglage) {
  const s = reglage || { bassiste: false, chanteur: false };
  const { cle, liste, tons } = etapes(mo, s.bassiste, s.chanteur);
  const faits = new Map(); let dernier = 0;
  for (const e of evts) {
    if (e.type === 'etape') { faits.set(e.etape, e.fait); dernier = e.t; }
    if (e.type === 'morceau') dernier = e.t;
  }
  const l = liste.map((x) => ({ ...x, fait: !!faits.get(x.id) }));
  const t = tons.map((q) => ({ q, id: 'ton' + cle + q, fait: !!faits.get('ton' + cle + q) }));
  const suivante = l.find((x) => !x.fait) || null;
  return { cle, etapes: l, tons: t, suivante, tonSuivant: suivante ? null : t.find((x) => !x.fait) || null, dernier, fini: !suivante && t.every((x) => x.fait) };
}

// --- Séance : une révision, deux exercices, un morceau, du jeu libre. Une seule chose à l'écran à la fois. ---
export function composerSeance(exercices, etats, morceaux, maintenant = Date.now()) {
  const s = [];
  const revoir = exercices.filter((e) => etats[e.id].valide && etats[e.id].aRevoir <= maintenant).sort((a, b) => etats[a.id].aRevoir - etats[b.id].aRevoir)[0];
  if (revoir) s.push({ genre: 'revision', id: revoir.id });
  exercices.filter((e) => e.ouvert && !etats[e.id].valide).sort((a, b) => etats[a.id].dernier - etats[b.id].dernier).slice(0, 2)
    .forEach((e) => s.push({ genre: 'exercice', id: e.id }));
  const mo = morceaux.filter((m) => !m.etat.fini).sort((a, b) => a.etat.dernier - b.etat.dernier)[0];
  if (mo) s.push({ genre: 'morceau', id: mo.id });
  s.push({ genre: 'libre' });
  return s;
}
