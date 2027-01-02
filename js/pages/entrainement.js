import { h, bouton, carres, duree, jours, pluriel } from '../dom.js';
import { D, noter, regler, journalDe } from '../donnees.js';
import { etat, etatMorceau, choisirTon, composerSeance, SERIE } from '../progres.js';
import { decalage, nomTon, nomTonCourt, nomTpc, nomMidi, accordTexte } from '../musique.js';
import { attendues, dessiner } from '../partition.js';
import { Clavier } from '../clavier.js';
import { Ecoute, audio, clic, son, versHorloge } from '../jeu.js';
import { midi, connecter } from '../midi.js';

const MAINS = { droite: 'Main droite', gauche: 'Main gauche', deux: 'Deux mains' };
let racine, seance = null, V = null; // V : l'exercice affiché

export const moyenneAigue = (part) => { const l = part.notes.flatMap((n) => (n.hauteurs || []).map((x) => x.pitch)); return l.reduce((a, b) => a + b, 0) / l.length > 64; };

// --- Séance ---
function nouvelleSeance() {
  const etats = Object.fromEntries(D.exercices.map((e) => [e.id, etat(e, journalDe(e.id))]));
  const mo = D.morceaux.map((m) => ({ ...m, etat: etatMorceau(m, journalDe(m.id), m) }));
  return { jour: jours(Date.now()), liste: composerSeance(D.exercices, etats, mo), i: 0 };
}
export function afficher(el, [id]) {
  racine = el; V = null;
  if (id) { const ex = D.exercices.find((e) => e.id === id); if (ex) return voirExercice(ex, etat(ex, journalDe(ex.id)).valide ? 'revision' : 'choisi'); }
  if (!seance || seance.jour !== jours(Date.now())) seance = nouvelleSeance();
  voirEtape();
}
function suite() { arreter(); if (location.hash.split('/').length > 1) { location.hash = 'entrainement'; return; } seance.i++; voirEtape(); }
function voirEtape() {
  arreter(); V = null;
  const e = seance.liste[seance.i];
  if (!e) return finSeance();
  const objet = e.genre === 'morceau' ? D.morceaux.find((x) => x.id === e.id) : D.exercices.find((x) => x.id === e.id);
  if (e.genre === 'libre') return voirLibre();
  if (!objet) { seance.i++; return voirEtape(); }
  if (e.genre === 'morceau') return voirMorceau(objet);
  voirExercice(objet, e.genre);
}
export const secondesDuJour = (t = Date.now()) => D.journal.filter((e) => jours(e.t) === jours(t)).reduce((s, e) => s + (e.s || 0), 0);
function finSeance() {
  const s = secondesDuJour();
  racine.replaceChildren(h('div', { classe: 'grand' }, h('h1', {}, 'Séance terminée'), h('p', {}, s >= 60 ? duree(s) + ' de travail aujourd\'hui.' : 'À bientôt.'),
    bouton('Refaire une séance', () => { seance = nouvelleSeance(); voirEtape(); }, 'principal')));
}
function chrono() { const t = Date.now(); return () => Math.min(2400, Math.round((Date.now() - t) / 1000)); }

function voirLibre() {
  const s = chrono();
  racine.replaceChildren(h('div', { classe: 'grand' }, h('h1', {}, 'Joue ce que tu veux'), h('p', {}, 'Rien n\'est vérifié. Essaie de placer ce que tu viens de travailler.'),
    bouton('Terminer la séance', async () => { await noter({ type: 'libre', s: s() }); suite(); }, 'principal')));
}
function voirMorceau(m0) {
  const m = D.morceaux.find((x) => x.id === m0.id), et = etatMorceau(m, journalDe(m.id), m), s = chrono();
  const quoi = et.suivante ? et.suivante.nom : et.tonSuivant ? 'En ' + nomTon(et.tonSuivant.q, m.mode) : 'Morceau terminé';
  const cible = et.suivante || et.tonSuivant;
  const avec = [m.bassiste && 'un bassiste', m.chanteur && 'un chanteur'].filter(Boolean).join(' et ');
  racine.replaceChildren(h('div', { classe: 'grand' }, h('p', { classe: 'surtitre' }, m.nom + (et.suivante ? ', en ' + nomTon(m.armure, m.mode) : '')), h('h1', {}, quoi),
    h('p', {}, avec ? 'Avec ' + avec + '.' : 'Seul au piano.'),
    h('div', { classe: 'rangee' },
      cible && bouton('C\'est acquis', async () => { await noter({ type: 'etape', sur: m.id, etape: cible.id, fait: true, s: s() }); suite(); }, 'principal'),
      bouton('Pas encore', async () => { await noter({ type: 'morceau', sur: m.id, s: s() }); suite(); }, 'second')),
    h('p', {}, h('a', { href: '#morceaux/' + m.id }, 'Voir toutes les étapes ou changer de formation'))));
}

// --- Exercice ---
// On règle tout avant (tempos, affichage), on lance, puis l'application guide :
// SERIE réussites, tempo suivant, jusqu'au tempo visé, puis tonalité suivante, jusqu'à la douzième.
function voirExercice(ex, genre) {
  arreter();
  const et = etat(ex, journalDe(ex.id)), r = D.reglages, rev = genre === 'revision';
  const a = et.affichage || { partition: r.partition, accords: r.accords, clavier: r.clavier };
  V = { ex, genre, phase: 'repos', essai: null, bandes: [], regle: !et.lance && !rev, aff: { ...a }, depart: et.depart, vise: et.vise };
  const e = V.el = {
    grand: h('h1', { 'aria-live': 'polite' }), petit: h('p', { classe: 'consigne' }), serie: h('div'), actions: h('div', { classe: 'rangee' }),
    panneau: h('div', { classe: 'panneau' }), clavier: h('div'), outils: h('div', { classe: 'outils' }), arret: bouton('Arrêter', () => { arreter(); peindre(); }, 'second petit'),
    haut: h('p', { classe: 'surtitre' }),
  };
  racine.replaceChildren(h('div', { classe: 'jeu' },
    h('div', { classe: 'jeu-haut' }, e.haut, e.arret),
    h('div', { classe: 'jeu-tete' }, h('div', {}, e.grand, e.petit), h('div', { classe: 'jeu-droite' }, e.serie, e.actions)),
    e.outils, e.panneau, e.clavier));
  chargerTon(choisirTon(et).q); peindre();
}
function chargerTon(q) {
  const { ex } = V;
  V.q = q; V.dec = decalage(ex.armure, q, moyenneAigue(ex.partition)); V.notes = attendues(ex.partition, V.dec, ex.swing);
  const l = V.notes.map((n) => n.pitch);
  V.clavier = new Clavier(Math.min(...l), Math.max(...l)); V.el.clavier.replaceChildren(V.clavier.el);
  dessinerPanneau();
}
function dessinerPanneau() {
  const r = V.aff, p = V.el.panneau, moi = V, n = V.dessin = (V.dessin || 0) + 1;
  V.clavier.el.hidden = !r.clavier;
  p.replaceChildren(); V.bandes = []; V.curseur = null;
  if (r.partition) {
    p.className = 'panneau partition'; p.append(h('p', { classe: 'attente' }, 'La partition arrive…'));
    const l = Math.max(320, p.clientWidth - 48), nb = V.ex.partition.mesures.length;
    V.pret = dessiner(V.ex.partition, V.q, V.dec, l, l < 700 ? 45 : nb <= 4 ? 82 : nb <= 8 ? 66 : 56).then((svg) => {
      if (V !== moi || V.dessin !== n) return;
      const boite = h('div', { classe: 'feuille' }); boite.innerHTML = svg; // SVG produit par le moteur, pas par le fichier
      V.curseur = h('i', { classe: 'curseur' }); boite.prepend(V.curseur);
      p.replaceChildren(boite); montrerFautes(); suivre();
    }).catch((e) => { if (V === moi && V.dessin === n) p.replaceChildren(h('p', { classe: 'attente' }, 'La partition n\'a pas pu être dessinée : ' + e.message)); });
  } else if (r.accords && V.ex.partition.accords.length) {
    p.className = 'panneau grille';
    V.ex.partition.mesures.forEach((_, m) => p.append(h('div', { 'data-m': String(m) }, V.ex.partition.accords.filter((a) => a.m === m).map((a) => h('span', {}, accordTexte(a, V.dec))))));
  } else { p.className = 'panneau coeur'; p.append(h('p', {}, 'Par cœur')); }
  viser(0);
}
const rectDe = (id) => { const n = V.el.panneau.querySelector('#' + CSS.escape(id)), f = V.el.panneau.querySelector('.feuille'); if (!n || !f) return null;
  const a = (n.querySelector('.notehead') || n).getBoundingClientRect(), m = (n.closest('.measure') || n).getBoundingClientRect(), b = f.getBoundingClientRect();
  return { x: a.left - b.left + a.width / 2, haut: m.top - b.top, h: m.height }; };
function placer(i, id) { const r = rectDe(id); if (!r) { i.style.display = 'none'; return; } i.style.display = ''; i.style.left = r.x - 18 + 'px'; i.style.top = r.haut - 8 + 'px'; i.style.height = r.h + 16 + 'px'; return r; }
function montrerFautes() {
  const f = V.el.panneau.querySelector('.feuille');
  V.bandes.forEach((b) => b.remove()); V.bandes = [];
  if (f && V.bilan) V.bilan.manquees.forEach((n) => { const b = h('i', { classe: 'faute' }); f.prepend(b); placer(b, n.id); V.bandes.push(b); });
}
function groupe(i) { const t = V.notes[i]?.t; return V.notes.filter((n) => Math.abs(n.t - t) < 0.02); }
function viser(i) {
  V.visee = i; const g = i < 0 ? [] : groupe(i);
  V.clavier.viser(g.map((n) => n.pitch)); suivre();
  V.el?.panneau.querySelectorAll('[data-m]').forEach((c) => c.classList.toggle('ici', V.phase === 'joue' && +c.dataset.m === g[0]?.m));
}
function suivre() {
  if (!V.curseur) return;
  if (V.phase !== 'joue' || V.visee < 0) { V.curseur.style.display = 'none'; return; }
  const r = placer(V.curseur, V.notes[V.visee].id), p = V.el.panneau;
  if (r && (r.haut < p.scrollTop || r.haut + r.h > p.scrollTop + p.clientHeight)) p.scrollTop = Math.max(0, r.haut - 20);
}
const changerAffichage = (o) => { V.aff = { ...V.aff, ...o }; dessinerPanneau(); peindre(); };
// Le tempo visé ne passe jamais sous le tempo de départ.
function changerTempo(cle, v) {
  v = Math.min(300, Math.max(30, Math.round(v) || V[cle])); V[cle] = v;
  if (cle === 'depart') V.vise = Math.max(V.vise, v); else V.depart = Math.min(V.depart, v);
  peindre();
}
const reglageTempo = (cle, texte) => h('div', { classe: 'tempo', role: 'group', 'aria-label': texte }, h('span', {}, texte),
  bouton('−', () => changerTempo(cle, V[cle] - 1), 'petit', { 'aria-label': 'Moins' }),
  h('input', { type: 'number', min: '30', max: '300', value: String(V[cle]), 'aria-label': texte + ' en bpm', onchange: (e) => changerTempo(cle, +e.target.value) }),
  bouton('+', () => changerTempo(cle, V[cle] + 1), 'petit', { 'aria-label': 'Plus' }));

// Met à jour textes et boutons selon la phase, sans redessiner la partition.
function peindre() {
  if (!V) return;
  const { ex, el, phase, regle, aff } = V, et = etat(ex, journalDe(ex.id)), t = et.tons.find((x) => x.q === V.q), rev = V.genre === 'revision';
  V.t = t; const enJeu = phase !== 'repos' && phase !== 'gagne', titre = ex.nom + ', en ' + nomTon(V.q, ex.mode), main = MAINS[ex.partition.mains];
  document.body.classList.toggle('en-jeu', enJeu);
  el.haut.textContent = enJeu || phase === 'gagne' ? titre : { revision: 'Révision', exercice: 'Exercice', choisi: 'Exercice choisi' }[V.genre];
  el.arret.hidden = !enJeu;
  const b = V.bilan, parcours = 'Tonalité ' + (t.i + 1) + ' sur 12, tempo visé ' + et.vise;
  let grand = titre, petit = rev ? main + ', à ' + et.vise + ' bpm. Une fois sans erreur suffit.' : regle ? main + '. Choisis tes réglages, puis laisse-toi guider.' : main + '. Tu reprends à ' + t.tempo + ' bpm.';
  if (phase === 'decompte') { grand = String(V.compte || 1); petit = 'Prépare-toi, ' + V.tempo + ' bpm'; }
  if (phase === 'joue') { grand = V.tempo + ' bpm'; petit = rev ? main : parcours; }
  if (phase === 'juger') { grand = 'Alors ?'; petit = 'Ton clavier n\'est pas branché : à toi de juger.'; }
  if (phase === 'resultat') { const reste = SERIE - t.serie; grand = b.ok ? 'Juste' : b.manquees.length + b.enTrop.length === 0 ? 'Raté' : titreFaute(b); petit = b.ok ? (reste === 1 ? 'Encore une fois' : 'Encore ' + reste + ' fois de suite') + rythme(b) : (detailFaute(b) + ' On recommence.').trim(); }
  if (phase === 'tempo') { grand = 'On passe à ' + t.tempo; petit = V.tempo + ' bpm réussi.'; }
  if (phase === 'ton') { grand = 'Maintenant en ' + nomTon(V.q, ex.mode); petit = nomTonCourt(V.avant, ex.mode) + ' validé. Plus que ' + pluriel(12 - et.nbValides, 'tonalité', 'tonalités') + '.'; }
  if (phase === 'gagne') { grand = rev ? 'Révision réussie' : 'Les 12 tonalités !'; petit = rev ? 'Toujours en place.' : 'Exercice validé. Il ne reste qu\'à le placer dans un vrai morceau.'; }
  el.grand.textContent = grand; el.grand.className = phase === 'decompte' ? 'compte' : grand.length > 26 ? 'long' : ''; el.petit.textContent = petit;
  const pleins = phase === 'gagne' || phase === 'tempo' ? SERIE : regle ? 0 : t.serie;
  el.serie.replaceChildren(rev ? '' : carres(pleins, SERIE, pleins + ' réussites de suite sur ' + SERIE));
  const a = [];
  if (phase === 'repos') a.push(midi.etat === 'a-connecter' ? bouton('Connecter mon clavier', async () => { await connecter(); peindre(); }, 'second') : null, bouton(rev ? 'Jouer' : regle && !et.lance ? 'Commencer' : 'Continuer', demarrer, 'principal'));
  if (phase === 'juger') a.push(bouton('Raté', () => juger(false), 'second'), bouton('Réussi', () => juger(true), 'principal'));
  if (phase === 'gagne') a.push(rev ? '' : bouton('Placer dans un morceau', () => { location.hash = 'progres/' + ex.id; }, 'second'), bouton('Passer à la suite', suite, 'principal'));
  el.actions.replaceChildren(...a.filter(Boolean));
  el.outils.replaceChildren(...(phase !== 'repos' ? [] : [
    regle && reglageTempo('depart', 'Départ'), regle && reglageTempo('vise', 'Visé'),
    regle && h('div', { classe: 'affichage', role: 'group', 'aria-label': 'Affichage' },
      bascule('Partition', aff.partition, () => changerAffichage(aff.partition ? { partition: false } : { partition: true, accords: true })),
      bascule('Accords', aff.accords || aff.partition, () => changerAffichage(aff.accords || aff.partition ? { accords: false, partition: false } : { accords: true })),
      bascule('Clavier', aff.clavier, () => changerAffichage({ clavier: !aff.clavier }))),
    bouton(V.ecoute ? 'Couper' : 'Écouter', ecouter, 'lien'),
    !regle && !rev && bouton('Changer les réglages', () => { arreter(); V.regle = true; peindre(); }, 'lien'),
    ex.lien && h('a', { href: ex.lien, target: '_blank', rel: 'noopener' }, 'Source'),
    bouton('Passer à la suite', suite, 'lien'),
  ].filter(Boolean)));
}
const bascule = (texte, actif, action) => bouton(texte, action, 'bascule', { 'aria-pressed': String(!!actif) });
function titreFaute(b) { const n = Math.max(b.manquees.length, b.enTrop.length); return n === 1 ? 'Une fausse note' : n + ' fausses notes'; }
function detailFaute(b) {
  const f = b.enTrop.find((x) => x.visee && !x.visee.jouee);
  if (f) return 'Mesure ' + (f.visee.m + 1) + ' : ' + nomMidi(f.pitch) + ' au lieu de ' + nomTpc(f.visee.tpc) + '.';
  if (b.manquees.length) return 'Mesure ' + (b.manquees[0].m + 1) + ' : ' + nomTpc(b.manquees[0].tpc) + ' manque.';
  if (b.enTrop.length) return nomMidi(b.enTrop[0].pitch) + ' en trop.';
  return '';
}
function rythme(b) {
  if (b.tot) return '. Tu joues un peu en avance.';
  if (b.tard) return '. Tu joues un peu en retard.';
  return b.decalees ? '. Rythme : ' + pluriel(b.decalees, 'note décalée', 'notes décalées') + '.' : '.';
}

// --- Jeu ---
function mesureInfo(ex) {
  const m = ex.partition.mesures[0], temps = m.den === 8 && m.num % 3 === 0 ? 1.5 : 4 / m.den; // durée d'un temps, en noires
  return { temps, parMesure: Math.round(m.num * 4 / m.den / temps) };
}
async function demarrer() {
  const moi = V; arreter(); audio(); document.activeElement?.blur?.();
  if (V.regle) { // les réglages sont figés au lancement
    V.regle = false;
    const { ex, depart, vise, aff } = V, et = etat(ex, journalDe(ex.id));
    if (!et.lance || et.depart !== depart || et.vise !== vise || JSON.stringify(et.affichage) !== JSON.stringify(aff)) { await noter({ type: 'parcours', sur: ex.id, depart, vise, affichage: aff }); await regler(aff); }
    if (V !== moi) return;
    couper();
  }
  const et = etat(V.ex, journalDe(V.ex.id));
  V.tempo = V.genre === 'revision' ? et.vise : et.tons.find((x) => x.q === V.q).tempo; V.bilan = null; montrerFautes();
  lancer(audio().currentTime + 0.25);
}
function lancer(t0) {
  const moi = V, ac = audio(), { temps, parMesure } = mesureInfo(V.ex), sTemps = 60 / V.tempo, sNoire = sTemps / temps;
  const depart = t0 + parMesure * sTemps, p = V.ex.partition, dm = p.mesures[p.mesures.length - 1];
  const longueur = (dm.debut + dm.longueur) / 480 * sNoire, nbTemps = Math.ceil(longueur / sTemps - 0.01);
  const j = V.essai = { sons: [], minuteurs: [], debut: Date.now() };
  for (let i = 0; i < parMesure + nbTemps; i++) j.sons.push(clic(t0 + i * sTemps, i % parMesure === 0));
  const h0 = versHorloge(depart), plus = (ms, f) => j.minuteurs.push(setTimeout(() => { if (V === moi && V.essai === j) f(); }, ms));
  j.h0 = h0; V.phase = 'decompte'; V.compte = 1; V.bilan = null; V.clavier.effacer(); montrerFautes(); viser(0); peindre();
  for (let i = 1; i < parMesure; i++) plus(h0 - parMesure * sTemps * 1000 + i * sTemps * 1000 - performance.now(), () => { V.compte = i + 1; if (V.phase === 'decompte') peindre(); });
  const ms = V.notes.map((n) => ({ ...n, t: n.t * sNoire * 1000 }));
  j.ecoute = new Ecoute(ms, sTemps * 1000, V.ex.libre);
  midi.surNote = (n, t) => {
    if (V !== moi || V.essai !== j || j.fini) return;
    const r = j.ecoute.jouer(n, t - h0); if (r.type === 'ignoree') return;
    V.clavier.marquer(r.pitch, r.type === 'juste' ? 'juste' : 'faux');
  };
  midi.surRelache = (n) => { if (V === moi) V.clavier.marquer(n - (j.ecoute.octave || 0), ''); };
  plus(h0 - performance.now() - 120, () => {
    V.phase = 'joue'; peindre(); let vue = -1;
    const pas = () => {
      if (V !== moi || V.essai !== j || j.fini) return;
      const t = performance.now() - h0 + 40; let i = 0;
      while (i + 1 < ms.length && ms[i + 1].t <= t) i++;
      if (i !== vue) { vue = i; viser(i); }
      requestAnimationFrame(pas);
    };
    pas();
  });
  const dernier = ms[ms.length - 1].t;
  const verdict = Math.max(dernier + j.ecoute.fenetre, Math.min(longueur * 1000, dernier + sTemps * 2000));
  plus(h0 - performance.now() + verdict, () => conclure(j, ms, depart + nbTemps * sTemps, parMesure * sTemps));
}
async function conclure(j, ms, finMesure, uneMesure) {
  j.fini = true; V.secondes = Math.round((Date.now() - j.debut) / 1000);
  if (midi.etat !== 'branche') { V.phase = 'juger'; viser(-1); peindre(); return; }
  const b = j.ecoute.bilan();
  if (!b.jouees && !j.ecoute.enTrop.length) { arreter(); peindre(); V.el.petit.textContent = 'Je n\'ai rien entendu, alors j\'ai arrêté. Vérifie que ton clavier est allumé.'; return; }
  await retenir(b);
  enchainer(j, finMesure + uneMesure, uneMesure);
}
// Relance tout seul : les mains restent sur le clavier. Un peu plus de temps pour lire une nouvelle tonalité.
const PAUSES = { resultat: 1.2, tempo: 2, ton: 5 };
function enchainer(j, t, uneMesure) {
  if (!V || V.essai !== j || !PAUSES[V.phase]) return;
  while (t < audio().currentTime + PAUSES[V.phase]) t += uneMesure;
  lancer1(j, t);
}
function lancer1(j, t) { j.minuteurs.push(setTimeout(() => { if (V && V.essai === j) { V.tempo = V.genre === 'revision' ? V.tempo : V.t.tempo; lancer(t); } }, Math.max(0, (t - audio().currentTime - 0.15) * 1000))); }
async function retenir(b) {
  const { ex, q, tempo } = V, revue = V.genre === 'revision' || undefined, avant = etat(ex, journalDe(ex.id)).tons.find((x) => x.q === q);
  V.bilan = b;
  await noter({ type: 'essai', sur: ex.id, ton: q, tempo, ok: b.ok, s: V.secondes, f: b.manquees.length ? b.manquees.map((n) => V.notes.findIndex((x) => x.id === n.id)) : undefined, d: b.jouees ? Math.round(b.moyenne) : undefined, revue });
  if (!V) return;
  const et = etat(ex, journalDe(ex.id)), t = et.tons.find((x) => x.q === q);
  V.phase = revue ? (b.ok ? 'gagne' : 'resultat') : et.valide ? 'gagne' : t.valide ? 'ton' : t.tempo > avant.tempo ? 'tempo' : 'resultat';
  if (V.phase === 'gagne') couper();
  if (V.phase === 'ton') { V.avant = q; V.bilan = null; chargerTon(choisirTon(et).q); peindre(); return; }
  montrerFautes();
  const f = b.enTrop?.find((x) => x.visee && !x.visee.jouee);
  viser(-1); V.clavier.effacer();
  if (f) { V.clavier.viser([f.visee.pitch]); V.clavier.marquer(f.pitch, 'faux'); }
  peindre();
}
async function juger(ok) {
  const j = V.essai; await retenir({ ok, manquees: [], enTrop: [], jouees: 0, moyenne: 0, decalees: 0 });
  if (V?.phase === 'resultat') lancer(audio().currentTime + 0.6); else enchainer(j, audio().currentTime, 0.5);
}
function couper() { const j = V?.essai; if (!j) return; j.minuteurs.forEach(clearTimeout); j.sons.forEach((o) => { try { o.stop(); } catch (e) { /* déjà arrêté */ } }); j.fini = true; V.essai = null; }
function arreter() {
  if (V) { couper(); clearTimeout(V.finEcoute); V.ecoute = null; if (V.phase !== 'repos') { V.phase = 'repos'; V.bilan = null; V.clavier.effacer(); montrerFautes(); viser(0); } }
  midi.surNote = midi.surRelache = null; document.body.classList.remove('en-jeu');
}
function ecouter() {
  if (V.ecoute) { arreter(); peindre(); return; }
  arreter(); const ac = audio(), t0 = ac.currentTime + 0.15, { temps } = mesureInfo(V.ex), noire = 60 / (V.regle ? V.depart : V.genre === 'revision' ? V.vise : V.t.tempo) / temps, sons = [];
  V.notes.forEach((n) => sons.push(...son(n.pitch, t0 + n.t * noire, Math.max(0.12, n.d * noire * 0.92))));
  V.ecoute = true; V.essai = { sons, minuteurs: [] }; const moi = V;
  V.finEcoute = setTimeout(() => { if (V === moi) { V.ecoute = null; V.essai = null; peindre(); } }, (Math.max(...V.notes.map((n) => n.t + n.d)) * noire + 0.4) * 1000);
  peindre();
}
export function quitter() { arreter(); V = null; }
export const occupee = () => !!(V && (V.essai || V.phase !== 'repos'));
export function surClavier() { if (V && V.phase === 'repos') peindre(); }
function touche(e) {
  if (document.body.dataset.page !== 'entrainement' || !V || /INPUT|SELECT|TEXTAREA|BUTTON|A/.test(document.activeElement?.tagName || '')) return;
  if (e.code === 'Space') { e.preventDefault(); if (V.phase === 'repos') demarrer(); else if (V.essai) { arreter(); peindre(); } }
  if (e.code === 'Escape') { arreter(); peindre(); }
}
addEventListener('keydown', touche);
let attenteTaille; addEventListener('resize', () => { clearTimeout(attenteTaille); attenteTaille = setTimeout(() => { if (V && !V.essai) { dessinerPanneau(); montrerFautes(); } }, 250); });
