"""Esperimenti A e B del pacchetto 17/12 (revisione straordinaria). Dati SINTETICI (tests/fixtures/rs_negozio_seed.js).
Uso: python tests/bench/esperimenti_ab.py CARTELLA_INPUT OUT.json [secondi] [semi]
CARTELLA_INPUT contiene n<N>_input.json (file per Colab esportato dal programma) e n<N>_base.json (risultato del motore
sulla stessa settimana = orario pubblicato). Varianti (opzioni sperimentali del motore, spente di default):
  R0 riferimento · R1 stabilita' come ultimo livello · R2 partenza dalla curva · R3 = R1+R2.
B (R0 vs R2): input originale. A (R0 vs R1): settimana pubblicata + malattia di una persona per 2 giorni."""
import sys, json, glob, os, copy, time, importlib.util
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('eng', glob.glob(os.path.join(HERE, '..', '..', 'solver', 'presidio_scheduler_engine_v74_*.py'))[0])
eng = importlib.util.module_from_spec(spec); spec.loader.exec_module(eng)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
FLAGS = {'R0': {}, 'R1': {'sperimentale_stabilita_livello': True}, 'R2': {'sperimentale_partenza_curva': True},
         'R3': {'sperimentale_stabilita_livello': True, 'sperimentale_partenza_curva': True},
         'R1b': {'sperimentale_stabilita_prima_del_fabbisogno': True}}
PARTS = os.environ.get('GOPV_AB_PARTS', 'B,A').split(',')
A_VARS = os.environ.get('GOPV_AB_AVAR', 'R0,R1').split(',')

def tm(s):
    h, m = map(int, s.split(':')); return h * 60 + m

def segs(r):
    return [(tm(r[a]), tm(r[b])) for a, b in (('e1', 'u1'), ('e2', 'u2'), ('e3', 'u3'), ('e4', 'u4')) if r.get(a) and r.get(b)]

def plan(out):
    t = out.get('turni') or {}
    res = {}
    for d in DAYS:
        for r in t.get(d) or []:
            if r.get('nome') and r.get('e1'):
                res.setdefault(r['nome'], {})[d] = sorted(segs(r))
    return res

def minutes(sg):
    s = set()
    for a, b in sg:
        s.update(range(a, b))
    return s

def disruption(base, new, skip):
    people, days, mins = set(), 0, 0
    for n in set(base) | set(new):
        if n in skip:
            continue
        for d in DAYS:
            a, b = minutes(base.get(n, {}).get(d, [])), minutes(new.get(n, {}).get(d, []))
            if a != b:
                people.add(n); days += 1; mins += len(a ^ b)
    return {'persone': len(people), 'giorni': days, 'minuti': mins}

def run(data, flags, secs, seed):
    d = copy.deepcopy(data)
    d['config'].update(tempo_max_a_s=int(secs), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '2')), **flags)
    d['config'].setdefault('solver_strategy', {})['random_seed'] = seed
    t0 = time.time(); out = eng.run_scheduler(d, allow_overtime=False, solution_label='A'); wall = time.time() - t0
    es = out.get('esito_v93') or {}
    sc = es.get('scoperture') or {}
    return out, {'codice': es.get('codice'), 'stato': es.get('stato_ricerca_completa'), 'primo_s': es.get('primo_orario_completo_s'),
                 'tempo_s': round(wall, 1), 'ore': es.get('ore_assegnate'), 'scoperture': sc,
                 'regole': {k: v for k, v in ((out.get('ottimizzazione_v91') or {}).get('regole_applicate') or {}).items() if k.startswith(('partenza', 'stabilita_livello', 'preferiti'))}}

def main():
    src, outp = sys.argv[1], sys.argv[2]
    secs = int(sys.argv[3]) if len(sys.argv) > 3 else 60
    seeds = [int(x) for x in (sys.argv[4] if len(sys.argv) > 4 else '1,2,3').split(',')]
    sizes = [int(x) for x in os.environ.get('GOPV_AB_SIZES', '7,13,25').split(',')]
    R = {'secondi': secs, 'semi': seeds, 'B': [], 'A': []}
    for n in sizes:
        data = json.load(open(os.path.join(src, f'n{n}_input.json')))
        base_out = json.load(open(os.path.join(src, f'n{n}_base.json')))
        for seed in (seeds if 'B' in PARTS else []):
            for v in ('R0', 'R2'):
                _, m = run(data, FLAGS[v], secs, seed); m.update(n=n, seed=seed, variante=v); R['B'].append(m); print('B', json.dumps(m), flush=True)
        if 'A' not in PARTS:
            continue
        # A: pubblicata = base; malattia 2 giorni (MAR, MER) della prima persona non responsabile con turno quei giorni
        base = plan(base_out)
        emps = data['dipendenti']
        sick = next((e['nome'] for e in emps if not e.get('chiavi_apertura') and all(d in base.get(e['nome'], {}) for d in ('MAR', 'MER'))), None)
        if not sick:
            R['A'].append({'n': n, 'esito': 'BLOCKED', 'causa': 'nessuna persona con turno MAR e MER'}); continue
        d2 = copy.deepcopy(data)
        pref = {}
        for nome, days in base.items():
            for d, sg in days.items():
                row = {'nome': nome, 'fonte_stabilita': 'pubblicata', 'solver_mode': 'preferred'}
                for i, (a, b) in enumerate(sg[:4]):
                    row[f'e{i+1}'] = f'{a//60:02d}:{a%60:02d}'; row[f'u{i+1}'] = f'{b//60:02d}:{b%60:02d}'
                pref.setdefault(d, []).append(row)
        d2['turni_manual_preferred'] = pref
        for e in d2['dipendenti']:
            if e['nome'] == sick:
                # come il programma: giorni indisponibili + motivo (assenza retribuita: le ore dovute scendono)
                e['dettaglio_indisponibilita'] = (e.get('dettaglio_indisponibilita') or []) + [{'giorno': 'MAR', 'motivo': 'MALATTIA'}, {'giorno': 'MER', 'motivo': 'MALATTIA'}]
                e['indisponibile_settimana'] = sorted(set((e.get('indisponibile_settimana') or []) + ['MAR', 'MER']))
        for seed in seeds:
            for v in A_VARS:
                out, m = run(d2, FLAGS[v], secs, seed)
                pl = plan(out)
                m.update(n=n, seed=seed, variante=v, malato=sick, cambi=disruption(base, pl, {sick}),
                         malato_lavora=[d for d in ('MAR', 'MER') if pl.get(sick, {}).get(d)])
                R['A'].append(m); print('A', json.dumps(m), flush=True)
    json.dump(R, open(outp, 'w'), indent=1)

if __name__ == '__main__':
    main()
