'use strict';
// Audit coerenza simultanea 14/12: scenari SINTETICI delle 4 anomalie (e controprove). Funzione autosufficiente: si passa
// come stringa al browser (programma reale) o si usa in Node. Settimana 21/12/2026, aperto LUN–SAB 09–15, DOM chiuso;
// 4 persone da 30 h (5 giorni × 6 h: le ore di contratto sono pianificabili), chiavi a tutti salvo nello scenario 4.
module.exports=function scenario(kind,variant){
 const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],W='2026-12-21';
 const person=(n,i,x)=>Object.assign({nome:n,matricola:'C'+i,fte:30,giorni_lav_contratto:5,riposi_min:1,gruppo_presidio:'VENDITA',fless:true,turni:{A:{},B:{},C:{}},
  chiavi_apertura:true,chiavi_chiusura:true},x||{});
 const act=(id,nome,da,a,ab,x)=>Object.assign({id,nome,stato:'attiva',modalita:'fissa',ora_da:da,ora_a:a,persone_min:1,persone_desiderate:1,persone_max:1,obbligatoria:true,
  presidio_vendita:false,apertura_chiusura:true,continuita:'preferita',ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{abilitate:ab,obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}},x||{});
 let names=['MARIO','LUCA','ANNA','SARA'],tdb={},acts=[],groups=[{nome:'VENDITA',righe:4,min_persone:0}],pmin=1,open='09:00',close='15:00',limiti={},vinc={};
 if(kind==='A1'){acts=[act('att-sc','Scarico merce','10:00','12:00',['MARIO','LUCA']),act('att-web','Preparazione ordini web','10:00','12:00',['MARIO','LUCA'])];}
 if(kind==='A2'){pmin=3;acts=[act('att-sc','Scarico merce','10:00','12:00',names.slice())];}
 if(kind==='A3'){groups=[{nome:'VENDITA',righe:4,min_persone:0},{nome:variant||'CALZATURE',righe:2,min_persone:1}];}
 if(kind==='A4'||kind==='A4C'){limiti={apertura_min_chiavi:1,chiusura_min_chiavi:1};vinc={chiavi_apertura:'hard',chiavi_chiusura:'hard'};
  const ac=variant==='true';
  acts=[kind==='A4'?act('att-sc','Scarico merce','09:00','12:00',['LUCA'],{apertura_chiusura:ac,persone:{abilitate:['LUCA'],obbligatorie:['LUCA'],preferenziali:[],escluse:[],responsabili:[]}})
   :act('att-sc','Scarico merce','12:00','15:00',['LUCA'],{apertura_chiusura:ac,persone:{abilitate:['LUCA'],obbligatorie:['LUCA'],preferenziali:[],escluse:[],responsabili:[]}})];}
 names.forEach((n,i)=>{tdb[n]=person(n,i,{});});
 if(kind==='A3'){tdb.ANNA.gruppo_presidio=variant||'CALZATURE';}
 if(kind==='A4'||kind==='A4C'){for(const n of ['ANNA','SARA'])Object.assign(tdb[n],{chiavi_apertura:false,chiavi_chiusura:false});}
 const cfg={apertura:open,chiusura:close,apertura_gg:Object.fromEntries(DAYS.map(g=>[g,open])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,close])),chiuso_gg:{DOM:true},
  gran_slot:15,presidio_min_default:pmin,presidio_min_fasce:{},max_turno_h:8,apertura_min_chiavi:limiti.apertura_min_chiavi||0,chiusura_min_chiavi:limiti.chiusura_min_chiavi||0,
  rules_v61:{vincoli:vinc,limiti:{presidio_min_default:pmin,...limiti}}};
 const away=kind==='A3'?'ANNA':'MARIO';
 return {week:W,away,date:W,state:{nome_pv:'PV Coerenza',codice_negozio:'CS1',week_start:W,week_status:'bozza',week_status_by_week:{[W]:'bozza'},
  entries:Object.fromEntries(DAYS.map(g=>[g,[]])),turni_db:tdb,_dipOrdine:names,gruppi_presidio:groups,scheduler_cfg:cfg,ferie_annuali:{},
  attivita_v100:{rev:1,catalogo:acts}}};
};
