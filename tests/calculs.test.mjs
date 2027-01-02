import {etat,choisirTon,tempos,avance,composerSeance,etatMorceau} from '../js/progres.js';
import {Ecoute} from '../js/jeu.js';
import * as M from '../js/musique.js';
import a from 'node:assert';
const ex={id:'x',armure:0,depart:72,vise:80,ouvert:true}; let t=1e12,J=[]; const E=(ok,ton=0,tempo=72)=>J.push({t:t+=1000,type:'essai',ton,tempo,ok});
a.equal(etat(ex,J).niveau,0); E(true);a.equal(etat(ex,J).niveau,1);E(true);E(false);a.equal(etat(ex,J).tons[0].serie,0);
a.deepEqual(tempos(72,100,4),[72,81,91,100]);a.deepEqual(tempos(72,100,2),[72,100]);a.deepEqual(tempos(90,90,5),[90]);a.deepEqual(tempos(90,92,12),[90,91,92]);
const P=(depart,vise,paliers)=>J.push({t:++t,type:'parcours',depart,vise,paliers,affichage:{}}), trois=(q,v)=>{for(let i=0;i<3;i++)E(true,q,v)}, C=M.cycle(0);
P(72,80);a(!etat(ex,J).lance); P(72,80,3); trois(0,72); let s=etat(ex,J);a(s.lance);a.equal(s.niveau,2);a.deepEqual(s.paliers,[72,76,80]);a.equal(s.palier,0);a.equal(choisirTon(s).q,-1);a.equal(choisirTon(s).tempo,72);
E(true,0,72);a.equal(etat(ex,J).tons[0].meilleur,72);a.equal(choisirTon(etat(ex,J)).q,-1);
for(const q of C.slice(1))trois(q,72); s=etat(ex,J);a.equal(s.palier,1);a.equal(choisirTon(s).q,0);a.equal(choisirTon(s).tempo,76);
E(true,0,76);a.equal(etat(ex,J).tons[0].serie,1);P(72,80,5);s=etat(ex,J);a.equal(s.palier,1);a.equal(choisirTon(s).tempo,74);a.equal(s.tons[0].serie,0);P(72,80,3);
for(const q of C)trois(q,76); trois(0,80); s=etat(ex,J);a.equal(s.niveau,3);a.equal(s.nbValides,1);a(!s.valide);
for(const q of C.slice(1))trois(q,80); s=etat(ex,J);a.equal(s.niveau,4);a(s.aRevoir>t);a(avance(s,s.tons[3])===1);
J.push({t:++t,type:'place',morceau:'m'});a.equal(etat(ex,J).niveau,5);
a.deepEqual(M.cycle(-1).map(q=>M.nomTon(q)).join(' '),'Fa Si♭ Mi♭ La♭ Ré♭ Sol♭ Si Mi La Ré Sol Do');
a.equal(M.nomTon(0,'mineur'),'La mineur');
for(let d=-6;d<6;d++)for(let v=-6;v<6;v++){const x=M.decalage(d,v);a.equal(((x.quintes*7-x.demis)%12+12)%12,0)}
a.equal(M.suffixe('t'),'Δ');a.equal(M.suffixe('-7'),'-7');a.equal(M.suffixe('m7b5'),'-7♭5');a.equal(M.suffixe('maj7'),'Δ');a.equal(M.suffixe('7#9'),'7♯9');a.equal(M.suffixe('07'),'ø');
// écoute
const L=[66,67,70,74,77,81,79,77,81,82,81,79,78,76,75,73,72],T=[.67,1,1.33,1.67,2,2.67,3,3.67,4,4.67,5,5.67,6,6.67,7,7.67,8];
const att=(b)=>L.map((p,i)=>({id:i,pitch:p,t:T[i]*b,m:0}));
for(const b of [833,300]){const j=(f,libre=false)=>{const e=new Ecoute(att(b),b,libre);f(e);return e.bilan()};
const tout=(e,m=(p)=>p,o=0,dt=0)=>L.forEach((p,i)=>e.jouer(m(p,i)+o,T[i]*b+dt));
a(j(e=>tout(e)).ok);a(j(e=>tout(e,undefined,-12)).ok);a(j(e=>tout(e,undefined,0,60)).ok);a(j(e=>tout(e,undefined,0,60)).tard);
let r=j(e=>tout(e,(p,i)=>i===12?77:p));a(!r.ok);a.equal(r.manquees.length,1);a.equal(r.manquees[0].id,12);a.equal(r.enTrop.length,1);
r=j(e=>{L.forEach((p,i)=>i!==5&&e.jouer(p,T[i]*b))});a(!r.ok&&r.manquees.length===1);
r=j(e=>{tout(e);},true);a(r.ok); r=j(e=>{e.jouer(53,0);e.jouer(57,0);tout(e);e.jouer(48,4*b)},true);a(r.ok);
r=j(e=>tout(e,(p,i)=>i===0?65:p));a.equal(r.manquees.length,1);}
const mo={armure:-1};let m=etatMorceau(mo,[],{bassiste:true,chanteur:true});a.equal(m.etapes.map(x=>x.nom).join('|'),'Accords sans fondamentale|Remplissages entre les phrases|Tout ensemble|Par cœur');
console.log('tout est bon');
