// Petits outils d'affichage. Le texte passe toujours par textContent : jamais de HTML venu d'un fichier.
export function h(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'classe') e.className = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat(3).filter((x) => x != null && x !== false));
  return e;
}
export const bouton = (texte, action, classe = '', props = {}) => h('button', { type: 'button', classe, onclick: action, ...props }, texte);
export const jours = (t) => new Date(t).setHours(0, 0, 0, 0);
export function duree(s) { const m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); }
export const pluriel = (n, un, plusieurs) => n + ' ' + (n > 1 ? plusieurs : un);
export function carres(n, total, texte) {
  return h('span', { classe: 'carres', role: 'img', 'aria-label': texte || n + ' sur ' + total }, Array.from({ length: total }, (_, i) => h('i', { classe: i < n ? 'plein' : '' })));
}
