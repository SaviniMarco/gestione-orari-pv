(function(root){
'use strict';
const fields=new Set(['_grp','grp','dept','gruppo','gruppo_presidio','reparto','group']);
const arrays=new Set(['gruppi','reparti_abilitati','reparti']);
function references(state,name){let used=false;function visit(x){if(!x||typeof x!=='object')return;for(const [k,v]of Object.entries(x)){if(fields.has(k)&&v===name)used=true;if(arrays.has(k)&&Array.isArray(v)&&v.includes(name))used=true;if(k===name)used=true;visit(v);}}const copy={...state};delete copy.gruppi_presidio;visit(copy);return used;}
function apply(state,draft){
 const next=JSON.parse(JSON.stringify(state)),old=state.gruppi_presidio||[],names=draft.map(g=>String(g.nome||'').trim().toUpperCase());
 if(!names.length)throw new Error('Mantieni almeno un reparto.');
 if(names.some(n=>!n||! /^[A-ZÀ-Ü0-9 _.-]+$/.test(n)))throw new Error('Usa nomi con lettere, numeri, spazi, punto o trattino.');
 if(new Set(names).size!==names.length)throw new Error('Ogni reparto deve avere un nome diverso.');
 for(const g of old)if(!draft.some(d=>d.original===g.nome)&&references(state,g.nome))throw new Error('Il reparto '+g.nome+' è usato da dipendenti, orari o regole: non può essere eliminato.');
 const mapping=Object.assign(Object.create(null),Object.fromEntries(draft.map((d,i)=>[d.original,names[i]]).filter(([original])=>original)));
 function visit(x,parent=''){if(!x||typeof x!=='object')return;for(const k of Object.keys(x)){let v=x[k];if(fields.has(k)&&typeof v==='string'&&mapping[v])x[k]=mapping[v];else if(arrays.has(k)&&Array.isArray(v))x[k]=v.map(a=>typeof a==='string'?(mapping[a]||a):a);visit(x[k],k);}if(!Array.isArray(x)&&['dept_rules','reparti_rules','regole_reparti'].includes(parent)){const entries=Object.entries(x);for(const k of Object.keys(x))delete x[k];for(const [k,v]of entries)x[mapping[k]||k]=v;}}
 delete next.gruppi_presidio;visit(next);
 next.gruppi_presidio=draft.map((d,i)=>{const g={...d,nome:names[i],righe:Math.max(1,Number(d.righe)||1)};delete g.original;return g;});return next;
}
root.GOPVGroups77={apply,references};if(typeof module!=='undefined')module.exports=root.GOPVGroups77;
})(typeof window!=='undefined'?window:globalThis);
