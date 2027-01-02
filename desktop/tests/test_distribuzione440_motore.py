"""D-440 (Marco 28/12: «fai in modo che distribuisca bene le coperture»): motore, dati SINTETICI.

1) scambio tra due giorni: partendo da persone in piu' in un giorno e in meno in un altro il fabbisogno arriva all'ottimo, con le
   stesse ore per persona;
2) calcolo completo (10 persone): la fase si vede nel rapporto, il fabbisogno non scende mai, nessun vincolo violato.
Uso (cartella desktop): python tests/test_distribuzione440_motore.py
"""
import copy, importlib.util, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
import bench_motore as bench  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
T = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)

cp = E.cp_model
m = cp.CpModel()
giorni, nomi = ['LUN', 'MER', 'SAB'], ['A', 'B', 'C', 'D']
x = {(n, d): m.NewBoolVar(f'x_{n}_{d}') for n in nomi for d in giorni}
for n in nomi:
    m.Add(sum(x[n, d] for d in giorni) == 1)
ob = {'LUN': 1, 'MER': 1, 'SAB': 2}
pres, termini = {}, []
for d in giorni:
    pres[d] = m.NewIntVar(0, 4, 'c_' + d); m.Add(pres[d] == sum(x[n, d] for n in nomi))
    t = m.NewIntVar(0, ob[d], 'm_' + d); m.AddMinEquality(t, [pres[d], ob[d]]); termini.append(t)
parte = m.Clone()
for n in nomi:
    parte.Add(parte.GetBoolVarFromProtoIndex(x[n, 'LUN' if n != 'D' else 'MER'].Index()) == 1)
s0 = cp.CpSolver(); s0.parameters.num_workers = 1; assert s0.StatusName(s0.Solve(parte)) in ('OPTIMAL', 'FEASIBLE')
vic = {('g', d): [x[n, d].Index() for n in nomi] for d in giorni}
vic.update({('p', n): [x[n, d].Index() for d in giorni] for n in nomi})
prima = sum(s0.Value(t) for t in termini)
s1, giri, _ = E._v440_distribuisci(m, sum(termini), s0, {'n_workers': 1}, 30.0, vic, 4.0, {d: [(pres[d], ob[d])] for d in giorni})
assert prima == 2 and sum(s1.Value(t) for t in termini) == 4 and giri >= 1, (prima, giri)
assert {d: s1.Value(pres[d]) for d in giorni} == ob
print('PASS scambio tra due giorni: da 2 a 4 persone utili su 4, stesse ore per persona')

d = copy.deepcopy(gen.build(10))
d['config'].update(tempo_max_a_s=int(150 * T), n_workers=2)
out = E.run_scheduler(d, allow_overtime=False, solution_label='A')
assert out['esito_v93']['codice'] == 'COMPLETO', out['esito_v93']
r = next(l for l in out['ottimizzazione_v91']['livelli'] if l['livello'] == 'fabbisogno')
assert 'distribuzione_errore' not in r, r
assert r['stato'] == 'OPTIMAL' or (r['giri'] >= 1 and r['valore'] >= r['iniziale']), r
b = bench.evaluate(d, out)
assert b['violazioni'] == 0 and b['copertura_minima_pct'] == 100.0, b
print('PASS calcolo completo: fabbisogno', {k: r.get(k) for k in ('stato', 'iniziale', 'valore', 'giri')}, '0 violazioni')
