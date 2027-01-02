"""D-415 / D-416 / D-417 (Marco 23/12 «Sistema la roba di oggi»): motore e verificatore, dati SINTETICI.

1) esito: chiavi scoperte o regole non rispettate nei turni calcolati -> mai «tutti i vincoli rispettati» ne' approvabile;
   se il turno lo ha fissato il direttore si dichiara, ma l'orario resta completo;
2) reparti: minimi spenti non sono segnalati dal verificatore e la nota dice su quali reparti e' calcolata la percentuale;
3) spezzati: livello proprio, conta anche le pause tra 1 e 2 ore, non peggiora copertura ne' ore; un livello che non migliora
   in tempo resta comunque fissato per i successivi.
Uso (cartella desktop): python tests/test_giro2312b_motore.py
"""
import copy, importlib.util, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
T = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)


# 1) esito
def out(chiavi=(), viol=()):
    return {'solver_status': 'FEASIBLE', 'solver_solution_mode': 'A_COMPLETA',
            'turni': {'MER': [{'nome': 'P1', 'e1': '09:00', 'u1': '15:00', 'causale': ''}]},
            'mancanze': {'chiavi': {'dettaglio': list(chiavi)}, 'violazioni_sicurezza_legali': {'dettaglio': list(viol)}}}


def esito(o, data=None):
    E._v93_esito(data or {}, o, True)
    return o['esito_v93']


e = esito(out())
assert e['codice'] == 'COMPLETO' and e['approvabile'] and 'tutti i vincoli' in e['messaggio'] and e['problemi'] == [], e
k = {'tipo': 'CHIAVI_CHIUSURA', 'giorno': 'MER', 'ora': '20:00', 'richiesti': 1, 'presenti': 0}
v = {'tipo': 'FUORI_ORARIO_APERTURA', 'dipendente': 'P1', 'giorno': 'MER', 'segmento': '09:00-15:00'}
e = esito(out([k], [v]))
assert e['codice'] == 'PARZIALE' and not e['approvabile'] and e['importabile'], e
assert 'chiavi chiusura mancanti MER alle 20:00' in e['messaggio'] and "P1 MER: turno fuori dall'orario del negozio (09:00-15:00)" in e['messaggio'], e
assert 'tutti i vincoli' not in e['messaggio']
e = esito(out([], [v]), {'turni_manual_locked': {'MER': [{'nome': 'P1'}]}})
assert e['codice'] == 'COMPLETO' and e['approvabile'] and 'Nei turni fissati da te: P1 MER' in e['messaggio'] and 'tutti i vincoli' not in e['messaggio'], e
print('PASS D-416 esito: chiavi e turni fuori orario dichiarati, scelte a mano distinte')

# 2) reparti
nota = E._v415_nota_reparti({}, {'diagnostics': {'post_solve_groups': {'summary_by_group': {'CASSA': {'slot_controllati': 40}, 'SCARPE': {'slot_controllati': 0}}}}})
assert nota == 'Calcolato solo su: CASSA. Senza minimo da controllare: SCARPE.', nota
d = gen.build(10)
d['week_start'] = '2026-12-07'
d['turni_manual_locked'] = {}; d['turni_esistenti'] = {}
gs = [g for g in d['gruppi_presidio'] if not g.get('escludi') and str(g['nome']).upper() != 'CASSA']
assert gs
gs[0]['modalita_v95'] = ''; gs[0]['min'] = 1; gs[0]['vincolo_min_attivo'] = True
name = str(gs[0]['nome']).upper()
modes = d['config']['rules_v61']['vincoli']
vuoto = {'turni': {}}
modes['presidio_min_reparto'] = 'hard'; det = []; ver.evaluate(d, vuoto, dettaglio=det)
assert any(name in r['reparti'] for r in det)
modes['presidio_min_reparto'] = 'off'; det = []; ver.evaluate(d, vuoto, dettaglio=det)
assert not any(name in r['reparti'] for r in det), 'minimo spento: non si segnala'
gs[0]['modalita_v95'] = 'hard'; det = []; ver.evaluate(d, vuoto, dettaglio=det)
assert any(name in r['reparti'] for r in det), 'scelta propria del reparto'
print('PASS D-415 reparti: minimi spenti non segnalati, nota sui reparti contati')

# 3) spezzati
from ortools.sat.python import cp_model  # noqa: E402
m = cp_model.CpModel()
x = [m.NewBoolVar(f'x{i}') for i in range(4)]; s = m.NewBoolVar('s')
m.Add(x[0] + x[1] + x[2] + x[3] == 2)
m.AddBoolOr([s.Not(), x[0]]); m.Add(s >= x[0] + x[3] - 1)
m.AddHint(x[0], 1); m.AddHint(x[3], 1)
m.Add(x[0] + x[3] == 2).OnlyEnforceIf(s)
m0 = m.Clone(); m0.Maximize(x[0] + x[3])
sol = cp_model.CpSolver(); sol.Solve(m0)
assert sol.Value(s) == 1
vic = {('g', 'LUN'): [0, 1], ('g', 'MAR'): [2, 3], ('p', 'A'): [0, 1, 2, 3]}
best, giri, _ = E._v417_riduci_spezzati(m, -s, sol, {}, 10, vic)
assert best.Value(s) == 0 and sum(best.Value(v) for v in x) == 2 and giri >= 1
d = gen.build(10)
d['week_start'] = '2026-12-07'; d['turni_manual_locked'] = {}; d['turni_esistenti'] = {}
d['config'].update(tempo_max_a_s=int(40 * T), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '2') or 2))
o = E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')
rep = o['ottimizzazione_v91']
assert 'spezzati_errore' not in rep, rep
liv = {z['livello']: z for z in rep['livelli']}
assert 'spezzati' in liv, rep['livelli']
sz = liv['spezzati']
assert sz['stato'] in ('SALTATO_TEMPO',) or sz['valore'] >= sz['iniziale'], sz
for z in rep['livelli']:
    assert z.get('valore') is not None or str(z['stato']).startswith('SALTATO'), ('livello non fissato', z)
veri = sum(1 for rs in o['turni'].values() for r in rs if r.get('e2') and E._parse_time(r['e2']) - E._parse_time(r['u1']) > 60)
print(f"PASS D-417 spezzati: {sz.get('iniziale')} -> {sz.get('valore')} punti in {sz.get('giri')} giri; spezzati veri nell'orario {veri}; minimi {o['indicatori_v100']['pct_min_reale']}%, ore esatte {o['indicatori_v100']['pct_ore_esatte']}%")
