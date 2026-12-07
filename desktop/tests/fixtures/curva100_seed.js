// Scenario sintetico equivalente al collaudo di Ravenna (v96, T-100): 33 persone fittizie (25 di presidio commerciale,
// 8 fuori presidio), reparti con minimo, settimana 14–20 dicembre 2026, nessun budget (FTE budget 0).
// Ingressi giornalieri uguali al collaudo (49.802 nella settimana); la forma oraria cambia con lo scenario A–F.
// Eseguito nella pagina: seed({scenario:'R', budget:0, ferie:false, ...}). Nessun dato reale.
module.exports=function seed(opt){opt=opt||{};const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
 const DAY_IN={R:[5818,4478,4820,5648,6912,12386,9740]};
 const open={LUN:[9,20],MAR:[9,20],MER:[9,20],GIO:[9,20],VEN:[9,20],SAB:[9,20],DOM:[10,20]};
 // forme orarie (pesi relativi per ora del giorno)
 const shape=(sc,g,h)=>{const t=(h-9)/10;switch(sc){
  case 'A':return 1.6-1.1*t;                      // mattino
  case 'B':return 0.4+1.2*t;                      // pomeriggio
  case 'C':return 1;                              // uniforme
  case 'E':return Math.exp(-((h-11.5)**2)/2)+Math.exp(-((h-17.5)**2)/2)+0.25; // due picchi
  default:return 0.5+Math.exp(-((h-16.5)**2)/6)+(h>=11&&h<=12?0.4:0);       // collaudo: picco pomeridiano
 }};
 let dayTot=DAY_IN.R.slice();
 if(opt.scenario==='C'||opt.scenario==='A'||opt.scenario==='B'||opt.scenario==='E'){const tot=dayTot.reduce((a,b)=>a+b,0);if(opt.scenario==='C')dayTot=days.map(()=>tot/7);}
 if(opt.scenario==='D'){const tot=dayTot.reduce((a,b)=>a+b,0);dayTot=[.08,.07,.07,.08,.1,.33,.27].map(x=>x*tot);}
 if(opt.scenario==='F'){dayTot=dayTot.slice();dayTot[3]*=2.2;}// evento straordinario il giovedì
 const curva={};days.forEach((g,i)=>{const [a,b]=open[g],ws=[];for(let h=a;h<b;h++)ws.push(Math.max(.05,shape(opt.scenario||'R',g,h)));
  const s=ws.reduce((x,y)=>x+y,0);curva[g]={};for(let h=a;h<b;h++)curva[g][String(h).padStart(2,'0')+':00']=Math.round(dayTot[i]*ws[h-a]/s);});
 const groups=[{nome:'VENDITA',righe:12,min_persone:0},{nome:'UOMO-DONNA',righe:4,min_persone:1},{nome:'VISUAL',righe:2,min_persone:1},{nome:'DIREZIONE',righe:2,min_persone:1},{nome:'CASSA',righe:3,min_persone:1,solo_cassa:true},{nome:'MAGAZZINO',righe:2,min_persone:0,segue_curva_ingressi:false}];
 const people=[];const add=(n,g,fte,extra={})=>people.push({nome:n,gruppo_presidio:g,fte,...extra});
 for(let i=0;i<10;i++)add('VEND '+String(i+1).padStart(2,'0'),'VENDITA',[40,40,40,30,30,30,24,24,20,20][i]);
 for(let i=0;i<5;i++)add('UODO '+(i+1),'UOMO-DONNA',[40,30,30,24,20][i]);
 for(let i=0;i<3;i++)add('VIS '+(i+1),'VISUAL',[40,30,24][i]);
 for(let i=0;i<3;i++)add('DIR '+(i+1),'DIREZIONE',[40,40,40][i],{chiavi_apertura:true,chiavi_chiusura:true});
 for(let i=0;i<4;i++)add('CAS '+(i+1),'CASSA',[30,24,24,20][i],{abilitato_cassa:true});
 for(let i=0;i<8;i++)add('EXT '+(i+1),'VENDITA',20,{escluso_presidio:true});// fuori presidio (stage, promoter)
 const turni_db=Object.fromEntries(people.map((p,i)=>[p.nome,{nome:p.nome,matricola:'R'+String(i).padStart(3,'0'),employee_id:'R'+i,fte:p.fte,giorni_lav_contratto:p.fte>=30?5:4,riposi_min:2,gruppo_presidio:p.gruppo_presidio,fless:true,
  reparti_abilitati:p.gruppo_presidio==='VENDITA'?['UOMO-DONNA','CASSA']:[],chiavi_apertura:!!p.chiavi_apertura,chiavi_chiusura:!!p.chiavi_chiusura,abilitato_cassa:p.gruppo_presidio==='CASSA'||p.gruppo_presidio==='VENDITA',
  escluso_presidio:!!p.escluso_presidio,turni:{A:{},B:{},C:{}}}]));
 const entries={};days.forEach(g=>{entries[g]=[];});
 if(opt.ferie){entries.SAB.push({dipendente:'VEND 01',causale:'FERIE',_grp:'VENDITA'});entries.DOM.push({dipendente:'VEND 02',causale:'FERIE',_grp:'VENDITA'});}
 if(opt.manuali){entries.SAB.push({dipendente:'VEND 03',_grp:'VENDITA',dept:'VENDITA',e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',solver_mode:'locked'});}
 Object.assign(D,{nome_pv:'PV Sintetico',codice_negozio:'SINT1',nome_manager:'Manager Demo',week_start:'2026-12-14',week_status:'bozza',week_status_by_week:{'2026-12-14':'bozza'},entries,
  gruppi_presidio:groups,turni_db,_dipOrdine:people.map(p=>p.nome),ferie_annuali:{},calendario:{}});
 D.scheduler_cfg.presidio_min_default=3;D.scheduler_cfg.presidio_bdg={};D.scheduler_cfg.presidio_min_fasce={};
 for(const g of days){GOPVOpening.set(D,g,{closed:false,a:String(open[g][0]).padStart(2,'0')+':00',b:String(open[g][1]).padStart(2,'0')+':00'});}
 Object.assign(D.produttivita,{fte_bdg:opt.budget||0,fte_cons:null,ferie_ore_sett:0,strao_bdg:0,curva_ingressi:curva});delete D.produttivita._fteConsMode85;
 D.produttivita.giorni=days.map((g,i)=>({...(D.produttivita.giorni||[])[i],ricavi_bdg:opt.budget?[4200,3900,4100,4600,5200,9800,7100][i]:0,ricavi_cons:0}));
 // il libro annuale non deve sostituire la curva della settimana: nessun profilo per l'anno di prova
 if(D.produttivita.annual86)D.produttivita.annual86={...D.produttivita.annual86,years:{}};
 document.getElementById('wkstart').value='2026-12-14';updateWkLbl();buildTabs();
 if(typeof _prod85Derived==='function')_prod85Derived();
 window.GOPV100Curve?._reset();};
