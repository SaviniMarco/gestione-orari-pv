"""D-397 — tipologie di spezzato, regole di pausa e regole del part time nel motore (dati SINTETICI, 7-13/12/2026).

Eseguito dalla cartella desktop: python tests/test_turni397_motore.py
Scenario a 10 persone (genera_scenari):
1) tipologie «Spezzato corto» (6-7 h, parti 3-4 h, pausa 0,5-1,5 h, ampiezza 8 h) e «Spezzato lungo» (7-8 h, pausa 1-3 h,
   solo tempo pieno): ogni spezzato del risultato rientra in una tipologia ammessa per la persona; nessun 6,5 h con
   2,5 h di pausa; il caso del test di Marco viene scartato dal controllo indipendente;
2) part time senza tipologie ammesse: nessuno spezzato per i part time;
3) regole del part time: massimo 5 ore al giorno per i part time, tempo pieno invariato;
4) regole di pausa: oltre 6 ore il turno con pausa breve ha una pausa da 30 a 45 minuti.
"""
import copy, importlib.util, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
T = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)

CORTO = {'id': 'corto', 'nome': 'Spezzato corto', 'dur_min': 360, 'dur_max': 420, 'parte_min': 180, 'parte_max': 240,
         'pausa_min': 30, 'pausa_max': 90, 'ampiezza_max': 480, 'ft': True, 'pt': True, 'max_ft': 0, 'max_pt': 0}
LUNGO = {'id': 'lungo', 'nome': 'Spezzato lungo', 'dur_min': 420, 'dur_max': 480, 'parte_min': 210, 'parte_max': 270,
         'pausa_min': 60, 'pausa_max': 180, 'ampiezza_max': 600, 'ft': True, 'pt': False, 'max_ft': 2, 'max_pt': 0}


def base():
    d = gen.build(10)
    d['week_start'] = '2026-12-07'
    d['turni_manual_locked'] = {}; d['turni_esistenti'] = {}
    d['config'].update(tempo_max_a_s=int(40 * T), n_workers=2)
    return d


def m(t):
    return E._parse_time(t) if t else None


def shape(r):
    segs = [(m(r['e1']), m(r['u1']))] + ([(m(r['e2']), m(r['u2']))] if r.get('e2') else [])
    tot = sum(b - a for a, b in segs)
    if len(segs) < 2:
        return tot, None, [tot], tot
    return tot, segs[1][0] - segs[0][1], [b - a for a, b in segs], segs[1][1] - segs[0][0]


def fits(t, r):
    tot, gap, parts, amp = shape(r)
    return (t['dur_min'] <= tot <= t['dur_max'] and t['pausa_min'] <= gap <= t['pausa_max'] and amp <= t['ampiezza_max']
            and all(t['parte_min'] <= x <= t['parte_max'] for x in parts))


ft_h = 40
d = base()
d['config']['tipi_turno_v397'] = [CORTO, LUNGO]
d['config']['rules_v61']['vincoli']['max_spezzati_sett'] = 'hard'  # massimi a settimana come vincolo
fte = {e['nome']: float(e['fte']) for e in d['dipendenti']}
fissi = {e['nome'] for e in d['dipendenti'] if e.get('fisso')}  # turni A/B/C del direttore: non filtrati dal motore
out = E.run_scheduler(d, allow_overtime=False, solution_label='A')
assert out['turni'] and out['solver_status'] in ('OPTIMAL', 'FEASIBLE', 'PARTIAL'), (out['solver_status'], out['solver_solution_mode'])
pausa_breve = int(E._v97_pausa_breve_max(E._v63_prepare_data(copy.deepcopy(d))['config']) or 0)
spl = []
for g, rows in out['turni'].items():
    for r in rows:
        if r.get('tipo') != 'turno' or not r.get('e2'):
            continue
        tot, gap, parts, amp = shape(r)
        if pausa_breve and gap <= pausa_breve:
            continue  # turno con pausa breve, non e' uno spezzato
        ok = [t['id'] for t in (CORTO, LUNGO) if fits(t, r) and t['ft' if fte[r['nome']] >= ft_h else 'pt']]
        if r['nome'] in fissi:
            continue
        assert ok, (g, r['nome'], fte[r['nome']], tot, gap, parts, amp)
        spl.append((r['nome'], g, tot, gap, ok))
assert not [x for x in spl if x[2] == 390 and x[3] == 150]
lungo = {}
for nm, g, tot, gap, ok in spl:
    if ok == ['lungo'] and nm not in fissi:
        lungo[nm] = lungo.get(nm, 0) + 1
assert all(v <= 2 for v in lungo.values()), lungo
print(f"PASS tipologie: {len(spl)} spezzati, tutti in una tipologia ammessa ({sorted({tuple(x[4]) for x in spl})}); nessun 6,5 h con 2,5 h di pausa")

# 2) part time senza tipologie: nessuno spezzato per i part time
d2 = base()
c = copy.deepcopy(CORTO); c['pt'] = False
d2['config']['tipi_turno_v397'] = [c, LUNGO]
o2 = E.run_scheduler(d2, allow_overtime=False, solution_label='A')
assert o2['turni']
bad = [(g, r['nome']) for g, rows in o2['turni'].items() for r in rows
       if r.get('tipo') == 'turno' and r.get('e2') and fte[r['nome']] < ft_h and r['nome'] not in fissi and not (pausa_breve and shape(r)[1] <= pausa_breve)]
assert not bad, bad
print('PASS part time senza tipologie ammesse: nessuno spezzato ai part time')

# 3) regole del part time: massimo 5 ore al giorno (obbligatoria) solo per i part time
d3 = base()
d3['config']['ftpt_v397'] = {'pt': {'max_turno_min': 300, 'max_ore_giorno_mode': 'hard'}}
o3 = E.run_scheduler(d3, allow_overtime=False, solution_label='A')
assert o3['turni']
pt_rows = [r for rows in o3['turni'].values() for r in rows if r.get('tipo') == 'turno' and fte[r['nome']] < ft_h]
ft_rows = [r for rows in o3['turni'].values() for r in rows if r.get('tipo') == 'turno' and fte[r['nome']] >= ft_h]
assert pt_rows and max(float(r['ore']) for r in pt_rows) <= 5.0 + 1e-6, max(float(r['ore']) for r in pt_rows)
assert ft_rows and max(float(r['ore']) for r in ft_rows) > 5.0, 'tempo pieno invariato'
print(f"PASS regole del part time: part time al massimo {max(float(r['ore']) for r in pt_rows)} h al giorno, tempo pieno fino a {max(float(r['ore']) for r in ft_rows)} h")

# 4) regole di pausa del turno con pausa breve: oltre 6 h la pausa va da 30 a 45 minuti
d4 = base()
d4['config']['regole_pausa_v397'] = [{'oltre': 360, 'pausa_min': 30, 'pausa_max': 45, 'ft': True, 'pt': True}]
d4['config']['rules_v61']['vincoli']['regole_pausa'] = 'hard'  # D-409: di partenza e' preferibile
o4 = E.run_scheduler(d4, allow_overtime=False, solution_label='A')
assert o4['turni']
pb = int(E._v97_pausa_breve_max(E._v63_prepare_data(copy.deepcopy(d4))['config']) or 0)
short = [(g, r['nome'], shape(r)) for g, rows in o4['turni'].items() for r in rows
         if r.get('tipo') == 'turno' and r.get('e2') and r['nome'] not in fissi and pb and shape(r)[1] <= pb]
bad = [x for x in short if x[2][0] > 360 and not (30 <= x[2][1] <= 45)]
assert not bad, bad
print(f"PASS regole di pausa: {len(short)} turni con pausa breve, {sum(1 for x in short if x[2][0] > 360)} oltre 6 h, tutti con pausa 30-45 minuti")
