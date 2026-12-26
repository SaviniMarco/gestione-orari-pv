/* D-397 (Marco 21/12, card «Queste 12 regole» + «Sì, come da proposta»): regole del turno separate per tempo pieno e
 * part time, tipologie di spezzato e regole di pausa. Una sola fonte per pagina Regole, file per Colab e Verifica.
 *  - Part time (ore di contratto sotto il tempo pieno di Regole › Negozio): scheduler_cfg.rules_v61.pt_v397 =
 *    {limiti:{chiave: valore}, vincoli:{chiave: 'hard'|'soft'|'off'}}; una chiave assente = come il tempo pieno.
 *    Il tempo pieno usa i valori di sempre (rules_v61.limiti / vincoli).
 *  - Tipologie di spezzato: scheduler_cfg.tipi_turno_v397 = [{id,nome,dur_min,dur_max,parte_min,parte_max,pausa_min,
 *    pausa_max,ampiezza_max (ore; 0/vuoto = nessun limite),ft,pt,max_ft,max_pt (a settimana; 0 = nessun limite)}].
 *    Assente = regole di oggi (un solo spezzato). Uno spezzato vero deve rientrare in almeno una tipologia attiva.
 *  - Regole di pausa del turno con pausa breve: scheduler_cfg.regole_pausa_v397 = [{oltre (h), pausa_min, pausa_max
 *    (minuti), ft, pt}]: per i turni oltre «oltre» ore (fino alla regola successiva) la pausa sta tra min e max.
 * Il motore riceve config.ftpt_v397 / tipi_turno_v397 / regole_pausa_v397 in minuti; i limiti generali dello spezzato
 * diventano l'involucro delle tipologie (parte minima più bassa, pausa massima più alta, «niente spezzato fino a 6 ore»
 * spento se una tipologia lo ammette). Turni A/B/C fissi: decisi dal direttore, il motore non li filtra. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVTurni397=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
// Regole con valore proprio per il part time: [chiave pagina, modalità (vincoli), limiti [[chiave, motore, fattore]], etichetta]
const PT_RULES=[
 ['min_ore_turno','min_ore_turno',[['min_ore_turno','min_turno_min',60]],'Durata minima del turno'],
 ['max_ore_giorno','max_ore_giorno',[['max_ore_giorno','max_turno_min',60]],'Massimo ore al giorno'],
 ['max_giorni_consecutivi','max_giorni_consecutivi',[['max_giorni_consecutivi','max_giorni_consecutivi',1]],'Massimo giorni lavorati di fila'],
 ['riposi_consecutivi','riposi_consecutivi',[],'Riposi consecutivi'],
 ['max_spezzati_sett','max_spezzati_sett',[['max_spezzati_sett','max_spezzati_sett',1]],'Spezzati per settimana'],
 ['tipologie_settimana','tipologie_settimana',[['max_chiusure_sett','max_chiusure_sett',1],['max_aperture_sett','max_aperture_sett',1],['max_mattine_sett','max_mattine_sett',1],['max_pomeriggi_sett','max_pomeriggi_sett',1]],'Massimo aperture, chiusure, mattine, pomeriggi'],
 ['cassa_max_ore_persona',null,[['max_ore_cassa_sett_default','max_ore_cassa_sett',1]],'Ore di cassa per persona']];
const num=v=>{if(v===''||v==null)return null;const n=Number(String(v).replace(',','.'));return isFinite(n)?n:null;};
const cfgOf=D=>D?.scheduler_cfg||{};
const rules=D=>cfgOf(D).rules_v61||{};
function ftHours(D){try{return root.GOPV86?.fullTimeHours?root.GOPV86.fullTimeHours(D):(num(cfgOf(D).ore_full_time)||40);}catch(_){return 40;}}
/** 'ft' | 'pt' per la persona (stessa soglia dei riposi minimi e del motore). */
function cat(D,name){const p=(D?.turni_db||{})[name]||{};const h=num(p.fte);return h!=null&&h<ftHours(D)-1e-6?'pt':'ft';}
function pt(D){const p=rules(D).pt_v397;return{limiti:{...(p?.limiti||{})},vincoli:{...(p?.vincoli||{})}};}
/** Valore della regola per la persona: part time = valore proprio se impostato, altrimenti come il tempo pieno. */
function val(D,name,key,fallback){const v=cat(D,name)==='pt'?pt(D).limiti[key]:undefined;if(v!==undefined&&v!==''&&v!=null)return v;const g=rules(D).limiti?.[key];return g===undefined||g===''||g==null?fallback:g;}
function mode(D,name,key,fallback){const m=cat(D,name)==='pt'?pt(D).vincoli[key]:undefined;if(['hard','soft','off'].includes(m))return m;const g=rules(D).vincoli?.[key];return['hard','soft','off'].includes(g)?g:fallback;}

// ---------- tipologie ----------
const T_FIELDS=[['dur_min','Durata da',0,12],['dur_max','Durata fino a',0,12],['parte_min','Parte da',0,8],['parte_max','Parte fino a',0,8],
 ['pausa_min','Pausa da',0,6],['pausa_max','Pausa fino a',0,8],['ampiezza_max','Ampiezza massima',0,16]];
/** Tipologia che riproduce le regole di oggi (punto di partenza quando si apre l'elenco). */
function fromCurrent(D){const L=rules(D).limiti||{},V=rules(D).vincoli||{},c=cfgOf(D);
 const no6=(V.no_spezzato_sotto_6h||'hard')!=='off',da=num(L.spezzato_min_ore_giorno)||6;
 return{id:'spezzato',nome:'Spezzato',dur_min:no6?da+0.25:0,dur_max:num(L.max_ore_giorno)??num(c.max_turno_h)??8,
  parte_min:num(L.min_parte_spezzato_h)??num(c.min_parte_spezzato_h)??3,parte_max:num(L.max_ore_continue_h)||6,pausa_min:num(L.min_pausa_spezzato_h)??num(c.min_pausa_spezzato_h)??0.5,
  pausa_max:num(L.max_pausa_spezzato_h)??num(c.max_pausa_spezzato_h)??3,ampiezza_max:0,ft:true,pt:true,max_ft:0,max_pt:0};}
function tipi(D){const t=cfgOf(D).tipi_turno_v397;return Array.isArray(t)?t:null;}
function pause(D){const t=cfgOf(D).regole_pausa_v397;return Array.isArray(t)?t:null;}
const DEF_PAUSE=()=>[{oltre:6,pausa_min:15,pausa_max:30,ft:true,pt:true},{oltre:8,pausa_min:30,pausa_max:60,ft:true,pt:true}];
function validateTipo(t){const e=[];const g=k=>num(t?.[k]);
 if(!String(t?.nome||'').trim())e.push('Scrivi il nome della tipologia.');
 for(const [k,l,lo,hi] of T_FIELDS){const v=g(k);if(v!=null&&(v<lo||v>hi))e.push(`${l}: valore tra ${lo} e ${hi} ore.`);}
 const pairs=[['dur_min','dur_max','Durata'],['parte_min','parte_max','Durata di ogni parte'],['pausa_min','pausa_max','Pausa']];
 for(const [a,b,l] of pairs)if(g(a)!=null&&g(b)!=null&&g(b)>0&&g(a)>g(b))e.push(`${l}: il minimo supera il massimo.`);
 if(g('pausa_min')!=null&&g('pausa_min')<0.25)e.push('Pausa: almeno 15 minuti tra le due parti.');
 if(g('ampiezza_max')>0&&g('dur_min')!=null&&g('ampiezza_max')<g('dur_min'))e.push('Ampiezza massima: non può essere minore della durata minima.');
 if(!t?.ft&&!t?.pt)e.push('Attiva la tipologia per il tempo pieno, il part time o entrambi.');
 return e;}
function validatePausa(r){const e=[];const o=num(r?.oltre),a=num(r?.pausa_min),b=num(r?.pausa_max);
 if(o==null||o<0||o>12)e.push('Durata del turno: da 0 a 12 ore.');
 if(a==null||a<0||b==null||b<=0||a>b)e.push('Pausa: minimo e massimo in minuti, il minimo non oltre il massimo.');
 return e;}
const m=h=>Math.round((num(h)||0)*60);
/** Inserisce nel file per Colab regole part time, tipologie e regole di pausa (nessuna modifica a D). */
function compileInto(D,payload){if(!payload?.config)return payload;const c=payload.config;
 const P=pt(D),o={};
 for(const [,vk,lims] of PT_RULES){if(vk&&['hard','soft','off'].includes(P.vincoli[vk]))o[vk+'_mode']=P.vincoli[vk];
  for(const [lk,ek,f] of lims){const v=num(P.limiti[lk]);if(v!=null)o[ek]=Math.round(v*f);}}
 if(Object.keys(o).length)c.ftpt_v397={pt:o};else delete c.ftpt_v397;
 const T=tipi(D);
 if(T){const act=T.filter(t=>t&&(t.ft||t.pt)&&!validateTipo(t).length);
  c.tipi_turno_v397=act.map((t,i)=>({id:String(t.id||('t'+i)),nome:String(t.nome||''),dur_min:m(t.dur_min),dur_max:m(t.dur_max),parte_min:m(t.parte_min),parte_max:m(t.parte_max),
   pausa_min:m(t.pausa_min),pausa_max:m(t.pausa_max),ampiezza_max:m(t.ampiezza_max),ft:!!t.ft,pt:!!t.pt,max_ft:Math.max(0,Math.round(num(t.max_ft)||0)),max_pt:Math.max(0,Math.round(num(t.max_pt)||0))}));
  // involucro: i limiti generali non devono escludere ciò che una tipologia ammette
  if(c.tipi_turno_v397.length){const ts=c.tipi_turno_v397;
   const pmin=Math.min(...ts.map(t=>t.parte_min||15)),gmax=Math.max(...ts.map(t=>t.pausa_max||24*60));
   c.min_parte_spezzato_min=Math.max(15,pmin);c.max_pausa_spezzato_min=gmax;
   const r=c.rules_v61=JSON.parse(JSON.stringify(c.rules_v61||{}));r.limiti=r.limiti||{};r.vincoli=r.vincoli||{};
   r.limiti.min_parte_spezzato_h=Math.max(15,pmin)/60;r.limiti.max_pausa_spezzato_h=gmax/60;
   if(r.vincoli.min_parte_spezzato==='off')r.vincoli.min_parte_spezzato='hard';
   if(r.vincoli.max_pausa_spezzato==='off')r.vincoli.max_pausa_spezzato='hard';
   if(ts.some(t=>(t.dur_min||0)<=(num(r.limiti.spezzato_min_ore_giorno)||6)*60))r.vincoli.no_spezzato_sotto_6h='off';}}
 else delete c.tipi_turno_v397;
 const R=pause(D);
 if(R&&R.length)c.regole_pausa_v397=R.filter(r=>!validatePausa(r).length).map(r=>({oltre:m(r.oltre),pausa_min:Math.round(num(r.pausa_min)),pausa_max:Math.round(num(r.pausa_max)),ft:!!r.ft,pt:!!r.pt}));
 else delete c.regole_pausa_v397;
 return payload;}

// ---------- controlli (Verifica) ----------
const fmtH=v=>{const n=num(v)||0,h=Math.floor(n+1e-9),mi=Math.round((n-h)*60);return mi?`${h}:${String(mi).padStart(2,'0')} h`:`${h} h`;};
/** Spezzato vero (segmenti in minuti): null se rientra in una tipologia ammessa, altrimenti il motivo più vicino. */
function tipoProblem(D,name,segs){const T=tipi(D);if(!T||!segs||segs.length<2)return null;const k=cat(D,name);
 const act=T.filter(t=>t&&t[k]&&!validateTipo(t).length);
 const lab=k==='pt'?'part time':'tempo pieno';
 if(!act.length)return`nessuno spezzato ammesso per il ${lab}`;
 const tot=segs.reduce((z,s)=>z+s.b-s.a,0),gap=segs[1].a-segs[0].b,amp=segs.at(-1).b-segs[0].a,parts=segs.map(s=>s.b-s.a);
 const all=[];
 for(const t of act){const why=[];const lo=(k2)=>m(t[k2]),hi=k2=>m(t[k2]);
  if(lo('dur_min')&&tot<lo('dur_min'))why.push(`durata ${fmtH(tot/60)}, minimo ${fmtH(t.dur_min)}`);
  if(hi('dur_max')&&tot>hi('dur_max'))why.push(`durata ${fmtH(tot/60)}, massimo ${fmtH(t.dur_max)}`);
  if(lo('pausa_min')&&gap<lo('pausa_min'))why.push(`pausa ${fmtH(gap/60)}, minimo ${fmtH(t.pausa_min)}`);
  if(hi('pausa_max')&&gap>hi('pausa_max'))why.push(`pausa ${fmtH(gap/60)}, massimo ${fmtH(t.pausa_max)}`);
  if(hi('ampiezza_max')&&amp>hi('ampiezza_max'))why.push(`dalla prima entrata all'ultima uscita ${fmtH(amp/60)}, massimo ${fmtH(t.ampiezza_max)}`);
  if(lo('parte_min')&&parts.some(p=>p<lo('parte_min')))why.push(`una parte sotto ${fmtH(t.parte_min)}`);
  if(hi('parte_max')&&parts.some(p=>p>hi('parte_max')))why.push(`una parte oltre ${fmtH(t.parte_max)}`);
  if(!why.length)return null;
  all.push({t,why});}
 // tutte le tipologie, dalla più vicina (meno motivi), così si vede cosa cambiare per farlo rientrare
 return all.sort((x,y)=>x.why.length-y.why.length).map(x=>`${x.why.join(', ')} per «${x.t.nome}»`).join('; ');}
/** Tipologia (id) di uno spezzato che rientra; null se nessuna. */
function tipoOf(D,name,segs){const T=tipi(D);if(!T||!segs||segs.length<2)return null;const k=cat(D,name);
 for(const t of T){if(!t||!t[k]||validateTipo(t).length)continue;
  const one=tipoProblem({...D,scheduler_cfg:{...cfgOf(D),tipi_turno_v397:[{...t,ft:true,pt:true}]}},name,segs);if(one==null)return t;}
 return null;}
/** Turno con pausa breve: null se rispetta la regola di pausa per la sua durata, altrimenti il motivo. */
function pausaProblem(D,name,segs){const R=pause(D);if(!R||!R.length||!segs||segs.length<2)return null;const k=cat(D,name);
 const rr=R.filter(r=>r&&r[k]&&!validatePausa(r).length).sort((a,b)=>num(a.oltre)-num(b.oltre));
 const tot=segs.reduce((z,s)=>z+s.b-s.a,0),gap=segs[1].a-segs[0].b;
 let r=null;for(const x of rr)if(tot>m(x.oltre))r=x;
 if(!r)return null;const a=num(r.pausa_min),b=num(r.pausa_max);
 if(gap<a||gap>b)return`turno di ${fmtH(tot/60)} con pausa di ${gap} minuti: per i turni oltre ${fmtH(r.oltre)} la pausa va da ${a} a ${b} minuti`;
 return null;}
/** Controlli di Prepara la settimana: impostazioni che Colab non può usare come scritte (dati da completare). */
function checks(D){const out=[],L=rules(D).limiti||{},V=rules(D).vincoli||{},c=cfgOf(D);
 const off=String(V.parti_turno_con_pausa||'soft').toLowerCase()==='off',sh=off?0:(num(L.pausa_breve_max_min)??num(c.pausa_breve_max_min)??60);
 const where='Regole e presidi › Turni spezzati';
 for(const t of tipi(D)||[]){if(!t||(!t.ft&&!t.pt))continue;const e=validateTipo(t);
  if(e.length){out.push({testo:`Tipologia «${t.nome||'senza nome'}» non valida`,perche:`${e.join(' ')} Finché non è corretta Colab non la usa.`,dove_correggere:where+' › Tipologie di spezzato'});continue;}
  if(sh>0&&num(t.pausa_max)>0&&m(t.pausa_max)<=sh)out.push({testo:`Tipologia «${t.nome}» mai usata`,perche:`La pausa arriva al massimo a ${fmtH(t.pausa_max)}: fino a ${sh} minuti il turno è un turno con pausa breve, non uno spezzato.`,dove_correggere:where+' › Tipologie di spezzato (pausa) oppure «Pausa breve fino a»'});}
 const R=pause(D)||[];
 if(R.length&&sh===0)out.push({testo:'Regole di pausa senza effetto',perche:'Il turno con pausa breve è disattivato: le regole di pausa non si applicano mai.',dove_correggere:where+' › Turno con pausa breve'});
 else for(const r of R)if(!validatePausa(r).length&&num(r.pausa_min)>sh)out.push({testo:`Regola di pausa oltre ${fmtH(r.oltre)} impossibile`,perche:`Chiede almeno ${num(r.pausa_min)} minuti di pausa, ma oltre ${sh} minuti il turno diventa uno spezzato: i turni con pausa breve oltre ${fmtH(r.oltre)} non sono possibili.`,dove_correggere:where+' › Regole di pausa'});
  else if(validatePausa(r).length)out.push({testo:`Regola di pausa oltre ${r.oltre??'?'} h non valida`,perche:`${validatePausa(r).join(' ')} Finché non è corretta Colab non la usa.`,dove_correggere:where+' › Regole di pausa'});
 return out;}
return{checks,PT_RULES,T_FIELDS,cat,pt,val,mode,tipi,pause,fromCurrent,DEF_PAUSE,validateTipo,validatePausa,compileInto,tipoProblem,tipoOf,pausaProblem,fmtH,ftHours};
});
