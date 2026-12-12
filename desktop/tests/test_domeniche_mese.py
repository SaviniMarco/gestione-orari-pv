import copy, importlib.util, json, pathlib
root=pathlib.Path(__file__).resolve().parents[1]
p=next((root/'solver').glob('*.py')); sp=importlib.util.spec_from_file_location('engine',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
base=json.loads((root/'tests/fixtures/base_3_sintetico.json').read_text())
cfg=base['config'];cfg.update(freeze_mode='nessuno',tempo_max_a_s=10,tempo_max_b_s=10,n_workers=1,presidio_min_default=0)
# RC-01: il caso ha una sola persona che non può aprire la domenica; le chiavi non sono l'oggetto del test.
# Prima passava solo perché nessuno aveva le chiavi e il controllo veniva saltato.
cfg.update(apertura_min_chiavi=0,chiusura_min_chiavi=0)
cfg['chiuso_gg']={d:True for d in e.DAYS if d not in ('LUN','DOM')}
base['gruppi_presidio'][0]['min_persone']=0
emp=base['dipendenti'][0];base['dipendenti']=[emp];emp.update(fte=4,giorni_lav_contratto=1)
base['riposi_preferiti_v94']=[{'nome':emp['nome'],'giorno':'DOM'}]
def works(out):
 return any(r.get('nome')==emp['nome'] and e._row_minutes(r)>0 for r in out['turni']['DOM'])
assert not works(e.run_scheduler(copy.deepcopy(base)))
for overtime in [False,True]:
 data=copy.deepcopy(base);data['dipendenti'][0]['domenica_lavoro_per_limite']=True
 out=e.run_scheduler(data,allow_overtime=overtime,solution_label='B' if overtime else 'A')
 assert works(out),out['esito_v93']
 print('PASS domenica lavorata con due riposi precedenti e preferenza contraria, soluzione', 'B' if overtime else 'A')

# D-65: giorno libero fisso la domenica / weekend non disponibile non sono riposi scelti: il motore non impone la
# domenica (prima: IMPOSSIBILE senza spiegazione).
for label, extra in [('giorno libero fisso DOM', {'off_days_fissi': ['DOM']}), ('weekend non disponibile', {'wk_disponibile': False})]:
    data = copy.deepcopy(base); data['dipendenti'][0].update(domenica_lavoro_per_limite=True, **extra)
    out = e.run_scheduler(data)
    assert out['esito_v93']['codice'] == 'COMPLETO', (label, out['esito_v93'])
    assert not works(out), label
    print('PASS', label, '+ limite mensile: orario completo, domenica non imposta')
