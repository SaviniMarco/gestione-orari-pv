"""Audit equita' e rotazioni (dati SINTETICI): funzioni comuni.

Non modifica il prodotto: carica il motore Colab cosi' com'e' e classifica i turni in uscita.
Classificazione usata SOLO per misurare (proposta di definizione condivisa, vedi report):
  - spezzato   : almeno due segmenti con pausa >= soglia_conteggio_spezzato_min (120')  [= _v62/calcRot63 del programma]
  - mattina    : turno continuato che termina entro le 15:00
  - pomeriggio : turno continuato che inizia dalle 13:00
  - intermedio : altro turno continuato
  - apertura   : inizio <= apertura del giorno; chiusura: fine >= chiusura del giorno (si sovrappongono alle precedenti)
"""
import copy, importlib.util, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402

DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
_p = next((ROOT / 'solver').glob('*.py'))
_sp = importlib.util.spec_from_file_location('motore', _p)
E = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(E)


def tm(s):
    if not s:
        return None
    h, m = str(s)[:5].split(':')
    return int(h) * 60 + int(m)


def segs(r):
    out = []
    for a, b in (('e1', 'u1'), ('e2', 'u2'), ('e3', 'u3'), ('e4', 'u4')):
        x, y = tm(r.get(a)), tm(r.get(b))
        if x is not None and y is not None and y > x:
            out.append((x, y))
    return sorted(out)


def classify(r, open_m, close_m, soglia=120):
    s = segs(r)
    if not s or (r.get('causale') or '').strip():
        return None
    gap = max([s[i + 1][0] - s[i][1] for i in range(len(s) - 1)] or [0])
    c = {'ore': sum(b - a for a, b in s) / 60.0}
    if len(s) > 1 and gap >= soglia:
        c['tipo'] = 'spezzato'
    elif s[-1][1] <= 15 * 60:
        c['tipo'] = 'mattina'
    elif s[0][0] >= 13 * 60:
        c['tipo'] = 'pomeriggio'
    else:
        c['tipo'] = 'intermedio'
    c['apertura'] = s[0][0] <= open_m
    c['chiusura'] = s[-1][1] >= close_m
    return c


def counts(inp, out):
    """Conteggi per persona dell'orario in uscita (turni bloccati/manuali inclusi, come li restituisce il motore)."""
    cfg = inp['config']
    res = {}
    for e in inp['dipendenti']:
        res[e['nome']] = {'mattina': 0, 'pomeriggio': 0, 'spezzato': 0, 'intermedio': 0, 'apertura': 0, 'chiusura': 0,
                          'sabato': 0, 'domenica': 0, 'ore': 0.0, 'giorni': 0}
    for d in DAYS:
        if (cfg.get('chiuso_gg') or {}).get(d):
            continue
        o, c = tm(cfg['apertura_gg'][d]), tm(cfg['chiusura_gg'][d])
        for r in (out.get('turni') or {}).get(d, []) or []:
            k = classify(r, o, c)
            if not k or r.get('nome') not in res:
                continue
            x = res[r['nome']]
            x[k['tipo']] += 1; x['ore'] += k['ore']; x['giorni'] += 1
            x['apertura'] += k['apertura']; x['chiusura'] += k['chiusura']
            x['sabato'] += d == 'SAB'; x['domenica'] += d == 'DOM'
    return res


def solve(inp, t=15, workers=2, seed=None):
    d = copy.deepcopy(inp)
    d['config'].update(tempo_max_a_s=t, n_workers=workers)
    if seed is not None:
        d['config'].setdefault('solver_strategy', {})['random_seed'] = seed
    return E.run_scheduler(d, allow_overtime=False, solution_label='A')
