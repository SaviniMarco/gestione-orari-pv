// Verifica incrociata (Fase 8): passa l'orario prodotto dal motore Colab al CONTROLLO DEL PROGRAMMA
// (app/week-audit83.js, lo stesso usato da «Verifica e pubblica» e dal server), ricostruendo lo stato
// del programma dall'input sintetico. Uso: node audit_programma.js input.json output.json
'use strict';
const fs=require('fs'),path=require('path');
const audit=require(path.join(__dirname,'..','..','app','week-audit83.js'));
const [inpPath,outPath]=process.argv.slice(2);
const inp=JSON.parse(fs.readFileSync(inpPath,'utf8')),out=JSON.parse(fs.readFileSync(outPath,'utf8'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const cfgIn=inp.config||{};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const D={week_start:inp.week_start,ore_full_time:cfgIn.ore_full_time,turni_db:{},entries:{},gruppi_presidio:[],ferie_annuali:{},rotazioni_history:(inp.rotazioni_v62||{}).rotazioni_history||{}};
// le decisioni «Risolvi» viaggiano nel file per Colab: nel programma sono in D.coperture_forzate_v92[settimana]
if(Array.isArray(inp.coperture_forzate_v92))D.coperture_forzate_v92={[inp.week_start]:inp.coperture_forzate_v92};
const presBdg={};DAYS.forEach(g=>{presBdg[g]={};Object.entries((inp.presidio||{})[g]||{}).forEach(([k,v])=>{if(k!=='_min_default')presBdg[g][k]=v;});});
D.scheduler_cfg={
  apertura_gg:Object.fromEntries(DAYS.map(g=>[g,cfgIn.apertura_min_gg?.[g]>=0?hm(cfgIn.apertura_min_gg[g]):(cfgIn.apertura_gg||{})[g]||'09:00'])),
  chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,cfgIn.chiusura_min_gg?.[g]>=0?hm(cfgIn.chiusura_min_gg[g]):(cfgIn.chiusura_gg||{})[g]||'21:00'])),
  chiuso_gg:cfgIn.chiuso_gg||{},gran_slot:cfgIn.gran_slot||15,presidio_min_default:cfgIn.presidio_min_default,
  presidio_min_fasce:cfgIn.presidio_min_fasce||{},presidio_max_fasce:cfgIn.presidio_max_fasce||{},presidio_bdg:presBdg,
  rules_v61:cfgIn.rules_v61||{},soglia_conteggio_spezzato_h:(cfgIn.soglia_conteggio_spezzato_min??120)/60,
  chiusura_policy:cfgIn.chiusura_policy,chiusura_policy_gg:cfgIn.chiusura_policy_gg,chiusura_dip_policy_gg:cfgIn.chiusura_dip_policy_gg,
  apertura_min_chiavi:inp.apertura_min_chiavi,chiusura_min_chiavi:inp.chiusura_min_chiavi,
};
D.gruppi_presidio=(inp.gruppi_presidio||[]).map(g=>({...g,min_persone:g.min,target_persone:g.target}));
const dateOf=i=>{const d=new Date(inp.week_start+'T00:00:00');d.setDate(d.getDate()+i);return d;};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const typeOf=m=>({ferie:'ferie',malattia:'malattia',indisponibile:'indisp_giornata',formazione:'formazione',permesso:'permesso'})[String(m||'').toLowerCase()]||'indisp_giornata';
(inp.dipendenti||[]).forEach(e=>{
  D.turni_db[e.nome]={nome:e.nome,fte:e.fte,giorni_lav_contratto:e.giorni_lav_contratto,riposi_min:e.riposi_min,gruppo_presidio:e.gruppo_presidio,
    reparti_abilitati:e.reparti_abilitati,indennita_cassa:e.indennita_cassa,chiavi_apertura:e.chiavi_apertura,chiavi_chiusura:e.chiavi_chiusura,
    off_days_fissi:e.off_days_fissi,wk_disponibile:e.wk_disponibile,ore_cassa_max_sett:e.ore_cassa_max_sett,matricola:e.matricola,
    employee_id:e.employee_id,fless:!e.fisso,chiusura_come_riposo:e.chiusura_come_riposo,escluso_presidio:e.escluso_presidio,escluso_pianificazione:e.escluso_pianificazione};
  const put=(i,ev)=>{const d=dateOf(i),y=String(d.getFullYear());((D.ferie_annuali[y]||={})[e.nome]||={})[ymd(d)]=ev;};
  (e.dettaglio_indisponibilita||[]).forEach(x=>{const i=DAYS.indexOf(String(x.giorno).toUpperCase());if(i<0)return;
    const t=typeOf(x.motivo);put(i,{tipo:t,stato:'approvato',ore:t==='formazione'?Number((e.ore_lavorate_fuori_pv||{})[DAYS[i]]||0):undefined});});
  Object.entries(e.fasce_orarie_indisp||{}).forEach(([g,arr])=>{const i=DAYS.indexOf(g);if(i<0||!(arr||[]).length)return;
    const d=dateOf(i),cur=D.ferie_annuali[String(d.getFullYear())]?.[e.nome]?.[ymd(d)];if(cur)return;
    const t=String(arr[0].tipo||'indisp_oraria').toLowerCase(),ore=arr.reduce((z,x)=>z+Number(x.ore||0),0);
    put(i,{tipo:t,stato:'approvato',ore:ore||undefined,fasce_orarie:arr.map(x=>({dal:x.dal,al:x.al}))});});
});
DAYS.forEach(g=>{D.entries[g]=((out.turni||{})[g]||[]).filter(r=>r.nome&&(r.e1||r.causale)).map(r=>({dipendente:r.nome,e1:r.e1||'',u1:r.u1||'',e2:r.e2||'',u2:r.u2||'',
  e3:r.e3||'',u3:r.u3||'',e4:r.e4||'',u4:r.u4||'',causale:r.causale||'',reparti_assegnati:r.reparti_assegnati||[],nota_reparto_solver:r.nota_reparto||''}));});
// Straordinario della soluzione B: il programma lo aggiunge al target come all'importazione.
if(out.straordinario_per_dipendente_h)D.last_solver_import_v70={week_start:inp.week_start,overtime_per_employee:out.straordinario_per_dipendente_h};
const res=audit.forState(D).auditSchedule();
const count=list=>list.reduce((m,x)=>(m[x.code]=(m[x.code]||0)+1,m),{});
process.stdout.write(JSON.stringify({errori:count(res.errors),avvisi:count(res.warnings||[]),dettaglio:res.errors.slice(0,40).map(x=>x.message)},null,1));
