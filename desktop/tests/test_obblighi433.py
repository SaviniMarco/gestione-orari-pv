#!/usr/bin/env python3
"""D-433 (99.4.0): attivita' obbligatoria scoperta anche con le persone disponibili. Il motore riapre solo il giorno con la mancanza
e un altro alla volta: copre, tiene le ore della settimana di ogni persona e non tocca i giorni che non servono. Modello piccolo, dati sintetici."""
import importlib.util, os, time
from collections import defaultdict
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sp = importlib.util.spec_from_file_location('m', os.path.join(ROOT, 'solver', 'presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'))
E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
from ortools.sat.python import cp_model
CFG = {'n_workers': 1, 'solver_strategy': {'random_seed': 1}}

# nomi delle mancanze: presi dal codice del motore, per accorgersi se una rinomina ne lascia fuori una
for nome, giorno in (('ashort_ATT_ATT_001_GIO_450', 'GIO'), ('arsh_ATT_1_LUN_450', 'LUN'), ('gshort_CASSA_MAR_540', 'MAR'), ('goshort_CASSA_DOM_540', 'DOM'),
                     ('general_short_SAB_600', 'SAB'), ('key_open_short_MER_540', 'MER'), ('key_close_short_VEN_1185', 'VEN')):
    m = E._V433_MANCANZA.match(nome); assert m and m.group(1) == giorno, nome
for nome in ('x_MARIO_MAR_540', 'gpeso_short_CASSA_MAR_540', 'gtarget_short_CASSA_MAR_540', 'atshort_ATT_12'):
    assert not E._V433_MANCANZA.match(nome), nome
src = open(os.path.join(ROOT, 'solver', 'presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'), encoding='utf8').read()
for pezzo in ("f'ashort_{aname}_{d}_{sl}'", "f'arsh_{aname}_{d}_{sl}'", "f'gshort_{gsafe}_{d}_{sl}'", "f'goshort_{gsafe}_{d}_{sl}'", "f'general_short_{d}_{sl}'", '_short_{d}_{sl}'):
    assert pezzo in src, pezzo
print('PASS riconosce tutte le mancanze di copertura e solo quelle')

def modello(abilitati):
    """6 persone, 7 giorni, 4 fasce al giorno; 8 fasce a testa. L'attivita' chiede 2 abilitati nelle prime due fasce di LUN e GIO."""
    M = cp_model.CpModel(); x = {}; vic = defaultdict(list); nomi = [f'P{i}' for i in range(6)]
    for n in nomi:
        for d in E.DAYS:
            for s in range(4):
                v = x[n, d, s] = M.NewBoolVar(f'x_{n}_{d}_{s}'); vic['g', d].append(v.Index()); vic['p', n].append(v.Index())
        M.Add(sum(x[n, d, s] for d in E.DAYS for s in range(4)) == 8)
    termini = []
    for d in ('LUN', 'GIO'):
        for s in (0, 1):
            sh = M.NewIntVar(0, 2, f'ashort_ATT_1_{d}_{s}'); M.Add(sh >= 2 - sum(x[n, d, s] for n in abilitati)); termini.append(-600 * sh)
    # partenza difettosa: gli abilitati lavorano solo SAB e DOM
    P = M.Clone()
    for n in nomi:
        for d in E.DAYS:
            for s in range(4):
                P.Add(P.GetBoolVarFromProtoIndex(x[n, d, s].Index()) == int(d in ('SAB', 'DOM')))
    base = E._v91_new_solver(CFG, 10); P.Maximize(sum(termini)); assert base.StatusName(base.Solve(P)) == 'OPTIMAL'
    return M, x, vic, sum(termini), base, nomi

M, x, vic, expr, base, nomi = modello(['P0', 'P1', 'P2'])
assert base.Value(expr) == -4800
best, giri, sec = E._v433_copri_obblighi(M, expr, base, CFG, 30, vic, 0.0)
assert best.Value(expr) == 0, best.Value(expr)
ore = lambda s, n: sum(s.Value(x[n, d, k]) for d in E.DAYS for k in range(4))
assert all(ore(best, n) == 8 for n in nomi)
print(f'PASS due giorni scoperti coperti in {giri} giri, ore della settimana invariate')

# mancanza inevitabile (un solo abilitato): si ferma appena raggiunge il limite dimostrato, oppure dopo aver provato ogni combinazione
M, x, vic, expr, base, nomi = modello(['P0'])
best, giri, sec = E._v433_copri_obblighi(M, expr, base, CFG, 30, vic, -2400.0)
assert best.Value(expr) == -2400
t = time.monotonic(); best, giri, sec = E._v433_copri_obblighi(M, expr, best, CFG, 30, vic, 0.0)
assert best.Value(expr) == -2400 and time.monotonic() - t < 29, (best.Value(expr), giri, sec)
print('PASS mancanza inevitabile: risultato invariato e ricerca che termina da sola')
