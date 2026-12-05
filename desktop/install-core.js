'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const RUNTIME_HASH='63c259c81e5d472b5f11c8d506070130cb04a1ecf84b80377a34ed6ec9048088';
function verify(root){
 for(const name of ['app/index.html', 'app/ux76.js', 'app/ux76.css','app/ux77.js','app/groups77.js','app/issues78.js','app/solver79.js','app/jszip.min.js','app/people82.js','app/Modello_Dipendenti.xlsx','uninstaller.js','4_DISINSTALLA_PROGRAMMA.cmd','app/server.js','app/week-audit83.js','app/approval83.js','app/correttiva82.js','app/correttiva82.css','app/privacy84.js','app/realtime85.js','app/productivity86.js','app/productivity86.css','app/productivity-ui86.js','app/workbook86.js','app/desktop-api.js','runtime_cache/node.exe','icon.ico','1_APRI_PROGRAMMA.cmd','VERIFICA_MOTORE.cmd'])if(!fs.existsSync(path.join(root,name)))throw new Error('Manca '+name+'. Estrai tutto lo ZIP.');
 const h=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'runtime_cache','node.exe'))).digest('hex');
 if(h!==RUNTIME_HASH)throw new Error('Motore incompleto o danneggiato. Estrai nuovamente il pacchetto.');
}
function copyVersion(source,local){
 verify(source);
 const parent=path.join(local,'Programs','GestioneOrariPV-versioni');
 if(path.resolve(parent).startsWith(path.resolve(source)+path.sep))throw new Error('Estrai il pacchetto in una cartella separata, ad esempio Download.');
 fs.mkdirSync(parent,{recursive:true});const target=fs.mkdtempSync(path.join(parent,'87-'));
 try{for(const name of fs.readdirSync(source))fs.cpSync(path.join(source,name),path.join(target,name),{recursive:true});verify(target);return target;}catch(e){throw new Error('Copia non completata. La precedente installazione è conservata. '+e.message);}
}
module.exports={copyVersion,verify};
