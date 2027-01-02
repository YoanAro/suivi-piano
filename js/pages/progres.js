import { h, bouton, carres, duree, jours, pluriel } from '../dom.js';
import { D, noter, journalDe } from '../donnees.js';
import { etat, avance, NIVEAUX } from '../progres.js';
import { nomTonCourt, nomTon } from '../musique.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (b, a, t) => { const e = document.createElementNS(NS, b); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
function roue(ex, et, surTon) {
  const g = s('svg', { viewBox: '-330 -330 660 660', class: 'roue', role: 'group', 'aria-label': 'Roue des 12 tonalités' });
  const pt = (r, a) => (r * Math.sin(a)).toFixed(1) + ' ' + (-r * Math.cos(a)).toFixed(1);
  const part = (r0, r1, a, b) => `M${pt(r0, a)} L${pt(r1, a)} A${r1} ${r1} 0 0 1 ${pt(r1, b)} L${pt(r0, b)} A${r0} ${r0} 0 0 0 ${pt(r0, a)} Z`;
  et.tons.forEach((t, i) => {
    const m = i * Math.PI / 6, a = m - Math.PI / 12 + 0.018, b = m + Math.PI / 12 - 0.018, v = avance(et, t);
    const lien = s('g', { role: 'img', 'aria-label': nomTon(t.q, ex.mode) + ' : ' + (t.valide ? 'validé' : t.meilleur ? t.meilleur + ' bpm réussi' : 'pas encore réussi') });
    lien.append(s('path', { d: part(115, 272, a, b), class: 'fond' }));
    if (v) lien.append(s('path', { d: part(115, 115 + 157 * v, a, b), class: t.valide ? 'valide' : 'encours' }));
    lien.append(s('text', { x: 303 * Math.sin(m), y: -303 * Math.cos(m), 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'ton' }, nomTonCourt(t.q, ex.mode)));
    if (t.meilleur && !t.valide) lien.append(s('text', { x: 232 * Math.sin(m), y: -232 * Math.cos(m), 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'bpm' }, t.meilleur));
    g.append(lien);
  });
  g.append(s('text', { x: 0, y: -8, 'text-anchor': 'middle', class: 'total' }, et.nbValides + ' / 12'), s('text', { x: 0, y: 34, 'text-anchor': 'middle', class: 'legende' }, 'validées'));
  return g;
}
export function afficher(el, [id]) {
  const JOUR = 86400000, auj = jours(Date.now()), parJour = {};
  D.journal.forEach((e) => { if (e.s) parJour[jours(e.t)] = (parJour[jours(e.t)] || 0) + e.s; });
  const lundi = new Date(auj); lundi.setDate(lundi.getDate() - (lundi.getDay() + 6) % 7);
  const semaine = Object.entries(parJour).filter(([j]) => +j >= +lundi).reduce((a, [, v]) => a + v, 0), total = Object.values(parJour).reduce((a, b) => a + b, 0);
  const l = D.exercices.map((e) => ({ e, et: etat(e, journalDe(e.id)) })).sort((a, b) => b.et.dernier - a.et.dernier || a.e.cree - b.e.cree);
  const choisi = l.find((x) => x.e.id === id) || l[0];
  const cal = h('div', { classe: 'calendrier', role: 'img', 'aria-label': 'Travail des 12 dernières semaines' });
  for (let i = 0; i < 84; i++) { const d = new Date(lundi); d.setDate(d.getDate() - 77 + i); const v = parJour[+d] || 0; cal.append(h('i', { classe: +d > auj ? 'futur' : v >= 3000 ? 'n3' : v >= 1200 ? 'n2' : v > 0 ? 'n1' : '', title: d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' }) + ' : ' + (v ? duree(Math.max(v, 60)) : 'rien') })); }
  el.append(h('h1', {}, 'Progrès'));
  if (choisi) {
    const { e, et } = choisi, sel = h('select', { id: 'place-m', 'aria-label': 'Morceau' }, D.morceaux.map((m) => h('option', { value: m.id }, m.nom)));
    el.append(h('div', { classe: 'deux' }, roue(e, et), h('div', {}, h('h2', {}, e.nom), h('ol', { classe: 'niveaux' }, NIVEAUX.slice(1).map((n, i) => h('li', { classe: i < et.niveau ? 'fait' : '' }, h('i', { classe: 'case' }), n))),
      et.valide && !et.place && D.morceaux.length ? h('div', { classe: 'champ' }, h('label', { for: 'place-m' }, 'Dans quel morceau l\'as-tu placé ?'), h('div', { classe: 'rangee' }, sel, bouton('Je l\'ai placé', async () => { await noter({ type: 'place', sur: e.id, morceau: sel.value }); el.replaceChildren(); afficher(el, [e.id]); }, 'principal petit'))) : '',
      et.place ? h('p', {}, 'Placé dans ' + (D.morceaux.find((m) => m.id === et.place)?.nom || 'un morceau') + '.') : '',
      h('p', {}, et.essais ? pluriel(et.essais, 'essai', 'essais') + ', ' + duree(Math.max(60, et.secondes)) + '.' : 'Pas encore travaillé.'), et.valide ? '' : h('p', {}, h('a', { href: '#entrainement/' + e.id }, 'Travailler cet exercice')))));
    if (l.length > 1) el.append(h('h2', {}, 'Tous les exercices'), h('ul', { classe: 'liste' }, l.map((x) => h('li', { classe: x === choisi ? 'choisi' : '' }, h('div', { classe: 'nom' }, h('a', { href: '#progres/' + x.e.id }, x.e.nom), h('span', {}, NIVEAUX[x.et.niveau])), carres(x.et.niveau, 5, 'Niveau ' + x.et.niveau + ' sur 5')))));
  }
  el.append(h('h2', {}, 'Ton travail'), h('p', {}, total ? 'Cette semaine : ' + duree(semaine) + '. Depuis le début : ' + duree(total) + '.' : 'Le calendrier se remplira dès ta première séance.'), cal);
}
