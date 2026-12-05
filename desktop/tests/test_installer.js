const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const {copyVersion,verify}=require('../install-core');
const local=fs.mkdtempSync(path.join(os.tmpdir(),'orari-install-'));
const originalRename=fs.renameSync;let copies=[];
try{
 const old=path.join(local,'Programs','GestioneOrariPV');fs.mkdirSync(old,{recursive:true});fs.writeFileSync(path.join(old,'precedente.txt'),'mantieni');
 const data=path.join(local,'GestioneOrariPV','data');fs.mkdirSync(data,{recursive:true});fs.writeFileSync(path.join(data,'gestione_orari.db'),'dati da preservare');
 fs.renameSync=()=>{const e=new Error('EPERM simulato');e.code='EPERM';throw e;};
 const a=copyVersion(path.resolve(__dirname,'..'),local);copies.push(a);verify(a);console.log('PASS installazione con rename vietato');
 assert.equal(fs.readFileSync(path.join(old,'precedente.txt'),'utf8'),'mantieni');console.log('PASS installazione precedente preservata');
 assert.equal(fs.readFileSync(path.join(data,'gestione_orari.db'),'utf8'),'dati da preservare');console.log('PASS database esistente non modificato');
 const b=copyVersion(path.resolve(__dirname,'..'),local);copies.push(b);assert.notEqual(a,b);verify(b);console.log('PASS seconda installazione in cartella distinta');
 fs.writeFileSync(path.join(b,'runtime_cache','node.exe'),'incompleto');assert.throws(()=>verify(b),/Motore incompleto/);console.log('PASS runtime incompleto respinto');
}finally{fs.renameSync=originalRename;fs.rmSync(local,{recursive:true,force:true});}
