import { h, bouton, carres } from '../dom.js';
import { D, enregistrer, noter, journalDe } from '../donnees.js';
import { etatMorceau } from '../progres.js';
import { nomTon, nomTonCourt, cycle } from '../musique.js';

export function afficher(el, [id]) {
  const m = D.morceaux.find((x) => x.id === id);
  if (m) fiche(el, m); else if (id === 'ajouter') formulaire(el, { nom: '', armure: 0, mode: 'majeur', bassiste: false, chanteur: false }); else liste(el);
}
export const formation = (m) => (m.bassiste && m.chanteur ? 'Avec bassiste et chanteur' : m.bassiste ? 'Avec bassiste' : m.chanteur ? 'Avec chanteur' : 'Seul');
function liste(el) {
  el.append(h('div', { classe: 'entete' }, h('h1', {}, 'Morceaux'), h('a', { classe: 'bouton', href: '#morceaux/ajouter' }, 'Ajouter un morceau')),
    D.morceaux.length ? h('ul', { classe: 'liste' }, [...D.morceaux].sort((a, b) => a.cree - b.cree).map((m) => {
      const e = etatMorceau(m, journalDe(m.id), m), n = e.etapes.filter((x) => x.fait).length;
      return h('li', {}, h('div', { classe: 'nom' }, h('a', { href: '#morceaux/' + m.id }, m.nom), h('span', {}, formation(m) + ' · ' + (e.suivante ? 'À faire : ' + e.suivante.nom.toLowerCase() : e.tons.filter((t) => t.fait).length + ' tonalités sur 12'))), carres(n, e.etapes.length));
    })) : h('p', {}, 'Ajoute ton premier standard.'));
}
function fiche(el, m) {
  const refaire = () => { const n = D.morceaux.find((x) => x.id === m.id); el.replaceChildren(); fiche(el, n); };
  const e = etatMorceau(m, journalDe(m.id), m);
  const basculer = async (x) => { await noter({ type: 'etape', sur: m.id, etape: x.id, fait: !x.fait }); refaire(); };
  const regle = (cle, texte) => bouton(texte, async () => { await enregistrer('morceaux', { ...m, [cle]: !m[cle] }); refaire(); }, 'bascule', { 'aria-pressed': String(!!m[cle]) });
  const places = D.exercices.filter((x) => journalDe(x.id).some((j) => j.type === 'place' && j.morceau === m.id));
  el.append(h('p', {}, h('a', { href: '#morceaux' }, 'Morceaux')), h('h1', {}, m.nom), h('p', {}, 'En ' + nomTon(m.armure, m.mode)),
    h('h2', {}, 'Je joue avec'), h('div', { classe: 'rangee' }, regle('bassiste', 'Un bassiste'), regle('chanteur', 'Un chanteur')), h('p', {}, [m.bassiste && 'Le bassiste joue les fondamentales, laisse-les-lui.', m.chanteur && 'Le chanteur a la mélodie, accompagne-le.'].filter(Boolean).join(' ') || 'Personne : tu joues seul.'),
    h('h2', {}, 'Étapes'), h('ul', { classe: 'etapes' }, e.etapes.map((x) => h('li', {}, bouton([h('i', { classe: 'case' }), x.nom], () => basculer(x), 'etape' + (x.fait ? ' fait' : ''), { 'aria-pressed': String(x.fait) })))),
    h('h2', {}, 'Dans les 12 tonalités'), h('div', { classe: 'tons' }, e.tons.map((t) => bouton(nomTonCourt(t.q, m.mode), () => basculer(t), 'bascule', { 'aria-pressed': String(t.fait) }))),
    places.length ? [h('h2', {}, 'Exercices placés ici'), h('p', {}, places.map((x) => x.nom).join(', '))] : '',
    h('p', { classe: 'espace' }, bouton('Modifier le morceau', () => { el.replaceChildren(); formulaire(el, m); }, 'lien')));
}
function formulaire(el, m) {
  const nom = h('input', { type: 'text', id: 'm-nom', value: m.nom, maxlength: '80' }), mode = h('select', { id: 'm-mode' }, ['majeur', 'mineur'].map((x) => h('option', { value: x, selected: x === m.mode }, x)));
  const ton = h('select', { id: 'm-ton' }), err = h('p', { classe: 'avis', role: 'alert' });
  const remplir = () => { const v = ton.value === '' ? m.armure : +ton.value; ton.replaceChildren(...cycle(0).sort((a, b) => a - b).map((q) => h('option', { value: String(q), selected: q === v }, nomTon(q, mode.value)))); };
  remplir(); mode.onchange = remplir;
  el.append(h('h1', {}, m.id ? 'Modifier' : 'Nouveau morceau'), h('form', { onsubmit: async (e) => { e.preventDefault(); if (!nom.value.trim()) { err.textContent = 'Donne le titre du morceau.'; nom.focus(); return; } const o = await enregistrer('morceaux', { ...m, nom: nom.value.trim(), armure: +ton.value, mode: mode.value }); location.hash = 'morceaux/' + o.id; if (m.id) { el.replaceChildren(); fiche(el, o); } } },
    h('div', { classe: 'champ' }, h('label', { for: 'm-nom' }, 'Titre'), nom), h('div', { classe: 'champ' }, h('label', { for: 'm-ton' }, 'Tonalité d\'origine'), ton), h('div', { classe: 'champ' }, h('label', { for: 'm-mode' }, 'Mode'), mode), err,
    h('div', { classe: 'rangee' }, h('button', { type: 'submit', classe: 'principal' }, 'Enregistrer'), h('a', { href: '#morceaux' }, 'Annuler'),
      m.id && bouton('Supprimer', async (e) => { const b = e.currentTarget; if (b.dataset.sur) { await enregistrer('morceaux', { ...m, supprime: true }); location.hash = 'morceaux'; } else { b.dataset.sur = 1; b.textContent = 'Confirmer la suppression'; } }, 'lien danger'))));
}
