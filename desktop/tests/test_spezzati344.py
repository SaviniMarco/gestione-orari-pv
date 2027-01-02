"""P2-5 (D-344): spezzati lunghi solo se servono e distribuiti tra persone confrontabili. Dati SINTETICI.
Uso (cartella desktop): python tests/test_spezzati344.py
Verifica degli incentivi del motore (obiettivo gerarchico predefinito): nessun premio allo spezzato, ogni giornata
spezzata ha un piccolo costo dopo la copertura, equità settimanale e annuale degli spezzati tra confrontabili.
1) obiettivo piatto (= minimo in ogni fascia): nessuno spezzato lungo;
2) negozio sintetico con picchi: spezzati distribuiti tra i 4 confrontabili (scarto massimo 1).
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
import settimana  # noqa: E402
from comune import E, classify, DAYS  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def splits(d, out):
    c = d['config'];
    res = {e['nome']: 0 for e in d['dipendenti']}
    for g in DAYS:
        if c['chiuso_gg'].get(g):
            continue
        a = E._parse_time(c['apertura_gg'][g]); b = E._parse_time(c['chiusura_gg'][g])
        for r in (out.get('turni') or {}).get(g, []):
            k = classify(r, a, b)
            if k and k['tipo'] == 'spezzato':
                res[r['nome']] = res.get(r['nome'], 0) + 1
    return res


def run(d, s):
    d['config'].update(tempo_max_a_s=int(s * SCALE), n_workers=4)
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    return E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


# il motore non premia gli spezzati (obiettivo gerarchico predefinito)
ok(E._v91_hierarchical({}), 'obiettivo gerarchico predefinito: il premio «spezzati sui picchi» non si applica')

# 1) nessuna necessita': negozio 09-19 da lunedi' a venerdi', 1 persona per fascia (anche nel reparto), 3 persone da 30 h.
#    Bastano due turni continuati al giorno (09-15, 13-19): uno spezzato lungo nascerebbe solo da un incentivo.
def flat():
    d = settimana.base()
    c = d['config']
    for g in DAYS:
        aperto = g not in ('SAB', 'DOM')
        c['chiuso_gg'][g] = not aperto
        c['apertura_gg'][g], c['chiusura_gg'][g] = '09:00', '19:00'
        c['apertura_min_gg'][g], c['chiusura_min_gg'][g] = 540, 1140
        c['presidio_min_fasce'][g] = {f'{h:02d}:00': 1 for h in range(9, 19)} if aperto else {}
    c['chiusura_policy'] = 'riposo_tutti'
    c.update(apertura_min=540, chiusura_min=1140, chiusura='19:00', presidio_min_default=1, presidio_target_default=1)
    d['presidio_min'] = {g: dict(c['presidio_min_fasce'][g]) for g in DAYS}
    d['presidio'] = {g: dict(c['presidio_min_fasce'][g]) for g in DAYS}
    d['presidio_max'] = {}
    for gdef in d['gruppi_presidio']:
        gdef.update(target=1 if gdef['nome'] == 'VENDITA' else 0, min=0, vincolo_min_attivo=gdef['nome'] == 'VENDITA')
    d['gruppi_presidio'] = [g for g in d['gruppi_presidio'] if g['nome'] == 'VENDITA']
    d['dipendenti'] = [dict(e, gruppo_presidio='VENDITA', reparti_abilitati=['VENDITA']) for e in d['dipendenti'][1:4]]
    return d


d = flat()
out = run(d, 30)
sp = splits(d, out)
ok(out.get('turni') and sum(sp.values()) == 0, f'nessuna necessità: nessuno spezzato lungo {sp}')

# 2) negozio con picchi
d = settimana.base()
out = run(d, 60)
sp = splits(d, out)
comp = [sp[n] for n in settimana.COMP]
ok(max(comp) - min(comp) <= 1, f'picchi: spezzati tra i 4 confrontabili {dict(zip(settimana.COMP, comp))} (scarto <= 1)')
lim = E._to_int(d['config'].get('max_spezzati_lunghi_sett', 3), 3)
ok(all(v <= lim for v in sp.values()), f'nessuno oltre il massimo settimanale ({lim})')
# 3) P2-7 (D-345): compattezza calibrata. VENDITA chiede 2 persone per 11 h (22 h) con «massimo 2 persone preferite»:
#    con al massimo 8 h a testa servono 3 persone, la preferenza viene alzata e dichiarata.
cal = ((out.get('ottimizzazione_v91') or {}).get('regole_applicate') or {}).get('compattezza_calibrata_v97') or {}
x = (cal.get('VENDITA') or {}).get('LUN') or {}
ok(x.get('persone_preferite_impostate') == 2 and x.get('persone_necessarie') == 3 and x.get('ore_richieste') == 22.0,
   f'compattezza calibrata: VENDITA LUN 22 h con max 8 h a testa -> 3 persone, non 2 ({x})')
print('OK test_spezzati344')
