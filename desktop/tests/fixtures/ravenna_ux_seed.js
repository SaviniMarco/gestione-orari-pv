'use strict';
// Revisione UX/UI 15/12: negozio SINTETICO equivalente al collaudo di Ravenna (nessun dato reale).
// 33 persone, 975 ore di contratto, 8 reparti (CASSA, ACTIVE, SOPPALCO, MAGAZZINO, VISUAL, UOMO-DONNA, ECOMM, DIREZIONE),
// apertura 09–20 (domenica 10–20), settimana 14–20 dicembre 2026, budget ricavi giornaliero nel calendario (230.658 €),
// ingressi orari, attività operative (scarico, riassortimento a fasce discontinue, ordini web), 2 persone in ferie,
// chiavi ai direttori e a due responsabili. FTE a budget NON inserito (caso 3.3 del mandato).
// Funzione autosufficiente: si passa come stringa al browser e lavora sullo stato globale D del programma.
module.exports=function seed(opt){opt=opt||{};
 const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],W='2026-12-14';
 const dates=DAYS.map((_,i)=>{const d=new Date(Date.UTC(2026,11,14+i));return d.toISOString().slice(0,10);});
 const open={LUN:[9,20],MAR:[9,20],MER:[9,20],GIO:[9,20],VEN:[9,20],SAB:[9,20],DOM:[10,20]};
 const BUDGET=[20822,22048,26681,26129,30373,56238,48367];// totale 230.658 €
 const IN=[1420,1518,1610,1580,1890,3620,3110];// ingressi giornalieri (formato italiano «1.420» nell'Excel)
 // reparti: righe = persone tipiche, min = minimo per fascia (0 = nessun minimo)
 const groups=[
  {nome:'CASSA',righe:4,min_persone:2,solo_cassa:true},{nome:'ACTIVE',righe:4,min_persone:1},{nome:'SOPPALCO',righe:6,min_persone:1},
  {nome:'MAGAZZINO',righe:3,min_persone:1,segue_curva_ingressi:false},{nome:'VISUAL',righe:2,min_persone:0},{nome:'UOMO-DONNA',righe:7,min_persone:1},
  {nome:'ECOMM',righe:4,min_persone:1,segue_curva_ingressi:false},{nome:'DIREZIONE',righe:3,min_persone:0}];
 const COG=['ROSSI','BIANCHI','VERDI','NERI','GIALLI','BLU','MARRONI','GRIGI','CELESTI','VIOLA','AZZURRI','ROSA','ARANCI','BRUNI','FERRI','GALLI','CONTI','COSTA','FONTANA','RIZZO','LOMBARDI','MORETTI','BARBIERI','SANTORO','MARINI','RINALDI','CARUSO','FERRARA','GATTI','PELLEGRINI','PALUMBO','SANNA','FARINA'];
 const NOM=['ANNA','LUCA','MARTA','PAOLO','SARA','GIULIA','MARCO','ELENA','DAVIDE','CHIARA','ANDREA','LAURA','MATTEO','SILVIA','SIMONE','FEDERICA','ALESSIO','VALENTINA','NICOLA','ILARIA','STEFANO','FRANCESCA','LORENZO','MARIA','PIETRO','ROBERTA','TOMMASO','ALICE','EMANUELE','GIORGIA','FABIO','SERENA','RICCARDO'];
 const plan=[['DIREZIONE',[40,40,40]],['CASSA',[30,24,24,20]],['ACTIVE',[40,30,24,20]],['SOPPALCO',[40,40,30,30,24,20]],['MAGAZZINO',[40,30,20]],
  ['VISUAL',[30,24]],['UOMO-DONNA',[40,40,30,30,24,24,20]],['ECOMM',[40,24,24,19]]];
 const people=[];let k=0;
 for(const [g,ftes] of plan)ftes.forEach(f=>{people.push({nome:COG[k]+' '+NOM[k],g,fte:f,i:k});k++;});
 const sec={ACTIVE:['SOPPALCO','CASSA'],SOPPALCO:['UOMO-DONNA','ACTIVE'],'UOMO-DONNA':['SOPPALCO','CASSA'],CASSA:['UOMO-DONNA'],ECOMM:['MAGAZZINO'],MAGAZZINO:['ECOMM'],VISUAL:['SOPPALCO'],DIREZIONE:['CASSA']};
 const turni_db=Object.fromEntries(people.map(p=>{const resp=p.g==='DIREZIONE'||p.i===4||p.i===11;
  return [p.nome,{nome:p.nome,matricola:'0'+String(1000+p.i),employee_id:'RV'+p.i,fte:p.fte,giorni_lav_contratto:p.fte>=30?5:(p.fte>=20?4:3),riposi_min:2,
   gruppo_presidio:p.g,fless:true,reparti_abilitati:sec[p.g]||[],chiavi_apertura:resp,chiavi_chiusura:resp,abilitato_cassa:p.g==='CASSA'||p.g==='DIREZIONE'||p.i%3===0,
   escluso_presidio:p.g==='DIREZIONE'&&p.i===2,turni:{A:{},B:{},C:{}}}];}));
 const entries={};DAYS.forEach(g=>{entries[g]=[];});
 const byG=g=>people.filter(p=>p.g===g).map(p=>p.nome);
 const ferie=[byG('SOPPALCO')[1],byG('UOMO-DONNA')[3]];
 D.ferie_annuali={2026:{[ferie[0]]:Object.fromEntries(dates.slice(2,4).map(d=>[d,{tipo:'ferie',ore:8,stato:'approvato'}])),[ferie[1]]:Object.fromEntries(dates.slice(4,7).map(d=>[d,{tipo:'ferie',ore:6,stato:'approvato'}]))}};
 // attività (create con il modello del programma): scarico LUN e GIO 07:30–09:30 (preapertura), riassortimento a fasce
 // discontinue MAR (6,25 ore-persona), ordini web 14–16 da lunedì a sabato
 const P=(ab)=>({obbligatorie:[],preferenziali:[],abilitate:ab,escluse:[],responsabili:[]});
 const RIC=g=>({tipo:'giorni',giorni:g,ogni_n:1,inizio:'',date:[],giorno_mese:1});
 const B=(da,a_,m)=>({da,a:a_,min:m,des:m,max:m});
 D.attivita_v100={rev:1,catalogo:[]};
 const defs=[
  {nome:'Scarico merce',modalita:'fissa',ora_da:'07:30',ora_a:'09:30',persone_min:2,persone_desiderate:2,persone_max:3,obbligatoria:true,ricorrenza:RIC(['LUN','GIO']),persone:P([...byG('MAGAZZINO'),...byG('ECOMM'),...byG('SOPPALCO').slice(0,2)])},
  // Riassortimento, D-413: senza buco prima dell'apertura, altrimenti è un'attività impossibile (nessun turno può contenerla) e il controllo la segnala.
  {nome:'Riassortimento',modalita:'matrice',obbligatoria:true,ricorrenza:RIC([]),matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{MAR:[B('07:30','08:45',3),B('08:45','09:30',2),B('14:15','14:45',1),B('17:00','18:00',2)]}},persone:P([...byG('SOPPALCO'),...byG('UOMO-DONNA'),...byG('ACTIVE')])},
  {nome:'Preparazione ordini web',modalita:'fissa',ora_da:'14:00',ora_a:'16:00',persone_min:1,persone_desiderate:1,persone_max:1,obbligatoria:true,ricorrenza:RIC(DAYS.slice(0,6)),persone:P(byG('ECOMM'))}];
 const actErr=[];for(const x of defs){const r=GOPVRisorse.upsert(D,GOPVRisorse.blank(x));if(!r.ok)actErr.push(x.nome+': '+JSON.stringify(r.errors));}
 Object.assign(D,{nome_pv:'Ravenna (sintetico)',codice_negozio:'RA01',nome_manager:'Direttore Demo',week_start:W,week_status:'bozza',week_status_by_week:{[W]:'bozza'},entries,
  gruppi_presidio:groups,turni_db,_dipOrdine:people.map(p=>p.nome),calendario:{}});
 D.scheduler_cfg.presidio_min_default=4;D.scheduler_cfg.presidio_bdg={};D.scheduler_cfg.presidio_min_fasce={};
 if(D.scheduler_cfg.rules_v61?.limiti)D.scheduler_cfg.rules_v61.limiti.presidio_min_default=4;
 for(const g of DAYS)GOPVOpening.set(D,g,{closed:false,a:String(open[g][0]).padStart(2,'0')+':00',b:String(open[g][1]).padStart(2,'0')+':00'});
 // ingressi orari con picco pomeridiano
 const curva={};DAYS.forEach((g,i)=>{const [a,b]=open[g],ws=[];for(let h=a;h<b;h++)ws.push(0.5+Math.exp(-((h-16.5)**2)/6)+(h>=11&&h<=12?0.4:0));
  const s=ws.reduce((x,y)=>x+y,0);curva[g]={};for(let h=a;h<b;h++)curva[g][String(h).padStart(2,'0')+':00']=Math.round(IN[i]*ws[h-a]/s);});
 Object.assign(D.produttivita,{fte_bdg:opt.fte??null,fte_cons:null,ferie_ore_sett:0,strao_bdg:0,curva_ingressi:curva});delete D.produttivita._fteConsMode85;
 D.produttivita.giorni=DAYS.map((g,i)=>({...(D.produttivita.giorni||[])[i],ricavi_bdg:0,ricavi_cons:0}));
 if(D.produttivita.annual86)D.produttivita.annual86={...D.produttivita.annual86,years:{}};
 // budget giornaliero nel calendario annuale (come l'Excel: foglio Giorni) e budget della settimana (foglio Settimane)
 dates.forEach((d,i)=>GOPVCal.setBudget(D,d,BUDGET[i]));
 try{GOPV86UI.setWeekBudget(W,'sales',String(BUDGET.reduce((a,b)=>a+b,0)),()=>true);}catch(e){console.warn('budget settimana',e.message);}
 document.getElementById('wkstart').value=W;updateWkLbl();buildTabs();
 if(typeof _prod85Derived==='function')_prod85Derived();
 return {actErr,persone:people.length,ore:people.reduce((a,p)=>a+p.fte,0),reparti:groups.length,ferie,budget:BUDGET};
};
