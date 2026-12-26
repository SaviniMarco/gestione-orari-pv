"""Fase 9 — controllo fattibilita' del programma prima di Colab (app/feasibility92.js), dati SINTETICI.

Eseguito dalla cartella desktop: python tests/test_fattibilita92.py
1) nessun falso allarme: i 5 scenari del benchmark (7/10/15/25/40 persone, orario completo trovato dal motore) -> 0 problemi;
2) cassa insufficiente: stessi numeri del motore (68 h richieste, 62 h possibili);
3) turni bloccati incoerenti: stessi numeri del motore (32,5 h da pianificare, 32 h possibili);
4) minimo 3 persone sempre in un reparto con 2 abilitate: fasce impossibili con nomi e motivo; il motore non trova
   l'orario completo;
5) ore condivise tra reparti: la persona di Calzature che copre anche il Tessile non viene contata due volte
   (40 h -> 14 h servono in Calzature -> al Tessile ne restano 18 su 20); il motore non trova l'orario completo;
   con richiesta Tessile ridotta il controllo non segnala nulla sul Tessile;
6) ore nette per persona identiche al motore (_diag_employee_theoretical) anche con ferie, malattia, chiusura,
   formazione fuori PV e turno bloccato.
"""
import copy, importlib.util, json, pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402

p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
node = shutil.which('node')
if not node:
    print('SKIP controllo fattibilita: node non disponibile'); sys.exit(0)
DAYS = e.DAYS
TMP = pathlib.Path(tempfile.mkdtemp(prefix='gopv-fatt92-'))


def check(data):
    f = TMP / 'in.json'; f.write_text(json.dumps(data))
    r = subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'fattibilita_programma.js'), str(f)], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def engine(data, t=10):
    d = copy.deepcopy(data); d['config'].update(tempo_max_a_s=t, n_workers=2)
    out = e.run_scheduler(d, allow_overtime=False, solution_label='A')
    return out, ' | '.join(((out.get('diagnostics') or {}).get('tentativo_completo_v91') or {}).get('motivi') or [])


def grid(days, h0, h1, n=1):
    return {d: {f'{h:02d}:00': n for h in range(h0, h1)} for d in days}


def add_tessile(d, grid_, enabled):
    d['gruppi_presidio'].append({'nome': 'TESSILE', 'min': 0, 'target': 1, 'solo_cassa': False, 'ore_dal': '', 'ore_al': '',
                                 'escludi': False, 'vincolo_min_attivo': True, 'presidio_ore_attivo': True, 'presidio_ore': grid_,
                                 'segue_curva_ingressi': True, 'consenti_fallback_reparti': True})
    for x in d['dipendenti']:
        if x['nome'] in enabled:
            x['reparti_abilitati'] = sorted(set(x['reparti_abilitati']) | {'TESSILE'})
    return d


def show(res):
    return '\n'.join(f"  {p['tipo']} | {p['dove']} | {p['perche']}" for p in res['analisi']['problemi'][:6])


# 1) nessun falso allarme
for n in (7, 10, 15, 25, 40):
    res = check(gen.build(n))
    assert res['analisi']['ok'] and not res['analisi']['problemi'], f'org{n}: attesi 0 problemi (il motore trova l\'orario completo), trovati:\n{show(res)}'
print('PASS nessun falso allarme sui 5 scenari fattibili (7/10/15/25/40 persone)')

# 2) cassa insufficiente: stessi numeri del motore
data = gen.build(7, 'cassa_insufficiente')
res = check(data); probs = res['analisi']['problemi']
cash = [p for p in probs if 'CASSA' in p['tipo']]
assert cash and '68 h' in cash[0]['perche'] and 'restano 62 h' in cash[0]['perche'], f'attesi 68 h richieste / 62 h possibili:\n{show(res)}'
assert 'Abilitato alla cassa' in cash[0]['dove_correggere'], cash[0]
_, why = engine(data)
assert '68' in why and '62' in why, f'il motore dovrebbe dare gli stessi numeri: {why}'
print(f"PASS cassa insufficiente: programma «{cash[0]['perche'][:70]}...» = motore «{why[:70]}...»")

# 3) turni bloccati incoerenti
data = gen.build(10, 'blocco_incoerente')
res = check(data); probs = res['analisi']['problemi']
hrs = [p for p in probs if p['tipo'] == 'Ore di contratto non pianificabili']
assert hrs and '32:30 h' in hrs[0]['perche'] and '32 h' in hrs[0]['perche'] and 'Pianificazione turni' in hrs[0]['dove_correggere'], show(res)
_, why = engine(data)
assert '32.5' in why and '32.0' in why, why
print(f"PASS turni bloccati incoerenti: {hrs[0]['dove']}: {hrs[0]['perche'][:80]}... (motore: stessi numeri)")

# 4) minimo 3 sempre, 2 persone abilitate
base = gen.build(10); N = [x['nome'] for x in base['dipendenti']]
a = add_tessile(copy.deepcopy(base), grid(DAYS, 9, 20, 3), [N[8], N[6]])
res = check(a); probs = res['analisi']['problemi']
tes = [p for p in probs if p['tipo'] == 'Minimo TESSILE impossibile']
assert tes and all('abilitate al reparto: 2' in p['perche'] and p['minimo'] == 3 for p in tes), show(res)
assert all(p['giorno'] and p['dal'] and p['al'] and p['reparto'] == 'TESSILE' for p in tes), tes[0]
assert any('«Assegna copertura per questa fascia»' in p['dove_correggere'] for p in tes)
out, _ = engine(a)
assert out['solver_solution_mode'] != 'A_COMPLETA', 'il motore ha trovato un orario completo: il controllo sarebbe un falso allarme'
print(f"PASS minimo 3 con 2 abilitate: {len(tes)} fasce impossibili, es. «{tes[0]['dove']}: {tes[0]['perche'][:70]}...»; motore {out['solver_solution_mode']}")

# 5) ore condivise tra reparti
b = copy.deepcopy(base)
for x in b['dipendenti']:
    if x['nome'] not in (N[8], N[6]):
        x['reparti_abilitati'] = [r for r in x['reparti_abilitati'] if r != 'CALZATURE']
        if x['gruppo_presidio'] == 'CALZATURE':
            x['gruppo_presidio'] = 'ABBIGLIAMENTO'; x['reparti_abilitati'] = sorted(set(x['reparti_abilitati']) | {'ABBIGLIAMENTO'})
for gp in b['gruppi_presidio']:
    if gp['nome'] == 'CALZATURE':
        gp.update(vincolo_min_attivo=True, presidio_ore_attivo=True, presidio_ore=grid(['LUN', 'MAR', 'MER'], 10, 20, 1))
b_ok = add_tessile(copy.deepcopy(b), grid(['SAB'], 10, 16, 1), [N[8]])
b = add_tessile(b, grid(['GIO', 'VEN', 'SAB'], 10, 20, 1), [N[8]])
res = check(b); probs = res['analisi']['problemi']
wk = [p for p in probs if p['tipo'] == 'Ore della settimana insufficienti · TESSILE']
assert wk, f'atteso il controllo settimanale sul TESSILE:\n{show(res)}'
assert 'richiedono 20 h' in wk[0]['perche'] and 'restano 18 h' in wk[0]['perche'] and 'di cui 14 h in CALZATURE' in wk[0]['perche'], wk[0]['perche']
out, _ = engine(b)
assert out['solver_solution_mode'] != 'A_COMPLETA', 'il motore ha trovato un orario completo: il controllo sarebbe un falso allarme'
res_ok = check(b_ok)
assert not [p for p in res_ok['analisi']['problemi'] if 'TESSILE' in p['tipo']], show(res_ok)
print(f"PASS ore condivise: {wk[0]['perche'][wk[0]['perche'].index('Persone'):][:110]} -> TESSILE 18 h su 20; con 6 h richieste nessun problema")

# 6) ore nette identiche al motore
v = gen.build(10)
v['config'].setdefault('chiuso_gg', {})['DOM'] = True
x0, x1, x2, x3 = v['dipendenti'][0], v['dipendenti'][1], v['dipendenti'][2], v['dipendenti'][3]
x0['dettaglio_indisponibilita'] = [{'giorno': 'MAR', 'motivo': 'FERIE'}]; x0['indisponibile_settimana'] = ['MAR']
x1['dettaglio_indisponibilita'] = [{'giorno': 'LUN', 'motivo': 'MALATTIA'}]; x1['indisponibile_settimana'] = ['LUN']
x2['ore_lavorate_fuori_pv'] = {'MER': 4}
x3['chiusura_come_riposo'] = False
v.setdefault('turni_manual_locked', {})['VEN'] = [{'nome': v['dipendenti'][4]['nome'], 'e1': '10:00', 'u1': '16:00'}]
res = check(v)
prep = e._v63_prepare_data(copy.deepcopy(v))
for emp in prep['dipendenti']:
    ref = float(e._diag_employee_theoretical(prep, emp).get('effective_hours_target') or 0)
    got = res['ore_nette'][emp['nome']]
    assert abs(ref - got) < 0.02, f"{emp['nome']}: ore nette programma {got} contro motore {ref}"
print('PASS ore nette per persona identiche al motore (ferie, malattia, chiusura, formazione fuori PV, turno bloccato)')
shutil.rmtree(TMP, ignore_errors=True)
