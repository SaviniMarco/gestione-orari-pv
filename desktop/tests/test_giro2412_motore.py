"""D-418 / D-419 (terzo calcolo vero, Marco 24/12 «Sistema tutto»): motore, dati SINTETICI (10 persone).

1) ripartenza: con quattro turni non piu' validi in griglia il motore ricalcola quelli e tiene gli altri, invece di
   ricominciare da zero; la copertura di partenza non si perde e il risultato dice quali turni sono cambiati;
2) spezzati e qualita': copertura della curva e Money Time raggiunti prima non scendono;
3) senza un orario in griglia non c'e' nessuna ripartenza.
Uso (cartella desktop): python tests/test_giro2412_motore.py
"""
import copy, importlib.util, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
import bench_motore as bench  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
T = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)


def run(d, t):
    d = copy.deepcopy(d)
    d['config'].update(tempo_max_a_s=t, n_workers=2)
    return E.run_scheduler(d, allow_overtime=False, solution_label='A')


base = gen.build(10)
primo = run(base, int(30 * T))
assert primo['solver_status'] in ('OPTIMAL', 'FEASIBLE'), primo['solver_status']
assert 'ripartenza_v418' not in primo['ottimizzazione_v91']
print('PASS senza orario in griglia: nessuna ripartenza')

d = copy.deepcopy(base)
d['turni_esistenti'] = {g: [dict(r, solver_mode='auto', generated_by_solver=True) for r in L if r.get('e1') and not r.get('causale')]
                        for g, L in primo['turni'].items()}
bloccati = {(r['nome'], g) for g, L in (d.get('turni_manual_locked') or {}).items() for r in L}
fissi = {x['nome'] for x in d['dipendenti'] if x.get('fisso')}
righe = [(g, r) for g, L in sorted(d['turni_esistenti'].items()) for r in L if (r['nome'], g) not in bloccati and r['nome'] not in fissi]
rotti = righe[3::len(righe) // 4][:4]
for g, r in rotti:  # turni oltre il massimo di ore al giorno: non possono piu' stare in un orario valido
    r.update(e1='09:00', u1='20:00', e2='', u2='', e3='', u3='')
out = run(d, 120)
assert out['solver_status'] in ('OPTIMAL', 'FEASIBLE') and out['esito_v93']['codice'] == 'COMPLETO', out['esito_v93']
rep = out['ottimizzazione_v91']['ripartenza_v418']
assert rep['riuscita'] and rep['turni_in_griglia'] == len(righe), rep
cambiati = {(x['nome'], x['giorno']) for x in rep['cambiati']}
assert {(r['nome'], g) for g, r in rotti} <= cambiati, rep
assert rep['turni_tenuti'] == len(righe) - len(cambiati) and len(cambiati) <= 8, rep
m = bench.evaluate(d, out)
assert m['violazioni'] == 0 and m['copertura_minima_pct'] == 100.0, m
print(f"PASS D-418 ripartenza: {rep['turni_tenuti']} turni tenuti su {rep['turni_in_griglia']}, ricalcolati solo quelli non validi; 0 violazioni")

livelli = {}
for q in out['monitoraggio_v96']['timeline']:
    livelli.setdefault(q['livello'], []).append(q['indicatori'])
prima = (livelli.get('equita') or livelli.get('fabbisogno') or livelli['ripartenza'])[-1]
for nome in ('spezzati', 'qualita'):
    for i in livelli.get(nome) or []:
        assert i['fabbisogno_pct'] >= prima['fabbisogno_pct'] and (i['money_time_pct'] or 0) >= (prima['money_time_pct'] or 0), (nome, prima, i)
print('PASS D-419 spezzati e qualita\': copertura e Money Time non scendono', prima)
