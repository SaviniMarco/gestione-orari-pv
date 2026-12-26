// T-260 (collaudo 2, punti 12, 13, 22): negozio SINTETICO per la catena multi-settimana
// (file per Colab -> motore -> importazione -> validazione -> storico -> settimana successiva).
// 8 persone fittizie, un reparto VENDITA, negozio aperto 7 giorni. Eseguito nella pagina.
module.exports=function seed(W){const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
 const r=window._v61EnsureRules();r.limiti.presidio_min_default=1;r.limiti.presidio_target_default=3;r.vincoli.riposi_consecutivi='off';
 r.limiti.apertura_min_chiavi=1;r.limiti.chiusura_min_chiavi=1;r.limiti.max_ore_giorno=8;
 const c=D.scheduler_cfg;c.apertura='09:00';c.chiusura='20:00';
 c.apertura_gg=Object.fromEntries(days.map(d=>[d,d==='DOM'?'10:00':'09:00']));c.chiusura_gg=Object.fromEntries(days.map(d=>[d,d==='DOM'?'19:00':'20:00']));
 c.chiuso_gg=Object.fromEntries(days.map(d=>[d,false]));c.export_mode='completa_blocca';c.solver_strategy.n_workers=2;
 D.produttivita.orari_apertura_gg={};D.produttivita.presidio_min=1;c.presidio_min_default=1;
 D.nome_pv='PV Memoria';D.codice_negozio='MEM260';D.week_start=W;D.week_status='bozza';D.week_status_by_week={[W]:'bozza'};
 D.gruppi_presidio=[{nome:'VENDITA',righe:1,vincolo_min_attivo:false,min_persone:0,segue_curva_ingressi:true}];
 const P=(nome,fte,gg,extra={})=>[nome,{nome,matricola:'M'+nome.replace(/\W/g,'').slice(0,6),employee_id:'syn-'+nome.toLowerCase().replace(/\W+/g,'-'),fte,giorni_lav_contratto:gg,
  riposi_min:7-gg,riposi_consecutivi:false,gruppo_presidio:'VENDITA',fless:true,indennita_cassa:true,turni:{A:{},B:{},C:{}},...extra}];
 D.turni_db=Object.fromEntries([P('ALFA SINT',40,5,{chiavi_apertura:true,chiavi_chiusura:true}),P('BETA SINT',40,5,{chiavi_apertura:true,chiavi_chiusura:true}),
  P('GAMMA SINT',40,5,{chiavi_apertura:true,chiavi_chiusura:true}),P('DELTA SINT',30,5,{chiavi_apertura:true,chiavi_chiusura:true}),P('EPSILON SINT',30,5),
  P('ZETA SINT',30,5),P('ETA SINT',24,4),P('TETA SINT',24,4)]);
 D._dipOrdine=Object.keys(D.turni_db);D.ferie_annuali={};D.richieste_ferie=[];D.rotazioni_history={};D.rotazioni_draft={};D.storico_turni={};D.storico_turni_draft={};
 D.week_archive={};D.status_history=[];
 D.entries=Object.fromEntries(days.map(d=>[d,Object.keys(D.turni_db).map(n=>({dipendente:n,_grp:'VENDITA',dept:'VENDITA',e1:'',u1:'',e2:'',u2:''}))]));
 delete D.coperture_forzate_v92;delete D.minimi_fascia_v92;delete D.prese_atto_v94;delete D.riposi_v94;
 document.getElementById('wkstart').value=W;updateWkLbl();buildTabs();setMod();};
