"""D-451 (Marco 02/01): «se metto minimi fissi, il programma deve coprire quelli e poi sviluppare l'orario secondo budget e
ingressi». Dati SINTETICI, negozio di tests/audit_equita/settimana.py. Uso (cartella desktop): python tests/test_minimi451_motore.py
  1) minimi fissi possibili insieme: orario COMPLETO, niente cambia;
  2) minimi fissi impossibili insieme: l'orario esce lo stesso, con tutte le ore di contratto e la cassa fissa sempre coperta;
     le ore mancate sono elencate e coincidono con un riconteggio indipendente sui turni;
  3) ricerca piena senza risposta (simulata) ma minimi possibili: il secondo tentativo li copre tutti ed e' COMPLETO.
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
import settimana  # noqa: E402
from comune import E  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = E.DAYS
tm = E._parse_time


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def reparto(nome, n, cassa=False):
    return {'nome': nome, 'solo_cassa': cassa, 'v395': True, 'modalita_v95': 'soft', 'vincolo_min_attivo': True,
            'segue_curva_ingressi': True, 'obl_rigide_v395': True, 'festivi_v95': [], 'min': 0, 'target': 0,
            'presidio_ore_attivo': False, 'presidio_ore': {}, 'ore_dal': '', 'ore_al': '',
            'fasce_v95': {d: [{'dal': '', 'al': '', 'min': n, 'des': n, 'obl': n}] for d in DAYS}}


def dati(scarpe, secs=40):
    d = settimana.base()
    d['gruppi_presidio'] = [reparto('CASSA', 1, True), reparto('SCARPE', scarpe)]
    for e in d['dipendenti']:
        e['gruppo_presidio'] = 'SCARPE'
        e['reparti_abilitati'] = ['SCARPE', 'CASSA']
    d['config'].update(tempo_max_a_s=int(secs * SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    return d


def mancano(d, out, nome, n):
    """Riconteggio indipendente: ore-persona sotto n nel reparto, dai turni scritti nel risultato. Un quarto d'ora senza
    reparto scritto vale per il reparto abituale (come nel programma)."""
    casa = {e['nome']: e['gruppo_presidio'] for e in d['dipendenti']}

    def dove(r, t):
        for s in r.get('reparti_assegnati') or []:
            if tm(s.get('dal') or s.get('da')) <= t < tm(s.get('al') or s.get('a')):
                return str(s.get('gruppo') or s.get('reparto') or '').upper()
        return casa.get(r.get('nome'))
    tot = 0
    for g in DAYS:
        rng = E._day_open_range(d, g)
        for t in range(rng[0], rng[1], 15) if rng else ():
            c = sum(1 for r in out['turni'].get(g) or [] if r.get('nome') and not r.get('causale') and dove(r, t) == nome
                    and any(a <= t < b for a, b in E._diag_segments_from_row(r)))
            tot += max(0, n - c)
    return tot / 4


def ore(out):
    return sum(E._row_minutes(r) for L in out['turni'].values() for r in L if r.get('nome')) / 60


d = dati(1)
o = E.run_scheduler(copy.deepcopy(d))
ok(o['esito_v93']['codice'] == 'COMPLETO' and not o['esito_v93'].get('minimi_fissi_mancati'), 'minimi possibili: orario completo')
ok(mancano(d, o, 'SCARPE', 1) == 0 and mancano(d, o, 'CASSA', 1) == 0, 'minimi possibili: nessuna ora mancata')
contratto = ore(o)

d = dati(5)
o = E.run_scheduler(copy.deepcopy(d))
e = o['esito_v93']
m = e.get('minimi_fissi_mancati') or {}
ok(e['codice'] == 'PARZIALE' and e['importabile'], 'minimi impossibili insieme: l\'orario esce')
ok(abs(ore(o) - contratto) < 0.01, f'ore di contratto intere ({ore(o)})')
ok(mancano(d, o, 'CASSA', 1) == 0, 'la cassa fissa resta sempre coperta')
ok(abs(m.get('ore_persona', -1) - mancano(d, o, 'SCARPE', 5)) < 0.01, f'ore mancate dichiarate {m.get("ore_persona")} = riconteggio {mancano(d, o, "SCARPE", 5)}')
ok(abs(sum(f['mancano'] * (tm(f['a']) - tm(f['da'])) for f in m['fasce']) / 60 - m['ore_persona']) < 0.01, 'le fasce elencate danno lo stesso totale')
ok('minimi fissi' in e['messaggio'] and 'SCARPE' in e['messaggio'], e['messaggio'])
# il minimo teorico: chi non sta in cassa puo' solo stare a Scarpe
teorico = sum((E._day_open_range(d, g)[1] - E._day_open_range(d, g)[0]) / 60 * 6 for g in DAYS if E._day_open_range(d, g)) - ore(o)
ok(m['ore_persona'] <= teorico + 2, f'ore mancate {m["ore_persona"]} vicine al minimo teorico {teorico}')

base, n = E._run_scheduler_v63_base, [0]


def senza_risposta(p, **k):
    n[0] += 1
    return {'solver_status': 'UNKNOWN', 'diagnostics': {}} if n[0] == 1 else base(p, **k)


E._run_scheduler_v63_base = senza_risposta
d = dati(1)
o = E.run_scheduler(copy.deepcopy(d))
E._run_scheduler_v63_base = base
ok(n[0] == 2 and o['esito_v93']['codice'] == 'COMPLETO' and o['solver_solution_mode'] == 'A_COMPLETA', 'ricerca piena senza risposta: il secondo tentativo copre tutti i minimi')
ok(mancano(d, o, 'SCARPE', 1) == 0, 'e nessuna ora manca')
