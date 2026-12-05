(function(root){
'use strict';
const titles={PRESIDIO_MINIMO:'Presidio minimo',REPARTO_MINIMO:'Copertura reparto',CASSA_MINIMA:'Copertura cassa',TARGET_REPARTO_HARD:'Obiettivo reparto'};
function summarize(issues){const grouped=[],buckets=new Map();for(const issue of issues||[]){if(!titles[issue.code]||!issue.day||!issue.time||issue.have===undefined||issue.required===undefined){grouped.push({...issue,slotCount:1});continue;}const key=JSON.stringify([issue.code,issue.day,issue.group||'',issue.have,issue.required]);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(issue);}
for(const bucket of buckets.values()){bucket.sort((a,b)=>a.time.localeCompare(b.time));let last;for(const x of bucket){if(last&&last.until===x.time){last.until=x.until;last.slotCount++;}else{last={...x,until:x.until||x.time,slotCount:1};grouped.push(last);}last.message=`${last.day} ${last.time}–${last.until}: ${last.group||'presidio'} ${last.have}/${last.required}.`;}}
return grouped;}
function missing(state){const valid=new Set((state.gruppi_presidio||[]).map(g=>g.nome));return Object.entries(state.turni_db||{}).filter(([n,d])=>!d?.escluso_presidio&&(!d?.gruppo_presidio||!valid.has(d.gruppo_presidio))).map(([n])=>n);}
root.v78SummarizeIssues=summarize;root.v78MissingGroups=missing;root.v78IssueTitle=code=>titles[code]||String(code).replace(/_/g,' ').toLowerCase();
if(typeof module!=='undefined')module.exports={summarize,missing};
})(typeof window!=='undefined'?window:globalThis);
