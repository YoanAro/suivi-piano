// Compare ce qui est joué à ce qui est attendu. Aucun accès à l'écran : facile à tester.
export class Ecoute {
  // attendues : [{id, pitch, t (ms), m}], temps : durée d'un temps en ms, libre : l'autre main joue ce qu'elle veut
  constructor(attendues, temps, libre) {
    this.notes = attendues.map((n) => ({ ...n, jouee: false, delta: 0 }));
    this.libre = libre; this.temps = temps;
    this.fenetre = Math.max(0.9 * temps, 350);
    this.octave = null; this.enTrop = [];
  }
  _octave(pitch, t) {
    const groupe = this.notes.filter((n) => n.t - this.notes[0].t < 30);
    const meme = groupe.find((n) => (pitch - n.pitch) % 12 === 0);
    if (meme) return pitch - meme.pitch;
    return this.libre ? null : Math.round((pitch - groupe[0].pitch) / 12) * 12;
  }
  jouer(pitch, t) {
    if (!this.notes.length) return { type: 'ignoree' };
    if (this.octave === null) {
      if (t < this.notes[0].t - this.fenetre) return { type: 'ignoree' };
      this.octave = this._octave(pitch, t);
      if (this.octave === null) return { type: 'ignoree' };
    }
    const p = pitch - this.octave;
    const proches = this.notes.filter((n) => !n.jouee && Math.abs(n.t - t) <= this.fenetre).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    const juste = proches.find((n) => n.pitch === p);
    if (juste) { juste.jouee = true; juste.delta = t - juste.t; return { type: 'juste', note: juste, pitch: p }; }
    // Fausse note : on la rattache à la note attendue la plus proche, sans bloquer la suite.
    const visee = proches.find((n) => !n.fausse) || null;
    if (this.libre && (!visee || Math.abs(visee.pitch - p) > 5)) return { type: 'ignoree' };
    if (visee) visee.fausse = p;
    this.enTrop.push({ pitch: p, t, visee });
    return { type: 'fausse', note: visee, pitch: p };
  }
  bilan() {
    const manquees = this.notes.filter((n) => !n.jouee);
    // Main libre : une note de plus n'est pas une faute, sauf si elle remplace la note attendue.
    const enTrop = this.libre ? this.enTrop.filter((x) => x.visee && !x.visee.jouee) : this.enTrop;
    const jouees = this.notes.filter((n) => n.jouee);
    const moyenne = jouees.length ? jouees.reduce((s, n) => s + n.delta, 0) / jouees.length : 0;
    const seuil = Math.min(90, this.temps * 0.14);
    return { ok: !manquees.length && !enTrop.length, manquees, enTrop, jouees: jouees.length, moyenne, decalees: jouees.filter((n) => Math.abs(n.delta - moyenne) > seuil).length, tot: moyenne < -35, tard: moyenne > 35 };
  }
}

// Son : métronome et écoute de l'exercice.
let ac = null;
export function audio() { ac ??= new AudioContext({ latencyHint: 'interactive' }); if (ac.state !== 'running') ac.resume(); return ac; }
export function clic(quand, fort, volume = 1) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = fort ? 1600 : 1050; g.gain.setValueAtTime(0.22 * volume, quand); g.gain.exponentialRampToValueAtTime(0.001, quand + 0.045);
  o.connect(g).connect(ac.destination); o.start(quand); o.stop(quand + 0.05); return o;
}
export function son(pitch, quand, duree) {
  const f = 440 * 2 ** ((pitch - 69) / 12), g = ac.createGain(), sons = [];
  g.gain.setValueAtTime(0, quand); g.gain.linearRampToValueAtTime(0.13, quand + 0.008); g.gain.exponentialRampToValueAtTime(0.03, quand + Math.max(duree, 0.1)); g.gain.linearRampToValueAtTime(0, quand + duree + 0.08);
  g.connect(ac.destination);
  for (const [k, v] of [[1, 1], [2, 0.35], [3, 0.12]]) { const o = ac.createOscillator(), h = ac.createGain(); o.frequency.value = f * k; h.gain.value = v; o.connect(h).connect(g); o.start(quand); o.stop(quand + duree + 0.1); sons.push(o); }
  return sons;
}
// Convertit un instant du son en instant de l'horloge de la page (celle du clavier MIDI), retard de sortie compris.
export function versHorloge(quand) { return performance.now() + (quand - ac.currentTime + (ac.outputLatency || ac.baseLatency || 0)) * 1000; }
