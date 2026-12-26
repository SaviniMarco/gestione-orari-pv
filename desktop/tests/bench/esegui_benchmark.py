"""Esegue il benchmark completo di un motore e salva i risultati (Fase 8).

Ogni prova gira in un processo separato vincolato a 2 core (come una sessione Colab gratuita, 2 vCPU),
due prove alla volta su core distinti. Stessi input e stessi limiti di tempo per ogni motore.

Uso: python esegui_benchmark.py <motore.py> <etichetta> <cartella_scenari> <cartella_risultati> [--solo org07,org10] [--soluzioni A,B]
"""
import argparse, json, os, pathlib, subprocess, sys, threading, queue

HERE = pathlib.Path(__file__).resolve().parent
# Limite di tempo per taglia (secondi): proporzionato alla complessita', molto sotto i 25 minuti di Colab.
BUDGET = {'org05': 120, 'org07': 120, 'org10': 120, 'org13': 150, 'org15': 180, 'org20': 210, 'org25': 240, 'org30': 270, 'org33': 270, 'org40': 300,
          'org07_cassa_insufficiente': 60, 'org10_blocco_incoerente': 60}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('engine'); ap.add_argument('label'); ap.add_argument('scenari'); ap.add_argument('risultati')
    ap.add_argument('--solo', default=''); ap.add_argument('--soluzioni', default='A,B'); ap.add_argument('--paralleli', type=int, default=2)
    ap.add_argument('--fattore-tempo', type=float, default=1.0)
    ap.add_argument('--seed', type=int)
    ap.add_argument('--primo-core', type=int, default=0, help='per far girare due serie insieme su core diversi')
    a = ap.parse_args()
    out = pathlib.Path(a.risultati); out.mkdir(parents=True, exist_ok=True)
    scen = sorted(pathlib.Path(a.scenari).glob('org*.json'))
    if a.solo:
        keep = set(a.solo.split(','))
        scen = [s for s in scen if s.stem in keep]
    jobs = queue.Queue()
    for s in scen:
        # A e B dello stesso scenario nello stesso processo in sequenza: la B parte dalla A, come nel notebook.
        sols = [x for x in a.soluzioni.split(',') if not ('_' in s.stem and x == 'B')]  # varianti diagnostiche: solo A
        jobs.put((s, sols))
    ncpu = os.cpu_count() or 2
    cores = [f'{(a.primo_core + 2 * i) % ncpu},{(a.primo_core + 2 * i + 1) % ncpu}' for i in range(a.paralleli)]

    def worker(core):
        while True:
            try:
                s, sols = jobs.get_nowait()
            except queue.Empty:
                return
            t = BUDGET.get(s.stem, 120) * a.fattore_tempo
            for sol in sols:
                base = out / f'{a.label}_{s.stem}_{sol}'
                cmd = ['taskset', '-c', core, sys.executable, str(HERE / 'bench_motore.py'), 'run', '--engine', a.engine, '--scenario', str(s),
                       '--time', str(t), '--mode', sol, '--out', str(base) + '.json', '--save-output', str(base) + '_output.json']
                if a.seed is not None:
                    cmd += ['--seed', str(a.seed)]
                if sol == 'B':
                    cmd += ['--warm-from', str(out / f'{a.label}_{s.stem}_A_output.json')]
                r = subprocess.run(cmd, capture_output=True, text=True, timeout=t * 3 + 300)
                print(r.stdout.strip() or r.stderr[-800:], flush=True)

    th = [threading.Thread(target=worker, args=(c,)) for c in cores]
    [t.start() for t in th]; [t.join() for t in th]


if __name__ == '__main__':
    main()
