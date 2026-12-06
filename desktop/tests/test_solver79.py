import importlib.util,pathlib,json,copy
p=next(pathlib.Path('solver').glob('*.py'));sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
base=json.loads(pathlib.Path('tests/fixtures/base_3_sintetico.json').read_text());base['config']['freeze_mode']='nessuno';base['config']['tempo_max_a_s']=10;base['config'].pop('tempo_probe_a_v72_s',None)
calls=[];orig=e._run_scheduler_v63_base
def fake(data,**kw):
 calls.append((data['config']['tempo_max_a_s'],data['config'].get('_v91_first_tier_cap_s')));return {'solver_status':'INFEASIBLE'}
e._run_scheduler_v63_base=fake
try:
 # v91 (gerarchico, predefinito): la ricerca completa ha tutto il tempo ma la PRIMA soluzione deve arrivare entro 2580 s;
 # se l'orario completo e' impossibile, la soluzione con mancanze riceve tutto il tempo rimasto.
 d=copy.deepcopy(base);d['config']['tempo_max_a_s']=2700;e.run_scheduler(d)
 assert calls[0][0]==2700 and abs(calls[0][1]-945)<1e-6,calls;assert calls[1][0]>=2690 and calls[1][1] is None,calls
 # nessuna soluzione entro il 35% (UNKNOWN): orario con mancanze per il 25% (675 s), poi ripartenza completa.
 calls.clear();e._run_scheduler_v63_base=lambda data,**kw:(calls.append((data['config']['tempo_max_a_s'],data['config'].get('_v91_first_tier_cap_s'))),{'solver_status':'UNKNOWN'})[1]
 d=copy.deepcopy(base);d['config']['tempo_max_a_s']=2700;out=e.run_scheduler(d)
 assert abs(calls[1][0]-675)<1e-6 and calls[1][1] is None,calls;assert out['solver_solution_mode']=='NESSUNA_PROPOSTA' and out['esito_v93']['importabile'] is False,out.get('solver_solution_mode')  # D-49: prima A_CON_MANCANZE_EMERGENZA (griglia vuota)
 # modalita' storica a somma pesata: invariata (2580 + riserva 120).
 calls.clear();d=copy.deepcopy(base);d['config']['tempo_max_a_s']=2700;d['config']['solver_strategy']={'obiettivo':'pesato'};e.run_scheduler(d)
 assert calls[0][0]==2580,calls;assert calls[1][0]<=120,calls
finally:e._run_scheduler_v63_base=orig
print('PASS budget 2700: prima soluzione completa entro 945 s (35%), poi orario con mancanze 675 s e ripartenza; se impossibile, tutto il tempo al ripiego; modalita pesata invariata (inoltro parametri simulato)')
for mode,expected in [('nessuno',set()),('prima_oggi',{'LUN','MAR'}),('fino_oggi',{'LUN','MAR','MER'})]:
 d=copy.deepcopy(base);d['week_start']='2026-11-16';d['config'].update(freeze_mode=mode,reference_date='2026-11-18');assert e._week_context(d)[2]==expected
print('PASS congelamento esplicito e data di riferimento')
good=e.run_scheduler(copy.deepcopy(base));assert good['solver_status'] in ('OPTIMAL','FEASIBLE');assert good['stats']['_copertura']['pct_ok']==100;assert good['stats']['_copertura']['gap_critici']==0
print('PASS solver reale: caso fattibile, 60 ore e copertura 100%')
bad=copy.deepcopy(base);bad['dipendenti']=bad['dipendenti'][:2];out=e.run_scheduler(bad);cov=out['stats']['_copertura'];assert out['solver_status']=='PARTIAL';assert cov['gap_critici']>0;assert cov['pct_ok']<100;assert out['mancanze']['presidio']['fasce_con_mancanza']==cov['gap_critici']
print('PASS solver reale: PARTIAL con copertura corretta',cov)
nb=json.loads(pathlib.Path('solver/1_APRI_QUESTO_SU_COLAB.ipynb').read_text());assert ''.join(nb['cells'][2]['source'])==p.read_text();print('PASS notebook identico al motore')


cross=copy.deepcopy(base)
cross['gruppi_presidio']=[{'nome':g,'min':1,'vincolo_min_attivo':True} for g in ['VENDITA','EXTRA1','EXTRA2']]
for person in cross['dipendenti']:person['reparti_abilitati']=['VENDITA','EXTRA1','EXTRA2']
crossout=copy.deepcopy(good);e._v79_real_coverage(cross,crossout)
assert len(crossout['diagnostics']['post_solve_groups']['deficits'])==160
print('PASS reparti: competenza extra non e presenza doppia e deficit non troncati a 80')
locked=json.loads(pathlib.Path('tests/fixtures/scenario_17_sintetico.json').read_text())
locked['turni_manual_locked']=json.loads(pathlib.Path('tests/fixtures/scenario17_testimone.json').read_text())['turni']
locked['config']['tempo_max_a_s']=10
locked_out=e.run_scheduler(locked)
assert locked_out['solver_status'] in ('FEASIBLE','OPTIMAL')
assert locked_out['mancanze']['totale_segnalazioni']==0
assert all(abs(x['delta_vs_target'])<.01 for x in locked_out['diagnostics']['employee_audit']['employees'])
print('PASS 17 persone: orario testimone bloccato valido, ore esatte e zero mancanze spurie')

dept=copy.deepcopy(base)
dept['config'].update(presidio_min_default=1)
dept['gruppi_presidio']=[
    {'nome':'MAGAZZINO','min_persone':1,'segue_curva_ingressi':False},
    {'nome':'VENDITA','min_persone':0,'vincolo_min_attivo':False},
]
keeper=dept['dipendenti'][0]
dept['dipendenti']=[keeper]
keeper.update(gruppo_presidio='MAGAZZINO',reparti_abilitati=['MAGAZZINO'])
dept['turni_manual_locked']={d:[{'nome':keeper['nome'],'e1':'09:00','u1':'13:00','gruppo':'MAGAZZINO'}] for d in e.DAYS[:5]}
assert len(dept['turni_manual_locked'])==5
out=e.run_scheduler(dept)
assert out['solver_status']=='PARTIAL', out['solver_status']
assert out['stats']['_copertura']['gap_critici']==80 and out['stats']['_copertura']['pct_ok']==0
assert out['mancanze']['reparti_cassa']['fasce_con_mancanza']==0
print('PASS magazzino bloccato copre il suo reparto, lascia scoperte tutte le 80 fasce del presidio generale')

dept['gruppi_presidio'][0].update(min_persone=0,vincolo_min_attivo=False)
keeper['reparti_abilitati'].append('VENDITA')
for rows in dept['turni_manual_locked'].values():
    rows[0]['reparti_assegnati']=[{'da':'09:00','a':'13:00','gruppo':'VENDITA'}]
out=e.run_scheduler(dept)
assert out['solver_status'] in ('FEASIBLE','OPTIMAL') and out['stats']['_copertura']['pct_ok']==100
assert out['turni']['LUN'][0]['reparti_assegnati'][0]['gruppo']=='VENDITA'
print('PASS assegnazione bloccata da magazzino a vendita conservata e conteggiata nel presidio generale')

dept.pop('turni_manual_locked')
out=e.run_scheduler(dept)
assert out['solver_status'] in ('FEASIBLE','OPTIMAL') and out['stats']['_copertura']['pct_ok']==100
for d in e.DAYS[:5]:
    assert out['turni'][d][0]['reparti_assegnati'][0]['gruppo']=='VENDITA'
print('PASS il solver assegna esplicitamente alla vendita chi arriva da un reparto che non segue la curva')
