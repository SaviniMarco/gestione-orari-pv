"""EV-36/EV-37 (v98.2): attività prima dell'apertura / a cavallo dell'apertura e continuità nel motore Colab (dati SINTETICI).

Uso (cartella desktop): python tests/test_ev_motore_fuori.py
Negozio di tests/audit_equita/settimana.py (apertura 09-20, gran 15'). Blocco «attivita_v100» come lo esporta il programma:
  - RIASSORTIMENTO MAR 08:00-09:00 prima dell'apertura, 2 persone, obbligatoria (matrice: fascia fuori orario);
  - CARICO GIO 08:30-09:30 a cavallo dell'apertura, 1 persona, obbligatoria;
  - VISUAL MER 14:00-16:00, 1 persona per fascia, continuità obbligatoria, blocco minimo 60';
  - PREZZI VEN 19:45-20:00 (una sola fascia di 15'), 1 persona;
  - MARIO abilitato a più attività; LUCA obbligatorio al riassortimento ma indisponibile il martedì.
Controlla: si entra prima delle 09 solo per fare l'attività e il turno prosegue in vendita senza spezzarsi; nessuno lavora
prima delle 09 negli altri giorni; nessuna doppia assegnazione nella stessa fascia; blocchi continui ≥ 60'; la fascia di 15'
è un impiego dentro un turno più lungo; verificatore senza FUORI_APERTURA né violazioni ATTIVITA_*; tempi misurati.
"""
import copy, os, pathlib, sys, time

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import settimana  # noqa: E402
from comune import E  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
ALL = settimana.COMP + ['FT1 SINTETICO', 'FT2 SINTETICO']


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def segs(r):
    return [(tm(r[a]), tm(r[b])) for a, b in (('e1', 'u1'), ('e2', 'u2')) if r.get(a) and r.get(b)]


def acts_of(r):
    return [(a['id'], tm(a['da']), tm(a['a'])) for a in r.get('attivita') or []]


def who_at(out, day, sl, aid):
    return [r['nome'] for r in out['turni'].get(day) or [] for i, a, b in acts_of(r) if i == aid and a <= sl < b]


def act(aid, nome, abil, slot_min=None, **kw):
    b = {'id': aid, 'gruppo': 'ATT:' + aid.upper(), 'nome': nome, 'vendita': False, 'obbligatoria': True, 'abilitati': abil,
         'obbligatori': [], 'obbligatori_assenti': [], 'responsabili': [], 'responsabili_min': 0, 'slot_min': slot_min or [],
         'totali': [], 'fuori_apertura_min': 0, 'continuita': 'preferita', 'blocco_min_min': 0, 'blocco_max_min': 0}
    b.update(kw)
    return b


BLOCK = [
    act('att-r', 'Riassortimento', ALL[:5], [['MAR', sl, 2, 2] for sl in range(480, 540, 15)], obbligatori=['LUCA SINTETICO']),
    act('att-c', 'Carico', ['MARIO SINTETICO', 'ANNA SINTETICO', 'FT1 SINTETICO'], [['GIO', sl, 1, 1] for sl in range(510, 570, 15)]),
    act('att-v', 'Visual', ['MARIO SINTETICO', 'MARCO SINTETICO', 'FT2 SINTETICO'], [['MER', sl, 1, 1] for sl in range(840, 960, 15)],
        continuita='obbligatoria', blocco_min_min=60),
    act('att-p', 'Cambi prezzo', ['MARIO SINTETICO', 'FT1 SINTETICO', 'FT2 SINTETICO'], [['VEN', 1185, 1, 1]], obbligatoria=False),
]


def run(block):
    d = settimana.base()
    for e in d['dipendenti']:
        if e['nome'] == 'LUCA SINTETICO':
            e['indisponibile_settimana'] = ['MAR']
    if block:
        d['attivita_v100'] = copy.deepcopy(block)
    d['config'].update(tempo_max_a_s=int(45 * SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    inp = copy.deepcopy(d)
    t0 = time.time()
    out = E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')
    return inp, out, time.time() - t0


inp, out, t_att = run(BLOCK)
es = out.get('esito_v93') or {}
ok(es.get('importabile'), f"con attività fuori orario: orario importabile ({es.get('codice')}, {out.get('solver_solution_mode')})")

# Riassortimento MAR 08-09 prima dell'apertura: 2 persone, LUCA indisponibile sostituito da altri abilitati
for sl in range(480, 540, 15):
    w = who_at(out, 'MAR', sl, 'att-r')
    ok(len(w) == 2 and 'LUCA SINTETICO' not in w and all(n in ALL[:5] for n in w), f'MAR {sl // 60:02d}:{sl % 60:02d} riassortimento: {w}')
early = {}
for g in DAYS:
    for r in out['turni'].get(g) or []:
        s = segs(r)
        if s and s[0][0] < 540:
            early.setdefault(g, []).append(r['nome'])
            # prima delle 09 solo in attività
            for t in range(s[0][0], 540, 15):
                ok(any(a <= t < b for _, a, b in acts_of(r)), f"{g} {r['nome']} alle {t // 60:02d}:{t % 60:02d} è in attività") if t == s[0][0] else None
                if not any(a <= t < b for _, a, b in acts_of(r)):
                    raise AssertionError(f"{g} {r['nome']} presente alle {t} fuori orario senza attività")
ok(set(early) <= {'MAR', 'GIO'}, f'si entra prima delle 09 solo nei giorni con attività fuori orario ({sorted(early)})')
cont = [r for r in out['turni']['MAR'] if r['nome'] in who_at(out, 'MAR', 480, 'att-r')]
ok(all(segs(r)[0][0] == 480 and segs(r)[0][1] > 540 for r in cont),
   'riassortimento 08-09 e poi vendita nello stesso tratto di turno (nessuno spezzato artificiale): '
   + ', '.join(f"{r['nome']} {r['e1']}-{r['u1']}" for r in cont))

# Carico GIO 08:30-09:30 a cavallo dell'apertura
for sl in range(510, 570, 15):
    ok(len(who_at(out, 'GIO', sl, 'att-c')) == 1, f'GIO {sl // 60:02d}:{sl % 60:02d} carico a cavallo dell\'apertura: 1 persona')

# Visual: continuità obbligatoria e blocco minimo 60'
for r in out['turni']['MER']:
    bl = sorted((a, b) for i, a, b in acts_of(r) if i == 'att-v')
    if bl:
        ok(len(bl) == 1 and bl[0][1] - bl[0][0] >= 60, f"MER {r['nome']} visual in un solo blocco ≥ 60' ({bl})")
ok(all(len(who_at(out, 'MER', sl, 'att-v')) == 1 for sl in range(840, 960, 15)), 'MER 14-16 visual coperto, 1 persona per fascia')

# Fascia unica di 15': impiego dentro un turno più lungo
w = [r for r in out['turni']['VEN'] if any(i == 'att-p' for i, _, _ in acts_of(r))]
ok(len(w) == 1 and sum(b - a for a, b in segs(w[0])) > 15, f"VEN 19:45-20:00 cambi prezzo: {w[0]['nome'] if w else '-'} dentro un turno di {sum(b - a for a, b in segs(w[0])) if w else 0}'")

# Nessuna doppia assegnazione: una persona fa una sola attività per fascia
for g in DAYS:
    for r in out['turni'].get(g) or []:
        A = acts_of(r)
        for i in range(len(A)):
            for j in range(i + 1, len(A)):
                if min(A[i][2], A[j][2]) > max(A[i][1], A[j][1]):
                    raise AssertionError(f"{g} {r['nome']}: due attività nello stesso momento {A[i]} {A[j]}")
        for i, a, b in A:
            if not any(x <= a and b <= y for x, y in segs(r)):
                raise AssertionError(f"{g} {r['nome']}: attività {i} fuori dal turno")
ok(True, 'nessuna doppia assegnazione e ogni attività dentro il turno (MARIO abilitato a 4 attività)')

m = ver.evaluate(inp, out)
bad = [x for x in m['violazioni_dettaglio'] if x['codice'] == 'FUORI_APERTURA' or x['codice'].startswith('ATTIVITA')]
ok(not bad, f'verificatore: nessun FUORI_APERTURA né violazioni ATTIVITA ({bad[:3]})')
ok(m['attivita_fasce_persona_mancanti'] == 0, 'verificatore: nessuna fascia-persona di attività mancante')
# Fuori orario SENZA attività resta un errore
tamper = copy.deepcopy(out)
r0 = next(r for r in tamper['turni']['LUN'] if r.get('e1'))
r0['e1'] = '08:00'
mt = ver.evaluate(inp, tamper)
ok(any(x['codice'] == 'FUORI_APERTURA' for x in mt['violazioni_dettaglio']), 'verificatore: entrata alle 08 senza attività → FUORI_APERTURA')

# EV-38: attività obbligatoria che solo una persona indisponibile può fare → PARZIALE, non approvabile, con spiegazione
blk2 = copy.deepcopy(BLOCK) + [act('att-x', 'Inventario reso', ['LUCA SINTETICO'], [['MAR', sl, 1, 1] for sl in range(600, 660, 15)])]
inp2, out2, _ = run(blk2)
es2 = out2.get('esito_v93') or {}
mx = [z for z in es2.get('attivita_mancanti') or [] if z['id'] == 'att-x']
ok(es2.get('codice') == 'PARZIALE' and es2.get('importabile') and es2.get('approvabile') is False,
   f"attività obbligatoria scoperta: esito {es2.get('codice')}, importabile per controllo ma non approvabile")
ok(mx and mx[0]['giorno'] == 'MAR' and mx[0]['fascia'] == '10:00-11:00' and mx[0]['mancano'] == 1, f'mancanza indicata: {mx}')
ok('Inventario reso MAR 10:00-11:00' in es2.get('messaggio', ''), 'spiegazione: ' + es2.get('messaggio', ''))
ok(es.get('approvabile') is True and not [z for z in es.get('attivita_mancanti') or [] if z.get('obbligatoria')], 'con tutte le attività coperte: approvabile')

inp0, out0, t0 = run(None)
ok((out0.get('esito_v93') or {}).get('importabile'), 'senza attività: orario importabile')
ok(not any(segs(r) and segs(r)[0][0] < 540 for g in DAYS for r in out0['turni'].get(g) or []), 'senza attività: nessuno prima delle 09 (invariato)')
print(f'TEMPI: con attività fuori orario {t_att:.1f} s, senza attività {t0:.1f} s (limite {int(45 * SCALE)} s)')
print('OK test_ev_motore_fuori')
