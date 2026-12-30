import { h } from './dom.js';
import { D, ouvrir, regler, enregistrer, reprendreCopie, surChangement } from './donnees.js';
import { midi, reconnecter } from './midi.js';
import { VERSION } from './version.js';
import * as entrainement from './pages/entrainement.js';
import * as exercices from './pages/exercices.js';
import * as morceaux from './pages/morceaux.js';
import * as progres from './pages/progres.js';
import * as reglages from './pages/reglages.js';
import { amorcer } from './amorce.js';

const PAGES = { entrainement: ['Entrainement', entrainement], exercices: ['Exercices', exercices], morceaux: ['Morceaux', morceaux], progres: ['Progrès', progres], reglages: ['Réglages', reglages] };
const $ = (id) => document.getElementById(id);
let active = null;

function lire() { const [p, ...r] = location.hash.slice(1).split('/'); return PAGES[p] ? [p, r] : ['entrainement', []]; }
export function aller(hash) { if (location.hash === '#' + hash) afficher(); else location.hash = hash; }
function afficher() {
  const [nom, reste] = lire();
  active?.quitter?.();
  active = PAGES[nom][1];
  $('menu').replaceChildren(...Object.entries(PAGES).map(([k, [t]]) => h('a', { href: '#' + k, 'aria-current': k === nom ? 'page' : null }, t)));
  document.body.dataset.page = nom;
  document.title = PAGES[nom][0] + ' · Suivi piano';
  $('page').replaceChildren(); scrollTo(0, 0);
  active.afficher($('page'), reste);
  appliquerMiseAJour();
}
function theme() { document.documentElement.dataset.nuit = D.reglages.nuit ? '1' : ''; }
function alerte() {
  const c = D.copie, a = $('alerte');
  a.replaceChildren();
  if (c.etat === 'pause') a.append('La sauvegarde automatique est en pause. ', h('button', { type: 'button', onclick: () => reprendreCopie(true) }, 'Reprendre'));
  else if (c.etat === 'erreur') a.append('La sauvegarde dans « ' + c.nom + ' » a échoué. ', h('a', { href: '#reglages' }, 'Voir les réglages'));
}

// Hors ligne et mises à jour : la nouvelle version s'applique dès que rien n'est en cours.
let miseAJour = false;
function appliquerMiseAJour() { if (miseAJour && !active?.occupee?.()) location.reload(); }
if ('serviceWorker' in navigator) {
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { miseAJour = true; appliquerMiseAJour(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}

(async () => {
  try { if (!await ouvrir()) { await amorcer(); await regler({ nuit: false, partition: true, accords: true, clavier: true }); } }
  catch (e) { $('page').append(h('h1', {}, 'Impossible d\'ouvrir tes données'), h('p', {}, e.message)); console.error(e); return; }
  theme();
  surChangement((quoi) => { if (quoi === 'reglages' || quoi === 'tout') theme(); if (quoi === 'copie') alerte(); if (quoi === 'tout' && !active?.occupee?.()) afficher(); });
  midi.surEtat = () => active?.surClavier?.();
  addEventListener('hashchange', afficher);
  afficher();
  navigator.storage?.persist?.();
  reconnecter();
  reprendreCopie(false).catch((e) => { D.copie = { ...D.copie, etat: 'erreur', erreur: e.message }; alerte(); });
})();
export { VERSION };
