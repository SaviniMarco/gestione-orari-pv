"""P1-2 (D-324, BUG-324): «turno con pausa» anche nei turni generati da Colab; turni preferiti non piu' bloccanti.

Uso (cartella desktop): python tests/test_pausa324.py — dati SINTETICI.
Negozio aperto 09-15 da lunedi' a venerdi', presidio 1 persona. PAUSA SINTETICO (25 h, 5 giorni) non e' disponibile
11-12 ogni giorno: per fare le sue 5 h al giorno l'unico turno possibile e' 09-11 / 12-15 (pausa di 1 h, totale 5 h).
1) regola predefinita (turno con pausa = preferibile): Colab genera 09-11 / 12-15, nessuna violazione per il verificatore;
2) regola disattivata (comportamento precedente): il turno con pausa sotto le 6 h e' uno spezzato vietato -> ore mancanti;
3) parti obbligatorie (3 h): la parte 09-11 non e' ammessa -> ore mancanti;
4) un turno solo «preferito» che viola una regola non rende piu' impossibile la settimana (prima: IMPOSSIBILE).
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
WORK = DAYS[:5]


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def segs(r):
    out = []
    for a, b in (('e1', 'u1'), ('e2', 'u2')):
        x, y = tm(r.get(a) or ''), tm(r.get(b) or '')
        if x is not None and y is not None and y > x:
            out.append((x, y))
    return sorted(out)


def scen(mode=None):
    d = settimana.base()
    c = d['config']
    for g in DAYS:
        aperto = g in WORK
        c['chiuso_gg'][g] = not aperto
        c['apertura_gg'][g], c['chiusura_gg'][g] = '09:00', '15:00'
        c['apertura_min_gg'][g], c['chiusura_min_gg'][g] = 540, 900
        c['presidio_min_fasce'][g] = {f'{h:02d}:00': 1 for h in range(9, 15)} if aperto else {}
    c['chiusura_policy'] = 'riposo_tutti'
    c.update(apertura_min=540, chiusura_min=900, chiusura='15:00', presidio_min_default=1, apertura_min_chiavi=0, chiusura_min_chiavi=0)
    d['apertura_min_chiavi'] = d['chiusura_min_chiavi'] = 0
    d['presidio_min'] = {g: dict(c['presidio_min_fasce'][g]) for g in DAYS}
    d['presidio'] = {}; d['presidio_max'] = {}
    d['gruppi_presidio'] = []
    a, b = copy.deepcopy(d['dipendenti'][0]), copy.deepcopy(d['dipendenti'][1])
    a.update(nome='PAUSA SINTETICO', fte=25, gruppo_presidio='', reparti_abilitati=[], fasce_orarie_indisp={g: [{'dal': '11:00', 'al': '12:00'}] for g in WORK})
    b.update(nome='COPRE SINTETICO', fte=25, gruppo_presidio='', reparti_abilitati=[])
    d['dipendenti'] = [a, b]
    d['fasce_orarie_indisp'] = {'PAUSA SINTETICO': a['fasce_orarie_indisp']}
    v = c.setdefault('rules_v61', {}).setdefault('vincoli', {})
    if mode:
        v['parti_turno_con_pausa'] = mode
    c.update(tempo_max_a_s=int(20 * SCALE), n_workers=4)
    c.setdefault('solver_strategy', {})['random_seed'] = 7
    return d


def run(d):
    return E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


def pausa_rows(out):
    return {g: [segs(r) for r in (out.get('turni') or {}).get(g, []) if r.get('nome') == 'PAUSA SINTETICO' and segs(r)] for g in WORK}


# 1) regola predefinita
d = scen()
out = run(d)
rows = pausa_rows(out)
ok(all(rows[g] == [[(540, 660), (720, 900)]] for g in WORK), f'turno con pausa generato ogni giorno 09-11 / 12-15 ({out["solver_status"]}): {rows}')
m = ver.evaluate(d, out)
codes = {x['codice'] for x in m['violazioni_dettaglio'] if 'PAUSA SINTETICO' in x['dettaglio']}
ok(not (codes & {'SPEZZATO_SOTTO_6H', 'PARTE_SPEZZATO_CORTA'}), f'verificatore: nessuno spezzato vietato, nessuna parte corta ({sorted(codes)})')
hv = [x for x in (out.get('diagnostics') or {}).get('employee_audit', {}).get('hard_violations', []) if x.get('dipendente') == 'PAUSA SINTETICO']
ok(not hv, f'controllo finale del motore: nessuna violazione ({hv[:2]})')

# 2) regola disattivata: comportamento precedente
out_off = run(scen('off'))
rows_off = pausa_rows(out_off)
ok(not any(len(x) == 2 and sum(b - a for a, b in x) <= 360 for g in WORK for x in rows_off[g]), f'regola disattivata: nessun turno con pausa fino a 6 h ({rows_off})')

# 3) parti obbligatorie
out_h = run(scen('hard'))
rows_h = pausa_rows(out_h)
ok(not any(any(b - a < 180 for a, b in x) for g in WORK for x in rows_h[g] if len(x) == 2), f'parti obbligatorie: nessuna parte sotto 3 h ({rows_h})')

# 4) turno preferito non conforme: non piu' IMPOSSIBILE
d4 = settimana.base()
r = {'nome': 'MARIO SINTETICO', 'e1': '09:00', 'u1': '12:00', 'e2': '14:00', 'u2': '17:00', 'tipo': 'turno', 'turno': '', 'causale': '', 'gruppo': 'CASSA',
     'reparti_assegnati': [], 'nota_reparto': '', 'solver_mode': 'preferred', 'generated_by_solver': False}
d4['turni_esistenti']['LUN'] = [r]; d4['turni_manual_preferred']['LUN'] = [dict(r)]
d4['config'].update(tempo_max_a_s=int(15 * SCALE), n_workers=4)
out4 = run(d4)
ok(out4['solver_solution_mode'] != 'IMPOSSIBILE' and any(segs(x) for g in DAYS for x in out4['turni'].get(g, [])),
   f'turno preferito 09-12 / 14-17 (spezzato di 6 h): orario prodotto ({out4["solver_status"]}), non IMPOSSIBILE')
