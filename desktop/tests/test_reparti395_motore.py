"""D-395 (Marco 21/12): persone OBBLIGATORIE per fascia di un reparto nel motore Colab (dati SINTETICI).

Uso (cartella desktop): python tests/test_reparti395_motore.py
Negozio di tests/audit_equita/settimana.py (6 persone, tutte abilitate a CASSA). Il programma manda il reparto come
'soft' (preferibili) con v395=True e, per fascia, obl = obbligatorie. Controlla:
  - obl=2 in tutta l'apertura: in ogni quarto d'ora almeno 2 persone assegnate alla CASSA;
  - obl=7 con 6 persone in una fascia: il calcolo non trova un orario (vincolo, non preferenza);
  - stessa fascia con 7 solo preferibili (obl=0): orario trovato (resta un obiettivo).
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
import settimana  # noqa: E402
from comune import E  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def cassa(fasce):
    return {'nome': 'CASSA', 'solo_cassa': True, 'v395': True, 'modalita_v95': 'soft', 'vincolo_min_attivo': True,
            'segue_curva_ingressi': True, 'fasce_v95': {d: copy.deepcopy(fasce.get(d, [])) for d in DAYS}, 'festivi_v95': [],
            'min': 0, 'target': 0, 'presidio_ore_attivo': False, 'presidio_ore': {}, 'ore_dal': '', 'ore_al': ''}


def run(fasce, secs=45):
    d = settimana.base()
    d['gruppi_presidio'] = [g for g in (d.get('gruppi_presidio') or []) if str(g.get('nome', '')).upper() != 'CASSA'] + [cassa(fasce)]
    d['config'].update(tempo_max_a_s=int(secs * SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    inp = copy.deepcopy(d)
    return inp, E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


ALL = {d: [{'dal': '', 'al': '', 'min': 2, 'des': 2, 'obl': 2}] for d in DAYS}
inp, out = run(ALL)
es = out.get('esito_v93') or {}
ok(es.get('importabile'), f"obbligatorie 2 in cassa: orario importabile ({es.get('codice')}, {out.get('solver_solution_mode')})")
short = []
for d in DAYS:
    rng = E._day_open_range(inp, d)
    if not rng:
        continue
    for t in range(rng[0], rng[1], 15):
        n = 0
        for r in out['turni'].get(d) or []:
            for sg in r.get('reparti_assegnati') or []:
                g = str(sg.get('gruppo') or sg.get('reparto') or '').upper()
                a, b = tm(sg.get('dal') or sg.get('da') or ''), tm(sg.get('al') or sg.get('a') or '')
                if g == 'CASSA' and a is not None and b is not None and a <= t < b:
                    n += 1
        if n < 2:
            short.append(f'{d} {t // 60:02d}:{t % 60:02d} {n}')
ok(not short, f'in ogni quarto d\'ora almeno 2 in cassa ({short[:5]})')

ONE = {'MER': [{'dal': '10:00', 'al': '11:00', 'min': 7, 'des': 7, 'obl': 7}]}
_, out7 = run(ONE, 30)
ok(not (out7.get('esito_v93') or {}).get('importabile') or out7.get('solver_solution_mode') != 'A',
   f"7 obbligatorie con 6 persone: nessun orario A ({(out7.get('esito_v93') or {}).get('codice')}, {out7.get('solver_status')})")
PREF = {'MER': [{'dal': '10:00', 'al': '11:00', 'min': 7, 'des': 7, 'obl': 0}]}
_, outp = run(PREF, 30)
ok((outp.get('esito_v93') or {}).get('importabile'), f"7 solo preferibili: orario trovato ({(outp.get('esito_v93') or {}).get('codice')})")
