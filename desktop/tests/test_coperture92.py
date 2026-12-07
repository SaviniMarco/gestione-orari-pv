"""Fase 9 — «Assegna copertura per questa fascia» dal controllo al motore (dati SINTETICI).

Eseguito dalla cartella desktop: python tests/test_coperture92.py
Caso: sabato 17-19 la cassa richiede 3 persone; per le ferie di DIPENDENTE 02 e 03 ne restano 2
(01 e 04; 10 non lavora nel weekend). Senza il direttore, con minimo 2, l'orario completo esiste: il test verifica che il
direttore valga esattamente come la terza persona. Il direttore (fuori presidio) e' in negozio
14-20 per attivita' di direzione.
1) il controllo del programma segnala SAB 17:00-19:00 CASSA «minimo 3, utilizzabili 2» con «Assegna copertura...»;
   il controllo generale (tutti presenti) non lo segnala: e' un problema di questa settimana;
2) il direttore viene assegnato alla cassa 17-19 (stessa funzione dell'esportazione reale): la scopertura sparisce
   subito, il suo turno resta 14-20 (6 h, nessuna ora aggiunta) e nel file per Colab e' un turno bloccato con la cassa;
3) il motore trova l'orario completo e lo mantiene in cassa proprio 17-19, con le ore invariate; verificatore
   indipendente e controllo «Verifica e pubblica» del programma: cassa coperta, nessuna regola violata;
4) persona che quel giorno non lavora: l'assegnazione aggiunge esattamente le 2 h della fascia;
5) «Modifica il minimo per questa fascia» (3 -> 2): vale solo per quel giorno e ora, il controllo non segnala piu' nulla.
"""
import copy, importlib.util, json, pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

node = shutil.which('node')
if not node:
    print('SKIP coperture: node non disponibile'); sys.exit(0)
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
TMP = pathlib.Path(tempfile.mkdtemp(prefix='gopv-cop92-'))
DIR = 'DIRETTORE SINTETICO'


def js(script, *objs):
    files = []
    for i, o in enumerate(objs):
        f = TMP / f'a{i}.json'; f.write_text(json.dumps(o)); files.append(str(f))
    r = subprocess.run([node, str(ROOT / 'tests' / 'bench' / script), *files], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def problems(payload):
    return js('fattibilita_programma.js', payload)['livelli']


def cassa_gap(lv, day='SAB', dal='17:00'):
    return [x for x in lv['problemi'] if x.get('reparto') == 'CASSA' and x.get('giorno') == day and x.get('dal', '') <= dal < x.get('al', '')]


# scenario sintetico
d = gen.build(10)
d['turni_manual_locked'] = {}; d['turni_esistenti'] = {}  # senza il turno bloccato sintetico di DIPENDENTE 01
for gp in d['gruppi_presidio']:
    if gp['nome'] == 'CASSA':
        gp.update(vincolo_min_attivo=True, presidio_ore_attivo=True, presidio_ore={'SAB': {'17:00': 3, '18:00': 3}})
for x in d['dipendenti']:
    if x['nome'][-12:-10] in ('02', '03'):
        x['indisponibile_settimana'] = sorted(set(x['indisponibile_settimana']) | {'SAB'})
        x.setdefault('dettaglio_indisponibilita', []).append({'giorno': 'SAB', 'motivo': 'FERIE'})
d['dipendenti'].append({**copy.deepcopy(d['dipendenti'][8]), 'nome': DIR, 'employee_id': 'syn-dir', 'matricola': 'S10099',
                        'gruppo_presidio': 'REGIA', 'reparti_abilitati': ['CASSA'], 'escluso_presidio': True, 'indennita_cassa': False,
                        'chiavi_apertura': False, 'chiavi_chiusura': False, 'indisponibile_settimana': [], 'off_days_fissi': [],
                        'dettaglio_indisponibilita': [], 'fasce_orarie_indisp': {}})
d.setdefault('turni_esistenti', {}).setdefault('SAB', []).append({'nome': DIR, 'e1': '14:00', 'u1': '20:00', 'e2': '', 'u2': '', 'causale': '', 'solver_mode': 'auto'})

# 1) controllo prima della decisione
lv = problems(d)
gap = cassa_gap(lv)
assert gap and gap[0]['minimo'] == 3 and gap[0]['utilizzabili'] == 2 and gap[0]['livello'] == 'settimana', f'attesa scopertura cassa SAB 17-19 (3/2): {lv["problemi"][:3]}'
assert '«Assegna copertura per questa fascia»' in gap[0]['dove_correggere'] and 'ferie' in gap[0]['perche'], gap[0]
assert not [x for x in lv['generale'] if x.get('reparto') == 'CASSA'], 'con tutti presenti la cassa e\' coperta: non deve essere un problema generale'
print(f"PASS controllo: «{gap[0]['dove']}: {gap[0]['perche'][:95]}...» (solo questa settimana)")

# 2) il direttore assegnato alla cassa 17-19
dec = {'coperture': [{'nome': DIR, 'giorno': 'SAB', 'dal': '17:00', 'al': '19:00', 'reparto': 'CASSA', 'ore_aggiunte': False}]}
# D-63: la cassa richiede l'abilitazione anche per il direttore escluso dal presidio
d_no = copy.deepcopy(d)
next(x for x in d_no['dipendenti'] if x['nome'] == DIR)['reparti_abilitati'] = []
try:
    js('coperture_programma.js', d_no, dec)
    raise AssertionError('direttore non abilitato alla cassa: la decisione doveva essere rifiutata')
except subprocess.CalledProcessError as ex:
    assert 'non abilitato' in (ex.stderr + ex.stdout), ex.stderr[-300:]
print('PASS cassa: direttore non abilitato rifiutato (D-63)')
d2 = js('coperture_programma.js', d, dec)
lv2 = problems(d2)
assert not cassa_gap(lv2), f'la scopertura deve sparire subito: {cassa_gap(lv2)}'
lk = [r for r in d2['turni_manual_locked']['SAB'] if r['nome'] == DIR]
assert len(lk) == 1 and (lk[0]['e1'], lk[0]['u1']) == ('14:00', '20:00'), lk
assert lk[0]['reparti_assegnati'] == [{'da': '17:00', 'a': '19:00', 'gruppo': 'CASSA', 'forzata': True}], lk[0]
assert d2['coperture_forzate_v92'][0]['nome'] == DIR
print('PASS assegnazione: scopertura sparita, turno del direttore 14:00-20:00 invariato, bloccato con cassa 17-19 nel file per Colab')

# 3) motore: orario completo, direttore in cassa 17-19, ore invariate
run = copy.deepcopy(d2); run['config'].update(tempo_max_a_s=40, n_workers=2)
out = e.run_scheduler(run, allow_overtime=False, solution_label='A')
pc_def = [x for x in out['diagnostics']['precheck_capacity']['group_hard_min_deficits'] if x['gruppo'] == 'CASSA']
assert not pc_def, f'controllo preliminare del motore: il direttore forzato deve contare come persona in cassa: {pc_def[:2]}'
motivi = ((out.get('diagnostics') or {}).get('tentativo_completo_v91') or {}).get('motivi')
assert out['solver_solution_mode'] == 'A_COMPLETA', f"atteso orario completo, trovato {out['solver_solution_mode']}: {motivi}"
row = [r for r in out['turni']['SAB'] if r.get('nome') == DIR]
assert len(row) == 1 and (row[0]['e1'], row[0]['u1']) == ('14:00', '20:00'), row
assert {'da': '17:00', 'a': '19:00', 'gruppo': 'CASSA', 'forzata': True} in row[0]['reparti_assegnati'], row[0]
assert not [x for x in out['diagnostics']['post_solve_groups']['deficits'] if x['gruppo'] == 'CASSA'], out['diagnostics']['post_solve_groups']['deficits'][:3]
det = []
m = ver.evaluate(run, out, dettaglio=det)
sab = [r for r in det if r['giorno'] == 'SAB' and '17:00' <= r['fascia'] < '19:00']
assert sab and all(r['reparti']['CASSA'][0] >= 3 for r in sab), [(r['fascia'], r['reparti'].get('CASSA')) for r in sab]
assert m['violazioni'] == 0, m.get('violazioni_dettaglio')
tmp_out = TMP / 'out.json'; tmp_out.write_text(json.dumps(out)); tmp_in = TMP / 'in.json'; tmp_in.write_text(json.dumps(run))
aud = json.loads(subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'audit_programma.js'), str(tmp_in), str(tmp_out)], capture_output=True, text=True, check=True).stdout)
assert not aud['errori'].get('CASSA_MINIMA'), aud['errori']
print(f"PASS motore: A_COMPLETA, direttore SAB 14:00-20:00 (6 h) con cassa 17:00-19:00; verificatore cassa SAB 17-19 = "
      f"{sorted({r['reparti']['CASSA'][0] for r in sab})} persone, 0 regole violate; «Verifica e pubblica»: nessuna CASSA_MINIMA")

# 4) persona che non lavora quel giorno: si aggiungono le ore della fascia
dec4 = {'coperture': [{'nome': DIR, 'giorno': 'VEN', 'dal': '17:00', 'al': '19:00', 'reparto': 'CASSA', 'ore_aggiunte': True}]}
d4 = js('coperture_programma.js', d, dec4)
r4 = [r for r in d4['turni_manual_locked']['VEN'] if r['nome'] == DIR]
assert len(r4) == 1 and (r4[0]['e1'], r4[0]['u1']) == ('17:00', '19:00'), r4
print('PASS persona non in turno: turno bloccato 17:00-19:00 creato (2 h aggiunte), con la cassa')

# 5) minimo modificato solo per la fascia
dec5 = {'minimi': [{'giorno': 'SAB', 'ora': '17:00', 'reparto': 'CASSA', 'minimo': 2, 'prima': 3},
                   {'giorno': 'SAB', 'ora': '18:00', 'reparto': 'CASSA', 'minimo': 2, 'prima': 3}]}
d5 = js('coperture_programma.js', d, dec5)
assert not cassa_gap(problems(d5)), 'con minimo 2 nella fascia la cassa e\' fattibile'
cg = next(g for g in d5['gruppi_presidio'] if g['nome'] == 'CASSA')['presidio_ore']
assert cg['SAB']['17:00'] == 2 and cg['SAB']['18:00'] == 2 and not cg.get('VEN', {}).get('17:00'), cg
print('PASS minimo della fascia: solo SAB 17:00 e 18:00 passano da 3 a 2, gli altri orari invariati')
shutil.rmtree(TMP, ignore_errors=True)
