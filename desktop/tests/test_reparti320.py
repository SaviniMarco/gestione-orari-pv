"""P1-3 (D-320): fascia «sempre 100%» in un reparto con copertura ridotta accettata (dati SINTETICI).

Uso (cartella desktop): python tests/test_reparti320.py
CALZATURE: minimo 3 al mattino e 5 al pomeriggio (non copribile al 100%), copertura accettata 60%,
ma la fascia del mattino (fino alle 13:00) e' segnata «sempre 100%». Verifica:
1) file per Colab: la fascia porta inderogabile=true, reparto 'soft' con quota 60%;
2) motore: la quota del 60% resta, e nella fascia «sempre 100%» il minimo e' rispettato in ogni quarto d'ora;
3) la percentuale e' calcolata senza compensare: min(persone, minimo) per fascia (verificatore indipendente).
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
src = (ROOT / 'tests' / 'test_presidi95.py').read_text(encoding='utf-8').split('# 1) file per Colab')[0]
exec(compile(src, str(ROOT / 'tests' / 'test_presidi95.py'), 'exec'))  # helper comuni: compile_with, model, F, run, calz, ver

mattino = dict(F('', '13:00', 3), ind=True)
d = compile_with(model(fasce={'FERIALI': [mattino, F('13:00', '', 5)], 'SAB': [], 'DOM': [], 'FESTIVI': 'chiuso'}, giorni={}, copertura_pct=60))
g = calz(d)
assert g['modalita_v95'] == 'soft' and g['copertura_min_pct_v96'] == 60, g
# D-395: «sempre 100%» = tutte obbligatorie (obl = minimo), il pomeriggio solo preferibili
assert g['fasce_v95']['LUN'][0].get('obl') == 3 and g['fasce_v95']['LUN'][1].get('obl') == 0 and g.get('v395') is True, g['fasce_v95']['LUN']
print('PASS file per Colab: fascia del mattino «sempre 100%» = 3 obbligatorie, reparto con quota accettata 60% sulle preferibili')

out = run(d, 40)
assert out['turni'] and out['solver_status'] in ('OPTIMAL', 'FEASIBLE'), (out['solver_status'], out['solver_solution_mode'])
det = []
ver.evaluate(d, out, dettaglio=det)
rows = {(r['giorno'], r['fascia']): r for r in det}
gran, slots, hard_min, curve, day_slots, open_ranges = E._build_slot_grid(d)
miss, need, cov = [], 0, 0
for day in ('LUN', 'MER', 'GIO', 'VEN'):
    for sl in sorted(day_slots.get(day) or []):
        hh = f'{sl // 60:02d}:{sl % 60:02d}'
        r = (rows.get((day, hh)) or {}).get('reparti', {}).get('CALZATURE')
        if not r:
            continue
        have_n, req = r[0], r[1]
        need += req; cov += min(have_n, req)
        if sl < 13 * 60 and have_n < req:
            miss.append((day, hh, have_n, req))
assert not miss, f'fascia «sempre 100%» sotto il minimo: {miss[:6]}'
assert need and cov * 100 >= 60 * need, (cov, need)
print(f'PASS motore: mattino al 100% in ogni quarto d\'ora; settimana al {round(100 * cov / need)}% del minimo senza compensazioni (accettato 60%)')
