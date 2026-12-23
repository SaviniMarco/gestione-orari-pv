"""D-180 / T-180 — copertura ridotta accettata per reparto (dati SINTETICI, settimana 7-13 dicembre 2026).

Eseguito dalla cartella desktop: python tests/test_copertura180.py
Scenario a 10 persone (genera_scenari), CALZATURE con minimo obbligatorio di 5 persone per tutto l'orario feriale:
1) «Le ore bastano?» (GOPV92Feasibility.groupCoverage): ore richieste, coperte al massimo, percentuale e fasce;
2) al 100% il controllo del programma segnala la mancanza certa di CALZATURE;
3) soglia oltre il massimo raggiungibile (95%): «Copertura ridotta non raggiungibile»;
4) soglia accettata 60%: file per Colab con modalita_v95 'soft' + copertura_min_pct_v96 60; nessuna mancanza certa
   per CALZATURE; il motore v96.1 produce l'orario e garantisce ≥ 60% delle ore-persona del minimo; il verificatore
   del programma («Verifica e pubblica») non blocca per fascia ma controlla la quota della settimana;
4b) quota 80%: il motore alza la copertura fino alla quota;
5) «Verifica e pubblica» blocca se la quota non e' raggiunta (orario senza CALZATURE).
"""
import copy, json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
src = (ROOT / 'tests' / 'test_presidi95.py').read_text(encoding='utf-8').split('# 1) file per Colab')[0]
exec(compile(src, str(ROOT / 'tests' / 'test_presidi95.py'), 'exec'))  # helper comuni: compile_with, model, F, js, run, E, node, TMP


def scen(pct=None):
    m = model(fasce={'FERIALI': [F('', '', 5)], 'SAB': [], 'DOM': [], 'FESTIVI': 'chiuso'}, giorni={})
    if pct:
        m['copertura_pct'] = pct
    return compile_with(m)


def audit(d, out):
    (TMP / 'in.json').write_text(json.dumps(d)); (TMP / 'out.json').write_text(json.dumps(out))
    return json.loads(subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'audit_programma.js'), str(TMP / 'in.json'), str(TMP / 'out.json')],
                                     capture_output=True, text=True, check=True).stdout)


# 1) le ore bastano?
d = scen()
res = js('fattibilita_programma.js', d)
cz = next(r for r in res['copertura']['reparti'] if r['reparto'] == 'CALZATURE')
assert cz['ore_richieste'] > cz['ore_coperte_max'] > 0 and cz['ore_mancanti'] > 0, cz
assert 70 < cz['perc_max'] < 95 and cz['accettata_pct'] == 100 and isinstance(cz['fasce'], list), cz
assert abs(cz['ore_richieste'] - cz['ore_coperte_max'] - cz['ore_mancanti']) < 0.11
print(f"PASS le ore bastano?: CALZATURE richieste {cz['ore_richieste']} h, coperte al massimo {cz['ore_coperte_max']} h "
      f"({cz['perc_max']}%), {len(cz['fasce'])} fasce scoperte, limite: {cz['limite']}")

# 2) al 100%: mancanza certa
assert [p for p in res['livelli']['problemi'] if p.get('reparto') == 'CALZATURE'], 'mancanza certa al 100%'
print('PASS minimo pieno: il controllo prima di Colab segnala la mancanza certa di CALZATURE')

# 3) soglia oltre il massimo
d95 = scen(95)
g95 = calz(d95)
assert g95['modalita_v95'] == 'soft' and g95['copertura_min_pct_v96'] == 95, g95
p95 = js('fattibilita_programma.js', d95)['livelli']['problemi']
bad = [p for p in p95 if p['tipo'].startswith('Copertura ridotta non raggiungibile') and p.get('reparto') == 'CALZATURE']
assert bad and bad[0]['copertura_pct'] == 95, [p['tipo'] for p in p95]
print('PASS soglia 95% oltre il massimo raggiungibile: «Copertura ridotta non raggiungibile · CALZATURE»')

# 4) soglia 70%: file, controllo, motore, verificatore
d70 = scen(60)
g70 = calz(d70)
assert g70['modalita_v95'] == 'soft' and g70['copertura_min_pct_v96'] == 60
l70 = js('fattibilita_programma.js', d70)['livelli']['problemi']
assert not [p for p in l70 if p.get('reparto') == 'CALZATURE'], [p['tipo'] for p in l70 if p.get('reparto') == 'CALZATURE']
print('PASS soglia 60%: file per Colab con minimo flessibile + quota 60%, nessuna mancanza certa per CALZATURE')
out = run(d70, 40)
assert out['turni'] and out['solver_status'] in ('OPTIMAL', 'FEASIBLE'), (out['solver_status'], out['solver_solution_mode'])
assert out['solver_engine_build'] == 'v98.9'
sg = out['diagnostics']['post_solve_groups']['summary_by_group']['CALZATURE']
assert sg['actual_media'] >= 0.6 * sg['required_media'], sg
a = audit(d70, out)
assert not a['errori'].get('REPARTO_COPERTURA_RIDOTTA'), a['dettaglio']
assert not [x for x in a['dettaglio'] if 'CALZATURE' in x and '/5' in x], 'nessun blocco per fascia sotto la soglia accettata'
w = a['avvisi'].get('REPARTO_SOTTO_MINIMO_ACCETTATO', 0)
print(f"PASS motore v96.1: orario {out['solver_solution_mode']} con CALZATURE al {round(100*sg['actual_media']/sg['required_media'])}% del minimo (accettato 60%); "
      f"«Verifica e pubblica» senza blocchi per fascia, {w} avviso di copertura ridotta")

# 4b) la quota e' un vincolo del motore: con 80% (sotto il massimo 89%) l'orario sale ad almeno l'80%, oltre il 73% spontaneo
d80 = scen(80)
o80 = run(d80, 40)
s80 = o80['diagnostics']['post_solve_groups']['summary_by_group']['CALZATURE']
assert o80['turni'] and s80['actual_media'] >= 0.8 * s80['required_media'] - 1e-9, s80
print(f"PASS vincolo del motore: quota 80% -> CALZATURE al {round(100*s80['actual_media']/s80['required_media'])}% ({o80['solver_solution_mode']})")

# 5) quota non raggiunta: blocco
nat = {e['nome'] for e in d70['dipendenti'] if str(e.get('gruppo_presidio', '')).upper() == 'CALZATURE'}
empty = copy.deepcopy(out)
for g, rows in empty['turni'].items():
    empty['turni'][g] = [dict(r, reparti_assegnati=[x for x in (r.get('reparti_assegnati') or []) if str(x.get('gruppo', '')).upper() != 'CALZATURE'])
                         for r in rows if r.get('nome') not in nat]
a5 = audit(d70, empty)
assert a5['errori'].get('REPARTO_COPERTURA_RIDOTTA'), a5['errori']
print('PASS quota non raggiunta: «Verifica e pubblica» blocca con REPARTO_COPERTURA_RIDOTTA')
