"""AU-01 (audit 13/12), test 13: generazione automatica con riassortimento in preapertura e chiavi (dati SINTETICI).

Uso (cartella desktop): python tests/test_au_chiavi_motore.py
Stesso negozio e attività di test_ev_motore_fuori.py (09-20, RIASSORTIMENTO MAR 08-09 2 persone, CARICO GIO 08:30-09:30),
ma le chiavi d'apertura le hanno solo MARCO, FT1 e FT2 e MARIO (senza chiavi) è «obbligatorio» al carico di GIO (FT2 non abilitato alle attività, quindi non può entrare prima
delle 09). Prima della correzione il motore controllava le chiavi solo alle 09:00: alle 08:00 potevano entrare due persone
senza chiavi. Ora al primo ingresso di ogni giorno deve esserci chi può aprire.
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import settimana  # noqa: E402
from comune import E  # noqa: E402
import types  # noqa: E402

# Helper e attività di test_ev_motore_fuori.py (copiati: importarlo eseguirebbe anche le sue prove del motore)
_src = (ROOT / 'tests' / 'test_ev_motore_fuori.py').read_text(encoding='utf-8')
T = types.SimpleNamespace(settimana=settimana, os=os, copy=copy)
exec(_src[_src.index('SCALE ='):_src.index('def run(block)')], T.__dict__)

KEYS = {'MARCO SINTETICO', 'FT1 SINTETICO', 'FT2 SINTETICO'}


def run():
    d = T.settimana.base()
    for e in d['dipendenti']:
        e['chiavi_apertura'] = e['nome'] in KEYS
        if e['nome'] == 'LUCA SINTETICO':
            e['indisponibile_settimana'] = ['MAR']
    d['apertura_min_chiavi'] = 1
    d['attivita_v100'] = copy.deepcopy(T.BLOCK)
    # MARIO (senza chiavi) obbligatorio al carico di GIO 08:30: senza il vincolo al primo ingresso entrava da solo
    next(b for b in d['attivita_v100'] if b['id'] == 'att-c')['obbligatori'] = ['MARIO SINTETICO']
    d['config'].update(tempo_max_a_s=int(45 * T.SCALE), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '4') or 4))
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    return d, E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


inp, out = run()
es = out.get('esito_v93') or {}
T.ok(es.get('importabile'), f"chiavi solo a MARCO/FT1/FT2: orario importabile ({es.get('codice')})")
for g in T.DAYS:
    rows = [(r, T.segs(r)) for r in out['turni'].get(g) or [] if T.segs(r)]
    if not rows:
        continue
    first = min(s[0][0] for _, s in rows)
    at = [r['nome'] for r, s in rows if any(a <= first < b for a, b in s)]
    T.ok(any(n in KEYS for n in at), f"{g}: al primo ingresso delle {first // 60:02d}:{first % 60:02d} c'è chi apre ({', '.join(sorted(at))})")
mar = min(T.segs(r)[0][0] for r in out['turni']['MAR'] if T.segs(r))
gio = [n for r in out['turni']['GIO'] for n in [r['nome']] if T.segs(r) and T.segs(r)[0][0] == 510]
T.ok(gio and all(n in KEYS for n in gio), f'GIO 08:30: il carico lo fa chi ha le chiavi ({gio}), MARIO obbligatorio cede alla regola delle chiavi')
T.ok(mar == 480, 'MAR: il riassortimento in preapertura resta alle 08:00 (non spostato né tolto)')
for sl in range(480, 540, 15):
    T.ok(len(T.who_at(out, 'MAR', sl, 'att-r')) == 2, f'MAR {sl // 60:02d}:{sl % 60:02d} riassortimento con 2 persone')
T.ok(not [k for k in E._rc_key_shortages(inp, out)
          if k['tipo'] == 'CHIAVI_APERTURA'], 'mancanze chiavi d\'apertura nel risultato: nessuna')
import verifica_orario_v91 as ver  # noqa: E402
m = ver.evaluate(inp, out)
T.ok(not [k for k in m['chiavi_mancanti_dettaglio'] if k.startswith('CHIAVI_APERTURA')], 'verificatore indipendente: chiavi d\'apertura a posto')
tamper = copy.deepcopy(out)
for r in tamper['turni']['GIO']:
    if T.segs(r) and T.segs(r)[0][0] == 510:
        r['nome'] = 'MARIO SINTETICO' if r['nome'] != 'MARIO SINTETICO' else r['nome']
tamper['turni']['GIO'] = [r for r in tamper['turni']['GIO'] if not (r['nome'] == 'MARIO SINTETICO' and T.segs(r) and T.segs(r)[0][0] > 510)]
T.ok('CHIAVI_APERTURA GIO' in ver.evaluate(inp, tamper)['chiavi_mancanti_dettaglio'], 'caso negativo: MARIO senza chiavi primo alle 08:30 → il verificatore segnala CHIAVI_APERTURA GIO')
T.ok([k for k in E._rc_key_shortages(inp, tamper) if k['tipo'] == 'CHIAVI_APERTURA' and k['giorno'] == 'GIO' and k['ora'] == '08:30'], 'caso negativo: anche le mancanze del motore lo indicano (GIO 08:30)')
print('OK test_au_chiavi_motore')
