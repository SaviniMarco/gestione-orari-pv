'use strict';
// Audit 13/12, punto 8: verifica INDIPENDENTE del presidio commerciale. Dati SINTETICI. Negozio 09–13, fasce da 15 min.
// Il conteggio atteso è rifatto qui a mano persona per persona (non con le funzioni del programma) e confrontato con
// il controllo finale (coverage/deptCoverage) e con il bilancio ore (risorse100.balance).
// Regole verificate: mai più persone di quelle presenti; assenti, in pausa, in attività escluse dalla vendita, esclusi dal
// presidio NON contano; nessuno in due reparti nella stessa fascia; attività prima dell'apertura non danno presidio;
// presidio solo nelle ore commerciali; ore riconciliabili (lavorate = vendita + attività in apertura + esclusi + fuori orario);
// minimo, obiettivo (budget) e pianificato restano grandezze distinte.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));const W=require(app('week-audit83.js'));global.GOPVWeekAudit=W;
const R=global.GOPVRisorse,DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const act=(id,nome,ven,x={})=>({id,nome,stato:'attiva',modalita:'fissa',ora_da:'08:00',ora_a:'09:00',persone_min:1,obbligatoria:false,presidio_vendita:ven,presenza_fisica:true,apertura_chiusura:true,
 ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{abilitate:['A','B','E','H','F','G']},...x});
const CAT=[act('att-001','Scarico',false),act('att-002','Riordino',false,{ora_da:'10:00',ora_a:'11:00'}),act('att-003','Vetrina in vendita',true,{ora_da:'11:00',ora_a:'12:00'})];
const r=(n,segs,x={})=>{const o={dipendente:n,_grp:x.g||'V',dept:x.g||'V'};segs.forEach(([e,u],i)=>{o['e'+(i+1)]=e;o['u'+(i+1)]=u;});return Object.assign(o,x.o||{});};
const LUN=[
 r('A',[['08:00','13:00']],{o:{attivita:[{id:'att-001',da:'08:00',a:'09:00'}]}}),      // scarico prima dell'apertura, poi vendita
 r('B',[['09:00','11:00'],['12:00','13:00']]),                                            // pausa 11–12
 r('C',[],{o:{causale:'MALATTIA'}}),                                                      // assente
 r('DIR',[['09:00','13:00']]),                                                            // direttore escluso dal presidio
 r('E',[['09:00','13:00']],{o:{attivita:[{id:'att-002',da:'10:00',a:'11:00'}]}}),        // riordino escluso dalla vendita 10–11
 r('F',[['09:00','13:00']],{g:'CASSA'}),                                                  // cassa
 r('G',[['09:00','13:00']],{o:{attivita:[{id:'att-003',da:'11:00',a:'12:00'}]}}),        // attività che conta in vendita
 r('H',[['08:00','10:00']]),                                                              // entra prima dell'apertura senza attività
];
const emp=(x={})=>({fte:40,giorni_lav_contratto:5,gruppo_presidio:'V',...x});
const D={week_start:'2027-03-01',turni_db:{A:emp(),B:emp(),C:emp(),DIR:emp({escluso_presidio:true,chiavi_apertura:true,chiavi_chiusura:true}),E:emp(),
  F:emp({gruppo_presidio:'CASSA',indennita_cassa:true}),G:emp(),H:emp({chiavi_apertura:true})},
 gruppi_presidio:[{nome:'V'},{nome:'CASSA',solo_cassa:true}],attivita_v100:{rev:1,catalogo:CAT},
 entries:Object.fromEntries(DAYS.map(g=>[g,g==='LUN'?LUN:[]])),
 scheduler_cfg:{gran_slot:15,apertura:'09:00',chiusura:'13:00',chiuso_gg:{MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true},presidio_min_default:3,
  presidio_bdg:{LUN:{'09:00':5,'10:00':6,'11:00':6,'12:00':5}},rules_v61:{vincoli:{},limiti:{apertura_min_chiavi:0,chiusura_min_chiavi:0}}}};

// --- conteggio atteso, a mano ---
const T=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
const at=(row,t)=>{if(row.causale)return false;for(const i of [1,2,3,4])if(row['e'+i]&&T(row['e'+i])<=t&&t<T(row['u'+i]))return true;return false;};
const inAct=(row,t)=>(row.attivita||[]).find(x=>T(x.da)<=t&&t<T(x.a));
const sellingAct=id=>CAT.find(c=>c.id===id).presidio_vendita;
const expected={};
for(let t=T('09:00');t<T('13:00');t+=15){const present=LUN.filter(x=>at(x,t));
 const counted=present.filter(x=>x.dipendente!=='DIR'&&(!inAct(x,t)||sellingAct(inAct(x,t).id)));
 const inDept=counted.filter(x=>!inAct(x,t)||CAT.find(c=>c.id===inAct(x,t).id).presidio_reparto===true);// attività in vendita ma non nel reparto (flag presidio_reparto)
 expected[t]={present:present.length,have:counted.length,V:inDept.filter(x=>x._grp==='V').length,CASSA:inDept.filter(x=>x._grp==='CASSA').length};}

const A=W.forState(D),cov=A.coverage('LUN'),dc=A.deptCoverage('LUN').groups;
// 1. solo ore commerciali: prima fascia 09:00, ultima 12:45; nessuna fascia per le 08:00 (scarico, H)
a.equal(cov.slots[0].time,'09:00');a.equal(cov.slots.at(-1).time,'12:45');a.equal(cov.slots.length,16);
console.log('PASS 1 presidio solo in orario commerciale (09:00–13:00); attività e ingressi delle 08:00 non danno presidio');
// 2. presenti e conteggiati = conteggio a mano, fascia per fascia
const bad=[];for(const s of cov.slots){const e=expected[s.t];if(s.present!==e.present||s.have!==e.have)bad.push(`${s.time} presenti ${s.present}/${e.present} contati ${s.have}/${e.have}`);
 if(s.have>s.present)bad.push(s.time+' contati più dei presenti');}
a.deepEqual(bad,[]);
a.deepEqual([...new Set(cov.slots.map(s=>s.have))].sort(),[4,5,6].filter(n=>cov.slots.some(s=>s.have===n)),'valori attesi');
console.log('PASS 2 contati = conteggio a mano in tutte le 16 fasce (assente, pausa, riordino, direttore esclusi; vetrina in vendita conta); mai più dei presenti');
// 3. nessuna doppia appartenenza: per fascia, somma reparti = contati; ogni nome in un solo reparto
const V=dc.find(x=>x.name==='V'),C=dc.find(x=>x.name==='CASSA');const dbl=[];
cov.slots.forEach((s,i)=>{const nv=V.slots[i].names,nc=C.slots[i].names;if(nv.some(n=>nc.includes(n)))dbl.push(s.time);
 if(V.slots[i].have!==expected[s.t].V||C.slots[i].have!==expected[s.t].CASSA)dbl.push(s.time+' reparto '+V.slots[i].have+'/'+expected[s.t].V+' '+C.slots[i].have+'/'+expected[s.t].CASSA);
 if(V.slots[i].have+C.slots[i].have>s.have)dbl.push(s.time+' somma reparti > totale');});
a.deepEqual(dbl,[]);console.log('PASS 3 nessuno in due reparti nella stessa fascia; reparti = conteggio a mano (vetrina 11–12 conta nel negozio ma non nel reparto: presidio_reparto non attivo); somma reparti mai oltre il totale');
// 4. grandezze distinte: minimo (3), obiettivo budget (5/6), pianificato (contati) non si confondono
a.ok(cov.slots.every(s=>s.required===3));a.equal(cov.slots[0].target,5);a.equal(cov.slots[4].target,6);
a.ok(cov.slots.some(s=>s.have!==s.target),'pianificato ≠ obiettivo');
console.log('PASS 4 minimo (3), obiettivo da budget (5–6) e pianificato (contati) restano valori separati');
// 5. ore riconciliabili: lavorate = vendita in apertura + attività non vendita in apertura + esclusi dal presidio + fuori orario
const b=R.balance(D,{due:A.auditSchedule().due,occ:R.occurrences(D,D.week_start,R.openFromCfg(D))});
const worked=(5+3+4+4+4+4+2)*60;a.equal(b.ore_pianificate*60,worked,'lavorate 26 h');
const sumHave=cov.slots.reduce((z,s)=>z+s.have*15,0);
a.equal(b.commerciali_pianificate*60,sumHave,`ore in vendita del bilancio (${b.commerciali_pianificate} h) = somma del presidio contato (${sumHave/60} h)`);
a.equal(b.fuori_apertura_pianificate,2,'A scarico 08–09 + H 08–09');a.equal(b.esclusi_presidio_pianificate,4,'direttore 09–13');
a.equal(b.operative_in_apertura_pianificate,1,'riordino 10–11');
a.equal(b.commerciali_pianificate+b.operative_in_apertura_pianificate+b.esclusi_presidio_pianificate+b.fuori_apertura_pianificate,b.ore_pianificate);
console.log(`PASS 5 ore riconciliate: ${b.ore_pianificate} lavorate = ${b.commerciali_pianificate} vendita + ${b.operative_in_apertura_pianificate} attività + ${b.esclusi_presidio_pianificate} esclusi + ${b.fuori_apertura_pianificate} fuori orario`);
console.log('PASS test_au_presidio');
