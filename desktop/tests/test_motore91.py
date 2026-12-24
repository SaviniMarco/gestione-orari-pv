"""Fase 8 — test del motore Colab v91 su dati SINTETICI (tests/bench/genera_scenari.py).

Eseguito dalla cartella desktop: python tests/test_motore91.py
Controlla: diagnostica di capacita', soluzione con mancanze A e B, sicurezza assenze (valutatore indipendente),
fasce di reparto non troncate (BUG-014), Money Time, limite ore cassa generale, controllo del programma sull'output.
"""
import copy, importlib.util, json, pathlib, shutil, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
import bench_motore as bench  # noqa: E402

p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)


def short(data, t=20):
    d = copy.deepcopy(data)
    d['config'].update(tempo_max_a_s=t, tempo_max_b_s=t, n_workers=2)
    return d


# 1) Diagnostica: cassa con ore abilitate insufficienti -> motivo chiaro, A con mancanze, nessuna violazione delle assenze.
cassa = gen.build(7, 'cassa_insufficiente')
out = e.run_scheduler(short(cassa), allow_overtime=False, solution_label='A')
assert out['solver_engine_build'] == 'v99.1'  # v96.1 copertura ridotta (D-180); v96 curva (D-106); prima v95.0 (fase 12), prima v94.0 (fase 11), v93.0 (D-49), v91.1_PILOTA
assert out['solver_engine_version'] == 'v80_COPERTURA_REPARTI'  # protocollo con il programma invariato
assert out['solver_solution_mode'] in ('A_CON_MANCANZE', 'A_CON_MANCANZE_EMERGENZA'), out['solver_solution_mode']
reasons = out['diagnostics']['tentativo_completo_v91']['motivi']
assert any('CASSA' in r and 'ore' in r for r in reasons), reasons
m = bench.evaluate(cassa, out)
assert m['violazioni'] == 0, m['violazioni_dettaglio'][:5]
print('PASS cassa insufficiente: motivo esplicito, A con mancanze, 0 violazioni (assenze, riposi, turni)')

# 2) Turno bloccato incoerente col contratto: motivo per dipendente, anche nella B (B con mancanze, mai senza orario).
blocco = gen.build(10, 'blocco_incoerente')
out = e.run_scheduler(short(blocco), allow_overtime=False, solution_label='A')
reasons = out['diagnostics']['tentativo_completo_v91']['motivi']
assert any('servono' in r and 'al massimo' in r for r in reasons), reasons
assert bench.evaluate(blocco, out)['violazioni'] == 0
outb = e.run_scheduler(short(blocco), allow_overtime=True, overtime_max_h=2, solution_label='B_STRAORDINARIO_EQUO')
assert outb.get('turni'), 'B senza orario'
assert outb['solver_solution_mode'] == 'B_CON_MANCANZE', outb['solver_solution_mode']
assert all(v <= 2.0 + 1e-6 for v in (outb.get('straordinario_per_dipendente_h') or {}).values())
mb = bench.evaluate(blocco, outb)
assert mb['violazioni'] == 0, mb['violazioni_dettaglio'][:5]
print('PASS turno bloccato incoerente: motivo per dipendente; B con mancanze entro il tetto straordinario, 0 violazioni')

# 3) Caso fattibile: soluzione completa, livelli dell'ottimizzazione riportati, controllo del programma senza errori.
ok = gen.build(10)
out = e.run_scheduler(short(ok, 40), allow_overtime=False, solution_label='A')
assert out['solver_status'] in ('OPTIMAL', 'FEASIBLE'), out['solver_status']
report = out['ottimizzazione_v91']
assert report['modalita'] == 'gerarchico' and [z['livello'] for z in report['livelli']] == ['obblighi', 'fabbisogno', 'spezzati', 'qualita'], report  # D-417: spezzati
m = bench.evaluate(ok, out)
assert m['violazioni'] == 0 and m['copertura_minima_pct'] == 100.0, m
tmp = pathlib.Path(ROOT / 'tests' / 'results' / 'motore91_tmp'); tmp.mkdir(parents=True, exist_ok=True)
(tmp / 'in.json').write_text(json.dumps(ok)); (tmp / 'out.json').write_text(json.dumps(out, default=str))
node = shutil.which('node')
if node:
    r = subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'audit_programma.js'), str(tmp / 'in.json'), str(tmp / 'out.json')],
                       capture_output=True, text=True, check=True)
    res = json.loads(r.stdout)
    assert not res['errori'], res
    print('PASS caso fattibile: completo, 0 violazioni, controllo del programma (week-audit83) senza errori')
else:
    print('SKIP controllo del programma: node non disponibile')
shutil.rmtree(tmp, ignore_errors=True)

# 4) BUG-014: le fasce di reparto non vengono troncate a due.
sr = {'solution': {'group_assignments': {'X': {'LUN': {'CASSA': {540, 555, 660, 675, 780, 795}, 'VENDITA': {570, 585}}}}}}
rng = e._group_assignment_ranges(sr, 'X', 'LUN', 15)
assert [(r['gruppo'], r['da'], r['a']) for r in rng] == [
    ('CASSA', '09:00', '09:30'), ('VENDITA', '09:30', '10:00'), ('CASSA', '11:00', '11:30'), ('CASSA', '13:00', '13:30')], rng
print('PASS BUG-014: tre rientri in cassa nella stessa giornata restano tre fasce')

# 5) Money Time: dal programma se presente, altrimenti >=80% del picco del giorno sopra il minimo.
curve = {d: {sl: 0 for sl in range(540, 600, 15)} for d in e.DAYS}
curve['LUN'].update({540: 1, 555: 1, 570: 5, 585: 5})
hard = {d: {sl: 1 for sl in range(540, 600, 15)} for d in e.DAYS}
ds = {d: set(range(540, 600, 15)) for d in e.DAYS}
assert e._v91_money_time({'config': {}}, curve, hard, ds) == {('LUN', 570), ('LUN', 585)}
assert e._v91_money_time({'config': {'money_time': {'MAR': {'09:00': True}}}}, curve, hard, ds) == {('MAR', sl) for sl in range(540, 600, 15)}
print('PASS Money Time: dal programma o ricalcolato con la stessa regola della Produttivita')

# 6) Limite ore cassa: individuale, altrimenti quello generale della pagina Regole (0 = nessun limite).
cfg = {'config': {'rules_v61': {'limiti': {'max_ore_cassa_sett_default': 12}}}}
assert e._v91_cash_cap_h({'ore_cassa_max_sett': 6}, cfg) == 6
assert e._v91_cash_cap_h({}, cfg) == 12
assert e._v91_cash_cap_h({}, {'config': {}}) == 0
print('PASS limite ore cassa: individuale prevale, poi limite generale, 0 = nessun limite')

# 7) Modalita' storica a somma pesata ancora disponibile (reversibilita').
legacy = short(ok, 20); legacy['config']['solver_strategy'] = {'obiettivo': 'pesato'}
out = e.run_scheduler(legacy)
assert out['solver_status'] in ('OPTIMAL', 'FEASIBLE') and out['ottimizzazione_v91']['modalita'] == 'pesato'
print('PASS modalita pesata (motore precedente) selezionabile con solver_strategy.obiettivo')
