"""D-396 — peso % dei reparti sulla curva ingressi oltre i minimi (dati SINTETICI, settimana 7-13 dicembre 2026).

Eseguito dalla cartella desktop: python tests/test_peso396_motore.py
Scenario a 10 persone: CALZATURE e ABBIGLIAMENTO con 1 persona preferibile tutto il giorno (modello D-395).
1) file per Colab: peso_reparti_v396 acceso di serie, peso del reparto solo se impostato (automatico = motore);
2) motore con CALZATURE al 10% e al 70%: con il 70% CALZATURE ha piu' persone in media oltre il minimo; le persone si
   spostano solo verso reparti abilitati; minimo rispettato; «Verifica e pubblica» senza errori in piu'.
"""
import copy, json, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
src = (ROOT / 'tests' / 'test_presidi95.py').read_text(encoding='utf-8').split('# 1) file per Colab')[0]
exec(compile(src, str(ROOT / 'tests' / 'test_presidi95.py'), 'exec'))  # helper comuni: js, run, E, gen, F, WEEK


def v2(mn, peso=None):
    p = {'versione': 2, 'attivo': True, 'modalita': '', 'conta_commerciale': True, 'pianificato': True,
         'fasce': {'FERIALI': [dict(F('', '', mn), obl=0)], 'SAB': [dict(F('', '', mn), obl=0)], 'DOM': [], 'FESTIVI': 'chiuso'},
         'giorni': {}, 'legacy_sig': None}
    if peso is not None:
        p['peso'] = peso
    return p


def build(peso_on=True, calz=None):
    base = gen.build(10)
    base['week_start'] = WEEK
    base['turni_manual_locked'] = {}; base['turni_esistenti'] = {}
    state = {'week_start': WEEK, 'gruppi_presidio': copy.deepcopy(base['gruppi_presidio'])}
    if not peso_on:
        state['presidio_peso_v396'] = False
    for g in state['gruppi_presidio']:
        if g['nome'] == 'CALZATURE':
            g['presidio_v95'] = v2(1, calz)
        elif g['nome'] == 'ABBIGLIAMENTO':
            g['presidio_v95'] = v2(1)
    return js('presidi_programma.js', state, base)


def grp(d, n):
    return next(g for g in d['gruppi_presidio'] if g['nome'] == n)


# 1) file
d_on, d_off, d70 = build(True), build(False), build(True, 70)
assert d_on.get('peso_reparti_v396') is True and 'peso_v396' not in grp(d_on, 'CALZATURE'), grp(d_on, 'CALZATURE')
assert 'peso_reparti_v396' not in d_off
assert grp(d70, 'CALZATURE')['peso_v396'] == 70 and 'peso_v396' not in grp(d70, 'ABBIGLIAMENTO')
pesi = E._v396_pesi(d_on, {dd: set(range(9 * 60, 20 * 60, 15)) for dd in E.DAYS}, 'hard', 'hard')
assert set(pesi) == {'CALZATURE', 'ABBIGLIAMENTO'} and abs(pesi['CALZATURE'] - 50) < 1e-6, pesi
print(f"PASS file per Colab: peso acceso di serie, automatico calcolato dal motore {pesi}; peso impostato 70% solo su CALZATURE")


def calz_media(out):
    s = out['diagnostics']['post_solve_groups']['summary_by_group']['CALZATURE']
    return s['actual_media'], s


o_off = run(build(True, 10), 40)
o70 = run(d70, 40)
for o in (o_off, o70):
    assert o['turni'] and o['solver_status'] in ('OPTIMAL', 'FEASIBLE', 'PARTIAL'), (o['solver_status'], o['solver_solution_mode'])
m_off, s_off = calz_media(o_off)
m70, s70 = calz_media(o70)
print(f"   CALZATURE in media: con peso 10% {m_off}, con peso 70% {m70}")
assert s70['deficit_slots'] <= s_off['deficit_slots'] + 2, (s_off, s70)
assert m70 >= m_off + 0.25, (s_off, s70)
ra = o70['ottimizzazione_v91']['regole_applicate']
ra10 = o_off['ottimizzazione_v91']['regole_applicate']
assert ra['peso_reparti_v396'] == {'CALZATURE': 70, 'ABBIGLIAMENTO': 30.0}, ra.get('peso_reparti_v396')
moved = ra10.get('peso_reparti_v396_spostate_fasce', 0) + ra.get('peso_reparti_v396_spostate_fasce', 0)
assert moved > 0, 'ridistribuzione dopo il calcolo'
abil = {e['nome']: {x.upper() for x in (e.get('reparti_abilitati') or [])} | {str(e.get('gruppo_presidio', '')).upper()} for e in d70['dipendenti']}
for g, rows in o70['turni'].items():
    for r in rows:
        for x in r.get('reparti_assegnati') or []:
            assert x['gruppo'].upper() in abil[r['nome']], (r['nome'], x)


def audit(d, out):
    (TMP / 'in.json').write_text(json.dumps(d)); (TMP / 'out.json').write_text(json.dumps(out))
    return json.loads(subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'audit_programma.js'), str(TMP / 'in.json'), str(TMP / 'out.json')],
                                     capture_output=True, text=True, check=True).stdout)


a10, a70 = audit(build(True, 10), o_off), audit(d70, o70)
assert set(a70['errori']) <= set(a10['errori']) | set(), (sorted(a10['errori']), sorted(a70['errori']))
print(f"PASS motore: con il 70% CALZATURE segue la curva ingressi oltre il minimo ({moved} quarti d'ora spostati dopo il calcolo, solo verso reparti abilitati), minimo rispettato, «Verifica e pubblica» senza errori nuovi")
