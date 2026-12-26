'use strict';
// Revisione straordinaria 17/12, blocco F: negozio SINTETICO di N persone (7…40), nessun dato reale.
// Profili ispirati alle dimensioni dei negozi del collaudo: Lugo (7–10), Forlì (13–15), Rimini (20–25), Ravenna (30–40).
// Contratti misti (40/30/24/20 h, part time verticali a 3 giorni), reparti in proporzione, chiavi ai responsabili,
// 2 persone con un giorno di ferie, budget giornaliero nel calendario e budget settimanale nel libro annuale, ingressi orari.
// Funzione autosufficiente: si passa come stringa al browser e lavora sullo stato globale D del programma.
module.exports=function seed(opt){const N=opt.n,W=opt.week||'2026-12-14',DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
 const town=N<=10?'Lugo':N<=15?'Forlì':N<=25?'Rimini':'Ravenna';
 const dates=DAYS.map((_,i)=>{const d=new Date(W+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);});
 const open={LUN:[9,20],MAR:[9,20],MER:[9,20],GIO:[9,20],VEN:[9,20],SAB:[9,20],DOM:[10,20]};
 // reparti per dimensione
 const G=N<=10?[['CASSA',2,0],['VENDITA',N-3,1],['DIREZIONE',1,0]]
  :N<=15?[['CASSA',3,1],['UOMO-DONNA',Math.ceil((N-5)/2),1],['ACTIVE',Math.floor((N-5)/2),1],['DIREZIONE',2,0]]
  :N<=25?[['CASSA',4,1],['UOMO-DONNA',Math.ceil((N-9)/3),1],['ACTIVE',Math.floor((N-9)/3),1],['SCARPE',N-9-Math.ceil((N-9)/3)-Math.floor((N-9)/3),1],['MAGAZZINO',3,0],['DIREZIONE',2,0]]
  :[['CASSA',5,2],['UOMO-DONNA',Math.ceil((N-14)/3),1],['ACTIVE',Math.floor((N-14)/3),1],['SCARPE',N-14-Math.ceil((N-14)/3)-Math.floor((N-14)/3),1],['MAGAZZINO',3,1],['VISUAL',2,0],['ECOMM',2,0],['DIREZIONE',2,0]];
 const FTE=[40,30,24,40,20,30,24,40,20];
 const COG=['ROSSI','BIANCHI','VERDI','NERI','GIALLI','BLU','MARRONI','GRIGI','CELESTI','VIOLA','AZZURRI','ROSA','ARANCI','BRUNI','FERRI','GALLI','CONTI','COSTA','FONTANA','RIZZO'];
 const NOM=['ANNA','LUCA','MARTA','PAOLO','SARA','GIULIA','MARCO','ELENA','DAVIDE','CHIARA','ANDREA','LAURA','MATTEO','SILVIA','SIMONE','FEDERICA','ALESSIO','VALENTINA','NICOLA','ILARIA'];
 const people=[];let k=0;
 for(const [g,n] of G)for(let j=0;j<n;j++){const fte=g==='DIREZIONE'?40:FTE[k%FTE.length];people.push({nome:COG[k%20]+' '+NOM[(k*7)%20]+(k>=20?' '+(k+1):''),g,fte,i:k});k++;}
 const turni_db=Object.fromEntries(people.map(p=>{const resp=p.g==='DIREZIONE'||p.i%(N<=10?2:N<=15?3:5)===1;
  return [p.nome,{nome:p.nome,matricola:String(p.i+1).padStart(5,'0'),employee_id:'RS'+N+'-'+p.i,fte:p.fte,giorni_lav_contratto:p.fte>=30?5:(p.fte>=24?4:3),riposi_min:2,
   gruppo_presidio:p.g,fless:true,reparti_abilitati:G.map(x=>x[0]).filter(x=>x!==p.g&&x!=='DIREZIONE'&&x!=='MAGAZZINO').slice(0,2),chiavi_apertura:resp,chiavi_chiusura:resp,
   abilitato_cassa:p.g==='CASSA'||p.g==='DIREZIONE'||p.i%3===0,turni:{A:{},B:{},C:{}}}];}));
 const entries={};DAYS.forEach(g=>{entries[g]=[];});
 const ferie=people.filter(p=>p.g!=='DIREZIONE'&&p.g!=='CASSA').slice(0,2).map(p=>p.nome);
 D.ferie_annuali={[W.slice(0,4)]:{[ferie[0]]:Object.fromEntries(dates.slice(2,3).map(d=>[d,{tipo:'ferie',ore:8,stato:'approvato'}])),
  ...(ferie[1]?{[ferie[1]]:Object.fromEntries(dates.slice(4,5).map(d=>[d,{tipo:'ferie',ore:8,stato:'approvato'}]))}:{})}};
 Object.assign(D,{nome_pv:town+' '+N+' (sintetico)',codice_negozio:'RS'+N,nome_manager:'Direttore Demo',week_start:W,week_status:'bozza',week_status_by_week:{[W]:'bozza'},entries,
  gruppi_presidio:G.map(([nome,righe,min])=>({nome,righe,min_persone:min,...(nome==='CASSA'?{solo_cassa:true}:{})})),turni_db,_dipOrdine:people.map(p=>p.nome),calendario:{}});
 D.scheduler_cfg.presidio_min_default=N<=10?2:N<=20?3:4;D.scheduler_cfg.presidio_bdg={};D.scheduler_cfg.presidio_min_fasce={};
 if(D.scheduler_cfg.rules_v61?.limiti)D.scheduler_cfg.rules_v61.limiti.presidio_min_default=D.scheduler_cfg.presidio_min_default;
 for(const g of DAYS)GOPVOpening.set(D,g,{closed:false,a:String(open[g][0]).padStart(2,'0')+':00',b:String(open[g][1]).padStart(2,'0')+':00'});
 const scale=N/33,BUDGET=[20822,22048,26681,26129,30373,56238,48367].map(x=>Math.round(x*scale)),IN=[1420,1518,1610,1580,1890,3620,3110].map(x=>Math.round(x*scale));
 const curva={};DAYS.forEach((g,i)=>{const [a,b]=open[g],ws=[];for(let h=a;h<b;h++)ws.push(0.5+Math.exp(-((h-16.5)**2)/6)+(h>=11&&h<=12?0.4:0));
  const s=ws.reduce((x,y)=>x+y,0);curva[g]={};for(let h=a;h<b;h++)curva[g][String(h).padStart(2,'0')+':00']=Math.round(IN[i]*ws[h-a]/s);});
 Object.assign(D.produttivita,{fte_bdg:null,fte_cons:null,ferie_ore_sett:0,strao_bdg:0,curva_ingressi:curva});
 D.produttivita.giorni=DAYS.map((g,i)=>({...(D.produttivita.giorni||[])[i],ricavi_bdg:0,ricavi_cons:0}));
 dates.forEach((d,i)=>GOPVCal.setBudget(D,d,BUDGET[i]));
 try{GOPV86UI.setWeekBudget(W,'sales',String(BUDGET.reduce((a,b)=>a+b,0)),()=>true);}catch(e){}
 document.getElementById('wkstart').value=W;updateWkLbl();buildTabs();
 if(typeof _prod85Derived==='function')_prod85Derived();
 return {town,persone:people.length,reparti:G.length,ore_contratto:people.reduce((a,p)=>a+p.fte,0),chiavi:people.filter(p=>turni_db[p.nome].chiavi_apertura).length};};
