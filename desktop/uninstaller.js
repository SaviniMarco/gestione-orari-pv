'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),os=require('os'),readline=require('readline'),{spawn,execFileSync}=require('child_process');
function targets(local){const parent=path.join(local,'Programs','GestioneOrariPV-versioni');if(!fs.existsSync(parent))return[];return fs.readdirSync(parent).map(n=>path.join(parent,n)).filter(p=>!fs.lstatSync(p).isSymbolicLink()&&fs.existsSync(path.join(p,'app','server.js'))&&fs.existsSync(path.join(p,'1_APRI_PROGRAMMA.cmd')));}
module.exports={targets};
async function main(){
 if(process.platform!=='win32')throw new Error('Questo disinstallatore è per Windows.');
 const local=process.env.LOCALAPPDATA;if(!local)throw new Error('Cartella utente non disponibile.');
 console.log('Disinstalla Gestione Orari PV. Database, orari, dipendenti e backup saranno conservati.');
 console.log('Prima salva e chiudi tutte le finestre del programma.');
 const a=await new Promise(resolve=>{const r=readline.createInterface({input:process.stdin,output:process.stdout});r.question('Scrivi DISINSTALLA per procedere: ',v=>{r.close();resolve(v);});});if(a.trim().toUpperCase()!=='DISINSTALLA')return;
 let info;try{info=JSON.parse(fs.readFileSync(path.join(local,'GestioneOrariPV','server.json')));}catch{}
 if(info){const h=await new Promise(resolve=>{const req=http.get({host:'127.0.0.1',port:info.port,path:'/health',timeout:1500},res=>{let s='';res.on('data',c=>s+=c);res.on('end',()=>{try{resolve(JSON.parse(s));}catch{resolve(null);}});});req.on('error',()=>resolve(null));req.on('timeout',()=>{req.destroy();resolve(null);});});if(h?.ok&&h.pid===info.pid&&typeof h.version==='string')process.kill(info.pid);}
 const q=s=>"'"+s.replace(/'/g,"''")+"'";
 const dirs=targets(local);
 const script=`$ErrorActionPreference='Stop';$desktop=[Environment]::GetFolderPath('Desktop');$menu=Join-Path ([Environment]::GetFolderPath('Programs')) 'Gestione Orari PV';Remove-Item -LiteralPath (Join-Path $desktop 'Gestione Orari PV.lnk') -Force -ErrorAction SilentlyContinue;foreach($n in @('Gestione Orari PV.lnk','Disinstalla Gestione Orari PV.lnk')){Remove-Item -LiteralPath (Join-Path $menu $n) -Force -ErrorAction SilentlyContinue};if((Test-Path $menu) -and !(Get-ChildItem $menu)){Remove-Item -LiteralPath $menu};Remove-Item -LiteralPath 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GestioneOrariPV' -Recurse -Force -ErrorAction SilentlyContinue;Write-Host 'Database e backup conservati.';Start-Sleep -Seconds 3;foreach($p in @(${dirs.map(q).join(',')})){try{Remove-Item -LiteralPath $p -Recurse -Force}catch{Write-Host ('Elimina MANUALMENTE questa cartella dopo il riavvio: '+$p)}};Read-Host 'Rimozione terminata. Premi Invio'`;
 const child=spawn('powershell.exe',['-NoProfile','-Command',script],{detached:true,stdio:'inherit',windowsHide:false});child.unref();
}
if(require.main===module)main().catch(e=>{console.error('Disinstallazione non completata: '+e.message);process.exitCode=1;});
