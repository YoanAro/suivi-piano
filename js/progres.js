// Calcul des niveaux à partir du journal. Rien n'est stocké : tout se recalcule.
import { cycle } from './musique.js';

export const NIVEAUX = ['Nouveau', 'Découvert', 'Propre lentement', 'Au tempo visé', 'Dans les 12 tonalités', 'Dans un vrai morceau'];
export const SERIE = 3;          // réussites de suite pour valider un tempo
export const PAS = 4;            // montée automatique, en bpm
export const MAX_OUVERTS = 4;    // exercices ouverts en même temps
const JOUR = 86400000;
const DELAIS = [3, 7, 21, 60, 120]; // jours avant de revoir un exercice validé

// evts : événements de cet exercice, du plus ancien au plus récent.
export function etat(ex, evts) {
  const tons = cycle(ex.armure).map((q, i) => ({ i, q, tempo: ex.depart, serie: 0, meilleur: 0, essais: 0, dernier: 0, valide: false }));
  let depart = ex.depart, vise = ex.vise, affichage = null, lance = false;
  let essais = 0, dernier = 0, place = null, valideLe = 0, revues = 0, derniereRevue = 0, secondes = 0;
  for (const e of evts) {
    if (e.type === 'place') { place = e.morceau; continue; }
    if (e.type === 'parcours') { // réglages choisis avant de lancer ; les tonalités validées le restent
      const repart = !lance || e.depart !== depart;
      lance = true; depart = e.depart; vise = e.vise; affichage = e.affichage;
      tons.forEach((t) => { if (t.valide) return; if (repart) { t.tempo = depart; t.serie = 0; } else if (t.tempo > vise) { t.tempo = vise; t.serie = 0; } });
      continue;
    }
    const t = tons.find((x) => x.q === e.ton);
    if (!t) continue;
    if (e.type === 'tempo') { t.tempo = e.tempo; t.serie = 0; continue; } // ancien réglage par tonalité (version 1.0)
    if (e.type !== 'essai') continue;
    essais++; dernier = e.t; t.essais++; t.dernier = e.t; secondes += e.s || 0;
    if (valideLe && e.revue) { if (e.ok) revues++; else revues = 0; derniereRevue = e.t; }
    if (t.valide || (e.tempo !== t.tempo && e.tempo <= t.meilleur)) continue;
    if (e.tempo !== t.tempo) { t.tempo = e.tempo; t.serie = 0; }
    t.serie = e.ok ? t.serie + 1 : 0;
    if (t.serie >= SERIE) {
      t.meilleur = Math.max(t.meilleur, e.tempo);
      if (e.tempo >= vise) t.valide = true;
      else { t.serie = 0; t.tempo = Math.min(vise, e.tempo + PAS); }
      if (!valideLe && tons.every((x) => x.valide)) valideLe = e.t;
    }
  }
  const valide = valideLe > 0;
  const niveau = valide ? (place ? 5 : 4) : tons[0].valide ? 3 : tons[0].meilleur ? 2 : essais ? 1 : 0;
  const aRevoir = valide ? (derniereRevue || valideLe) + DELAIS[Math.min(revues, DELAIS.length - 1)] * JOUR : 0;
  return { tons, depart, vise, affichage, lance, essais, dernier, secondes, place, valide, valideLe, niveau, aRevoir, nbValides: tons.filter((x) => x.valide).length };
}

// Avancement d'une tonalité entre 0 et 1, pour la roue.
export function avance(et, t) {
  if (t.valide) return 1;
  if (!t.essais) return 0;
  const total = Math.max(et.vise - et.depart, 1) + PAS;
  const fait = t.tempo - et.depart + t.serie / SERIE * PAS;
  return Math.min(0.95, Math.max(0.06, fait / total));
}

// Tonalité à travailler : la première pas encore validée, dans l'ordre du cycle. Tout validé : la plus ancienne, en révision.
export const choisirTon = (et) => et.tons.find((t) => !t.valide) || [...et.tons].sort((a, b) => a.dernier - b.dernier)[0];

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
