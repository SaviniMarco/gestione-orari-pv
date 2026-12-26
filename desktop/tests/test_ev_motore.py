"""EV-22 (v98.1): attività operative nel motore Colab e nel verificatore indipendente (dati SINTETICI).

Uso (cartella desktop): python tests/test_ev_motore.py
Negozio di tests/audit_equita/settimana.py (apertura 09-20, gran 15'). Blocco «attivita_v100» come lo esporta il programma
(GOPVRisorse.solverBlock):
  - SCARICO, orario fisso LUN 10:00-12:00, obbligatoria, 2 persone, LUCA SINTETICO obbligatorio, abilitati LUCA/ANNA/MARCO;
  - PULIZIE, monte ore settimanale 4 ore-persona MAR-VEN, non obbligatoria, abilitati FT1/FT2.
Controlla: righe di uscita con «attivita», minimi rispettati, persona obbligatoria presente, nessun gruppo ATT: nei
reparti, verificatore senza violazioni ATTIVITA_*, chi è in attività non conta nel presidio generale del verificatore;
senza blocco attività nessuna riga ha «attivita» (comportamento invariato).
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import settimana  # noqa: E402
from comune import E  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def segs(r):
    return [(tm(r[a]), tm(r[b])) for a, b in (('e1', 'u1'), ('e2', 'u2')) if r.get(a) and r.get(b)]


def acts_at(out, day, sl, aid):
    res = []
    for r in out['turni'].get(day) or []:
        for a in r.get('attivita') or []:
            if a.get('id') == aid and tm(a['da']) <= sl < tm(a['a']):
                res.append(r['nome'])
    return res


BLOCK = [
    {'id': 'att-001', 'gruppo': 'ATT:ATT-001', 'nome': 'Scarico merce', 'vendita': False, 'obbligatoria': True,
     'abilitati': ['LUCA SINTETICO', 'ANNA SINTETICO', 'MARCO SINTETICO'], 'obbligatori': ['LUCA SINTETICO'],
     'obbligatori_assenti': [], 'responsabili': [], 'responsabili_min': 0,
     'slot_min': [['LUN', sl, 2, 2] for sl in range(600, 720, 15)], 'totali': [], 'fuori_apertura_min': 0},
    {'id': 'att-002', 'gruppo': 'ATT:ATT-002', 'nome': 'Pulizie magazzino', 'vendita': False, 'obbligatoria': False,
     'abilitati': ['FT1 SINTETICO', 'FT2 SINTETICO'], 'obbligatori': [], 'obbligatori_assenti': [], 'responsabili': [],
     'responsabili_min': 0, 'slot_min': [],
     'totali': [{'slots': [[g, sl] for g in ('MAR', 'MER', 'GIO', 'VEN') for sl in range(540, 1200, 15)], 'need': 16, 'max_per_slot': 1}],
     'fuori_apertura_min': 0},
]


def run(block, secondi=30):
    d = settimana.base()
    if block:
        d['attivita_v100'] = copy.deepcopy(block)
    d['config'].update(tempo_max_a_s=int(secondi * SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    inp = copy.deepcopy(d)
    return inp, E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


# 90 s (erano 30): il primo orario completo arriva in ~5 s su questa macchina, ma su CircleCI (22/12) 60 s non bastavano a
# completare le pulizie (14 fasce su 16). Più tempo di calcolo, stesse soglie.
inp, out = run(BLOCK, 90)
es = out.get('esito_v93') or {}
ok(es.get('importabile'), f"con attività: orario calcolato e importabile ({es.get('codice')}, {out.get('solver_solution_mode')})")
for sl in range(600, 720, 15):
    who = acts_at(out, 'LUN', sl, 'att-001')
    if len(who) != 2 or 'LUCA SINTETICO' not in who:
        raise AssertionError(f'LUN {sl // 60:02d}:{sl % 60:02d} scarico: {who}')
ok(True, 'scarico LUN 10-12: 2 persone per fascia, LUCA (obbligatorio) sempre presente')
for r in out['turni']['LUN']:
    for a in r.get('attivita') or []:
        ok(any(x <= tm(a['da']) and tm(a['a']) <= y for x, y in segs(r)), f"{r['nome']}: attività {a['da']}-{a['a']} dentro il turno")
        ok(r['nome'] in BLOCK[0]['abilitati'] + BLOCK[1]['abilitati'], f"{r['nome']}: abilitato all'attività")
got = sum(len(acts_at(out, g, sl, 'att-002')) for g in ('MAR', 'MER', 'GIO', 'VEN') for sl in range(540, 1200, 15))
ok(16 <= got <= 20, f'pulizie: {got} fasce-persona assegnate (richieste 16 = 4 ore-persona, senza eccessi rilevanti)')
leak = [r['nome'] for g in DAYS for r in out['turni'].get(g) or [] for x in r.get('reparti_assegnati') or []
        if str(x.get('gruppo') if isinstance(x, dict) else x).upper().startswith('ATT:')]
ok(not leak, 'nessun gruppo «ATT:» tra i reparti assegnati')
m = ver.evaluate(inp, out)
av = [x for x in m['violazioni_dettaglio'] if x['codice'].startswith('ATTIVITA')]
ok(not av, f'verificatore: nessuna violazione sulle attività ({av[:3]})')
ok(m['attivita_fasce_persona_mancanti'] == 0, 'verificatore: nessuna fascia-persona di attività mancante')
# Il verificatore esclude dal presidio chi è in attività: togliendo le attività dall'input i presenti aumentano.
det_a, det_b = [], []
ver.evaluate(inp, out, dettaglio=det_a)
inp_noact = copy.deepcopy(inp); inp_noact.pop('attivita_v100')
out_noact = copy.deepcopy(out)
for g in DAYS:
    for r in out_noact['turni'].get(g) or []:
        r.pop('attivita', None)
ver.evaluate(inp_noact, out_noact, dettaglio=det_b)
key = lambda x: (x.get('giorno'), x.get('fascia') or x.get('slot'))
pa = {key(x): x.get('presenti') for x in det_a}
pb = {key(x): x.get('presenti') for x in det_b}
lun10 = [k for k in pa if k[0] == 'LUN' and str(k[1]) in ('600', '10:00')]
ok(lun10 and all(pb[k] - pa[k] == 2 for k in lun10), f'presidio LUN 10:00: chi scarica non conta ({[(pa[k], pb[k]) for k in lun10]})')

# Verificatore: attività obbligatoria scoperta = violazione.
bad = copy.deepcopy(out)
for r in bad['turni']['LUN']:
    r.pop('attivita', None)
mb = ver.evaluate(inp, bad)
ok(any(x['codice'] == 'ATTIVITA_SCOPERTA' for x in mb['violazioni_dettaglio']), 'verificatore: scarico tolto -> ATTIVITA_SCOPERTA')

inp0, out0 = run(None)
ok((out0.get('esito_v93') or {}).get('importabile'), 'senza attività: orario importabile')
ok(not any(r.get('attivita') for g in DAYS for r in out0['turni'].get(g) or []), 'senza attività: nessuna riga con «attivita» (invariato)')
m0 = ver.evaluate(inp0, out0)
ok(m0['attivita_fasce_persona_mancanti'] == 0 and not any(x['codice'].startswith('ATTIVITA') for x in m0['violazioni_dettaglio']),
   'senza attività: verificatore invariato')
print('OK test_ev_motore')
