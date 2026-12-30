import { h, bouton, pluriel } from '../dom.js';
import { D, regler, choisirDossier, reprendreCopie, copierMaintenant, toutExporter, fusionner, surChangement } from '../donnees.js';
import { midi, connecter } from '../midi.js';
import { VERSION } from '../version.js';

let el, info, fin;
export function afficher(e) { el = e; fin = surChangement((q) => { if (q === 'copie' && el) peindre(); }); info = ''; peindre(); }
export function quitter() { fin?.(); el = null; }
export function surClavier() { if (el) peindre(); }
const dire = (t) => { info = t; if (el) peindre(); };
const bilan = (b) => (b && b.exercices + b.morceaux + b.journal ? 'Récupéré : ' + pluriel(b.exercices, 'exercice', 'exercices') + ', ' + pluriel(b.morceaux, 'morceau', 'morceaux') + ', ' + pluriel(b.journal, 'essai', 'essais') + '.' : '');

function peindre() {
  if (!el) return;
  const c = D.copie, essayer = (f) => async () => { try { dire(await f() || ''); } catch (e) { if (e.name !== 'AbortError') dire('Ça n\'a pas marché : ' + e.message); } };
  const texte = { aucune: 'Aucun dossier choisi. Tes données ne sont que dans Chrome : choisis un dossier pour ne rien perdre.', ok: 'Copie à jour dans « ' + c.nom + ' »' + (c.date ? ', à ' + new Date(c.date).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) : '') + '.', pause: 'En pause. Chrome demande ton accord pour écrire dans « ' + c.nom + ' ».', erreur: 'La copie dans « ' + c.nom + ' » a échoué : ' + c.erreur }[c.etat];
  const clavier = { branche: 'Branché : ' + midi.nom + '.', absent: 'Aucun clavier branché. Vérifie le câble USB et que ton clavier est allumé.', refuse: 'Chrome bloque l\'accès. Clique sur l\'icône à gauche de l\'adresse et autorise les appareils MIDI.', impossible: 'Ce navigateur ne lit pas les claviers. Utilise Chrome.', 'a-connecter': 'Pas encore connecté.', inconnu: '…' }[midi.etat];
  const fichier = h('input', { type: 'file', accept: '.json', hidden: true, id: 'restaurer', onchange: essayer(async () => { const f = fichier.files[0]; if (!f) return; const s = JSON.parse(await f.text()); if (s.application !== 'suivi-piano') throw new Error('ce fichier ne vient pas de Suivi piano.'); return bilan(await fusionner(s)) || 'Tout était déjà là.'; }) });
  el.replaceChildren(h('h1', {}, 'Réglages'), h('p', { classe: 'avis', role: 'status' }, info),
    h('h2', {}, 'Sauvegarde'), h('p', {}, texte),
    h('div', { classe: 'rangee' }, c.etat === 'pause' && bouton('Reprendre', essayer(() => reprendreCopie(true)), 'principal'), bouton(c.nom ? 'Changer de dossier' : 'Choisir un dossier', essayer(async () => bilan(await choisirDossier())), c.nom ? 'second' : 'principal'), (c.etat === 'ok' || c.etat === 'erreur') && bouton('Copier maintenant', essayer(copierMaintenant), 'second')),
    h('p', {}, 'Sur un autre ordinateur, choisis ce même dossier : l\'application y reprend tout.'),
    h('div', { classe: 'rangee' }, bouton('Télécharger une copie', () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(toutExporter())], { type: 'application/json' })), download: 'suivi-piano-' + new Date().toLocaleDateString('fr-CA') + '.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'lien'), bouton('Restaurer une copie', () => fichier.click(), 'lien'), fichier),
    h('h2', {}, 'Clavier'), h('p', {}, clavier), midi.etat !== 'branche' && midi.etat !== 'impossible' ? bouton('Connecter mon clavier', async () => { await connecter(); }, 'principal') : '',
    h('h2', {}, 'Affichage'), h('div', { classe: 'rangee' }, bouton('Mode nuit', async () => { await regler({ nuit: !D.reglages.nuit }); peindre(); }, 'bascule', { 'aria-pressed': String(!!D.reglages.nuit) })),
    h('p', { classe: 'espace' }, 'Version ' + VERSION + '. Partitions dessinées avec Verovio.'));
}
