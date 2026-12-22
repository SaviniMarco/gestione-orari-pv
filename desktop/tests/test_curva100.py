"""v96 (T-100, D-105/D-106) - motore: obiettivi commerciali, Money Time e indicatori verificabili (dati SINTETICI).

Fixture: tests/fixtures/curva100_ravenna_sintetico.json, file per Colab creato dal programma con lo scenario sintetico
equivalente al collaudo di Ravenna (tests/fixtures/curva100_seed.js: 33 persone fittizie, nessun budget).
1) il motore legge gli obiettivi per fascia inviati dal programma (non piu' solo il minimo) e le stesse fasce Money Time;
2) indicatori: copertura della curva «non disponibile» se l'obiettivo coincide con il minimo; pct_ccnl conta solo le
   violazioni individuali obbligatorie (prima: 100 - 10 x anche le fasce di reparto scoperte -> 0% nel collaudo);
3) calcolo breve: orario importabile, copertura dell'obiettivo e del Money Time misurate.
Eseguito dalla cartella desktop: python tests/test_curva100.py
"""
import copy, os, importlib.util, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
BASE = json.loads((ROOT / 'tests' / 'fixtures' / 'curva100_ravenna_sintetico.json').read_text(encoding='utf-8'))

# 1) obiettivi e Money Time letti dal motore
gran, slots, hard_min, curve, day_slots, open_ranges = E._build_slot_grid(BASE)
above = sum(1 for d in E.DAYS for sl in day_slots[d] if curve[d][sl] > hard_min[d][sl])
assert above > 200, above
sab = max(curve['SAB'][sl] for sl in day_slots['SAB']); lun = max(curve['LUN'][sl] for sl in day_slots['LUN'])
assert sab > lun > 3, (sab, lun)
mt = E._v91_money_time(BASE, curve, hard_min, day_slots)
exported = {(d, h) for d, hs in BASE['config']['money_time'].items() for h, on in hs.items() if on}
assert {(d, E._fmt_time((sl // 60) * 60)) for d, sl in mt} == exported
print(f'PASS motore: obiettivi per fascia letti ({above} quarti d\'ora sopra il minimo, picco SAB {sab:.0f} > LUN {lun:.0f}); Money Time = fasce del file ({len(exported)})')

# 2) indicatori: definizioni
def ind(by_slot, groups=None, viol=None, stats=None, curve_=None):
    out = {'diagnostics': {'employee_audit': {'employees': [{'nome': 'A', 'delta_vs_target': 0}], 'hard_violations': viol or []}},
           'stats': stats or {'A': {'ore_assegnate': 30}, 'B': {'ore_assegnate': 20}}}
    cov = {'by_slot': by_slot}
    hm = {d: {s: 0 for s in slots} for d in E.DAYS}; cv = curve_ or {d: {s: 0.0 for s in slots} for d in E.DAYS}
    ds = {d: set() for d in E.DAYS}
    for r in by_slot:
        sl = int(r['ora'][:2]) * 60; ds[r['giorno']].add(sl); hm[r['giorno']][sl] = r['minimo']; cv[r['giorno']][sl] = r['target']
    return E._v100_indicatori({'config': {}}, out, cov, groups or {}, hm, cv, ds)
flat = [{'giorno': 'LUN', 'ora': f'{h:02d}:00', 'actual': 3, 'minimo': 3, 'target': 3, 'gap_hard': 0} for h in range(9, 13)]
r = ind(flat, groups={'summary_by_group': {'VISUAL': {'slot_controllati': 40, 'deficit_slots': 36}, 'DIREZIONE': {'slot_controllati': 40, 'deficit_slots': 33}}})
assert r['pct_curva'] is None and 'pct_curva' in r['non_disponibili'] and 'non significativo' in r['avviso'], r
assert r['pct_ccnl'] == 100.0, r            # 69 fasce di reparto scoperte, nessuna violazione individuale
assert r['pct_reparti'] == round(100 * 11 / 80, 1), r
assert r['score'] is not None and 'pct_curva' not in r['score_su']
real = [{'giorno': 'SAB', 'ora': '16:00', 'actual': 6, 'minimo': 3, 'target': 10, 'gap_hard': 0}, {'giorno': 'SAB', 'ora': '10:00', 'actual': 8, 'minimo': 3, 'target': 4, 'gap_hard': 0}]
r = ind(real, viol=[{'tipo': 'RIPOSO_11H', 'dipendente': 'B'}])
assert r['pct_curva'] == round(100 * (6 + 4) / 14, 1), r     # l'eccedenza delle 10 non compensa la scopertura delle 16
assert r['pct_ccnl'] == 50.0, r
print('PASS indicatori: curva «non disponibile» con obiettivo = minimo; pct_ccnl solo violazioni individuali (69 fasce di reparto scoperte -> 100%, non 0%); nessuna compensazione tra fasce')

# 3) calcolo breve (dati sintetici): orario importabile e indicatori calcolati sugli obiettivi del programma
# Tempo scalato come negli altri test del motore (CI: GOPV_TEST_TIME_SCALE=2 su 2 CPU). Misurato: con 60 s su 2 CPU questo
# negozio da 33 persone e' al limite (minimi tra 0% e 91% da un'esecuzione all'altra, anche con il motore precedente);
# con 120 s 88-93%.
_SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
d = copy.deepcopy(BASE); d['config'].update(tempo_max_a_s=int(60 * _SCALE), n_workers=4)
d.pop('solver_engine_expected', None)  # fixture creata prima del protocollo T-260: la si tratta come file attuale
out = E.run_scheduler(d)
assert out['esito_v93']['importabile'], out['esito_v93']
iv = out['indicatori_v100']
assert iv['obiettivo_commerciale_significativo'] and iv['pct_curva'] is not None and iv['pct_mt'] is not None, iv
assert 'peso_giorno_v100' not in (out.get('ottimizzazione_v91') or {}).get('regole_applicate', {})  # opzione spenta (D-106)
assert out['solver_engine_build'] == 'v98.8'
# BUG-351: mai piu' thread CP-SAT delle CPU disponibili (CircleCI 2 CPU con n_workers=4: minimi 0%, primo orario completo
# mai trovato in 120 s; con 2 thread trovato in ~45 s)
th = out['thread_cpu_v97']
assert th['richiesti'] == 4 and 1 <= th['usati'] <= th['cpu_disponibili'] and th['usati'] == min(4, th['cpu_disponibili']), th
# Guardia prestazioni (collaudo 340): con il turno con pausa generalizzato i minimi erano scesi allo 0% in 60 s
assert iv['pct_min_reale'] is not None and iv['pct_min_reale'] >= 50, (iv['pct_min_reale'], th, out['esito_v93'].get('codice'), out['esito_v93'].get('primo_orario_completo_s'))
print(f"PASS calcolo {int(60 * _SCALE)} s, thread {th['usati']}/{th['richiesti']} su {th['cpu_disponibili']} CPU: {out['esito_v93']['codice']}, copertura obiettivo {iv['pct_curva']}%, Money Time {iv['pct_mt']}%, minimi {iv['pct_min_reale']}%")
