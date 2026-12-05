// Dati sintetici per i test UI 90 (12 persone fittizie, 4 reparti, settimana 7–13 dicembre 2026). Eseguito nella pagina.
module.exports=function seed(){const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
 const groups=['CASSE','CALZATURE','ABBIGLIAMENTO','ATTREZZI'];
 const names=['ROSSI ANNA','BIANCHI LUCA','VERDI SARA','NERI PAOLO','GIALLI MARTA','BLU ENRICO','VIOLA GIULIA','ARANCIO DARIO','ROSA ELENA','GRIGI MARCO','BRUNI LIA','CELESTI UGO'];
 const sh=[['09:00','13:00','14:00','18:00'],['12:00','20:00'],['09:00','15:00'],['14:00','21:00'],['10:00','14:00','16:00','20:00']];
 const entries={};days.forEach((g,gi)=>{entries[g]=names.flatMap((n,i)=>((i+gi)%7===6||(i+gi)%7===5&&i%2)?[]:[(s=>({dipendente:n,_grp:groups[i%4],dept:groups[i%4],_slot:0,e1:s[0],u1:s[1],...(s[2]?{e2:s[2],u2:s[3]}:{})}))(sh[(i*3+gi)%5])]);});
 entries.MER=entries.MER.filter(r=>r.dipendente!=='VERDI SARA');entries.MER.push({dipendente:'VERDI SARA',causale:'FERIE',_grp:'CALZATURE'});
 Object.assign(D,{nome_pv:'PV Demo',codice_negozio:'DEMO1',nome_manager:'Manager Demo',week_start:'2026-12-07',week_status:'bozza',week_status_by_week:{'2026-12-07':'bozza'},entries,
  gruppi_presidio:groups.map(g=>({nome:g,righe:3,min_persone:1})),
  turni_db:Object.fromEntries(names.map((n,i)=>[n,{nome:n,matricola:'S'+String(i).padStart(3,'0'),fte:i<8?40:24,giorni_lav_contratto:i<8?5:4,riposi_min:2,gruppo_presidio:groups[i%4],fless:true,turni:{A:{},B:{},C:{}}}])),_dipOrdine:names});
 D.produttivita.prod_bdg=150;D.produttivita.fte_bdg=10;D.produttivita.giorni=days.map((g,i)=>({...(D.produttivita.giorni||[])[i],ricavi_bdg:[4200,3900,4100,4600,5200,7800,6100][i],ricavi_cons:i<3?[4000,4100,3800][i]:0}));
 document.getElementById('wkstart').value='2026-12-07';updateWkLbl();buildTabs();v68ShowHome();};
