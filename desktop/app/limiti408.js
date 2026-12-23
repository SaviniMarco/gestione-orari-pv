/* D-408 (Marco 23/12: «anche se è per legge, non voglio niente di fisso ma tutto editabile, se domani cambia la legge?»).
 * Valori che prima erano scritti nel codice: riposo tra due turni (11 h), ore di fila senza pausa (6 h), domeniche di riposo
 * nel mese (2), ore da cui un turno si può spezzare (6 h). Qui c'è l'unico punto che li legge, usato da pagina Regole,
 * controllo dei turni, verifica dei dati, domeniche, file per Colab. Il motore legge gli stessi campi:
 *   scheduler_cfg.rules_v61.vincoli.{riposo_11h, max_ore_continue, domeniche_riposo, no_spezzato_sotto_6h}
 *   scheduler_cfg.rules_v61.limiti.{riposo_tra_turni_h, max_ore_continue_h, domeniche_riposo_mese, spezzato_min_ore_giorno}
 * Campo assente = valore di prima. `loosens` dice quando una modifica scende sotto la legge o il contratto di oggi: la
 * pagina Regole chiede conferma, poi il programma applica quello che ha scelto Marco.
 * migrate(): fino alla 98.8 il riposo di 11 h restava obbligatorio qualunque cosa ci fosse nel database (D-326). Un vecchio
 * «preferibile» mai usato non deve attivarsi da solo: alla prima apertura torna «obbligatoria». */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVLimiti=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const DEF={riposo_tra_turni_h:11,max_ore_continue_h:6,domeniche_riposo_mese:2,spezzato_min_ore_giorno:6};
const MODES=['hard','soft','off'];
const cfgOf=x=>x?.scheduler_cfg?x.scheduler_cfg:(x||{});
const rulesOf=x=>{const c=cfgOf(x);return c.rules_v61||c.rules_v63||{};};
function num(v){if(v===''||v==null)return null;const n=Number(String(v).replace(',','.'));return Number.isFinite(n)?n:null;}
/** Valore in uso (x = stato, scheduler_cfg o config del file per Colab). */
function val(x,k){const v=num(rulesOf(x).limiti?.[k]);if(v==null||v<0||(v===0&&k!=='domeniche_riposo_mese'&&k!=='riposo_tra_turni_h'))return DEF[k];return v;}
function mode(x,k){const r=rulesOf(x);if(k==='riposo_11h'&&!r.meta?.v408)return 'hard';const m=String(r.vincoli?.[k]??'hard').toLowerCase();return MODES.includes(m)?m:'hard';}
/** Tutto insieme, in minuti dove serve. */
function of(x){return{riposo:Math.round(val(x,'riposo_tra_turni_h')*60),riposoModo:mode(x,'riposo_11h'),
 continue_:Math.round(val(x,'max_ore_continue_h')*60),continueModo:mode(x,'max_ore_continue'),
 domeniche:Math.round(val(x,'domeniche_riposo_mese')),domenicheModo:mode(x,'domeniche_riposo'),
 spezzatoDa:Math.round(val(x,'spezzato_min_ore_giorno')*60)};}
const h=m=>{const H=Math.floor(m/60),r=Math.round(m%60);return r?`${H}:${String(r).padStart(2,'0')} h`:`${H} h`;};
const n=v=>String(v).replace('.',',');
// Limiti di oggi: [valore di riferimento, verso in cui si allenta (-1 = scendere), testo]
const LEGGE={
 riposo_tra_turni_h:[11,-1,v=>`Oggi la legge chiede 11 ore di riposo tra un turno e l’altro (D.Lgs. 66/2003, art. 7), salvo accordi collettivi. Con ${n(v)} ore il programma accetterà e proporrà riposi più corti.`],
 max_ore_continue_h:[6,1,v=>`Oggi la legge chiede una pausa quando il turno supera 6 ore (D.Lgs. 66/2003, art. 8). Con ${n(v)} ore il programma accetterà e proporrà turni di fila più lunghi senza pausa.`],
 pausa_ccnl_min:[30,-1,v=>`Oggi la pausa da contratto è impostata a 30 minuti. Con ${n(v)} minuti il programma accetterà pause più corte.`],
 min_riposi_ft:[1,-1,()=>'Oggi la legge chiede almeno un giorno di riposo ogni sette (D.Lgs. 66/2003, art. 9). Con 0 il programma accetterà settimane senza riposo per il tempo pieno.'],
 min_riposi_pt:[1,-1,()=>'Oggi la legge chiede almeno un giorno di riposo ogni sette (D.Lgs. 66/2003, art. 9). Con 0 il programma accetterà settimane senza riposo per il part time.']};
const LEGGE_MODO={riposo_11h:['Riposo tra due turni','Oggi è una regola di legge (11 ore, D.Lgs. 66/2003, art. 7).'],
 max_ore_continue:['Ore di fila senza pausa','Oggi è una regola di legge (pausa oltre le 6 ore, D.Lgs. 66/2003, art. 8).'],
 riposi_minimi:['Riposi settimanali minimi','Oggi almeno un giorno di riposo ogni sette è previsto dalla legge (D.Lgs. 66/2003, art. 9).']};
/** Testo da confermare se la modifica allenta una regola di legge o di contratto; '' se non serve conferma.
 *  path = «…limiti.chiave» o «…vincoli.chiave»; before = valore attuale. Chiede solo quando si passa sotto il riferimento. */
function loosens(path,before,after){const k=String(path).split('.').pop();
 if(/vincoli\.[^.]+$/.test(path)){const L=LEGGE_MODO[k];if(!L||after==='hard'||(before||'hard')!=='hard')return '';
  return `${L[1]} ${after==='off'?'Se la disattivi il programma non la controlla più e Colab non ne tiene conto.':'Se diventa preferibile Colab potrà non rispettarla quando serve copertura e il controllo darà solo un avviso.'}`;}
 const L=LEGGE[k];if(!L)return '';const a=num(after),b=num(before);if(a==null)return '';
 const under=v=>v!=null&&(L[1]<0?v<L[0]:v>L[0]);if(!under(a))return '';
 if(under(b)&&(L[1]<0?a>=b:a<=b))return '';// già sotto e la stringe: nessuna domanda
 return L[2](a);}
/** Una volta per database: il riposo di 11 h riparte obbligatorio, come si comportava davvero il programma. */
function migrate(D){const r=D?.scheduler_cfg?.rules_v61;if(!r)return false;r.meta=r.meta||{};if(r.meta.v408)return false;r.vincoli=r.vincoli||{};r.vincoli.riposo_11h='hard';r.meta.v408=1;return true;}
return {DEF,of,val,mode,loosens,migrate,h};});
