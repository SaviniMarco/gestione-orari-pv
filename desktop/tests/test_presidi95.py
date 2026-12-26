"""Fase 12 — presidi per reparto a fasce: dal pannello del programma al motore Colab (dati SINTETICI).

Eseguito dalla cartella desktop: python tests/test_presidi95.py
Scenario a 10 persone, settimana 7-13 dicembre 2026 (martedi' 8 = Immacolata, festivo). CALZATURE configurato con
il nuovo modello (presidio_v95), compilato dalla stessa funzione dell'esportazione reale (presidi95.js):
1) file per Colab: fasce di ogni data (feriali, venerdi' proprio, sabato, festivo senza fasce), quarto d'ora;
2) motore: minimo per fascia rispettato al quarto d'ora (10:00-13:30), venerdi' 16-19, sabato con desiderato 3
   (obiettivo reparto obbligatorio in questo caso) e nessuna richiesta il martedi' festivo; verificatore
   indipendente e «Verifica e pubblica» senza violazioni;
3) obbligatoria per singolo reparto: minimo impossibile -> controllo del programma e motore lo bloccano;
4) preferibile per singolo reparto: stesso minimo, il calcolo produce l'orario e segnala la mancanza;
5) regola spenta: stesso minimo ignorato;
6) file storici senza fasce_v95: stesso minimo di prima (compatibilita').
"""
import copy, importlib.util, json, os, pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

node = shutil.which('node')
if not node:
    print('SKIP presidi95: node non disponibile'); sys.exit(0)
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
TMP = pathlib.Path(tempfile.mkdtemp(prefix='gopv-pres95-'))
WEEK = '2026-12-07'


def js(script, *objs):
    files = []
    for i, o in enumerate(objs):
        f = TMP / f'a{i}.json'; f.write_text(json.dumps(o)); files.append(str(f))
    r = subprocess.run([node, str(ROOT / 'tests' / 'bench' / script), *files], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def F(dal, al, mn, des=None):
    return {'dal': dal, 'al': al, 'min': mn, 'des': mn if des is None else des}


def compile_with(calz):
    base = gen.build(10)
    base['week_start'] = WEEK
    base['turni_manual_locked'] = {}; base['turni_esistenti'] = {}
    state = {'week_start': WEEK, 'gruppi_presidio': copy.deepcopy(base['gruppi_presidio'])}
    for g in state['gruppi_presidio']:
        if g['nome'] == 'CALZATURE':
            g['presidio_v95'] = calz
    return js('presidi_programma.js', state, base)


def model(**kw):
    m = {'versione': 1, 'attivo': True, 'modalita': 'hard', 'conta_commerciale': True, 'pianificato': True,
         'fasce': {'FERIALI': [F('10:00', '13:30', 2)], 'SAB': [F('15:00', '19:00', 2, 3)], 'DOM': [], 'FESTIVI': 'chiuso'},
         'giorni': {'VEN': [F('16:00', '19:00', 2)]}, 'legacy_sig': None}
    m.update(kw)
    return m


def run(d, t=30):
    # tempo scalato come negli altri test del motore (CI: GOPV_TEST_TIME_SCALE=2, runner lenti)
    d = copy.deepcopy(d); d['config'].update(tempo_max_a_s=int(t * float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)), n_workers=2)
    return E.run_scheduler(d, allow_overtime=False, solution_label='A')


def calz(d):
    return next(g for g in d['gruppi_presidio'] if g['nome'] == 'CALZATURE')


# 1) file per Colab
d = compile_with(model())
g = calz(d)
# D-395: il reparto «obbligatorio» arriva a Colab come preferibile (v395) con obbligatorie = minimo in ogni fascia
assert all(f.get('obl') == f['min'] for L in g['fasce_v95'].values() for f in L), g['fasce_v95']
g = {**g, 'fasce_v95': {k: [{x: y for x, y in f.items() if x != 'obl'} for f in L] for k, L in g['fasce_v95'].items()}}
assert g['fasce_v95']['LUN'] == [F('10:00', '13:30', 2)] and g['fasce_v95']['MER'] == g['fasce_v95']['LUN'], g['fasce_v95']
assert g['fasce_v95']['MAR'] == [] and g['festivi_v95'] == ['MAR'], 'martedi 8 dicembre festivo: fasce «Festivi» = nessuna'
assert g['fasce_v95']['VEN'] == [F('16:00', '19:00', 2)] and g['fasce_v95']['SAB'] == [F('15:00', '19:00', 2, 3)]
assert g['modalita_v95'] == 'soft' and g.get('v395') is True and g['min'] == 0 and g['target'] == 0 and g['presidio_ore'] == {}
print('PASS file per Colab: fasce per data (feriali, venerdi proprio, sabato, festivo vuoto), modalita del reparto, campi storici neutri')

# 2) motore: rispetto delle fasce
gran, slots, hard_min, curve, day_slots, open_ranges = E._build_slot_grid(d)
assert E._group_min_for_slot(g, 'LUN', 13 * 60 + 15, open_ranges) == 2 and E._group_min_for_slot(g, 'LUN', 13 * 60 + 30, open_ranges) == 0
assert E._group_min_for_slot(g, 'MAR', 11 * 60, open_ranges) == 0 and E._group_target_for_slot(g, 'SAB', 16 * 60, open_ranges) == 3
d2 = copy.deepcopy(d)  # obiettivo di reparto obbligatorio, come dalla pagina Regole (rules_v61 vince su config.vincoli)
d2['config']['rules_v61']['vincoli']['presidio_target_reparto'] = 'hard'
out = run(d2)
assert out['solver_solution_mode'] == 'A_COMPLETA', (out['solver_solution_mode'], (out['diagnostics'].get('tentativo_completo_v91') or {}).get('motivi'))
det = []
m = ver.evaluate(d2, out, dettaglio=det)
rows = {(r['giorno'], r['fascia']): r for r in det}
def have(day, hhmm):
    return rows[(day, hhmm)]['reparti'].get('CALZATURE')
assert all(have('LUN', f'{h:02d}:{q:02d}')[0] >= 2 for h in range(10, 14) for q in (0, 15, 30, 45) if (h, q) < (13, 30))
assert have('LUN', '13:30') is None and have('LUN', '09:45') is None, 'fuori fascia il reparto non e\' richiesto'
assert all(have('VEN', f'{h:02d}:00')[0] >= 2 for h in (16, 17, 18)) and have('VEN', '10:00') is None, 'venerdi: fasce proprie'
assert not [k for k in rows if k[0] == 'MAR' and rows[k]['reparti'].get('CALZATURE')], 'festivo: nessuna richiesta'
sab = [r for r in det if r['giorno'] == 'SAB' and '15:00' <= r['fascia'] < '19:00']
assert m['violazioni'] == 0, m.get('violazioni_dettaglio')
(TMP / 'in.json').write_text(json.dumps(d2)); (TMP / 'out.json').write_text(json.dumps(out))
aud = json.loads(subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'audit_programma.js'), str(TMP / 'in.json'), str(TMP / 'out.json')],
                                capture_output=True, text=True, check=True).stdout)
assert not [x for x in aud['errori'].get('REPARTO_MINIMO', []) if 'CALZATURE' in json.dumps(x)], aud['errori'].get('REPARTO_MINIMO')
assert not aud['errori'].get('TARGET_REPARTO_HARD'), aud['errori'].get('TARGET_REPARTO_HARD')
assert sab and all(r['reparti']['CALZATURE'][0] >= 3 for r in sab), [(r['fascia'], r['reparti'].get('CALZATURE')) for r in sab]
print(f"PASS motore: A_COMPLETA; CALZATURE >= 2 LUN 10:00-13:15 (13:30 libero), VEN 16-19, SAB 15-19 desiderato 3 rispettato, "
      f"martedi festivo senza richiesta; verificatore 0 violazioni, «Verifica e pubblica» nessun REPARTO_MINIMO/TARGET")

# 3) obbligatoria per singolo reparto: minimo impossibile bloccato
imp = model(fasce={'FERIALI': [F('10:00', '12:00', 9)], 'SAB': [], 'DOM': [], 'FESTIVI': 'chiuso'}, giorni={})
d3 = compile_with(imp)
lv = js('fattibilita_programma.js', d3)['livelli']
assert [x for x in lv['problemi'] if x.get('reparto') == 'CALZATURE'], lv['problemi'][:3]
o3 = run(d3, 10)
assert o3['solver_status'] == 'INFEASIBLE' and o3['solver_solution_mode'] == 'IMPOSSIBILE', (o3['solver_status'], o3['solver_solution_mode'])
print('PASS obbligatoria: CALZATURE 9 persone 10-12 segnalato dal controllo del programma e bloccato dal motore (IMPOSSIBILE)')

# 4) preferibile per singolo reparto (regola generale resta obbligatoria)
d4 = compile_with({**imp, 'modalita': 'soft'})
lv4 = js('fattibilita_programma.js', d4)['livelli']
assert not [x for x in lv4['problemi'] if x.get('reparto') == 'CALZATURE' and x.get('gravita') == 'impossibile'], lv4['problemi'][:3]
o4 = run(d4, 10)
assert o4['turni'] and o4['solver_solution_mode'] != 'IMPOSSIBILE', o4['solver_solution_mode']
assert [x for x in o4['diagnostics']['post_solve_groups']['deficits'] if x['gruppo'] == 'CALZATURE'], 'mancanza segnalata'
print(f"PASS preferibile: stesso minimo non blocca, orario prodotto ({o4['solver_solution_mode']}) con mancanza CALZATURE segnalata")

# 5) regola spenta
d5 = compile_with({**imp, 'attivo': False})
assert calz(d5)['vincolo_min_attivo'] is False
gran, slots, hard_min, curve, day_slots, open_ranges = E._build_slot_grid(d5)
assert E._group_min_for_slot(calz(d5), 'LUN', 11 * 60, open_ranges) == 0 and E._group_target_for_slot(calz(d5), 'LUN', 11 * 60, open_ranges) == 0
assert not [x for x in js('fattibilita_programma.js', d5)['livelli']['problemi'] if x.get('reparto') == 'CALZATURE']
print('PASS regola spenta: nessuna richiesta per CALZATURE nel motore e nel controllo, fasce conservate nel programma')

# 6) compatibilita' con i file storici
old = gen.build(10)
cg = calz(old); cg.update(vincolo_min_attivo=True, min=2, ore_dal='10:00', ore_al='12:00')
gran, slots, hard_min, curve, day_slots, open_ranges = E._build_slot_grid(old)
assert E._group_min_for_slot(cg, 'LUN', 11 * 60, open_ranges) == 2 and E._group_min_for_slot(cg, 'LUN', 12 * 60, open_ranges) == 0
assert E._group_target_for_slot(cg, 'LUN', 15 * 60, open_ranges) == cg['target'], 'target storico invariato'
print('PASS compatibilita: file senza fasce_v95 letti come prima (minimo, Dalle/Alle, target)')
shutil.rmtree(TMP, ignore_errors=True)
