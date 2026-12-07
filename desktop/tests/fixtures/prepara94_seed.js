// Dati sintetici per la fase 11 «Prepara la settimana» (7 persone fittizie, 2 reparti, settimana 7–13 dicembre 2026).
// Eseguito nella pagina. Sabato il negozio apre 14–20; la cassa chiede 3 persone 17–19 ma CASSA TRE è in ferie:
// restano CASSA UNO e CASSA DUE. Il DIRETTORE DEMO (escluso dal presidio, turni scritti a mano: v96 «Chi pianifica» = a mano) è in negozio sabato 14–20.
// VENDITA DUE e VENDITA TRE sono in ferie sabato. VENDITA UNO (abilitato anche alla cassa, unico in vendita) è in turno
// sabato 14–17: la vendita il sabato è richiesta solo 14–17. Spostarlo in cassa lascia scoperta la vendita.
module.exports=function seed(){const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],W='2026-12-07';
 const r=window._v61EnsureRules();r.limiti.presidio_min_default=1;r.vincoli.riposi_consecutivi='off';r.limiti.apertura_min_chiavi=1;r.limiti.chiusura_min_chiavi=1;
 const c=D.scheduler_cfg;c.apertura='09:00';c.chiusura='20:00';
 c.apertura_gg=Object.fromEntries(days.map(d=>[d,d==='SAB'?'14:00':'09:00']));c.chiusura_gg=Object.fromEntries(days.map(d=>[d,'20:00']));
 c.chiuso_gg=Object.fromEntries(days.map(d=>[d,d==='DOM']));c.chiusura_policy='riposo_tutti';c.export_mode='completa_blocca';c.solver_strategy.n_workers=2;
 D.produttivita.orari_apertura_gg={};D.produttivita.presidio_min=1;c.presidio_min_default=1;
 D.nome_pv='PV Prova';D.codice_negozio='PROVA94';D.week_start=W;D.week_status='bozza';D.week_status_by_week={[W]:'bozza'};
 D.gruppi_presidio=[{nome:'CASSA',righe:1,vincolo_min_attivo:true,min_persone:0,presidio_ore_attivo:true,presidio_ore:{SAB:{'17:00':3,'18:00':3}}},
  {nome:'VENDITA',righe:1,vincolo_min_attivo:true,min_persone:1,segue_curva_ingressi:true,presidio_ore_attivo:true,
   presidio_ore:Object.fromEntries(days.slice(0,6).map(d=>[d,Object.fromEntries([9,10,11,12,13,14,15,16,17,18,19].map(h=>[String(h).padStart(2,'0')+':00',d==='SAB'&&h>=17?0:1]))]))}];
 const P=(nome,g,extra={})=>[nome,{nome,matricola:'T'+nome.length+nome.charCodeAt(0),fte:30,giorni_lav_contratto:5,riposi_min:1,riposi_consecutivi:false,gruppo_presidio:g,fless:true,turni:{A:{},B:{},C:{}},...extra}];
 D.turni_db=Object.fromEntries([P('CASSA UNO','CASSA',{indennita_cassa:true,chiavi_apertura:true,chiavi_chiusura:true}),P('CASSA DUE','CASSA',{indennita_cassa:true,chiavi_apertura:true,chiavi_chiusura:true}),
  P('CASSA TRE','CASSA',{indennita_cassa:true}),P('VENDITA UNO','VENDITA',{chiavi_apertura:true,chiavi_chiusura:true,reparti_abilitati:['CASSA']}),P('VENDITA DUE','VENDITA',{chiavi_apertura:true,chiavi_chiusura:true}),P('VENDITA TRE','VENDITA'),
  P('DIRETTORE DEMO','VENDITA',{fte:40,escluso_presidio:true,pianificazione:'manuale',reparti_abilitati:['CASSA']})]);
 D._dipOrdine=Object.keys(D.turni_db);D.ferie_annuali={};D.richieste_ferie=[];D.rotazioni_history={};
 D.entries=Object.fromEntries(days.map(d=>[d,[]]));
 D.entries.SAB=[{dipendente:'DIRETTORE DEMO',_grp:'VENDITA',dept:'VENDITA',e1:'14:00',u1:'20:00'},{dipendente:'VENDITA UNO',_grp:'VENDITA',dept:'VENDITA',e1:'14:00',u1:'17:00'},...['CASSA TRE','VENDITA DUE','VENDITA TRE'].map(n=>({dipendente:n,causale:'FERIE',_grp:D.turni_db[n].gruppo_presidio}))];
 delete D.coperture_forzate_v92;delete D.minimi_fascia_v92;delete D.prese_atto_v94;delete D.riposi_v94;
 document.getElementById('wkstart').value=W;updateWkLbl();buildTabs();v68ShowHome();setMod();};
