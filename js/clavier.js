import { h } from './dom.js';
const BLANCHES = [0, 2, 4, 5, 7, 9, 11];
export class Clavier {
  constructor(min, max) {
    let bas = Math.floor(min / 12) * 12, haut = Math.ceil((max + 1) / 12) * 12;
    if (haut - bas < 24) { if (min - bas < haut - max) bas -= 12; else haut += 12; }
    this.touches = new Map();
    const blanches = [], noires = [];
    for (let n = bas; n < haut; n++) (BLANCHES.includes(n % 12) ? blanches : noires).push(n);
    this.el = h('div', { classe: 'clavier', 'aria-hidden': 'true' });
    this.el.style.setProperty('--n', blanches.length);
    blanches.forEach((n) => { const t = h('b'); this.touches.set(n, t); this.el.append(t); });
    noires.forEach((n) => { const t = h('s'); t.style.left = (blanches.indexOf(n - 1) + 1) * 100 / blanches.length + '%'; this.touches.set(n, t); this.el.append(t); });
  }
  viser(notes) { this.touches.forEach((t, n) => t.classList.toggle('vise', notes.includes(n))); }
  marquer(n, classe) { const t = this.touches.get(n); if (t) { t.classList.remove('juste', 'faux'); if (classe) t.classList.add(classe); } }
  effacer() { this.touches.forEach((t) => { t.className = ''; }); }
}
