// Rigenera app/Modello_Dipendenti.xlsx (modello vuoto dell'anagrafica: reparti, fasce, regole, dipendenti, turni A/B/C)
// dalla stessa funzione usata dall'esportazione del programma (app/anagrafica98.js). Uso: node tools/genera_modello_anagrafica.js
'use strict';
const fs=require('node:fs'),path=require('node:path');
const JSZip=require('../app/jszip.min.js');
const A=require('../app/anagrafica98.js');
(async()=>{const buf=await A.write(A.tables({},{filled:false}),JSZip,'nodebuffer');
 fs.writeFileSync(path.join(__dirname,'..','app','Modello_Dipendenti.xlsx'),buf);console.log('Modello_Dipendenti.xlsx: '+buf.length+' byte');})();
