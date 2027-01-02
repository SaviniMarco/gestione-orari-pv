"""P1-2 (D-325, D-326): regole dei turni configurabili nel motore (dati SINTETICI, negozio di tests/audit_equita/settimana.py).

Uso (cartella desktop): python tests/test_regole325.py
1) riposo di 11 h: anche se nel file e' «off» il motore lo tratta come obbligatorio (norma di legge);
2) massimo chiusure per persona nella settimana, obbligatorio: nessuno oltre il massimo; valore personale (scheda) prevale;
3) il motore riporta i limiti usati; 0 = nessun limite.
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


def ends(r):
    vals = [tm(r.get(k) or '') for k in ('u1', 'u2')]
    vals = [v for v in vals if v is not None]
    return max(vals) if vals else None


# 1) riposo 11 h
d = settimana.base()
d['config']['rules_v61']['vincoli']['riposo_11h'] = 'off'
p = E._v63_prepare_data(d)
ok(p['config']['vincoli'].get('riposo_11h') == 'hard' and int(p['config'].get('riposo_tra_turni_min', 660)) >= 660,
   f"riposo 11 h «off» nel file -> obbligatorio nel motore ({p['config']['vincoli'].get('riposo_11h')}, {p['config'].get('riposo_tra_turni_min', 660)} min)")

# 2) massimo chiusure obbligatorio (3 a testa), FT1 con valore personale 4
d = settimana.base()
r = d['config']['rules_v61']
r['vincoli']['tipologie_settimana'] = 'hard'
r['limiti']['max_chiusure_sett'] = 3
r['limiti']['max_mattine_sett'] = 0
d['dipendenti'][4]['max_chiusure_sett'] = 4
d['config'].update(tempo_max_a_s=int(25 * SCALE), n_workers=4)
d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
out = E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')
ok(out['turni'] and out['solver_solution_mode'] != 'IMPOSSIBILE', f"orario prodotto ({out['solver_status']})")
close = d['config']['chiusura_min_gg']
cnt = {e['nome']: 0 for e in d['dipendenti']}
for g in DAYS:
    for row in out['turni'].get(g, []):
        en = ends(row)
        if row.get('nome') in cnt and en is not None and en >= close[g] - 15 and not str(row.get('causale') or '').strip():
            cnt[row['nome']] += 1
lim = {e['nome']: (4 if e['nome'] == d['dipendenti'][4]['nome'] else 3) for e in d['dipendenti']}
ok(all(cnt[n] <= lim[n] for n in cnt), f'chiusure per persona entro il massimo: {cnt}')
ty = ((out.get('ottimizzazione_v91') or {}).get('regole_applicate') or {}).get('tipologie_settimana') or {}
ok(ty.get('modalita') == 'hard' and ty['limiti'].get('FT1 SINTETICO', {}).get('chiusure') == 4 and ty['limiti'].get('LUCA SINTETICO', {}).get('chiusure') == 3
   and not any('mattine' in v for v in ty['limiti'].values()), f"motore: limiti letti (scheda persona prevale, 0 = nessun limite) {ty}")
