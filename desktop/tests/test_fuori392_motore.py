"""D-392 (Marco 21/12): pre-apertura e post-chiusura SENZA attività nel motore Colab (dati SINTETICI).

Uso (cartella desktop): python tests/test_fuori392_motore.py
Negozio di tests/audit_equita/settimana.py (apertura 09-20, gran 15'). Blocco «fuori_orario_v392» come lo esporta il programma:
  - LUN pre-apertura 08:00-09:00, almeno 2 persone, ammesse solo 4 persone;
  - SAB post-chiusura 21:00-21:30, almeno 2 persone, ammessi tutti.
Controlla: minimo coperto in ogni quarto d'ora; prima delle 09 / dopo la chiusura solo gli ammessi e solo in quei giorni; il turno
prosegue in vendita senza spezzarsi; verificatore senza FUORI_APERTURA; senza blocco nessuno lavora fuori orario.
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import settimana  # noqa: E402
from comune import E  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def segs(r):
    return [(tm(r[a]), tm(r[b])) for a, b in (('e1', 'u1'), ('e2', 'u2')) if r.get(a) and r.get(b)]


def run(block):
    d = settimana.base()
    if block:
        d['fuori_orario_v392'] = copy.deepcopy(block)
    d['config'].update(tempo_max_a_s=int(70 * SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    inp = copy.deepcopy(d)
    return inp, E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


names = [e['nome'] for e in settimana.base()['dipendenti']]
AMM = names[:4]
BLOCK = {'LUN': [{'tipo': 'pre', 'da': '08:00', 'a': '09:00', 'slots': list(range(480, 540, 15)), 'min': 2, 'ammessi': AMM,
                  'resp': 1, 'responsabili': [AMM[3]], 'chiavi': 1, 'con_chiavi': [AMM[2], AMM[3]]}],
         'SAB': [{'tipo': 'post', 'da': '21:00', 'a': '21:30', 'slots': [1260, 1275], 'min': 2, 'ammessi': names}]}
inp, out = run(BLOCK)
es = out.get('esito_v93') or {}
ok(es.get('importabile'), f"con pre-apertura e post-chiusura: orario importabile ({es.get('codice')}, {out.get('solver_solution_mode')})")


def present(day, t):
    return [r['nome'] for r in out['turni'].get(day) or [] if any(a <= t < b for a, b in segs(r))]


for t in range(480, 540, 15):
    w = present('LUN', t)
    ok(len(w) >= 2 and all(n in AMM for n in w), f'LUN {t // 60:02d}:{t % 60:02d} pre-apertura: {w}')
ok(all(AMM[3] in present('LUN', t) for t in range(480, 540, 15)), f'D-405: il responsabile richiesto ({AMM[3]}) presente per tutta la pre-apertura')
for t in (1260, 1275):
    ok(len(present('SAB', t)) >= 2, f'SAB {t // 60:02d}:{t % 60:02d} post-chiusura: {present("SAB", t)}')
def outside(o, i):
    return sorted({g for g in DAYS for r in o['turni'].get(g) or [] for a, b in segs(r)
                   if E._day_open_range(i, g) and (a < E._day_open_range(i, g)[0] or b > E._day_open_range(i, g)[1])})


ok(E._day_open_range(inp, 'SAB')[1] == 1260, 'SAB chiude alle 21:00')
out_days = outside(out, inp)
ok(set(out_days) <= {'LUN', 'SAB'}, f'fuori orario solo nei giorni della regola ({out_days})')
first = [r for r in out['turni']['LUN'] if segs(r) and segs(r)[0][0] < 540]
ok(all(segs(r)[0][1] > 540 for r in first), 'pre-apertura e poi vendita nello stesso tratto: ' + ', '.join(f"{r['nome']} {r['e1']}-{r['u1']}" for r in first))
m = ver.evaluate(inp, out)
bad = [x for x in m['violazioni_dettaglio'] if x['codice'] == 'FUORI_APERTURA']
ok(not bad, f'verificatore: nessun FUORI_APERTURA ({bad[:3]})')
# senza regola: nessuno fuori orario
inp0, out0 = run(None)
early = outside(out0, inp0)
ok(not early, f'senza regola nessuno lavora fuori orario ({early[:3]})')
