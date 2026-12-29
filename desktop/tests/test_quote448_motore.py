"""D-449 (Marco 29/12): minimo e «vorrei» per fascia con regola fissa o percentuale, nel motore Colab (dati SINTETICI).

Uso (cartella desktop): python tests/test_quote448_motore.py
Negozio di tests/audit_equita/settimana.py. La percentuale vale sulle ore-persona della fascia nella settimana:
  - minimo 3 in cassa «può scendere all'80%»: nella settimana almeno l'80% delle ore chieste è coperto;
  - «vorrei» 3 all'80% con minimo 1: idem sul vorrei, e il minimo fisso resta sempre;
  - quota impossibile (minimo 7 al 90% con 6 persone): nessun orario A, come per una regola fissa.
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


def run(fasce, secs=45, prepara=None):
    d = settimana.base()
    d['gruppi_presidio'] = [g for g in (d.get('gruppi_presidio') or []) if str(g.get('nome', '')).upper() != 'CASSA'] + [cassa(fasce)]
    d['config'].update(tempo_max_a_s=int(secs * SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    if prepara:
        prepara(d)
    inp = copy.deepcopy(d)
    return inp, E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


# stessi casi di tests/test_fasce449.js: il programma mostra la divisione che il motore usa
gruppi = [{'nome': nm, 'fasce_v95': {'SAB': [{'dal': '', 'al': '', 'min': mn, 'des': des}]}, 'segue_curva_ingressi': True, 'vincolo_min_attivo': True}
          for nm, mn, des in (('CASSA', 2, 4), ('SOPPALCO', 1, 4), ('UOMO', 1, 1), ('SCARPE', 1, 3), ('DONNA', 1, 1))]
for tot, atteso in ((6, [2, 1, 1, 1, 1]), (14, [3, 3, 2, 3, 3]), (30, [4, 8, 6, 6, 6])):
    r = E._v448_obiettivi({'gruppi_presidio': gruppi}, tot, 'SAB', 600, {'SAB': (540, 1200)}, {'SOPPALCO': 1, 'UOMO': 1, 'SCARPE': 1, 'DONNA': 1})
    ok([r[g['nome']] for g in gruppi] == atteso, f'{tot} persone divise tra i reparti: {r}')


def coperte(inp, out, cap, dal=None, al=None):
    """Ore-persona coperte (contate fino a cap) e chieste, e minimo di persone visto."""
    fatte = chieste = 0
    basso = 99
    for d in DAYS:
        rng = E._day_open_range(inp, d)
        if not rng:
            continue
        for t in range(max(rng[0], tm(dal) or 0), min(rng[1], tm(al) or 1440), 15):
            n = 0
            for r in out['turni'].get(d) or []:
                for sg in r.get('reparti_assegnati') or []:
                    g = str(sg.get('gruppo') or sg.get('reparto') or '').upper()
                    a, b = tm(sg.get('dal') or sg.get('da') or ''), tm(sg.get('al') or sg.get('a') or '')
                    if g == 'CASSA' and a is not None and b is not None and a <= t < b:
                        n += 1
            fatte += min(cap, n); chieste += cap; basso = min(basso, n)
    return fatte, chieste, basso


def fascia(**k):
    return {d: [{'dal': '10:00', 'al': '13:00', 'k': 'FERIALI#1', **k}] for d in DAYS}


inp, out = run(fascia(min=3, des=3, obl=0, pct_min=80))
f, c, _ = coperte(inp, out, 3, '10:00', '13:00')
ok((out.get('esito_v93') or {}).get('importabile') and f >= 0.8 * c, f'minimo 3 all\'80%: coperto {100 * f / c:.0f}% delle ore della fascia')
def cerca(o, k):
    if isinstance(o, dict):
        return o[k] if k in o else next((x for x in (cerca(v, k) for v in o.values()) if x), None)
    return next((x for x in (cerca(v, k) for v in o) if x), None) if isinstance(o, list) else None


voci = cerca(out, 'quote_fasce_v448') or []
ok(any(v['reparto'] == 'CASSA' and v['cosa'] == 'minimo' and v['quota'] == 80 for v in voci), f'quota dichiarata nel risultato: {voci[:1]}')

inp, out = run(fascia(min=1, des=3, obl=1, pct_des=80))
f, c, basso = coperte(inp, out, 3, '10:00', '13:00')
ok((out.get('esito_v93') or {}).get('importabile') and f >= 0.8 * c and basso >= 1,
   f'vorrei 3 all\'80% con minimo fisso 1: coperto {100 * f / c:.0f}%, mai sotto {basso}')

_, out = run({'MER': [{'dal': '10:00', 'al': '11:00', 'k': 'MER#1', 'min': 7, 'des': 7, 'obl': 0, 'pct_min': 90}]}, 30)
ok(not (out.get('esito_v93') or {}).get('importabile') or out.get('solver_solution_mode') != 'A',
   f"minimo 7 al 90% con 6 persone: nessun orario A ({(out.get('esito_v93') or {}).get('codice')})")


# minimo «se possibile» di un reparto fuori dalla vendita: non toglie persone alla curva (prima lo faceva)
def deposito(nuovo):
    def f(d):
        d['vorrei_v448'] = nuovo
        g = cassa({x: [{'dal': '', 'al': '', 'min': 3, 'des': 3, 'obl': 0}] for x in DAYS})
        g.update(nome='DEPOSITO', solo_cassa=False, segue_curva_ingressi=False)
        d['gruppi_presidio'].append(g)
        for e in d['dipendenti']:
            e['reparti_abilitati'] = list(e.get('reparti_abilitati') or []) + ['DEPOSITO']
    return f


manca = {}
for nuovo in (False, True):
    _, out = run({}, 30, deposito(nuovo))
    ok((out.get('esito_v93') or {}).get('importabile'), 'reparto fuori vendita «se possibile»: orario trovato')
    manca[nuovo] = (out.get('indicatori_v100') or {}).get('ore_persona_mancanti_obiettivo')
ok(manca[True] < manca[False], f'ore mancanti alla curva: {manca[False]} prima, {manca[True]} adesso')
