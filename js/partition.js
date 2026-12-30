// Dessin de la partition (moteur Verovio) et liste des notes attendues.
import { DIV, lettre, octaveDe, transposer, accordTexte } from './musique.js';

const ech = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function versMusicXML(part, armure, dec) {
  const alterArmure = {}; 'CDEFGAB'.split('').forEach((c) => { alterArmure[c] = 0; });
  'FCGDAEB'.slice(0, Math.max(armure, 0)).split('').forEach((c) => { alterArmure[c] = 1; });
  'BEADGCF'.slice(0, Math.max(-armure, 0)).split('').forEach((c) => { alterArmure[c] = -1; });
  const TYPES = { breve: 'breve', whole: 'whole', half: 'half', quarter: 'quarter', eighth: 'eighth', '16th': '16th', '32nd': '32nd', '64th': '64th' };
  const mesures = part.mesures.map((mes, im) => {
    let x = '', precedente = im ? part.mesures[im - 1] : null;
    if (!im || mes.num !== precedente.num || mes.den !== precedente.den) {
      x += '<attributes>' + (im ? '' : `<divisions>${DIV}</divisions><key><fifths>${armure}</fifths></key>`) + `<time><beats>${mes.num}</beats><beat-type>${mes.den}</beat-type></time>`;
      if (!im) x += `<staves>${part.portees}</staves>` + part.clefs.map((c, i) => `<clef number="${i + 1}"><sign>${c[0] === 'F' ? 'F' : 'G'}</sign><line>${c[0] === 'F' ? 4 : 2}</line></clef>`).join('');
      x += '</attributes>';
    }
    let curseur = mes.debut;
    const aller = (t) => { const e = Math.round(t - curseur); curseur = t; return !e ? '' : e > 0 ? `<forward><duration>${e}</duration></forward>` : `<backup><duration>${-e}</duration></backup>`; };
    for (const a of part.accords.filter((a) => a.m === im)) {
      const txt = accordTexte(a, dec);
      if (!/^[A-G]/.test(txt)) continue;
      x += aller(a.t) + `<harmony><root><root-step>${txt[0]}</root-step></root><kind text="${ech(txt.slice(1))}">other</kind></harmony>`;
    }
    const alterations = {}; // rappel des altérations déjà écrites dans la mesure, par portée
    const parVoix = {};
    part.notes.filter((n) => n.m === im).forEach((n) => { (parVoix[n.p * 4 + n.v] ??= []).push(n); });
    // Les altérations dépendent de l'ordre du temps, pas de l'ordre des voix.
    const signes = new Map();
    part.notes.filter((n) => n.m === im && n.hauteurs).sort((a, b) => a.t - b.t).forEach((n) => n.hauteurs.forEach((h0, j) => {
      const h = transposer(h0, dec), { step, alter } = lettre(h.tpc), c = n.p + step + octaveDe(h.pitch, h.tpc);
      if (h0.lieAvant) return;
      if ((alterations[c] ?? alterArmure[step]) !== alter) signes.set(n.id + '_' + j, { 0: 'natural', 1: 'sharp', '-1': 'flat', 2: 'double-sharp', '-2': 'flat-flat' }[alter]);
      alterations[c] = alter;
    }));
    for (const k of Object.keys(parVoix).sort((a, b) => a - b)) {
      const liste = parVoix[k], ligatures = grouper(liste, mes);
      liste.forEach((n, i) => {
        x += aller(n.t);
        const nolet = n.nolet, prec = liste[i - 1], suiv = liste[i + 1];
        const modif = nolet ? `<time-modification><actual-notes>${nolet.n}</actual-notes><normal-notes>${nolet.pour}</normal-notes></time-modification>` : '';
        const queue = `<voice>${+k + 1}</voice>` + (TYPES[n.type] ? `<type>${TYPES[n.type]}</type>` : '') + '<dot/>'.repeat(n.points);
        let nota = '';
        if (nolet && (!prec || prec.nolet?.id !== nolet.id)) nota += '<tuplet type="start" bracket="no"/>';
        if (nolet && (!suiv || suiv.nolet?.id !== nolet.id)) nota += '<tuplet type="stop"/>';
        if (!n.hauteurs) x += `<note><rest${n.type === 'measure' ? ' measure="yes"' : ''}/><duration>${Math.round(n.d)}</duration>${queue}${modif}<staff>${n.p + 1}</staff>${nota ? `<notations>${nota}</notations>` : ''}</note>`;
        else n.hauteurs.forEach((h0, j) => {
          const h = transposer(h0, dec), { step, alter } = lettre(h.tpc), s = signes.get(n.id + '_' + j);
          const liens = (h0.lieAvant ? '<tied type="stop"/>' : '') + (h0.lieApres ? '<tied type="start"/>' : '');
          const tout = (j ? '' : nota) + liens;
          x += `<note id="${n.id}_${j}">${j ? '<chord/>' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octaveDe(h.pitch, h.tpc)}</octave></pitch><duration>${Math.round(n.d)}</duration>`
            + (h0.lieAvant ? '<tie type="stop"/>' : '') + (h0.lieApres ? '<tie type="start"/>' : '')
            + queue + (s ? `<accidental>${s}</accidental>` : '') + modif + `<staff>${n.p + 1}</staff>`
            + (ligatures[i] && !j ? `<beam number="1">${ligatures[i]}</beam>` : '') + (tout ? `<notations>${tout}</notations>` : '') + '</note>';
        });
        curseur = n.t + n.d;
      });
    }
    x += aller(mes.debut + mes.longueur);
    return `<measure number="${im + 1}">${x}</measure>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name></part-name></score-part></part-list><part id="P1">${mesures.join('')}</part></score-partwise>`;
}

// Regroupe les croches par temps.
function grouper(liste, mes) {
  const temps = mes.den === 8 && mes.num % 3 === 0 ? DIV * 1.5 : DIV;
  const g = liste.map((n) => (n.hauteurs && ['eighth', '16th', '32nd', '64th'].includes(n.type) ? Math.floor((n.t - mes.debut) / temps + 1e-6) : null));
  return g.map((x, i) => {
    if (x == null) return null;
    const a = g[i - 1] === x && i > 0, b = g[i + 1] === x;
    return a && b ? 'continue' : a ? 'end' : b ? 'begin' : null;
  });
}

// Donne un identifiant à chaque note, une fois pour toutes.
export function numeroter(part) { part.notes.forEach((n, i) => { n.id = 'n' + i; }); return part; }

// Notes à jouer : temps en noires depuis le début. Les notes liées ne se rejouent pas.
export function attendues(part, dec, swing) {
  const res = [];
  for (const n of part.notes) {
    if (!n.hauteurs) continue;
    n.hauteurs.forEach((h0, j) => {
      if (h0.lieAvant) return;
      const h = transposer(h0, dec);
      let t = n.t / DIV; const f = t - Math.floor(t + 1e-6);
      if (swing && Math.abs(f - 0.5) < 0.01 && !n.nolet) t += 1 / 6;
      res.push({ id: n.id + '_' + j, pitch: h.pitch, tpc: h.tpc, t, d: n.d / DIV, m: n.m, p: n.p });
    });
  }
  return res.sort((a, b) => a.t - b.t || a.pitch - b.pitch);
}

let moteur = null;
export function preparerMoteur() {
  moteur ??= Promise.all([import('../verovio/verovio.mjs'), import('../verovio/verovio-module.mjs')])
    .then(async ([v, m]) => new v.VerovioToolkit(await m.default()));
  moteur.catch(() => { moteur = null; });
  return moteur;
}
export async function dessiner(part, armure, dec, largeur, echelle) {
  const tk = await preparerMoteur();
  tk.setOptions({ pageWidth: Math.round(largeur * 100 / echelle), pageHeight: 60000, adjustPageHeight: true, scale: echelle, header: 'none', footer: 'none', breaks: 'auto',
    pageMarginLeft: 20, pageMarginRight: 20, pageMarginTop: 30, pageMarginBottom: 20, spacingSystem: 6, svgViewBox: true, justifyVertically: false, minLastJustification: 0 });
  if (!tk.loadData(versMusicXML(part, armure, dec))) throw new Error("La partition n'a pas pu être dessinée.");
  return tk.renderToSVG(1);
}
