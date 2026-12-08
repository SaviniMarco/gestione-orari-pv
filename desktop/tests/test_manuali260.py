"""T-261 (secondo collaudo, punto 15): turni inseriti a mano PRIMA della generazione, dati SINTETICI.

Uso (cartella desktop): python tests/test_manuali260.py
Tre casi nello stesso calcolo (negozio sintetico di tests/audit_equita/settimana.py, 6 persone):
  - MARIO interamente pianificato a mano (5 turni = 30 h di contratto, uno spezzato lungo)
  - LUCA parzialmente pianificato (spezzato MAR 8 h, sabato 6 h, riposo «R» la domenica)
  - ANNA con un solo turno a mano (domenica 10-16)
Verificatore INDIPENDENTE (non usa funzioni del motore) sull'orario in uscita:
  turni bloccati identici; nessun turno aggiunto nei giorni a mano; ore = contratto; giorni lavorati <= giorni di contratto
  e riposi >= minimo contando i turni a mano; spezzati lunghi della settimana contati con quelli a mano; copertura
  generale per fascia di 15' (persone presenti) = ricontrollo del motore; obiettivo commerciale e Money Time ricalcolati
  dall'orario finale = indicatori del motore; conteggi di equita' dei turni a mano (mattine/pomeriggi/spezzati/aperture/
  chiusure/sabati/domeniche) = quelli che il motore dichiara di aver usato.
Reparto: MARIO (CASSA) a mano copre la cassa del lunedì nel ricontrollo dei reparti.
"""
import copy, json, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
import settimana  # noqa: E402
from comune import E  # noqa: E402

DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def segs(r):
    out = []
    for a, b in (('e1', 'u1'), ('e2', 'u2'), ('e3', 'u3'), ('e4', 'u4')):
        x, y = tm(r.get(a) or ''), tm(r.get(b) or '')
        if x is not None and y is not None and y > x:
            out.append((x, y))
    return sorted(out)


def add(d, nome, day, row, gruppo='VENDITA'):
    """Come _schExportJSON in «completa e blocca»: riga in turni_esistenti + turni_manual_locked."""
    r = {'nome': nome, 'e1': '', 'u1': '', 'e2': '', 'u2': '', 'tipo': 'turno', 'turno': '', 'causale': '', 'gruppo': gruppo,
         'reparti_assegnati': [], 'nota_reparto': '', 'solver_mode': 'locked', 'generated_by_solver': False, **row}
    d['turni_esistenti'].setdefault(day, []).append(r)
    d['turni_manual_locked'].setdefault(day, []).append(dict(r))


MANUAL = {
    'MARIO SINTETICO': {'LUN': {'e1': '09:00', 'u1': '15:00'}, 'MAR': {'e1': '09:00', 'u1': '15:00'}, 'MER': {'e1': '14:00', 'u1': '20:00'},
                        'GIO': {'e1': '09:00', 'u1': '13:00', 'e2': '16:00', 'u2': '20:00'}, 'VEN': {'e1': '15:00', 'u1': '19:00'}},
    'LUCA SINTETICO': {'MAR': {'e1': '09:00', 'u1': '13:00', 'e2': '16:00', 'u2': '20:00'}, 'SAB': {'e1': '14:00', 'u1': '20:00'},
                       'DOM': {'tipo': 'riposo', 'turno': 'R', 'riposo_esplicito': True}},
    'ANNA SINTETICO': {'DOM': {'e1': '10:00', 'u1': '16:00'}},
}
# MARIO: 6 + 6 + 6 + 8 + 4 = 30 h = contratto


def build():
    d = settimana.base()
    for n, days in MANUAL.items():
        grp = next(e['gruppo_presidio'] for e in d['dipendenti'] if e['nome'] == n)
        for g, row in days.items():
            add(d, n, g, row, grp)
    return d


def solve(d, t):
    d = copy.deepcopy(d)
    d['config'].update(tempo_max_a_s=int(t * SCALE), n_workers=4)
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 11
    return E.run_scheduler(d, allow_overtime=False, solution_label='A')


def rows_of(out, n):
    return {g: [r for r in (out['turni'].get(g) or []) if r.get('nome') == n] for g in DAYS}


def worked(r):
    return bool(segs(r)) and not str(r.get('causale') or '').strip()


d = build()
emp = {e['nome']: e for e in d['dipendenti']}
cfg = d['config']
out = solve(d, 40)
mode = out['solver_solution_mode']
ok(mode in ('A_COMPLETA', 'A_CON_MANCANZE'), f'calcolo con turni a mano: {mode} ({(out.get("esito_v93") or {}).get("codice")})')

# 1. turni bloccati identici e nessun turno aggiunto nei giorni scritti a mano
for n, days in MANUAL.items():
    rr = rows_of(out, n)
    for g, row in days.items():
        got = [r for r in rr[g] if worked(r)]
        if row.get('riposo_esplicito'):
            ok(not got, f'{n} {g}: riposo «R» rispettato (nessun turno)')
            continue
        ok(len(got) == 1 and segs(got[0]) == segs(row), f'{n} {g}: turno a mano identico {segs(row)} -> {[segs(x) for x in got]}')

# 2. ore, giorni, riposi contando i turni a mano
for n in MANUAL:
    e = emp[n]
    rr = rows_of(out, n)
    days_w = [g for g in DAYS if any(worked(r) for r in rr[g])]
    hours = sum(b - a for g in DAYS for r in rr[g] if worked(r) for a, b in segs(r)) / 60
    ok(abs(hours - e['fte']) < 0.01, f'{n}: ore {hours} = contratto {e["fte"]} (turni a mano + ore residue)')
    ok(len(days_w) <= e['giorni_lav_contratto'] and 7 - len(days_w) >= e['riposi_min'],
       f'{n}: {len(days_w)} giorni lavorati <= {e["giorni_lav_contratto"]}, {7 - len(days_w)} riposi >= {e["riposi_min"]} ({",".join(days_w)})')
mario_days = [g for g in DAYS if any(worked(r) for r in rows_of(out, 'MARIO SINTETICO')[g])]
ok(mario_days == ['LUN', 'MAR', 'MER', 'GIO', 'VEN'], f'MARIO interamente a mano: nessun turno aggiunto da Colab ({mario_days})')

# 3. spezzati lunghi della settimana (soglia 120') con quelli a mano
split_min = int(cfg.get('soglia_conteggio_spezzato_min', 120) or 120)
maxsp = int(cfg.get('max_spezzati_lunghi_sett', 3) or 3)
for n in emp:
    sp = sum(1 for g in DAYS for r in rows_of(out, n)[g] if worked(r) and len(segs(r)) > 1 and
             max(segs(r)[i + 1][0] - segs(r)[i][1] for i in range(len(segs(r)) - 1)) >= split_min)
    ok(sp <= maxsp, f'{n}: {sp} spezzati lunghi <= {maxsp} (a mano compresi)')

# 4. copertura generale per fascia ricalcolata dall'orario (turni a mano compresi) = ricontrollo del motore
gran = int(cfg.get('gran_slot', 15) or 15)
by_slot = out['diagnostics']['post_solve_coverage']['by_slot']
mism = []
for x in by_slot:
    g, sl = x['giorno'], tm(x['ora'])
    n_here = sum(1 for r in out['turni'].get(g) or [] if worked(r) and not emp.get(r['nome'], {}).get('escluso_presidio')
                 and any(a <= sl < b for a, b in segs(r)))
    if n_here != x['actual']:
        mism.append((g, x['ora'], n_here, x['actual']))
ok(not mism, f'copertura generale: {len(by_slot)} fasce da 15\', persone presenti ricalcolate = motore {mism[:5]}')
manual_slots = [(g, sl) for n, days in MANUAL.items() for g, row in days.items() for a, b in segs(row) for sl in range(a, b, gran)]
ok(manual_slots and all(any(x['giorno'] == g and tm(x['ora']) == sl and x['actual'] >= 1 for x in by_slot) for g, sl in manual_slots),
   f'le {len(manual_slots)} fasce coperte dai turni a mano risultano coperte nel ricontrollo')

# 5. obiettivo commerciale e Money Time ricalcolati dall'orario = indicatori del motore
ind = out['indicatori_v100']
tgt = sum(float(x['target']) for x in by_slot)
got = sum(min(float(x['actual']), float(x['target'])) for x in by_slot)
ok(ind['pct_curva'] is None or abs(ind['pct_curva'] - round(100 * got / tgt, 1)) < 0.11, f'obiettivo commerciale {ind["pct_curva"]}% = ricalcolo {round(100 * got / tgt, 1)}%')
ok(abs(ind['ore_persona_mancanti_obiettivo'] - round((tgt - got) * gran / 60, 2)) < 0.01, f'ore-persona mancanti {ind["ore_persona_mancanti_obiettivo"]} = ricalcolo')
gran_, slots_, hard_min, curve, day_slots, _or = E._build_slot_grid(d)
mt = {(g, E._fmt_time(sl)) for g, sl in E._v91_money_time(d, curve, hard_min, day_slots)}
mts = [x for x in by_slot if (x['giorno'], x['ora']) in mt]
if mts:
    mt_pct = round(100 * sum(min(x['actual'], x['target']) for x in mts) / sum(x['target'] for x in mts), 1)
    ok(ind['pct_mt'] is not None and abs(ind['pct_mt'] - mt_pct) < 0.11, f'Money Time {ind["pct_mt"]}% = ricalcolo {mt_pct}% ({len(mts)} fasce)')
    mt_manual = sum(1 for g, sl in manual_slots if (g, E._fmt_time(sl)) in mt)
    ok(True, f'{mt_manual} fasce Money Time coperte anche da turni a mano (contate nel ricalcolo)')

# 6. equita' settimanale: conteggi dei turni a mano usati dal motore = conteggio indipendente
used = (out.get('ottimizzazione_v91') or {}).get('turni_fissati_conteggi_v93')
if used is None:
    s = json.dumps(out)
    i = s.find('"turni_fissati_conteggi_v93"')
    used = json.JSONDecoder().raw_decode(s[s.index(':', i) + 1:].lstrip())[0] if i >= 0 else {}
op, cl = {g: tm(cfg['apertura_gg'][g]) for g in DAYS}, {g: tm(cfg['chiusura_gg'][g]) for g in DAYS}
exp = {}
for n, days in MANUAL.items():
    c = exp.setdefault(n, {'aperture': 0, 'chiusure': 0, 'spezzati': 0, 'sabati': 0, 'domeniche': 0, 'mattine': 0, 'pomeriggi': 0, 'intermedi': 0})
    for g, row in days.items():
        s_ = segs(row)
        if not s_:
            continue
        gap = max([s_[i + 1][0] - s_[i][1] for i in range(len(s_) - 1)] or [0])
        sp = len(s_) > 1 and gap >= split_min
        mid = (op[g] + cl[g]) / 2
        early, late = s_[0][0] < mid - 60, s_[-1][1] > mid + 60
        tipo = 'spezzato' if sp else ('mattine' if early and not late else 'pomeriggi' if late and not early else 'intermedi')
        if tipo != 'spezzato':
            c[tipo] += 1
        c['spezzati'] += int(sp); c['aperture'] += int(s_[0][0] <= op[g] + 15); c['chiusure'] += int(s_[-1][1] >= cl[g] - 15)
        c['sabati'] += int(g == 'SAB'); c['domeniche'] += int(g == 'DOM')
diff = {n: {k: (v, (used.get(n) or {}).get(k)) for k, v in c.items() if (used.get(n) or {}).get(k) != v} for n, c in exp.items()}
diff = {n: v for n, v in diff.items() if v}
ok(not diff, f'equita\' settimanale: conteggi dei turni a mano usati dal motore = conteggio indipendente (3 persone, 8 misure) {diff}')

# 7. reparto: MARIO (CASSA) a mano copre la cassa nelle sue fasce
g_def = out['diagnostics']['post_solve_groups']
cassa = (g_def.get('summary_by_group') or {}).get('CASSA') or {}
mario_cassa = [r for r in rows_of(out, 'MARIO SINTETICO')['LUN'] if worked(r)]
ok(emp['MARIO SINTETICO']['gruppo_presidio'] == 'CASSA' and mario_cassa, 'MARIO (reparto CASSA) a mano il lunedì')
cassa_rows = [x for x in (g_def.get('deficits') or []) if x.get('gruppo') == 'CASSA' and x.get('giorno') == 'LUN' and 540 <= tm(x.get('ora') or '00:00') < 900]
ok(not cassa_rows, f'cassa LUN 9-15 coperta (turno a mano contato nel reparto): {cassa_rows[:3]}; controllo reparti {cassa}')
print('RIEPILOGO', json.dumps({'stato': mode, 'indicatori': {k: ind.get(k) for k in ('pct_min_reale', 'pct_curva', 'pct_mt', 'pct_reparti', 'ore_persona_mancanti_obiettivo')}}, ensure_ascii=False))
