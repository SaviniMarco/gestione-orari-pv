"""Benchmark del motore Colab su organici sintetici (Fase 8).

Misura con un VERIFICATORE INDIPENDENTE (non usa le statistiche calcolate dal motore, tranne il
target ore netto per dipendente, la cui regola resta invariata tra le versioni):
  tempo alla prima soluzione valida, tempo totale, copertura minima generale e per reparto,
  copertura del fabbisogno (e Money Time), ore contrattuali, straordinari, equita' rotazioni,
  spezzati, cambi reparto, violazioni dei vincoli inderogabili, stabilita' in rigenerazione.

Uso:
  python bench_motore.py run --engine motore.py --scenario org10.json --time 90 --mode A --out res.json
"""
import argparse, copy, importlib.util, json, math, re, statistics, sys, time, pathlib, traceback

# Verificatore indipendente: fonte unica in solver/pilota/verifica_orario_v91.py (usata anche dal notebook Colab).
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'solver' / 'pilota'))
from verifica_orario_v91 import DAYS, ABS, tm, segments, opening, group_at, can_cover, group_min, evaluate  # noqa: E402,F401

# ───────────────────────────── esecuzione con cronometro ─────────────────────────────
TIMING = {'first_solution_wall': None, 'solves': []}


def install_timer(cp_model):
    base = cp_model.CpSolver
    if getattr(base, '_bench_timed', False):
        return

    class TimedSolver(base):
        _bench_timed = True

        def solve(self, model, solution_callback=None):  # Solve() di OR-Tools delega a solve()
            t0 = time.monotonic()
            self.parameters.log_search_progress = True
            self.parameters.log_to_stdout = False

            def on_log(line):
                if TIMING['first_solution_wall'] is None and re.match(r'^#\d+\s', line):
                    TIMING['first_solution_wall'] = time.monotonic()
            self.log_callback = on_log
            st = super().solve(model, solution_callback)
            TIMING['solves'].append({'status': self.status_name(st), 'wall_s': round(time.monotonic() - t0, 2)})
            if TIMING['first_solution_wall'] is None and self.status_name(st) in ('OPTIMAL', 'FEASIBLE'):
                TIMING['first_solution_wall'] = time.monotonic()
            return st
    cp_model.CpSolver = TimedSolver


def load_engine(path):
    spec = importlib.util.spec_from_file_location('motore_bench', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod



FALLBACK_MODES = ('A_CON_MANCANZE', 'A_CON_MANCANZE_EMERGENZA', 'B_CON_MANCANZE')


def completeness(m):
    """Orario completo = prodotto dal modello con tutti i vincoli richiesti (non dal ripiego) e confermato dal
    verificatore indipendente: 0 violazioni, minimi di negozio e di reparto rispettati in ogni fascia."""
    ok = (m.get('modalita') not in FALLBACK_MODES and m.get('stato') in ('OPTIMAL', 'FEASIBLE')
          and not m.get('violazioni') and not m.get('fasce_sotto_minimo') and not m.get('fasce_reparto_sotto_minimo'))
    m['orario_completo'] = bool(ok)
    # nel modello completo ogni soluzione rispetta tutti i vincoli richiesti: la prima soluzione e' gia' completa.
    m['tempo_prima_soluzione_completa_s'] = m.get('tempo_prima_soluzione_s') if ok else None
    return m


def sha(path):
    import hashlib
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()[:16]


def run(engine, scenario, time_s, mode, previous=None, freeze=None, warm=None, seed=None):
    mod = load_engine(engine)
    install_timer(mod.cp_model)
    inp = json.loads(pathlib.Path(scenario).read_text(encoding='utf-8'))
    data = copy.deepcopy(inp)
    data['config']['tempo_max_a_s'] = time_s
    data['config']['tempo_max_b_s'] = time_s
    data['config']['n_workers'] = 2
    data['config'].setdefault('solver_strategy', {})['n_workers'] = 2
    if seed is not None:
        data['config']['solver_strategy']['random_seed'] = int(seed)
    if freeze:
        data['config']['freeze_mode'] = freeze['mode']
        data['config']['reference_date'] = freeze['reference_date']
    if warm:  # come il notebook: la B parte dalla A (un motore che non conosce la chiave la ignora)
        data['_v91_warm_start'] = warm
    TIMING['first_solution_wall'] = None; TIMING['solves'] = []
    t0 = time.monotonic()
    if mode == 'B':
        data['config'].setdefault('straordinario_b_max_h', 2)
        out = mod.run_scheduler(data, allow_overtime=True, overtime_max_h=float(data['config'].get('straordinario_b_max_h', 2)), solution_label='B_STRAORDINARIO_EQUO')
    else:
        out = mod.run_scheduler(data, allow_overtime=False, solution_label='A')
    total = time.monotonic() - t0
    if freeze:
        out['_bench_frozen_days'] = sorted(mod._week_context(data)[2])
    data.pop('_v91_warm_start', None)
    out['_bench_ot_cap_h'] = float(data['config'].get('straordinario_b_max_h', 2)) if mode == 'B' else 0.0
    m = evaluate(data, out, previous=previous)
    m['tempo_totale_s'] = round(total, 2)
    m['tempo_prima_soluzione_s'] = None if TIMING['first_solution_wall'] is None else round(TIMING['first_solution_wall'] - t0, 2)
    m['chiamate_cp_sat'] = TIMING['solves']
    m['versione_motore'] = out.get('solver_engine_build') or out.get('solver_engine_version')
    completeness(m)
    import os, platform
    cpu = ''
    try:
        cpu = next(l.split(':', 1)[1].strip() for l in open('/proc/cpuinfo') if l.startswith('model name'))
    except Exception:
        pass
    m['condizioni'] = {'sha_scenario': sha(scenario), 'sha_motore': sha(engine), 'limite_s': time_s, 'n_workers': 2,
                       'seed': seed if seed is not None else 'predefinito CP-SAT', 'core_assegnati': sorted(os.sched_getaffinity(0)),
                       'cpu': cpu, 'python': platform.python_version(), 'ortools': getattr(__import__('ortools'), '__version__', '?'),
                       'b_parte_da_a': bool(warm)}
    return m, out


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['run', 'rescore'])
    ap.add_argument('--engine', required=True)
    ap.add_argument('--scenario', required=True)
    ap.add_argument('--time', type=float, default=60)
    ap.add_argument('--mode', default='A', choices=['A', 'B'])
    ap.add_argument('--out', required=True)
    ap.add_argument('--save-output')
    ap.add_argument('--previous')
    ap.add_argument('--freeze-ref')
    ap.add_argument('--warm-from')
    ap.add_argument('--seed', type=int)
    a = ap.parse_args()
    if a.cmd == 'rescore':  # ricalcola le metriche da un output salvato, conservando i tempi misurati
        old = json.loads(pathlib.Path(a.out).read_text())
        inp = json.loads(pathlib.Path(a.scenario).read_text())
        outp = json.loads(pathlib.Path(a.save_output).read_text())
        prev = json.loads(pathlib.Path(a.previous).read_text())['turni'] if a.previous else None
        outp['_bench_ot_cap_h'] = float(inp['config'].get('straordinario_b_max_h', 2)) if old.get('soluzione') == 'B' else 0.0
        m = evaluate(inp, outp, previous=prev)
        for k in ('tempo_totale_s', 'tempo_prima_soluzione_s', 'chiamate_cp_sat', 'versione_motore', 'scenario', 'motore', 'limite_s', 'soluzione', 'condizioni'):
            if k in old:
                m[k] = old[k]
        completeness(m)
        pathlib.Path(a.out).write_text(json.dumps(m, ensure_ascii=False, indent=1))
        sys.exit(0)
    prev = json.loads(pathlib.Path(a.previous).read_text())['turni'] if a.previous else None
    freeze = {'mode': 'fino_oggi', 'reference_date': a.freeze_ref} if a.freeze_ref else None
    try:
        warm = None
        if a.warm_from and pathlib.Path(a.warm_from).exists():
            warm = json.loads(pathlib.Path(a.warm_from).read_text()).get('turni')
        metrics, output = run(a.engine, a.scenario, a.time, a.mode, previous=prev, freeze=freeze, warm=warm, seed=a.seed)
    except Exception as ex:  # il benchmark registra anche i crash
        metrics, output = {'errore': repr(ex), 'traceback': traceback.format_exc()}, None
    metrics.update(scenario=pathlib.Path(a.scenario).stem, motore=pathlib.Path(a.engine).name, limite_s=a.time, soluzione=a.mode)
    pathlib.Path(a.out).write_text(json.dumps(metrics, ensure_ascii=False, indent=1))
    if a.save_output and output is not None:
        pathlib.Path(a.save_output).write_text(json.dumps(output, ensure_ascii=False, default=str))
    print(json.dumps({k: metrics.get(k) for k in ('scenario', 'soluzione', 'stato', 'modalita', 'tempo_prima_soluzione_s', 'tempo_totale_s',
                                                   'copertura_minima_pct', 'copertura_reparti_pct', 'copertura_fabbisogno_pct',
                                                   'copertura_money_time_pct', 'dipendenti_ore_esatte_pct', 'violazioni', 'indice_qualita', 'errore')}, ensure_ascii=False))
