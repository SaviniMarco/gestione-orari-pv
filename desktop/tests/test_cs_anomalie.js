'use strict';
// Audit coerenza simultanea 14/12 (98.5.0, 10630c9): anomalie A1–A4 nella simulazione ferie, con le controprove.
// Dati SINTETICI (tests/fixtures/cs_scenari.js). Ogni caso: numero di persone mancanti, ore-persona, causa e persone.
// Su 98.5.0 i casi «rosso» uscivano VERDE (A1, A3, A4) o GIALLO senza problemi (A2): il test fallisce prima della correzione.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPV95Presidi=require(app('presidi95.js'));
const F=require(app('ferie100.js')),scen=require('./fixtures/cs_scenari.js');
let n=0;const ok=m=>{n++;console.log('PASS',m);};
const sim=(S,nome)=>F.simulate(S.state,{nome:nome||S.away,dal:S.date,al:S.date},{alternative:0});
const issues=r=>r.nuovi_problemi;
const J=x=>JSON.stringify(x);

// ---------- A1 attività simultanee ----------
{const S=scen('A1'),r=sim(S),L=issues(r);
 a.equal(r.esito,'rosso',J(r.esito));
 const p=L.find(x=>x.tipo==='simultaneo');a.ok(p,J(L));
 a.deepEqual(p.domande.sort(),['ATT:att-sc@0','ATT:att-web@1']);a.equal(p.persone_mancanti,1);a.equal(p.ore_persona,2);
 a.equal(p.dal,'10:00');a.equal(p.al,'12:00');a.deepEqual(p.utilizzabili,['LUCA']);a.deepEqual(p.non_disponibili,[{n:'MARIO',why:'in ferie'}]);
 a.match(p.msg,/Scarico merce \(1\) e Preparazione ordini web \(1\)\. Servono 2 persone contemporaneamente; utilizzabile soltanto LUCA/);
 a.match(p.msg,/MARIO in ferie\. Manca 1 persona per 2 ore/);
 a.doesNotMatch(p.msg,/presidio/i,'nessun riferimento al presidio vendita (non si suggerisce di abbassarlo)');
 a.equal(r.settimane[0].prima.esito,'verde','senza ferie: 2 persone abilitate per 2 attività');
 // controprova: una terza persona abilitata copre
 const T=scen('A1');T.state.attivita_v100.catalogo[1].persone.abilitate.push('ANNA');a.equal(sim(T).esito,'verde');
 ok('A1: Scarico e Ordini web 10–12 con un solo abilitato = ROSSO, manca 1 persona per 2 h (2 ore-persona), LUCA utilizzabile, MARIO in ferie; con ANNA abilitata = verde (98.5.0: VERDE)');}

// ---------- A2 attività contro presidio vendita ----------
{const S=scen('A2'),r=sim(S),L=issues(r);
 a.equal(r.esito,'rosso');const p=L.find(x=>(x.tipi||[x.tipo]).includes('persone'));a.ok(p,J(L));
 a.deepEqual(p.mancanti,[{richiesta:'presidio vendita',have:2,need:3}]);a.equal(p.persone_mancanti,1);a.equal(p.ore_persona,2);a.equal(p.dal,'10:00');a.equal(p.al,'12:00');
 a.match(p.msg,/Scarico merce \(1\) e presidio vendita \(3\)\. Servono 4 persone contemporaneamente/);a.match(p.msg,/scoperto: presidio vendita 2\/3/);
 // controprova: lo scarico conta nel presidio vendita (presidio_vendita) = 3 persone bastano
 const T=scen('A2');T.state.attivita_v100.catalogo[0].presidio_vendita=true;a.ok(!issues(sim(T)).some(x=>x.simultaneo),J(issues(sim(T))));
 ok('A2: presidio 3 + Scarico 10–12 con 3 persone = ROSSO, presidio vendita 2/3 per 2 h (2 ore-persona commerciali); scarico «di vendita» = nessuna mancanza (98.5.0: GIALLO senza problemi)');}

// ---------- A3 reparti qualsiasi (non solo cassa) ----------
for(const rep of ['CALZATURE','TESSILE','OUTDOOR','CASSA']){const S=scen('A3',rep),r=sim(S),L=issues(r);
 a.equal(r.esito,'rosso',rep);const p=L.find(x=>x.simultaneo&&x.domande.includes('REP:'+rep));a.ok(p,rep+' '+J(L));
 a.equal(p.persone_mancanti,1);a.equal(p.ore_persona,6);a.deepEqual(p.non_disponibili,[{n:'ANNA',why:'in ferie'}]);
 a.deepEqual(p.mancanti,[{richiesta:rep==='CASSA'?'cassa':'reparto '+rep,have:0,need:1}]);
 // controprova: un'altra persona abilitata al reparto (reparto secondario) = coperto
 const T=scen('A3',rep);T.state.turni_db.SARA.reparti_abilitati=[rep];if(rep==='CASSA')T.state.turni_db.SARA.indennita_cassa=true;a.equal(sim(T).esito,'verde',rep+' con SARA abilitata');
 // reparto escluso o con minimo disattivato: nessuna mancanza; preferenziale: avviso (giallo)
 const E=scen('A3',rep);E.state.gruppi_presidio[1].escludi=true;a.ok(!issues(sim(E)).some(x=>x.simultaneo),rep+' escluso');
 const O=scen('A3',rep);O.state.gruppi_presidio[1].modalita_v95='off';a.ok(!issues(sim(O)).some(x=>x.simultaneo),rep+' off');
 const W=scen('A3',rep);W.state.gruppi_presidio[1].modalita_v95='soft';const rw=sim(W);a.notEqual(rw.esito,'rosso');a.ok(issues(rw).some(x=>x.simultaneo&&x.livello==='avviso'),rep+' soft');}
ok('A3: CALZATURE, TESSILE, OUTDOOR (personalizzato) e CASSA: unica persona del reparto in ferie = ROSSO, manca 1 persona per 6 h; con un abilitato secondario = verde; escluso/off = nessuna; preferenziale = avviso (98.5.0: solo CASSA)');

// ---------- A4 chiavi e attività ----------
for(const k of ['A4','A4C']){const S=scen(k,'false'),r=sim(S),L=issues(r);
 a.equal(r.esito,'rosso',k);const p=L.find(x=>x.tipo==='chiavi'&&x.simultaneo);a.ok(p,J(L));a.deepEqual(p.chiavi,{have:0,need:1});
 a.match(p.msg,new RegExp(`chiavi per ${k==='A4'?"l'apertura alle 09:00":'la chiusura alle 15:00'}: 0 su 1 utilizzabili\\. LUCA deve fare «Scarico merce» \\(persona obbligatoria`));
 a.match(p.msg,/MARIO in ferie/);
 a.equal(sim(scen(k,'true')).esito,'verde',k+' apertura_chiusura=true: accettato');
 // controprova: LUCA abilitato ma NON obbligatorio, ANNA abilitata allo scarico: ANNA scarica, LUCA apre = verde
 const T=scen(k,'false');Object.assign(T.state.attivita_v100.catalogo[0].persone,{abilitate:['LUCA','ANNA'],obbligatorie:[]});a.equal(sim(T).esito,'verde',k+' con alternativa');}
ok('A4: unica persona con le chiavi obbligatoria nello scarico 09–12 (o 12–15) senza apertura/chiusura = ROSSO «chiavi 0 su 1», all\'apertura e alla chiusura; apertura_chiusura=true = verde; con un\'altra persona per lo scarico = verde (98.5.0: VERDE)');

// ---------- prima/dopo: nuovo, aggravato, esistente (§7) ----------
{const S=scen('A2');S.state.ferie_annuali={2026:{SARA:{[S.date]:{tipo:'ferie',stato:'approvato'}}}};// SARA già in ferie: manca già 1 persona
 const r=sim(S),at10=x=>x.simultaneo&&x.dal==='10:00',pre=r.settimane[0].prima.problemi.find(at10),p=r.nuovi_problemi.find(at10);
 a.equal(pre.persone_mancanti,1);a.equal(p.persone_mancanti,2);a.equal(p.ore_persona,4);a.equal(p.variazione,'aggravato');a.equal(p.prima.ore_persona,2);a.equal(p.certezza,'certa');
 const T=scen('A1'),q=sim(T).nuovi_problemi.find(x=>x.simultaneo);a.equal(q.variazione,'nuovo');
 const E=scen('A3','CALZATURE');E.state.ferie_annuali={2026:{ANNA:{[E.date]:{tipo:'ferie',stato:'approvato'}}}};// già assente: la richiesta non cambia nulla
 const re=sim(E,'ANNA');a.ok(re.settimane[0].dopo.problemi.filter(x=>x.simultaneo).every(x=>x.variazione==='esistente'));a.ok(!re.nuovi_problemi.some(x=>x.simultaneo));
 ok('prima/dopo: problema già presente e peggiorato = «aggravato» (2 → 4 ore-persona), nuovo = «nuovo», invariato = «esistente» (non tra i nuovi)');}
// ---------- nessuna scrittura ----------
{const S=scen('A1'),snap=J(S.state);sim(S);F.weekCheck(S.state,S.week,null);a.equal(J(S.state),snap);ok('nessuna scrittura nei dati');}
console.log(`\n${n} gruppi di controlli superati`);
