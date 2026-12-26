#!/usr/bin/env python3
"""D-424/D-426 (99.2.0), senza calcolo completo.
1) meno cambi di reparto: stessi turni, stesse ore, copertura obbligatoria mai peggiore, massimo rispettato;
2) «obbligatoria» = mai oltre il massimo; «preferibile» = oltre solo per una fascia obbligatoria;
3) attivita' ferme e non contate; giorni bloccati intatti; abilitazioni rispettate;
4) nuova partenza: se la ripartenza non trova niente si riprova da zero con un'altra sequenza."""
import copy, importlib.util, os, random, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sp = importlib.util.spec_from_file_location('m', os.path.join(ROOT, 'solver', 'presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'))
E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)

def gruppo(n, obl, cassa=False):
    return {'nome': n, 'solo_cassa': cassa, 'v395': True, 'modalita_v95': 'soft', 'fasce_v95': {d: [{'dal': '', 'al': '', 'min': obl, 'des': obl, 'obl': obl}] for d in E.DAYS}}
def persona(n, rep, *altri):
    return {'nome': n, 'gruppo_presidio': rep, 'gruppi_abilitati': [rep, *altri], 'reparti_abilitati': [rep, *altri], 'fte': 40}
DATA = {'config': {'apertura_min': 540, 'chiusura_min': 1140}, 'gruppi_presidio': [gruppo('CASSA', 1, True), gruppo('UOMO', 1), gruppo('DONNA', 1)], 'attivita_v100': [{'gruppo': 'ATT:1', 'id': 'a1'}]}
P = [persona('ANNA', 'CASSA', 'UOMO', 'DONNA'), persona('BRUNO', 'UOMO', 'CASSA', 'DONNA'), persona('CARLA', 'DONNA', 'CASSA', 'UOMO'), persona('DINO', 'UOMO'), persona('ELSA', 'DONNA', 'UOMO')]
assert E._eligible_for_group(P[0], DATA['gruppi_presidio'][1]) and not E._eligible_for_group(P[3], DATA['gruppi_presidio'][2]), 'abilitazioni lette dal motore'
MODI = {'cambi': 'soft', 'cassa': 'hard', 'reparti': 'hard', 'target': 'soft'}

def soluzione(seed=3):
    """Turni fissi, reparto cambiato a caso ogni mezz'ora."""
    R = random.Random(seed); sol = {'active': {}, 'group_assignments': {}}
    for i, e in enumerate(P):
        a, b = ((540, 900), (780, 1140), (540, 900), (780, 1140), (660, 1020))[i]
        sl = list(range(a, b, 15)); sol['active'][e['nome']] = {'LUN': sl}; gm = {}
        for k in range(0, len(sl), 2):
            gm.setdefault(R.choice([g['nome'] for g in DATA['gruppi_presidio'] if E._eligible_for_group(e, g)]), []).extend(sl[k:k + 2])
        sol['group_assignments'][e['nome']] = {'LUN': gm}
    return sol
def reparto(sol, e, sl):
    return next((g for g, v in sol['group_assignments'][e['nome']]['LUN'].items() if sl in v), e['gruppo_presidio'])
def scoperte(sol):
    return sum(1 for g in ('CASSA', 'UOMO', 'DONNA') for sl in range(540, 1140, 15) if not any(sl in sol['active'][e['nome']]['LUN'] and reparto(sol, e, sl) == g for e in P))
def cambi(sol, e):
    return E._v424_changes(None if reparto(sol, e, sl).startswith('ATT:') else reparto(sol, e, sl) for sl in sol['active'][e['nome']]['LUN'])
def riduci(sol, mode='soft', limit=1, blocked=None):
    s = copy.deepcopy(sol)
    r = E._v424_fewer_changes(s, DATA, P, {**MODI, 'cambi': mode}, limit, {}, {}, blocked or {}, set(), 15)
    assert s['active'] == sol['active'], 'turni e ore invariati'
    for e in P:
        for g, v in s['group_assignments'][e['nome']]['LUN'].items():
            assert g.startswith('ATT:') or E._eligible_for_group(e, next(x for x in DATA['gruppi_presidio'] if x['nome'] == g)), (e['nome'], g)
        tutti = [x for v in s['group_assignments'][e['nome']]['LUN'].values() for x in v]
        assert len(tutti) == len(set(tutti)), 'un solo reparto per fascia'
    assert r['cambi_dopo'] == sum(cambi(s, e) for e in P if e['nome'] not in (blocked or {})), r
    return s, r

for seed in range(6):
    base = soluzione(seed); s, r = riduci(base)
    assert r['cambi_prima'] == sum(cambi(base, e) for e in P) > 5, r
    assert scoperte(s) <= scoperte(base) and r['cambi_dopo'] < r['cambi_prima'] / 3, (seed, scoperte(base), scoperte(s), r)
    s0, r0 = riduci(base, 'hard', 0); assert r0['massimo_dopo'] == 0, r0
    s1, r1 = riduci(base, 'hard', 1); assert r1['massimo_dopo'] <= 1 and scoperte(s1) <= scoperte(s0), (r1, scoperte(s1), scoperte(s0))
print('PASS cambi di reparto ridotti, turni e ore invariati, copertura mai peggiore, massimo «obbligatorio» sempre rispettato')

base = soluzione(1); gm = base['group_assignments']['ANNA']['LUN'] = {'CASSA': [x for x in range(540, 900, 15) if not 660 <= x < 720], 'ATT:1': list(range(660, 720, 15))}
s, r = riduci(base); assert s['group_assignments']['ANNA']['LUN']['ATT:1'] == gm['ATT:1'], 'attivita\' ferma'
assert cambi(base, P[0]) == 0, 'il ritorno dall\'attivita\' allo stesso reparto non e\' un cambio'
s, r = riduci(base, blocked={'BRUNO': {'LUN'}}); assert s['group_assignments']['BRUNO'] == base['group_assignments']['BRUNO'], 'giorno bloccato intatto'
print('PASS attivita\' ferme e non contate, giorni bloccati intatti')

# --- nuova partenza (D-426): motore finto, tempi veri
chiamate = []
def finto(prep, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    c = prep['config']; warm = bool(prep.get('_v91_warm_start')); seed = (c.get('solver_strategy') or {}).get('random_seed')
    chiamate.append((solution_label, warm, seed)); turni = {d: [] for d in E.DAYS}
    if 'MANCANZE' in solution_label:
        turni['LUN'] = [{'nome': 'ANNA', 'e1': '09:00', 'u1': '17:00'}] * ORE; return {'solver_status': 'FEASIBLE', 'turni': turni, 'stats': {}, 'diagnostics': {}}
    ok = seed == 7 + ARRIVA
    return {'solver_status': 'FEASIBLE' if ok else 'UNKNOWN', 'turni': turni if ok else {}, 'stats': {}, 'diagnostics': {}}
vero = {k: getattr(E, k) for k in ('_run_scheduler_v63_base', '_v79_real_coverage', '_v72_decorate', '_v91_attach_attempt', '_v91_primo_completo')}
E._run_scheduler_v63_base = finto; E._v79_real_coverage = lambda *a, **k: None; E._v91_primo_completo = lambda *a, **k: None
E._v72_decorate = lambda p, o, **k: o; E._v91_attach_attempt = lambda *a, **k: None
core = E._run_scheduler_v91_core
d = {'week_start': '2026-12-14', 'dipendenti': [persona('ANNA', 'CASSA')], 'gruppi_presidio': [], 'config': {'tempo_max_a_s': 600, 'solver_strategy': {'random_seed': 7}}}
for ORE, ARRIVA, attesi in ((4, 101, [True, False]), (1, 101, [False]), (1, 202, [False, False])):
    chiamate.clear(); out = core(copy.deepcopy(d)); rip = [w for l, w, _s in chiamate[2:]]
    assert rip == attesi and out['solver_status'] == 'FEASIBLE' and 'da zero' in out['diagnostics']['percorso_v91'], (chiamate, out)
ORE, ARRIVA = 4, 999
chiamate.clear(); out = core(copy.deepcopy(d)); assert len(chiamate) == 4 and out['turni']['LUN'], 'senza riuscita resta l\'orario con mancanze'
print('PASS nuova partenza: dopo una ripartenza a vuoto si riprova da zero; da un orario quasi vuoto non si riparte')
