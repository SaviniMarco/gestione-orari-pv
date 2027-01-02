"""Consolidamento RC, Fase 3: controllo prima di Colab (feasibility92) sugli esempi obbligatori del mandato 12/12.
A = test_fattibilita92.py (minimo 3 con 2 abilitate); C = test_fattibilita92.py (ore condivise tra reparti);
E = test_prepara94.py (direttore fuori presidio in cassa 17-19); G = test_rc_chiavi.py (nessuna chiave).
Qui: B (50 h richieste, 48 disponibili), D (stessa persona chiesta da due reparti alla stessa ora),
F (spostare una persona scopre il reparto di origine), H (ore della settimana sufficienti, persone insufficienti
in una fascia). Per ognuno anche il caso limite che NON deve dare problemi (nessun falso allarme).
Dati SINTETICI. Eseguito dalla cartella desktop: python tests/test_rc_fattibilita.py"""
import copy, json, pathlib, shutil, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
DAYS = gen.DAYS
node = shutil.which('node')
if not node:
    print('SKIP controllo fattibilita: node non disponibile'); sys.exit(0)
TMP = pathlib.Path(tempfile.mkdtemp(prefix='gopv-rc-f3-'))


def store(open_days=('LUN',), o='09:00', c='13:00', people=(), groups=(), store_min=0):
    d = gen.build(7); cfg = d['config']; r = cfg['rules_v61']
    cfg['chiuso_gg'] = {x: x not in open_days for x in DAYS}
    cfg['apertura_gg'] = {x: o for x in DAYS}; cfg['chiusura_gg'] = {x: c for x in DAYS}
    cfg['apertura_min_gg'] = {x: gen.tm(o) if x in open_days else -1 for x in DAYS}
    cfg['chiusura_min_gg'] = {x: gen.tm(c) if x in open_days else -1 for x in DAYS}
    r['vincoli'].update(chiavi_apertura='off', chiavi_chiusura='off'); d['apertura_min_chiavi'] = d['chiusura_min_chiavi'] = 0
    cfg['presidio_min_default'] = r['limiti']['presidio_min_default'] = store_min
    d['presidio_min'] = {x: {} for x in DAYS}; d['presidio'] = {x: {} for x in DAYS}; cfg['presidio_min_fasce'] = {x: {} for x in DAYS}
    tpl = d['dipendenti'][0]; d['dipendenti'] = []
    for i, (nome, fte, ab) in enumerate(people):
        e = copy.deepcopy(tpl); e.update(nome=nome, employee_id=f'x{i}', matricola=f'X{i}', fte=fte, giorni_lav_contratto=5, riposi_min=2,
                                         gruppo_presidio=ab[0], reparti_abilitati=list(ab), chiavi_apertura=False, chiavi_chiusura=False, indennita_cassa='CASSA' in ab)
        d['dipendenti'].append(e)
    gt = d['gruppi_presidio'][0]; d['gruppi_presidio'] = []
    for nome, mn in groups:
        g = copy.deepcopy(gt); g.update(nome=nome, min=mn, target=mn, solo_cassa=nome == 'CASSA', vincolo_min_attivo=mn > 0); d['gruppi_presidio'].append(g)
    return d


def check(d):
    f = TMP / 'in.json'; f.write_text(json.dumps(d))
    r = subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'fattibilita_programma.js'), str(f)], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)['livelli']['problemi']


def only(probs, prefix):
    return [p for p in probs if p['tipo'].startswith(prefix)]


# B) 5 giorni x 10 h con presidio negozio 1 = 50 h; due persone da 24 h = 48 h
d = store(open_days=('LUN', 'MAR', 'MER', 'GIO', 'VEN'), c='19:00', store_min=1,
          people=[('P1', 24, ['VENDITA']), ('P2', 24, ['VENDITA'])], groups=[('VENDITA', 0)])
pb = check(d); wk = only(pb, 'Ore della settimana insufficienti')
assert len(pb) == 1 and len(wk) == 1, pb
assert (wk[0]['ore_richieste'], wk[0]['ore_utilizzabili'], wk[0]['ore_mancanti']) == (50, 48, 2), wk[0]
d['dipendenti'][1]['fte'] = 26
assert check(d) == [], 'con 50 h esatte nessun problema'
print('PASS B: 50 h richieste contro 48 disponibili = mancano 2 h (impossibilita certa); con 50 h nessun falso allarme')

# D) VENDITA e CASSA chiedono 1 persona 09-13; X e l'unica, abilitata a entrambi: non vale due volte
P = lambda n, ab: (n, 4, ab)
d = store(people=[P('X', ['VENDITA', 'CASSA'])], groups=[('VENDITA', 1), ('CASSA', 1)])
pd = check(d); sl = [p for p in pd if p['tipo'].startswith('Minimo ')]
assert len(sl) == 1 and sl[0]['minimo'] == 1 and sl[0]['utilizzabili'] == 0 and 'X (VENDITA)' in sl[0]['perche'], pd
print(f"PASS D: una persona per due reparti alla stessa ora conta una volta sola: «{sl[0]['dove']}: {sl[0]['perche'][:90]}...»")

# F) X (vendita, abilitata cassa) + Y (solo vendita): con vendita 1 e cassa 1 si risolve spostando X in cassa;
#    con vendita 2 lo spostamento scopre la vendita: il problema resta (in uno dei due reparti)
d['dipendenti'].append(copy.deepcopy(d['dipendenti'][0])); d['dipendenti'][1].update(nome='Y', employee_id='y', matricola='Y', reparti_abilitati=['VENDITA'], gruppo_presidio='VENDITA', indennita_cassa=False)
assert check(d) == [], 'X in cassa e Y in vendita: nessun problema'
d['gruppi_presidio'][0]['min'] = 2
pf = check(d); sl = [p for p in pf if p['tipo'].startswith('Minimo ')]
assert len(sl) == 1 and sl[0]['utilizzabili'] == sl[0]['minimo'] - 1, pf
print(f"PASS F: lo spostamento che scopre il reparto di origine e riconosciuto ({sl[0]['tipo']}, {sl[0]['dove']}); senza conflitto nessun falso allarme")

# H) due persone, 4 h ciascuna: le ore bastano, ma alle 12 ne servono 3
d = store(people=[P('P1', ['VENDITA']), P('P2', ['VENDITA'])], groups=[('VENDITA', 0)])
d['config']['presidio_min_fasce']['LUN'] = {'12:00': 3}
ph = check(d)
assert [(p['tipo'], p['dal'], p['al'], p['minimo'], p['utilizzabili']) for p in ph] == [('Minimo negozio impossibile', '12:00', '13:00', 3, 2)], ph
assert not only(ph, 'Ore della settimana'), 'le ore della settimana bastano: il problema e solo la fascia'
d['config']['presidio_min_fasce']['LUN'] = {'12:00': 2}
assert check(d) == []
print('PASS H: ore sufficienti ma persone insufficienti alle 12:00 (3 richieste, 2 utilizzabili); con 2 nessun problema')

# G2) chiavi sulla settimana (trovato nel ciclo completo, test_rc_ciclo_ui.js): ogni giorno qualcuno con le chiavi c'e',
#     ma 7 giorni 09-21 (12 h, piu' del turno massimo di 8 h) chiedono 14 turni con le chiavi; due persone da 5 giorni ne
#     danno 10. Prima: nessuna impossibilita' e motore INFEASIBLE.
d = store(open_days=tuple(DAYS), c='21:00', people=[('K1', 40, ['VENDITA']), ('K2', 40, ['VENDITA']), ('N1', 40, ['VENDITA']), ('N2', 40, ['VENDITA'])], groups=[('VENDITA', 0)])
r = d['config']['rules_v61']; r['vincoli'].update(chiavi_apertura='hard', chiavi_chiusura='hard'); d['apertura_min_chiavi'] = d['chiusura_min_chiavi'] = 1
for e in d['dipendenti'][:2]:
    e.update(chiavi_apertura=True, chiavi_chiusura=True)
pk = [p for p in check(d) if p['tipo'].startswith('Chiavi')]
both = [p for p in pk if p['tipo'].endswith('apertura e chiusura')]
assert len(both) == 1 and (both[0]['turni_richiesti'], both[0]['turni_possibili']) == (14, 10), pk
assert not [p for p in pk if 'impossibili' in p['tipo']], 'ogni singolo giorno e coperto: il problema e solo sulla settimana'
d['dipendenti'][2].update(chiavi_apertura=True, chiavi_chiusura=True)
assert not [p for p in check(d) if p['tipo'].startswith('Chiavi')], '3 persone x 5 giorni = 15 >= 14: nessun falso allarme'
print('PASS G2: chiavi della settimana, 14 turni con le chiavi contro 10 giorni lavorabili delle 2 persone abilitate; con 3 persone nessun problema')
