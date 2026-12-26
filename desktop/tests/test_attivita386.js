'use strict';
// D-386 (decisione Marco 19/12, scheda «Solo chi indico io»): un'attività la fa SOLO chi è indicato. Nessuno indicato =
// attività ferma, «da completare»: Colab non la riceve, la simulazione ferie non la conta, il controllo finale avvisa.
const a=require('node:assert/strict'),path=require('path');const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));const R=require(app('risorse100.js'));global.GOPVRisorse=R;global.GOPV95Presidi=require(app('presidi95.js'));
const X=require(app('matrice100.js'));
const W='2027-03-01',D={week_start:W,scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{}},turni_db:{ANNA:{fte:40},LUCA:{fte:40},SARA:{fte:40}},entries:{},attivita_v100:{rev:1,catalogo:[]}};
['LUN','MAR','MER','GIO','VEN','SAB','DOM'].forEach(g=>D.entries[g]=[]);
const sc=R.blank({id:'sc',nome:'Scarico merce',modalita:'fissa',ora_da:'09:00',ora_a:'11:00',ricorrenza:{tipo:'giorni',giorni:['LUN']}});
const vi=R.blank({id:'vi',nome:'Visual',modalita:'fissa',ora_da:'14:00',ora_a:'16:00',ricorrenza:{tipo:'giorni',giorni:['MAR']},persone:{abilitate:['LUCA'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}});
R.upsert(D,sc);R.upsert(D,vi);
const h={dbFor:n=>D.turni_db[n]||{}};
// 1. nessuno indicato: nessuno abilitato (prima: tutti)
a.equal(R.needsPeople(R.byId(D,'sc')),true);a.deepEqual(Object.keys(D.turni_db).filter(n=>R.enabledFor(R.byId(D,'sc'),n,h)),[],'1: nessuno abilitato');
a.deepEqual(X.eligible(R.byId(D,'sc'),Object.keys(D.turni_db)),[],'1: editor matrice con la stessa regola');
// 2. indicato: solo lui
a.deepEqual(Object.keys(D.turni_db).filter(n=>R.enabledFor(R.byId(D,'vi'),n,h)),['LUCA'],'2: solo chi è indicato');
// 3. obbligatoria senza abilitati: la persona obbligatoria è indicata e basta (gli altri no)
const ob=R.blank({id:'ob',nome:'Inventario',modalita:'fissa',ora_da:'09:00',ora_a:'10:00',ricorrenza:{tipo:'giorni',giorni:['MER']},persone:{abilitate:[],obbligatorie:['SARA'],preferenziali:[],escluse:[],responsabili:[]}});R.upsert(D,ob);
a.deepEqual(Object.keys(D.turni_db).filter(n=>R.enabledFor(R.byId(D,'ob'),n,h)),['SARA'],'3: obbligatoria = indicata');
// 4. elenco della settimana da completare
a.deepEqual(R.toComplete(D),[{id:'sc',nome:'Scarico merce'}],'4: Scarico merce da completare');
// 5. Colab non riceve l'attività ferma
const sb=R.solverBlock(D,{gran:15});a.deepEqual(sb.map(b=>b.id).sort(),['ob','vi'],'5: blocco motore senza Scarico merce');
// 6. controllo finale: avviso «da completare» una volta, nessun errore di copertura per Scarico merce
const au=R.audit(D,W,{validSegments:()=>[],isAbsRow:()=>false,opening:g=>g==='DOM'?null:{a:540,b:1140},dbFor:h.dbFor,canCover:()=>true,absentOn:()=>'',gran:15,people:Object.keys(D.turni_db)});
a.equal(au.warnings.filter(w=>w.code==='ATTIVITA_DA_COMPLETARE').length,1,'6: un avviso');
a.ok(!au.errors.some(e=>/Scarico merce/.test(e.message)),'6: nessun errore di copertura per l’attività ferma');
a.ok(au.errors.some(e=>/Visual/.test(e.message)),'6: Visual (indicata, scoperta) resta segnalata');
// 7. assegnata a mano a chi non è indicato = non abilitata
D.entries.LUN.push({dipendente:'ANNA',e1:'09:00',u1:'13:00',attivita:[{id:'sc',da:'09:00',a:'11:00'}]});
const au2=R.audit(D,W,{validSegments:()=>[{a:540,b:780}],isAbsRow:()=>false,opening:g=>g==='DOM'?null:{a:540,b:1140},dbFor:h.dbFor,canCover:()=>true,absentOn:()=>'',gran:15,people:Object.keys(D.turni_db)});
a.ok(au2.errors.some(e=>e.code==='ATTIVITA_NON_ABILITATO'),'7: a mano a una persona non indicata');
console.log('test_attivita386: 7 scenari PASS');
