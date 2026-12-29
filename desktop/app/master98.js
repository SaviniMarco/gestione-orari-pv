/* Excel unico del negozio (richiesta Marco 11/12, T-269): UN file con un foglio per argomento che contiene tutto ciò che
 * nel programma si inserisce a mano. Si scarica già compilato, lo completa Marco o un'AI, si ricarica: il programma
 * importa quello che trova. Cella vuota = il dato resta com'è; «-» = cancella quel valore; persone e reparti che non
 * compaiono nel file NON vengono eliminati. Si possono caricare più file (anche di anni diversi): ognuno porta i dati
 * annuali nel suo anno (foglio «Anno») e gli altri anni restano com'erano.
 * Fogli → dove finiscono (stesse fonti delle schermate, nessun archivio nuovo):
 *   Negozio, Orari negozio, Regole, Presidio per fascia → D (dati negozio), scheduler_cfg (Regole e presidi, Money Time,
 *     calcolo Colab, Zucchetti)
 *   Reparti, Fasce reparto, Regole reparto, Dipendenti, Turni ABC → anagrafica98.js (invariato)
 *   Dipendenti altro → campi della scheda persona non presenti in «Dipendenti» (pianificazione, limiti per tipologia)
 *   Ferie e assenze → D.ferie_annuali (stessa struttura di Ferie e assenze, v73SaveCalendarEvent)
 *   Anno, Giorni, Settimane, Ingressi, Periodi, Festività → annuale98.js (invariato)
 * Restano fuori (si fanno nelle schermate): turni della settimana in griglia, causali di assenza e codici Zucchetti
 * delle causali, scelte manuali delle singole fasce Money Time, richieste/approvazioni, storico e archivio settimane.
 * Funzioni pure (Node e browser): tables, inspect, write, read. */
(function(root){
'use strict';
const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
const AN=()=>root.GOPVAnagrafica||req('./anagrafica98.js');
const YR=()=>root.GOPVAnnuale||req('./annuale98.js');
const PX=()=>root.GOPVPeopleExcel||req('./people82.js');
const B=()=>root.GOPV86||req('./productivity86.js');
const G=()=>root.GOPVCal||req('./calendario330.js');
const RS=()=>root.GOPVRisorse||req('./risorse100.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const MODEL='GOPV98-MASTER-1';
const S={negozio:'Negozio',orari:'Orari negozio',regole:'Regole',fasce:'Presidio per fascia',altro:'Dipendenti altro',assenze:'Ferie e assenze',att:'Attività',attp:'Attività persone',attf:'Attività fasce',indf:'Indisponibilità fisse',tipi:'Tipologie di turno'};
const HEAD={
 negozio:['Campo','Valore','Note'],
 orari:['Giorno','Aperto','Apertura','Chiusura','Pre-apertura minuti','Pre-apertura persone','Post-chiusura minuti','Post-chiusura persone','Pre-apertura responsabili','Pre-apertura con le chiavi','Post-chiusura responsabili','Post-chiusura con le chiavi'],
 regole:['Argomento','Impostazione','Valore','Valori ammessi','Codice'],
 fasce:['Ora',...DAYS],
 altro:['Matricola','Persona','Chi pianifica i turni','Contratto solo weekend','Max chiusure a settimana','Max aperture a settimana','Max mattine a settimana','Max pomeriggi a settimana'],
 assenze:['Matricola','Persona','Tipo','Dal','Al','Dalle','Alle','Ore al giorno','Stato','Nota','Elimina'],
 att:['Codice','Nome','Reparto','Modalità','Dalle','Alle','Durata (h)','Monte ore (h)','Ricorrenza','Giorni','Ogni N settimane','Giorno del mese','Date',
  'Valida dal','Valida al','Persone minime','Persone desiderate','Persone massime','Responsabili minimi','Obbligatoria','Conta nel presidio vendita',
  'Anche fuori orario','Anche a negozio chiuso','Priorità','Stato','Descrizione','Continuità','Blocco minimo (min)','Blocco massimo (min)','Tutti abilitati'],
 attp:['Codice attività','Attività','Matricola','Persona','Ruolo','Responsabile'],
 attf:['Codice attività','Attività','Giorno','Dalle','Alle','Persone minime','Persone desiderate','Persone massime'],
 // D-391: indisponibilità fisse del dipendente (foglio facoltativo: assente = invariate; presente = elenco completo)
 indf:['Matricola','Persona','Giorno','Dalle','Alle','Motivo','Valida dal','Valida al','Quanto conta'],
 // D-397: tipologie di spezzato (foglio facoltativo: assente = invariate; presente = elenco completo; vuoto = un solo spezzato con le regole)
 tipi:['Nome','Durata da (h)','Durata fino a (h)','Parte da (h)','Parte fino a (h)','Pausa da (h)','Pausa fino a (h)','Ampiezza massima (h)','Tempo pieno','Part time','Massimo a settimana tempo pieno','Massimo a settimana part time']};
const TIPI_F=['dur_min','dur_max','parte_min','parte_max','pausa_min','pausa_max','ampiezza_max'];
// Attività operative (EV-12): stesse scelte della schermata Attività operative (ui100-attivita.js).
const AMOD=[['fissa','Orario fisso'],['fascia','Fascia flessibile'],['monte_giorno','Monte ore al giorno'],['monte_settimana','Monte ore nella settimana'],
 ['matrice:fabbisogno','Matrice: persone per fascia'],['matrice:finestre:giorno','Matrice: monte ore al giorno nelle fasce'],['matrice:finestre:settimana','Matrice: monte ore nella settimana nelle fasce']];
// EV-39: chiave della modalità come nel file (la matrice porta anche il tipo e, per le finestre, giorno/settimana)
const modeKey=a=>a.modalita!=='matrice'?a.modalita:a.matrice?.tipo==='finestre'?'matrice:finestre:'+(a.matrice.monte_per==='giorno'?'giorno':'settimana'):'matrice:fabbisogno';
const ARIC=[['una_tantum','Una volta'],['giornaliera','Ogni giorno'],['giorni','Giorni scelti'],['settimanale','Ogni settimana'],['ogni_n_settimane','Ogni N settimane'],['mensile','Ogni mese'],['date','Date specifiche'],['periodo','Periodo']];
const ASTATI=[['attiva','Attiva'],['sospesa','Sospesa'],['archiviata','Archiviata']];
const ACONT=[['preferita','Preferita'],['obbligatoria','Obbligatoria'],['nessuna','Nessuna']];
const AROLE=[['obbligatorie','Obbligatoria'],['preferenziali','Preferenziale'],['abilitate','Abilitata'],['escluse','Esclusa']];
const R='rules_v61.',V=R+'vincoli.',L=R+'limiti.';
const MODES=[['hard','Obbligatoria'],['soft','Preferibile'],['off','Disattivata']];
// Catalogo delle impostazioni (stessi percorsi e limiti di Regole e presidi, Money Time, Genera con Colab, Zucchetti).
// [argomento, etichetta, percorso in scheduler_cfg, tipo, min|opzioni, max]
const RULES=[
 ['Presidio','Persone minime in negozio in ogni fascia','presidio_min_default','num',0,30],
 ['Presidio','Presidio minimo generale',V+'presidio_min_generale','mode'],
 ['Presidio','Obiettivo persone nelle fasce di punta (non usato nei calcoli: l’obiettivo viene dagli ingressi)',L+'presidio_target_default','num',0,30],
 ['Presidio','Più persone quando entrano più clienti',V+'presidio_target_curva','mode'],
 ['Presidio','Copertura minima dei reparti (regola generale)',V+'presidio_min_reparto','mode'],
 ['Money Time','Modalità Money Time','money_time_v100.mode','sel',[['auto','Automatica'],['misto','Mista'],['manuale','Manuale']]],
 ['Money Time','Soglia feriali (% del picco)','money_time_v100.soglia','num',30,100],
 ['Money Time','Soglia sabato e domenica (% del picco)','money_time_v100.soglia_weekend','num',30,100],
 ['Money Time','Picco di riferimento','money_time_v100.criterio','sel',[['giorno','Del giorno'],['settimana','Della settimana']]],
 ['Durata dei turni','Ore di contratto',V+'ore_contrattuali','mode'],
 ['Durata dei turni','Durata minima del turno',V+'min_ore_turno','mode'],['Durata dei turni','Durata minima del turno (h)',L+'min_ore_turno','num',1,12],
 ['Durata dei turni','Massimo ore al giorno',V+'max_ore_giorno','mode'],['Durata dei turni','Massimo ore al giorno (h)',L+'max_ore_giorno','num',4,13],
 ['Durata dei turni','Ore di fila senza pausa',V+'max_ore_continue','mode'],['Durata dei turni','Ore di fila senza pausa (h)',L+'max_ore_continue_h','num',2,12],
 ['Riposi','Riposo tra due turni',V+'riposo_11h','mode'],['Riposi','Riposo tra due turni (h)',L+'riposo_tra_turni_h','num',0,24],
 ['Riposi','Domeniche di riposo nel mese',V+'domeniche_riposo','mode'],['Riposi','Massimo domeniche di riposo nel mese',L+'domeniche_riposo_mese','num',0,5,1],
 ['Riposi','Riposi settimanali minimi',V+'riposi_minimi','mode'],['Riposi','Riposi minimi tempo pieno (gg)',L+'min_riposi_ft','num',0,4,1],['Riposi','Riposi minimi part time (gg)',L+'min_riposi_pt','num',0,5,1],
 ['Riposi','Riposi consecutivi',V+'riposi_consecutivi','mode'],
 ['Riposi','Massimo giorni lavorati di fila',V+'max_giorni_consecutivi','mode'],['Riposi','Massimo giorni lavorati di fila (gg)',L+'max_giorni_consecutivi','num',2,7,1],
 ['Turni spezzati','Spezzati per settimana',V+'max_spezzati_sett','mode'],['Turni spezzati','Massimo spezzati per settimana',L+'max_spezzati_sett','num',0,7,1],
 ['Turni spezzati','Turni corti senza spezzato',V+'no_spezzato_sotto_6h','mode'],['Turni spezzati','Si spezza solo oltre (h)',L+'spezzato_min_ore_giorno','num',2,10],
 ['Turni spezzati','Regole di pausa per durata del turno',V+'regole_pausa','mode'],
 ['Turni spezzati','Durata minima di ogni parte',V+'min_parte_spezzato','mode'],['Turni spezzati','Durata minima di ogni parte (h)',L+'min_parte_spezzato_h','num',.5,6],
 ['Turni spezzati','Turno con pausa breve (non è uno spezzato)',V+'parti_turno_con_pausa','mode'],['Turni spezzati','Pausa breve fino a (min)',L+'pausa_breve_max_min','num',15,180],
 ['Turni spezzati','Pausa tra le due parti',V+'max_pausa_spezzato','mode'],['Turni spezzati','Pausa minima tra le parti (h)',L+'min_pausa_spezzato_h','num',0,6],['Turni spezzati','Pausa massima tra le parti (h)',L+'max_pausa_spezzato_h','num',.5,12],
 // revisione 22/12: prima solo nella vecchia pagina Scheduler
 ['Turni spezzati','Pausa minima da contratto (min)',L+'pausa_ccnl_min','num',0,120,5],['Turni spezzati','Spezzato lungo: pausa da (h)','soglia_conteggio_spezzato_h','num',.25,5],
 ['Turni spezzati','Massimo per tipologia di turno',V+'tipologie_settimana','mode'],
 ['Turni spezzati','Massimo chiusure a settimana (0 = nessun limite)',L+'max_chiusure_sett','num',0,7,1],['Turni spezzati','Massimo aperture a settimana (0 = nessun limite)',L+'max_aperture_sett','num',0,7,1],
 ['Turni spezzati','Massimo mattine a settimana (0 = nessun limite)',L+'max_mattine_sett','num',0,7,1],['Turni spezzati','Massimo pomeriggi a settimana (0 = nessun limite)',L+'max_pomeriggi_sett','num',0,7,1],
 ['Cassa e chiavi','Copertura minima della cassa',V+'cassa_min','mode'],
 ['Cassa e chiavi','Ore di cassa per persona',V+'cassa_max_ore_persona','mode'],['Cassa e chiavi','Massimo ore di cassa a settimana (0 = nessun limite)',L+'max_ore_cassa_sett_default','num',0,40],
 ['Cassa e chiavi','Chiavi in apertura',V+'chiavi_apertura','mode'],['Cassa e chiavi','Persone con le chiavi in apertura',L+'apertura_min_chiavi','num',0,5,1],
 ['Cassa e chiavi','Chiavi in chiusura',V+'chiavi_chiusura','mode'],['Cassa e chiavi','Persone con le chiavi in chiusura',L+'chiusura_min_chiavi','num',0,5,1],
 ['Cambi di reparto','Cambi di reparto nella giornata',V+'cambi_reparto','mode'],['Cambi di reparto','Massimo cambi al giorno per persona (0 = nessun cambio)',L+'max_cambi_reparto_giorno','num',0,6,1],
 ['Assenze e turni fissati','Turni bloccati',V+'turni_manual_locked','mode'],['Assenze e turni fissati','Turni preferiti',V+'turni_manual_preferred','mode'],
 ['Equità e stabilità','Distribuire le chiusure',V+'equita_chiusure','mode'],['Equità e stabilità','Distribuire sabati e domeniche',V+'equita_weekend','mode'],
 ['Equità e stabilità','Distribuire gli spezzati',V+'equita_spezzati','mode'],['Equità e stabilità','Cambiare poco dopo la pubblicazione',V+'stabilita_post_pubblicazione','mode'],
 ['Equità e stabilità','Ruotare i turni standard A/B/C','fixed_template_rotation','sel',[[true,'Sì'],[false,'No']]],
 ['Calcolo Colab','Giorni da conservare','freeze_mode','sel',[['nessuno','Ricalcola tutti i giorni'],['prima_oggi','Conserva i giorni prima di oggi'],['fino_oggi','Conserva fino a oggi incluso']]],
 ['Calcolo Colab','Tipo di calcolo','solver_strategy.mode','sel',[['heavy_colab','Calcolo completo'],['feasible_first','Prima una soluzione possibile'],['diagnostic_30min','Controllo rapido a 30 minuti'],['quality_refine','Migliora una soluzione esistente']]],
 ['Calcolo Colab','Precisione dell’orario (minuti)','solver_strategy.gran_slot_final','sel',[[15,'15'],[30,'30']]],
 ['Calcolo Colab','Tempo massimo soluzione A (min)','solver_strategy.tempo_max_a_min','num',5,180,1],
 ['Calcolo Colab','Tempo massimo soluzione B (min)','solver_strategy.tempo_max_b_min','num',1,90,1],
 ['Calcolo Colab','Potenza di calcolo (thread)','solver_strategy.n_workers','num',1,16,1],
 ['Zucchetti','Formato della data nel CSV','zucchetti_profile.date_format','sel',[['DD/MM/YYYY','GG/MM/AAAA'],['YYYY-MM-DD','AAAA-MM-GG']]]];
// D-397: valori e modalità propri del part time (vuoto o «-» = come il tempo pieno), stessi limiti delle righe del tempo pieno.
{const T7=root.GOPVTurni397||req('./turni397.js');if(T7)for(const [,vk,lims,lab] of T7.PT_RULES){
 if(vk)RULES.push(['Part time',lab+' (part time)',R+'pt_v397.vincoli.'+vk,'mode']);
 for(const [lk] of lims){const f=RULES.find(x=>x[2]===L+lk);if(f)RULES.push(['Part time',f[1]+' (part time)',R+'pt_v397.limiti.'+lk,f[3],f[4],f[5],f[6]]);}}}
const isPT=p=>p.includes('.pt_v397.');
const STORE=[['nome_pv','Nome punto vendita','text'],['codice_negozio','Codice negozio','text'],['nome_manager','Store manager','text'],
 ['patrono_data','Patrono (GG/MM)','patrono'],['patrono_nome','Nome del patrono','text'],['ore_full_time','Ore settimanali di un tempo pieno','num',10,60]];
const PIAN=[['auto','Automatica (Colab)'],['manuale','A mano dal direttore'],['non_disponibile','Temporaneamente non disponibile']];
const LIMITS=[['max_chiusure_sett',4],['max_aperture_sett',5],['max_mattine_sett',6],['max_pomeriggi_sett',7]];
// Stessi tipi di Ferie e assenze (ui90-absences.js) e di v73SaveCalendarEvent.
const TYPES=[['ferie','Ferie'],['permesso','Permesso (giornata)'],['permesso_ore','Permesso a ore'],['ferie_ore','Ferie a ore'],['malattia','Malattia'],['formazione','Formazione'],['congedo','Congedo'],['maternita','Maternità'],['assenza','Assenza non retribuita'],['aspettativa','Aspettativa'],['festivita','Festività'],['indisp_giornata','Non disponibile (giornata)'],['indisp_oraria','Non disponibile (fascia oraria)'],['vincolo_pianif','Vincolo di pianificazione']];
// D-408: indisponibilità tassativa o da evitare (nel foglio Indisponibilità fisse e, per data, in Ferie e assenze)
const FORZA=[['','Tassativa'],['evitare','Da evitare se possibile']],EV_TYPES=[['evita_giornata','Da evitare se possibile (giornata)'],['evita_oraria','Da evitare se possibile (fascia oraria)']];
const PARTIAL_PAID=new Set(['permesso_ore','ferie_ore']),PARTIAL_BLOCK=new Set(['indisp_oraria','vincolo_pianif']);
const STATI=[['approvato','Approvata'],['da_approvare','In attesa'],['respinto','Respinta']];
const ANAG=['Reparti','Fasce reparto','Regole reparto','Dipendenti','Turni ABC'];
const ANNUAL=['Giorni','Settimane','Ingressi','Periodi','Festività'];

const clean=v=>String(v??'').trim();
const key=v=>clean(v).normalize('NFC').replace(/\s+/g,' ').toLocaleUpperCase('it-IT');
const unset=v=>clean(v)==='';
const del=v=>clean(v)==='-';
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const pad=n=>String(n).padStart(2,'0');
const it=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'';
const get=(o,p)=>p.split('.').reduce((x,k)=>x==null?undefined:x[k],o);
function put(o,p,v){const ps=p.split('.');for(let i=0;i<ps.length-1;i++)o=o[ps[i]]&&typeof o[ps[i]]==='object'?o[ps[i]]:(o[ps[i]]={});if(v===undefined)delete o[ps.at(-1)];else o[ps.at(-1)]=v;}
const show=v=>v==null||v===''?'':typeof v==='boolean'?(v?'Sì':'No'):v;
const tab=(tables,name)=>Object.entries(tables).find(([k])=>key(k)===key(name))?.[1]||null;
const filled=rows=>(rows||[]).slice(1).some(r=>(r||[]).some(v=>!unset(v)));
function numIn(v,label,min,max,integer){return YR().num(v,label,{min,max,integer:!!integer});}

// ---------- modello: tutto ciò che c'è nel programma, più le celle vuote da compilare ----------
function istruzioni(D,y){return [['Excel unico del negozio · '+(D?.nome_pv||D?.codice_negozio||'negozio')+' · anno '+y+' · modello '+MODEL],
 ['COME SI USA: scarica il file dal programma (Configurazione › Excel unico del negozio), compila, ricarica trascinandolo nello stesso riquadro. Puoi caricare più file insieme (es. l’anno in corso e il successivo). Scarica un file nuovo ogni volta: un file vecchio contiene i valori di quando l’hai scaricato.'],
 ['REGOLE GENERALI: cella vuota = il dato del programma resta com’è. «-» (trattino) = cancella quel valore. Persone e reparti che non compaiono nel file NON vengono eliminati. Si salva tutto insieme o niente, dopo un punto di ripristino.'],
 ['ANNO: il foglio «Anno» dice a quale anno appartengono i fogli Giorni, Settimane, Ingressi, Periodi, Festività. Gli altri anni non cambiano: il 2026 e il 2027 si caricano con due file e restano entrambi. Una settimana a cavallo di due anni usa per ogni giorno i dati del suo anno.'],
 ['FORMATI: date GG/MM/AAAA; orari HH:MM (09:30); numeri senza formule, decimali con la virgola o il punto; Sì/No; i valori con elenco a tendina vanno scelti dall’elenco (colonna «Valori ammessi» nel foglio Regole).'],
 ['FOGLI: Negozio (dati del punto vendita) · Orari negozio (regola generale per giorno) · Regole (tutte le regole di Regole e presidi, Money Time, calcolo Colab, Zucchetti) · Presidio per fascia (eccezioni orarie al presidio minimo) · Reparti, Fasce reparto, Regole reparto · Dipendenti, Turni ABC, Dipendenti altro · Ferie e assenze · Attività, Attività persone, Attività fasce · Anno, Giorni, Settimane, Ingressi, Periodi, Festività.'],
 ['Regole: cambia solo la colonna «Valore». Non cambiare «Codice». Obbligatoria = blocca la validazione; Preferibile = il motore ci prova; Disattivata = non controllata.'],
 ['Presidio per fascia: persone minime per ora e giorno, solo dove diverse dal valore generale (Regole › Persone minime in negozio). «-» toglie l’eccezione.'],
 ...AN().ISTR.slice(1).map(r=>['Anagrafica · '+r[0]]),
 ['Dipendenti altro: una riga per matricola già presente in Dipendenti. Chi pianifica: Automatica (Colab), A mano dal direttore, Temporaneamente non disponibile. Limiti per tipologia vuoti = regola generale.'],
 ['Ferie e assenze: una riga per periodo (Dal… Al…, anche un solo giorno). Tipo dall’elenco; Dalle/Alle solo per Permesso a ore, Ferie a ore, Non disponibile (fascia oraria) e Vincolo di pianificazione. Ore al giorno vuoto = ore di contratto ÷ giorni lavorativi. Elimina = Sì toglie le assenze di quei giorni.'],
 ...YR().tables({},y).Istruzioni.slice(3).map(r=>['Anno · '+r[0]]),
 ['PER UN’AI CHE COMPILA IL FILE: non rinominare fogli né intestazioni, non aggiungere colonne, non cambiare «Codice», «Anno» e le date del foglio Giorni. Lascia vuote le celle che non conosci: il programma conserva i dati esistenti. Matricole come testo (es. 00123). Non inventare persone: usa le matricole del foglio Dipendenti.'],
 ['Attività: una riga per attività operativa (scarico, inventario, riunioni…). Codice vuoto = nuova attività (il codice lo assegna il programma). Modalità e Ricorrenza dall’elenco; Giorni come LUN,MER; Date GG/MM/AAAA separate da virgola; ore in ore decimali (1,5 = 1 h 30). Per toglierla: Stato = Archiviata (lo storico resta).'],
 ['Attività: «Dalle» e «Alle» sono orari (07:00) oppure legati al negozio, come nel foglio Attività fasce: A-30 = 30 minuti prima dell’apertura, C = alla chiusura; così si spostano da sole nei giorni con orario diverso.'],
 ['Attività fasce: solo per le attività con modalità «Matrice». Una riga per fascia (Giorno, Dalle, Alle; per «persone per fascia» anche minime/desiderate/massime). Orari HH:MM oppure relativi all’orario del negozio: A-60 = 60 minuti prima dell’apertura, A = apertura, C+30 = 30 minuti dopo la chiusura. Per un giorno presente nel file le sue righe sostituiscono le fasce del programma; «-» in Dalle svuota il giorno; i giorni non presenti restano com’erano.'],
 ['Attività persone: una riga per persona e attività. Ruolo: Obbligatoria, Preferenziale, Abilitata, Esclusa («-» toglie il ruolo). Le persone non elencate mantengono il ruolo che hanno. Per un’attività nuova scrivi il suo nome nella colonna Attività e lascia vuoto il codice.'],
 ['NON SONO NEL FILE (si fanno nelle schermate): eccezioni delle singole settimane delle attività (annulla/sposta),  turni della settimana in griglia, causali di assenza e codici Zucchetti delle causali, scelte manuali delle singole fasce Money Time, richieste e approvazioni, storico e archivio delle settimane.']];}
function assenzeRows(D,y){const out=[],fa=D?.ferie_annuali?.[y]||{},db=D?.turni_db||{};
 for(const [n,days] of Object.entries(fa)){const p=db[n];if(!p||!clean(p.matricola))continue;let run=null;
  for(const d of Object.keys(days||{}).sort()){const e0=days[d];if(!e0||typeof e0!=='object'||e0.source==='fissa390'||!TYPES.some(t=>t[0]===String(e0.tipo).toLowerCase()))continue;const e=e0.sottotipo==='maternita'?{...e0,tipo:'maternita'}:e0.sottotipo==='ferie'?{...e0,tipo:'ferie_ore'}:e0;// D-391, D-437
   const f=(e.fasce_orarie||[])[0]||{},sig=JSON.stringify([e.tipo,e.ore,e.stato||'approvato',e.note||'',e.fasce_orarie||[]]);
   if(run&&run.sig===sig&&G().add(run.al,1)===d){run.al=d;continue;}
   if(run)out.push(run.row(run.al));
   run={sig,al:d,row:al=>[clean(p.matricola),n,TYPES.find(t=>t[0]===String(e.tipo).toLowerCase())[1],it(d),it(al),f.dal||'',f.al||'',PARTIAL_BLOCK.has(e.tipo)||PARTIAL_PAID.has(e.tipo)?'':e.ore??'',(STATI.find(s=>s[0]===(e.stato||'approvato'))||STATI[0])[1],e.note||'','']};}
  if(run)out.push(run.row(run.al));}
 for(const [n,p] of Object.entries(db)){if(!clean(p?.matricola))continue;let run=null;// D-408: date da evitare
  for(const d of Object.keys(p.da_evitare||{}).filter(d=>d.startsWith(String(y))).sort()){const e=p.da_evitare[d]||{},f=(e.fasce||[])[0],sig=JSON.stringify([e.fasce||[],e.note||'']);
   if(run&&run.sig===sig&&G().add(run.al,1)===d){run.al=d;continue;}if(run)out.push(run.row(run.al));
   run={sig,al:d,row:al=>[clean(p.matricola),n,EV_TYPES[f?1:0][1],it(d),it(al),f?.dal||'',f?.al||'','','',e.note||'','']};}
  if(run)out.push(run.row(run.al));}
 return out;}
function tables(D,y){y=Number(y);D=D||{};const c=D.scheduler_cfg||{},out={};
 out.Istruzioni=istruzioni(D,y);
 const an=YR().tables(D,y),ag=AN().tables(D,{filled:true});
 out.Anno=[...an.Anno.map(r=>r[0]==='Modello'?['Modello',MODEL]:r),['Scaricato il',new Date().toISOString().slice(0,16).replace('T',' ')]];
 out[S.negozio]=[HEAD.negozio,...STORE.map(([k,l,t,a,b])=>{let v=k==='ore_full_time'?(B()?.fullTimeHours?B().fullTimeHours(D):D[k]):D[k];
  if(t==='patrono'&&/^\d{2}-\d{2}$/.test(v||''))v=v.slice(3)+'/'+v.slice(0,2);return [l,v??'',t==='num'?'da '+a+' a '+b:t==='patrono'?'es. 24/06':''];})];
 out[S.orari]=[HEAD.orari,...DAYS.map((g,i)=>{const chiuso=!!c.chiuso_gg?.[g];const FO=root.GOPVFuori||req('./fuori392.js'),fv=k=>{const x=FO?.general(c,g,k);return x?[x.minuti,x.min]:['',''];},fx=k=>{const x=FO?.general(c,g,k);return x?[x.resp||'',x.chiavi||'']:['',''];};return [DAY_LONG[i],chiuso?'No':'Sì',chiuso?'':c.apertura_gg?.[g]||c.apertura||'',chiuso?'':c.chiusura_gg?.[g]||c.chiusura||'',...fv('pre'),...fv('post'),...fx('pre'),...fx('post')];})];
 out[S.regole]=[HEAD.regole,...RULES.map(([a,l,p,t,x,mx])=>{const v=get(c,p);
  const shown=t==='mode'?(MODES.find(m=>m[0]===v)||[null,''])[1]:t==='sel'?(x.find(o=>String(o[0])===String(v))||[null,''])[1]:show(v);
  return [a,l,shown,t==='mode'?MODES.map(m=>m[1]).join(' / ')+(isPT(p)?' / - (come il tempo pieno)':''):isPT(p)?'da '+x+' a '+mx+' / - (come il tempo pieno)':t==='sel'?x.map(o=>o[1]).join(' / '):'da '+x+' a '+mx,p];})];
 const hours=[];for(let h=6;h<24;h++)hours.push(pad(h)+':00');const pf=c.presidio_min_fasce||{};
 out[S.fasce]=[HEAD.fasce,...hours.map(h=>[h,...DAYS.map(g=>pf[g]?.[h]??'')])];
 for(const n of ANAG)out[n]=ag[n];
 const ppl=Object.entries(D.turni_db||{}).filter(([,p])=>p&&clean(p.matricola));
 out[S.altro]=[HEAD.altro,...ppl.map(([n,p])=>[clean(p.matricola),n,(PIAN.find(x=>x[0]===(p.pianificazione||'auto'))||PIAN[0])[1],p.contratto_weekend?'Sì':'No',...LIMITS.map(([k])=>p[k]??'')])];
 out[S.assenze]=[HEAD.assenze,...assenzeRows(D,y)];
 const cat=RS()?.catalog(D)||[],hh=m=>m?Math.round(Number(m)/60*100)/100:'',lab=(L,v)=>(L.find(x=>x[0]===v)||[null,''])[1],yes=v=>v?'Sì':'No';
 out[S.att]=[HEAD.att,...cat.map(a=>{const r=a.ricorrenza||{};return [a.id,a.nome,a.reparto||'',lab(AMOD,modeKey(a)),a.ora_da||'',a.ora_a||'',a.modalita==='fascia'?hh(a.durata_min):'',
  a.modalita?.startsWith('monte')?hh(a.monte_min):a.modalita==='matrice'&&a.matrice?.tipo==='finestre'?hh(a.matrice.monte_min):'',lab(ARIC,r.tipo),(r.giorni||[]).join(','),r.tipo==='ogni_n_settimane'?r.ogni_n||2:'',r.tipo==='mensile'?r.giorno_mese||1:'',
  (r.date||[]).map(it).join(', '),it(a.dal),it(a.al),a.persone_min??'',a.persone_desiderate??'',a.persone_max??'',a.responsabili_min||0,yes(a.obbligatoria!==false),yes(a.presidio_vendita===true),
  yes(a.fuori_orario!==false),yes(!!a.giorno_chiuso),a.priorita??3,lab(ASTATI,a.stato||'attiva'),a.descrizione||'',
  lab(ACONT,a.continuita==='obbligatoria'?'obbligatoria':a.continuita===false||a.continuita==='nessuna'?'nessuna':'preferita'),a.blocco_min_min||0,a.blocco_max_min||0,yes(!!a.persone?.tutti)];})];
 const pr=[];for(const a of cat){const P=a.persone||{},resp=new Set(P.responsabili||[]),seen=new Set();
  for(const [k,l] of AROLE)for(const n of P[k]||[]){seen.add(n);const p=D.turni_db?.[n];pr.push([a.id,a.nome,clean(p?.matricola),n,l,yes(resp.has(n))]);}
  for(const n of resp)if(!seen.has(n)){const p=D.turni_db?.[n];pr.push([a.id,a.nome,clean(p?.matricola),n,'',  'Sì']);}}
 out[S.attp]=[HEAD.attp,...pr];
 const fr=[];for(const a of cat){if(a.modalita!=='matrice')continue;const fab=a.matrice?.tipo!=='finestre';
  for(const g of DAYS)for(const f of (a.matrice?.giorni||{})[g]||[])fr.push([a.id,a.nome,g,f.da,f.a,fab?f.min??'':'',fab?f.des??'':'',fab?f.max??'':'']);}
 out[S.attf]=[HEAD.attf,...fr];
 {const T7=root.GOPVTurni397||req('./turni397.js'),L7=T7?.tipi(D)||[];out[S.tipi]=[HEAD.tipi,...L7.map(t=>[t.nome||'',...TIPI_F.map(k=>t[k]??''),t.ft?'Sì':'No',t.pt?'Sì':'No',t.max_ft||0,t.max_pt||0])];}
 out[S.indf]=[HEAD.indf,...ppl.flatMap(([n,p])=>(Array.isArray(p.indisp_fisse)?p.indisp_fisse:[]).map(r=>[clean(p.matricola),n,r.giorno,r.da||'',r.a||'',r.motivo||'',it(r.valida_dal),it(r.valida_al),FORZA.find(x=>x[0]===(r.forza||''))[1]]))];
 for(const n of ANNUAL)out[n]=an[n];
 return out;}
const yn='"Sì,No"',q=a=>'"'+a.map(x=>String(x).replace(/"/g,'')).join(',')+'"';
function lists(n){const a=YR().lists(n);if(Object.keys(a).length)return a;const b=AN().lists(n);if(Object.keys(b).length)return b;
 if(n===S.att)return {4:q(AMOD.map(x=>x[1])),9:q(ARIC.map(x=>x[1])),20:yn,21:yn,22:yn,23:yn,25:q(ASTATI.map(x=>x[1])),27:q(ACONT.map(x=>x[1]))};
 if(n===S.attp)return {5:q(AROLE.map(x=>x[1])),6:yn};
 if(n===S.attf)return {3:q(DAYS)};
 if(n===S.indf)return {3:q(DAYS),9:q(FORZA.map(x=>x[1]))};
 if(n===S.tipi)return {9:yn,10:yn};
 if(n===S.orari)return {2:yn};if(n===S.altro)return {3:q(PIAN.map(x=>x[1])),4:yn};if(n===S.assenze)return {3:q([...TYPES,...EV_TYPES].map(x=>x[1])),9:q(STATI.map(x=>x[1])),11:yn};return {};}
const TEXT={...AN().TEXT_COLS,...YR().TEXT,[S.orari]:[3,4],[S.altro]:[1],[S.assenze]:[1,4,5,6,7],[S.regole]:[3],[S.att]:[1,5,6,10,13,14,15],[S.attp]:[1,3],[S.attf]:[1,4,5],[S.indf]:[1,4,5,7,8],[S.tipi]:[1]};
function write(tbl,Zip,type){return AN().write(tbl,Zip||root.JSZip,type||'blob',{lists,text:TEXT});}

// ---------- lettura dei singoli fogli ----------
// D-389: colonne aggiunte dopo (file scaricati prima restano importabili: colonna assente = valore invariato)
const OPT_COLS=['Tutti abilitati','Pre-apertura minuti','Pre-apertura persone','Post-chiusura minuti','Post-chiusura persone','Pre-apertura responsabili','Pre-apertura con le chiavi','Post-chiusura responsabili','Post-chiusura con le chiavi','Quanto conta'];// D-392: pre/post
function rowsOf(tables,name,head,errors){const t=tab(tables,name),h=t?(t[0]||[]).map(key):[];
 return YR().rowsOf(tables,name,head.filter(x=>!OPT_COLS.includes(x)||h.includes(key(x))),errors);}
/** Fogli anagrafica → {reparti,fasce,regole,people,shifts} come readWorkbook (people82.js). */
function anagData(tables,errors){const X=PX(),A=AN(),out={};
 const conv=(name,heads,required)=>{const t=tab(tables,name);if(!t)return [];const h=(t[0]||[]).map(key);
  const miss=required.filter(x=>A.colonna(h,x)<0&&!A.FACOLT.includes(x));if(miss.length){errors.push({tab:name,row:1,message:'Intestazioni mancanti: '+miss.join(', ')+'. Usa il modello scaricato dal programma.'});return [];}
  return t.slice(1).map((r,i)=>({row:i+2,values:heads.map(x=>{const j=A.colonna(h,x);return j<0?'':r?.[j]??'';})})).filter(x=>x.values.some(v=>!unset(v)));};
 out.reparti=conv('Reparti',A.HEAD.reparti,A.HEAD.reparti);out.fasce=conv('Fasce reparto',A.HEAD.fasce,A.HEAD.fasce);out.regole=conv('Regole reparto',A.HEAD.regole,A.HEAD.regole);
 out.people=conv('Dipendenti',X.headers.peopleOrder,X.headers.people.filter(h=>!X.headers.optional.includes(h)));out.shifts=conv('Turni ABC',X.headers.shifts,X.headers.shifts);
 return out;}
const PDEF={chiavi_apertura:false,chiavi_chiusura:false,riposi_consecutivi:true,indennita_cassa:false,escluso_presidio:false,chiusura_come_riposo:false,off_days_fissi:[],reparti_abilitati:[],ore_cassa_max_sett:0,wk_disponibile:true,fless:true,responsabilita:''};
function sameperson(a,b){for(const k of new Set([...Object.keys(a),...Object.keys(b)])){const x=a[k]===undefined&&k in PDEF?PDEF[k]:a[k],y=b[k]===undefined&&k in PDEF?PDEF[k]:b[k];if(!same(x,y))return false;}return true;}
function personBy(state,mat){const k=key(mat);const hit=Object.entries(state.turni_db||{}).filter(([,p])=>key(p?.matricola)===k);return hit.length===1?hit[0]:null;}
function giorniLav(p){if(Number(p?.giorni_lav_contratto)>0)return Number(p.giorni_lav_contratto);return Math.max(1,7-(p?.riposi_min??2));}
function empId(n,p){if(p?.employee_id)return p.employee_id;let h=2166136261;for(const c of String(n||'')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return 'emp-'+(h>>>0).toString(36);}

// ---------- anteprima: applica tutto su una copia e descrive ogni modifica ----------
/** Reparto segnaposto dell'installazione («GRUPPO 1», o marcato _segnaposto) se nessun dato lo cita; altrimenti null. */
function placeholderGroup(S,inFile){const g=(S.gruppi_presidio||[]).find(x=>x&&(x._segnaposto||String(x.nome||'').trim().toUpperCase()==='GRUPPO 1'));
 if(!g||(S.gruppi_presidio||[]).length<2||inFile(key(g.nome)))return null;
 // le righe vuote della griglia (posti senza persona) non sono un uso
 const rest={...S};delete rest.gruppi_presidio;let txt='';try{txt=JSON.stringify(rest,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)&&'dipendente' in v&&!String(v.dipendente||'').trim()?undefined:v);}catch(_){return null;}
 const q='"'+String(g.nome).trim().toUpperCase()+'"';return txt.toUpperCase().includes(q)?null:g;}
function inspect(state,tables,opt={}){const errors=[],warnings=[],changes=[],X=YR();
 const err=(t,row,e)=>errors.push({tab:t,row,message:e.message||String(e)}),ch=(area,text)=>changes.push({area,text});
 let next=structuredClone(state||{});next.scheduler_cfg=next.scheduler_cfg||{};
 const has=n=>!!tab(tables,n);
 const known=[...Object.values(S),...ANAG,...ANNUAL,'Anno'];
 if(!known.some(has))return {errors:[{tab:'File',row:0,message:'Il file non contiene nessuno dei fogli del modello (Negozio, Regole, Dipendenti, Giorni…). Scarica il modello dal programma.'}],warnings,changes,year:null,next:null};
 // anno del file (serve ai fogli annuali e lo mostra l'anteprima)
 const yt=tab(tables,'Anno');let y=null;if(yt){const r=yt.find(x=>key(x?.[0])==='ANNO');y=Number(clean(r?.[1]));if(!Number.isInteger(y)||y<2000||y>2100){errors.push({tab:'Anno',row:0,message:'Anno non valido nel foglio «Anno» (es. 2027).'});y=null;}}
 // file scaricato prima dell'ultimo caricamento: i valori precompilati potrebbero riportare indietro modifiche più recenti
 const when=clean((yt||[]).find(x=>key(x?.[0])==='SCARICATO IL')?.[1]),last=clean(state?.master98_ultimo_import);
 if(when&&last&&when<last)warnings.push({tab:'Anno',row:0,message:'Questo file è stato scaricato il '+when+', prima dell’ultimo caricamento ('+last+'): i valori già scritti nel file possono riportare indietro modifiche fatte dopo. Controlla l’anteprima o scarica un file nuovo.'});
 // 1) Negozio
 for(const {row,v} of rowsOf(tables,S.negozio,HEAD.negozio,errors)||[])try{
  const f=STORE.find(x=>key(x[1])===key(v.Campo));if(!f)throw Error('Campo «'+clean(v.Campo)+'» sconosciuto: usa i campi del modello.');
  const [k,l,t,a,b]=f,x=v.Valore;if(unset(x))continue;let val;
  if(del(x))val=k==='ore_full_time'?undefined:'';
  else if(t==='num')val=numIn(x,l,a,b);
  else if(t==='patrono'){const m=/^(\d{1,2})[/.-](\d{1,2})$/.exec(clean(x));let s=null;if(m)s=pad(m[2])+'-'+pad(m[1]);else if(typeof x==='number'||/^\d{4}-\d{2}-\d{2}$/.test(clean(x))){s=X.date(x,l).slice(5);}
   if(!s||+s.slice(0,2)<1||+s.slice(0,2)>12||+s.slice(3)<1||+s.slice(3)>31)throw Error(l+': scrivi giorno e mese, es. 24/06.');val=s;}
  else val=clean(x).slice(0,120);
  const cur=k==='ore_full_time'?(B()?.fullTimeHours?B().fullTimeHours(next):next[k]):next[k];
  if(k==='ore_full_time'?(val===undefined?next[k]===undefined:cur===val):same(cur??'',val??''))continue;
  if(val===undefined)delete next[k];else next[k]=val;ch('Negozio',l+': '+(val===undefined||val===''?'cancellato':val));
 }catch(e){err(S.negozio,row,e);}
 // 2) Orari negozio (regola generale)
 for(const {row,v} of rowsOf(tables,S.orari,HEAD.orari,errors)||[])try{
  const i=DAY_LONG.findIndex(d=>key(d)===key(v.Giorno)||key(d).slice(0,3)===key(v.Giorno));if(i<0)throw Error('Giorno «'+clean(v.Giorno)+'» non riconosciuto.');
  const g=DAYS[i],c=next.scheduler_cfg;
  // D-392: pre-apertura / post-chiusura (colonne facoltative: assenti = invariato; vuote = nessuna)
  {const FO=root.GOPVFuori||req('./fuori392.js');if(FO)for(const [k,L] of [['pre','Pre-apertura'],['post','Post-chiusura']]){const m=v[L+' minuti'],p=v[L+' persone'],r=v[L+' responsabili'],h=v[L+' con le chiavi'];if([m,p,r,h].every(x=>x===undefined))continue;
   const old=FO.general(c,g,k),val=(x,f)=>x===undefined?old?.[f]??0:unset(x)?0:clean(x),n=FO.norm([m,p,r,h].every(unset)?null:{minuti:val(m,'minuti'),min:val(p,'min'),resp:val(r,'resp'),chiavi:val(h,'chiavi')},L),sig=x=>FO.on(x)||FO.incompleta(x)?FO.FIELDS.map(f=>x[f]||0).join('|'):'';
   if(sig(n)!==sig(old)){FO.setGeneral(next,k,g,n);ch('Orari negozio',DAY_LONG[i]+': '+L.toLowerCase()+' '+(FO.on(n)?n.minuti+' min, '+FO.testo(n):'nessuna'));}}}
  if(unset(v.Aperto)&&unset(v.Apertura)&&unset(v.Chiusura))continue;
  const open=unset(v.Aperto)?!c.chiuso_gg?.[g]:X.yesNo(v.Aperto,'Aperto');
  if(!open){if(!c.chiuso_gg?.[g]){(c.chiuso_gg??={})[g]=true;ch('Orari negozio',DAY_LONG[i]+': chiuso');}continue;}
  const a=unset(v.Apertura)?c.apertura_gg?.[g]||c.apertura||'09:00':X.time(v.Apertura,'Apertura'),b=unset(v.Chiusura)?c.chiusura_gg?.[g]||c.chiusura||'21:00':X.time(v.Chiusura,'Chiusura');
  if(b<=a)throw Error('La chiusura deve essere dopo l’apertura.');
  const was=[!!c.chiuso_gg?.[g],c.apertura_gg?.[g]||c.apertura,c.chiusura_gg?.[g]||c.chiusura];
  if(!was[0]&&was[1]===a&&was[2]===b)continue;
  (c.chiuso_gg??={})[g]=false;(c.apertura_gg??={})[g]=a;(c.chiusura_gg??={})[g]=b;ch('Orari negozio',DAY_LONG[i]+': '+a+'–'+b);
 }catch(e){err(S.orari,row,e);}
 // 3) Regole (catalogo fisso: un codice sconosciuto è un errore, così un'AI non inventa impostazioni)
 const seenR=new Set();
 for(const {row,v} of rowsOf(tables,S.regole,HEAD.regole,errors)||[])try{
  const code=clean(v.Codice),r=RULES.find(x=>x[2]===code)||(!code?RULES.find(x=>key(x[1])===key(v.Impostazione)):null);
  if(!r)throw Error('Impostazione «'+(code||clean(v.Impostazione))+'» sconosciuta: non cambiare la colonna Codice.');
  if(seenR.has(r[2]))throw Error('Impostazione ripetuta.');seenR.add(r[2]);
  const [,l,p,t,a,b,int]=r,x=v.Valore;if(unset(x))continue;const c=next.scheduler_cfg,old=get(c,p);let val;
  if(del(x)&&isPT(p))val=undefined;
  else if(del(x)){if(t==='mode'||t==='sel')throw Error(l+': scegli un valore dall’elenco (il trattino non vale qui).');val=undefined;}
  else if(t==='mode')val=X.pick(x,MODES,l);
  else if(t==='sel'){val=X.pick(typeof x==='number'?String(x):x,a.map(([k,lab])=>[String(k),lab]),l);const o=a.find(o=>String(o[0])===val);val=o[0];}
  else val=numIn(x,l,a,b,int);
  if(same(old,val))continue;
  if(p==='zucchetti_profile.date_format'){const z=c.zucchetti_profile??={};z.date_format=val;z.confirmed=false;const rr=c.rules_v61;if(rr){rr.zucchetti=rr.zucchetti||{};rr.zucchetti.data_format=val;}}
  else put(c,p,val);
  if(p==='presidio_min_default'){const li=c.rules_v61?.limiti;if(li)li.presidio_min_default=val;}
  const lab=val===undefined&&isPT(p)?'come il tempo pieno':t==='mode'?MODES.find(m=>m[0]===val)[1]:t==='sel'?a.find(o=>o[0]===val)[1]:val===undefined?'cancellato':val;
  ch('Regole',r[0]+' · '+l+': '+lab+(p==='zucchetti_profile.date_format'?' (profilo Zucchetti da verificare di nuovo)':''));
 }catch(e){err(S.regole,row,e);}
 // 4) Presidio per fascia
 for(const {row,v} of rowsOf(tables,S.fasce,HEAD.fasce,errors)||[])try{
  const h=X.time(v.Ora,'Ora');if(!h.endsWith(':00'))throw Error('Ora: usa ore intere (09:00, 10:00…).');
  for(const g of DAYS){const x=v[g];if(unset(x))continue;const pf=next.scheduler_cfg.presidio_min_fasce??={},old=pf[g]?.[h];
   const val=del(x)?undefined:numIn(x,g+' '+h,0,30,true);if(same(old,val))continue;
   if(val===undefined){if(pf[g])delete pf[g][h];}else (pf[g]??={})[h]=val;ch('Presidio per fascia',g+' '+h+': '+(val===undefined?'come il valore generale':val+' persone'));}
 }catch(e){err(S.fasce,row,e);}
 // 5) Anagrafica (reparti → dipendenti → abilitazioni → turni A/B/C), stesse regole dell'import anagrafica
 let anag=null;
 if(ANAG.some(n=>filled(tab(tables,n)))){const data=anagData(tables,errors);
  if(data.reparti.length||data.fasce.length||data.regole.length||data.people.length||data.shifts.length){
   anag=AN().inspectAll(next,data,opt);
   // persone con soli valori predefiniti mancanti (database vecchi): non sono modifiche, non le mostriamo
   anag.people.changes=anag.people.changes.filter(x=>!x.old||!sameperson(x.old,x.person));
   for(const e of anag.errors)errors.push(e);for(const w of anag.warnings)warnings.push(w);
   // Anche in attesa di conferma (reparti mancanti o modificati) si prosegue con l'anagrafica completa, così i fogli
   // successivi (Dipendenti altro, Ferie e assenze) riconoscono le persone nuove; il salvataggio resta bloccato finché non si conferma.
   const full=anag.errors.length?anag:AN().inspectAll(next,data,{createMissing:true,confirmChanges:true});
   if(full!==anag)full.people.changes=full.people.changes.filter(x=>!x.old||!sameperson(x.old,x.person));
   if(!full.errors.length&&full.ready){next=AN().stageAll(next,full);const R=full.reparti;
    for(const n of R.created)ch('Reparti','Nuovo reparto: '+n);
    for(const w of R.work.values())if(w.diff)for(const d of w.diff)ch('Reparti',w.name+' · '+d);
    for(const x of full.missing)ch('Reparti','Reparto creato vuoto (citato in Dipendenti): '+x.name);
    for(const x of full.people.changes)ch('Dipendenti',(x.old?'Aggiorna: ':'Aggiungi: ')+x.name+' · '+x.person.matricola);
    // UX-A 3.2 (15/12): il reparto segnaposto «GRUPPO 1» creato all'installazione sparisce alla prima configurazione reale,
    // solo se il file crea reparti veri, non lo elenca e nessun dato lo usa (persone, turni, archivio, attività, regole, storico).
    if(R.created.length){const ph=placeholderGroup(next,k=>R.work.has(k));if(ph){next.gruppi_presidio=next.gruppi_presidio.filter(g=>g!==ph);const pk=key(ph.nome);for(const g of Object.keys(next.entries||{}))if(Array.isArray(next.entries[g]))next.entries[g]=next.entries[g].filter(r=>String(r?.dipendente||'').trim()||key(r?._grp||r?.dept||'')!==pk);ch('Reparti','Tolto il reparto segnaposto «'+ph.nome+'» creato all’installazione (nessun dato lo usa)');}}}}}
 const pending={missing:anag&&!anag.errors.length&&anag.missing.length&&!anag.createMissing?anag.missing.map(x=>x.name):[],
  changed:anag&&!anag.errors.length&&anag.reparti.changed.length&&!anag.confirmChanges?anag.reparti.changed:[]};
 // 6) Dipendenti altro
 for(const {row,v} of rowsOf(tables,S.altro,HEAD.altro,errors)||[])try{
  const hit=personBy(next,v.Matricola);if(!hit)throw Error('Matricola «'+clean(v.Matricola)+'» non presente: aggiungila prima nel foglio Dipendenti.');
  const [n,p0]=hit,p=next.turni_db[n],did=[];
  if(!unset(v['Chi pianifica i turni'])){const val=X.pick(v['Chi pianifica i turni'],PIAN,'Chi pianifica i turni');if((p.pianificazione||'auto')!==val){p.pianificazione=val;did.push('pianificazione '+PIAN.find(x=>x[0]===val)[1]);}}
  if(!unset(v['Contratto solo weekend'])){const val=X.yesNo(v['Contratto solo weekend'],'Contratto solo weekend');if(!!p.contratto_weekend!==val){p.contratto_weekend=val;did.push('solo weekend '+(val?'sì':'no'));}}
  for(const [k,i] of LIMITS){const col=HEAD.altro[i],x=v[col];if(unset(x))continue;const val=del(x)?undefined:numIn(x,col,0,7,true);
   if(same(p[k],val))continue;if(val===undefined)delete p[k];else p[k]=val;did.push(col.toLowerCase()+' '+(val??'regola generale'));}
  if(did.length)ch('Dipendenti altro',n+': '+did.join(', '));
 }catch(e){err(S.altro,row,e);}
 // 7) Ferie e assenze
 let na=0,nd=0;const IFE=root.GOPVIndispFisse||req('./indisp390.js');
 for(const {row,v} of rowsOf(tables,S.assenze,HEAD.assenze,errors)||[])try{
  const hit=personBy(next,v.Matricola);if(!hit)throw Error('Matricola «'+clean(v.Matricola)+'» non presente nel foglio Dipendenti né nel programma.');
  const [n,p]=hit,dal=X.date(v.Dal,'Dal'),al=unset(v.Al)?dal:X.date(v.Al,'Al');if(al<dal)throw Error('«Al» deve essere dopo «Dal».');
  if(G().iso&&(new Date(al)-new Date(dal))/864e5>366)throw Error('Periodo più lungo di un anno: dividilo in più righe.');
  const fa=next.ferie_annuali??={};
  if(!unset(v.Elimina)&&X.yesNo(v.Elimina,'Elimina')){for(let d=dal;d<=al;d=G().add(d,1)){const m=fa[d.slice(0,4)]?.[n];if(m?.[d]){delete m[d];nd++;}else if(IFE?.rmEvita(next,n,d))nd++;}continue;}
  const tipo0=X.pick(v.Tipo,[...TYPES,...EV_TYPES],'Tipo');
  if(EV_TYPES.some(x=>x[0]===tipo0)){let fs=[];if(tipo0==='evita_oraria'){const a=X.time(v.Dalle,'Dalle'),b=X.time(v.Alle,'Alle');if(b<=a)throw Error('«Alle» deve essere dopo «Dalle».');fs=[{dal:a,al:b}];}
   const note=clean(v.Nota).slice(0,250);for(let d=dal;d<=al;d=G().add(d,1)){const old=p.da_evitare?.[d];if(old&&same(old.fasce||[],fs)&&(old.note||'')===note)continue;IFE.setEvita(next,n,d,d,fs,note);na++;}continue;}
  const mat=tipo0==='maternita',sotto=mat?'maternita':tipo0==='ferie_ore'?'ferie':'',tipo=mat?'congedo':sotto==='ferie'?'permesso_ore':tipo0,part=PARTIAL_PAID.has(tipo)||PARTIAL_BLOCK.has(tipo);let fs=[];
  if(part){const a=X.time(v.Dalle,'Dalle'),b=X.time(v.Alle,'Alle');if(b<=a)throw Error('«Alle» deve essere dopo «Dalle».');fs=[{dal:a,al:b}];}
  else if(!unset(v.Dalle)||!unset(v.Alle))throw Error('Dalle/Alle solo per Permesso a ore, Ferie a ore, Non disponibile (fascia oraria) e Vincolo di pianificazione.');
  const pure=PARTIAL_BLOCK.has(tipo)||tipo==='indisp_giornata';
  const ore=pure?0:part?fs.reduce((s,f)=>s+(+f.al.slice(0,2)*60+ +f.al.slice(3)-(+f.dal.slice(0,2)*60+ +f.dal.slice(3)))/60,0):unset(v['Ore al giorno'])?Math.round(Number(p.fte||0)/giorniLav(p)*100)/100||8:numIn(v['Ore al giorno'],'Ore al giorno',0,24);
  const stato=unset(v.Stato)?'approvato':X.pick(v.Stato,STATI,'Stato'),note=clean(v.Nota).slice(0,250);
  for(let d=dal;d<=al;d=G().add(d,1)){const yy=d.slice(0,4),m=((fa[yy]??={})[n]??={}),old=m[d];
   if(old&&old.tipo===tipo&&(old.sottotipo||'')===sotto&&Number(old.ore)===ore&&(old.stato||'approvato')===stato&&(old.note||'')===note&&same(old.fasce_orarie||[],fs))continue;
   const ev={tipo,ore,note,stato,presidio:false,employee_id:empId(n,p),event_id:'evt-'+empId(n,p)+'-'+d+'-'+tipo,updated_at:new Date().toISOString(),source:'excel_unico',
    tipo_richiesta:part?'fascia':'giorno',fasce_orarie:fs,fascia_dal:fs[0]?.dal||'',fascia_al:fs[0]?.al||''};
   if(sotto)ev.sottotipo=sotto;if(tipo==='formazione')ev.lavorata=true;m[d]=ev;na++;
   if(G().frozen(next,G().monday(d)))warnings.push({tab:S.assenze,row,message:n+' '+it(d)+': la settimana è validata o pubblicata, controlla l’orario dopo l’importazione.'});}
 }catch(e){err(S.assenze,row,e);}
 if(na)ch('Ferie e assenze',na+' giorni di assenza inseriti o aggiornati');if(nd)ch('Ferie e assenze',nd+' giorni di assenza eliminati');
 // 7b) Attività operative (EV-12): catalogo e persone. Codice vuoto = nuova attività; nessuna attività viene eliminata
 // (per toglierla: Stato = Archiviata). Le persone non elencate mantengono il ruolo che hanno.
 if(RS()&&(filled(tab(tables,S.att))||filled(tab(tables,S.attp))||filled(tab(tables,S.attf)))){const mtx=new Set();const R=RS(),hm=(x,l)=>Math.round(numIn(x,l,0,168)*60),seenA=new Set(),byName=new Map(),byCode=new Map();
  for(const {row,v} of rowsOf(tables,S.att,HEAD.att,errors)||[])try{
   const code=clean(v.Codice);let a=code?R.byId(next,code):null,newCode='';
   // UX-A (15/12): un codice che il programma non conosce (file di un'altra installazione, prima configurazione, PC nuovo)
   // non blocca più tutto il file: stessa attività per nome se esiste, altrimenti (solo se il programma non ha ancora attività)
   // nuova attività con quel codice, così i fogli
   // «Attività persone» e «Attività fasce» dello stesso file restano collegati. Prima: «Codice sconosciuto» e 0 dati importati.
   if(code&&!a){if(!/^[A-Za-z0-9][\w.-]{0,39}$/.test(code))throw Error('Codice «'+code+'» non valido: lascia vuoto il codice per una nuova attività.');
    const same0=unset(v.Nome)?null:R.catalog(next).find(x=>key(x.nome)===key(v.Nome));
    if(same0){a=same0;warnings.push({tab:S.att,row,message:'Codice «'+code+'» non presente: uso l’attività «'+same0.nome+'» (codice '+same0.id+') con lo stesso nome.'});byCode.set(code,same0.id);}
    // Programma che ha già attività proprie: un codice sconosciuto con un nome nuovo resta un errore (codice inventato o
    // sbagliato, regola EV di prima); la creazione con il codice del file vale solo per un catalogo ancora vuoto.
    else if(R.catalog(state||{}).length)throw Error('Codice «'+code+'» sconosciuto: lascia vuoto il codice per una nuova attività.');
    else{newCode=code;warnings.push({tab:S.att,row,message:'Codice «'+code+'» non presente nel programma: «'+clean(v.Nome)+'» sarà creata come nuova attività con questo codice.'});}}
   if(!a&&unset(v.Nome))throw Error('Nuova attività senza nome.');
   if(!a){const dup=R.catalog(next).find(x=>key(x.nome)===key(v.Nome));if(dup)throw Error('L’attività «'+clean(v.Nome)+'» esiste già (codice '+dup.id+'): scrivi il suo codice.');}
   const id=a?.id||'';if(id&&seenA.has(id))throw Error('Attività ripetuta ('+id+').');if(id)seenA.add(id);
   const x=R.blank(clone(a||(newCode?{id:newCode}:{}))),did=[];const setF=(k,val,txt)=>{if(same(get(x,k),val))return;put(x,k,val);did.push(txt);};
   if(!unset(v.Nome)&&!del(v.Nome))setF('nome',clean(v.Nome).slice(0,80),'nome');
   if(!unset(v.Reparto))setF('reparto',del(v.Reparto)?'':clean(v.Reparto).slice(0,60),'reparto');
   if(!unset(v['Modalità'])){const k=X.pick(v['Modalità'],AMOD,'Modalità'),[m,t,per]=k.split(':');setF('modalita',m,'modalità');
    if(m==='matrice'){if(!x.matrice||typeof x.matrice!=='object')x.matrice=R.blankMatrix();setF('matrice.tipo',t,'modalità');if(per)setF('matrice.monte_per',per,'modalità');}}
   if(!unset(v.Dalle))setF('ora_da',del(v.Dalle)?'':R.isRel(v.Dalle)?clean(v.Dalle).toUpperCase().replace(/\s+/g,''):X.time(v.Dalle,'Dalle'),'orario');
   if(!unset(v.Alle))setF('ora_a',del(v.Alle)?'':R.isRel(v.Alle)?clean(v.Alle).toUpperCase().replace(/\s+/g,''):X.time(v.Alle,'Alle'),'orario');
   if(!unset(v['Durata (h)']))setF('durata_min',del(v['Durata (h)'])?0:hm(v['Durata (h)'],'Durata (h)'),'durata');
   if(!unset(v['Monte ore (h)']))setF(x.modalita==='matrice'?'matrice.monte_min':'monte_min',del(v['Monte ore (h)'])?0:hm(v['Monte ore (h)'],'Monte ore (h)'),'monte ore');
   if(!unset(v.Ricorrenza))setF('ricorrenza.tipo',X.pick(v.Ricorrenza,ARIC,'Ricorrenza'),'ricorrenza');
   if(!unset(v.Giorni)){const g=del(v.Giorni)?[]:clean(v.Giorni).split(/[,;\s]+/).filter(Boolean).map(t=>{const i=DAYS.findIndex(d=>d===key(t).slice(0,3));if(i<0)throw Error('Giorni: «'+t+'» non riconosciuto (LUN, MAR, MER, GIO, VEN, SAB, DOM).');return DAYS[i];});
    setF('ricorrenza.giorni',DAYS.filter(d=>g.includes(d)),'giorni');}
   if(!unset(v['Ogni N settimane']))setF('ricorrenza.ogni_n',numIn(v['Ogni N settimane'],'Ogni N settimane',2,8,true),'ogni N settimane');
   if(!unset(v['Giorno del mese']))setF('ricorrenza.giorno_mese',numIn(v['Giorno del mese'],'Giorno del mese',1,31,true),'giorno del mese');
   if(!unset(v.Date))setF('ricorrenza.date',del(v.Date)?[]:clean(v.Date).split(/[,;]+/).map(t=>t.trim()).filter(Boolean).map(t=>X.date(t,'Date')).sort(),'date');
   if(!unset(v['Valida dal']))setF('dal',del(v['Valida dal'])?'':X.date(v['Valida dal'],'Valida dal'),'validità');
   if(!unset(v['Valida al']))setF('al',del(v['Valida al'])?'':X.date(v['Valida al'],'Valida al'),'validità');
   for(const [col,k] of [['Persone minime','persone_min'],['Persone desiderate','persone_desiderate'],['Persone massime','persone_max'],['Responsabili minimi','responsabili_min']])
    if(!unset(v[col]))setF(k,numIn(v[col],col,0,50,true),col.toLowerCase());
   for(const [col,k] of [['Obbligatoria','obbligatoria'],['Conta nel presidio vendita','presidio_vendita'],['Anche fuori orario','fuori_orario'],['Anche a negozio chiuso','giorno_chiuso']])
    if(!unset(v[col]))setF(k,X.yesNo(v[col],col),col.toLowerCase());
   if(!unset(v['Priorità']))setF('priorita',numIn(v['Priorità'],'Priorità',1,5,true),'priorità');
   if(!unset(v.Stato))setF('stato',X.pick(v.Stato,ASTATI,'Stato'),'stato');
   if(!unset(v.Descrizione))setF('descrizione',del(v.Descrizione)?'':clean(v.Descrizione).slice(0,300),'descrizione');
   if(!unset(v['Continuità'])){const c=X.pick(v['Continuità'],ACONT,'Continuità'),cur=x.continuita==='obbligatoria'?'obbligatoria':x.continuita===false||x.continuita==='nessuna'?'nessuna':'preferita';if(c!==cur)setF('continuita',c,'continuità');}
   for(const [col,k] of [['Blocco minimo (min)','blocco_min_min'],['Blocco massimo (min)','blocco_max_min']])if(!unset(v[col]))setF(k,numIn(v[col],col,0,1440,true),col.toLowerCase());
   // «Tutti abilitati» (20/12): anche chi viene assunto dopo, tranne gli esclusi del foglio «Attività persone»
   if(!unset(v['Tutti abilitati'])){const t=X.yesNo(v['Tutti abilitati'],'Tutti abilitati');if(t!==!!get(x,'persone.tutti'))setF('persone.tutti',t,t?'tutti abilitati':'solo le persone indicate');}
   if(a&&!did.length){byName.set(key(x.nome),x.id);continue;}
   // matrice: le fasce arrivano dal foglio «Attività fasce», controllato dopo (la matrice vuota qui non è ancora un errore)
   const ve=R.validate(x,R.openFromCfg(next)).filter(m=>!(x.modalita==='matrice'&&/^Matrice vuota/.test(m)));if(ve.length)throw Error((x.nome||'Attività')+': '+ve.join(' '));
   const ok0=x.modalita==='matrice'?(()=>{const S0=R.ensure(next),i=S0.catalogo.findIndex(y=>y.id===x.id);if(!x.id)x.id=R.newId(next);if(i>=0)S0.catalogo[i]=x;else S0.catalogo.push(x);S0.rev++;return {ok:true,id:x.id};})():null;
   const r=ok0||R.upsert(next,x);if(!r.ok)throw Error(r.errors.join(' '));byName.set(key(x.nome),r.id);seenA.add(r.id);if(x.modalita==='matrice')mtx.add(r.id);
   ch('Attività',(a?'Aggiorna: ':'Nuova: ')+x.nome+(a?' · '+[...new Set(did)].join(', '):' ('+r.id+')'));
  }catch(e){err(S.att,row,e);}
  const touched=new Map();
  for(const {row,v} of rowsOf(tables,S.attp,HEAD.attp,errors)||[])try{
   const code=clean(v['Codice attività']);const id=(code&&(byCode.get(code)||code))||byName.get(key(v['Attività']))||R.catalog(next).find(x=>key(x.nome)===key(v['Attività']))?.id;
   const a=id?R.byId(next,id):null;if(!a)throw Error('Attività «'+(code||clean(v['Attività']))+'» non trovata: usa il codice del foglio Attività.');
   const hit=personBy(next,v.Matricola);if(!hit)throw Error('Matricola «'+clean(v.Matricola)+'» non presente nel foglio Dipendenti né nel programma.');
   const n=hit[0],P=a.persone=Object.assign({obbligatorie:[],preferenziali:[],abilitate:[],escluse:[],responsabili:[]},a.persone||{}),before=JSON.stringify(P);
   if(!unset(v.Ruolo)){for(const [k] of AROLE)P[k]=(P[k]||[]).filter(m=>m!==n);if(!del(v.Ruolo))P[X.pick(v.Ruolo,AROLE,'Ruolo')].push(n);}
   if(!unset(v.Responsabile)){const yv=!del(v.Responsabile)&&X.yesNo(v.Responsabile,'Responsabile');P.responsabili=(P.responsabili||[]).filter(m=>m!==n);if(yv)P.responsabili.push(n);}
   if(JSON.stringify(P)===before)continue;
   // matrice nuova: le fasce arrivano dal foglio «Attività fasce», controllato dopo (UX-A 15/12, come nel foglio Attività)
   const ve=R.validate(a,R.openFromCfg(next)).filter(m=>!(a.modalita==='matrice'&&mtx.has(a.id)&&/^Matrice vuota/.test(m)));if(ve.length)throw Error(a.nome+': '+ve.join(' '));
   touched.set(a.id,(touched.get(a.id)||[]).concat(n));
  }catch(e){err(S.attp,row,e);}
  for(const [id,ns] of touched){const a=R.byId(next,id);R.ensure(next).rev++;ch('Attività persone',a.nome+': '+ns.join(', '));}
  // EV-39: fasce della matrice. Per ogni attività e giorno presenti nel file le fasce del file sostituiscono quelle del
  // programma (una riga per fascia, anche relativa: «A-60», «C+30»); «-» in Dalle svuota il giorno; giorni assenti invariati.
  const grp=new Map();
  for(const {row,v} of rowsOf(tables,S.attf,HEAD.attf,errors)||[])try{
   const code=clean(v['Codice attività']);const id=(code&&(byCode.get(code)||code))||byName.get(key(v['Attività']))||R.catalog(next).find(y=>key(y.nome)===key(v['Attività']))?.id;
   const a=id?R.byId(next,id):null;if(!a)throw Error('Attività «'+(code||clean(v['Attività']))+'» non trovata: usa il codice del foglio Attività.');
   if(a.modalita!=='matrice')throw Error('«'+a.nome+'» non è a matrice: nel foglio Attività scegli una modalità «Matrice: …».');
   const g=DAYS.find(d=>d===key(v.Giorno).slice(0,3));if(!g)throw Error('Giorno «'+clean(v.Giorno)+'» non riconosciuto (LUN … DOM).');
   const k=a.id+'|'+g;if(!grp.has(k))grp.set(k,{a,g,rows:[],clear:false,row});const G=grp.get(k);
   if(del(v.Dalle)){G.clear=true;continue;}
   const T=(t,l)=>{if(R.isRel(t))return clean(t).toUpperCase().replace(/\s+/g,'');return X.time(t,l);};
   const da=T(v.Dalle,'Dalle'),al=T(v.Alle,'Alle'),fab=a.matrice?.tipo!=='finestre';
   const mn=fab?numIn(unset(v['Persone minime'])?0:v['Persone minime'],'Persone minime',0,50,true):0;
   const de=fab&&!unset(v['Persone desiderate'])?numIn(v['Persone desiderate'],'Persone desiderate',0,50,true):mn,mx=fab&&!unset(v['Persone massime'])?numIn(v['Persone massime'],'Persone massime',0,50,true):de;
   G.rows.push(fab?{da,a:al,min:mn,des:de,max:mx}:{da,a:al});
  }catch(e){err(S.attf,row,e);}
  for(const G of grp.values()){const a=G.a,m=a.matrice=a.matrice&&typeof a.matrice==='object'?a.matrice:R.blankMatrix(),gi=m.giorni=m.giorni||{};
   const now=G.clear&&!G.rows.length?[]:G.rows;if(same(gi[G.g]||[],now))continue;if(now.length)gi[G.g]=now;else delete gi[G.g];mtx.add(a.id);R.ensure(next).rev++;
   ch('Attività fasce',a.nome+' · '+G.g+': '+(now.length?now.map(f=>f.da+'–'+f.a+(f.min!=null?' ('+f.min+')':'')).join(', '):'nessuna fascia'));}
  for(const id of mtx){const a=R.byId(next,id),ve=R.validate(a,R.openFromCfg(next));if(ve.length)errors.push({tab:S.attf,row:0,message:a.nome+': '+ve.join(' ')});}}
 // 7c) D-391 Indisponibilità fisse: con il foglio presente l'elenco di ogni persona con matricola è quello del foglio
 const IF=root.GOPVIndispFisse||(typeof require==='function'?req('./indisp390.js'):null);
 if(IF&&tab(tables,S.indf)){const by=new Map();let okRows=true;
  for(const {row,v} of rowsOf(tables,S.indf,HEAD.indf,errors)||[])try{
   const hit=personBy(next,v.Matricola);if(!hit)throw Error('Matricola «'+clean(v.Matricola)+'» non presente nel foglio Dipendenti né nel programma.');
   const g=DAYS.find(d=>d===key(v.Giorno).slice(0,3));if(!g)throw Error('Giorno «'+clean(v.Giorno)+'» non riconosciuto (LUN … DOM).');
   const r=IF.make({giorno:g,da:unset(v.Dalle)?'':X.time(v.Dalle,'Dalle'),a:unset(v.Alle)?'':X.time(v.Alle,'Alle'),motivo:clean(v.Motivo),valida_dal:unset(v['Valida dal'])?'':X.date(v['Valida dal'],'Valida dal'),valida_al:unset(v['Valida al'])?'':X.date(v['Valida al'],'Valida al'),forza:unset(v['Quanto conta'])?'':X.pick(v['Quanto conta'],FORZA,'Quanto conta')});
   if(r.errors)throw Error(r.errors.join(' '));const n=hit[0];if(!by.has(n))by.set(n,[]);by.get(n).push(r.rule);
  }catch(e){okRows=false;err(S.indf,row,e);}
  if(okRows){let tot=0;const sig=r=>[r.giorno,r.da,r.a,r.motivo,r.valida_dal,r.valida_al,r.forza||''].join('|');
   for(const [n,p] of Object.entries(next.turni_db||{})){if(!clean(p?.matricola))continue;const old=Array.isArray(p.indisp_fisse)?p.indisp_fisse:[],nu=by.get(n)||[];
    if(same(old.map(sig),nu.map(sig)))continue;nu.forEach((r,i)=>{const o=old.find(x=>sig(x)===sig(r));if(o)nu[i]=o;});
    if(nu.length)p.indisp_fisse=nu;else delete p.indisp_fisse;tot++;ch(S.indf,n+': '+(nu.length?nu.map(r=>IF.label(r)).join(', '):'nessuna'));}
   if(tot)IF.sync(next);}}
 // 7d) D-397 Tipologie di spezzato: con il foglio presente l'elenco è quello del foglio (vuoto = un solo spezzato con le regole)
 {const T7=root.GOPVTurni397||req('./turni397.js');if(T7&&tab(tables,S.tipi)){const nu=[];let okRows=true;const seen=new Set();
  for(const {row,v} of rowsOf(tables,S.tipi,HEAD.tipi,errors)||[])try{
   const nome=clean(v.Nome);if(!nome)throw Error('Nome: scrivi il nome della tipologia.');if(seen.has(key(nome)))throw Error('Tipologia «'+nome+'» ripetuta.');seen.add(key(nome));
   const old=(T7.tipi(next)||[]).find(t=>key(t.nome)===key(nome));const t={id:old?.id||('t'+(nu.length+1)),nome};
   HEAD.tipi.slice(1,8).forEach((h,i)=>{t[TIPI_F[i]]=unset(v[h])?null:numIn(v[h],h,0,16);});
   t.ft=unset(v['Tempo pieno'])?true:X.yesNo(v['Tempo pieno'],'Tempo pieno');t.pt=unset(v['Part time'])?true:X.yesNo(v['Part time'],'Part time');
   t.max_ft=unset(v['Massimo a settimana tempo pieno'])?0:numIn(v['Massimo a settimana tempo pieno'],'Massimo a settimana tempo pieno',0,7,true);
   t.max_pt=unset(v['Massimo a settimana part time'])?0:numIn(v['Massimo a settimana part time'],'Massimo a settimana part time',0,7,true);
   const e=T7.validateTipo(t);if(e.length)throw Error(nome+': '+e.join(' '));nu.push(t);
  }catch(e){okRows=false;err(S.tipi,row,e);}
  if(okRows){const c=next.scheduler_cfg,was=T7.tipi(next);let ids=new Set();nu.forEach(t=>{while(ids.has(t.id))t.id+='x';ids.add(t.id);});
   const sig=L=>JSON.stringify((L||[]).map(t=>[t.nome,...TIPI_F.map(k=>t[k]??null),!!t.ft,!!t.pt,t.max_ft||0,t.max_pt||0]));
   if(sig(was)!==sig(nu)||(!was&&nu.length)){if(nu.length)c.tipi_turno_v397=nu;else delete c.tipi_turno_v397;
    ch(S.tipi,nu.length?nu.map(t=>t.nome).join(', '):'nessuna: vale un solo spezzato con le regole');}}}}
 // 8) Dati annuali (anno del foglio «Anno»)
 if(ANNUAL.some(n=>filled(tab(tables,n)))){
  if(!yt)errors.push({tab:'Anno',row:0,message:'Manca il foglio «Anno»: serve a sapere a quale anno appartengono Giorni, Settimane, Ingressi, Periodi e Festività.'});
  else if(y){const r=X.inspect(next,tables,opt);for(const e of r.errors)errors.push(e);for(const w of r.warnings)warnings.push(w);for(const c of r.changes)changes.push(c);if(r.next)next=r.next;}}
 const cur=new Date().getFullYear();
 const ready=!errors.length&&!pending.missing.length&&!pending.changed.length;
 return {errors,warnings,changes,year:y,pending,anag,ready,next:ready?next:null,
  yearNote:!y?'':y===cur?'anno in corso':y===cur+1?'anno successivo: l’anno in corso non cambia':y<cur?'anno passato':'anno futuro'};}

/** Più file nello stesso caricamento: di ogni file restano solo le celle diverse dal programma com'era prima del caricamento
 * (base = tables(stato iniziale, anno del file)). Così un secondo file scaricato insieme al primo non riporta indietro
 * le modifiche fatte nel primo con i valori che aveva già precompilati. Fogli annuali esclusi: ogni anno ha i suoi dati. */
const KEYED={[S.att]:0,[S.negozio]:0,[S.orari]:0,[S.regole]:4,[S.fasce]:0,'Reparti':0,'Regole reparto':0,'Dipendenti':0,[S.altro]:0};
const GROUPED={[S.attp]:0,[S.attf]:0,'Fasce reparto':0,'Turni ABC':0,[S.assenze]:null};
function onlyEdits(tables,base){const out={};const norm=v=>key(typeof v==='number'?String(v):v);
 for(const [name,rows] of Object.entries(tables)){const n=Object.keys(KEYED).find(k=>key(k)===key(name))??Object.keys(GROUPED).find(k=>key(k)===key(name));
  const bt=n?tab(base,n):null;if(!n||!bt||!rows?.length){out[name]=rows;continue;}
  const h=(rows[0]||[]).map(key),bh=(bt[0]||[]).map(key);
  if(n in KEYED){const kc=KEYED[n],bk=new Map(bt.slice(1).map(r=>[norm(r[kc]),r]));
   out[name]=[rows[0],...rows.slice(1).map(r=>{const b=bk.get(norm(r?.[kc]));if(!b)return r;return (r||[]).map((v,j)=>{if(j===kc)return v;const bj=bh.indexOf(h[j]);return bj>=0&&norm(v)===norm(b[bj])?'':v;});})];continue;}
  // fogli a gruppi di righe: si tolgono i gruppi identici al programma (o le righe identiche per Ferie e assenze)
  const gc=GROUPED[n],sig=r=>bh.map(x=>norm(r?.[h.indexOf(x)])).join('|'),bsig=r=>bh.map((x,j)=>norm(r?.[j])).join('|');
  if(gc===null){const have=new Set(bt.slice(1).map(bsig));out[name]=[rows[0],...rows.slice(1).filter(r=>!have.has(sig(r)))];continue;}
  const grp=(rs,f,c)=>{const m=new Map();for(const r of rs){const k=norm(r?.[c]);if(!m.has(k))m.set(k,[]);m.get(k).push(f(r));}for(const v of m.values())v.sort();return m;};
  const bg=grp(bt.slice(1),bsig,0),fg=grp(rows.slice(1),sig,h.indexOf(bh[0]));
  out[name]=[rows[0],...rows.slice(1).filter(r=>{const k=norm(r?.[h.indexOf(bh[0])]);return !(bg.has(k)&&same(bg.get(k),fg.get(k)));})];}
 return out;}
const api={MODEL,SHEETS:S,HEAD,RULES,TYPES,tables,inspect,onlyEdits,write,read:(b,Z,P)=>YR().read(b,Z,P),lists,TEXT};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.GOPVMaster=api;

// ---------- interfaccia: schermata «Excel unico del negozio» ----------
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st=()=>typeof D!=='undefined'?D:root.D;
api.download=async function(y){const S0=st();try{const t=tables(S0,y),blob=await write(t);const a=document.createElement('a');
 a.download='Excel_unico_'+String(S0.codice_negozio||S0.nome_pv||'negozio').replace(/[^\w-]+/g,'_')+'_'+y+'.xlsx';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return true;}
 catch(e){root.alert?.('Excel non creato: '+e.message);return false;}};
/** Uno o più file: anteprima unica (in ordine), salvataggio unico con punto di ripristino. */
api.importFiles=async function(files,done){files=[...files];
 const dlg=document.createElement('dialog');dlg.id='m98-dialog';dlg.className='a98-dlg';document.body.appendChild(dlg);
 const close=()=>{dlg.close();dlg.remove();};let running=false;const opt={createMissing:false,confirmChanges:false};
 const paint=html=>{dlg.innerHTML=`<h2 style="margin:0 0 8px">Excel unico · anteprima</h2>${html}`;};
 dlg.addEventListener('cancel',e=>{if(running)e.preventDefault();});dlg.showModal();paint('<p>Lettura di '+files.length+' file…</p>');
 const fmtI=x=>esc(x.tab+(x.row?' · riga '+x.row:'')+': '+x.message);
 try{const bad=files.find(f=>!/\.xlsx$/i.test(f.name));if(bad)throw Error('«'+bad.name+'» non è un file Excel .xlsx: usa il modello scaricato dal programma.');
  const parsed=[];for(const f of files)parsed.push({name:f.name,tables:await api.read(await f.arrayBuffer())});
  const run=(before=JSON.stringify(st()))=>{let state=JSON.parse(before);const out=[];
   const base0=JSON.parse(before),yOf=t=>{const r=(tab(t,'Anno')||[]).find(x=>key(x?.[0])==='ANNO');const y=Number(clean(r?.[1]));return Number.isInteger(y)?y:new Date().getFullYear();};
   for(const p of parsed){const t=parsed.length>1?onlyEdits(p.tables,tables(base0,yOf(p.tables))):p.tables;const r=inspect(state,t,opt);out.push({...p,r});if(!r.next)break;state=r.next;}
   return {out,before,final:out.every(x=>x.r.next)&&out.length===parsed.length?state:null};};
  const draw=()=>{const {out,final}=run();
   const blocks=out.map(({name,r})=>{const areas={};for(const c of r.changes)(areas[c.area]??=[]).push(c.text);
    return `<section class="m98-file"><h3>${esc(name)}${r.year?` · <span class="a98-year">anno <b>${r.year}</b> · ${esc(r.yearNote)}</span>`:''}</h3>
    ${r.errors.length?`<p class="a98-bad"><b>${r.errors.length} errori: nessun dato importato.</b> Correggi e ricarica.</p><ol class="a98-list">${r.errors.slice(0,200).map(x=>'<li>'+fmtI(x)+'</li>').join('')}</ol>`:''}
    ${r.warnings.length?`<div class="u-alert warn">${r.warnings.slice(0,20).map(fmtI).join('<br>')}</div>`:''}
    ${!r.errors.length&&r.pending.missing.length?`<label class="m98-ok"><input type="checkbox" data-m98="createMissing" ${opt.createMissing?'checked':''}> Crea i reparti mancanti (${esc(r.pending.missing.join(', '))}), vuoti: le fasce si completano in Reparti e regole di reparto.</label>`:''}
    ${!r.errors.length&&r.pending.changed.length?`<label class="m98-ok"><input type="checkbox" data-m98="confirmChanges" ${opt.confirmChanges?'checked':''}> Confermo le modifiche ai reparti esistenti (${esc(r.pending.changed.join(', '))}).</label>`:''}
    ${!r.errors.length&&!r.changes.length&&!r.pending.missing.length&&!r.pending.changed.length?'<p>Nessuna differenza rispetto ai dati del programma.</p>':''}
    ${Object.entries(areas).map(([a,l])=>`<details ${out.length===1?'open':''}><summary><b>${esc(a)}</b> · ${l.length} ${l.length===1?'modifica':'modifiche'}</summary><ul class="a98-list">${l.slice(0,150).map(t=>'<li>'+esc(t)+'</li>').join('')}${l.length>150?'<li>e altre '+(l.length-150)+'</li>':''}</ul></details>`).join('')}</section>`;}).join('');
   const total=out.reduce((s,x)=>s+x.r.changes.length,0),years=[...new Set(out.map(x=>x.r.year).filter(Boolean))];
   paint(`${blocks}${out.length<parsed.length?'<p class="a98-bad">I file successivi non sono stati letti: correggi prima questo.</p>':''}
    <p class="u-note">Si salva tutto insieme, dopo un punto di ripristino («Prima dell’Excel unico»), recuperabile da Backup e ripristino.</p>
    <p class="a98-msg" role="status"></p><p class="a98-act"><button class="ds-btn sec" data-a98="x">Annulla</button><button class="ds-btn" data-a98="ok" ${final&&total?'':'disabled'}>Importa${years.length?' ('+years.join(', ')+')':''}</button></p>`);
   dlg.querySelectorAll('[data-m98]').forEach(i=>i.onchange=()=>{opt[i.dataset.m98]=i.checked;draw();});
   dlg.querySelector('[data-a98=x]').onclick=close;
   dlg.querySelector('[data-a98=ok]').onclick=async ev=>{const b=ev.currentTarget,msg=dlg.querySelector('.a98-msg');b.disabled=true;running=true;
    try{const S0=st();// rifatto sullo stato di adesso: se intanto il programma ha salvato qualcosa, non si perde
     const now=run();if(!now.final)throw Error('I dati sono cambiati durante l’anteprima e il file ora dà errori: ricaricalo.');const {before}=now,final=now.final;
     const Dk=root.GOPVDesktop;msg.textContent='Punto di ripristino e salvataggio…';
     final.master98_ultimo_import=new Date().toISOString().slice(0,16).replace('T',' ');
     if(Dk){await Dk.saveState(before,'manual');await Dk.createBackup('prima_excel_unico',false);await Dk.saveState(JSON.stringify(final),'import_excel_unico');}
     Object.keys(S0).forEach(k=>delete S0[k]);Object.assign(S0,final);
     try{root.v63NormalizeCalendar?.(true);root.v72SafetyPlanning?.();root.GOPVCal?.syncWeekBudget?.(S0);root.GOPV86UI?.applyWeek?.();root._prod85Derived?.();root.GOPV95Zuc?.mirror?.(S0);}catch(_){}
     running=false;close();root.notify?.('Excel unico importato: '+total+' modifiche'+(years.length?' (anno '+years.join(', ')+')':'')+'.');root.GOPVUI?.rerender?.();done?.(out);
    }catch(e){running=false;b.disabled=false;msg.textContent='Importazione non riuscita: '+e.message;}};};
  draw();
 }catch(e){paint(`<p class="a98-bad">File non importato: ${esc(e.message)}</p><p class="a98-act"><button class="ds-btn" data-a98="x">Chiudi</button></p>`);dlg.querySelector('[data-a98=x]').onclick=close;}};
/** Riquadro principale (schermata Configurazione › Excel unico del negozio). */
api.panelHtml=function(y){const cur=new Date().getFullYear(),ys=[cur-1,cur,cur+1,cur+2];if(!ys.includes(y))ys.push(y);
 return `<div class="u-card a98" data-m98="pannello"><h2>Excel unico del negozio</h2>
 <p class="u-note" style="margin-top:0">Un solo file con un foglio per argomento: negozio e orari, tutte le regole (presidio, Money Time, riposi, spezzati, cassa e chiavi, equità, calcolo Colab, Zucchetti), reparti, dipendenti e turni A/B/C, ferie e assenze, attività operative, e i dati dell’anno (giorni, budget, ingressi, periodi, festività). Lo compili tu o lo fai compilare a un’AI, poi lo trascini qui.</p>
 <div class="a98-row"><label>Anno <select data-m98y>${ys.sort().map(n=>`<option${n===y?' selected':''}>${n}</option>`).join('')}</select></label>
 <button class="ds-btn" type="button" data-m98dl>Scarica l’Excel unico del ${y}</button><small class="u-muted">contiene già i dati del programma; le celle vuote sono da compilare</small></div>
 <div class="a98-drop" data-m98drop tabindex="0" role="button" aria-label="Trascina qui uno o più Excel unici oppure clicca per sceglierli"><b>Trascina qui l’Excel unico</b><span>anche più file insieme (es. 2026 e 2027) · oppure clicca per sceglierli · l’anno lo legge dal file</span></div>
 <ul class="u-note m98-rules"><li>Cella vuota = il dato resta com’è; «-» = cancella il valore.</li><li>Persone e reparti assenti dal file non vengono eliminati.</li><li>Ogni file porta i dati annuali nel suo anno: gli altri anni non cambiano.</li><li>Anteprima prima di salvare e punto di ripristino automatico.</li></ul>
 <p class="u-note">Non sono nel file e si fanno nelle schermate: turni della settimana, causali di assenza e codici Zucchetti delle causali, scelte manuali delle singole fasce Money Time, richieste e approvazioni. Funzionano ancora anche i file vecchi (anagrafica, Excel dell’anno): trascinali qui.</p></div>`;};
/** Eventi delegati sul contenitore (sopravvivono ai ridisegni). */
api.delegate=function(box,getY0,setY0){if(!box)return;box.__m98h={getY:getY0,setY:setY0};if(box.__m98)return;box.__m98=true;
 const getY=()=>box.__m98h.getY(),setY=y=>box.__m98h.setY(y);// il contenitore è condiviso tra schermate: vale l'ultima che lo ha collegato
 let inp=null;const pickFile=()=>{if(!inp){inp=document.createElement('input');inp.type='file';inp.accept='.xlsx';inp.multiple=true;inp.hidden=true;inp.dataset.m98file='1';document.body.appendChild(inp);
   inp.onchange=()=>{const f=[...(inp.files||[])];inp.value='';if(f.length)api.importFiles(f);};}inp.click();};
 const zone=e=>e.target?.closest?.('[data-m98drop]');
 box.addEventListener('click',e=>{if(e.target.closest('[data-m98dl]')){api.download(getY());return;}if(e.target.closest('[data-m98go]')){root.gopvShowMaster?.();return;}if(zone(e))pickFile();});
 box.addEventListener('keydown',e=>{if(zone(e)&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pickFile();}});
 box.addEventListener('change',e=>{if(e.target.matches?.('[data-m98y]')){e.stopPropagation();setY(+e.target.value);}},true);
 for(const t of ['dragenter','dragover'])box.addEventListener(t,e=>{const z=zone(e);if(!z)return;e.preventDefault();e.dataTransfer.dropEffect='copy';z.classList.add('on');});
 box.addEventListener('dragleave',e=>{zone(e)?.classList.remove('on');});
 box.addEventListener('drop',e=>{const z=zone(e);if(!z)return;e.preventDefault();z.classList.remove('on');const f=[...(e.dataTransfer?.files||[])];if(f.length)api.importFiles(f);});};
/** Rimando dalle altre schermate (Calendario annuale, Budget › Archivio, Dipendenti). */
api.linkHtml=function(what){return `<div class="u-card a98" data-m98="link"><h3 style="margin:0 0 6px">Inserire ${esc(what)} da Excel</h3><p class="u-note" style="margin:0 0 8px">Tutti i dati del negozio stanno in un solo file: l’Excel unico (un foglio per argomento, anche più anni).</p><button class="ds-btn sec" type="button" data-m98go>Apri Excel unico del negozio →</button></div>`;};
if(typeof document!=='undefined'&&!document.getElementById('m98-css')){const s=document.createElement('style');s.id='m98-css';s.textContent=`.m98-file{border-top:1px solid #d6e2ec;padding-top:8px;margin-top:8px}.m98-file h3{margin:0 0 6px}.m98-ok{display:block;margin:6px 0}.m98-rules{margin:10px 0 0;padding-left:20px}`;document.head.appendChild(s);}
// Schermata (pannello creato al primo uso, come il Calendario annuale)
const U=root.GOPVUI;
if(U){const ctx=()=>U.ctxFor(U.screens.find(x=>x.id==='master98')||{id:'master98'});
 U.screen({id:'master98',title:'Excel unico del negozio',panels:['master98'],
  // UX ciclo 2 (16/12): schermata dentro .u-page con titolo di pagina, come le altre (prima titolo piccolo e margini assenti).
  render:(c,D0)=>`<div class="u-page m98-page">${U.head({title:'Excel unico del negozio',sub:'Tutti i dati del negozio in un solo file: scaricalo, compilalo, trascinalo qui.'})}${api.panelHtml(c.y||(+String(D0.week_start||'').slice(0,4)||new Date().getFullYear()))}</div>`,
  bind:box=>api.delegate(box,()=>{const c=ctx();return c.y||(+String(st().week_start||'').slice(0,4)||new Date().getFullYear());},y=>{ctx().y=y;U.rerender();}),
  action:()=>false,sig:(D0,c)=>JSON.stringify([c.y,D0.week_start])});
 root.gopvShowMaster=function(){let p=document.getElementById('p-master98');const host=document.getElementById('panels');
  if(!p){p=document.createElement('div');p.id='p-master98';p.className='panel';(host||document.body).append(p);}
  document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
  document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;};}
})(typeof window!=='undefined'?window:globalThis);
