/* Festività nazionali (fonte unica dalla Fase 12). Usata dal calendario, dai presidi per reparto (fasce «Festivi»)
 * e dal controllo settimanale anche sul server (Node). Date in formato locale AAAA-MM-GG.
 * Correzione: prima la data di Pasqua era convertita con toISOString (ora UTC) e in Italia risultava il giorno prima:
 * il Sabato Santo era segnato «Pasqua» e la domenica di Pasqua «Pasquetta». */
(function(root){
'use strict';
const FISSE={'01-01':'Capodanno','01-06':'Epifania','04-25':'Liberazione','05-01':'Festa del Lavoro','06-02':'Festa della Repubblica',
 '08-15':'Ferragosto','11-01':'Ognissanti','12-08':'Immacolata Concezione','12-25':'Natale','12-26':'Santo Stefano'};
const DAL_2026={'10-04':'San Francesco d\'Assisi (patrono d\'Italia)'};// festività reintrodotta dal 2026
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function pasqua(anno){// algoritmo di Butcher
 const a=anno%19,b=Math.floor(anno/100),c=anno%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30;
 const i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mese=Math.floor((h+l-7*m+114)/31),giorno=((h+l-7*m+114)%31)+1;
 return new Date(anno,mese-1,giorno);}
/** {AAAA-MM-GG: nome} dell'anno; patrono = 'MM-GG' facoltativo. */
function anno(y,patrono,patronoNome){const out={};y=Number(y);
 Object.entries(FISSE).forEach(([md,n])=>out[y+'-'+md]=n);if(y>=2026)Object.entries(DAL_2026).forEach(([md,n])=>out[y+'-'+md]=n);
 const p=pasqua(y);out[key(p)]='Pasqua';const pl=new Date(p);pl.setDate(p.getDate()+1);out[key(pl)]='Pasquetta';
 if(patrono)out[y+'-'+patrono]=patronoNome||'Patrono';return out;}
const ANNI=new Map();// festività dell'anno già calcolate (anno + patrono): il controllo le chiede per ogni fascia
function nome(dateKey,state){const y=parseInt(String(dateKey).slice(0,4),10);if(!y)return null;const k=y+'|'+(state?.patrono_data||'')+'|'+(state?.patrono_nome||'');
 let a=ANNI.get(k);if(!a){a=anno(y,state?.patrono_data,state?.patrono_nome);if(ANNI.size<200)ANNI.set(k,a);}return a[dateKey]||null;}
const api={anno,nome,pasqua,key};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPVFestivi=api;
})(typeof window!=='undefined'?window:globalThis);
