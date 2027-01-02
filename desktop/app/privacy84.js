/* The solver knows codes only. The reverse map stays in the local database. */
(function(root){
'use strict';
const privateFields=new Set(['note','notes','nota','note_scheduler','commento','commenti','nome_manager','manager','cognome','nome_dip','pda','telefono','email','indirizzo','calendar_audit','export_note','rules_v62_export_note']);
function anonymize(payload,state){
 const nameMap=new Map(),idMap=new Map(),nameBack={},idBack={};
 const code=(n,p)=>p+String(n).padStart(5,'0');
 function person(name){
  if(typeof name!=='string'||!name.trim())return '';
  if(!nameMap.has(name)){const v=code(nameMap.size+1,'P');nameMap.set(name,v);nameBack[v]=name;}
  return nameMap.get(name);
 }
 function identity(id){
  if(id===undefined||id===null||id==='')return '';
  id=String(id);
  if(!idMap.has(id)){const v=code(idMap.size+1,'I');idMap.set(id,v);idBack[v]=id;}
  return idMap.get(id);
 }
 for(const [name,p] of Object.entries(state.turni_db||{})){
  const v=person(name);
  if(p?.nome&&p.nome!==name)nameMap.set(p.nome,v);
  identity(p?.employee_id);
 }
 // D-444: persone rinominate: le settimane salvate prima hanno ancora il nome vecchio, si riconoscono dal codice interno
 const byId=new Map(Object.entries(state.turni_db||{}).map(([n,p])=>[String(p?.employee_id||''),nameMap.get(n)]).filter(([i])=>i));
 const storica=(n,r)=>{const v=byId.get(String(r?.employee_id||''));if(v&&!nameMap.has(n))nameMap.set(n,v);person(n);identity(r?.employee_id);};
 for(const p of [payload.produttivita_v62,payload.produttivita_v63])for(const [n,r] of Object.entries(p?.rotazioni_week?.dipendenti||{}))storica(n,r);
 for(const e of payload.dipendenti||[]){person(e.nome);identity(e.employee_id);}
 for(const cal of [payload.calendar_v62,payload.calendar_v63]){
  for(const people of Object.values(cal?.ferie_annuali||{}))for(const n of Object.keys(people||{}))person(n);
  for(const e of cal?.richieste_ferie||[])person(e.dipendente||e.nome);
 }
 for(const rot of [payload.rotazioni_v62,payload.rotazioni_v63]){
  for(const week of [...Object.values(rot?.rotazioni_history||{}),...Object.values(rot?.rotazioni_draft||{}),rot?.week_current]){
   for(const [n,r] of Object.entries(week?.dipendenti||{}))storica(n,r);
  }
  for(const ws of [rot?.storico_turni,rot?.storico_turni_draft])for(const week of Object.values(ws||{}))for(const day of Object.values(week||{})){
   if(Array.isArray(day))for(const r of day)person(r?.dipendente||r?.nome);
  }
 }
 const patterns=[...nameMap].filter(([n])=>n.length>=4).sort((a,b)=>b[0].length-a[0].length);
 function replaceName(s){
  if(nameMap.has(s))return nameMap.get(s);
  for(const [n,p] of patterns)if(n.includes(' ')&&s.includes(n))s=s.split(n).join(p);
  return s;
 }
 function walk(v,key='',parent=null){
  if(privateFields.has(key.toLowerCase())||/^(?:not[ae]|comment[io]|motivazione|osservazioni|descrizione)(?:_|$)/i.test(key))return key==='calendar_audit'?[]:'';
  if(key==='matricola')return '';
  if(key==='employee_id')return identity(v);
  if(key==='employee_ids'&&Array.isArray(v))return v.map(identity);
  if(typeof v==='string')return replaceName(v);
  if(Array.isArray(v))return v.map(x=>walk(x,'',v));
  if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[replaceName(k),walk(x,k,v)]));
  return v;
 }
 const clean=walk(payload);
 clean.privacy_v84='pseudonimi-locali';
 return {payload:clean,map:{names:nameBack,ids:idBack}};
}
function restore(data,map={}){
 const names=map.names||{},ids=map.ids||{};
 const all={...names,...ids};
 const decode=s=>Object.hasOwn(all,s)?all[s]:s.replace(/\b[PI]\d{5}\b/g,x=>Object.hasOwn(all,x)?all[x]:x);
 function walk(v){
  if(typeof v==='string')return decode(v);
  if(Array.isArray(v))return v.map(walk);
  if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[decode(k),walk(x)]));
  return v;
 }
 return walk(data);
}
function validateResult(raw,map,roster){
 const solutions=raw?.soluzioni?Object.values(raw.soluzioni):[raw];
 for(const sol of solutions)for(const [g,rows] of Object.entries(sol?.turni||{})){
  if(!['LUN','MAR','MER','GIO','VEN','SAB','DOM'].includes(g)||!Array.isArray(rows))throw Error('Risultato non valido: formato delle giornate errato. Nessun turno modificato.');
  const seen=new Set();
  for(const row of rows){
   const code=row?.nome, aliases=map?.names||{}, n=Object.hasOwn(aliases,code)?aliases[code]:Object.keys(aliases).length?null:code;
   if(!n||!Object.hasOwn(roster||{},n))throw Error('Il risultato contiene un dipendente sconosciuto o un alias non valido. Nessun turno modificato: riesporta i dati e genera nuovamente lo ZIP in Colab.');
   if(seen.has(n))throw Error('Il risultato contiene un dipendente duplicato nella stessa giornata. Nessun turno modificato.');
   seen.add(n);
  }
 }
 return true;
}
const api={anonymize,restore,validateResult};
if(typeof module==='object'&&module.exports)module.exports=api;else root.GOPV84Privacy=api;
})(globalThis);
