"""Monitoraggio reale su Colab, arresto intelligente e interruzione controllata (collaudo reale 95.0.0, punti 10-13).

Eseguito dalla cartella desktop: python tests/test_monitor96.py  (dati SINTETICI: genera_scenari org07).
1) la callback CP-SAT registra le soluzioni reali: prima soluzione completa e finale con indicatori misurati,
   costo del monitoraggio < 2% del tempo;
2) arresto «nessun miglioramento significativo»: si ferma prima del tempo massimo con un orario COMPLETO;
3) modalita' approfondita / file senza arresto_v96: nessun arresto anticipato (comportamento 95.0.0);
4) interruzione controllata (request_stop) dopo la prima soluzione completa: orario COMPLETO restituito subito,
   livelli successivi saltati, motivo registrato;
5) notebook: un file creato per un altro motore/notebook viene respinto PRIMA di avviare il calcolo.
"""
import copy, importlib.util, json, os, pathlib, runpy, sys, tempfile, threading, time, types
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402

p = ROOT / 'solver' / 'presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'
sp = importlib.util.spec_from_file_location('e96', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
base = gen.build(7)


def run(t, arresto=None):
    d = copy.deepcopy(base); d['config'].update(tempo_max_a_s=t, n_workers=2)
    if arresto is not None:
        d['config']['arresto_v96'] = arresto
    started = time.monotonic()
    out = e.run_scheduler(d, allow_overtime=False, solution_label='A')
    return out, time.monotonic() - started


# 1-2) arresto per assenza di miglioramenti
# Runner lenti (GitHub, 2 core condivisi): GOPV_TEST_TIME_SCALE allunga i tempi massimi, le verifiche restano uguali.
SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
LIM = int(180 * SCALE)
out, dur = run(LIM, {'modalita': 'personalizzata', 'min_dopo_prima_s': 5, 'stallo_s': 5, 'soglia_pct': 0.5})
mon = out['monitoraggio_v96']
assert out['esito_v93']['codice'] == 'COMPLETO', out['esito_v93']
assert mon['prima_soluzione_completa'] and mon['finale'], mon
assert mon['prima_soluzione_completa']['fase'] == 'A_COMPLETA'
ind = mon['finale']['indicatori']
assert ind['fasce_sotto_minimo'] == 0 and 0 < ind['fabbisogno_pct'] <= 100, ind
assert mon['soluzioni'] >= 2 and mon['miglioramenti'] >= 1
assert mon['overhead_s'] < 0.02 * dur, (mon['overhead_s'], dur)
# la durata dei livelli dipende dal caso (CP-SAT multi-thread): si verifica che almeno un livello si sia fermato da solo
assert any('nessun miglioramento' in a['motivo'] for a in mon['arresti_livelli']), (mon['arresti_livelli'], mon['timeline'][-5:])
assert dur < LIM - 5, dur
print(f"PASS arresto intelligente: fermo a {dur:.0f} s su {LIM} s, orario COMPLETO; prima soluzione completa a "
      f"{mon['prima_soluzione_completa']['t']} s; fabbisogno {mon['prima_soluzione_completa']['indicatori']['fabbisogno_pct']}% -> "
      f"{ind['fabbisogno_pct']}%; costo del monitoraggio {mon['overhead_s']} s")

# 3) approfondita = nessun arresto anticipato (tempo breve per contenere la durata del test)
for arresto in ({'modalita': 'approfondita', 'stallo_s': 1, 'min_dopo_prima_s': 0, 'soglia_pct': 50}, None):
    out, dur = run(25, arresto)
    m = out['monitoraggio_v96']
    assert not m['arresti_livelli'], m['arresti_livelli']
    assert m['arresto']['motivo'] == 'tempo massimo o ottimo dimostrato', m['arresto']
print('PASS approfondita e file senza arresto_v96: nessun arresto anticipato (come 95.0.0)')

# 4) interruzione controllata
d = copy.deepcopy(base); d['config'].update(tempo_max_a_s=int(180 * SCALE), n_workers=2)
res = {}
th = threading.Thread(target=lambda: res.setdefault('out', e.run_scheduler(d, allow_overtime=False, solution_label='A')))
t0 = time.monotonic(); th.start()
while th.is_alive() and not e._V96.snapshot()['prima_soluzione_completa']:
    time.sleep(0.2)
assert th.is_alive(), 'il calcolo e\' finito prima della prima soluzione completa'
time.sleep(1.0)
t_stop = time.monotonic(); e._V96.request_stop()
th.join(120)
assert not th.is_alive()
after = time.monotonic() - t_stop
out = res['out']; m = out['monitoraggio_v96']
assert out['esito_v93']['codice'] == 'COMPLETO', out['esito_v93']
assert out['esito_v93']['ore_assegnate'] > 0
assert 'interrotto' in m['arresto']['motivo'], m['arresto']
assert after < 30, after
print(f"PASS interruzione controllata: orario COMPLETO consegnato {after:.1f} s dopo la richiesta "
      f"(calcolo totale {time.monotonic() - t0:.0f} s su 180 s), nessuna soluzione persa")

# 5) notebook: incompatibilita' segnalata prima del calcolo
nb = json.loads((ROOT / 'solver' / '1_APRI_QUESTO_SU_COLAB.ipynb').read_text(encoding='utf-8'))
assert ''.join(nb['cells'][2]['source']) == p.read_text(encoding='utf-8'), 'motore del notebook diverso dal file del motore'
cells = [c for c in nb['cells'] if c['cell_type'] == 'code'][1:]
payload = copy.deepcopy(base); payload.update(solver_input_id='solver-monitor96', solver_engine_expected='v80_COPERTURA_REPARTI',
                                              versioni_v96={'desktop': '96.0.0', 'motore_atteso': 'v00.0', 'notebook_atteso': 'NB-96.0'})
called = []
fake = types.ModuleType('google.colab')
fake.files = types.SimpleNamespace(upload=lambda: {'input.json': pathlib.Path('input.json').read_bytes()}, download=lambda n: called.append(n))
old = pathlib.Path.cwd()
with tempfile.TemporaryDirectory() as tmp:
    try:
        os.chdir(tmp)
        pathlib.Path('input.json').write_text(json.dumps(payload), encoding='utf-8')
        pathlib.Path('cells.py').write_text('\n\n'.join(''.join(c['source']) for c in cells), encoding='utf-8')
        with patch.dict(sys.modules, {'google.colab': fake}):
            try:
                runpy.run_path('cells.py', run_name='gopv_notebook')
            except ValueError as err:
                assert 'nessun calcolo avviato' in str(err), err
            else:
                raise AssertionError('motore diverso accettato')
        assert not called
    finally:
        os.chdir(old)
print('PASS notebook: versioni stampate e motore non corrispondente respinto prima del calcolo')
