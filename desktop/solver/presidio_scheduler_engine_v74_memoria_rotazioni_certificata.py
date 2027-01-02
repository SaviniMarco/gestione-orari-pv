#@title ② Motore di calcolo (codice nascosto: non serve aprirlo)
# v74 memory-rotation certified solver. Compatibile con payload v61-v74; regole configurabili,
# assenze/indisponibilita protette, permessi orari normalizzati, fallback parziale
# esplicito e diagnostica delle mancanze.



import ctypes, gc, json, math, datetime, copy, re, time, threading
from zoneinfo import ZoneInfo
from collections import defaultdict
from ortools.sat.python import cp_model

DAYS = ['LUN','MAR','MER','GIO','VEN','SAB','DOM']


def _apply_solver_strategy_params(solver, cfg):
    """v61: applica parametri CP-SAT configurabili in modo sicuro.
    I campi sconosciuti vengono ignorati per compatibilità con versioni OR-Tools diverse.
    """
    strategy = (cfg or {}).get('solver_strategy') or {}
    def safe_set(attr, value):
        try:
            setattr(solver.parameters, attr, value)
        except Exception:
            pass
    if 'random_seed' in strategy:
        try: safe_set('random_seed', int(strategy.get('random_seed') or 0))
        except Exception: pass
    if 'relative_gap_limit' in strategy:
        try: safe_set('relative_gap_limit', float(strategy.get('relative_gap_limit') or 0.0))
        except Exception: pass
    if strategy.get('stop_after_first_feasible') is True or strategy.get('stop_after_first_solution') is True:
        safe_set('stop_after_first_solution', True)
    if strategy.get('enable_presolve') is False:
        safe_set('cp_model_presolve', False)
    if strategy.get('log_progress') is True:
        safe_set('log_search_progress', True)
    return solver



# ═══════════════════════════════════════════════════════════════════════
# v91 — OTTIMIZZAZIONE GERARCHICA (lessicografica) E PUNTO DI PARTENZA
# ═══════════════════════════════════════════════════════════════════════
# Livello 1 «obblighi»: mancanze sui minimi resi non obbligatori, ore contrattuali, limiti di legge/contratto
#                      impostati come preferibili (riposi, ore giorno, spezzati, giorni consecutivi, ore cassa).
# Livello 6 «da_evitare» (D-408, tra 1 e 2): indisponibilita' «da evitare se possibile», presente solo se ce ne sono.
# Livello 2 «fabbisogno»: copertura della curva ingressi e del Money Time, obiettivi di reparto, massimi, costo straordinari.
# Livello 3 «qualita'»: equita' rotazioni, continuita' reparti, spezzati, stabilita', modelli A/B/C, riposi consecutivi.
# Ogni livello e' ottimizzato tenendo fermo il risultato dei livelli precedenti, ripartendo dalla soluzione trovata.
# Con solver_strategy.obiettivo = 'pesato' si torna alla somma pesata unica delle versioni precedenti.
_V91_TIER_SHARE = {1: 0.35, 2: 0.40, 4: 0.15, 3: 0.25, 5: 0.10, 6: 0.25, 7: 0.20}
_V91_TIER_NAMES = {1: 'obblighi', 2: 'fabbisogno', 4: 'equita', 3: 'qualita', 5: 'stabilita', 6: 'da_evitare', 7: 'spezzati'}
# Livello 7 «spezzati» (D-417, tra equita' e qualita'): giornate spezzate, prima un termine tra tanti dell'ultimo livello che
# restava senza tempo (primo calcolo vero 23/12: circa meta' evitabili). Copertura ed equita' gia' raggiunte non cambiano.
# v96 (D-143): livello «equita'» tra fabbisogno e qualita'. Con il fabbisogno gia' fissato decide CHI lavora sabato,
# domenica, mattina, pomeriggio, spezzato a parita' di copertura: prima questi termini erano pochi punti in un obiettivo
# da decine di migliaia e il solver li trascurava.


def _v91_hierarchical(cfg):
    strategy = (cfg or {}).get('solver_strategy') or {}
    return str(strategy.get('obiettivo') or (cfg or {}).get('obiettivo_v91') or 'gerarchico').strip().lower() != 'pesato'


def _v97_cpu_disponibili():
    """BUG-351: CPU davvero utilizzabili dal processo = minimo tra CPU assegnate (affinita') e quota del contenitore
    (cgroup v2 cpu.max / v1 cfs_quota). os.cpu_count() da solo vede tutte le CPU dell'host anche in un contenitore da 2."""
    import os
    try:
        n = len(os.sched_getaffinity(0))
    except Exception:
        n = os.cpu_count() or 1
    quota = None
    try:
        q, per = open('/sys/fs/cgroup/cpu.max').read().split()[:2]
        if q != 'max':
            quota = float(q) / float(per)
    except Exception:
        try:
            q = float(open('/sys/fs/cgroup/cpu/cpu.cfs_quota_us').read().strip())
            per = float(open('/sys/fs/cgroup/cpu/cpu.cfs_period_us').read().strip())
            if q > 0 and per > 0:
                quota = q / per
        except Exception:
            pass
    if quota:
        n = min(n, max(1, int(math.floor(quota + 1e-9))))
    # Alcuni contenitori (es. executor Docker di CircleCI) mostrano tutte le CPU dell'host e non espongono la quota:
    # il limite si dichiara con GOPV_SOLVER_MAX_THREADS (= CPU della risorsa scelta).
    try:
        env_max = int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '') or 0)
        if env_max > 0:
            n = min(n, env_max)
    except Exception:
        pass
    return max(1, int(n))


def _v91_workers_richiesti(cfg):
    try:
        req = int((cfg or {}).get('n_workers') or ((cfg or {}).get('solver_strategy') or {}).get('n_workers') or 8)
    except Exception:
        req = 8
    return max(1, req)


def _v91_workers(cfg):
    """Thread CP-SAT: quelli richiesti dal programma (default 2 = vCPU di una sessione Colab gratuita), mai meno di 1
    e (BUG-351) mai piu' delle CPU disponibili: 4 thread su 2 CPU dimezzano la velocita' di ogni thread e nel test
    a 120 s il primo orario completo non arrivava (minimi 0-88%), con 2 thread arriva in ~45 s (minimi 100%)."""
    # v99.8 (D-452): mai un solo ramo di ricerca. Con una CPU sola e un ramo il primo orario non arrivava in 25 minuti, con due
    # rami sulla stessa CPU arriva in 1-3 minuti.
    return max(1, min(_v91_workers_richiesti(cfg), max(2, _v97_cpu_disponibili())))


def _v91_new_solver(cfg, time_s):
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(max(1.0, time_s))
    solver.parameters.num_search_workers = _v91_workers(cfg)
    _apply_solver_strategy_params(solver, cfg)
    return solver


def _v91_set_hint_from(model, solver):
    try:
        proto = model.Proto()
        values = list(solver.ResponseProto().solution)[:len(proto.variables)]  # la ripartenza (D-418) ha variabili in piu' in coda
        if len(values) != len(proto.variables):
            return False
        model.ClearHints()
        proto.solution_hint.vars.extend(range(len(values)))
        proto.solution_hint.values.extend(values)
        return True
    except Exception:
        return False


def _v452_libera_memoria():
    """Restituisce al sistema la memoria delle ricerche gia' chiuse: in 25 minuti sono decine e il processo arrivava a 6,5 GB
    (Colab gratuito ne ha circa 12). Non cambia la ricerca; dove non e' disponibile non fa niente."""
    try:
        gc.collect()
        ctypes.CDLL('libc.so.6').malloc_trim(0)
    except Exception:
        pass


def _to_float_v451(v):
    try:
        return float(v or 0)
    except Exception:
        return 0.0


class _V91FirstSolution(cp_model.CpSolverSolutionCallback):
    """Registra l'istante (time.monotonic) della prima soluzione: nel modello con tutti i vincoli richiesti la prima
    soluzione e' il primo orario completo. Solo lettura: non cambia la ricerca."""

    def __init__(self):
        super().__init__()
        self.t = None

    def on_solution_callback(self):
        if self.t is None:
            self.t = time.monotonic()
        try:
            _V96.on_solution(self)  # v96: monitoraggio reale (solo lettura)
        except Exception:
            pass


# ═══════════════════════════════════════════════════════════════════════
# v96 — MONITORAGGIO REALE, ARRESTO INTELLIGENTE E INTERRUZIONE CONTROLLATA (D-124..D-126)
# ═══════════════════════════════════════════════════════════════════════
# Ogni Solve del motore passa da _V96.solve(): una callback CP-SAT (on_solution_callback) registra le soluzioni reali
# (tempo, obiettivo del livello, indicatori di copertura letti dalle variabili del modello). Nessuna percentuale
# inventata: il tempo usato e la qualita' della soluzione sono misure separate.
# Arresto (config.arresto_v96): una ricerca con almeno una soluzione si ferma quando, dopo il tempo minimo di
# ottimizzazione dalla prima soluzione completa, l'obiettivo non migliora di almeno soglia_pct per stallo_s secondi.
# Senza arresto_v96 (o modalita' approfondita) il comportamento e' quello della v95 (tutto il tempo impostato).
# Interruzione controllata: request_stop() ferma la ricerca in corso con StopSearch e salta i livelli successivi;
# l'orario gia' trovato viene completato e verificato come al solito (nessuna soluzione persa).
class _V96Monitor:
    MAX_TIMELINE = 240

    def __init__(self):
        self.lock = threading.Lock()
        self.active = []
        self.stop_requested = False
        self.stop_reason = None
        self.policy = {}
        self.reset()

    def reset(self, label='', policy=None, meta=None):
        with self.lock:
            self.label = label
            self.policy = dict(policy or {})
            self.meta = dict(meta or {})
            self.t0 = time.monotonic()
            self.phase = ''
            self.tier = ''
            self.timeline = []
            self.solutions = 0
            self.improvements = 0
            self.first_complete = None
            self.last = None
            self.last_improvement_t = None
            self.stops = []
            self.overhead = 0.0
            self.ctx = None
            self.limit_s = None
            self._solve = None
            self._last_metrics_t = -1.0
            self.stop_requested = False
            self.stop_reason = None
            self.finished = False

    # --- contesto fornito da _solve: variabili di copertura per gli indicatori ---
    def set_context(self, phase, cover, hard_min, curve, money, slots, day_slots, gran, limit_s):
        with self.lock:
            self.phase = str(phase or '')
            # D-451: il tempo trascorso e' di tutto il calcolo, quindi anche il limite (prima «25 min su 9 min 37 s»)
            self.limit_s = max(float(limit_s or 0), _to_float_v451(self.meta.get('tempo_max_s')))
            keys = [(d, sl) for d in DAYS for sl in sorted(day_slots.get(d, set())) if (d, sl) in cover]
            self.ctx = {'cover': cover, 'keys': keys, 'hard': {k: int(hard_min[k[0]][k[1]]) for k in keys},
                        'target': {k: int(round(float(curve[k[0]][k[1]]))) for k in keys},
                        'money': set(k for k in keys if k in (money or set())), 'gran': gran}

    def set_tier(self, name):
        self.tier = str(name or '')

    def is_strict(self):
        return 'MANCANZE' not in self.phase.upper() and 'MINIMI' not in self.phase.upper() and 'EMERGENZA' not in self.phase.upper()

    def metrics(self, cb):
        c = self.ctx
        if not c:
            return {}
        vals = {k: int(cb.Value(c['cover'][k])) for k in c['keys']}
        tot_t = sum(t for t in c['target'].values() if t > 0)
        got_t = sum(min(vals[k], t) for k, t in c['target'].items() if t > 0)
        mon = [k for k in c['money'] if c['target'][k] > 0]
        tot_m = sum(c['target'][k] for k in mon)
        got_m = sum(min(vals[k], c['target'][k]) for k in mon)
        return {
            'fasce_sotto_minimo': sum(1 for k in c['keys'] if vals[k] < c['hard'][k]),
            'fabbisogno_pct': round(100.0 * got_t / tot_t, 1) if tot_t else None,
            'money_time_pct': round(100.0 * got_m / tot_m, 1) if tot_m else None,
            'ore_presidio': round(sum(vals.values()) * c['gran'] / 60.0, 2),  # AU-05: ore a 2 decimali
        }

    # --- chiamato dalla callback CP-SAT a ogni soluzione ---
    def on_solution(self, cb):
        t_in = time.monotonic()
        try:
            with self.lock:
                now = t_in - self.t0
                sv = self._solve
                obj = None
                try:
                    obj = float(cb.ObjectiveValue())
                except Exception:
                    pass
                self.solutions += 1
                improved = False
                if sv is not None:
                    best = sv.get('best')
                    thr = float(self.policy.get('soglia_pct') or 0.0) / 100.0
                    if best is None or (obj is not None and obj - best > max(1e-9, abs(best) * thr)):
                        improved = True
                    if best is None or (obj is not None and obj > best):
                        sv['best'] = obj
                    if improved:
                        sv['last_improve'] = t_in
                    if sv.get('first') is None:
                        sv['first'] = t_in
                if improved:
                    self.improvements += 1
                    self.last_improvement_t = round(now, 1)
                need = self.first_complete is None and self.is_strict() or now - self._last_metrics_t >= 1.0
                m = self.metrics(cb) if need else (self.last or {}).get('indicatori', {})
                if need:
                    self._last_metrics_t = now
                point = {'t': round(now, 1), 'fase': self.phase, 'livello': self.tier, 'obiettivo': obj, 'indicatori': m}
                self.last = point
                if self.first_complete is None and self.is_strict():
                    self.first_complete = dict(point)
                if need and len(self.timeline) < self.MAX_TIMELINE:
                    self.timeline.append(point)
        finally:
            self.overhead += time.monotonic() - t_in

    # --- ogni ricerca CP-SAT del motore passa da qui ---
    def solve(self, solver, model, cb=None):
        cb = cb if cb is not None else _V91FirstSolution()
        if self.stop_requested:
            try:
                solver.parameters.stop_after_first_solution = True  # interrotto: si tiene la prima soluzione utile
            except Exception:
                pass
        sv = {'solver': solver, 'start': time.monotonic(), 'first': None, 'last_improve': None, 'best': None}
        with self.lock:
            self._solve = sv
            self.active.append(solver)
        done = threading.Event()
        watcher = threading.Thread(target=self._watch, args=(sv, done), daemon=True)
        watcher.start()
        try:
            return solver.Solve(model, cb)
        finally:
            done.set()
            with self.lock:
                if solver in self.active:
                    self.active.remove(solver)
                if self._solve is sv:
                    self._solve = None
            _v452_libera_memoria()

    def _watch(self, sv, done):
        stall = self.policy.get('stallo_s')
        min_after = float(self.policy.get('min_dopo_prima_s') or 0)
        while not done.wait(0.25):
            if self.stop_requested:
                self._stop(sv, self.stop_reason or 'interrotto dall\'utente')
                return
            if not stall or sv.get('first') is None or self.first_complete is None:
                continue
            now = time.monotonic()
            first_abs = self.t0 + float(self.first_complete['t'])
            if now - first_abs < min_after or now - sv['start'] < min(float(stall), 30.0):
                continue
            if now - (sv.get('last_improve') or sv['first']) >= float(stall):
                self._stop(sv, f'nessun miglioramento significativo da {int(stall)} s')
                return

    def _stop(self, sv, reason):
        try:
            sv['solver'].StopSearch()
        except Exception:
            pass
        with self.lock:
            self.stops.append({'t': round(time.monotonic() - self.t0, 1), 'fase': self.phase, 'livello': self.tier, 'motivo': reason})

    def request_stop(self, reason='interrotto dall\'utente'):
        with self.lock:
            self.stop_requested = True
            self.stop_reason = reason
            for s in list(self.active):
                try:
                    s.StopSearch()
                except Exception:
                    pass

    def snapshot(self):
        with self.lock:
            el = time.monotonic() - self.t0
            return {'soluzione': self.label, 'fase': self.phase, 'livello': self.tier, 'trascorso_s': round(el, 1),
                    'tempo_max_s': self.limit_s, 'soluzioni': self.solutions, 'miglioramenti': self.improvements,
                    'ultimo_miglioramento_s': self.last_improvement_t, 'prima_soluzione_completa': self.first_complete,
                    'ultima': self.last, 'arresti': list(self.stops), 'interrotto': self.stop_requested,
                    'timeline': list(self.timeline), 'meta': dict(self.meta), 'finito': self.finished}

    def summary(self):
        snap = self.snapshot()
        last_stop = (snap['arresti'] or [None])[-1]
        if self.stop_requested:
            motivo = self.stop_reason or 'interrotto dall\'utente'
        elif last_stop:
            motivo = last_stop['motivo']
        else:
            motivo = 'tempo massimo o ottimo dimostrato'
        return {'versione': 'v96', 'modalita': self.policy.get('modalita') or ('approfondita' if not self.policy.get('stallo_s') else 'personalizzata'),
                'politica': dict(self.policy), 'prima_soluzione_completa': snap['prima_soluzione_completa'], 'finale': snap['ultima'],
                'soluzioni': snap['soluzioni'], 'miglioramenti': snap['miglioramenti'], 'ultimo_miglioramento_s': snap['ultimo_miglioramento_s'],
                'arresto': {'motivo': motivo, 't': snap['trascorso_s']}, 'arresti_livelli': snap['arresti'],
                'overhead_s': round(self.overhead, 3), 'durata_s': snap['trascorso_s'], 'timeline': snap['timeline']}


_V96 = _V96Monitor()


def _v93_solve_first(model, cfg, planned_s, max_s):
    """v93: ricerca della PRIMA soluzione di un calcolo. Il livello ha la sua quota di tempo (planned_s), ma se a fine
    quota non ha ancora nessuna soluzione continua a cercare fino a max_s invece di arrendersi; appena ne trova una
    oltre la quota si ferma e lascia il tempo ai livelli successivi. Prima (v91) si fermava sempre a planned_s:
    misurato su un organico sintetico da 10 persone, a 10 s la prima soluzione arrivava a ~6 s ma il livello ne aveva
    3,5 -> orario vuoto (docs/AUDIT_EQUITA_ROTAZIONI.md, AE-13)."""
    planned_s = max(1.0, float(planned_s))
    max_s = max(planned_s, float(max_s))
    solver = _v91_new_solver(cfg, max_s)
    first = _V91FirstSolution()
    t0 = time.monotonic()
    done = threading.Event()

    # Se la prima soluzione arriva oltre la quota, la si migliora ancora per una breve finestra (meta' della quota,
    # almeno 2 s): la prima soluzione di CP-SAT e' spesso molto povera (poche persone con turni).
    window = max(2.0, 0.5 * planned_s)

    def _watch():
        while not done.wait(0.05):
            if first.t is not None and time.monotonic() - t0 >= max(planned_s, first.t - t0 + window):
                try:
                    solver.StopSearch()
                except Exception:
                    pass
                return

    watcher = None
    if max_s > planned_s + 0.5:
        watcher = threading.Thread(target=_watch, daemon=True)
        watcher.start()
    try:
        st = solver.StatusName(_V96.solve(solver, model, first))
    finally:
        done.set()
    return solver, st, first


def _v418_giornate(model, data, x, slots):
    """Giornate dell'orario di partenza (soluzione A per la B, orario con mancanze o turni gia' in griglia):
    {(nome, giorno): quarti d'ora lavorati}. Per chi ha almeno un turno conta anche il giorno lasciato libero."""
    rows_by_day = data.get('_v91_warm_start') or {}
    if not rows_by_day:
        rows_by_day = defaultdict(list)
        for key in ('turni_manual_preferred', 'turni_esistenti'):
            for d, rows in (data.get(key) or {}).items():
                rows_by_day[str(d).upper()].extend(rows or [])
    out, assenti = {}, set()
    for d in DAYS:
        for row in rows_by_day.get(d) or []:
            name = row.get('nome')
            if not name or (name, d) in out:
                continue
            if str(row.get('causale') or '').strip():
                assenti.add((name, d))
                continue
            cov = set(_row_slots(row, slots))
            if cov:
                out[(name, d)] = cov
    for name in {n for n, _ in out}:
        for d in DAYS:
            if (name, d) not in assenti:
                out.setdefault((name, d), set())
    # solo giornate che il motore puo' ancora decidere (non bloccate, non assenze)
    return {k: v for k, v in out.items()
            if any(hasattr(x.get((k[0], k[1], sl)), 'Index') and _v418_fissa(model, x[(k[0], k[1], sl)]) is None for sl in slots)}


def _v418_fissa(model, var):
    """Valore gia' deciso (turno bloccato, assenza, negozio chiuso) oppure None se il motore puo' ancora scegliere."""
    dom = list(model.Proto().variables[var.Index()].domain)
    return dom[0] if len(dom) == 2 and dom[0] == dom[1] else None


def _v418_ripresa(model, obblighi, x, slots, giornate, cfg, max_s):
    """D-418: riparte davvero dall'orario che c'e' gia'. CP-SAT scarta un punto di partenza che viola anche solo alcune
    regole e ricomincia da zero (calcolo vero del 24/12: primo orario al 75% con una griglia al 91%). Qui si cerca prima
    l'orario valido che conserva piu' giornate possibili: ogni giornata si tiene intera o si libera, a parita' di obblighi.
    Il risultato e' solo il punto di partenza dei livelli: nessun vincolo aggiunto al modello vero.
    Una sola ricerca guidata dal suggerimento: con 12 giornate non valide su 146 trova l'ottimo in 74 s, mentre le ricerche
    normali in 90 s non trovavano niente. Restituisce (solver, istante della prima soluzione, rapporto)."""
    t0 = time.monotonic()
    prova = model.Clone()
    prova.ClearHints()
    tieni, impossibili = {}, []
    for (name, d), cov in giornate.items():
        coppie = [(x[(name, d, sl)].Index(), _v418_fissa(model, x[(name, d, sl)]), 1 if sl in cov else 0)
                  for sl in slots if hasattr(x.get((name, d, sl)), 'Index')]
        if len(cov) > sum(v for _, _, v in coppie) or any(f is not None and f != v for _, f, v in coppie):
            impossibili.append((name, d))
            continue
        k = prova.NewBoolVar(f'tieni418_{name}_{d}')
        tieni[(name, d)] = k
        prova.AddHint(k, 1)
        for i, fissa, v in coppie:
            if fissa is None:
                pv = prova.GetBoolVarFromProtoIndex(i)
                prova.AddHint(pv, v)
                prova.AddImplication(k, pv if v else pv.Not())
    lavorate = [k for k in giornate if giornate[k]]
    rapporto = {'turni_in_griglia': len(lavorate), 'turni_tenuti': 0, 'riuscita': False}
    if not tieni:
        return None, None, rapporto
    premio = sum((3 if giornate[k] else 1) * v for k, v in tieni.items())
    prova.Maximize((3 * len(tieni) + 1) * sum(obblighi) + premio if obblighi else premio)
    solver = _v91_new_solver(cfg, max_s)
    solver.parameters.max_presolve_iterations = 1
    solver.parameters.cp_model_probing_level = 0
    solver.parameters.symmetry_level = 0
    solver.parameters.relative_gap_limit = 0.0
    solver.parameters.num_search_workers = 1
    solver.parameters.search_branching = cp_model.HINT_SEARCH
    prima = _V91FirstSolution()
    st = solver.StatusName(_V96.solve(solver, prova, prima))
    rapporto['stato'] = st
    rapporto['tempo_s'] = round(time.monotonic() - t0, 2)
    if st not in ('OPTIMAL', 'FEASIBLE'):
        return None, None, rapporto
    tenuti = {k for k, v in tieni.items() if solver.Value(v)}
    rapporto.update(riuscita=True, turni_tenuti=sum(1 for k in lavorate if k in tenuti),
                    cambiati=[{'nome': n, 'giorno': d} for n, d in lavorate if (n, d) not in tenuti])
    return solver, prima.t, rapporto


def _v417_giro(model, expr, vals, best, cfg, liberi, max_s, vicinati, minimi=None):
    """Una ricerca con tutti i turni fermi tranne quelli di `liberi`. Le ore della settimana di ogni persona e il presidio
    minimo gia' raggiunto in ogni fascia restano quelli che sono. Restituisce (solver, stato)."""
    prova = model.Clone()
    pv = prova.Proto().variables
    for i in {i for vic in vicinati.values() for i in vic}:
        if i not in liberi:
            pv[i].domain.clear()
            pv[i].domain.extend([vals[i], vals[i]])
    for k in vicinati:
        if k[0] == 'p' and any(i in liberi for i in vicinati[k]):
            prova.Add(sum(prova.GetBoolVarFromProtoIndex(i) for i in vicinati[k]) == sum(vals[i] for i in vicinati[k]))
    for var, minimo in minimi or ():
        prova.Add(var >= min(int(minimo), int(best.Value(var))))
    prova.ClearHints()
    prova.Proto().solution_hint.vars.extend(range(len(vals)))
    prova.Proto().solution_hint.values.extend(vals)
    prova.Maximize(expr)
    solver = _v91_new_solver(cfg, max_s)
    # Quasi tutto e' fermo: la semplificazione completa del modello costerebbe piu' della ricerca.
    solver.parameters.max_presolve_iterations = 1
    solver.parameters.cp_model_probing_level = 0
    solver.parameters.symmetry_level = 0
    # D-440: il margine del 3% impostato per la ricerca completa qui fermava ogni giro subito, dichiarandolo concluso.
    solver.parameters.relative_gap_limit = 0.0
    return solver, solver.StatusName(_V96.solve(solver, prova))


def _v417_valori(model, solver):
    return list(solver.ResponseProto().solution)[:len(model.Proto().variables)]


def _v417_riduci_spezzati(model, expr, best_solver, cfg, slice_s, vicinati, minimi=None):
    """D-417: riduce le giornate spezzate a parita' di tutto il resto. Invece di riaprire l'intera settimana, a ogni giro
    rimette in gioco solo due giorni (o un gruppo di persone) e tiene fermi gli altri turni: con molte persone e' molto
    piu' rapido. I vincoli e i risultati dei livelli precedenti sono nel modello, quindi non possono peggiorare."""
    t0 = time.monotonic()
    vals = _v417_valori(model, best_solver)
    giorni = [k for k in vicinati if k[0] == 'g' and vicinati[k]]
    nomi = [k for k in vicinati if k[0] == 'p' and vicinati[k]]
    giri = [set(vicinati[a]) | set(vicinati[b]) for i, a in enumerate(giorni) for b in giorni[i + 1:]]
    passo = max(4, len(nomi) // 5)
    giri += [set().union(*(vicinati[k] for k in (nomi + nomi)[i:i + passo])) for i in range(0, len(nomi), max(1, passo // 2))]
    if not giri:
        giri = [{i for vic in vicinati.values() for i in vic}]
    best, valore, fermi, n = best_solver, int(round(best_solver.Value(expr))), 0, 0
    while valore < 0 and fermi < len(giri) and not _V96.stop_requested:
        resto = slice_s - (time.monotonic() - t0)
        if resto < 1.0:
            break
        liberi = giri[n % len(giri)]
        n += 1
        solver, st = _v417_giro(model, expr, vals, best, cfg, liberi, max(1.0, min(resto, max(25.0, slice_s / 8.0))), vicinati, minimi)
        nuovo = int(round(solver.Value(expr))) if st in ('OPTIMAL', 'FEASIBLE') else valore
        if nuovo > valore:
            best, valore, fermi = solver, nuovo, 0
            vals = _v417_valori(model, solver)
        else:
            fermi += 1
    return best, n, round(time.monotonic() - t0, 2)


_V433_MANCANZA = re.compile(r'^(?:ashort|arsh|gshort|goshort|general_short|key_(?:open|close)_short)_(?:.*_)?(LUN|MAR|MER|GIO|VEN|SAB|DOM)_\d+$')


def _v433_copri_obblighi(model, expr, best_solver, cfg, slice_s, vicinati, limite):
    """D-433: un'attivita' obbligatoria poteva restare scoperta anche con le persone disponibili, perche' riaprire tutta la
    settimana non bastava. Si guarda in quali giorni manca qualcuno e si rimettono in gioco solo quel giorno e un altro (le ore
    della settimana di ogni persona non cambiano), poi due altri. Restituisce (solver, giri, secondi)."""
    t0 = time.monotonic()
    giorni = [k for k in vicinati if k[0] == 'g' and vicinati[k]]
    mancanze = [(i, m.group(1)) for i, v in enumerate(model.Proto().variables) for m in [_V433_MANCANZA.match(v.name)] if m]
    best, valore, n, provati = best_solver, int(round(best_solver.Value(expr))), 0, set()
    vals = _v417_valori(model, best)
    while valore < limite - 0.5 and not _V96.stop_requested:
        peso = defaultdict(int)
        for i, d in mancanze:
            peso[d] += vals[i]
        scoperti = [('g', d) for d in sorted((d for d in peso if peso[d] > 0), key=lambda d: -peso[d]) if vicinati.get(('g', d))]
        coppie = [(a, b) for a in scoperti for b in giorni if b != a]
        terne = [(a, b, c) for a in scoperti for i, b in enumerate(giorni) for c in giorni[i + 1:] if a not in (b, c)]
        giro = next((g for g in coppie + terne if frozenset(g) not in provati), None)
        resto = slice_s - (time.monotonic() - t0)
        if giro is None or resto < 2.0:
            break
        n += 1
        solver, st = _v417_giro(model, expr, vals, best, cfg, set().union(*(vicinati[k] for k in giro)),
                                min(resto, max(15.0, slice_s / 10.0)), vicinati)
        nuovo = int(round(solver.Value(expr))) if st in ('OPTIMAL', 'FEASIBLE') else valore
        if nuovo > valore:
            best, valore, provati = solver, nuovo, set()
            vals = _v417_valori(model, solver)
        else:
            provati.add(frozenset(giro))
    return best, n, round(time.monotonic() - t0, 2)


def _v440_distribuisci(model, expr, best_solver, cfg, slice_s, vicinati, limite, coperture, massimo_s=0.0):
    """D-440: la ricerca su tutta la settimana lascia persone in piu' in un giorno e in meno in un altro (calcolo vero del
    28/12: lunedi' 22 ore oltre l'obiettivo, sabato 23 sotto). Si rimettono in gioco solo due giorni per volta, partendo da
    dove manca di piu' e dove avanza di piu'; le ore della settimana di ogni persona non cambiano. Tutti i vincoli e gli
    obblighi gia' raggiunti sono nel modello, quindi l'orario non puo' peggiorare. `coperture` = {giorno: [(presenti,
    obiettivo)]}, None per il livello «equita'» (stessa ricerca: con la copertura fissata al massimo la settimana intera non
    trovava quasi piu' scambi, e chi aveva fatto 10 domeniche su 10 ne riceveva un'altra). Restituisce (solver, giri, secondi).
    D-446: prima la copertura: finche' manca gente e i giri rendono si prosegue oltre `slice_s`, fino a `massimo_s`."""
    t0 = time.monotonic()
    giorni = [k for k in vicinati if k[0] == 'g' and vicinati[k]]
    nomi = [k for k in vicinati if k[0] == 'p' and vicinati[k]]
    passo = max(4, len(nomi) // 4)
    best, valore, n, provati, utile, fermi = best_solver, int(round(best_solver.Value(expr))), 0, set(), False, 0
    vals = _v417_valori(model, best)
    while valore < limite - 0.5 and not _V96.stop_requested:
        manca, avanza = defaultdict(int), defaultdict(int)
        for d, righe in (coperture or {}).items():
            for var, ob in righe:
                v = int(best.Value(var))
                manca[d] += max(0, ob - v)
                avanza[d] += max(0, v - ob)
        # se manca ancora gente e i giri rendono si continua fino a `massimo_s`; se non manca piu' niente e i giri non
        # rendono ci si ferma, e il tempo passa ai livelli successivi (spezzati, equita', qualita')
        scoperto = sum(manca.values())
        if coperture and fermi >= 4 and not scoperto:
            break
        limite_s = max(slice_s, massimo_s) if scoperto and fermi < 6 else slice_s
        # chi copre di piu' uno scambio tra i due giorni: il minore tra quanto manca di la' e quanto avanza di qua
        coppie = [(a, b) for i, a in enumerate(giorni) for b in giorni[i + 1:]]
        if not coperture:  # equita': prima gli scambi che toccano il fine settimana
            coppie.sort(key=lambda q: -sum(k[1] in ('SAB', 'DOM') for k in q))
        else:
            coppie.sort(key=lambda q: -(max(min(manca[q[0][1]], avanza[q[1][1]]), min(manca[q[1][1]], avanza[q[0][1]])) * 1000
                                        + manca[q[0][1]] + manca[q[1][1]]))
        gruppi = [tuple((nomi + nomi)[i:i + passo]) for i in range(0, len(nomi), max(1, passo // 2))]
        giri = []
        for i in range(max(len(coppie), len(gruppi))):  # una coppia di giorni, poi un gruppo di persone su tutta la settimana
            giri += coppie[i:i + 1] + gruppi[i:i + 1]
        giro = next((g for g in giri if frozenset(g) not in provati), None)
        if giro is None and utile:  # provati tutti, ma qualcosa e' cambiato: si ricomincia da dove manca di piu'
            provati, utile = set(), False
            giro = giri[0] if giri else None
        resto = limite_s - (time.monotonic() - t0)
        if giro is None or resto < 2.0:
            break
        n += 1
        solver, st = _v417_giro(model, expr, vals, best, cfg, set().union(*(vicinati[k] for k in giro)),
                                min(resto, min(25.0, max(15.0 if coperture else 5.0, slice_s / 15.0))), vicinati)
        nuovo = int(round(solver.Value(expr))) if st in ('OPTIMAL', 'FEASIBLE') else valore
        provati.add(frozenset(giro))
        fermi = 0 if nuovo - valore >= max(1, abs(valore) // 1000) else fermi + 1
        if nuovo > valore:
            # un passo vero (almeno l'1 per mille) riapre le coppie gia' provate; uno minimo no, o si girerebbe sempre sulle stesse
            if nuovo - valore >= max(1, abs(valore) // 1000):
                provati = {frozenset(giro)}
            best, valore, utile = solver, nuovo, True
            vals = _v417_valori(model, solver)
    return best, n, round(time.monotonic() - t0, 2)


def _v91_lex_solve(model, tiers, cfg, time_limit_s, first_cap_s=None, vicinati=None, minimi=None, conserva=None, ripresa=None, coperture=None):
    """Risolve i livelli in ordine. Restituisce (solver con la soluzione migliore, stato, rapporto)."""
    strategy = (cfg or {}).get('solver_strategy') or {}
    mode = str(strategy.get('obiettivo') or (cfg or {}).get('obiettivo_v91') or 'gerarchico').strip().lower()
    started = time.monotonic()
    tiers = [(k, terms) for k, terms in tiers if terms]
    report = {'modalita': 'pesato' if mode == 'pesato' else 'gerarchico', 'livelli': []}
    if mode == 'pesato' or len(tiers) <= 1:
        model.Maximize(sum(t for _, terms in tiers for t in terms) if tiers else 0)
        cap = time_limit_s if not first_cap_s else min(time_limit_s, float(first_cap_s))
        solver = _v91_new_solver(cfg, cap)
        first = _V91FirstSolution()
        st = solver.StatusName(_V96.solve(solver, model, first))
        report['prima_soluzione_t'] = first.t
        report['livelli'].append({'livello': 'unico', 'stato': st, 'tempo_s': round(solver.WallTime(), 2)})
        report['tempo_s'] = round(time.monotonic() - started, 2)
        report['valore_finale'] = solver.ObjectiveValue() if st in ('OPTIMAL', 'FEASIBLE') else None
        return solver, st, report
    total_share = sum(_V91_TIER_SHARE.get(k, 0.3) for k, _ in tiers)
    best_solver, best_status, all_optimal = None, 'UNKNOWN', True
    if ripresa is not None:
        _V96.set_tier('ripartenza')
        try:
            partenza, istante, report['ripartenza_v418'] = ripresa(time_limit_s)
            if partenza is not None:
                best_solver, best_status = partenza, 'FEASIBLE'
                report['prima_soluzione_t'] = istante
                _v91_set_hint_from(model, partenza)
        except Exception as exc:  # la ripartenza e' un aiuto: non deve mai impedire il calcolo
            report['ripartenza_v418'] = {'riuscita': False, 'errore': repr(exc)[:200]}
    ridotti = bool((cfg or {}).get('minimi_fissi_ridotti_v451'))
    if best_solver is None and ridotti:
        # v99.8 (D-452): solo dopo che la ricerca normale non ha trovato niente. Prima un orario qualunque che rispetti le regole,
        # poi lo si migliora: circa tre volte piu' rapido (34 persone, mezza potenza: 175 s contro 46-65 s). Non si usa come prima
        # ricerca: nei negozi piccoli, a 60 s, la copertura era peggiore in 7 prove su 8.
        _V96.set_tier('primo orario')
        prova = model.Clone()
        prova.ClearObjective()
        if first_cap_s:
            tetto = min(time_limit_s, float(first_cap_s))
            if (cfg or {}).get('_v94_estensione_prima_completa_s'):
                tetto = max(tetto, min(time_limit_s, float(cfg['_v94_estensione_prima_completa_s'])))
        else:
            tetto = time_limit_s + max(0.0, float((cfg or {}).get('_v93_extra_prima_soluzione_s', 0) or 0))
        solver = _v91_new_solver(cfg, max(1.0, tetto))
        solver.parameters.stop_after_first_solution = True
        first = _V91FirstSolution()
        st = solver.StatusName(_V96.solve(solver, prova, first))
        report['prima_v452'] = {'stato': st, 'tempo_s': round(solver.WallTime(), 2)}
        if st not in ('OPTIMAL', 'FEASIBLE'):
            report['livelli'].append({'livello': 'primo orario', 'stato': st, 'tempo_s': round(solver.WallTime(), 2)})
            report['tempo_s'] = round(time.monotonic() - started, 2)
            return solver, st, report
        best_solver, best_status = solver, 'FEASIBLE'
        report['prima_soluzione_t'] = first.t
        _v91_set_hint_from(model, solver)
    tolerance = {1: 0.0, 2: max(0.0, min(0.05, float(strategy.get('tolleranza_fabbisogno', 0.0) or 0.0))), 3: 0.0}
    for idx, (k, terms) in enumerate(tiers):
        elapsed = time.monotonic() - started
        remaining = max(0.0, time_limit_s - elapsed)
        _V96.set_tier(_V91_TIER_NAMES.get(k, k))
        if _V96.stop_requested and best_solver is not None:
            # v96: interruzione controllata, si tiene l'orario gia' trovato senza ottimizzare i livelli successivi.
            report['livelli'].append({'livello': _V91_TIER_NAMES.get(k, k), 'stato': 'SALTATO_INTERROTTO'})
            all_optimal = False
            continue
        if remaining < 1.0 and best_solver is not None:
            report['livelli'].append({'livello': _V91_TIER_NAMES.get(k, k), 'stato': 'SALTATO_TEMPO'})
            all_optimal = False
            continue
        rest_share = sum(_V91_TIER_SHARE.get(kk, 0.3) for kk, _ in tiers[idx:])
        slice_s = remaining if idx == len(tiers) - 1 else remaining * _V91_TIER_SHARE.get(k, 0.3) / max(1e-9, rest_share)
        if best_solver is None and first_cap_s:
            slice_s = min(max(slice_s, remaining * 0.8), float(first_cap_s))  # prima soluzione: piu' tempo, ma lascia la riserva
        elif k == 1 and 'prima_v452' in report:
            # Se si arriva al massimo dimostrato ci si ferma prima e il tempo passa ai livelli successivi.
            # Con la quota ordinaria restavano scoperti minimi fissi che si potevano coprire.
            slice_s = max(slice_s, min(remaining * 0.8, 60.0), remaining * 0.5)
        expr = sum(terms)
        if k == 1 and best_solver is not None and (report.get('ripartenza_v418') or {}).get('stato') == 'OPTIMAL':
            # la ripartenza ha gia' dimostrato il massimo degli obblighi (vengono prima dei turni da conservare)
            value = int(round(best_solver.Value(expr)))
            report['livelli'].append({'livello': _V91_TIER_NAMES[k], 'stato': 'OPTIMAL', 'tempo_s': report['ripartenza_v418']['tempo_s'],
                                      'valore': value, 'limite': float(value)})
            model.Add(expr >= value)
            continue
        if best_solver is not None and conserva and k in (7, 3, 5):
            # D-419: il livello «fabbisogno» e' una somma e la somma non puo' scendere, ma le sue voci si': ridurre gli
            # spezzati costava Money Time (24/12: 92,1% -> 87,7%). Copertura e Money Time raggiunti restano un minimo.
            raggiunti = [int(round(best_solver.Value(voce))) for voce in conserva]
            for voce, minimo in zip(conserva, raggiunti):
                model.Add(voce >= minimo)
            report['conservati_v419'] = {'raggiunti': raggiunti}
            tenute, conserva = conserva, None
        if k == 7 and best_solver is not None:
            iniziale = int(round(best_solver.Value(expr)))
            try:
                best_solver, giri, secondi = _v417_riduci_spezzati(model, expr, best_solver, cfg, slice_s, vicinati or {}, minimi)
            except Exception as exc:  # una rifinitura non deve mai far perdere l'orario gia' trovato
                giri, secondi = 0, 0.0
                report['spezzati_errore'] = repr(exc)[:200]
            value = int(round(best_solver.Value(expr)))
            all_optimal = all_optimal and value == 0
            report['livelli'].append({'livello': _V91_TIER_NAMES[k], 'stato': 'OPTIMAL' if value == 0 else 'FEASIBLE', 'tempo_s': secondi,
                                      'valore': value, 'limite': 0.0, 'iniziale': iniziale, 'giri': giri})
            model.Add(expr >= value)
            _v91_set_hint_from(model, best_solver)
            continue
        model.Maximize(expr)
        first = None
        # D-433: con abbastanza tempo la ricerca su tutta la settimana si ferma al 40% della quota (o poco dopo la prima
        # soluzione). Il resto copre gli obblighi scoperti, un giorno alla volta: rende molto di piu' (100 s contro 300 s).
        # Se non manca niente, quel tempo passa ai livelli successivi.
        ripara = k == 1 and bool(vicinati) and slice_s >= 60
        # D-440: lo stesso per il fabbisogno: ricerca su tutta la settimana, poi due giorni per volta.
        distribuisci = (k == 2 and bool(vicinati) and bool(coperture) and slice_s >= 60) or (k == 4 and bool(vicinati) and best_solver is not None and slice_s >= 15)
        quota = slice_s * (0.2 if distribuisci and k == 2 else 0.4) if ripara or distribuisci else slice_s
        if best_solver is None:
            # v93: senza tetto esplicito (first_cap_s) il primo livello puo' usare tutto il tempo restante, piu'
            # l'eventuale tempo di garanzia, pur di non restituire un orario vuoto.
            max_first = slice_s if first_cap_s else remaining + max(0.0, float((cfg or {}).get('_v93_extra_prima_soluzione_s', 0) or 0))
            if first_cap_s and (cfg or {}).get('_v94_estensione_prima_completa_s'):
                # v94: tempi brevi (nessuna riparazione possibile): se la ricerca completa non ha ancora una soluzione alla
                # fine della quota prosegue fino all'estensione, e si ferma appena ne trova una (finestra breve).
                max_first = max(slice_s, min(remaining, float(cfg['_v94_estensione_prima_completa_s'])))
            solver, st, first = _v93_solve_first(model, cfg, max(1.0, quota), max(1.0, max_first))
        else:
            solver = st = None
            if k == 6 and best_solver.Value(expr) < 0:
                # D-408: prima si cerca direttamente un orario che non tocca nessun momento da evitare (molto piu' rapido che
                # ridurli un quarto d'ora alla volta); solo se non si trova si passa a ridurli il piu' possibile.
                prova = model.Clone()
                prova.ClearObjective()
                prova.Add(expr >= 0)
                solver = _v91_new_solver(cfg, max(1.0, slice_s * 0.8))
                st = solver.StatusName(_V96.solve(solver, prova))
                if st in ('OPTIMAL', 'FEASIBLE'):
                    st = 'OPTIMAL'  # zero e' il massimo possibile di questo livello
                else:
                    slice_s = max(1.0, slice_s - solver.WallTime())
                    solver = None
            if solver is None:
                solver = _v91_new_solver(cfg, max(1.0, quota if ripara or distribuisci else slice_s))
                st = solver.StatusName(_V96.solve(solver, model))
        if first is not None:
            report['prima_soluzione_t'] = first.t
        row = {'livello': _V91_TIER_NAMES.get(k, k), 'stato': st, 'tempo_s': round(solver.WallTime(), 2)}
        limite = solver.BestObjectiveBound() if st in ('OPTIMAL', 'FEASIBLE') else None
        if st == 'OPTIMAL' and int(round(solver.Value(expr))) < limite - 0.5 and not (k == 6 and int(round(solver.Value(expr))) == 0):
            st = row['stato'] = 'FEASIBLE'  # arrivata entro il margine della ricerca, non al massimo dimostrato
        if st == 'FEASIBLE' and ripara and int(round(solver.Value(expr))) < 0:
            iniziale = int(round(solver.Value(expr)))
            try:
                solver, giri, secondi = _v433_copri_obblighi(model, expr, solver, cfg, max(slice_s * 0.6, slice_s - (time.monotonic() - started - elapsed)), vicinati, limite)
                row.update(iniziale=iniziale, giri=giri, riparazione_s=secondi)
                resto = slice_s - (time.monotonic() - started - elapsed) if ridotti else 0.0
                if solver.Value(expr) < limite - 0.5 and resto >= 10 and not _V96.stop_requested:
                    # D-452: quello che manca non e' una persona in una fascia (es. troppi turni con pausa per qualcuno) e i giri
                    # per giorno non lo vedono: la quota che resta va alla ricerca su tutta la settimana, da dove si e' arrivati.
                    _v91_set_hint_from(model, solver)
                    ancora = _v91_new_solver(cfg, resto)
                    st2 = ancora.StatusName(_V96.solve(ancora, model))
                    if st2 in ('OPTIMAL', 'FEASIBLE') and ancora.Value(expr) >= solver.Value(expr):
                        solver, limite = ancora, min(limite, ancora.BestObjectiveBound())
                    row['seconda_ricerca_s'] = round(ancora.WallTime(), 2)
                if solver.Value(expr) >= limite - 0.5:
                    st = row['stato'] = 'OPTIMAL'  # raggiunto il limite dimostrato sulla settimana intera
            except Exception as exc:  # una rifinitura non deve mai far perdere l'orario gia' trovato
                row['riparazione_errore'] = repr(exc)[:200]
        # si distribuisce finche' il limite dimostrato non e' raggiunto davvero, anche se la ricerca era gia' entro il margine
        if distribuisci and (best_solver is not None or limite is not None) and (limite is None or int(round(solver.Value(expr))) < limite - 0.5):
            base = solver if limite is not None else best_solver
            iniziale = int(round(base.Value(expr)))
            try:
                solver, giri, secondi = _v440_distribuisci(model, expr, base, cfg, slice_s - (time.monotonic() - started - elapsed), vicinati,
                                                           limite if limite is not None else float('inf'), coperture if k == 2 else None,
                                                           remaining * 0.75 - (time.monotonic() - started - elapsed) if k == 2 else 0.0)
                st = row['stato'] = 'FEASIBLE'
                limite = limite if limite is not None else float(solver.Value(expr))
                row.update(iniziale=iniziale, giri=giri, distribuzione_s=secondi)
            except Exception as exc:  # una rifinitura non deve mai far perdere l'orario gia' trovato
                row['distribuzione_errore'] = repr(exc)[:200]
        if st in ('OPTIMAL', 'FEASIBLE'):
            value = int(round(solver.Value(expr)))
            row.update(valore=value, limite=0.0 if k == 6 and value == 0 else round(limite, 2))
            best_solver, best_status = solver, st
            all_optimal = all_optimal and st == 'OPTIMAL'
            tol = int(math.floor(abs(value) * tolerance.get(k, 0.0)))
            model.Add(expr >= value - tol)
            _v91_set_hint_from(model, solver)
        else:
            all_optimal = False
            report['livelli'].append(row)
            if best_solver is None:
                report['tempo_s'] = round(time.monotonic() - started, 2)
                return solver, st, report
            # D-417: il livello non ha migliorato in tempo, ma quello che l'orario ha gia' ottenuto resta un minimo per i
            # livelli successivi. Prima non veniva fissato e la «qualita'» poteva togliere copertura senza dirlo.
            value = int(round(best_solver.Value(expr)))
            row.update(valore=value, mantenuto=True)
            model.Add(expr >= value - int(math.floor(abs(value) * tolerance.get(k, 0.0))))
            continue
        report['livelli'].append(row)
    report['tempo_s'] = round(time.monotonic() - started, 2)
    report['valore_finale'] = report['livelli'][-1].get('valore') if report['livelli'] else None
    if coperture and best_solver is not None:
        # D-446: quanto manca al massimo. Sotto zero ore mancanti non si puo' andare: le ore che mancano sono quindi il massimo
        # che un altro calcolo potrebbe ancora recuperare; `dimostrato` = il calcolo ha provato che di meglio non esiste.
        unita = int((cfg or {}).get('gran_slot', 15) or 15) / 60.0
        manca = sum(max(0, ob - int(best_solver.Value(var))) for righe in coperture.values() for var, ob in righe) * unita
        chiesto = sum(ob for righe in coperture.values() for _var, ob in righe) * unita
        fabb = next((r for r in report['livelli'] if r.get('livello') == _V91_TIER_NAMES[2]), {})
        report['massimo_v446'] = {'ore_mancanti': round(manca, 2), 'ore_obiettivo': round(chiesto, 2),
                                  'dimostrato': manca == 0 or fabb.get('stato') == 'OPTIMAL',
                                  'valore': fabb.get('valore'), 'limite': fabb.get('limite')}
    if 'conservati_v419' in report:
        report['conservati_v419']['finali'] = [int(round(best_solver.Value(voce))) for voce in tenute]
    return best_solver, ('OPTIMAL' if all_optimal else 'FEASIBLE'), report


def _v91_is_const_zero(model, var):
    try:
        return list(model.Proto().variables[var.Index()].domain) == [0, 0]
    except Exception:
        return False


def _v91_group_capacity_issues(data, active, emp_cap, group_required_keys, group_assign, gran, locked_group_cov,
                               cash_mode, rep_mode, hours_mode, guaranteed, allow_overtime, ot_slots,
                               hard_min, slots, non_curve_names, requires_group):
    """Limiti superiori esatti per reparto/cassa e presidio generale (ore persona richieste vs ore disponibili)."""
    issues = []
    if guaranteed:
        return issues
    gdefs = {(g.get('nome') or '').strip().upper(): g for g in data.get('gruppi_presidio') or [] if not g.get('escludi')}
    open_ranges = {d: _day_open_range(data, d) for d in DAYS}
    for g, gdef in gdefs.items():
        is_cash = bool(gdef.get('solo_cassa')) or g == 'CASSA'
        gmode = _group_mode_v95(gdef, cash_mode if is_cash else rep_mode)
        gpct = _v96_group_pct(gdef) if gmode == 'soft' else None
        if gmode != 'hard' and not gpct:
            continue
        need = 0
        for (gg, d, sl) in group_required_keys:  # solo fasce davvero richieste (giorni congelati esclusi)
            if gg == g:
                need += max(0, _group_min_for_slot(gdef, d, sl, open_ranges) - int(locked_group_cov.get((g, d, sl), 0) or 0))
        if gpct:
            need = -(-need * gpct // 100)  # v96.1: basta la quota accettata
        if need <= 0:
            continue
        avail = 0
        for e in active:
            n = e['nome']
            slots_in_group = sum(1 for (nn, d, sl, gg) in group_assign if nn == n and gg == g)
            cap = emp_cap.get(n, {}).get('reachable', 0)
            if hours_mode == 'hard':
                cap = min(cap, emp_cap.get(n, {}).get('need', 0) + (ot_slots if allow_overtime else 0))
            max_cash = _v91_cash_cap_h(e, data)
            if is_cash and max_cash > 0 and str(((data.get('config') or {}).get('vincoli') or {}).get('cassa_max_ore_persona', 'soft')) == 'hard':
                cap = min(cap, int(round(max_cash * 60 / gran)))
            avail += min(cap, slots_in_group)
        if need > avail:
            issues.append({
                'tipo': 'REPARTO_ORE_INSUFFICIENTI', 'gruppo': g,
                'ore_richieste': round(need * gran / 60.0, 2), 'ore_disponibili_massime': round(avail * gran / 60.0, 2),
                'copertura_accettata_pct': gpct or 100,
                'messaggio': (f"{g}: il minimo{' (al ' + str(gpct) + '% accettato)' if gpct else ''} richiede {round(need * gran / 60.0, 2)} ore persona nella settimana, ma le persone "
                              f"abilitate possono coprirne al massimo {round(avail * gran / 60.0, 2)}. Abilitare altre persone "
                              f"al reparto, ridurre il minimo o le fasce richieste."),
            })
    if hours_mode == 'hard':
        need_gen = sum(int(hard_min[d][sl]) for d in DAYS for sl in slots)
        cap_gen = 0
        for e in active:
            if _employee_native_group(e) in non_curve_names and e['nome'] in requires_group:
                # dipendenti di reparti che non seguono la curva: contano solo se abilitati a un reparto vendita
                if not any(_group_counts_curve(gd) and _eligible_for_group(e, gd) for gd in gdefs.values()):
                    continue
            c = emp_cap.get(e['nome'], {})
            cap_gen += min(c.get('reachable', 0), c.get('need', 0) + (ot_slots if allow_overtime else 0))
        if need_gen > cap_gen:
            issues.append({
                'tipo': 'PRESIDIO_ORE_INSUFFICIENTI', 'ore_richieste': round(need_gen * gran / 60.0, 2),
                'ore_disponibili_massime': round(cap_gen * gran / 60.0, 2),
                'messaggio': (f"Presidio minimo: servono {round(need_gen * gran / 60.0, 2)} ore persona, ma il monte ore "
                              f"pianificabile della settimana e' {round(cap_gen * gran / 60.0, 2)}. Ridurre i minimi o aumentare le ore."),
            })
    return issues


def _v91_cash_cap_h(emp, data):
    """Ore massime di cassa a settimana: limite individuale, altrimenti il limite generale della pagina Regole
    (limiti.max_ore_cassa_sett_default; 0 = nessun limite generale), come indicato nell'interfaccia."""
    own = float(emp.get('ore_cassa_max_sett', 0) or 0)
    if own > 0:
        return own
    cfg = (data.get('config') or {})
    limits = ((cfg.get('rules_v61') or {}).get('limiti') or {})
    pt = _v397_pt(emp, cfg)
    if 'max_ore_cassa_sett' in pt:
        try:
            return max(0.0, float(pt.get('max_ore_cassa_sett') or 0))
        except (TypeError, ValueError):
            pass
    try:
        return max(0.0, float(limits.get('max_ore_cassa_sett_default', 0) or 0))
    except (TypeError, ValueError):
        return 0.0


def _v91_money_time(data, curve, hard_min, day_slots):
    """Fasce Money Time: dal programma (config.money_time = {giorno: {"HH:00": true}}) oppure, se assenti,
    le fasce con obiettivo >= 80% del picco del giorno e sopra il minimo (stessa regola della Produttivita')."""
    out = set()
    raw = ((data.get('config') or {}).get('money_time') or {})
    if isinstance(raw, dict) and any(raw.values()):
        for d in DAYS:
            hours = raw.get(d) or {}
            for sl in day_slots.get(d, set()):
                if hours.get(_fmt_time((sl // 60) * 60)):
                    out.add((d, sl))
        return out
    for d in DAYS:
        ds = sorted(day_slots.get(d, set()))
        if not ds:
            continue
        peak = max(float(curve[d][sl]) for sl in ds)
        for sl in ds:
            if peak > 0 and float(curve[d][sl]) >= 0.8 * peak and float(curve[d][sl]) > float(hard_min[d][sl]):
                out.add((d, sl))
    return out


def _v91_add_warm_start(model, data, x, slots):
    """Suggerisce al solver un orario di partenza: soluzione A (per la B) o turni gia' presenti/preferiti.
    E' solo un suggerimento: non vincola nulla e non puo' violare regole."""
    rows_by_day = (data.get('_v91_warm_start') or {})
    if not rows_by_day:
        merged = defaultdict(list)
        for key in ('turni_manual_preferred', 'turni_esistenti'):
            for d, rows in (data.get(key) or {}).items():
                merged[str(d).upper()].extend(rows or [])
        rows_by_day = merged
    hinted = 0
    seen = set()
    for d, rows in rows_by_day.items():
        if d not in DAYS:
            continue
        for row in rows or []:
            name = row.get('nome')
            if not name or (name, d) in seen or (str(row.get('causale') or '').strip()):
                continue
            seen.add((name, d))
            cov = _row_slots(row, slots)
            for sl in slots:
                var = x.get((name, d, sl))
                if var is None or not hasattr(var, 'Index'):
                    continue
                try:
                    if list(model.Proto().variables[var.Index()].domain) in ([0, 0], [1, 1]):
                        continue
                    model.AddHint(var, 1 if sl in cov else 0)
                    hinted += 1
                except Exception:
                    pass
    return hinted


def _parse_time(t):
    if not t:
        return None
    hh, mm = map(int, t.split(':'))
    return hh * 60 + mm

def _fmt_time(m):
    return f"{m//60:02d}:{m%60:02d}"

def _pattern_slots(p, slots):
    cov = set()
    for a, b in [('e1','u1'), ('e2','u2')]:
        if p.get(a) and p.get(b):
            s = _parse_time(p[a]); e = _parse_time(p[b])
            for sl in slots:
                if s <= sl < e:
                    cov.add(sl)
    return frozenset(cov)

def _pattern_minutes(p):
    tot = 0
    for a, b in [('e1','u1'), ('e2','u2')]:
        if p.get(a) and p.get(b):
            tot += _parse_time(p[b]) - _parse_time(p[a])
    return tot

def _pattern_split_gap_min(p):
    """Ritorna la pausa tra fascia 1 e fascia 2, oppure None se non è spezzato."""
    try:
        if p.get('e1') and p.get('u1') and p.get('e2') and p.get('u2'):
            return _parse_time(p['e2']) - _parse_time(p['u1'])
    except Exception:
        return None
    return None

def _d408_max_continuo(cfg):
    """D-408: ore di fila senza pausa, valore e livello scelti in Regole (assenti = 6 h obbligatorie). (minuti, modo)."""
    mode = str(((cfg or {}).get('vincoli') or {}).get('max_ore_continue', 'hard') or 'hard').strip().lower()
    if mode not in ('hard', 'soft', 'off'):
        mode = 'hard'
    m = _to_int((cfg or {}).get('max_continuo_min', 360), 360)
    return (m if m > 0 else 360), mode


def _d408_continuo_hard(cfg):
    m, mode = _d408_max_continuo(cfg)
    return m if mode == 'hard' else 24 * 60


def _d408_riposo_hard(cfg):
    """D-408: riposo tra due turni in minuti quando e' obbligatorio (assente = 11 h), 0 se preferibile o spenta."""
    if str(((cfg or {}).get('vincoli') or {}).get('riposo_11h', 'hard') or 'hard').strip().lower() != 'hard':
        return 0
    return _to_int((cfg or {}).get('riposo_tra_turni_min', 660), 660)


def _d408_spezzato_da(cfg):
    """D-408: un turno fino a queste ore non si spezza (assente = 6 h)."""
    m = _to_int((cfg or {}).get('spezzato_min_giorno_min', 360), 360)
    return m if m > 0 else 360


def _pattern_break_ok(p, pausa_min=30, min_part_min=180, max_pause_min=180, no_split_under_6h=True, pausa_breve_max=0, parti_pausa_hard=True, max_cont=360, split_from=360):
    segs = []
    for a, b in [('e1','u1'), ('e2','u2')]:
        if p.get(a) and p.get(b):
            s = _parse_time(p[a]); e = _parse_time(p[b])
            if s is not None and e is not None and e > s:
                segs.append((s, e))
    if not segs:
        return True
    segs = sorted(segs)
    tot = sum(e - s for s, e in segs)
    # Nessun blocco continuo puo superare le ore di fila della regola (6 h predefinite).
    if any((e - s) > max_cont for s, e in segs):
        return False
    # Se il turno e spezzato, ogni singola parte deve rispettare il minimo configurato
    # e la pausa deve stare tra pausa minima e pausa massima.
    if len(segs) >= 2:
        # Regola hard opzionale: sotto/sino a 6h totali il turno deve essere continuo.
        # Lo spezzato sotto le 6h non serve a rispettare il CCNL e crea frammentazione inutile.
        gap = segs[1][0] - segs[0][1]
        short_pause = pausa_breve_max > 0 and gap <= pausa_breve_max  # v97: turno con pausa, non spezzato
        if no_split_under_6h and tot <= split_from and not short_pause:
            return False
        if min_part_min and (parti_pausa_hard or not short_pause) and any((e - s) < min_part_min for s, e in segs):
            return False
        if gap < pausa_min:
            return False
        if max_pause_min and max_pause_min > 0 and gap > max_pause_min:
            return False
    if tot <= max_cont:
        return True
    # Oltre le ore di fila ammesse la pausa e obbligatoria.
    if len(segs) < 2:
        return False
    return True

def _v397_cat(e, cfg):
    ft_h = float((cfg or {}).get('ore_full_time', 40) or 40)
    try:
        return 'ft' if float((e or {}).get('fte', 0) or 0) >= ft_h - 1e-6 else 'pt'
    except (TypeError, ValueError):
        return 'ft'


def _v397_tipi(e, cfg):
    """D-397: tipologie di spezzato attive per la persona (tempo pieno / part time). None = nessuna tipologia nel file
    (regole di oggi); [] = nessuno spezzato ammesso per la sua categoria. Minuti gia' risolti dal programma."""
    tipi = (cfg or {}).get('tipi_turno_v397')
    if not isinstance(tipi, list) or not tipi:
        return None
    cat = _v397_cat(e, cfg)
    return [t for t in tipi if isinstance(t, dict) and t.get(cat) and t.get('id')]


def _v397_pause(e, cfg):
    """D-397: regole di pausa del turno continuo con pausa breve per la categoria della persona, ordinate per durata:
    [{'oltre': min, 'fino': min|None, 'pausa_min': min, 'pausa_max': min}]."""
    rr = [r for r in ((cfg or {}).get('regole_pausa_v397') or []) if isinstance(r, dict) and r.get(_v397_cat(e, cfg))]
    rr = sorted(rr, key=lambda r: _to_int(r.get('oltre'), 0))
    out = []
    for i, r in enumerate(rr):
        nxt = _to_int(rr[i + 1].get('oltre'), 0) if i + 1 < len(rr) else None
        out.append({'oltre': _to_int(r.get('oltre'), 0), 'fino': nxt, 'pausa_min': _to_int(r.get('pausa_min'), 0),
                    'pausa_max': _to_int(r.get('pausa_max'), 24 * 60)})
    return out

def _v397_pt(e, cfg):
    """v98.7 (D-397, Marco 21/12): regole proprie del part time (Regole › Turni, colonna «Part time»). Dizionario delle
    sole regole diverse dal tempo pieno, gia' in unita' del motore; vuoto per il tempo pieno o senza regole part time.
    Part time = ore di contratto sotto le ore del tempo pieno (stessa soglia dei riposi minimi)."""
    pt = ((cfg or {}).get('ftpt_v397') or {}).get('pt') or {}
    if not pt or not isinstance(e, dict):
        return {}
    ft_h = float((cfg or {}).get('ore_full_time', 40) or 40)
    try:
        fte = float(e.get('fte', 0) or 0)
    except (TypeError, ValueError):
        fte = 0.0
    return pt if fte < ft_h - 1e-6 else {}


def _v397_mode(e, cfg, key, default):
    m = str(_v397_pt(e, cfg).get(key + '_mode') or '').strip().lower()
    return m if m in ('hard', 'soft', 'off') else default

def _to_int(v, default=0):
    try:
        if v is None or v == '':
            return default
        return int(round(float(v)))
    except Exception:
        return default

def _contract_base_days(e):
    """Giorni contrattuali realmente usati per FT/PT, fissi e flessibili.

    Se il DB contiene ``giorni_lav_contratto`` quel valore è autorevole.
    In assenza del dato si ricava il valore dai riposi minimi, mantenendo
    il default operativo di due riposi.
    """
    explicit = _to_int((e or {}).get('giorni_lav_contratto'), 0)
    if explicit > 0:
        return max(1, min(7, explicit))
    rest = _to_int((e or {}).get('riposi_min'), 2)
    return max(1, min(7, 7 - max(0, min(6, rest))))

def _contract_rest_budget(e, base_days=None):
    """Riposi minimi coerenti con i giorni contrattuali espliciti."""
    explicit = _to_int((e or {}).get('giorni_lav_contratto'), 0)
    if explicit > 0:
        return max(0, 7 - max(1, min(7, explicit)))
    if base_days is None:
        base_days = _contract_base_days(e)
    return max(0, min(6, _to_int((e or {}).get('riposi_min'), 7 - base_days)))


def _contract_rest_budget(e, base_days=None, _base=_contract_rest_budget):
    """v91 (T-50): mai meno riposi di quelli richiesti dalla regola FT/PT della pagina Regole."""
    return max(_base(e, base_days), max(0, min(6, _to_int((e or {}).get('_v91_riposi_regola'), 0))))

# v97 (D-310, P0-3): classificazione unica dei turni in due parti.
#   continuato = una sola parte; «turno con pausa» = due parti con pausa fino a pausa_breve_max_min (predefinito 60');
#   spezzato = pausa oltre quella soglia; spezzato lungo = pausa >= soglia_conteggio_spezzato_min (120').
# Un turno con pausa NON e' uno spezzato: la regola «nessuno spezzato fino a 6 h» non lo riguarda e la durata minima di
# ciascuna parte e' preferibile (vincoli.parti_turno_con_pausa = 'soft', predefinito) salvo scelta «obbligatoria» ('hard').
def _v97_pausa_breve_max(cfg):
    if str(((cfg or {}).get('vincoli') or {}).get('parti_turno_con_pausa', 'soft')).lower() == 'off':
        return 0
    return max(0, _to_int((cfg or {}).get('pausa_breve_max_min', 60), 60))


def _v97_parti_pausa_hard(cfg):
    return str(((cfg or {}).get('vincoli') or {}).get('parti_turno_con_pausa', 'soft')).lower() == 'hard'


def _v97_residuo_sotto_minimo(reason_map, target_slots, min_turno_slots):
    """v97 (D-312, P0-2): ore residue dopo i turni inseriti a mano inferiori al turno minimo. Il turno a mano e' una
    decisione del direttore: il residuo non collocabile diventa uno scostamento dichiarato, non un'impossibilita'."""
    has_manual = any(v == 'TURNO_MANUALE_BLOCCATO' for v in (reason_map or {}).values())
    return has_manual and 0 < target_slots < min_turno_slots


def _v97_tipo_turno(segs, cfg):
    """segs = [(inizio_min, fine_min), ...] ordinati. Ritorna continuato / pausa / spezzato / spezzato_lungo."""
    if len(segs) < 2:
        return 'continuato'
    gap = segs[1][0] - segs[0][1]
    if gap <= _v97_pausa_breve_max(cfg):
        return 'pausa'
    if gap >= _to_int((cfg or {}).get('soglia_conteggio_spezzato_min', 120), 120):
        return 'spezzato_lungo'
    return 'spezzato'


def _effective_split_pause_min(cfg):
    """Minimo pausa spezzato: mai sotto la pausa CCNL configurata."""
    cfg = cfg or {}
    ccnl = max(0, _to_int(cfg.get('pausa_ccnl_min'), 30))
    split = max(0, _to_int(cfg.get('min_pausa_spezzato_min'), ccnl))
    return max(ccnl, split)

def _priority_value(cfg, key, default):
    raw = ((cfg or {}).get('priorita') or {}).get(key, default)
    try:
        raw = int(round(float(raw)))
    except Exception:
        raw = default
    return max(1, min(5, raw))

def _effective_priorities(cfg):
    """Priorità a stelle normalizzate e realmente consumate dall'obiettivo."""
    return {
        'copertura_picchi': _priority_value(cfg, 'copertura_picchi', 4),
        'reparto_nativo': _priority_value(cfg, 'reparto_nativo', 3),
        'straordinari_equi': _priority_value(cfg, 'straordinari_equi', 3),
        'rotazione_weekend': _priority_value(cfg, 'rotazione_weekend', 2),
        'spezzati_picchi': _priority_value(cfg, 'spezzati_picchi', 3),
        'giorni_critici': _priority_value(cfg, 'giorni_critici', 3),
    }

def _day_open_range(data, d):
    cfg = data.get('config', {}) or {}
    closed = (cfg.get('chiuso_gg') or {}).get(d, False)
    if closed:
        return None
    open_map = cfg.get('apertura_min_gg') or {}
    close_map = cfg.get('chiusura_min_gg') or {}
    open_min = _to_int(open_map.get(d, cfg.get('apertura_min')), _to_int(cfg.get('apertura_min'), 9 * 60))
    close_min = _to_int(close_map.get(d, cfg.get('chiusura_min')), _to_int(cfg.get('chiusura_min'), 21 * 60))
    if open_min < 0 or close_min < 0 or close_min <= open_min:
        return None
    return open_min, close_min

def _v98_act_extra_slots(data, gran=None):
    """v98.2 (EV-36): intervalli prima dell'apertura / dopo la chiusura chiesti dalle attività operative (giorno aperto).
    Restano fuori da day_slots (presidio, reparti, chiavi, cassa invariati): vi lavora solo chi fa un'attività."""
    if gran is None:
        gran = _to_int((data.get('config', {}) or {}).get('gran_slot', 15), 15)
        if gran not in (15, 30):
            gran = 15
    out = {d: set() for d in DAYS}
    for act in data.get('attivita_v100') or []:
        pairs = [(r[0], r[1]) for r in (act.get('slot_min') or []) if isinstance(r, (list, tuple)) and len(r) >= 2]
        for t in act.get('totali') or []:
            pairs += [(r[0], r[1]) for r in (t.get('slots') or []) if isinstance(r, (list, tuple)) and len(r) >= 2]
        for d, sl in pairs:
            sl = _to_int(sl, -1)
            rng = _day_open_range(data, d) if d in DAYS else None
            if not rng or sl < 0 or sl >= 24 * 60 or sl % gran:
                continue
            if sl < rng[0] or sl >= rng[1]:
                out[d].add(sl)
    for (d, sl) in _v392_fuori(data, gran):
        out[d].add(sl)
    return out

def _v392_fuori(data, gran=None):
    """D-392: pre-apertura / post-chiusura senza attività. {(giorno, slot): [(minimo, set(ammessi), preferibile, extra), ...]} fuori orario
    D-405: extra = [(quanti, set(persone))] per «di cui almeno N responsabili / N con le chiavi»; fuori orario
    (giorno aperto). Lavorare lì non conta per presidio, reparti, chiavi a parte (primo ingresso) né produttività."""
    if gran is None:
        gran = _to_int((data.get('config', {}) or {}).get('gran_slot', 15), 15)
        if gran not in (15, 30):
            gran = 15
    out = {}
    blk = data.get('fuori_orario_v392') or {}
    if not isinstance(blk, dict):
        return out
    for d, lst in blk.items():
        if d not in DAYS or not isinstance(lst, list):
            continue
        rng = _day_open_range(data, d)
        if not rng:
            continue
        for w in lst:
            if not isinstance(w, dict):
                continue
            mn = max(0, _to_int(w.get('min', 0), 0))
            amm = set(str(n) for n in (w.get('ammessi') or []))
            pref = str(w.get('modo') or 'hard') == 'soft'
            extra = [(q, set(str(n) for n in (w.get(lst_k) or []))) for q, lst_k in
                     ((max(0, _to_int(w.get('resp', 0), 0)), 'responsabili'), (max(0, _to_int(w.get('chiavi', 0), 0)), 'con_chiavi')) if q > 0]
            for sl in w.get('slots') or []:
                sl = _to_int(sl, -1)
                if sl < 0 or sl >= 24 * 60 or sl % gran or (rng[0] <= sl < rng[1]):
                    continue
                out.setdefault((d, sl), []).append((mn, amm, pref, extra))
    return out

def _build_slot_grid(data):
    cfg = data.get('config', {}) or {}
    gran = _to_int(cfg.get('gran_slot', 15), 15)
    if gran not in (15, 30):
        gran = 15

    open_ranges = {d: _day_open_range(data, d) for d in DAYS}
    valid_ranges = [r for r in open_ranges.values() if r]
    if valid_ranges:
        open_min = min(r[0] for r in valid_ranges)
        close_min = max(r[1] for r in valid_ranges)
    else:
        open_min = _to_int(cfg.get('apertura_min'), 9 * 60)
        close_min = _to_int(cfg.get('chiusura_min'), 21 * 60)
    _extra = [sl for v in _v98_act_extra_slots(data, gran).values() for sl in v]
    if _extra:
        open_min = min(open_min, min(_extra))
        close_min = max(close_min, max(_extra) + gran)
    slots = list(range(open_min, close_min, gran))

    day_slots = {}
    for d in DAYS:
        rng = open_ranges.get(d)
        if not rng:
            day_slots[d] = set()
        else:
            a, b = rng
            day_slots[d] = {s for s in slots if a <= s < b}

    hard_min_default = _to_int(cfg.get('presidio_min_default', 3), 3)
    hard_min = {d: {s: 0 for s in slots} for d in DAYS}
    curve = {d: {s: 0.0 for s in slots} for d in DAYS}

    # Target BDG e minimo HARD sono separati.
    # Backward compatible: se manca presidio_min_fasce usa _min_default del vecchio payload.
    min_all = cfg.get('presidio_min_fasce') or data.get('presidio_min') or {}
    for d in DAYS:
        raw_target = (data.get('presidio') or {}).get(d, {}) or {}
        raw_min = (min_all.get(d, {}) if isinstance(min_all, dict) else {}) or {}
        min_default_day = _to_int(raw_min.get('_min_default', raw_target.get('_min_default', hard_min_default)), hard_min_default)
        for s in slots:
            if s not in day_slots[d]:
                hard_min[d][s] = 0
                curve[d][s] = 0.0
                continue
            hour_key = _fmt_time((s // 60) * 60)
            min_req = _to_int(raw_min.get(hour_key, min_default_day), min_default_day)
            val = raw_target.get(hour_key, min_req)
            try:
                fval = float(val)
            except Exception:
                fval = float(min_req)
            # Se la curva è 0 o assente in fascia aperta, mantieni almeno il minimo hard della fascia.
            if fval <= 0:
                fval = float(min_req)
            hard_min[d][s] = max(0, int(round(min_req)))
            curve[d][s] = max(float(hard_min[d][s]), fval)
    return gran, slots, hard_min, curve, day_slots, open_ranges


def _build_slot_max(data, slots, day_slots):
    """Massimo hard persone per giorno/slot. None = nessun tetto."""
    cfg = data.get('config', {}) or {}
    raw_all = cfg.get('presidio_max_fasce') or data.get('presidio_max') or {}
    slot_max = {d: {s: None for s in slots} for d in DAYS}
    if not isinstance(raw_all, dict):
        return slot_max
    for d in DAYS:
        raw = raw_all.get(d, {}) or {}
        for s in slots:
            if s not in day_slots.get(d, set()):
                slot_max[d][s] = 0
                continue
            hour_key = _fmt_time((s // 60) * 60)
            val = raw.get(hour_key, None)
            if val is None or val == '':
                slot_max[d][s] = None
                continue
            try:
                cap = int(round(float(val)))
            except Exception:
                cap = None
            slot_max[d][s] = None if cap is None else max(0, cap)
    return slot_max

def _pattern_within_open(p, open_range):
    if not open_range:
        return False
    a_open, b_close = open_range
    has_segment = False
    for a, b in [('e1','u1'), ('e2','u2')]:
        if p.get(a) and p.get(b):
            s = _parse_time(p[a]); e = _parse_time(p[b])
            if s is None or e is None or e <= s:
                return False
            has_segment = True
            if s < a_open or e > b_close:
                return False
    return has_segment

def _is_weekend_blocked(e, d):
    return d in ('SAB', 'DOM') and e.get('wk_disponibile') is False

def _closed_days(data):
    cfg = data.get('config', {}) or {}
    chiuso = cfg.get('chiuso_gg') or {}
    return {d for d in DAYS if bool(chiuso.get(d, False))}

def _closure_day_policy(data, d):
    cfg = data.get('config', {}) or {}
    per_day = cfg.get('chiusura_policy_gg') or cfg.get('closure_policy_gg') or {}
    val = (per_day.get(d) or '').strip()
    if val and val != 'default':
        return val
    return (cfg.get('chiusura_policy') or cfg.get('closure_policy') or 'riposo_flag_scala_ore').strip()

def _closure_employee_day_override(data, e, d):
    """Override puntuale giorno chiuso per dipendente.
    Valori ammessi: default | riposo | scala.
    Può arrivare sia già agganciato al dipendente, sia nella matrice config
    chiusura_dip_policy_gg[giorno][nome].
    """
    name = e.get('nome') or ''
    local = (e.get('chiusura_policy_giorni') or e.get('closure_policy_days') or {})
    val = (local.get(d) or '').strip().lower()
    if not val or val == 'default':
        cfg = data.get('config', {}) or {}
        matrix = cfg.get('chiusura_dip_policy_gg') or cfg.get('closure_employee_policy_by_day') or {}
        by_day = matrix.get(d) or {}
        val = (by_day.get(name) or by_day.get(str(name)) or '').strip().lower()
    if val in ('riposo', 'rest', 'giorno_riposo'):
        return True
    if val in ('scala', 'scala_ore', 'scale', 'scale_hours'):
        return False
    return None

def _closure_counts_as_rest_for_employee(data, e, d):
    override = _closure_employee_day_override(data, e, d)
    if override is not None:
        return override
    policy = _closure_day_policy(data, d)
    if policy == 'riposo_tutti':
        return True
    if policy == 'scala_tutti':
        return False
    # Default richiesto: il giorno chiuso conta come riposo solo per i dipendenti flaggati.
    return bool(e.get('chiusura_come_riposo') or e.get('closure_as_rest'))

def _fixed_expected_closed_minutes(e, d):
    vals = []
    db_day = ((e.get('db') or {}).get(d) or {})
    for patt in db_day.values():
        p = {k: patt.get(k, '') for k in ['e1', 'u1', 'e2', 'u2']}
        mins = _pattern_minutes(p)
        if mins > 0:
            vals.append(mins)
    if not vals:
        return 0
    return int(round(sum(vals) / len(vals)))

def _closure_adjustment_for_employee(data, e, frozen_days, reason_map, base_daily_hours):
    closed = _closed_days(data)
    days = []
    rest_days = []
    scaled_days = []
    scaled_hours = 0.0
    for d in DAYS:
        if d in frozen_days or d not in closed:
            continue
        # Se esiste già una causale/assenza su quel giorno, non doppio-conteggiare la chiusura.
        # v98.4 (richiesta Marco 13/12, giorni non retribuiti «riposi compresi»): le assenze su un giorno chiuso NON sono
        # contate fra le assenze (future_blocked esclude i giorni chiusi): saltare anche la chiusura toglieva il giorno
        # due volte dal conto, cioè per niente (SAB–DOM non retribuiti con DOM chiuso: 32 h invece di 24). Ora la
        # chiusura governa il giorno; resta esclusa solo la formazione, che conta come ore lavorate fuori dal negozio.
        if reason_map.get(d) == 'FORMAZIONE':
            continue
        days.append(d)
        if _closure_counts_as_rest_for_employee(data, e, d):
            rest_days.append(d)
        else:
            scaled_days.append(d)
            if e.get('fisso'):
                mins = _fixed_expected_closed_minutes(e, d)
                if mins <= 0:
                    mins = int(round(base_daily_hours * 60))
                scaled_hours += max(0, mins) / 60.0
            else:
                scaled_hours += max(0.0, float(base_daily_hours))
    return {
        'days': days,
        'rest_days': rest_days,
        'scaled_days': scaled_days,
        'scaled_hours': round(float(scaled_hours), 4),
    }

def _day_blocked(e, d, blocked_days=None, frozen_days=None):
    blocked_days = blocked_days or defaultdict(set)
    frozen_days = frozen_days or set()
    name = e.get('nome')
    return (
        d in frozen_days
        or d in (e.get('indisponibile_settimana') or [])
        or d in blocked_days.get(name, set())
        or d in (e.get('off_days_fissi') or [])
        or _is_weekend_blocked(e, d)
    )

def _employee_group_names(e):
    vals = []
    native = (e.get('gruppo_presidio') or '').strip().upper()
    if native:
        vals.append(native)
    for r in e.get('reparti_abilitati') or []:
        rr = (r or '').strip().upper()
        if rr:
            vals.append(rr)
    return set(vals)

def _employee_can_cover_group(e, group_name):
    g = (group_name or '').strip().upper()
    if not g:
        return False
    return g in _employee_group_names(e)

def _employee_native_group(e):
    return (e.get('gruppo_presidio') or '').strip().upper()

def _safe_name_key(v):
    s = ''.join(ch if ch.isalnum() else '_' for ch in str(v or ''))
    return (s[:80] or 'X')

def _employee_is_native_for_group(e, group_name):
    return _employee_native_group(e) == (group_name or '').strip().upper()

def _eligible_for_group(e, gdef):
    gname = (gdef.get('nome') or '').strip()
    if not gname:
        return False
    solo_cassa = bool(gdef.get('solo_cassa')) or gname.strip().upper() == 'CASSA'
    if solo_cassa:
        # Per il gruppo CASSA contano sia indennita_cassa sia appartenenza/abilitazione al gruppo CASSA.
        # Mantiene retrocompatibilita con il flag indennita, ma supporta il caso operativo: reparto CASSA come gruppo primario.
        # D-407: vale l'abilitazione al reparto, qualunque nome abbia il reparto cassa (l'indennità resta letta solo per i file vecchi).
        return bool(e.get('indennita_cassa')) or _employee_can_cover_group(e, gname)
    if gdef.get('consenti_fallback_reparti') is False:
        return _employee_is_native_for_group(e, gname)
    return _employee_can_cover_group(e, gname)

def _group_compact_active(gdef):
    if gdef.get('escludi'):
        return False
    return gdef.get('compact_reparto_attivo', gdef.get('reparto_compattezza_attiva', True)) is not False

def _group_counts_curve(gdef):
    """
    True  = il reparto contribuisce al presidio generale / curva ingressi vendita.
    False = reparto di servizio/back-office: copre solo il suo minimo per fascia o fisso.
            Gli slot assegnati a questo reparto vengono sottratti dalla copertura generale,
            così MAGAZZINO/REGIA operativa non fanno finta di coprire la vendita.
    Retrocompatibilita': se il flag non esiste, il reparto conta nella curva come prima.
    """
    if gdef.get('escludi'):
        return False
    if 'segue_curva_ingressi' in gdef:
        return gdef.get('segue_curva_ingressi') is not False
    if 'conta_curva_ingressi' in gdef:
        return gdef.get('conta_curva_ingressi') is not False
    if str(gdef.get('logica_copertura','')).strip().lower() in ('solo_presidio', 'presidio', 'minimo'):
        return False
    return True

def _group_reparto_first(gdef):
    """
    v57. True = strategia operativa "prima reparto, poi curva".
    Il minimo/fascia reparto resta hard; questa opzione guida l'ottimizzazione:
    - evita over-assignment inutile sul reparto oltre il richiesto;
    - preferisce coprire la richiesta con nativi del reparto;
    - lascia le ore residue disponibili per curva ingressi o altri reparti abilitati.
    Retrocompatibilita': default True.
    """
    if gdef.get('escludi'):
        return False
    if 'priorita_reparto_prima_curva' in gdef:
        return gdef.get('priorita_reparto_prima_curva') is not False
    if 'reparto_prima_curva' in gdef:
        return gdef.get('reparto_prima_curva') is not False
    return True

def _group_compact_int(gdef, key, default, min_value=0, max_value=10_000):
    val = _to_int(gdef.get(key), default)
    return max(min_value, min(max_value, val))

def _group_required_slots(gdef, d, slots, day_slots, open_ranges):
    return [sl for sl in sorted(day_slots.get(d, set())) if _group_min_for_slot(gdef, d, sl, open_ranges) > 0]

def _v95_fascia_at(group, d, sl, rng):
    """v95: fascia del reparto (fasce_v95 gia' risolte dal programma per LUN..DOM) che contiene lo slot.
    Ritorna None se il reparto usa ancora i campi storici, {} se nessuna fascia copre lo slot."""
    fasce = group.get('fasce_v95')
    if not isinstance(fasce, dict):
        return None
    for it in fasce.get(d) or []:
        if not isinstance(it, dict):
            continue
        a = _parse_time(it.get('dal')) if it.get('dal') else rng[0]
        b = 1440 if it.get('al') == '24:00' else (_parse_time(it.get('al')) if it.get('al') else rng[1])
        if a is not None and b is not None and a <= sl < b:
            return it
    return {}

def _group_mode_v95(gdef, default):
    """v95: obbligatoria/preferibile per singolo reparto; vuoto = regola generale."""
    m = str((gdef or {}).get('modalita_v95') or '').strip().lower()
    return m if m in ('hard', 'soft', 'off') else default

def _v96_group_pct(gdef):
    """v96.1 (D-180): copertura ridotta accettata. Percentuale (1-99) delle ore-persona del minimo del reparto che la
    settimana deve comunque avere; il programma manda il reparto come 'soft' (minimo flessibile fascia per fascia)
    e il motore impone il totale. None = nessuna soglia (minimo pieno oppure solo preferibile)."""
    v = _to_int((gdef or {}).get('copertura_min_pct_v96'), 0)
    return v if 0 < v < 100 else None

def _v448_quota(it, campo):
    """v99.7 (D-449, Marco 29/12): per ogni fascia del reparto quanta parte del minimo o del «vorrei» deve comunque esserci
    nella settimana (1-99, sulle ore-persona di quella fascia). 0 = nessuna quota (se possibile). Il «vorrei» fisso arriva
    dal programma gia' come minimo obbligatorio."""
    v = _to_int((it or {}).get(campo), 0)
    return v if 0 < v < 100 else 0

def _v448_riparto(tot, voci):
    """v99.7 (D-449): divide `tot` persone tra i reparti. voci: {reparto: (minimo, vorrei, solo fino al vorrei)}.
    Prima tutti i minimi, poi i «vorrei» partendo da chi ne ha coperto la parte piu' piccola, poi il resto in parti uguali:
    cosi' un reparto non si riempie mentre un altro resta con una persona. Deterministico."""
    out = {g: 0 for g in voci}
    for _ in range(max(0, int(tot))):
        sotto = [g for g, (mn, _d, _c) in voci.items() if out[g] < mn]
        if sotto:
            g = min(sotto, key=lambda k: (out[k] / max(1, voci[k][0]), -voci[k][1], k))
        else:
            sotto = [g for g, (_m, des, _c) in voci.items() if out[g] < des]
            if sotto:
                g = min(sotto, key=lambda k: (out[k] / max(1, voci[k][1]), -voci[k][1], k))
            else:
                liberi = [g for g, v in voci.items() if not v[2]]
                if not liberi:
                    break
                g = min(liberi, key=lambda k: (out[k] - max(voci[k][0], voci[k][1]), -voci[k][1], k))
        out[g] += 1
    return out


def _v448_obiettivi(data, tot, d, sl, open_ranges, pesi, cassa=True):
    """Persone per reparto quando in vendita ce ne sono `tot`: i pesi scritti a mano restano percentuali, gli altri reparti
    si dividono il resto con _v448_riparto. La cassa entra solo fino al suo «vorrei»."""
    out, voci, resto = {}, {}, int(tot)
    for g in data.get('gruppi_presidio') or []:
        nm = (g.get('nome') or '').strip().upper()
        cash = bool(g.get('solo_cassa')) or nm == 'CASSA'
        if nm in pesi and g.get('peso_v396') is not None:
            out[nm] = int(tot * pesi[nm] / 100.0)
            resto -= out[nm]
        elif nm in pesi or (cash and cassa and not g.get('escludi') and _group_counts_curve(g) and g.get('vincolo_min_attivo') is not False):
            mn = _group_min_for_slot(g, d, sl, open_ranges)
            voci[nm] = (mn, _group_target_for_slot(g, d, sl, open_ranges, mn), cash)
    voci = {k: v for k, v in voci.items() if v[1] > 0}
    # reparto senza un «vorrei» suo (uguale al minimo): conta come la media degli altri, non come «ne vuole una sola»
    scritti = [des for mn, des, cash in voci.values() if des > mn and not cash]
    if scritti:
        media = sum(scritti) // len(scritti)
        voci = {k: (mn, max(mn, media) if des <= mn and not cash else des, cash) for k, (mn, des, cash) in voci.items()}
    out.update(_v448_riparto(resto, voci))
    return out


def _v396_redistribute(solution, data, counting, pesi, blocked_days, frozen_days, gran):
    """v98.6 (D-396): dopo il calcolo, in ogni fascia le persone in vendita si ridistribuiscono tra i reparti secondo
    il peso %: si sposta (solo dove e' abilitata) chi e' in un reparto sopra il suo peso e sopra le sue preferibili,
    verso i reparti sotto il peso. Blocchi di almeno un'ora, stessa persona nello stesso reparto finche' serve;
    giorni bloccati o fissati a mano non si toccano. Orari e ore non cambiano: cambia solo il reparto."""
    gdefs = {(g.get('nome') or '').strip().upper(): g for g in data.get('gruppi_presidio') or [] if not g.get('escludi')}
    zone = _z445_zone(data)
    sale = {g for g, gd in gdefs.items() if _group_counts_curve(gd)}
    emp = {e['nome']: e for e in counting}
    open_ranges = {d: _day_open_range(data, d) for d in DAYS}
    min_block = max(1, int(math.ceil(60 / max(1, gran))))
    moved_total = 0
    for d in DAYS:
        cur = {}  # nome -> {slot: gruppo di vendita attuale}
        for name, e in emp.items():
            if _day_blocked(e, d, blocked_days, frozen_days):
                continue
            worked = set((solution['active'].get(name) or {}).get(d) or [])
            gm = (solution['group_assignments'].get(name) or {}).get(d) or {}
            at = {}
            for g, sls in gm.items():
                for sl in sls:
                    at[sl] = g
            nat = str(e.get('gruppo_presidio') or '').strip().upper()
            mine = {}
            for sl in worked:
                g = at.get(sl, nat)
                if g in sale:
                    mine[sl] = g
            if mine:
                cur[name] = mine
        plan = {n: {} for n in cur}
        for sl in sorted({sl for v in cur.values() for sl in v}):
            here = [n for n in cur if sl in cur[n]]
            cnt = defaultdict(int)
            for n in here:
                cnt[cur[n][sl]] += 1
            tot = len(here)
            target = {g: int(math.floor(tot * w / 100.0 + 0.5)) for g, w in pesi.items() if g in sale}
            if data.get('vorrei_v448'):  # v99.7: prima i minimi, poi i «vorrei», poi in parti uguali
                target = {g: n for g, n in _v448_obiettivi(data, sum(cnt[g] for g in pesi if g in sale), d, sl, open_ranges, pesi, cassa=False).items() if g in sale}
            keep = {g: _group_min_for_slot(gdefs[g], d, sl, open_ranges) for g in cnt if g in gdefs}
            order = sorted(here, key=lambda n: (0 if plan[n].get(sl - gran) else 1, n))
            for n in order:
                src = cur[n][sl]
                if zone.attive and any(_group_min_for_slot(gdefs[g2], d, sl, open_ranges) > 0 for g2, _n in zone(src, d, sl) if g2 in gdefs):
                    continue  # D-445: da qui puo' seguire anche la zona vicina
                if cnt[src] <= max(target.get(src, cnt[src]), keep.get(src, 0)):
                    continue
                prev = plan[n].get(sl - gran)
                need = sorted((g for g in target if cnt[g] < target[g] and g != src and _eligible_for_group(emp[n], gdefs.get(g) or {})),
                              key=lambda g: (0 if g == prev else 1, cnt[g] - target[g], g))
                if not need:
                    continue
                g = need[0]
                plan[n][sl] = g
                cnt[g] += 1
                cnt[src] -= 1
        for n, mp in plan.items():
            if not mp:
                continue
            gm = solution['group_assignments'].setdefault(n, {}).setdefault(d, defaultdict(list))
            by_g = defaultdict(list)
            for sl, g in mp.items():
                by_g[g].append(sl)
            for g, sls in by_g.items():
                for a, b in _all_segments(sorted(sls), gran):
                    if (b - a) // gran < min_block:
                        continue
                    for sl in range(a, b, gran):
                        old = cur[n][sl]
                        if sl in (gm.get(old) or []):
                            gm[old] = [x for x in gm[old] if x != sl]
                        gm.setdefault(g, []).append(sl)
                        moved_total += 1
            for g in list(gm.keys()):
                if not gm[g]:
                    del gm[g]
    return moved_total

def _v424_changes(seq):
    """Cambi di reparto in una giornata: passaggi da un reparto a un altro tra fasce lavorate, anche a cavallo della pausa.
    None (attivita' o nessun reparto) non conta come cambio."""
    n, last = 0, None
    for g in seq:
        if g is None:
            continue
        n += last is not None and g != last
        last = g
    return n

def _v424_fewer_changes(solution, data, counting, modes, limit, pesi, locked_group_cov, blocked_days, frozen_days, gran, curve=None,
                        cash_limit=None, native_only=False, seconds=6.0, workers=2):
    """v99.2 (D-424, Marco 25/12): meno cambi di reparto. Turni, ore e attivita' restano quelli trovati: si riassegna solo il
    reparto. In ordine: 1) persone obbligatorie dei reparti; 2) non oltre il massimo di cambi al giorno per persona
    ('soft': si supera solo per non lasciare scoperta una fascia obbligatoria; 'hard': mai); 3) minimi dei reparti, dove un
    cambio deve coprire almeno un'ora scoperta; 4) persone desiderate, peso dei reparti e reparto abituale, che da soli
    non giustificano un cambio. Le persone fuori dai reparti di vendita non aumentano mai (presidio del negozio invariato)."""
    mode = modes['cambi']
    ridotti = bool((data.get('config') or {}).get('minimi_fissi_ridotti_v451'))
    rep = {'modalita': mode, 'massimo_giorno': limit, 'cambi_prima': 0, 'cambi_dopo': 0, 'persone_oltre_prima': 0, 'persone_oltre_dopo': 0,
           'massimo_prima': 0, 'massimo_dopo': 0}
    gdefs = {}
    for g in data.get('gruppi_presidio') or []:
        nm = (g.get('nome') or '').strip().upper()
        if nm and not g.get('escludi'):
            gdefs[nm] = g
    is_cash = {nm: bool(g.get('solo_cassa')) or nm == 'CASSA' for nm, g in gdefs.items()}
    gmode = {nm: _group_mode_v95(g, modes['cassa'] if is_cash[nm] else modes['reparti']) for nm, g in gdefs.items()}
    acts = {str(a.get('gruppo') or '').strip().upper() for a in data.get('attivita_v100') or []}
    open_ranges = {d: _day_open_range(data, d) for d in DAYS}
    slot_w = max(1, gran) / 15.0
    emps = {e['nome']: e for e in counting}
    zone = _z445_zone(data)
    tutti = {e.get('nome'): e for e in data.get('dipendenti') or []}
    ga = solution['group_assignments']
    cash_used = {n: sum(len(sls) for gm in (ga.get(n) or {}).values() for g, sls in gm.items() if is_cash.get(g)) for n in emps}
    for d in DAYS:
        rows, fixed, fixed_nomi = {}, defaultdict(int), defaultdict(list)
        for name, e in emps.items():
            worked = sorted((solution['active'].get(name) or {}).get(d) or [])
            if not worked:
                continue
            at = {sl: str(g).strip().upper() for g, sls in ((ga.get(name) or {}).get(d) or {}).items() for sl in sls}
            nat = _employee_native_group(e)
            if _day_blocked(e, d, blocked_days, frozen_days):
                for sl, g in at.items():
                    fixed[(g, sl)] += 1
                    fixed_nomi[(g, sl)].append(name)
                continue
            now = {sl: (None if at.get(sl) in acts else at.get(sl) or (nat if nat in gdefs else None)) for sl in worked}
            rows[name] = {'slots': worked, 'at': at, 'now': now, 'nat': nat}
        if not rows:
            continue
        before = {n: _v424_changes(r['now'][sl] for sl in r['slots']) for n, r in rows.items()}
        rep['cambi_prima'] += sum(before.values())
        rep['massimo_prima'] = max([rep['massimo_prima']] + list(before.values()))
        rep['persone_oltre_prima'] += sum(1 for v in before.values() if v > limit)
        if not any(before.values()):
            continue
        m = cp_model.CpModel()
        cost, y = [], {}
        for name, r in rows.items():
            e, prev = emps[name], None
            opts = {g for g in r['now'].values() if g}
            if not native_only:
                opts |= {g for g, gd in gdefs.items() if gmode[g] != 'off' and _eligible_for_group(e, gd)}
            changes, last = [], None
            for sl in r['slots']:
                if r['now'][sl] is None:
                    continue
                cur = {}
                for g in opts:
                    v = y[(name, sl, g)] = cur[g] = m.NewBoolVar('')
                    m.AddHint(v, r['now'][sl] == g)
                    if g != r['nat']:
                        cost.append(slot_w * v)
                m.AddExactlyOne(cur.values())
                if last is not None and len(opts) > 1:
                    c = m.NewBoolVar('')
                    m.AddHint(c, r['now'][sl] != r['now'][prev])
                    for g in opts:
                        m.Add(c >= cur[g] - last[g])
                    changes.append(c)
                last, prev = cur, sl
            if changes:
                tot = sum(changes)
                cost.append(100 * tot)
                if mode == 'hard':
                    m.Add(tot <= limit)
                elif len(changes) > limit:
                    over = m.NewIntVar(0, len(changes), '')
                    m.Add(over >= tot - limit)
                    cost.append(3000 * over)
            if cash_limit:
                ys = [y[(name, sl, g)] for sl in r['slots'] for g in opts if is_cash.get(g) and (name, sl, g) in y]
                today = sum(1 for g in r['now'].values() if is_cash.get(g))
                if ys:
                    m.Add(sum(ys) <= max(today, cash_limit(e) - (cash_used[name] - today)))
        by, by_nome = defaultdict(list), defaultdict(list)
        for (name, sl, g), v in y.items():
            by[(g, sl)].append(v)
            by_nome[(g, sl)].append((name, v))
        outside = {g for g, gd in gdefs.items() if not _group_counts_curve(gd)}
        for sl in sorted({sl for r in rows.values() for sl in r['slots']}):
            was = sum(1 for r in rows.values() if r['now'].get(sl) in outside)
            out_now = [v for g in outside for v in by.get((g, sl), [])]
            if out_now:
                m.Add(sum(out_now) <= was)
            riparto = {}
            if data.get('vorrei_v448') and pesi:
                qui = sum(1 for r in rows.values() if r['now'].get(sl) in gdefs and _group_counts_curve(gdefs[r['now'][sl]]))
                qui += sum(n for (g, s_), n in fixed.items() if s_ == sl and g in gdefs and _group_counts_curve(gdefs[g]))
                riparto = _v448_obiettivi(data, qui, d, sl, open_ranges, pesi)
            for g, gd in gdefs.items():
                if gmode[g] == 'off':
                    continue
                have0 = fixed[(g, sl)] + int(locked_group_cov.get((g, d, sl), 0) or 0)
                mn = _group_min_for_slot(gd, d, sl, open_ranges)
                it = (_v95_fascia_at(gd, d, sl, open_ranges.get(d)) or {}) if isinstance(gd.get('fasce_v95'), dict) and open_ranges.get(d) else {}
                obl = mn if gmode[g] == 'hard' or it.get('inderogabile') else min(mn, max(0, _to_int(it.get('obl'), 0))) if gd.get('v395') else 0
                des = _group_target_for_slot(gd, d, sl, open_ranges, mn) if modes['target'] != 'off' else mn
                if data.get('vorrei_v448'):
                    if modes['target'] != 'off' and g in riparto and not _v448_quota(it, 'pct_des'):
                        des = max(mn, riparto[g])
                elif modes['target'] != 'off' and g in pesi and curve:
                    des = max(des, int(float((curve.get(d) or {}).get(sl, 0) or 0) * pesi[g] / 100.0))
                pct = _v96_group_pct(gd) is not None
                vs = list(by.get((g, sl), []))
                for altro, quante in zone(g, d, sl) if zone.attive else ():
                    vic = [v for n, v in by_nome.get((altro, sl), []) if _eligible_for_group(emps[n], gd)]
                    fermi = sum(1 for n in fixed_nomi[(altro, sl)] if _eligible_for_group(emps[n], gd))
                    fermi += sum(1 for n in (getattr(locked_group_cov, 'nomi', None) or {}).get((altro, d, sl), ())
                                 if n in tutti and _eligible_for_group(tutti[n], gd))
                    if vic or fermi:
                        anche = m.NewIntVar(0, min(quante, len(vic) + fermi), '')
                        m.Add(anche <= sum(vic) + fermi)
                        vs.append(anche)
                w_mn = 200 if pct or _v448_quota(it, 'pct_min') else 30
                w_des = 100 if _v448_quota(it, 'pct_des') else 10 if data.get('vorrei_v448') else 3
                # D-451: se i minimi fissi non ci stanno tutti, la cassa resta coperta (prima poteva cedere una persona a un altro reparto)
                for need, w in ((obl, 100000 if is_cash[g] and ridotti else 20000), (mn, w_mn), (des, w_des)):
                    need -= have0
                    if need > 0 and vs:
                        sh = m.NewIntVar(0, need, '')
                        m.Add(sh >= need - sum(vs))
                        cost.append(w * slot_w * sh)
                if data.get('vorrei_v448') and mn > 0 and obl < 1 and have0 < 1 and vs and _group_counts_curve(gd):
                    vuoto = m.NewBoolVar('')  # v99.7 (D-449): la prima persona in un reparto conta il doppio della seconda in un altro
                    m.Add(vuoto >= 1 - sum(vs))
                    cost.append(30 * slot_w * vuoto)
        m.Minimize(sum(cost))
        s = cp_model.CpSolver()
        s.parameters.max_time_in_seconds = seconds
        s.parameters.num_workers = max(1, workers)
        s.parameters.relative_gap_limit = 0.0001 if ridotti else 0.01  # ore fisse mancate inevitabili: l'1% coprirebbe decine di cambi
        s.parameters.random_seed = 1
        if s.Solve(m) not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            for v in before.values():
                rep['cambi_dopo'] += v
                rep['massimo_dopo'] = max(rep['massimo_dopo'], v)
                rep['persone_oltre_dopo'] += v > limit
            rep.setdefault('giorni_non_risolti', []).append(d)
            continue
        for name, r in rows.items():
            new = dict(r['now'])
            for sl in r['slots']:
                for g in gdefs if new[sl] is not None else ():
                    if (name, sl, g) in y and s.Value(y[(name, sl, g)]):
                        new[sl] = g
            gm = defaultdict(list)
            for sl in r['slots']:
                old = r['at'].get(sl)
                g = old if r['now'][sl] is None or new[sl] == r['now'][sl] else new[sl]
                if g:
                    gm[g].append(sl)
            ga.setdefault(name, {})[d] = gm
            cash_used[name] += sum(1 for sl in r['slots'] if is_cash.get(new[sl])) - sum(1 for sl in r['slots'] if is_cash.get(r['now'][sl]))
            v = _v424_changes(new[sl] for sl in r['slots'])
            rep['cambi_dopo'] += v
            rep['massimo_dopo'] = max(rep['massimo_dopo'], v)
            rep['persone_oltre_dopo'] += v > limit
    return rep

def _v396_pesi(data, day_slots, cash_mode, rep_mode):
    """v98.6 (D-396, Marco 21/12): peso % dei reparti sulla curva ingressi, oltre obbligatorie e preferibili.
    Solo con peso_reparti_v396 nel file. peso_v396 del reparto (0-100) se impostato, altrimenti quota delle
    ore-persona preferibili del reparto sul totale dei reparti di vendita automatici, applicata a quanto resta dopo
    i pesi impostati (cassa esclusa salvo peso impostato)."""
    if not data.get('peso_reparti_v396'):
        return {}
    open_ranges = {d: _day_open_range(data, d) for d in DAYS}
    mins, explicit = {}, {}
    for g in data.get('gruppi_presidio') or []:
        name = (g.get('nome') or '').strip().upper()
        if not name or g.get('escludi') or not g.get('v395') or not _group_counts_curve(g):
            continue
        cash = bool(g.get('solo_cassa')) or name == 'CASSA'
        if _group_mode_v95(g, cash_mode if cash else rep_mode) == 'off' or g.get('vincolo_min_attivo') is False:
            continue
        if g.get('peso_v396') is not None:
            explicit[name] = max(0, min(100, _to_int(g.get('peso_v396'), 0)))
        elif not cash:
            # v99.7 (D-449): la proporzione la da' il «vorrei», non piu' il minimo
            serve = _group_target_for_slot if data.get('vorrei_v448') else _group_min_for_slot
            mins[name] = sum(serve(g, d, sl, open_ranges) for d in DAYS for sl in (day_slots.get(d) or ()))
    out = {k: v for k, v in explicit.items() if v > 0}
    tot = sum(mins.values())
    rest = max(0.0, 100.0 - sum(explicit.values()))  # i reparti automatici si dividono il resto
    if tot > 0 and rest > 0:
        for k, v in mins.items():
            if v > 0:
                out[k] = rest * v / tot
    return out

def _z445_zone(data, open_ranges=None):
    """D-445 (Marco 28/12): zone seguite insieme. Restituisce f(GRUPPO, giorno, slot) -> [(altro gruppo, quante persone al
    massimo)]: chi e' assegnato all'altro reparto ed e' abilitato anche a questo vale per il minimo e il desiderato di tutti e
    due. Per la curva e per il totale del negozio resta una persona. Cassa sempre esclusa. Lista assente = nessun effetto."""
    gdefs = {(g.get('nome') or '').strip().upper(): g for g in data.get('gruppi_presidio') or []
             if (g.get('nome') or '').strip() and not g.get('escludi') and not g.get('solo_cassa')
             and (g.get('nome') or '').strip().upper() != 'CASSA'}
    regole = []
    for z in data.get('zone_insieme_v445') or []:
        a, b = str(z.get('a') or '').strip().upper(), str(z.get('b') or '').strip().upper()
        if a not in gdefs or b not in gdefs or a == b:
            continue
        giorni = {str(x).strip().upper() for x in z.get('giorni') or []} & set(DAYS) or set(DAYS)
        dal = _parse_time(z.get('dal')) if z.get('dal') else None
        al = _parse_time(z.get('al')) if z.get('al') else None
        if dal is not None and al is not None and al <= dal:
            continue
        regole.append((a, b, giorni, dal, al, max(1, _to_int(z.get('persone', 1), 1))))

    def zone(gruppo, d, sl):
        return [(b if a == gruppo else a, n) for a, b, giorni, dal, al, n in regole
                if gruppo in (a, b) and d in giorni and (dal is None or sl >= dal) and (al is None or sl < al)]
    zone.attive = bool(regole)
    zone.gdefs = gdefs
    return zone


def _group_target_for_slot(group, d, sl, open_ranges, req=None):
    """Persone desiderate nel reparto allo slot (>= minimo). v95: desiderato della fascia; storico: target fisso."""
    if req is None:
        req = _group_min_for_slot(group, d, sl, open_ranges)
    if isinstance(group.get('fasce_v95'), dict):
        rng = open_ranges.get(d)
        if group.get('vincolo_min_attivo') is False or not rng:
            return 0
        it = _v95_fascia_at(group, d, sl, rng) or {}
        return max(req, _to_int(it.get('des'), 0))
    return max(req, _to_int(group.get('target', 0), 0))

def _group_min_for_slot(group, d, sl, open_ranges):
    if group.get('vincolo_min_attivo') is False:
        return 0
    rng = open_ranges.get(d)
    if not rng:
        return 0
    if isinstance(group.get('fasce_v95'), dict):
        it = _v95_fascia_at(group, d, sl, rng) or {}
        return max(0, _to_int(it.get('min'), 0))
    start = _parse_time(group.get('ore_dal')) if group.get('ore_dal') else rng[0]
    end = _parse_time(group.get('ore_al')) if group.get('ore_al') else rng[1]
    if start is None:
        start = rng[0]
    if end is None:
        end = rng[1]
    if not (start <= sl < end):
        return 0
    hour_key = _fmt_time((sl // 60) * 60)
    pres_ore = group.get('presidio_ore') or {}
    grid_flag_present = 'presidio_ore_attivo' in group
    grid_active = bool(group.get('presidio_ore_attivo')) if grid_flag_present else isinstance(pres_ore, dict) and bool(pres_ore)
    val = None
    if grid_active and isinstance(pres_ore, dict):
        day_map = pres_ore.get(d) or {}
        if isinstance(day_map, dict):
            val = day_map.get(hour_key)
        # Nuova logica v31: se la griglia min/ora è attiva, solo le celle >0 creano requisito.
        # Celle vuote, mancanti o 0 = nessun vincolo per quella fascia.
        return max(0, _to_int(val, 0))
    # Griglia OFF: usa il minimo fisso del reparto su tutto l'orario aperto.
    # Se il flag non esiste nei vecchi JSON, manteniamo il comportamento storico.
    if val in (None, ''):
        val = group.get('min', group.get('target', 0))
    return max(0, _to_int(val, 0))

def _partial_unavailability(data, slots):
    out = defaultdict(lambda: defaultdict(set))
    for e in data['dipendenti']:
        for d, arr in e.get('fasce_orarie_indisp', {}).items():
            for it in arr:
                try:
                    a = _parse_time(it.get('dal')); b = _parse_time(it.get('al'))
                except Exception:
                    continue
                if a is None or b is None or b <= a:
                    continue
                for sl in slots:
                    if a <= sl < b:
                        out[e['nome']][d].add(sl)
    return out


def _week_context(data):
    ws = data.get('week_start')
    frozen_days = set()
    if not ws:
        return None, None, frozen_days
    try:
        week_start = datetime.date.fromisoformat(ws)
    except Exception:
        return None, None, frozen_days
    cfg = data.get('config') or {}
    today = datetime.datetime.now(ZoneInfo('Europe/Rome')).date()
    reference = cfg.get('reference_date')
    if reference:
        today = datetime.date.fromisoformat(str(reference))
    mode = cfg.get('freeze_mode', 'fino_oggi')
    if mode not in ('nessuno', 'prima_oggi', 'fino_oggi'):
        raise ValueError('Modalita congelamento giorni non valida: '+str(mode))
    if mode != 'nessuno' and week_start <= today <= (week_start + datetime.timedelta(days=6)):
        for i, d in enumerate(DAYS):
            date = week_start + datetime.timedelta(days=i)
            if date < today or (mode == 'fino_oggi' and date == today):
                frozen_days.add(d)
    return week_start, today, frozen_days

def _row_minutes(row):
    mins = 0
    for a, b in [('e1','u1'), ('e2','u2'), ('e3','u3'), ('e4','u4')]:
        if row.get(a) and row.get(b):
            mins += max(0, _parse_time(row[b]) - _parse_time(row[a]))
    if mins <= 0:
        try:
            mins = int(round(float(row.get('ore', 0) or 0) * 60))
        except Exception:
            mins = 0
    return mins


def _row_slots(row, slots):
    cov = set()
    for a, b in [('e1','u1'), ('e2','u2'), ('e3','u3'), ('e4','u4')]:
        if row.get(a) and row.get(b):
            try:
                st = _parse_time(row[a]); en = _parse_time(row[b])
            except Exception:
                continue
            if st is None or en is None or en <= st:
                continue
            for sl in slots:
                if st <= sl < en:
                    cov.add(sl)
    return cov

def _manual_rows(data, key):
    out = defaultdict(list)
    raw = data.get(key) or {}
    if isinstance(raw, dict):
        for d, rows in raw.items():
            d = (d or '').strip().upper()
            if d not in DAYS:
                continue
            for r in rows or []:
                if isinstance(r, dict):
                    out[d].append(r)
    return out

def _row_identity(d, row):
    return (
        d,
        row.get('nome') or '',
        row.get('e1') or '', row.get('u1') or '',
        row.get('e2') or '', row.get('u2') or '',
        row.get('e3') or '', row.get('u3') or '',
        row.get('e4') or '', row.get('u4') or '',
        (row.get('causale') or '').strip().upper(),
    )

def _existing_state(data, frozen_days=None):
    ABS_CAUSALI = {'MALATTIA','FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA'}
    WORK_CAUSALI = {'FORMAZIONE'}
    frozen_days = frozen_days or set()
    abs_hours = defaultdict(float)
    blocked_days = defaultdict(set)
    blocked_reasons = defaultdict(dict)
    worked_hours_frozen = defaultdict(float)
    preserved_rows = defaultdict(list)
    preserved_keys = set()
    counted_work_keys = set()

    def _preserve(d, row, source):
        key = _row_identity(d, row)
        if key in preserved_keys:
            return
        rr = dict(row)
        rr['manual_source'] = source
        preserved_rows[d].append(rr)
        preserved_keys.add(key)

    def _count_work_once(d, row, nome, hrs):
        key = _row_identity(d, row)
        if key in counted_work_keys:
            return
        if hrs > 0:
            worked_hours_frozen[nome] += hrs
        counted_work_keys.add(key)

    # 1) Turni esistenti: di default vengono congelati solo nei giorni passati/oggi.
    for d in DAYS:
        for row in (data.get('turni_esistenti', {}) or {}).get(d, []) or []:
            nome = row.get('nome')
            if not nome:
                continue
            caus = (row.get('causale') or '').strip().upper()
            mins = _row_minutes(row)
            hrs = mins / 60.0
            if caus in ABS_CAUSALI:
                blocked_days[nome].add(d)
                blocked_reasons[nome][d] = caus
                if mins > 0:
                    abs_hours[nome] += hrs
                if d in frozen_days:
                    _preserve(d, row, 'frozen')
                continue
            if caus in WORK_CAUSALI:
                blocked_days[nome].add(d)
                blocked_reasons[nome][d] = caus
                if d in frozen_days:
                    _count_work_once(d, row, nome, hrs)
                    _preserve(d, row, 'frozen')
                continue
            # v32: se il dipendente è FISSO e il programma esporta un turno già scritto,
            # quel turno è rigido anche nei giorni futuri. Questo evita che il solver cambi
            # A/B/C già scelti dal Direttore.
            emp_lookup = {ee.get('nome'): ee for ee in data.get('dipendenti', []) if ee.get('nome')}
            emp = emp_lookup.get(nome)
            fixed_rigid = (data.get('config') or {}).get('fissi_rigidi', True) is not False
            if fixed_rigid and emp and emp.get('fisso') and mins > 0:
                blocked_days[nome].add(d)
                blocked_reasons[nome][d] = 'TURNO_FISSO_RIGIDO'
                _count_work_once(d, row, nome, hrs)
                _preserve(d, row, 'fixed_rigid')
                continue
            if d in frozen_days:
                _count_work_once(d, row, nome, hrs)
                if mins > 0 or row.get('tipo') == 'causale':
                    _preserve(d, row, 'frozen')

    # 2) Turni manuali bloccati: valgono sempre, anche su giorni futuri.
    for d, rows in _manual_rows(data, 'turni_manual_locked').items():
        for row in rows:
            nome = row.get('nome')
            if not nome:
                continue
            caus = (row.get('causale') or '').strip().upper()
            mins = _row_minutes(row)
            hrs = mins / 60.0
            blocked_days[nome].add(d)
            if caus in ABS_CAUSALI:
                blocked_reasons[nome][d] = caus
                if mins > 0:
                    abs_hours[nome] += hrs
                _preserve(d, row, 'locked')
                continue
            if caus in WORK_CAUSALI:
                blocked_reasons[nome][d] = caus
                _count_work_once(d, row, nome, hrs)
                _preserve(d, row, 'locked')
                continue
            if mins > 0:
                blocked_reasons[nome][d] = 'TURNO_MANUALE_BLOCCATO'
                _count_work_once(d, row, nome, hrs)
                _preserve(d, row, 'locked')
            elif row.get('tipo') == 'causale':
                blocked_reasons[nome][d] = 'CAUSALE_MANUALE_BLOCCATA'
                _preserve(d, row, 'locked')
            else:
                # v93 (D-51): riposo deciso dal direttore («R» nella griglia): il giorno resta bloccato (riposo).
                blocked_reasons[nome][d] = 'RIPOSO_MANUALE_BLOCCATO'

    return abs_hours, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows

def _outside_work_hours(e, frozen_days=None):
    """Ore lavorate fuori PV (es. formazione/corso) da scalare dal monte ore solver.
    Ritorna (ore, giorni) considerando solo giorni non congelati, perché i giorni passati
    vengono già contabilizzati come worked_hours_frozen quando presenti nei turni esistenti.
    """
    frozen_days = frozen_days or set()
    m = e.get('ore_lavorate_fuori_pv') or {}
    total = 0.0
    days = set()
    if isinstance(m, dict):
        for d, h in m.items():
            d = (d or '').strip().upper()
            if d in DAYS and d not in frozen_days:
                try:
                    hh = float(h or 0)
                except Exception:
                    hh = 0.0
                if hh > 0:
                    total += hh
                    days.add(d)
    return total, days

def _explicit_week_absence_hours(e, frozen_days=None, closed_days=None, reason_map=None, contract_hours=None):
    """Ritorna le ore di assenza giornaliere esplicite, gia' limitate al monte ore.

    Le indisponibilita pure bloccano il giorno/fascia ma non generano ore.
    Ferie, malattia, permessi e altre assenze retribuite/scalanti non possono
    superare il contratto settimanale residuo.
    """
    raw = e.get('ore_assenza_per_giorno')
    if not isinstance(raw, dict):
        return None, {}
    frozen_days = frozen_days or set()
    closed_days = closed_days or set()
    reason_map = reason_map or {}
    paid_causes = {
        'FERIE', 'MALATTIA', 'PERMESSO', 'CONGEDO', 'ASPETTATIVA',
        'ASSENZA NON RETRIBUITA', 'FESTIVITA'
    }
    remaining = max(0.0, float(contract_hours if contract_hours is not None else e.get('fte', 0) or 0))
    out = {}
    for day in DAYS:
        if day in frozen_days or day in closed_days:
            continue
        reason = str(reason_map.get(day, '') or '').strip().upper()
        if reason not in paid_causes:
            continue
        try:
            hours = max(0.0, float(raw.get(day, 0) or 0))
        except Exception:
            hours = 0.0
        hours = min(hours, remaining)
        out[day] = round(hours, 4)
        remaining -= hours
    return round(sum(out.values()), 4), out

def _solver_excluded(e, countable_groups):
    """True se la persona NON conta nella copertura (presidio negozio, reparti, cassa). v96 (D-140): non decide piu' se
    la persona riceve un orario: quello e' _v96_not_planned. Prima escluso_presidio toglieva anche l'orario (collaudo
    Ravenna: 8 persone e 210 ore di contratto senza turni)."""
    grp = (e.get('gruppo_presidio') or '').strip().upper()
    if e.get('in_ferie_settimana'):
        return True
    if e.get('escluso_presidio'):
        return True
    if grp == 'REGIA':
        return True
    if grp and grp not in countable_groups:
        return True
    return False



class _GroupCov445(dict):
    """Presenze bloccate per (reparto, giorno, slot), con i nomi in `nomi`."""
    nomi = {}


def _preserved_coverage_maps(data, preserved_rows, slots, countable_groups):
    emp_by_name = {e.get('nome'): e for e in data.get('dipendenti', []) if e.get('nome')}
    slot_names = {d: {sl: set() for sl in slots} for d in DAYS}
    group_slot_names = defaultdict(set)  # key=(GROUP_U, d, sl) -> set(names)
    curve_slot_names = defaultdict(set)

    gdefs = _coverage_group_defs(data)
    for d, rows in (preserved_rows or {}).items():
        if d not in DAYS:
            continue
        for row in rows or []:
            nome = row.get('nome')
            if not nome:
                continue
            if (row.get('causale') or '').strip():
                continue
            emp = emp_by_name.get(nome)
            has_forced = any(isinstance(sg, dict) and sg.get('forzata') for sg in row.get('reparti_assegnati') or [])
            if (not emp or _solver_excluded(emp, countable_groups)) and not has_forced:
                continue
            for sl in _row_slots(row, slots):
                if sl not in slot_names.get(d, {}):
                    continue
                if _v100_activity_slot(data, row, sl):
                    slot_names[d][sl].add(nome)  # presente e impegnato: non conta in vendita né nei reparti
                    continue
                fg = _v92_forced_group(row, sl)
                if fg:
                    # v92: copertura assegnata dal direttore -> presenza fissa nel reparto indicato
                    slot_names[d][sl].add(nome)
                    if _group_counts_curve(gdefs.get(fg, {})):
                        curve_slot_names[(d, sl)].add(nome)
                    if gdefs.get(fg) and not gdefs[fg].get('escludi'):
                        group_slot_names[(fg, d, sl)].add(nome)
                    continue
                if not emp or _solver_excluded(emp, countable_groups):
                    continue
                slot_names[d][sl].add(nome)
                gname = _assigned_group_for_slot(row, emp, sl)
                gdef = gdefs.get(gname, {})
                if _group_counts_curve(gdef):
                    curve_slot_names[(d, sl)].add(nome)
                if gdef and not gdef.get('escludi') and _eligible_for_group(emp, gdef):
                    group_slot_names[(gname, d, sl)].add(nome)

    global_count = {d: {sl: len(curve_slot_names[(d, sl)]) for sl in slots} for d in DAYS}
    group_count = _GroupCov445({k: len(v) for k, v in group_slot_names.items()})
    group_count.nomi = group_slot_names  # D-445: servono i nomi per sapere chi puo' seguire anche la zona vicina
    return global_count, group_count, slot_names, emp_by_name

def _preferred_slot_map(data, slots, frozen_days=None):
    frozen_days = frozen_days or set()
    out = defaultdict(set)  # (name,d) -> set(slots)
    for d, rows in _manual_rows(data, 'turni_manual_preferred').items():
        if d in frozen_days:
            continue
        for row in rows:
            nome = row.get('nome')
            if not nome:
                continue
            for sl in _row_slots(row, slots):
                out[(nome, d)].add(sl)
    return out



def _v99_preferred_rows_by_source(data, slots, frozen_days=None):
    """RS-16: turni da conservare con la loro fonte. 'pubblicata' = copia della settimana gia' pubblicata (regola
    stabilita_post_pubblicazione); 'manuale' = turni segnati «preferito» dal direttore (regola turni_manual_preferred);
    '' = file di versioni precedenti senza fonte (comportamento storico: modalita' unica)."""
    frozen_days = frozen_days or set()
    out = defaultdict(lambda: defaultdict(set))  # fonte -> (name,d) -> slots
    for d, rows in _manual_rows(data, 'turni_manual_preferred').items():
        if d in frozen_days:
            continue
        for row in rows:
            nome = row.get('nome')
            if not nome:
                continue
            fonte = str(row.get('fonte_stabilita') or '').strip().lower()
            fonte = fonte if fonte in ('pubblicata', 'manuale') else ''
            for sl in _row_slots(row, slots):
                out[fonte][(nome, d)].add(sl)
    return out


def _v99_curve_hints(model, data, x, slots, hard_min, curve, active, cfg, gran):
    """Esperimento B (spento di default, cfg['sperimentale_partenza_curva']): punto di partenza dai quarti d'ora con piu'
    domanda residua (curva, gia' al netto dei turni bloccati). Solo AddHint: nessun vincolo, nessuna regola cambiata.
    Idea ispirata a Staffjoy Chomp (finestre di domanda, MIT); codice originale."""
    days_open = [d for d in DAYS if any(float(curve[d][sl]) > 0 for sl in slots)]
    if not days_open:
        return 0
    res = {d: {sl: float(curve[d][sl]) for sl in slots} for d in DAYS}
    max_day_h = float(cfg.get('max_ore_giorno', 8) or 8)
    def free(name, d, sl):
        var = x.get((name, d, sl))
        if var is None or not hasattr(var, 'Index'):
            return None
        try:
            if list(model.Proto().variables[var.Index()].domain) in ([0, 0], [1, 1]):
                return None
        except Exception:
            return None
        return var
    people = []
    for e in active:
        name = e.get('nome')
        if not name:
            continue
        try:
            fte = float(e.get('fte', 0) or 0)
        except Exception:
            fte = 0.0
        ndays = max(1, _contract_base_days(e))
        per_day = min(max_day_h, fte / ndays if fte > 0 else 0.0)
        length = int(round(per_day * 60 / gran))
        avail = {d: [sl for sl in slots if free(name, d, sl) is not None] for d in days_open}
        avail = {d: v for d, v in avail.items() if len(v) >= max(1, length)}
        if length <= 0 or not avail:
            continue
        people.append((len(avail), name, ndays, length, avail))
    people.sort()
    hinted = 0
    for _, name, ndays, length, avail in people:
        best = []
        for d, av in avail.items():
            avs = set(av)
            top, top_v = None, -1.0
            for i, sl in enumerate(slots):
                win = slots[i:i + length]
                if len(win) < length or any(w not in avs for w in win):
                    continue
                v = sum(max(0.0, res[d][w]) for w in win)
                if v > top_v:
                    top, top_v = win, v
            if top is not None and top_v > 0:
                best.append((top_v, d, top))
        best.sort(reverse=True)
        chosen = {d: win for _, d, win in best[:ndays]}
        for d in avail:
            win = set(chosen.get(d, []))
            for sl in slots:
                var = free(name, d, sl)
                if var is None:
                    continue
                model.AddHint(var, 1 if sl in win else 0)
                hinted += 1
            for w in win:
                res[d][w] -= 1.0
    return hinted


def _blocked_reason_map(e, blocked_reasons=None):
    blocked_reasons = blocked_reasons or defaultdict(dict)
    out = {}
    dettaglio = e.get('dettaglio_indisponibilita') or []
    for it in dettaglio:
        d = (it.get('giorno') or '').strip().upper()
        if d in DAYS:
            motivo = (it.get('motivo') or 'INDISPONIBILE').strip().upper()
            out[d] = motivo
    for d in e.get('indisponibile_settimana', []) or []:
        d = (d or '').strip().upper()
        if d in DAYS and d not in out:
            out[d] = 'INDISPONIBILE'
    for d, h in (e.get('ore_lavorate_fuori_pv') or {}).items():
        d = (d or '').strip().upper()
        try:
            hh = float(h or 0)
        except Exception:
            hh = 0.0
        if d in DAYS and hh > 0:
            out[d] = 'FORMAZIONE'
    for d, caus in (blocked_reasons.get(e['nome'], {}) or {}).items():
        out[d] = (caus or 'INDISPONIBILE').strip().upper()
    if e.get('in_ferie_settimana'):
        for d in DAYS:
            out.setdefault(d, 'FERIE')
    return out

def _precheck(data, slots, hard_min, partial, blocked_days=None, countable_groups=None, frozen_days=None, day_slots=None, open_ranges=None, constraint_modes=None, locked_group_cov=None):
    issues = []
    locked_group_cov = locked_group_cov or {}
    constraint_modes = constraint_modes or {}
    mode_general = constraint_modes.get('presidio_min_gen', 'hard')
    mode_group = constraint_modes.get('presidio_min_rep', 'hard')
    mode_cash = constraint_modes.get('cassa', 'hard')
    mode_key_open = constraint_modes.get('chiavi_apertura', 'hard')
    mode_key_close = constraint_modes.get('chiavi_chiusura', 'hard')
    blocked_days = blocked_days or defaultdict(set)
    countable_groups = countable_groups or set()
    frozen_days = frozen_days or set()
    day_slots = day_slots or {d: set(slots) for d in DAYS}
    open_ranges = open_ranges or {d: None for d in DAYS}

    for d in DAYS:
        if mode_general != 'hard':
            continue
        if not day_slots.get(d):
            continue
        for sl in slots:
            if sl not in day_slots[d]:
                continue
            eligible = 0
            for e in data['dipendenti']:
                if _solver_excluded(e, countable_groups) or _v96_not_planned(e):
                    continue
                if _day_blocked(e, d, blocked_days, frozen_days):
                    continue
                if sl in partial[e['nome']].get(d, set()):
                    continue
                eligible += 1
            if eligible < hard_min[d][sl]:
                issues.append({
                    'tipo': 'PRESIDIO_MIN_GENERALE',
                    'giorno': d,
                    'ora': _fmt_time(sl),
                    'minimo': hard_min[d][sl],
                    'eligibili': eligible
                })

    # Precheck gruppi/reparti e cassa: evita timeout su input impossibile.
    groups = data.get('gruppi_presidio') or []
    for gdef in groups:
        gname = (gdef.get('nome') or '').strip()
        if not gname or gdef.get('escludi'):
            continue
        solo_cassa = bool(gdef.get('solo_cassa')) or gname.strip().upper() == 'CASSA'
        if _group_mode_v95(gdef, mode_cash if solo_cassa else mode_group) != 'hard':
            continue
        for d in DAYS:
            if not day_slots.get(d):
                continue
            for sl in slots:
                if sl not in day_slots[d]:
                    continue
                req = _group_min_for_slot(gdef, d, sl, open_ranges)
                if req <= 0:
                    continue
                eligible = 0
                for e in data['dipendenti']:
                    if _solver_excluded(e, countable_groups) or _v96_not_planned(e):
                        continue
                    if _day_blocked(e, d, blocked_days, frozen_days):
                        continue
                    if sl in partial[e['nome']].get(d, set()):
                        continue
                    if _eligible_for_group(e, gdef):
                        eligible += 1
                # v92: turni bloccati e coperture assegnate dal direttore contano gia' nel reparto
                eligible += int(locked_group_cov.get((gname.strip().upper(), d, sl), 0) or 0)
                if eligible < req:
                    issues.append({
                        'tipo': 'PRESIDIO_GRUPPO_CASSA' if solo_cassa else 'PRESIDIO_GRUPPO',
                        'gruppo': gname,
                        'giorno': d,
                        'ora': _fmt_time(sl),
                        'minimo': req,
                        'eligibili': eligible
                    })

    # Precheck chiavi apertura/chiusura. RC-01: vale sempre se la regola è obbligatoria e il minimo è > 0
    # (prima entrava in azione solo se almeno un dipendente aveva un flag chiavi: nessuna chiave = nessun controllo).
    cfg = data.get('config', {}) or {}
    keys_configured = True
    min_ap = _to_int(data.get('apertura_min_chiavi', cfg.get('apertura_min_chiavi', 1)), 1)
    min_ch = _to_int(data.get('chiusura_min_chiavi', cfg.get('chiusura_min_chiavi', 1)), 1)
    if keys_configured:
        for d in DAYS:
            ds = sorted(day_slots.get(d, []))
            if not ds:
                continue
            checks = [
                ('CHIAVI_APERTURA', min_ap, ds[0], 'chiavi_apertura', mode_key_open),
                ('CHIAVI_CHIUSURA', min_ch, ds[-1], 'chiavi_chiusura', mode_key_close),
            ]
            for tipo, req, sl, flag, key_mode in checks:
                if key_mode != 'hard':
                    continue
                if req <= 0:
                    continue
                eligible = 0
                for e in data['dipendenti']:
                    if _solver_excluded(e, countable_groups) or _v96_not_planned(e):
                        continue
                    if not e.get(flag):
                        continue
                    if _day_blocked(e, d, blocked_days, frozen_days):
                        continue
                    if sl in partial[e['nome']].get(d, set()):
                        continue
                    eligible += 1
                if eligible < req:
                    issues.append({'tipo': tipo, 'giorno': d, 'ora': _fmt_time(sl), 'minimo': req, 'eligibili': eligible})
    return issues

def _v93_reference_year(week_start):
    try:
        d = datetime.date.fromisoformat(str(week_start)[:10])
    except Exception:
        return None
    return (d - datetime.timedelta(days=d.weekday()) + datetime.timedelta(days=3)).year


def _v93_history_week_ok(wk_key, current_week):
    wk, cur = str(wk_key or '')[:10], str(current_week or '')[:10]
    if not cur:
        return wk != cur
    try:
        dw, dc = datetime.date.fromisoformat(wk), datetime.date.fromisoformat(cur)
    except Exception:
        return False
    dw -= datetime.timedelta(days=dw.weekday()); dc -= datetime.timedelta(days=dc.weekday())
    return dw < dc and _v93_reference_year(dw.isoformat()) == _v93_reference_year(dc.isoformat())


_V93_TOLLERANZA_AP_CH_MIN = 15


def _v93_close_slot(ds, gran):
    """Quarto d'ora che un turno deve coprire per essere una CHIUSURA (fine >= chiusura - 15'): stessa definizione
    del programma (app/rotation93.js). ds = fasce del giorno ordinate."""
    if not ds:
        return None
    target = ds[-1] + gran - _V93_TOLLERANZA_AP_CH_MIN - gran
    return target if target in ds else ds[-1]


def _v93_shift_flags(segs, open_m, close_m, split_min):
    if not segs:
        return {'apertura': False, 'chiusura': False, 'spezzato': False}
    gaps = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]
    return {'apertura': segs[0][0] <= open_m + _V93_TOLLERANZA_AP_CH_MIN,
            'chiusura': segs[-1][1] >= close_m - _V93_TOLLERANZA_AP_CH_MIN,
            'spezzato': bool(gaps) and max(gaps) >= split_min}


def _v93_manual_week_counts(data, preserved_rows, blocked_days, frozen_days, day_slots, split_count_min):
    emp = {e.get('nome'): e for e in (data.get('dipendenti') or []) if e.get('nome')}
    gran = _to_int((data.get('config') or {}).get('gran_slot', 15), 15)
    out = {}
    for d, rows in (preserved_rows or {}).items():
        ds = sorted(day_slots.get(d) or [])
        if d not in DAYS or not ds:
            continue
        for r in rows or []:
            n = r.get('nome')
            if not n or n not in emp or str(r.get('causale') or '').strip() or _row_minutes(r) <= 0:
                continue
            if not _day_blocked(emp[n], d, blocked_days, frozen_days):
                continue  # giorno con variabili del motore: gia' contato dal modello
            segs = _diag_segments_from_row(r)
            c = out.setdefault(n, {'aperture': 0, 'chiusure': 0, 'spezzati': 0, 'spezzati_tutti': 0, 'sabati': 0, 'domeniche': 0, 'giorni': [],
                                   'mattine': 0, 'pomeriggi': 0, 'intermedi': 0})
            fl = _v93_shift_flags(segs, ds[0], ds[-1] + gran, split_count_min)
            # v96 (D-142): anche la tipologia del turno fissato conta una volta nella settimana
            _t96 = _v96_shift_type(segs, ds[0], ds[-1] + gran, split_count_min)
            if _t96 in ('mattina', 'pomeriggio', 'intermedio'):
                c[{'mattina': 'mattine', 'pomeriggio': 'pomeriggi', 'intermedio': 'intermedi'}[_t96]] += 1
            c['aperture'] += int(fl['apertura'])
            c['chiusure'] += int(fl['chiusura'])
            c['spezzati'] += int(fl['spezzato'])
            c['spezzati_tutti'] += int(_v97_tipo_turno(sorted(segs), data.get('config') or {}) in ('spezzato', 'spezzato_lungo'))
            c['sabati'] += int(d == 'SAB'); c['domeniche'] += int(d == 'DOM')
            c['giorni'].append(d)
    return out


# ---------------------------------------------------------------------------------------------------------------
# v96 (collaudo reale 95, punti 14 e 17-24): pianificazione distinta dal presidio, classificazione unica dei turni,
# equita' proporzionale (opportunita' reali, nuovi assunti neutri, cambio anno con finestra mobile) e preferenze.
# Fonte unica della definizione: app/rotation93.js (classify) <-> _v96_shift_type. D-140..D-146.
# ---------------------------------------------------------------------------------------------------------------
_V96_ZONA_CENTRALE_MIN = 60   # +/- 60' attorno a meta' giornata: mattina = non arriva oltre, pomeriggio = non parte prima
_V96_FINESTRA_SETTIMANE = 8   # finestra mobile (anche a cavallo d'anno) per consecutivita' e recenza
_V96_RIPORTO_ANNO_PRECEDENTE = 0.25  # quota dello scostamento dell'anno precedente che passa al nuovo anno (mai infinito)
_V96_TOLLERANZA_WEEKEND = 0.06       # +/- 6% delle opportunita' (minimo 1) = dentro tolleranza
_V96_TOLLERANZA_TIPI = 0.10          # +/- 10% delle giornate lavorate (minimo 1) per mattine/pomeriggi/spezzati/aperture/chiusure
_V96_TIPI = ('mattine', 'pomeriggi', 'intermedi', 'spezzati', 'aperture', 'chiusure')


def _v96_not_planned(e):
    """True se la persona NON riceve un orario dal motore. Distinto dal presidio (D-140): chi e' escluso dal presidio
    commerciale viene comunque pianificato (ore di contratto, regole, riposi) ma non conta nella copertura."""
    if e.get('in_ferie_settimana') or e.get('escluso_pianificazione'):
        return True
    if str(e.get('pianificazione') or '').strip().lower() in ('manuale', 'non_disponibile', 'non_pianificare'):
        return True
    return (e.get('gruppo_presidio') or '').strip().upper() == 'REGIA'


def _v96_zones(open_m, close_m):
    mid = (open_m + close_m) / 2.0
    return mid - _V96_ZONA_CENTRALE_MIN, mid + _V96_ZONA_CENTRALE_MIN


def _v96_shift_type(segs, open_m, close_m, split_min):
    """'spezzato' | 'mattina' | 'pomeriggio' | 'intermedio' | None. Spezzato = pausa >= soglia di conteggio (una pausa
    breve obbligatoria NON e' uno spezzato). Mattina = continuato che non lavora dopo meta' giornata + 60';
    pomeriggio = continuato che non lavora prima di meta' giornata - 60'; intermedio = il resto."""
    if not segs:
        return None
    gaps = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]
    if gaps and max(gaps) >= split_min:
        return 'spezzato'
    early_end, late_start = _v96_zones(open_m, close_m)
    early = segs[0][0] < early_end
    late = segs[-1][1] > late_start
    if early and not late:
        return 'mattina'
    if late and not early:
        return 'pomeriggio'
    return 'intermedio'


def _v96_week_monday(iso):
    try:
        d = datetime.date.fromisoformat(str(iso)[:10])
    except Exception:
        return None
    return d - datetime.timedelta(days=d.weekday())


def _v96_weekend_quota(e_or_giorni):
    """Quota per le opportunita' del weekend: i contratti da 4-5 giorni valgono 1 (un 30 h non lavora per forza meno
    domeniche di un 40 h), quelli piu' corti in proporzione ai giorni (minimo 0,4)."""
    g = e_or_giorni if isinstance(e_or_giorni, (int, float)) else _contract_base_days(e_or_giorni)
    try:
        g = float(g)
    except Exception:
        g = 5.0
    return 1.0 if g >= 4 else max(0.4, g / 5.0)


def _v96_weekend_only(e):
    """Contratto solo weekend: non entra nel confronto dei weekend (li lavora per contratto, nessun debito/credito)."""
    if e.get('contratto_weekend') or e.get('solo_weekend'):
        return True
    off = set(e.get('off_days_fissi') or [])
    return all(d in off for d in DAYS[:5])


def _v96_band(s):
    """Penalita' progressiva sullo scostamento normalizzato s = scostamento / tolleranza.
    Dentro la tolleranza pendenza lieve, poi 3x e 6x: riequilibrio graduale, mai un vincolo."""
    s = float(s)
    if s >= 0:
        return min(s, 1.0) + 3.0 * max(0.0, min(s, 2.0) - 1.0) + 6.0 * max(0.0, min(s, 4.0) - 2.0)
    return -(min(-s, 1.0) + 2.0 * max(0.0, min(-s, 3.0) - 1.0))


def _v96_history_stats(data, current_week, people):
    """Statistiche di equita' per persona dallo storico consolidato (settimane validate/pubblicate).

    Anno = settimane PRECEDENTI dello stesso anno di riferimento (D-53); riporto = 25% dello scostamento dell'anno
    prima; finestra = ultime 8 settimane anche a cavallo d'anno (consecutivita').
    Opportunita': una settimana conta solo se la persona c'era (record nello storico) e, se lo storico lo dice, era
    disponibile quel giorno con il negozio aperto. Ferie, assenze e periodi prima dell'assunzione non creano debiti.
    people: lista di dict dipendente (nome, employee_id, giorni_lav_contratto, wk_disponibile, off_days_fissi...).
    """
    rot_payload = data.get('rotazioni_v62') or data.get('rotazioni_v63') or {}
    hist = rot_payload.get('rotazioni_history') or {}
    cur = _v96_week_monday(current_week)
    cur_year = _v93_reference_year(current_week) if current_week else None
    weeks = []
    for wk_key, wk_data in (hist or {}).items():
        m = _v96_week_monday(wk_key)
        if m is None or (cur is not None and m >= cur):
            continue  # mai settimane future o la settimana in calcolo (ipotesi precedenti della stessa settimana)
        weeks.append((m, _v93_reference_year(m.isoformat()), wk_data or {}))
    weeks.sort(key=lambda t: t[0])
    # Giorni aperti per settimana (se lo storico non lo dice: aperto se qualcuno ci ha lavorato).
    def _open(wk_data, field):
        flag = (wk_data.get('aperto') or {}).get(field)
        if flag is not None:
            return bool(flag)
        return any(int((rv or {}).get(field, 0) or 0) > 0 for rv in (wk_data.get('dipendenti') or {}).values())
    by_ident = {}
    for e in people:
        ident = str(e.get('employee_id') or e.get('nome'))
        by_ident[ident] = e.get('nome')
    def _rec(wk_data, e):
        dips = wk_data.get('dipendenti') or {}
        ident = str(e.get('employee_id') or '')
        if ident:
            for nm, rv in dips.items():
                if str((rv or {}).get('employee_id') or '') == ident:
                    return rv or {}
        return dips.get(e.get('nome'))
    out = {}
    for e in people:
        nm = e['nome']
        st = {'anno': defaultdict(float), 'opp': defaultdict(float), 'oppq': defaultdict(float),
              'prev': defaultdict(float), 'prev_opp': defaultdict(float), 'prev_oppq': defaultdict(float),
              'finestra': [], 'settimane_anno': 0}
        for m, yr, wk_data in weeks:
            r = _rec(wk_data, e)
            if r is None:
                continue  # non era in servizio / ferie tutta la settimana: nessuna opportunita'
            q = _v96_weekend_quota(_to_int(r.get('contratto_giorni'), 0) or e)
            same = (cur_year is None or yr == cur_year)
            prev = (cur_year is not None and yr == cur_year - 1)
            giorni = float(r.get('giorni', 0) or 0)
            if giorni <= 0 and not r.get('dom_disponibile') and not r.get('sab_disponibile'):
                continue  # settimana non in servizio (riga a zero dell'organico): niente valori, occasioni, finestra
            # Il programma scrive una riga a zero per TUTTO l'organico (anche chi era in ferie tutta la settimana): senza
            # i campi di disponibilita' (storico precedente alla v96) conta come opportunita' solo una settimana lavorata.
            def _disp(field):
                if field in r:
                    return r.get(field) is not False
                return giorni > 0
            vals = {
                'domeniche': (float(r.get('domeniche', 0) or 0),
                              1.0 if (_disp('dom_disponibile') and _open(wk_data, 'domeniche')) else 0.0, q),
                'sabati': (float(r.get('sabati', 0) or 0),
                           1.0 if (_disp('sab_disponibile') and _open(wk_data, 'sabati')) else 0.0, q),
                'festivi': (float(r.get('festivi', 0) or 0), float(r.get('festivi_disponibili', 0) or 0), 1.0),
                'weekend_liberi': (float(r.get('weekend_libero', 0) or 0), 1.0 if r.get('weekend_libero') is not None else 0.0, 1.0),
            }
            for k in _V96_TIPI:
                vals[k] = (float(r.get(k, 0) or 0), giorni if (k in r or k in ('spezzati', 'aperture', 'chiusure')) else 0.0, 1.0)
            for k, (v, o, qq) in vals.items():
                if same:
                    st['anno'][k] += v; st['opp'][k] += o; st['oppq'][k] += o * qq
                elif prev:
                    st['prev'][k] += v; st['prev_opp'][k] += o; st['prev_oppq'][k] += o * qq
            if same:
                st['settimane_anno'] += 1
            st['finestra'].append({'settimana': m.isoformat(), 'sab': float(r.get('sabati', 0) or 0) > 0,
                                   'dom': float(r.get('domeniche', 0) or 0) > 0})
        st['finestra'] = st['finestra'][-_V96_FINESTRA_SETTIMANE:]
        out[nm] = st
    return out


def _v96_equity_targets(stats, people, keys=('domeniche', 'sabati', 'festivi') + _V96_TIPI):
    """Atteso proporzionale, scostamento e scostamento normalizzato per persona e tipologia.

    atteso[p,k] = tasso del gruppo x opportunita' pesate di p; tasso = somma lavorate / somma opportunita' pesate tra
    le persone confrontabili (i contratti solo weekend sono esclusi dal confronto dei weekend)."""
    res = {e['nome']: {} for e in people}
    for k in keys:
        weekend_key = k in ('domeniche', 'sabati')
        pool = [e for e in people if not (weekend_key and (_v96_weekend_only(e) or e.get('wk_disponibile') is False))]
        for scope, a, o in (('anno', 'anno', 'oppq'), ('prev', 'prev', 'prev_oppq')):
            tot_v = sum(stats[e['nome']][a][k] for e in pool)
            tot_o = sum(stats[e['nome']][o][k] for e in pool)
            rate = (tot_v / tot_o) if tot_o > 0 else 0.0
            for e in people:
                s = stats[e['nome']]
                inpool = e in pool
                exp = rate * s[o][k] if inpool else s[a][k]
                dev = (s[a][k] - exp) if inpool else 0.0
                n_opp = s['opp' if scope == 'anno' else 'prev_opp'][k]
                tolv = max(1.0, (_V96_TOLLERANZA_WEEKEND if k in ('domeniche', 'sabati', 'festivi') else _V96_TOLLERANZA_TIPI) * n_opp)
                res[e['nome']].setdefault(k, {})[scope] = {
                    'lavorate': round(s[a][k], 2), 'opportunita': round(n_opp, 2), 'atteso': round(exp, 2),
                    'scostamento': round(dev, 2), 'tolleranza': round(tolv, 2), 'tasso_gruppo': round(rate, 4),
                    'confrontato': inpool}
        for e in people:
            r = res[e['nome']][k]
            eff = r['anno']['scostamento'] + _V96_RIPORTO_ANNO_PRECEDENTE * r['prev']['scostamento']
            r['scostamento_effettivo'] = round(eff, 2)
            r['s'] = round(eff / r['anno']['tolleranza'], 3) if r['anno']['confrontato'] else 0.0
    for e in people:
        w = stats[e['nome']]['finestra']
        def _run(field):
            n = 0
            for it in reversed(w):
                if it[field]:
                    n += 1
                else:
                    break
            return n
        since_free = 0
        for it in reversed(w):
            if it['sab'] or it['dom']:
                since_free += 1
            else:
                break
        res[e['nome']]['consecutive'] = {'domeniche': _run('dom'), 'sabati': _run('sab'),
                                         'settimane_senza_weekend_libero': since_free, 'finestra': len(w)}
    return res


def _solve(data, allow_overtime=False, overtime_max_h=0.0, solution_label='A'):
    cfg = data['config']
    v91_rules_used = {}  # v91 (T-50): valori delle regole realmente usati nel modello, riportati nell'output
    pausa_min = _effective_split_pause_min(cfg)
    gran, slots, hard_min, curve, day_slots, open_ranges = _build_slot_grid(data)
    act_extra_v98 = _v98_act_extra_slots(data, gran)  # EV-36: intervalli fuori orario solo per attività
    slot_max = _build_slot_max(data, slots, day_slots)
    week_start_date, today_date, frozen_days = _week_context(data)
    max_turno_min = max(60, min(1440, _to_int(cfg.get('max_turno_min', 480), 480)))
    max_turno_slots = max(1, int(math.floor(max_turno_min / gran)))
    min_turno_slots_default = max(1, int(math.ceil(_to_int(cfg.get('min_turno_min', 180), 180) / gran)))
    max_cont_min_v408, max_cont_mode_v408 = _d408_max_continuo(cfg)
    six_hour_slots = max(1, int(math.floor(max_cont_min_v408 / gran)))
    split_from_v408 = _d408_spezzato_da(cfg)
    split_from_slots_v408 = max(1, int(math.floor(split_from_v408 / gran)))
    break_slots = max(1, int(math.ceil(pausa_min / gran)))
    min_part_min = _to_int(cfg.get('min_parte_spezzato_min', cfg.get('min_turno_min', 180)), 180)
    min_segment_slots = max(1, int(math.ceil(min_part_min / gran)))
    max_pause_min = _to_int(cfg.get('max_pausa_spezzato_min', 180), 180)
    split_count_min = _to_int(cfg.get('soglia_conteggio_spezzato_min', 120), 120)
    max_split_count_week = _to_int(cfg.get('max_spezzati_lunghi_sett', 3), 3)
    rest_between_min = _to_int(cfg.get('riposo_tra_turni_min', 660), 660)
    vincoli_cfg = cfg.get('vincoli') or {}
    rules_v63 = cfg.get('rules_v61') or cfg.get('rules_v63') or {}
    rule_weights_v63 = rules_v63.get('pesi') or {}
    rule_limits_v63 = rules_v63.get('limiti') or {}
    def _mode_v63(name, default='hard'):
        return str(vincoli_cfg.get(name, default) or default).strip().lower()
    no_split_under_6h_mode = _mode_v63('no_spezzato_sotto_6h', 'hard')
    no_split_under_6h_hard = no_split_under_6h_mode == 'hard'
    pausa_breve_v97 = _v97_pausa_breve_max(cfg)
    parti_pausa_hard_v97 = _v97_parti_pausa_hard(cfg)
    pausa_ovunque_v97 = str(cfg.get('turno_con_pausa_generati', 'indisponibilita') or '').strip().lower() == 'sempre'
    floor_part_slots_v97 = min(min_segment_slots, max(1, int(math.ceil(120 / gran))))  # turno con pausa: parti di almeno 2 h
    ore_contrattuali_mode_v63 = _mode_v63('ore_contrattuali', 'hard')
    max_ore_giorno_mode_v63 = _mode_v63('max_ore_giorno', 'hard')
    min_ore_turno_mode_v63 = _mode_v63('min_ore_turno', 'hard')
    riposo_11h_mode_v63 = _mode_v63('riposo_11h', 'hard')
    riposi_minimi_mode_v63 = _mode_v63('riposi_minimi', 'hard')
    riposi_consecutivi_mode_v63 = _mode_v63('riposi_consecutivi', 'soft')
    max_giorni_consecutivi_mode_v63 = _mode_v63('max_giorni_consecutivi', 'soft')
    max_spezzati_mode_v63 = _mode_v63('max_spezzati_sett', 'soft')
    min_parte_spezzato_mode_v63 = _mode_v63('min_parte_spezzato', 'hard')
    max_pausa_spezzato_mode_v63 = _mode_v63('max_pausa_spezzato', 'hard')
    presidio_min_mode_v63 = _mode_v63('presidio_min_gen', 'hard')
    presidio_max_mode_v63 = _mode_v63('presidio_max_gen', 'soft')
    presidio_target_curve_mode_v63 = _mode_v63('presidio_target_curva', 'soft')
    presidio_rep_mode_v63 = _mode_v63('presidio_min_rep', 'hard')
    presidio_target_rep_mode_v63 = _mode_v63('target_rep', 'soft')
    fallback_rep_mode_v63 = _mode_v63('fallback_reparto', 'soft')
    cassa_min_mode_v63 = _mode_v63('cassa', 'hard')
    chiavi_apertura_mode_v63 = _mode_v63('chiavi_apertura', 'hard')
    chiavi_chiusura_mode_v63 = _mode_v63('chiavi_chiusura', 'hard')
    cassa_max_mode_v63 = _mode_v63('cassa_max_ore_persona', 'soft')
    manual_preferred_mode_v63 = _mode_v63('turni_manual_preferred', 'soft')
    stabilita_mode_v63 = _mode_v63('stabilita_post_pubblicazione', 'soft')
    fairness_chiusure_mode_v63 = _mode_v63('equita_chiusure', 'soft')
    fairness_weekend_mode_v63 = _mode_v63('equita_weekend', 'soft')
    fairness_spezzati_mode_v63 = _mode_v63('equita_spezzati', 'soft')
    regole_pausa_mode_v409 = _mode_v63('regole_pausa', 'hard')
    # v91: la modalita' 'con mancanze' vale anche per la B (straordinario autorizzato entro il tetto).
    guaranteed_a_mode = bool(cfg.get('a_guaranteed_mode_v72'))
    # v99.8 (D-451): i minimi fissi non stanno tutti insieme. Ore di contratto, chiavi, cassa e presidio restano obbligatori;
    # gli altri minimi fissi diventano mancanze del primo livello: se ne copre il piu' possibile, POI curva e budget.
    minimi_ridotti_v451 = bool(cfg.get('minimi_fissi_ridotti_v451')) and not guaranteed_a_mode
    requested_min = copy.deepcopy(hard_min)
    requested_max = copy.deepcopy(slot_max)
    if presidio_min_mode_v63 != 'hard':
        for d in DAYS:
            for sl in slots:
                hard_min[d][sl] = 0
    if presidio_target_curve_mode_v63 == 'off':
        for d in DAYS:
            for sl in slots:
                curve[d][sl] = float(hard_min[d][sl])
    if presidio_max_mode_v63 != 'hard':
        for d in DAYS:
            for sl in slots:
                slot_max[d][sl] = None
    priorities = _effective_priorities(cfg)
    for d in frozen_days:
        for sl in slots:
            hard_min[d][sl] = 0
            curve[d][sl] = 0.0
        day_slots[d] = set()
    # Soluzione B: straordinario equo autorizzato solo come fallback.
    # Non rilassa riposo 11h, cassa, chiavi, minimi presidio o CCNL: consente solo ore in più.
    try:
        overtime_max_h = float(overtime_max_h or 0.0)
    except Exception:
        overtime_max_h = 0.0
    overtime_slots_allowed = max(0, int(round(overtime_max_h * 60.0 / float(gran)))) if allow_overtime else 0
    partial = _partial_unavailability(data, slots)
    abs_hours_map, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, frozen_days)
    preserved_work_days = defaultdict(set)
    for _d, _rows in (preserved_rows or {}).items():
        for _r in _rows or []:
            _n = _r.get('nome') or _r.get('dipendente')
            _caus = (_r.get('causale') or '').strip().upper()
            if _n and _caus not in {'MALATTIA','FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA','INDISPONIBILE'} and _row_minutes(_r) > 0:
                preserved_work_days[_n].add(_d)
    countable_groups = {str(g.get('nome','')).strip().upper() for g in (data.get('gruppi_presidio') or []) if not g.get('escludi')}
    if not countable_groups:
        countable_groups = {str(e.get('gruppo_presidio','')).strip().upper() for e in data.get('dipendenti', []) if str(e.get('gruppo_presidio','')).strip()}
    # v93 (D-52): turni gia' fissati nella settimana (inseriti a mano e bloccati, fissi rigidi, giorni congelati).
    # Contano UNA volta nei contatori della settimana con la stessa definizione dei turni calcolati (apertura =
    # copre il primo quarto d'ora di apertura, chiusura = copre l'ultimo, spezzato = pausa >= soglia di conteggio).
    manual_counts_v93 = _v93_manual_week_counts(data, preserved_rows, blocked_days, frozen_days, day_slots, split_count_min)

    # I turni manuali bloccati e i giorni già congelati contano come copertura già presente.
    # Quindi sottraiamo quella copertura dal fabbisogno residuo che il solver deve generare.
    locked_global_cov, locked_group_cov, locked_slot_names, emp_by_name_locked = _preserved_coverage_maps(data, preserved_rows, slots, countable_groups)
    pre_max_issues = []
    for d in DAYS:
        for sl in slots:
            already = int(locked_global_cov.get(d, {}).get(sl, 0) or 0)
            requested_min[d][sl] = max(0, int(requested_min[d][sl]) - already)
            if requested_max.get(d, {}).get(sl) is not None:
                requested_max[d][sl] = max(0, int(requested_max[d][sl]) - already)
            cap = slot_max.get(d, {}).get(sl)
            if cap is not None:
                if already > cap:
                    pre_max_issues.append({
                        'tipo': 'PRESIDIO_MAX_SUPERATO_DA_TURNI_BLOCCATI',
                        'giorno': d,
                        'ora': _fmt_time(sl),
                        'massimo': cap,
                        'gia_bloccati': already
                    })
                slot_max[d][sl] = max(0, int(cap) - already)
            if already > 0:
                hard_min[d][sl] = max(0, hard_min[d][sl] - already)
                curve[d][sl] = max(float(hard_min[d][sl]), max(0.0, float(curve[d][sl]) - already))
            cap_residuo = slot_max.get(d, {}).get(sl)
            if cap_residuo is not None and cap_residuo < hard_min[d][sl]:
                pre_max_issues.append({
                    'tipo': 'PRESIDIO_MAX_INFERIORE_AL_MINIMO',
                    'giorno': d,
                    'ora': _fmt_time(sl),
                    'minimo_residuo': hard_min[d][sl],
                    'massimo_residuo': cap_residuo
                })

    pre_issues = pre_max_issues + _precheck(
        data, slots, hard_min, partial, blocked_days, countable_groups,
        frozen_days, day_slots, open_ranges,
        {
            'presidio_min_gen': presidio_min_mode_v63,
            'presidio_min_rep': presidio_rep_mode_v63,
            'cassa': cassa_min_mode_v63,
            'chiavi_apertura': chiavi_apertura_mode_v63,
            'chiavi_chiusura': chiavi_chiusura_mode_v63,
        },
        locked_group_cov=locked_group_cov,
    )

    if pre_issues:
        return {
            'status': 'INFEASIBLE',
            'reason': 'PRECHECK_HARD_MIN',
            'precheck_issues': pre_issues,
            'gran': gran,
            'slots': slots,
            'hard_min': hard_min,
            'curve': curve,
            'solution': None,
        }

    active = []
    excluded = []
    for e in data['dipendenti']:
        # v96 (D-140): pianificato != conta nel presidio. Chi e' escluso dal presidio commerciale riceve un orario
        # (ore, riposi, regole) ma non entra nella copertura di negozio, reparti e cassa (lista «counting»).
        if _v96_not_planned(e):
            excluded.append(e)
        else:
            active.append(e)
    counting = [e for e in active if not _solver_excluded(e, countable_groups)]

    model = cp_model.CpModel()
    x = {}
    wd = {}
    pick = {}
    starts_by_day = defaultdict(list)
    overtime_vars = {}
    split_count_terms = defaultdict(list)
    split_day_by_emp_day = {}
    split_v417 = {}  # (persona, giorno) -> (spezzato vero 0/1, due parti 0/1) dei turni flessibili
    split_cap_terms_v409 = defaultdict(list)  # D-409: il massimo a settimana conta tutti gli spezzati (pausa oltre la pausa breve)
    tipo_days_v397 = defaultdict(list)  # D-397: (nome, id tipologia) -> giorni in cui il suo spezzato e' di quella tipologia
    fixed_week_template = {}
    rule_soft_terms = []


    # Decision vars
    for e in active:
        name = e['nome']
        if e.get('fisso'):
            # v45: dipendente fisso = scelta unica settimanale del template.
            # Se il solver sceglie A, tutti i giorni lavorati usano A; idem B/C.
            # REST resta libero per rispettare riposi, ferie, chiusure o indisponibilità.
            fixed_week_template[name] = {letter: model.NewBoolVar(f'fixedtpl_{name}_{letter}') for letter in ('A','B','C')}
            model.AddExactlyOne(list(fixed_week_template[name].values()))
            for d in DAYS:
                day_opts = []
                if _day_blocked(e, d, blocked_days, frozen_days) or not day_slots.get(d):
                    day_opts = [{'label': 'REST', 'minutes': 0, 'cov': frozenset(), 'p': {'e1':'','u1':'','e2':'','u2':''}}]
                else:
                    for letter, patt in e.get('db', {}).get(d, {}).items():
                        p = {k: patt.get(k, '') for k in ['e1','u1','e2','u2']}
                        mins = _pattern_minutes(p)
                        if mins <= 0:
                            continue
                        if min_ore_turno_mode_v63 == 'hard' and mins < min_turno_slots_default * gran:
                            continue
                        if max_ore_giorno_mode_v63 == 'hard' and mins > max_turno_min:
                            continue
                        if not _pattern_within_open(p, open_ranges.get(d)):
                            continue
                        if not _pattern_break_ok(
                            p,
                            pausa_min,
                            min_part_min if min_parte_spezzato_mode_v63 == 'hard' else 0,
                            max_pause_min if max_pausa_spezzato_mode_v63 == 'hard' else 24 * 60,
                            no_split_under_6h_hard,
                            _v97_pausa_breve_max(cfg),
                            _v97_parti_pausa_hard(cfg),
                            _d408_continuo_hard(cfg),
                            split_from_v408,
                        ):
                            continue
                        cov = _pattern_slots(p, sorted(day_slots.get(d, set())))
                        if cov & partial[name].get(d, set()):
                            continue
                        soft_cost = 0
                        if min_ore_turno_mode_v63 == 'soft' and mins < min_turno_slots_default * gran:
                            soft_cost += min_turno_slots_default * gran - mins
                        if max_ore_giorno_mode_v63 == 'soft' and mins > max_turno_min:
                            soft_cost += mins - max_turno_min
                        gap = _pattern_split_gap_min(p)
                        if max_cont_mode_v408 == 'soft':
                            for a, b in [('e1', 'u1'), ('e2', 'u2')]:
                                if p.get(a) and p.get(b):
                                    soft_cost += max(0, _parse_time(p[b]) - _parse_time(p[a]) - max_cont_min_v408)
                        if gap is not None:
                            seg_minutes = [
                                _parse_time(p[b]) - _parse_time(p[a])
                                for a, b in [('e1', 'u1'), ('e2', 'u2')]
                                if p.get(a) and p.get(b)
                            ]
                            if min_parte_spezzato_mode_v63 == 'soft':
                                soft_cost += sum(max(0, min_part_min - z) for z in seg_minutes)
                            if max_pausa_spezzato_mode_v63 == 'soft':
                                soft_cost += max(0, gap - max_pause_min)
                            if no_split_under_6h_mode == 'soft' and mins <= split_from_v408:
                                soft_cost += 120
                        day_opts.append({'label': letter, 'minutes': mins, 'cov': cov, 'p': p, 'soft_cost': soft_cost})
                    day_opts.append({'label': 'REST', 'minutes': 0, 'cov': frozenset(), 'p': {'e1':'','u1':'','e2':'','u2':''}})
                wd[(name, d)] = model.NewBoolVar(f'wd_{name}_{d}')
                pick[(name, d)] = []
                bools = []
                for idx, opt in enumerate(day_opts):
                    b = model.NewBoolVar(f'pick_{name}_{d}_{idx}')
                    letter_opt = str(opt.get('label','')).upper()
                    if letter_opt in ('A','B','C'):
                        model.Add(b <= fixed_week_template[name][letter_opt])
                    pick[(name, d)].append((b, opt))
                    bools.append(b)
                    if opt.get('soft_cost', 0) > 0:
                        rule_soft_terms.append(-max(1, int(round(opt['soft_cost'] / max(1, gran)))) * b)
                model.AddExactlyOne(bools)
                model.Add(wd[(name, d)] == sum(b for b, opt in pick[(name, d)] if opt['minutes'] > 0))
                split_count_terms[name].append(sum(
                    b for b, opt in pick[(name, d)]
                    if opt.get('minutes', 0) > 0 and (_pattern_split_gap_min(opt.get('p') or {}) is not None)
                    and _pattern_split_gap_min(opt.get('p') or {}) >= split_count_min
                ))
                split_day_by_emp_day[(name, d)] = split_count_terms[name][-1]
                split_cap_terms_v409[name].append(sum(
                    b for b, opt in pick[(name, d)]
                    if opt.get('minutes', 0) > 0 and (_pattern_split_gap_min(opt.get('p') or {}) or 0) > pausa_breve_v97
                ))
                for sl in slots:
                    cover_bools = [b for b, opt in pick[(name, d)] if sl in opt['cov']]
                    if cover_bools:
                        var = model.NewBoolVar(f'x_{name}_{d}_{sl}')
                        model.Add(var == sum(cover_bools))
                    else:
                        var = model.NewConstant(0)
                    x[(name, d, sl)] = var
        else:
            _pt397 = _v397_pt(e, cfg)
            min_turno_slots = max(1, int(math.ceil(_to_int(_pt397['min_turno_min'], 180) / gran))) if 'min_turno_min' in _pt397 else min_turno_slots_default
            max_turno_slots_e = max(1, int(math.floor(_to_int(_pt397['max_turno_min'], 480) / gran))) if 'max_turno_min' in _pt397 else max_turno_slots
            min_ore_turno_mode_e = _v397_mode(e, cfg, 'min_ore_turno', min_ore_turno_mode_v63)
            max_ore_giorno_mode_e = _v397_mode(e, cfg, 'max_ore_giorno', max_ore_giorno_mode_v63)
            for d in DAYS:
                wd[(name, d)] = model.NewBoolVar(f'wd_{name}_{d}')
                full_unav = _day_blocked(e, d, blocked_days, frozen_days) or not day_slots.get(d)
                day_vars = []
                starts = []
                for idx, sl in enumerate(slots):
                    if full_unav or (sl not in day_slots.get(d, set()) and sl not in act_extra_v98.get(d, ())) or sl in partial[name].get(d, set()):
                        var = model.NewConstant(0)
                    else:
                        var = model.NewBoolVar(f'x_{name}_{d}_{sl}')
                        model.Add(var <= wd[(name, d)])
                    x[(name, d, sl)] = var
                    day_vars.append(var)
                    if idx == 0:
                        st = model.NewBoolVar(f'st_{name}_{d}_{sl}')
                        model.Add(st == var)
                    else:
                        prev = x[(name, d, slots[idx - 1])]
                        st = model.NewBoolVar(f'st_{name}_{d}_{sl}')
                        model.Add(var - prev <= st)
                        model.Add(st <= var)
                        model.Add(st <= 1 - prev)
                    starts.append(st)
                starts_by_day[(name, d)] = starts
                ends = []
                for eidx, var_e in enumerate(day_vars):
                    en = model.NewBoolVar(f'end_{name}_{d}_{slots[eidx]}')
                    if eidx == len(day_vars) - 1:
                        model.Add(en == var_e)
                    else:
                        nxt = day_vars[eidx + 1]
                        model.Add(var_e - nxt <= en)
                        model.Add(en <= var_e)
                        model.Add(en <= 1 - nxt)
                    ends.append(en)
                day_total = sum(day_vars)
                if full_unav:
                    model.Add(wd[(name, d)] == 0)
                max_possible_day = max(1, len(day_slots.get(d, set())))
                model.Add(day_total >= wd[(name, d)])
                model.Add(day_total <= wd[(name, d)] * max_possible_day)
                if max_ore_giorno_mode_e == 'hard':
                    model.Add(day_total <= max_turno_slots_e)
                elif max_ore_giorno_mode_e == 'soft':
                    over_day = model.NewIntVar(0, max_possible_day, f'maxday_soft_{_safe_name_key(name)}_{d}')
                    model.Add(over_day >= day_total - max_turno_slots_e)
                    model.Add(over_day >= 0)
                    rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('max_ore_giorno', 12), 12)) * over_day)
                if min_ore_turno_mode_e == 'hard':
                    model.Add(day_total >= wd[(name, d)] * min_turno_slots)
                elif min_ore_turno_mode_e == 'soft':
                    under_day = model.NewIntVar(0, min_turno_slots, f'minday_soft_{_safe_name_key(name)}_{d}')
                    model.Add(under_day >= wd[(name, d)] * min_turno_slots - day_total)
                    model.Add(under_day >= 0)
                    rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('min_ore_turno', 10), 10)) * under_day)
                model.Add(sum(starts) <= 2)
                is_split_day = model.NewBoolVar(f'is_split_{_safe_name_key(name)}_{d}')
                model.Add(sum(starts) == wd[(name, d)] + is_split_day)
                # v97 (P1-2, D-324): «turno con pausa» anche per i turni generati. Con una pausa fino a pausa_breve_max
                # il giorno non e' uno spezzato vero (real_split = 0): la regola «niente spezzato fino a 6 h» non vale
                # e ogni parte deve durare almeno 2 h (o il minimo delle parti se piu' basso), salvo parti_turno_con_pausa = obbligatoria.
                # Prestazioni (collaudo 340): le variabili del turno con pausa si creano solo dove servono, cioe' nei giorni
                # con una indisponibilita' oraria della persona (o ovunque con turno_con_pausa_generati = 'sempre').
                pausa_day_v97 = pausa_breve_v97 > 0 and not full_unav and (pausa_ovunque_v97 or bool(partial[name].get(d)))
                if pausa_day_v97:
                    short_pairs = []
                    for eidx, en in enumerate(ends):
                        for sidx in range(eidx + 1, len(starts)):
                            gap_min = slots[sidx] - (slots[eidx] + gran)
                            if gap_min > pausa_breve_v97:
                                break
                            if gap_min >= pausa_min:
                                pp = model.NewBoolVar(f'v97pp_{_safe_name_key(name)}_{d}_{eidx}_{sidx}')
                                model.Add(pp <= en); model.Add(pp <= starts[sidx])
                                short_pairs.append(pp)
                    real_split = model.NewBoolVar(f'v97rs_{_safe_name_key(name)}_{d}')
                    model.Add(real_split <= is_split_day)
                    model.Add(real_split >= is_split_day - sum(short_pairs)) if short_pairs else model.Add(real_split == is_split_day)
                    # preferenza leggera per il turno continuo: la pausa si usa quando serve davvero alla copertura
                    rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('turno_con_pausa', 3), 3)) * (is_split_day - real_split))
                else:
                    real_split = is_split_day

                # Ore di fila (D-408, 6 h predefinite): oltre il limite servono due parti con almeno la pausa minima
                if max_cont_mode_v408 == 'hard':
                    need_break = model.NewBoolVar(f'needbreak_{name}_{d}')
                    model.Add(day_total >= six_hour_slots + 1).OnlyEnforceIf(need_break)
                    model.Add(day_total <= six_hour_slots).OnlyEnforceIf(need_break.Not())
                    model.Add(sum(starts) == 2).OnlyEnforceIf(need_break)
                else:
                    need_break = None
                if no_split_under_6h_hard:
                    # Sotto/sino alle ore della regola il turno deve essere unico, senza spezzato (v97: la pausa
                    # breve resta ammessa).
                    if need_break is not None and split_from_slots_v408 == six_hour_slots:
                        long_day = need_break
                    else:
                        long_day = model.NewBoolVar(f'v408ld_{_safe_name_key(name)}_{d}')
                        model.Add(day_total >= split_from_slots_v408 + 1).OnlyEnforceIf(long_day)
                        model.Add(day_total <= split_from_slots_v408).OnlyEnforceIf(long_day.Not())
                    model.Add(real_split == 0).OnlyEnforceIf(long_day.Not())
                elif no_split_under_6h_mode == 'soft':
                    rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('microturni', 5), 5)) * real_split)

                # Nessun blocco continuo oltre le ore della regola, qualunque sia la granularita'
                if max_cont_mode_v408 != 'off':
                    for wstart in range(0, max(0, len(slots) - six_hour_slots)):
                        win = sum(day_vars[wstart:wstart+six_hour_slots+1])
                        if max_cont_mode_v408 == 'hard':
                            model.Add(win <= six_hour_slots)
                        else:
                            over_c = model.NewBoolVar(f'v408cont_{_safe_name_key(name)}_{d}_{wstart}')
                            model.Add(over_c >= win - six_hour_slots)
                            rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('max_ore_continue', 20), 20)) * over_c)

                # Any second segment must start after at least pausa_min real minutes
                for idx in range(1, len(slots)):
                    st = starts[idx]
                    for j in range(0, idx):
                        gap_min = slots[idx] - (slots[j] + gran)
                        if 0 <= gap_min < pausa_min:
                            model.Add(x[(name, d, slots[j])] + st <= 1)

                # Vincoli hard spezzato:
                # - nessun segmento puo essere piu corto di min_parte_spezzato_min
                # - la pausa tra due segmenti non puo superare max_pausa_spezzato_min
                for sidx, st in enumerate(starts):
                    # durata segmento = end_idx - start_idx + 1 slot.
                    # Sono vietati tutti gli end che chiuderebbero prima del minimo.
                    for eidx in range(sidx, min(len(ends), sidx + min_segment_slots - 1)):
                        if min_parte_spezzato_mode_v63 == 'hard':
                            _sv = real_split if (pausa_day_v97 and not parti_pausa_hard_v97 and eidx - sidx + 1 >= floor_part_slots_v97) else is_split_day
                            model.Add(st + ends[eidx] + _sv <= 2)
                        elif min_parte_spezzato_mode_v63 == 'soft':
                            bad_short = model.NewBoolVar(f'shortpart_{_safe_name_key(name)}_{d}_{sidx}_{eidx}')
                            model.Add(bad_short <= st)
                            model.Add(bad_short <= ends[eidx])
                            model.Add(bad_short <= is_split_day)
                            model.Add(bad_short >= st + ends[eidx] + is_split_day - 2)
                            rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('min_parte_spezzato', 8), 8)) * bad_short)
                if max_pause_min and max_pause_min > 0:
                    for eidx, en in enumerate(ends):
                        for sidx in range(eidx + 1, len(starts)):
                            gap_min = slots[sidx] - (slots[eidx] + gran)
                            if gap_min > max_pause_min:
                                if max_pausa_spezzato_mode_v63 == 'hard':
                                    model.Add(en + starts[sidx] <= 1)
                                elif max_pausa_spezzato_mode_v63 == 'soft':
                                    bad_pause = model.NewBoolVar(f'longpause_{_safe_name_key(name)}_{d}_{eidx}_{sidx}')
                                    model.Add(bad_pause <= en)
                                    model.Add(bad_pause <= starts[sidx])
                                    model.Add(bad_pause >= en + starts[sidx] - 1)
                                    rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('max_pausa_spezzato', 8), 8)) * bad_pause)

                # v98.7 (D-397, Marco 21/12): tipologie di spezzato e regole di pausa. Senza tipologie nel file nulla cambia.
                # Prima/ultima fascia lavorata (F, L) rendono lineari ampiezza (L-F+1) e pausa (ampiezza - ore del giorno).
                tipi397, pause397 = _v397_tipi(e, cfg), _v397_pause(e, cfg)
                if (tipi397 is not None or pause397) and not full_unav:
                    nsl = len(slots)
                    F397 = model.NewIntVar(0, nsl - 1, f'v397f_{_safe_name_key(name)}_{d}')
                    L397 = model.NewIntVar(0, nsl - 1, f'v397l_{_safe_name_key(name)}_{d}')
                    for idx, var in enumerate(day_vars):
                        if _v91_is_const_zero(model, var):
                            continue
                        model.Add(F397 <= idx).OnlyEnforceIf(var)
                        model.Add(L397 >= idx).OnlyEnforceIf(var)
                    tf397 = model.NewBoolVar(f'v397tf_{_safe_name_key(name)}_{d}')
                    tl397 = model.NewBoolVar(f'v397tl_{_safe_name_key(name)}_{d}')
                    model.AddElement(F397, day_vars, tf397)
                    model.AddElement(L397, day_vars, tl397)
                    model.Add(tf397 >= wd[(name, d)])
                    model.Add(tl397 >= wd[(name, d)])
                    span397 = L397 - F397 + 1
                    # giornata con pausa breve (turno con pausa, non spezzato): pausa fino a «pausa breve». Nei giorni con
                    # indisponibilita' oraria e' gia' nel modello (is_split_day - real_split); negli altri la si riconosce
                    # dalla pausa, come fa la Verifica del programma, cosi' tipologie e regole di pausa valgono ovunque.
                    short397 = None
                    if pausa_breve_v97 > 0:
                        short397 = model.NewBoolVar(f'v397sh_{_safe_name_key(name)}_{d}')
                        if pausa_day_v97:
                            model.Add(short397 == is_split_day - real_split)
                        else:
                            model.Add(short397 <= is_split_day)
                            model.Add((span397 - day_total) * gran <= pausa_breve_v97).OnlyEnforceIf(short397)
                            model.Add((span397 - day_total) * gran >= pausa_breve_v97 + 1).OnlyEnforceIf([short397.Not(), is_split_day])
                    split397 = (is_split_day - short397) if short397 is not None else real_split
                    if tipi397 is not None:
                        tvars397 = []
                        for k397, t in enumerate(tipi397):
                            tv = model.NewBoolVar(f'v397t_{_safe_name_key(name)}_{d}_{k397}')
                            tvars397.append(tv)
                            tipo_days_v397[(name, t['id'])].append(tv)
                            model.Add(tv <= split397)
                            if t.get('dur_min'):
                                model.Add(day_total * gran >= t['dur_min']).OnlyEnforceIf(tv)
                            if t.get('dur_max'):
                                model.Add(day_total * gran <= t['dur_max']).OnlyEnforceIf(tv)
                            if t.get('pausa_min'):
                                model.Add((span397 - day_total) * gran >= t['pausa_min']).OnlyEnforceIf(tv)
                            if t.get('pausa_max'):
                                model.Add((span397 - day_total) * gran <= t['pausa_max']).OnlyEnforceIf(tv)
                            if t.get('ampiezza_max'):
                                model.Add(span397 * gran <= t['ampiezza_max']).OnlyEnforceIf(tv)
                            if t.get('parte_max'):
                                pm = max(1, int(t['parte_max'] // gran))
                                for w in range(0, max(0, nsl - pm)):
                                    model.Add(sum(day_vars[w:w + pm + 1]) <= pm).OnlyEnforceIf(tv)
                            if t.get('parte_min') and int(math.ceil(t['parte_min'] / gran)) > min_segment_slots:
                                pn = int(math.ceil(t['parte_min'] / gran))
                                for sidx, st in enumerate(starts):
                                    for eidx in range(sidx, min(len(ends), sidx + pn - 1)):
                                        model.Add(st + ends[eidx] + tv <= 2)
                        # uno spezzato vero deve rientrare in almeno una tipologia attiva per la persona
                        if tvars397:
                            model.Add(sum(tvars397) >= split397)
                        else:
                            model.Add(split397 == 0)
                    if pause397 and short397 is not None:
                        for k397, r in enumerate(pause397):
                            lo, hi = r['oltre'], r.get('fino')
                            inb = model.NewBoolVar(f'v397pb_{_safe_name_key(name)}_{d}_{k397}')
                            # inb = giornata con pausa breve e durata in (oltre, fino]
                            model.Add(day_total * gran >= lo + 1).OnlyEnforceIf(inb)
                            if hi is not None:
                                model.Add(day_total * gran <= hi).OnlyEnforceIf(inb)
                            model.Add(inb <= short397)
                            over_lo = model.NewBoolVar(f'v397po_{_safe_name_key(name)}_{d}_{k397}')
                            model.Add(day_total * gran >= lo + 1).OnlyEnforceIf(over_lo)
                            model.Add(day_total * gran <= lo).OnlyEnforceIf(over_lo.Not())
                            if hi is not None:
                                under_hi = model.NewBoolVar(f'v397pu_{_safe_name_key(name)}_{d}_{k397}')
                                model.Add(day_total * gran <= hi).OnlyEnforceIf(under_hi)
                                model.Add(day_total * gran >= hi + 1).OnlyEnforceIf(under_hi.Not())
                                model.Add(inb >= short397 + over_lo + under_hi - 2)
                            else:
                                model.Add(inb >= short397 + over_lo - 1)
                            enf397 = inb
                            if regole_pausa_mode_v409 != 'hard':  # D-409: preferibile = penalita', mai un blocco
                                fuori397 = model.NewBoolVar(f'v409px_{_safe_name_key(name)}_{d}_{k397}')
                                rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('regole_pausa', 8), 8)) * fuori397)
                                enf397 = [inb, fuori397.Not()]
                            model.Add((span397 - day_total) * gran >= r['pausa_min']).OnlyEnforceIf(enf397)
                            model.Add((span397 - day_total) * gran <= r['pausa_max']).OnlyEnforceIf(enf397)

                # Conteggio hard degli spezzati: conta il giorno solo se la pausa tra due segmenti
                # è pari o superiore alla soglia configurata (es. 30min, 2h, ecc.).
                split_pairs = []
                # v99.2 (D-425): spezzati con pausa oltre la pausa breve ma sotto la soglia dell'equita'. Una sola variabile al
                # giorno: prima ce n'era una per ogni coppia uscita/rientro (circa 30 mila su 33 persone) e da una griglia
                # vuota il primo orario completo non sempre arrivava in tempo. Dopo un'uscita c'e' al massimo un rientro, quindi
                # la somma dei rientri vicini vale 0 o 1. Serve solo in costi e massimi: basta il limite inferiore.
                breve_v425 = None
                for eidx, en in enumerate(ends):
                    vicini = [starts[s] for s in range(eidx + 1, len(starts))
                              if pausa_breve_v97 < slots[s] - (slots[eidx] + gran) < split_count_min]
                    if vicini:
                        if breve_v425 is None:
                            breve_v425 = model.NewBoolVar(f'splitbreve_{name}_{d}')
                        model.Add(breve_v425 >= en + sum(vicini) - 1)
                for eidx, en in enumerate(ends):
                    for sidx in range(eidx + 1, len(starts)):
                        gap_min = slots[sidx] - (slots[eidx] + gran)
                        if gap_min >= split_count_min:
                            sp = model.NewBoolVar(f'splitcnt_{name}_{d}_{eidx}_{sidx}')
                            model.Add(sp <= en)
                            model.Add(sp <= starts[sidx])
                            model.Add(sp >= en + starts[sidx] - 1)
                            split_pairs.append(sp)
                if split_pairs:
                    split_day = model.NewBoolVar(f'splitday_{name}_{d}')
                    model.AddMaxEquality(split_day, split_pairs)
                else:
                    split_day = model.NewConstant(0)
                split_count_terms[name].append(split_day)
                split_day_by_emp_day[(name, d)] = split_day
                # al massimo due parti al giorno: una sola coppia uscita/rientro, quindi la somma vale 0 o 1
                vero_v425 = split_day if breve_v425 is None else split_day + breve_v425
                split_cap_terms_v409[name].append(vero_v425)
                split_v417[(name, d)] = (vero_v425, is_split_day)

    # Riposo minimo tra turni: HARD blocca, SOFT penalizza, OFF disattiva.
    for e in active:
        name = e['nome']
        prev_sunday_end = (data.get('domenica_precedente') or {}).get(name)
        if riposo_11h_mode_v63 != 'off' and prev_sunday_end not in (None, ''):
            try:
                prev_sunday_end = int(prev_sunday_end)
                for sl in slots:
                    if sl in day_slots.get('LUN', set()) and (24 * 60 - prev_sunday_end + sl) < rest_between_min:
                        if riposo_11h_mode_v63 == 'hard':
                            model.Add(x[(name, 'LUN', sl)] == 0)
                        else:
                            rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('riposo_11h', 20), 20)) * x[(name, 'LUN', sl)])
            except Exception:
                pass
        if riposo_11h_mode_v63 == 'off':
            continue
        for i in range(len(DAYS) - 1):
            d1, d2 = DAYS[i], DAYS[i + 1]
            if not day_slots.get(d1) or not day_slots.get(d2):
                continue
            for sl1 in sorted(day_slots[d1]):
                latest_next_start = rest_between_min - (24 * 60 - (sl1 + gran))
                if latest_next_start <= 0:
                    continue
                for sl2 in sorted(s for s in day_slots[d2] if s < latest_next_start):
                    if riposo_11h_mode_v63 == 'hard':
                        model.Add(x[(name, d1, sl1)] + x[(name, d2, sl2)] <= 1)
                    else:
                        bad_rest = model.NewBoolVar(f'rest11_soft_{_safe_name_key(name)}_{d1}_{sl1}_{sl2}')
                        model.Add(bad_rest <= x[(name, d1, sl1)])
                        model.Add(bad_rest <= x[(name, d2, sl2)])
                        model.Add(bad_rest >= x[(name, d1, sl1)] + x[(name, d2, sl2)] - 1)
                        rule_soft_terms.append(-max(1, _to_int(rule_weights_v63.get('riposo_11h', 20), 20)) * bad_rest)


    # Coverage raw: persone fisicamente presenti.
    # Il presidio generale/curva vendita viene applicato dopo l'assegnazione reparti,
    # cosi' i reparti marcati come "solo presidio reparto" (es. MAGAZZINO) possono
    # coprire i propri minimi senza gonfiare la copertura vendita.
    raw_cover = {}
    for d in DAYS:
        for sl in slots:
            cv = model.NewIntVar(0, len(active), f'raw_cover_{d}_{sl}')
            model.Add(cv == sum(x[(e['nome'], d, sl)] for e in counting))
            raw_cover[(d, sl)] = cv

    # Vincoli hard gruppi/reparti e cassa minima.
    # v29: il presidio di reparto non viene più contato in modo generico su x.
    # Creiamo variabili di assegnazione y(nome,giorno,slot,gruppo): una persona può coprire
    # al massimo un reparto nello stesso slot. Questo consente anche di esportare note operative
    # tipo "15:00-21:00 CASSA" quando un dipendente nativo di altro reparto copre la cassa.
    obj_t1, obj_t2, obj_t3 = list(rule_soft_terms), [], []  # v91: livelli dell obiettivo gerarchico
    obj_eq = []  # v96: livello equita' (D-143)
    group_assign = {}
    group_required_keys = set()
    zone445 = _z445_zone(data)
    peso_v396 = _v396_pesi(data, day_slots, cassa_min_mode_v63, presidio_rep_mode_v63)
    if peso_v396:
        v91_rules_used['peso_reparti_v396'] = dict(peso_v396)
    for gdef in data.get('gruppi_presidio') or []:
        if gdef.get('escludi'):
            continue
        gname = (gdef.get('nome') or '').strip()
        if not gname:
            continue
        gname_u = gname.upper()
        is_cash_group = bool(gdef.get('solo_cassa')) or gname_u == 'CASSA'
        group_mode = _group_mode_v95(gdef, cassa_min_mode_v63 if is_cash_group else presidio_rep_mode_v63)
        if group_mode == 'off':
            continue
        gsafe = _safe_name_key(gname_u)
        eligible = [e for e in counting if _eligible_for_group(e, gdef)]
        group_pct = _v96_group_pct(gdef) if group_mode == 'soft' else None
        pct_shorts, pct_need = [], 0
        quote_v448 = {}  # (fascia, 'min'|'des') -> [percentuale, mancanze, ore-persona chieste]
        for d in DAYS:
            if not day_slots.get(d):
                continue
            for sl in sorted(day_slots[d]):
                req = _group_min_for_slot(gdef, d, sl, open_ranges)
                target_req = _group_target_for_slot(gdef, d, sl, open_ranges, req) if presidio_target_rep_mode_v63 != 'off' else req
                peso_req = 0
                # v99.7 (D-449): con vorrei_v448 le persone oltre i minimi si dividono tra i reparti DOPO la ricerca
                # (_v396_redistribute e _v424_fewer_changes). Dentro il modello toglievano ore ai giorni di punta: misurato
                # sul file vero, 73-90 ore mancanti contro 5-39.
                if data.get('vorrei_v448'):
                    if not _v448_quota((_v95_fascia_at(gdef, d, sl, open_ranges.get(d)) or {}) if open_ranges.get(d) else {}, 'pct_des') and presidio_target_rep_mode_v63 != 'hard':
                        target_req = req
                elif presidio_target_rep_mode_v63 != 'off' and gname_u in peso_v396:
                    # v98.6 (D-396): oltre obbligatorie e preferibili, quota della curva ingressi del negozio per peso.
                    peso_req = min(len(eligible), int(float(curve[d][sl]) * peso_v396[gname_u] / 100.0))
                if req <= 0 and target_req <= 0 and peso_req <= 0:
                    continue
                locked_req = int(locked_group_cov.get((gname_u, d, sl), 0) or 0)
                fascia_v448 = (_v95_fascia_at(gdef, d, sl, open_ranges.get(d)) or {}) if isinstance(gdef.get('fasce_v95'), dict) and open_ranges.get(d) else {}
                q_min = _v448_quota(fascia_v448, 'pct_min') if group_mode == 'soft' and req > 0 else 0
                q_des = _v448_quota(fascia_v448, 'pct_des') if target_req > req else 0
                k_v448 = str(fascia_v448.get('k') or d)
                if q_min:
                    quote_v448.setdefault((k_v448, 'min'), [q_min, [], 0])[2] += req
                if q_des:
                    quote_v448.setdefault((k_v448, 'des'), [q_des, [], 0])[2] += target_req
                # v98.6 (D-395): persone OBBLIGATORIE della fascia (obl <= min): vincolo anche con reparto preferibile.
                obl_req = 0
                if gdef.get('v395') and isinstance(gdef.get('fasce_v95'), dict) and open_ranges.get(d):
                    obl_req = min(req, max(0, _to_int((_v95_fascia_at(gdef, d, sl, open_ranges.get(d)) or {}).get('obl'), 0)))
                    obl_req = max(0, obl_req - locked_req)
                req = max(0, req - locked_req)
                target_req = max(0, target_req - locked_req)
                peso_req = max(0, peso_req - locked_req)
                if req <= 0 and target_req <= 0 and peso_req <= 0:
                    continue
                if req > 0:
                    group_required_keys.add((gname_u, d, sl))
                vars_req = []
                for emp in eligible:
                    name = emp['nome']
                    key = (name, d, sl, gname_u)
                    if key not in group_assign:
                        v = model.NewBoolVar(f'y_{_safe_name_key(name)}_{d}_{sl}_{gsafe}')
                        model.Add(v <= x[(name, d, sl)])
                        group_assign[key] = v
                    vars_req.append(group_assign[key])
                # D-445: chi e' nella zona vicina e puo' seguire anche questa (entro il numero scelto dal direttore).
                # Il peso sulla curva resta sulle sole persone del reparto.
                proprie = list(vars_req)
                for altro, quante in zone445(gname_u, d, sl) if zone445.attive else ():
                    gd_altro, vicini = zone445.gdefs[altro], []
                    for emp in eligible:
                        name = emp['nome']
                        if not _eligible_for_group(emp, gd_altro):
                            continue
                        key = (name, d, sl, altro)
                        if key not in group_assign:
                            v = model.NewBoolVar(f'y_{_safe_name_key(name)}_{d}_{sl}_{_safe_name_key(altro)}')
                            model.Add(v <= x[(name, d, sl)])
                            group_assign[key] = v
                        vicini.append(group_assign[key])
                    fermi = sum(1 for n in (getattr(locked_group_cov, 'nomi', None) or {}).get((altro, d, sl), ())
                                if n in emp_by_name_locked and _eligible_for_group(emp_by_name_locked[n], gdef))
                    if not vicini and not fermi:
                        continue
                    anche = model.NewIntVar(0, min(quante, len(vicini) + fermi), f'zona_{gsafe}_{_safe_name_key(altro)}_{d}_{sl}')
                    model.Add(anche <= sum(vicini) + fermi)
                    vars_req.append(anche)
                    v91_rules_used['zone_insieme_v445'] = v91_rules_used.get('zone_insieme_v445', 0) + 1
                # v97 (D-320): fascia «sempre 100%» di un reparto con copertura ridotta accettata: minimo obbligatorio.
                inderog = bool(group_pct and isinstance(gdef.get('fasce_v95'), dict)
                               and (_v95_fascia_at(gdef, d, sl, open_ranges.get(d)) or {}).get('inderogabile'))
                if obl_req > 0 and not (req > 0 and group_mode == 'hard'):
                    if minimi_ridotti_v451 and not is_cash_group:
                        oshort = model.NewIntVar(0, obl_req, f'goshort_{gsafe}_{d}_{sl}')
                        model.Add(oshort >= obl_req - sum(vars_req))
                        obj_t1.append(-_V451_PESO * oshort)
                    elif guaranteed_a_mode and not gdef.get('obl_rigide_v395'):
                        # orario garantito: come i minimi obbligatori rilassati, le obbligatorie diventano una mancanza
                        # pesata (la Verifica del programma la segnala) invece di un vincolo senza soluzione.
                        oshort = model.NewIntVar(0, obl_req, f'goshort_{gsafe}_{d}_{sl}')
                        model.Add(oshort >= obl_req - sum(vars_req))
                        obj_t1.append(-2 * max(1, _to_int(rule_weights_v63.get('cassa' if is_cash_group else 'presidio_reparto', 10), 10)) * oshort)
                    else:
                        model.Add(sum(vars_req) >= obl_req)
                if req > 0 and (group_mode == 'hard' or (inderog and not guaranteed_a_mode)):
                    model.Add(sum(vars_req) >= req)
                elif req > 0 and group_mode == 'soft':
                    short = model.NewIntVar(0, req, f'gshort_{gsafe}_{d}_{sl}')
                    model.Add(short >= req - sum(vars_req))
                    model.Add(short >= 0)
                    weight_key = 'cassa' if is_cash_group else 'presidio_reparto'
                    # v99.7 (D-449): un minimo «se possibile» di un reparto vale a parita' di copertura del negozio: non toglie
                    # persone alla curva. Fissi, percentuali e cassa restano prima.
                    dopo_curva = bool(data.get('vorrei_v448')) and not (is_cash_group or group_pct or q_min)
                    (obj_t1 if not dopo_curva else obj_t3 if _v91_hierarchical(cfg) else obj_t2).append(
                        -max(1, _to_int(rule_weights_v63.get(weight_key, 10), 10)) * short)
                    if group_pct:
                        pct_shorts.append(short)
                        pct_need += req
                    if q_min:
                        quote_v448[(k_v448, 'min')][1].append(short)
                if peso_req > max(req, target_req):
                    # D-396: stesso livello della curva ingressi (decide in quale reparto vanno le persone in piu'),
                    # peso minore della curva stessa, che resta a decidere quante persone servono.
                    short_peso = model.NewIntVar(0, peso_req, f'gpeso_short_{gsafe}_{d}_{sl}')
                    model.Add(short_peso >= peso_req - sum(proprie))
                    obj_t2.append(-max(1, _to_int(rule_weights_v63.get('presidio_target_reparto', 4), 4)) * short_peso)
                    _pd = v91_rules_used.setdefault('peso_reparti_v396_fasce', {}).setdefault(gname_u, [0, 0])
                    _pd[0] += 1; _pd[1] += peso_req
                if target_req > req and presidio_target_rep_mode_v63 == 'hard':
                    model.Add(sum(vars_req) >= target_req)
                elif target_req > req and presidio_target_rep_mode_v63 == 'soft':
                    short_target = model.NewIntVar(0, target_req, f'gtarget_short_{gsafe}_{d}_{sl}')
                    model.Add(short_target >= target_req - sum(vars_req))
                    model.Add(short_target >= 0)
                    # v91: l'obiettivo di reparto (oltre il minimo) e' una preferenza organizzativa: nel livello 3
                    # compete con continuita' e blocchi minimi di reparto, invece di imporre frammenti di 15'.
                    (obj_t3 if _v91_hierarchical(cfg) else obj_t2).append(
                        -max(1, _to_int(rule_weights_v63.get('presidio_target_reparto', 4), 4)) * short_target)
                    if q_des:
                        quote_v448[(k_v448, 'des')][1].append(short_target)
        if group_pct and pct_shorts:
            # v96.1: ore-persona mancanti nella settimana <= (100 - soglia)% di quelle richieste dal minimo
            model.Add(100 * sum(pct_shorts) <= (100 - group_pct) * pct_need)
        for (kf, cosa), (quota, mancanze, chieste) in sorted(quote_v448.items()):
            if not mancanze:
                continue
            tetto = ((100 - quota) * chieste) // 100
            v91_rules_used.setdefault('quote_fasce_v448', []).append(
                {'reparto': gname_u, 'fascia': kf, 'cosa': 'minimo' if cosa == 'min' else 'vorrei', 'quota': quota,
                 'ore_chieste': round(chieste * gran / 60.0, 2)})
            if guaranteed_a_mode or (minimi_ridotti_v451 and not is_cash_group):
                # orario garantito: come le obbligatorie, la quota diventa una mancanza pesata che la Verifica segnala
                oltre = model.NewIntVar(0, max(1, chieste), f'gquota_{gsafe}_{_safe_name_key(kf)}_{cosa}')
                model.Add(oltre >= sum(mancanze) - tetto)
                obj_t1.append(-((_V451_PESO if minimi_ridotti_v451 else 20) if cosa == 'min' else 5) * oltre)
            else:
                model.Add(sum(mancanze) <= tetto)

    # v98.1 (EV-22, mandato 12/12): attività operative come impiego della persona nella fascia (stesse y dei reparti:
    # una persona fa una sola cosa per fascia). Un'attività che non è «vendita» viene tolta dal presidio generale come i
    # reparti fuori curva. Il programma manda per ogni occorrenza: minimi/massimi per fascia (orario fisso) o un totale di
    # fasce-persona in una finestra (fascia flessibile, monte ore), già al netto dei turni bloccati; persone abilitate,
    # obbligatorie (solo se disponibili) e responsabili. Senza attività nel file nulla cambia.
    act_groups_v100 = set()
    act_nonsale_v100 = set()
    by_name_v100 = {e['nome']: e for e in active}
    for act in data.get('attivita_v100') or []:
        gname_u = str(act.get('gruppo') or '').strip().upper()
        if not gname_u:
            continue
        act_groups_v100.add(gname_u)
        if not act.get('vendita'):
            act_nonsale_v100.add(gname_u)
        hard_act = bool(act.get('obbligatoria'))
        allowed = [n for n in (act.get('abilitati') or []) if n in by_name_v100]
        w_act = max(1, _to_int(rule_weights_v63.get('attivita', 12), 12))
        def _yv(name, d, sl):
            if (name, d, sl) not in x or _v91_is_const_zero(model, x[(name, d, sl)]):
                return None
            key = (name, d, sl, gname_u)
            if key not in group_assign:
                v = model.NewBoolVar(f'y_{_safe_name_key(name)}_{d}_{sl}_{_safe_name_key(gname_u)}')
                model.Add(v <= x[(name, d, sl)])
                group_assign[key] = v
            return group_assign[key]
        # Attività obbligatoria = peso molto alto ma vincolo morbido: una carenza di persone abilitate non deve
        # rendere impossibile l'intera settimana (il controllo finale la segnala come errore bloccante).
        w_short = w_act * (50 if hard_act else 1)
        resp = set(act.get('responsabili') or [])
        rmin = _to_int(act.get('responsabili_min', 0), 0)
        aname = _safe_name_key(gname_u)
        for d, sl, mn, mx in act.get('slot_min') or []:
            sl = _to_int(sl, -1)
            if d not in DAYS or (sl not in day_slots.get(d, set()) and sl not in act_extra_v98.get(d, ())):
                continue
            ys = [(n, _yv(n, d, sl)) for n in allowed]
            ys = [(n, v) for n, v in ys if v is not None]
            tot = sum(v for _, v in ys) if ys else 0
            mn, mx = _to_int(mn, 0), _to_int(mx, 0)
            if ys:
                model.Add(tot <= max(mx, 0))
            if mn > 0:
                sh = model.NewIntVar(0, mn, f'ashort_{aname}_{d}_{sl}')
                model.Add(sh >= mn - tot)
                obj_t1.append(-w_short * sh)
            for n in act.get('obbligatori') or []:
                v = dict(ys).get(n)
                if v is not None:
                    obj_t1.append(w_short * v)
            if rmin > 0 and ys:
                rs = [v for n, v in ys if n in resp]
                rsh = model.NewIntVar(0, rmin, f'arsh_{aname}_{d}_{sl}')
                model.Add(rsh >= rmin - (sum(rs) if rs else 0))
                obj_t1.append(-w_short * rsh)
        for tot_def in act.get('totali') or []:
            need = _to_int(tot_def.get('need', 0), 0)
            cap = _to_int(tot_def.get('max_per_slot', 0), 0)
            ys_all, by_slot = [], defaultdict(list)
            for d, sl in tot_def.get('slots') or []:
                sl = _to_int(sl, -1)
                if d not in DAYS or (sl not in day_slots.get(d, set()) and sl not in act_extra_v98.get(d, ())):
                    continue
                for n in allowed:
                    v = _yv(n, d, sl)
                    if v is not None:
                        ys_all.append((n, v))
                        by_slot[(d, sl)].append(v)
            if cap > 0:
                for vs in by_slot.values():
                    model.Add(sum(vs) <= cap)
            expr = sum(v for _, v in ys_all) if ys_all else 0
            if need > 0:
                sh = model.NewIntVar(0, need, f'atshort_{aname}_{len(obj_t1)}')
                model.Add(sh >= need - expr)
                obj_t1.append(-w_short * sh)
            if ys_all:
                # non oltre il necessario: le fasce in più restano alla vendita. v98.2: nel primo livello (prima era
                # nell'ultimo, che con poco tempo o CPU lenta non veniva raggiunto: 29-39 fasce-persona su 16 richieste)
                over = model.NewIntVar(0, len(ys_all), f'atover_{aname}_{len(obj_t1)}')
                model.Add(over >= expr - need)
                obj_t1.append(-1 * over)
            for n in act.get('obbligatori') or []:
                vs = [v for m, v in ys_all if m == n]
                if vs:
                    ob = model.NewBoolVar(f'atob_{aname}_{_safe_name_key(n)}_{len(obj_t1)}')
                    model.Add(sum(vs) >= ob)
                    obj_t1.append(w_short * ob)
        # v98.2 (EV-37): continuità. Ogni tratto continuo di intervalli dell'attività (una fascia) si considera a sé:
        # «preferita» = ogni ripresa costa (meglio un blocco unico per persona), «obbligatoria» = al massimo un blocco per
        # persona per fascia; blocco minimo/massimo in minuti. Un'attività di 15' resta un impiego di 15' dentro il turno.
        cont_mode = str(act.get('continuita') or 'preferita').strip().lower()
        bmin = max(0, _to_int(act.get('blocco_min_min', 0), 0)) // gran
        bmax = max(0, _to_int(act.get('blocco_max_min', 0), 0)) // gran
        act_slots = defaultdict(set)
        for r in act.get('slot_min') or []:
            if isinstance(r, (list, tuple)) and len(r) >= 2:
                act_slots[r[0]].add(_to_int(r[1], -1))
        # Monte ore in finestre (totali): solo se continuità obbligatoria o blocchi indicati; la «preferita» sulle finestre
        # larghe peggiorava il risultato a parità di tempo (più ore assegnate del richiesto), quindi vale solo sulle fasce.
        if cont_mode == 'obbligatoria' or bmin > 1 or bmax > 0:
            for t in act.get('totali') or []:
                for r in t.get('slots') or []:
                    if isinstance(r, (list, tuple)) and len(r) >= 2:
                        act_slots[r[0]].add(_to_int(r[1], -1))
        if cont_mode != 'nessuna' or bmin > 1 or bmax > 0:
            for d, sls in act_slots.items():
                runs, cur = [], []
                for sl in sorted(v for v in sls if v >= 0):
                    if cur and sl != cur[-1] + gran:
                        runs.append(cur); cur = []
                    cur.append(sl)
                if cur:
                    runs.append(cur)
                for n in allowed:
                    for run in runs:
                        ys = [group_assign.get((n, d, sl, gname_u)) for sl in run]
                        if not any(v is not None for v in ys):
                            continue
                        ys = [v if v is not None else 0 for v in ys]
                        starts = []
                        for i, v in enumerate(ys):
                            if isinstance(v, int):
                                continue
                            st = model.NewBoolVar(f'ast_{aname}_{_safe_name_key(n)}_{d}_{run[i]}')
                            prev = ys[i - 1] if i > 0 else 0
                            model.Add(st >= v - prev)
                            model.Add(st <= v)
                            if not isinstance(prev, int):
                                model.Add(st <= 1 - prev)
                            starts.append(st)
                            if bmin > 1:
                                k = min(bmin, len(ys))
                                if i + k <= len(ys):
                                    for j in range(i + 1, i + k):
                                        model.Add(ys[j] >= st) if not isinstance(ys[j], int) else model.Add(st == 0)
                                elif len(ys) >= bmin:
                                    model.Add(st == 0)
                                else:
                                    for j in range(i + 1, len(ys)):
                                        model.Add(ys[j] >= st) if not isinstance(ys[j], int) else model.Add(st == 0)
                        if bmax > 0 and len(ys) > bmax:
                            for i in range(0, len(ys) - bmax):
                                win = [v for v in ys[i:i + bmax + 1] if not isinstance(v, int)]
                                if len(win) > bmax:
                                    model.Add(sum(win) <= bmax)
                        if starts:
                            if cont_mode == 'obbligatoria':
                                model.Add(sum(starts) <= 1)
                            elif cont_mode != 'nessuna':
                                obj_t3.append(-2 * sum(starts))

    # v98.2 (EV-36): negli intervalli fuori orario si è presenti solo per fare un'attività (stesso turno continuo).
    # D-392: nelle fasce di pre-apertura / post-chiusura ci può stare anche chi è tra gli «ammessi» della regola,
    # senza attività; minimo di persone come un presidio (morbido, peso alto: la carenza la segnala il controllo finale).
    fuori_v392 = _v392_fuori(data, gran)
    if fuori_v392:
        w_f392 = 50 * max(1, _to_int(rule_weights_v63.get('attivita', 12), 12))
        for (d, sl), reqs in fuori_v392.items():
            for k392, (mn, amm, pref392, extra392) in enumerate(reqs):
                # conta chi è presente (ammessi, chi fa un'attività, turni bloccati): stesso conteggio del controllo finale.
                # D-405: «di cui» responsabili / con le chiavi = stesso conteggio ristretto a quelle persone;
                # regola «preferibile» = cede agli obblighi (livello degli obiettivi, non dei minimi).
                for j392, (q392, who392) in enumerate([(mn, None)] + extra392):
                    if q392 <= 0:
                        continue
                    xs = [x.get((e['nome'], d, sl)) for e in active if who392 is None or e['nome'] in who392]
                    xs = [v for v in xs if v is not None and not _v91_is_const_zero(model, v)]
                    lock392 = locked_slot_names.get(d, {}).get(sl, set()) - {e['nome'] for e in active}
                    locked_n = len(lock392 if who392 is None else lock392 & who392)
                    sh = model.NewIntVar(0, q392, f'f392short_{d}_{sl}_{k392}_{j392}')
                    model.Add(sh >= q392 - (sum(xs) if xs else 0) - locked_n)
                    (obj_t2 if pref392 else obj_t1).append(-w_f392 * sh)
    for d, extra in act_extra_v98.items():
        for sl in extra:
            amm392 = set().union(*[r392[1] for r392 in fuori_v392.get((d, sl), [])]) if fuori_v392.get((d, sl)) else set()
            for e in active:
                xv = x.get((e['nome'], d, sl))
                if xv is None or _v91_is_const_zero(model, xv):
                    continue
                if e['nome'] in amm392:
                    continue
                ys = [group_assign[(e['nome'], d, sl, g)] for g in act_groups_v100 if (e['nome'], d, sl, g) in group_assign]
                if ys:
                    model.Add(xv <= sum(ys))
                else:
                    model.Add(xv == 0)

    # v50 — dipendenti nativi di reparti "solo presidio reparto".
    # Se non sono abilitati ad alcun reparto che segue la curva ingressi, tutti i loro slot
    # vengono assegnati al loro reparto nativo non-curve e quindi NON contano nel presidio generale.
    # Se invece sono abilitati anche a reparti vendita/curve, gli slot eccedenti restano disponibili
    # per coprire altri reparti e possono contribuire alla curva ingressi.
    _all_gdefs = [g for g in (data.get('gruppi_presidio') or []) if not g.get('escludi') and (g.get('nome') or '').strip()]
    _gdef_by_name = {(g.get('nome') or '').strip().upper(): g for g in _all_gdefs}
    _curve_gdefs = [g for g in _all_gdefs if _group_counts_curve(g)]
    _noncurve_names_tmp = {n for n,g in _gdef_by_name.items() if not _group_counts_curve(g)}
    requires_group = set()
    for emp in active:
        native_g = _employee_native_group(emp)
        if native_g not in _noncurve_names_tmp:
            continue
        curve_alternative = next((g for g in _curve_gdefs if _eligible_for_group(emp, g)), None)
        requires_group.add(emp['nome'])
        gsafe = _safe_name_key(native_g)
        name = emp['nome']
        for d in DAYS:
            if not day_slots.get(d):
                continue
            for sl in sorted(day_slots[d]):
                key = (name, d, sl, native_g)
                if key not in group_assign:
                    v = model.NewBoolVar(f'y_{_safe_name_key(name)}_{d}_{sl}_{gsafe}_native_nc')
                    model.Add(v <= x[(name, d, sl)])
                    group_assign[key] = v
                if curve_alternative:
                    alt = _employee_native_group({'gruppo_presidio': curve_alternative['nome']})
                    alt_key = (name, d, sl, alt)
                    if alt_key not in group_assign:
                        group_assign[alt_key] = model.NewBoolVar(f'y_{_safe_name_key(name)}_{d}_{sl}_{_safe_name_key(alt)}_curve')


    # Una persona può essere assegnata a un solo reparto per slot.
    if group_assign:
        by_emp_slot = defaultdict(list)
        for (name, d, sl, gname_u), v in group_assign.items():
            by_emp_slot[(name, d, sl)].append(v)
        for (name, d, sl), ys in by_emp_slot.items():
            if name in requires_group:
                model.Add(sum(ys) == x[(name, d, sl)])
            else:
                model.Add(sum(ys) <= x[(name, d, sl)])

    # Objective terms includono anche le penalità delle regole SOFT create sopra.

    # v57 — Priorità "prima reparto, poi curva".
    # Il vincolo minimo/fascia reparto è già hard. Questa parte non cambia la fattibilità: cambia la qualità
    # dell'assegnazione. Evita di marcare più persone del necessario su un reparto richiesto e lascia
    # gli slot eccedenti liberi per la curva ingressi o per altri reparti abilitati.
    for gdef in data.get('gruppi_presidio') or []:
        if gdef.get('escludi') or not _group_reparto_first(gdef):
            continue
        gname = (gdef.get('nome') or '').strip()
        if not gname:
            continue
        gname_u = gname.upper()
        eligible_all = [e for e in counting if _eligible_for_group(e, gdef)]
        if not eligible_all:
            continue
        native_all = [e for e in eligible_all if _employee_is_native_for_group(e, gname_u)]
        weight_first = _group_compact_int(gdef, 'peso_reparto_prima_curva', 30, 1, 200)
        native_priority = priorities['reparto_nativo']
        prefer_native = gdef.get('preferisci_gruppo_nativo', True) is not False
        for d in DAYS:
            if not day_slots.get(d):
                continue
            for sl in sorted(day_slots[d]):
                req0 = _group_min_for_slot(gdef, d, sl, open_ranges)
                if req0 <= 0:
                    continue
                locked_req = int(locked_group_cov.get((gname_u, d, sl), 0) or 0)
                req = max(0, req0 - locked_req)
                if req <= 0:
                    continue
                ys = [group_assign[(e['nome'], d, sl, gname_u)] for e in eligible_all if (e['nome'], d, sl, gname_u) in group_assign]
                if not ys:
                    continue
                # Penalità forte su coperture reparto oltre il richiesto. Così le ore residue non restano
                # inchiodate al reparto, ma possono andare sulla curva generale o su altri reparti abilitati.
                if not _v91_hierarchical(cfg) or not _group_counts_curve(gdef):
                    extra = model.NewIntVar(0, len(ys), f'gfirst_extra_{_safe_name_key(gname_u)}_{d}_{sl}')
                    model.Add(extra >= sum(ys) - req)
                    model.Add(extra >= 0)
                    obj_t3.append(-(weight_first * 20) * extra)
                if prefer_native and native_all:
                    nys = [group_assign[(e['nome'], d, sl, gname_u)] for e in native_all if (e['nome'], d, sl, gname_u) in group_assign]
                    if nys:
                        obj_t3.append((weight_first * native_priority) * sum(nys))

    # Copertura generale / curva ingressi.
    # Regola nuova v50:
    # - reparto con segue_curva_ingressi=True  -> conta nel presidio generale e nella curva target;
    # - reparto con segue_curva_ingressi=False -> copre solo il proprio presidio reparto;
    #   gli slot assegnati a quel reparto vengono sottratti dal conteggio generale.
    non_curve_group_names = {
        (g.get('nome') or '').strip().upper()
        for g in (data.get('gruppi_presidio') or [])
        if (g.get('nome') or '').strip() and not g.get('escludi') and not _group_counts_curve(g)
    }
    non_curve_group_names |= act_nonsale_v100
    counting_names_v100 = {e['nome'] for e in counting}
    non_curve_assigned = defaultdict(list)
    for (name, d, sl, gname_u), v in group_assign.items():
        if gname_u in act_nonsale_v100 and name not in counting_names_v100:
            continue  # chi non conta nel presidio (es. direttore) non va tolto dal conteggio
        if gname_u in non_curve_group_names:
            non_curve_assigned[(d, sl)].append(v)

    cover = {}
    for d in DAYS:
        for sl in slots:
            cap = slot_max.get(d, {}).get(sl)
            ub = len(active) if cap is None else min(len(active), int(cap))
            cv = model.NewIntVar(hard_min[d][sl], ub, f'curve_cover_{d}_{sl}')
            if non_curve_assigned.get((d, sl)):
                model.Add(cv == raw_cover[(d, sl)] - sum(non_curve_assigned[(d, sl)]))
            else:
                model.Add(cv == raw_cover[(d, sl)])
            model.Add(cv >= hard_min[d][sl])
            if presidio_target_curve_mode_v63 == 'hard':
                model.Add(cv >= max(hard_min[d][sl], int(round(curve[d][sl]))))
            if cap is not None:
                model.Add(cv <= int(cap))
            if presidio_min_mode_v63 == 'soft' and requested_min[d][sl] > 0:
                req = int(requested_min[d][sl])
                short = model.NewIntVar(0, req, f'general_short_{d}_{sl}')
                model.Add(short >= req - cv)
                model.Add(short >= 0)
                obj_t1.append(-max(1, _to_int(rule_weights_v63.get('presidio_min', 10), 10)) * short)
            soft_cap = requested_max.get(d, {}).get(sl)
            if presidio_max_mode_v63 == 'soft' and soft_cap is not None:
                over = model.NewIntVar(0, len(active), f'general_over_{d}_{sl}')
                model.Add(over >= cv - int(soft_cap))
                model.Add(over >= 0)
                obj_t2.append(-max(1, _to_int(rule_weights_v63.get('presidio_max', 5), 5)) * over)
            cover[(d, sl)] = cv

    # Vincoli chiavi. AU-01 (audit 13/12): le chiavi servono al PRIMO INGRESSO e all'ULTIMA USCITA operativi, non solo
    # sul primo/ultimo slot commerciale. Con le attività fuori orario (EV-36) il negozio può aprire alle 08 per lo
    # scarico: chi entra per primo deve poter aprire. Ogni blocco continuo di presenza ha un'apertura e una chiusura
    # (un negozio già aperto non richiede una seconda apertura). Chi in quello slot fa un'attività con
    # apertura_chiusura=false non conta. RC-01: modalità della regola (off o minimo 0 = nessun vincolo).
    min_ap_keys = _to_int(data.get('apertura_min_chiavi', cfg.get('apertura_min_chiavi', 1)), 1)
    min_ch_keys = _to_int(data.get('chiusura_min_chiavi', cfg.get('chiusura_min_chiavi', 1)), 1)
    no_key_groups_v99 = {str(b.get('gruppo') or '').strip().upper() for b in (data.get('attivita_v100') or []) if b.get('apertura') is False}
    key_any_v99 = {}
    def _key_any_v99(d, sl):
        k = (d, sl)
        if k not in key_any_v99:
            if locked_slot_names.get(d, {}).get(sl):
                key_any_v99[k] = 1
            elif sl in day_slots.get(d, ()) and _to_int((hard_min.get(d) or {}).get(sl, 0), 0) >= 1:
                # presidio minimo obbligatorio >= 1: qualcuno c'è per forza. Niente variabile: nelle fasce interne
                # consecutive il vincolo è vuoto e non entra nel modello (prima della 98.4: solo prima/ultima fascia;
                # la versione con una variabile per ogni fascia rallentava il calcolo, stabilità 86% contro 99%).
                key_any_v99[k] = 1
            else:
                pres = [x[(e['nome'], d, sl)] for e in active if (e['nome'], d, sl) in x and not _v91_is_const_zero(model, x[(e['nome'], d, sl)])]
                if not pres:
                    key_any_v99[k] = 0
                else:
                    b = model.NewBoolVar(f'key_any_{d}_{sl}')
                    model.AddMaxEquality(b, pres)
                    key_any_v99[k] = b
        return key_any_v99[k]
    def _key_holders_v99(d, sl, flag):
        terms = []
        for e in active:
            if not e.get(flag):
                continue
            xv = x.get((e['nome'], d, sl))
            if xv is None or _v91_is_const_zero(model, xv):
                continue
            busy = [group_assign[(e['nome'], d, sl, g)] for g in no_key_groups_v99 if (e['nome'], d, sl, g) in group_assign]
            terms.append(xv - sum(busy) if busy else xv)
        locked_n = sum(1 for n in locked_slot_names.get(d, {}).get(sl, set()) if (emp_by_name_locked.get(n) or {}).get(flag))
        return (sum(terms) if terms else 0) + locked_n, bool(terms) or locked_n > 0
    for d in DAYS:
        full_v99 = sorted(set(day_slots.get(d, set())) | set(act_extra_v98.get(d, set())))
        if not full_v99:
            continue
        sset = set(full_v99)
        for req, flag, mode, opening in ((min_ap_keys, 'chiavi_apertura', chiavi_apertura_mode_v63, True),
                                         (min_ch_keys, 'chiavi_chiusura', chiavi_chiusura_mode_v63, False)):
            if req <= 0 or mode not in ('hard', 'soft'):
                continue
            if mode == 'hard' and not any(e.get(flag) for e in active) and not any(
                    (emp_by_name_locked.get(n) or {}).get(flag) for v in locked_slot_names.get(d, {}).values() for n in v):
                continue  # nessun abilitato: impossibilità certa già segnalata dal precheck (RC-01)
            for sl in full_v99:
                nb = sl - gran if opening else sl + gran
                cur = _key_any_v99(d, sl)
                if _v91_is_const_zero(model, cur) if not isinstance(cur, int) else cur == 0:
                    continue
                other = _key_any_v99(d, nb) if nb in sset else 0
                if isinstance(cur, int) and isinstance(other, int) and cur - other <= 0:
                    continue
                expr, _has = _key_holders_v99(d, sl, flag)
                if mode == 'hard':
                    model.Add(expr >= req * cur - req * other)
                else:
                    short = model.NewIntVar(0, req, f'key_{"open" if opening else "close"}_short_{d}_{sl}')
                    model.Add(short >= req * cur - req * other - expr)
                    obj_t1.append(-max(1, _to_int(rule_weights_v63.get('chiavi', 9), 9)) * short)

    # v63 — limite ore cassa individuale, configurabile hard/soft/off.
    if cassa_max_mode_v63 != 'off':
        cassa_group_names = {(g.get('nome') or '').strip().upper() for g in (data.get('gruppi_presidio') or []) if (g.get('solo_cassa') or (g.get('nome') or '').strip().upper() == 'CASSA')}
        for emp in active:
            max_h = _v91_cash_cap_h(emp, data)
            if max_h <= 0:
                continue
            terms = [v for (name,d,sl,gname),v in group_assign.items() if name == emp['nome'] and gname in cassa_group_names]
            if not terms:
                continue
            limit_slots = max(0, int(round(max_h * 60 / gran)))
            if cassa_max_mode_v63 == 'hard':
                model.Add(sum(terms) <= limit_slots)
            else:
                excess = model.NewIntVar(0, len(terms), f"cash_excess_{_safe_name_key(emp['nome'])}")
                model.Add(excess >= sum(terms) - limit_slots)
                model.Add(excess >= 0)
                obj_t1.append(-max(1, _to_int(rule_weights_v63.get('equita_cassa', 4), 4)) * excess)

    # Weekly hard constraints
    v91_emp_capacity, v91_capacity_issues = {}, []
    PLANNED_ABS = {'FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA'}
    SICKLIKE_ABS = {'MALATTIA'}  # v57: INDISPONIBILITA' blocca giorni/fasce ma NON scala FTE
    for e in active:
        name = e['nome']
        contract_hours = float(e['fte'])
        base_days = _contract_base_days(e)
        rest_budget = _contract_rest_budget(e, base_days)
        base_daily_hours = contract_hours / max(1, base_days)

        past_worked = float(worked_hours_frozen.get(name, 0.0))
        reason_map = _blocked_reason_map(e, blocked_reasons)
        closed_future = {d for d in _closed_days(data) if d not in frozen_days}

        # Le assenze inserite su un giorno chiuso non vengono conteggiate due volte:
        # la chiusura governa il giorno; l'assenza resta solo come dato visivo/report.
        future_blocked = {d for d in DAYS if d not in frozen_days and d in reason_map and d not in closed_future}
        planned_count = sum(1 for d in future_blocked if reason_map.get(d) in PLANNED_ABS)
        sicklike_count = sum(1 for d in future_blocked if reason_map.get(d) in SICKLIKE_ABS)

        closure_adj = _closure_adjustment_for_employee(data, e, frozen_days, reason_map, base_daily_hours)
        closure_rest_count = len(closure_adj['rest_days'])
        closure_scaled_hours = float(closure_adj['scaled_hours'])
        outside_hours, outside_days = _outside_work_hours(e, frozen_days)
        outside_days = {d for d in outside_days if d not in closed_future}
        partial_absence_hours = sum(
            max(0.0, float(v or 0.0))
            for d, v in (e.get('ore_assenza_parziale') or {}).items()
            if d in DAYS and d not in frozen_days and d not in closed_future
        )
        explicit_absence_hours, explicit_absence_by_day = _explicit_week_absence_hours(
            e,
            frozen_days=frozen_days,
            closed_days=closed_future,
            reason_map=reason_map,
            contract_hours=contract_hours,
        )

        # Regola planner:
        # - FERIE/PERMESSI contano direttamente come giorni assenza fino ai giorni base lavorabili.
        # - MALATTIA/INDISPONIBILITA' assorbono prima i riposi residui, poi scalano le ore.
        # - GIORNO CHIUSO:
        #   * se policy=dipendente flaggato come riposo => consuma riposo, non scala ore;
        #   * altrimenti scala ore: per fisso usa la media ore template A/B/C del giorno, per flessibile usa quota proporzionale.
        planned_abs_days = min(base_days, planned_count)
        remaining_base_days = max(0, base_days - planned_abs_days)
        # v44: il minimo riposi resta hard e non viene più assorbito da malattia/indisponibilità.
        # Le assenze riducono le ore da pianificare; i riposi minimi restano giorni liberi aggiuntivi.
        sicklike_abs_days = min(remaining_base_days, sicklike_count)

        absence_hours_to_scale = (
            explicit_absence_hours
            if explicit_absence_hours is not None
            else (planned_abs_days + sicklike_abs_days) * base_daily_hours
        )
        effective_hours = max(
            0.0,
            contract_hours
            - past_worked
            - outside_hours
            - partial_absence_hours
            - absence_hours_to_scale
            - closure_scaled_hours
        )
        need_slots = int(round(effective_hours * 60 / gran))

        assigned_slots_expr = sum(x[(name, d, sl)] for d in DAYS for sl in slots)
        # v63: ore contrattuali hard/soft/off.
        ot_step = max(1, int(cfg.get('straordinario_b_step_min', gran) or gran) // gran)
        v91_rules_used['straordinario_passo_min'] = ot_step * gran
        if allow_overtime and overtime_slots_allowed >= ot_step and effective_hours > 0 and ot_step > 1:
            # v91 (T-50): straordinario a passi della pagina Regole (es. 0,5 h).
            ot_k = model.NewIntVar(0, overtime_slots_allowed // ot_step, f'overtime_steps_{_safe_name_key(name)}')
            ot = model.NewIntVar(0, overtime_slots_allowed, f'overtime_{name}')
            model.Add(ot == ot_step * ot_k)
        elif allow_overtime and overtime_slots_allowed > 0 and effective_hours > 0:
            ot = model.NewIntVar(0, overtime_slots_allowed, f'overtime_{name}')
        else:
            ot = model.NewConstant(0)
        overtime_vars[name] = ot
        residuo_manuale = (ore_contrattuali_mode_v63 == 'hard' and min_ore_turno_mode_v63 == 'hard'
                           and _v97_residuo_sotto_minimo(reason_map, need_slots, min_turno_slots_default))
        if residuo_manuale:
            v91_rules_used.setdefault('v97_residuo_sotto_minimo', {})[name] = round(need_slots * gran / 60.0, 2)
        if guaranteed_a_mode or residuo_manuale:
            # A con mancanze: nessuno straordinario e mai oltre il target netto.
            # Le ore non collocabili restano uno scostamento misurato, non rendono
            # l'intero modello non fattibile.
            model.Add(assigned_slots_expr <= need_slots + ot)
            under = model.NewIntVar(0, max(1, need_slots), f'hours_missing_v72_{_safe_name_key(name)}')
            model.Add(assigned_slots_expr + under == need_slots + ot)
            obj_t1.append(-max(25, _to_int(rule_weights_v63.get('ore_contrattuali', 20), 20) * 2) * under)
        elif ore_contrattuali_mode_v63 == 'hard':
            model.Add(assigned_slots_expr == need_slots + ot)
        elif ore_contrattuali_mode_v63 == 'soft':
            max_dev = max(len(DAYS) * len(slots), need_slots + overtime_slots_allowed)
            under = model.NewIntVar(0, max_dev, f'hours_under_{_safe_name_key(name)}')
            over = model.NewIntVar(0, max_dev, f'hours_over_{_safe_name_key(name)}')
            model.Add(assigned_slots_expr + under == need_slots + ot + over)
            w = max(1, _to_int(rule_weights_v63.get('ore_contrattuali', 20), 20))
            obj_t1.append(-w * under)
            obj_t1.append(-(w + 2) * over)
        else:
            # OFF: nessuna uguaglianza al monte ore; restano gli altri vincoli di copertura e disponibilità.
            pass
        replan_days = [d for d in DAYS if d not in frozen_days]
        if (e.get('domenica_lavoro_per_limite') and 'DOM' in replan_days and 'DOM' not in closed_future
                and reason_map.get('DOM') not in (PLANNED_ABS | SICKLIKE_ABS)
                and 'DOM' not in outside_days and 'DOM' not in preserved_work_days.get(name, set())
                # D-65: giorno libero fisso, weekend non disponibile o indisponibilità del giorno non sono riposi
                # scelti: imporre la domenica renderebbe il modello impossibile senza spiegazione.
                and 'DOM' not in (e.get('off_days_fissi') or []) and not _is_weekend_blocked(e, 'DOM')
                and 'DOM' not in (e.get('indisponibile_settimana') or [])):
            if e.get('domenica_limite_modo') == 'soft':  # D-408: regola delle domeniche solo preferibile
                rule_soft_terms.append(max(1, _to_int(rule_weights_v63.get('domeniche_riposo', 20), 20)) * wd[(name, 'DOM')])
            else:
                model.Add(wd[(name, 'DOM')] == 1)
        preserved_workday_count = len(preserved_work_days.get(name, set()))
        remaining_rest = max(0, rest_budget - closure_rest_count)
        outside_workday_count = len(outside_days)
        # v44: vincolo hard esplicito sui riposi minimi. Ferie/malattia/indisponibilità non
        # possono più "mangiare" i riposi minimi: riducono i giorni pianificabili oltre ai riposi.
        max_workable_by_calendar = max(0, len(replan_days) - planned_count - sicklike_count - closure_rest_count - outside_workday_count - remaining_rest)
        max_workable_by_week_rest = max(0, 7 - rest_budget - preserved_workday_count - outside_workday_count)
        max_workable_days = min(max_workable_by_calendar, max_workable_by_week_rest)
        work_days_expr = sum(wd[(name, d)] for d in replan_days)
        v91_rules_used.setdefault('max_giorni_lavorabili', {})[name] = max_workable_days
        if riposi_minimi_mode_v63 == 'hard':
            model.Add(work_days_expr <= max_workable_days)
        elif riposi_minimi_mode_v63 == 'soft':
            excess_days = model.NewIntVar(0, len(replan_days), f'rest_excess_days_{_safe_name_key(name)}')
            model.Add(excess_days >= work_days_expr - max_workable_days)
            model.Add(excess_days >= 0)
            obj_t1.append(-max(1, _to_int(rule_weights_v63.get('riposi_minimi', 12), 12)) * excess_days)
        capacity_day_slots = max_turno_slots
        if max_ore_giorno_mode_v63 != 'hard':
            capacity_day_slots = max([len(day_slots.get(d, set())) for d in replan_days] or [max_turno_slots])
        min_days_needed = (
            0
            if guaranteed_a_mode or residuo_manuale
            else (math.ceil(effective_hours / (capacity_day_slots * gran / 60.0))
                  if effective_hours > 0 and ore_contrattuali_mode_v63 != 'off' else 0)
        )
        model.Add(work_days_expr >= min_days_needed)
        # v91: capacita' massima raggiungibile (limite superiore esatto: giorni lavorabili x ore massime
        # per giorno, tolte indisponibilita' orarie e giorni bloccati). Se il monte ore netto non ci sta,
        # l'orario completo e' impossibile e lo diciamo con il motivo, senza attendere il solver.
        day_caps = []
        for d in replan_days:
            if (name, d) in pick:
                caps = [opt['minutes'] // gran for _b, opt in pick[(name, d)] if opt.get('minutes', 0) > 0]
                cap = max(caps) if caps else 0
            else:
                free = [sl for sl in day_slots.get(d, set()) if not isinstance(x.get((name, d, sl)), int) and not _v91_is_const_zero(model, x.get((name, d, sl)))]
                cap = len(free)
                if max_ore_giorno_mode_v63 == 'hard':
                    cap = min(cap, max_turno_slots)
            if cap > 0:
                day_caps.append(cap)
        k_days = max_workable_days if riposi_minimi_mode_v63 == 'hard' else len(day_caps)
        reachable = sum(sorted(day_caps, reverse=True)[:max(0, k_days)])
        v91_emp_capacity[name] = {'need': need_slots, 'reachable': reachable, 'giorni': k_days,
                                  'ore_max_giorno': round(max(day_caps or [0]) * gran / 60.0, 2)}
        if ore_contrattuali_mode_v63 == 'hard' and not guaranteed_a_mode and need_slots > reachable:
            v91_capacity_issues.append({
                'tipo': 'ORE_CONTRATTUALI_IRRAGGIUNGIBILI', 'dipendente': name,
                'ore_da_pianificare': round(need_slots * gran / 60.0, 2), 'ore_massime_possibili': round(reachable * gran / 60.0, 2),
                'giorni_lavorabili': k_days,
                'messaggio': (f"{name}: servono {round(need_slots * gran / 60.0, 2)} h ma al massimo se ne possono pianificare "
                              f"{round(reachable * gran / 60.0, 2)} ({k_days} giorni lavorabili, turni bloccati, indisponibilita' "
                              "e massimo ore al giorno). Correggere il turno bloccato, le assenze o il contratto."),
            })
        _pt397 = _v397_pt(e, cfg)
        max_split_e = _to_int(_pt397['max_spezzati_sett'], max_split_count_week) if 'max_spezzati_sett' in _pt397 else max_split_count_week
        max_spezzati_mode_e = _v397_mode(e, cfg, 'max_spezzati_sett', max_spezzati_mode_v63)
        # D-397: massimo a settimana di ogni tipologia di spezzato per tempo pieno / part time (0 = nessun limite)
        for t in (_v397_tipi(e, cfg) or []):
            lim = _to_int(t.get('max_' + _v397_cat(e, cfg)), 0)
            tv_w = tipo_days_v397.get((name, t['id'])) or []
            if lim > 0 and tv_w and len(tv_w) > lim:
                if max_spezzati_mode_e == 'soft':
                    t_ex = model.NewIntVar(0, 7, f'v397tmax_{_safe_name_key(name)}_{_safe_name_key(str(t["id"]))}')
                    model.Add(t_ex >= sum(tv_w) - lim)
                    obj_t1.append(-max(1, _to_int(rule_weights_v63.get('equita_spezzati', 5), 5)) * t_ex)
                elif max_spezzati_mode_e == 'hard':
                    model.Add(sum(tv_w) <= lim)
        if max_split_e >= 0 and split_cap_terms_v409.get(name):
            # v93: gli spezzati gia' fissati nella settimana occupano il tetto settimanale (contati una volta).
            split_manual = int(manual_counts_v93.get(name, {}).get('spezzati_tutti', 0))
            split_expr = sum(split_cap_terms_v409[name])
            if max_spezzati_mode_e == 'hard':
                model.Add(split_expr <= max(0, max_split_e - split_manual))
            elif max_spezzati_mode_e == 'soft':
                split_excess = model.NewIntVar(0, 14, f'split_excess_{_safe_name_key(name)}')
                model.Add(split_excess >= split_expr + split_manual - max_split_e)
                model.Add(split_excess >= 0)
                obj_t1.append(-max(1, _to_int(rule_weights_v63.get('equita_spezzati', 5), 5)) * split_excess)

    v91_capacity_issues.extend(_v91_group_capacity_issues(
        data, active, v91_emp_capacity, group_required_keys, group_assign, gran, locked_group_cov,
        cassa_min_mode_v63, presidio_rep_mode_v63, ore_contrattuali_mode_v63, guaranteed_a_mode, allow_overtime,
        overtime_slots_allowed, hard_min, slots, non_curve_group_names, requires_group))
    if v91_capacity_issues:
        return {
            'status': 'INFEASIBLE', 'reason': 'PRECHECK_CAPACITA_V91',
            'precheck_issues': pre_issues + v91_capacity_issues, 'gran': gran, 'slots': slots,
            'hard_min': hard_min, 'curve': curve, 'solution': None, 'runtime_s': 0.0,
            'allow_overtime': bool(allow_overtime), 'mode_label': solution_label, 'overtime_max_h': overtime_max_h,
        }

    # v63 — massimo giorni consecutivi e riposi consecutivi configurabili.
    max_consec_v63 = max(1, min(7, _to_int(rule_limits_v63.get('max_giorni_consecutivi', 5), 5)))
    for emp in active:
        name = emp['nome']
        _pt397 = _v397_pt(emp, cfg)
        max_consec_e = max(1, min(7, _to_int(_pt397['max_giorni_consecutivi'], 5))) if 'max_giorni_consecutivi' in _pt397 else max_consec_v63
        consec_mode_e = _v397_mode(emp, cfg, 'max_giorni_consecutivi', max_giorni_consecutivi_mode_v63)
        riposi_consecutivi_mode_e = _v397_mode(emp, cfg, 'riposi_consecutivi', riposi_consecutivi_mode_v63)
        if consec_mode_e != 'off' and max_consec_e < 7:
            for start_i in range(0, len(DAYS) - max_consec_e):
                terms = [wd[(name, DAYS[j])] for j in range(start_i, start_i + max_consec_e + 1)]
                if consec_mode_e == 'hard':
                    model.Add(sum(terms) <= max_consec_e)
                else:
                    excess = model.NewIntVar(0, 1, f'consec_excess_{_safe_name_key(name)}_{start_i}')
                    model.Add(excess >= sum(terms) - max_consec_e)
                    model.Add(excess >= 0)
                    obj_t1.append(-max(1, _to_int(rule_weights_v63.get('max_giorni_consecutivi', 8), 8)) * excess)
        if riposi_consecutivi_mode_e != 'off' and int(emp.get('riposi_min', 0) or 0) >= 2:
            pairs = []
            for i in range(len(DAYS)-1):
                rp = model.NewBoolVar(f'restpair_{_safe_name_key(name)}_{i}')
                model.Add(rp <= 1 - wd[(name, DAYS[i])])
                model.Add(rp <= 1 - wd[(name, DAYS[i+1])])
                model.Add(rp >= 1 - wd[(name, DAYS[i])] - wd[(name, DAYS[i+1])])
                pairs.append(rp)
            if riposi_consecutivi_mode_e == 'hard':
                model.Add(sum(pairs) >= 1)
            else:
                obj_t3.append(max(1, _to_int(rule_weights_v63.get('riposi_consecutivi', 4), 4)) * sum(pairs))

    # Objective: fit each day/slot separately, cap reward at target, penalize over-target and fragmentation
    # obj_terms è già stato inizializzato prima della logica reparto-prima-curva. Non va resettato qui.
    transition_terms = []

    # Rotazione template A/B/C per dipendenti fissi.
    # I fissi restano vincolati ai template del DB; qui aggiungiamo solo una preferenza
    # per non ripetere sempre lo stesso A/B/C nelle settimane successive.
    if cfg.get('fixed_template_rotation', True):
        rot_weight = max(0, _to_int(cfg.get('fixed_template_rotation_weight', 4), 4))
        recent_penalty = max(0, _to_int(cfg.get('fixed_template_recent_penalty', 10), 10))
        for e in active:
            if not e.get('fisso'):
                continue
            name = e['nome']
            st = e.get('storico_anno') or {}
            counts_all = st.get('template_counts') or {}
            counts_day = st.get('template_counts_giorno') or {}
            last_by_day = st.get('ultimo_template_giorno') or {}
            for d in DAYS:
                for b, opt in pick.get((name, d), []):
                    letter = str(opt.get('label','')).upper()
                    if letter not in ('A','B','C'):
                        continue
                    cnt = int((counts_day.get(d, {}) or {}).get(letter, counts_all.get(letter, 0)) or 0)
                    if rot_weight:
                        obj_t3.append(-(rot_weight * cnt) * b)
                    if recent_penalty and str(last_by_day.get(d,'')).upper() == letter:
                        obj_t3.append(-recent_penalty * b)

    # Turni manuali preferiti: non sono hard, ma pesano nello scoring.
    manual_pref = _preferred_slot_map(data, slots, frozen_days)
    # v91 (T-50): il peso «stabilita' turni» della pagina Regole (predefinito 4) regola quanto conta mantenere i turni
    # gia' presenti/preferiti: 4 -> 12 per quarto d'ora, come prima; 0 = nessuna preferenza.
    pref_weight = _to_int(cfg.get('manual_preferred_weight_slot', 3 * max(0, _to_int(rule_weights_v63.get('stabilita_turni', 4), 4))), 12)
    v91_rules_used['stabilita_turni_peso_slot'] = pref_weight
    effective_pref_mode = 'off' if manual_preferred_mode_v63 == 'off' and stabilita_mode_v63 == 'off' else (
        'hard' if manual_preferred_mode_v63 == 'hard' or stabilita_mode_v63 == 'hard' else 'soft'
    )
    # RS-16 (pacchetto 17/12, esperimento A): ogni fonte con la SUA regola. Prima una sola modalita' per tutte le righe:
    # «stabilita' dopo la pubblicazione» obbligatoria rendeva obbligatori anche i turni «preferiti» a mano (e viceversa),
    # e «turni preferiti» spenta non spegneva nulla. Le righe senza fonte (file di versioni precedenti) restano come prima.
    # D-408: indisponibilita' «da evitare se possibile» (dipendenti[].evita_v408 = {giorno: [{dal, al}]}): livello proprio subito
    # dopo gli obblighi e prima del fabbisogno: si lavora in quei momenti solo se lo chiedono minimi, ore o regole. Con un
    # costo dentro il fabbisogno la ricerca, nei tempi brevi, lasciava ore evitabili (prova a 10 persone: 90-630 minuti).
    obj_ev408 = []
    for e in active:
        for d, fasce in (e.get('evita_v408') or {}).items():
            if d not in DAYS or d in frozen_days:
                continue
            evita_sl = set()
            for f in fasce or []:
                a, b = _parse_time(f.get('dal')), (24 * 60 if str(f.get('al')) == '24:00' else _parse_time(f.get('al')))
                if a is not None and b is not None and b > a:
                    evita_sl.update(sl for sl in slots if sl < b and sl + gran > a)
            ev_usa = None
            for sl in sorted(evita_sl):
                xv = x.get((e['nome'], d, sl))
                if xv is not None and not _v91_is_const_zero(model, xv):
                    if ev_usa is None:
                        # un solo interruttore per persona e giorno, con punto di partenza «no»: la ricerca prova prima
                        # l'orario che non tocca quei momenti, invece di toglierli un quarto d'ora alla volta
                        ev_usa = model.NewBoolVar(f"evita_{_safe_name_key(e['nome'])}_{d}")
                        model.AddHint(ev_usa, 0)
                        obj_ev408.append(-100 * ev_usa)
                    model.Add(xv <= ev_usa)
                    obj_ev408.append(-100 * xv)

    _by_src = _v99_preferred_rows_by_source(data, slots, frozen_days)
    if any(_by_src.get(k) for k in ('pubblicata', 'manuale')):
        v91_rules_used['preferiti_per_fonte'] = {'pubblicata': stabilita_mode_v63, 'manuale': manual_preferred_mode_v63}
        active_names = {e['nome'] for e in active}
        for fonte, fmode in (('pubblicata', stabilita_mode_v63), ('manuale', manual_preferred_mode_v63), ('', effective_pref_mode)):
            if fmode == 'off':
                continue
            for (name, d), pref_slots in (_by_src.get(fonte) or {}).items():
                if name not in active_names:
                    continue
                for sl in pref_slots:
                    if (name, d, sl) in x:
                        if fmode == 'hard':
                            model.Add(x[(name, d, sl)] == 1)
                        elif pref_weight > 0:
                            obj_t2.append(pref_weight * x[(name, d, sl)])
        effective_pref_mode = 'off'  # gia' applicato per fonte
    if effective_pref_mode != 'off':
        active_names = {e['nome'] for e in active}
        for (name, d), pref_slots in manual_pref.items():
            if name not in active_names:
                continue
            for sl in pref_slots:
                if (name, d, sl) in x:
                    if effective_pref_mode == 'hard':
                        model.Add(x[(name, d, sl)] == 1)
                    elif pref_weight > 0:
                        # v91 (T-50): preferenza esplicita al livello del fabbisogno (come nel motore precedente, dove
                        # 12 per quarto d'ora competeva con la copertura); al livello qualita' veniva di fatto ignorata.
                        obj_t2.append(pref_weight * x[(name, d, sl)])

    # v96 (collaudo reale 95, punti 17-21; D-141..D-145) — equita' delle rotazioni.
    # Prima (v63-v95): conteggi ASSOLUTI di tutto lo storico dell'anno, costo (storico+1)*peso per OGNI sabato/domenica
    # lavorato (spingeva tutti fuori dal weekend), livello qualita' dopo il fabbisogno bloccato: effetto quasi nullo,
    # nuovi assunti «in credito», preferenze di riposo ignorate (5/20 sabati, 8/17 domeniche a Ravenna).
    # Ora: (a) annuale proporzionale alle opportunita' reali, centrata sulla media (nessuna spinta a togliere persone dal
    #      weekend), penalita' progressiva a fasce, riporto 25% dell'anno prima, consecutivita' sulla finestra di 8 settimane;
    #      (b) settimanale per tipologia (mattine, pomeriggi, spezzati, aperture, chiusure) tra persone confrontabili,
    #      turni fissati a mano compresi; (c) preferenze di riposo esplicite. Tutto nel livello «equita'» (dopo il
    #      fabbisogno fissato): chi lavora cambia, quante persone e quando no. Mai vincoli che rendono impossibile.
    current_week = str(data.get('week_start') or '')
    _eq_people = [e for e in active]
    _eq_stats = _v96_history_stats(data, current_week, _eq_people)
    _eq_t = _v96_equity_targets(_eq_stats, _eq_people)
    _w_we = max(1, _to_int(rule_weights_v63.get('equita_weekend', 3), 3)) * max(1, priorities['rotazione_weekend'])
    _w_ty = max(0, _to_int(rule_weights_v63.get('equita_tipologie', 3), 3))
    _w_ch = max(1, _to_int(rule_weights_v63.get('equita_chiusure', 3), 3))
    _w_sp = max(1, _to_int(rule_weights_v63.get('equita_spezzati', 3), 3))
    # La modalita' HARD a coppie su tutti (AE-09) rendeva il calcolo impossibile con contratti diversi: ora HARD = stessa
    # logica con peso triplo (resta un obiettivo). D-144.
    _mul = {'hard': 3, 'soft': 1, 'off': 0}
    _m_we, _m_ch, _m_sp = _mul.get(fairness_weekend_mode_v63, 1), _mul.get(fairness_chiusure_mode_v63, 1), _mul.get(fairness_spezzati_mode_v63, 1)
    eq_report = {'persone': {}, 'pesi': {'weekend': _w_we * _m_we, 'tipologie': _w_ty, 'chiusure': _w_ch * _m_ch, 'spezzati': _w_sp * _m_sp}}
    history_by_name = {}

    # (a) weekend e festivi: coefficiente per persona, centrato sulla media dei confrontabili.
    _fest = {str(k).upper(): v for k, v in (data.get('festivi_settimana') or {}).items() if str(k).upper() in DAYS}
    for d_we, key in (('SAB', 'sabati'), ('DOM', 'domeniche')) + tuple((d, 'festivi') for d in DAYS if d in _fest and d not in ('SAB', 'DOM')):
        coefs = {}
        for e in active:
            nm = e['nome']
            if (nm, d_we) not in wd or _v96_weekend_only(e) or (key != 'festivi' and e.get('wk_disponibile') is False):
                continue
            t = _eq_t[nm][key]
            c = _v96_band(t['s'])
            cons = _eq_t[nm]['consecutive'].get(key, 0) if key != 'festivi' else 0
            c += (1.5 if cons >= 2 else 0.0) + (3.0 * (cons - 2) if cons >= 3 else 0.0)
            coefs[nm] = c
        if not coefs or _m_we == 0:
            continue
        mean_c = sum(coefs.values()) / len(coefs)
        for nm, c in coefs.items():
            k = int(round((c - mean_c) * _w_we * _m_we))
            if k:
                obj_eq.append(-k * wd[(nm, d_we)])
            eq_report['persone'].setdefault(nm, {})['costo_' + key] = k
    # Weekend libero: piccolo premio a chi e' da 3+ settimane senza un weekend intero libero (finestra mobile).
    for e in active:
        nm = e['nome']
        if (nm, 'SAB') not in wd or (nm, 'DOM') not in wd or _v96_weekend_only(e) or e.get('wk_disponibile') is False:
            continue
        since = _eq_t[nm]['consecutive']['settimane_senza_weekend_libero']
        if since >= 3 and _m_we:
            anywe = model.NewBoolVar(f'v96_we_{_safe_name_key(nm)}')
            model.Add(anywe >= wd[(nm, 'SAB')]); model.Add(anywe >= wd[(nm, 'DOM')])
            bonus = min(4, since - 2) * _w_we * _m_we
            obj_eq.append(bonus * (1 - anywe))
            eq_report['persone'].setdefault(nm, {})['premio_weekend_libero'] = bonus

    # (b) tipologie della settimana: indicatori esatti per giorno (stessa definizione di app/rotation93.js).
    type_terms = defaultdict(lambda: defaultdict(list))  # nome -> tipo -> [espressioni 0/1]
    for e in active:
        nm = e['nome']
        mc = manual_counts_v93.get(nm) or {}
        for k in ('mattine', 'pomeriggi', 'intermedi', 'spezzati', 'aperture', 'chiusure'):  # v97 P2-4: anche continuati intermedi
            if mc.get(k):
                type_terms[nm][k].append(int(mc[k]))
        for d in DAYS:
            ds = sorted(day_slots.get(d, []))
            if not ds or (nm, d) not in wd:
                continue
            early_end, late_start = _v96_zones(ds[0], ds[-1] + gran)
            sp = split_day_by_emp_day.get((nm, d))
            if e.get('fisso'):
                opts = pick.get((nm, d)) or []
                kinds = defaultdict(list)
                for b, opt in opts:
                    if opt.get('minutes', 0) <= 0:
                        continue
                    sg = _diag_segments_from_row(opt.get('p') or {})
                    tt = _v96_shift_type(sg, ds[0], ds[-1] + gran, split_count_min)
                    fl = _v93_shift_flags(sg, ds[0], ds[-1] + gran, split_count_min)
                    kinds[{'mattina': 'mattine', 'pomeriggio': 'pomeriggi', 'spezzato': 'spezzati'}.get(tt, 'intermedi')].append(b)
                    if fl['apertura']:
                        kinds['aperture'].append(b)
                    if fl['chiusura']:
                        kinds['chiusure'].append(b)
                for k in ('mattine', 'pomeriggi', 'intermedi', 'spezzati', 'aperture', 'chiusure'):
                    if kinds.get(k):
                        type_terms[nm][k].append(sum(kinds[k]))
                continue
            ex = [x[(nm, d, sl)] for sl in ds if sl < early_end and (nm, d, sl) in x]
            lx = [x[(nm, d, sl)] for sl in ds if sl + gran > late_start and (nm, d, sl) in x]
            if not ex and not lx:
                continue
            early = model.NewBoolVar(f'v96_e_{_safe_name_key(nm)}_{d}')
            late = model.NewBoolVar(f'v96_l_{_safe_name_key(nm)}_{d}')
            model.AddMaxEquality(early, ex or [model.NewConstant(0)])
            model.AddMaxEquality(late, lx or [model.NewConstant(0)])
            spv = sp if sp is not None else model.NewConstant(0)
            mo = model.NewBoolVar(f'v96_m_{_safe_name_key(nm)}_{d}')
            po = model.NewBoolVar(f'v96_p_{_safe_name_key(nm)}_{d}')
            for v, a, b_ in ((mo, early, late), (po, late, early)):
                model.Add(v <= a); model.Add(v <= 1 - b_); model.Add(v <= 1 - spv)
                model.Add(v >= a - b_ - spv)
            type_terms[nm]['mattine'].append(mo)
            type_terms[nm]['pomeriggi'].append(po)

            if sp is not None:
                type_terms[nm]['spezzati'].append(sp)
            if (nm, d, ds[0]) in x:
                type_terms[nm]['aperture'].append(x[(nm, d, ds[0])])
            cs = _v93_close_slot(ds, gran)
            if (nm, d, cs) in x:
                type_terms[nm]['chiusure'].append(x[(nm, d, cs)])
    # v97 (P1-2, D-325): massimo di chiusure / aperture / mattine / pomeriggi per persona nella settimana (Regole › Spezzati e
    # tipologie; valore della scheda persona se presente). 0 o vuoto = nessun limite. Turni fissati a mano compresi: il
    # limite non scende mai sotto quanto gia' deciso dal direttore. Obbligatoria = vincolo; Preferibile = penalita'.
    _ty_mode = _mode_v63('tipologie_settimana', 'soft')
    _ty_w = max(1, _to_int(rule_weights_v63.get('tipologie_settimana', 10), 10))
    v91_rules_used['tipologie_settimana'] = {'modalita': _ty_mode, 'limiti': {}}
    for e in active:
            nm = e['nome']
            _ty_mode_e = _v397_mode(e, cfg, 'tipologie_settimana', _ty_mode)
            if _ty_mode_e == 'off':
                continue
            _pt397 = _v397_pt(e, cfg)
            mc = manual_counts_v93.get(nm) or {}
            for k in ('chiusure', 'aperture', 'mattine', 'pomeriggi'):
                lim = e.get(f'max_{k}_sett')
                if lim in (None, ''):
                    lim = _pt397.get(f'max_{k}_sett', cfg.get(f'max_{k}_sett'))
                lim = _to_int(lim, 0)
                if lim <= 0 or not type_terms[nm][k]:
                    continue
                lim = max(lim, _to_int(mc.get(k), 0))
                v91_rules_used['tipologie_settimana']['limiti'].setdefault(nm, {})[k] = lim
                tot = sum(type_terms[nm][k])
                if _ty_mode_e == 'hard':
                    model.Add(tot <= lim)
                else:
                    ov = model.NewIntVar(0, 7, f'v97ty_{_safe_name_key(nm)}_{k}')
                    model.Add(ov >= tot - lim)
                    obj_t1.append(-_ty_w * ov)
    # Gruppi confrontabili della settimana: stesso tipo (fisso/flessibile), ore e giorni di contratto, giorni
    # pianificabili rimasti, disponibilita' weekend e chiavi. Scarto max-min oltre 1 penalizzato (1x), oltre 2 (3x).
    groups = defaultdict(list)
    for e in active:
        nm = e['nome']
        mw = (v91_rules_used.get('max_giorni_lavorabili') or {}).get(nm)
        if mw is None:
            continue
        mw = mw + len(preserved_work_days.get(nm, set()))  # i giorni gia' fissati a mano fanno parte della settimana
        if not mw:
            continue
        key_g = (bool(e.get('fisso')), round(float(e.get('fte', 0) or 0)), _contract_base_days(e), mw,
                 e.get('wk_disponibile') is not False, bool(e.get('chiavi_apertura')), bool(e.get('chiavi_chiusura')))
        groups[key_g].append(nm)
    eq_report['gruppi_confrontabili'] = [sorted(v) for v in groups.values() if len(v) > 1]
    if _w_ty:
        for gi, (key_g, names) in enumerate(groups.items()):
            if len(names) < 2:
                continue
            # v97 (09/12): i continuati intermedi NON entrano nel livello equita' del modello: con loro il livello non si
            # chiudeva nei tempi (test_equita96: spezzati non compensati). Restano misurati nell'indicatore della settimana.
            for k in ('mattine', 'pomeriggi', 'spezzati', 'aperture', 'chiusure'):
                w_k = _w_ty * (_m_sp if k == 'spezzati' else (_m_ch if k == 'chiusure' else 1))
                if not w_k:
                    continue
                cnts = [sum(type_terms[n][k]) if type_terms[n][k] else 0 for n in names]
                ub = 7
                mx = model.NewIntVar(0, ub, f'v96_mx_{gi}_{k}'); mn = model.NewIntVar(0, ub, f'v96_mn_{gi}_{k}')
                for c in cnts:
                    model.Add(mx >= c); model.Add(mn <= c)
                ex1 = model.NewIntVar(0, ub, f'v96_x1_{gi}_{k}'); ex2 = model.NewIntVar(0, ub, f'v96_x2_{gi}_{k}')
                model.Add(ex1 >= mx - mn - 1); model.Add(ex2 >= mx - mn - 2)
                obj_eq.append(-w_k * ex1); obj_eq.append(-2 * w_k * ex2)
    # Equita' annuale delle tipologie: criterio SECONDARIO (meta' peso), centrato, solo spezzati e chiusure
    # (gia' presenti nello storico di tutti gli anni) piu' mattine/pomeriggi/aperture quando lo storico li contiene.
    for k, w_k in (('spezzati', _w_sp * _m_sp), ('chiusure', _w_ch * _m_ch), ('mattine', _w_ty), ('pomeriggi', _w_ty), ('aperture', _w_ty)):
        if not w_k:
            continue
        coefs = {e['nome']: _v96_band(_eq_t[e['nome']][k]['s']) for e in active if type_terms[e['nome']][k]}
        if not coefs:
            continue
        mean_c = sum(coefs.values()) / len(coefs)
        for nm, c in coefs.items():
            kk = int(round((c - mean_c) * w_k / 2.0))
            if kk:
                obj_eq.append(-kk * sum(type_terms[nm][k]))
    for e in active:
        nm = e['nome']
        history_by_name[nm] = {k: _eq_t[nm][k]['anno']['lavorate'] for k in ('sabati', 'domeniche', 'chiusure', 'spezzati')}
        r = eq_report['persone'].setdefault(nm, {})
        for k in ('domeniche', 'sabati', 'spezzati', 'chiusure', 'mattine', 'pomeriggi', 'aperture', 'festivi'):
            a = _eq_t[nm][k]['anno']
            r[k] = {'lavorate': a['lavorate'], 'opportunita': a['opportunita'], 'atteso': a['atteso'],
                    'scostamento': _eq_t[nm][k]['scostamento_effettivo'], 'tolleranza': a['tolleranza']}
        r['consecutive'] = _eq_t[nm]['consecutive']
        r['settimane_storico_anno'] = _eq_stats[nm]['settimane_anno']

    # (c) riposi PREFERITI dal direttore (non vincolanti). v96 (D-145): al livello del fabbisogno con peso pari a circa
    # 3 quarti d'ora di obiettivo di presidio: rispettati salvo copertura realmente necessaria. Prima: livello qualita'
    # (quasi mai rispettati). Il riposo CONFERMATO («R») resta una riga bloccata (vincolo).
    _pref_w = max(1, _to_int(rule_weights_v63.get('preferenze_riposo', 0), 0)) if rule_weights_v63.get('preferenze_riposo') else \
        3 * (2 + 2 * priorities['copertura_picchi'])
    eq_report['peso_preferenza_riposo'] = _pref_w
    for _it in data.get('riposi_preferiti_v94') or []:
        _nm, _g = (_it or {}).get('nome'), str((_it or {}).get('giorno') or '').strip().upper()
        if (_nm, _g) in wd:
            obj_t2.append(-_pref_w * wd[(_nm, _g)])   # vera scelta con la copertura (fabbisogno)
            obj_eq.append(-_pref_w * wd[(_nm, _g)])   # e, a parita' di copertura, sempre rispettata se possibile
    v91_rules_used['equita_v96'] = eq_report

    v91_hier = _v91_hierarchical(cfg)
    v91_money_time = _v91_money_time(data, curve, hard_min, day_slots)
    v419_curva, v419_money = [], []  # D-419: persone utili all'obiettivo, in totale e nel Money Time
    # day-by-day fit. Le stelle "copertura picchi" e "giorni critici"
    # moltiplicano davvero il valore del target soft, senza toccare i minimi hard.
    day_target_totals = {
        d: sum(max(0.0, float(curve[d][sl]) - float(hard_min[d][sl])) for sl in slots)
        for d in DAYS
    }
    positive_day_totals = [v for v in day_target_totals.values() if v > 0]
    avg_day_target = (sum(positive_day_totals) / len(positive_day_totals)) if positive_day_totals else 0.0
    for d in DAYS:
        critical_ratio = 0.0 if avg_day_target <= 0 else max(0.0, (day_target_totals[d] - avg_day_target) / avg_day_target)
        critical_multiplier = 1 + int(round(critical_ratio * priorities['giorni_critici'] * 3))
        for sl in slots:
            target = int(round(curve[d][sl]))
            extra_target = max(0, target - hard_min[d][sl])
            max_extra = len(active) - hard_min[d][sl]
            if max_extra < 0:
                max_extra = 0
            extra_cov = model.NewIntVar(0, max_extra, f'extra_{d}_{sl}')
            model.Add(extra_cov == cover[(d, sl)] - hard_min[d][sl])

            if extra_target > 0:
                match = model.NewIntVar(0, extra_target, f'match_{d}_{sl}')
                model.AddMinEquality(match, [extra_cov, extra_target])
                v419_curva.append(match)
                if (d, sl) in v91_money_time:
                    v419_money.append(match)

                over_max = max(0, max_extra - extra_target)
                if over_max > 0:
                    over = model.NewIntVar(0, over_max, f'over_{d}_{sl}')
                    model.Add(over >= extra_cov - extra_target)
                else:
                    over = model.NewConstant(0)

                # Reward matching target, lightly penalize excess beyond target
                weight = (2 + 2 * priorities['copertura_picchi'] + extra_target) * critical_multiplier
                if v91_hier and (d, sl) in v91_money_time:
                    # v91: le fasce Money Time valgono di piu' (stessa stella «copertura picchi»).
                    weight += 2 * priorities['copertura_picchi'] * critical_multiplier
                obj_t2.append(weight * match)
                if over_max > 0:
                    obj_t2.append(-2 * over)
            else:
                # On flat slots, avoid overstaffing beyond hard minimum
                if max_extra > 0:
                    obj_t2.append(-1 * extra_cov)

    # v96 (D-106): distribuzione tra i giorni. Il termine per fascia premia la copertura dell'obiettivo fascia per fascia, ma
    # spostare un turno intero da un giorno debole a uno forte e' una mossa che la ricerca trova raramente in tempi brevi:
    # nel benchmark sintetico (curva Ravenna) il weekend restava al 30% delle ore contro il 39% degli obiettivi.
    # Si aggiunge, allo stesso livello 2, un premio per le ore-persona di ogni giorno fino all'obiettivo del giorno
    # (min(copertura del giorno, obiettivo del giorno)). Non tocca vincoli ne' minimi; peso 0 = comportamento v95.
    day_w = max(0, _to_int(cfg.get('peso_giorno_v100', 0), 0)) if v91_hier else 0
    if day_w:
        for d in DAYS:
            ds = sorted(day_slots.get(d, set()))
            day_target = sum(int(round(curve[d][sl])) for sl in ds)
            if not ds or day_target <= sum(int(hard_min[d][sl]) for sl in ds):
                continue
            day_match = model.NewIntVar(0, day_target, f'day_match_v100_{d}')
            model.Add(day_match <= sum(cover[(d, sl)] for sl in ds))
            obj_t2.append(day_w * (2 + 2 * priorities['copertura_picchi']) * day_match)
        v91_rules_used['peso_giorno_v100'] = day_w

    # Spezzati sui picchi: una stella pesa poco, cinque stelle premiano lo
    # spezzato solo nei giorni con reale differenza tra fascia alta e bassa.
    # v91 (gerarchico): la copertura dei picchi e' gia' fissata al livello 2, quindi un premio allo spezzato
    # aggiungerebbe solo spezzati che non coprono nulla in piu'. Ogni giornata spezzata ha invece un piccolo costo.
    obj_sp417 = []  # D-417: livello proprio per le giornate spezzate
    if v91_hier:
        # v97 (P2-5, D-344): prima 2, meno di una persona in piu' nel reparto (40): il motore preferiva lo spezzato lungo
        # pur di usare meno persone. Ora uno spezzato lungo costa piu' di una persona in piu': si usa solo se serve.
        split_cost = max(0, _to_int(cfg.get('peso_spezzato_v91', 50), 50))
        # Un giorno con un turno «preferito» spezzato (es. la settimana precedente riproposta) non paga il costo:
        # altrimenti il costo combatte la stabilita' dei turni chiesta dal direttore.
        _pref_split = set()
        for _src in ('turni_manual_preferred',):
            for _g, _rows in (data.get(_src) or {}).items():
                for _r in _rows or []:
                    _sg = _diag_segments_from_row(_r)
                    if len(_sg) > 1 and max(_sg[i + 1][0] - _sg[i][1] for i in range(len(_sg) - 1)) > pausa_breve_v97:
                        _pref_split.add((_r.get('nome'), str(_g).upper()))
        if split_cost:
            for (_n, _d), split_var in split_day_by_emp_day.items():
                if split_var is not None and (_n, _d) not in _pref_split:
                    obj_t3.append(-split_cost * split_var)
            # D-417: conta ogni spezzato vero (pausa oltre la pausa breve), non solo quelli con pausa da 2 ore in su: quelli
            # tra 1 e 2 ore non costavano niente e il motore ne metteva senza bisogno. Il turno con pausa breve pesa un quarto.
            for (_n, _d), (_vero, _due) in split_v417.items():
                if (_n, _d) not in _pref_split:
                    obj_sp417.append(-(3 * _vero + _due))
    for d in ([] if v91_hier else DAYS):
        active_curve = [float(curve[d][sl]) for sl in sorted(day_slots.get(d, set()))]
        peak_spread = max(0, int(round(max(active_curve) - min(active_curve)))) if active_curve else 0
        if peak_spread <= 0:
            continue
        reward = priorities['spezzati_picchi'] * peak_spread
        for e in active:
            split_var = split_day_by_emp_day.get((e['nome'], d))
            if split_var is not None:
                obj_t3.append(reward * split_var)

    # Soft reparto: compattezza / continuità del gruppo.
    # Obiettivo operativo: pochi cambi persona sul reparto, blocchi lunghi, priorità al gruppo nativo.
    for gdef in data.get('gruppi_presidio') or []:
        if not _group_compact_active(gdef):
            continue
        gname = (gdef.get('nome') or '').strip()
        if not gname:
            continue
        gname_u = gname.upper()
        min_block_min = _group_compact_int(gdef, 'min_blocco_reparto_min', 300, 0, 8 * 60)
        min_block_slots = max(0, int(math.ceil(min_block_min / gran))) if min_block_min else 0
        pref_people = _group_compact_int(gdef, 'max_persone_preferite_giorno', 2, 1, 20)
        toll_people = _group_compact_int(gdef, 'max_persone_tollerate_giorno', max(pref_people, 3), 1, 20)
        if toll_people < pref_people:
            toll_people = pref_people
        weight = _group_compact_int(gdef, 'peso_compattezza_reparto', 4, 1, 20)
        # v91 (T-50): peso «fallback reparto» della pagina Regole (predefinito 5 -> 6 come prima): costo di ogni quarto
        # d'ora in un reparto diverso da quello abituale; il reparto del gruppo, se impostato, prevale.
        _fb_default = int(round(6 * max(0, _to_int(rule_weights_v63.get('fallback_reparto', 5), 5)) / 5.0))
        # Il programma esporta sempre 6 per ogni reparto (valore predefinito, non modificabile a video): in quel caso
        # vale il peso generale; un valore diverso impostato sul reparto prevale.
        _fb_group = _group_compact_int(gdef, 'peso_fallback_reparto', _fb_default, 0, 30)
        fallback_weight = (_fb_default if _fb_group == 6 else _fb_group) * priorities['reparto_nativo']
        v91_rules_used.setdefault('fallback_reparto_peso_slot', {})[gname_u] = fallback_weight
        prefer_native = gdef.get('preferisci_gruppo_nativo', True) is not False
        eligible_all = [e for e in counting if _eligible_for_group(e, gdef)]
        native_all = [e for e in eligible_all if _employee_is_native_for_group(e, gname_u)]
        has_native_pool = len(native_all) > 0
        for d in DAYS:
            req_slots = _group_required_slots(gdef, d, slots, day_slots, open_ranges)
            if presidio_target_rep_mode_v63 != 'off' and isinstance(gdef.get('fasce_v95'), dict):
                req_slots = [sl for sl in sorted(day_slots.get(d, set())) if _group_target_for_slot(gdef, d, sl, open_ranges) > 0]
            elif presidio_target_rep_mode_v63 != 'off' and _to_int(gdef.get('target', 0), 0) > 0:
                req_slots = sorted(day_slots.get(d, set()))
            if not req_slots or not eligible_all:
                continue
            workers = []
            for emp in eligible_all:
                name = emp['nome']
                yslots = [group_assign[(name, d, sl, gname_u)] for sl in req_slots if (name, d, sl, gname_u) in group_assign]
                if not yslots:
                    continue
                emp_slots_expr = sum(yslots)
                works_g = model.NewBoolVar(f'gwork_{_safe_name_key(gname_u)}_{_safe_name_key(name)}_{d}')
                model.Add(emp_slots_expr <= len(req_slots) * works_g)
                model.Add(emp_slots_expr >= works_g)
                workers.append(works_g)

                native = _employee_is_native_for_group(emp, gname_u)
                if prefer_native and (not native) and has_native_pool:
                    if fallback_rep_mode_v63 == 'hard':
                        model.Add(emp_slots_expr == 0)
                    elif fallback_rep_mode_v63 == 'soft' and fallback_weight > 0:
                        # Fallback abilitati sì, ma costosi: usali solo se servono.
                        # Ora la penalità pesa sugli slot davvero assegnati al reparto, non su tutto il turno.
                        obj_t3.append(-fallback_weight * emp_slots_expr)

                if min_block_slots > 0:
                    short = model.NewIntVar(0, min_block_slots, f'gshort_{_safe_name_key(gname_u)}_{_safe_name_key(name)}_{d}')
                    model.Add(short >= min_block_slots * works_g - emp_slots_expr)
                    model.Add(short >= 0)
                    obj_t3.append(-(weight * 2) * short)

            # v97 (P2-7, D-345): compattezza calibrata. Il massimo di persone preferito non puo' essere sotto quelle
            # necessarie per coprire le ore richieste del reparto con turni di al massimo max_ore_giorno (es. Cassa 22 h
            # con max 8 h a testa -> almeno 3 persone, non 2): sotto quel numero il motore spezzava i turni o
            # lasciava scoperto pur di rispettare una preferenza impossibile.
            pref_d, toll_d = pref_people, toll_people
            try:
                req_ps = sum((_group_target_for_slot(gdef, d, sl, open_ranges) if presidio_target_rep_mode_v63 != 'off'
                              else _group_min_for_slot(gdef, d, sl, open_ranges)) for sl in req_slots)
            except Exception:
                req_ps = len(req_slots) * max(1, _to_int(gdef.get('target', gdef.get('min', 1)), 1))
            need_d = int(math.ceil(req_ps / float(max(1, max_turno_slots)))) if req_ps else 0
            if need_d > pref_d:
                pref_d = need_d
                toll_d = max(toll_d, need_d + (toll_people - pref_people))
                v91_rules_used.setdefault('compattezza_calibrata_v97', {}).setdefault(gname_u, {})[d] = {
                    'persone_preferite_impostate': pref_people, 'persone_necessarie': need_d,
                    'ore_richieste': round(req_ps * gran / 60.0, 2), 'ore_max_persona': round(max_turno_slots * gran / 60.0, 2)}
            if workers:
                people_count = sum(workers)
                extra_pref = model.NewIntVar(0, len(workers), f'gextra_pref_{gname_u}_{d}')
                model.Add(extra_pref >= people_count - pref_d)
                model.Add(extra_pref >= 0)
                obj_t3.append(-(weight * 10) * extra_pref)
                if toll_d > 0:
                    extra_toll = model.NewIntVar(0, len(workers), f'gextra_toll_{gname_u}_{d}')
                    model.Add(extra_toll >= people_count - toll_d)
                    model.Add(extra_toll >= 0)
                    obj_t3.append(-(weight * 25) * extra_toll)

    # v91 — continuita' nel reparto: ogni ingresso in un reparto (inizio di un blocco) costa, cosi' una
    # persona resta nello stesso reparto per blocchi lunghi invece di cambiarlo ogni quarto d'ora.
    if _v91_hierarchical(cfg):
        cont_w = max(0, _to_int(cfg.get('peso_continuita_reparto_v91', 6), 6))
        if cont_w:
            blocks = defaultdict(dict)
            for (name, d, sl, gname_u), v in group_assign.items():
                blocks[(name, d, gname_u)][sl] = v
            for (name, d, gname_u), per_slot in blocks.items():
                for sl in sorted(per_slot):
                    prev = per_slot.get(sl - gran)
                    if prev is None:
                        obj_t3.append(-cont_w * per_slot[sl])
                    else:
                        st = model.NewBoolVar(f'gstart_{_safe_name_key(name)}_{d}_{sl}_{_safe_name_key(gname_u)}')
                        model.Add(st >= per_slot[sl] - prev)
                        obj_t3.append(-cont_w * st)

    # Penalties for fragmented days and too many workdays (especially part-time)
    for e in active:
        name = e['nome']
        if not e.get('fisso'):
            for d in DAYS:
                starts = starts_by_day.get((name, d), [])
                if starts:
                    transition_terms.extend(starts[1:])  # second segment start is a penalty
        # Penalizza solo i giorni lavorati in eccesso rispetto al minimo necessario effettivo
        eff_slots = model.NewIntVar(0, len(DAYS) * len(slots), f'eff_slots_{name}')
        model.Add(eff_slots == sum(x[(name, d, sl)] for d in DAYS for sl in slots))
        worked_days = model.NewIntVar(0, 7, f'worked_days_{name}')
        model.Add(worked_days == sum(wd[(name, d)] for d in DAYS))
        min_days_needed = model.NewIntVar(0, 7, f'min_days_needed_{name}')
        day_capacity_for_objective = max_turno_slots if max_ore_giorno_mode_v63 == 'hard' else max(
            [len(day_slots.get(d, set())) for d in DAYS] or [max_turno_slots]
        )
        model.AddDivisionEquality(min_days_needed, eff_slots + day_capacity_for_objective - 1, day_capacity_for_objective)
        extra_days = model.NewIntVar(0, 7, f'extra_days_{name}')
        model.Add(extra_days >= worked_days - min_days_needed)
        model.Add(extra_days >= 0)
        obj_t3.append(-3 * extra_days)

    if transition_terms:
        obj_t3.append(-3 * sum(transition_terms))

    # Soluzione B — straordinario equo come scenario opzionale/comparativo.
    # A resta sempre il riferimento hard. B può usare ore extra solo entro il limite configurato.
    # Penalità configurabile: abbastanza forte da evitare ore inutili, ma non così alta da impedire
    # miglioramenti reali della curva presidio quando A è già fattibile ma sottodimensionata sui target.
    if allow_overtime and overtime_vars:
        ot_list = list(overtime_vars.values())
        max_total_ot = max(0, overtime_slots_allowed * len(ot_list))
        total_ot = model.NewIntVar(0, max_total_ot, 'total_overtime_slots')
        model.Add(total_ot == sum(ot_list))
        max_ot = model.NewIntVar(0, overtime_slots_allowed, 'max_overtime_slots')
        model.AddMaxEquality(max_ot, ot_list)
        ot_penalty = int(cfg.get('straordinario_b_penalty_slot', 8) or 8)
        max_ot_penalty = int(cfg.get('straordinario_b_penalty_max', 20) or 20) * priorities['straordinari_equi']
        ot_penalty = max(0, min(1000, ot_penalty))
        max_ot_penalty = max(0, min(1000, max_ot_penalty))
        obj_t2.append(-ot_penalty * total_ot)
        obj_t3.append(-max_ot_penalty * max_ot)

    # v91: punto di partenza (stessa settimana gia' pianificata o soluzione A per la B).
    _hinted = _v91_add_warm_start(model, data, x, slots)
    # Esperimento B (spento): partenza dalla curva solo se non c'e' gia' un punto di partenza.
    if not _hinted and bool(cfg.get('sperimentale_partenza_curva', False)):
        try:
            _hinted = _v99_curve_hints(model, data, x, slots, hard_min, curve, active, cfg, gran)
            v91_rules_used['partenza_curva_slot'] = _hinted
        except Exception as _exc:
            v91_rules_used['partenza_curva_errore'] = str(_exc)[:200]
    # Esperimento A (spento): ultimo livello = conservare i turni pubblicati, solo tra soluzioni gia' equivalenti per
    # obblighi, fabbisogno, equita' e qualita' (non scavalca nessuna priorita' approvata). Variante R1b (spenta, solo per
    # misurare): stesso livello subito dopo gli obblighi, come StaffScheduler (MIT) — cambierebbe le priorita' approvate,
    # quindi serve la decisione di Marco prima di qualsiasi uso.
    obj_t5 = []
    _stab_prima = bool(cfg.get('sperimentale_stabilita_prima_del_fabbisogno', False))
    if (bool(cfg.get('sperimentale_stabilita_livello', False)) or _stab_prima) and stabilita_mode_v63 != 'off':
        _pub = (_v99_preferred_rows_by_source(data, slots, frozen_days).get('pubblicata') or {})
        _pub_names = {n for (n, _d) in _pub}
        for e in active:
            n = e.get('nome')
            if n not in _pub_names:
                continue
            for d in DAYS:
                keep = _pub.get((n, d), set())
                for sl in slots:
                    v = x.get((n, d, sl))
                    if v is None or not hasattr(v, 'Index'):
                        continue
                    obj_t5.append(v if sl in keep else -v)
        v91_rules_used['stabilita_livello_termini'] = len(obj_t5)

    _limit_key = 'tempo_max_b_s' if allow_overtime else 'tempo_max_a_s'
    _limit_default = 180 if allow_overtime else 900
    _time_limit_s = float(max(5.0, float(cfg.get(_limit_key, _limit_default) or _limit_default)))
    try:
        _V96.set_context(solution_label, cover, hard_min, curve, v91_money_time, slots, day_slots, gran, _time_limit_s)
    except Exception:
        pass  # il monitoraggio non deve mai impedire il calcolo
    _vic417 = defaultdict(list)
    for (_n, _d, _sl), _v in x.items():
        if hasattr(_v, 'Index') and not _v91_is_const_zero(model, _v):
            _vic417[('g', _d)].append(_v.Index())
            _vic417[('p', _n)].append(_v.Index())
    _giorni418 = _v418_giornate(model, data, x, slots) if _hinted and _time_limit_s >= 120 else {}
    _ripresa418 = None
    if sum(1 for v in _giorni418.values() if v) >= 5:
        def _ripresa418(limite):
            return _v418_ripresa(model, obj_t1, x, slots, _giorni418, cfg, min(420.0, limite * 0.3))
    solver, status_name, lex_report = _v91_lex_solve(
        model, ([(1, obj_t1), (6, obj_ev408), (5, obj_t5), (2, obj_t2), (4, obj_eq), (7, obj_sp417), (3, obj_t3)] if _stab_prima else
                [(1, obj_t1), (6, obj_ev408), (2, obj_t2), (4, obj_eq), (7, obj_sp417), (3, obj_t3), (5, obj_t5)]), cfg, _time_limit_s,
        first_cap_s=cfg.get('_v91_first_tier_cap_s'), vicinati=_vic417, ripresa=_ripresa418,
        conserva=[sum(v) for v in (v419_curva, v419_money) if v],
        coperture={d: [(cover[(d, sl)], max(int(round(curve[d][sl])), int(hard_min[d][sl]))) for sl in sorted(day_slots.get(d, set()))
                       if hasattr(cover[(d, sl)], 'Index')] for d in DAYS},
        minimi=[(cover[(d, sl)], hard_min[d][sl]) for d in DAYS for sl in sorted(day_slots.get(d, set())) if hard_min[d][sl] > 0])
    lex_report['regole_applicate'] = v91_rules_used
    lex_report['turni_fissati_conteggi_v93'] = manual_counts_v93
    lex_report['punto_di_partenza_slot'] = _hinted

    if status_name not in ('OPTIMAL', 'FEASIBLE'):
        return {
            'status': status_name,
            'reason': 'SOLVER_NO_SOLUTION',
            'precheck_issues': pre_issues,
            'gran': gran,
            'slots': slots,
            'hard_min': hard_min,
            'curve': curve,
            'solution': None,
            'runtime_s': lex_report.get('tempo_s', 0.0),
            'time_limit_s': _time_limit_s,
            'allow_overtime': bool(allow_overtime),
            'mode_label': solution_label,
            'overtime_max_h': overtime_max_h,
            'ottimizzazione': lex_report,
        }

    solution = {'active': {}, 'excluded': [e['nome'] for e in excluded], 'group_assignments': {}, 'fixed_template': {}, 'fixed_template_week': {}}
    for e in active:
        name = e['nome']
        solution['active'][name] = {}
        solution['group_assignments'][name] = {d: defaultdict(list) for d in DAYS}
        if e.get('fisso'):
            solution['fixed_template'][name] = {}
            chosen_week = ''
            for _letter, _var in (fixed_week_template.get(name) or {}).items():
                try:
                    if solver.Value(_var) == 1:
                        chosen_week = _letter
                        break
                except Exception:
                    pass
            solution['fixed_template_week'][name] = chosen_week
        for d in DAYS:
            worked_slots = [sl for sl in slots if solver.Value(x[(name, d, sl)]) == 1]
            solution['active'][name][d] = worked_slots
            if e.get('fisso'):
                chosen = 'REST'
                for b, opt in pick.get((name, d), []):
                    try:
                        if solver.Value(b) == 1:
                            chosen = str(opt.get('label', 'REST')).upper()
                            break
                    except Exception:
                        pass
                solution['fixed_template'][name][d] = chosen
    for (name, d, sl, gname_u), v in group_assign.items():
        try:
            if solver.Value(v) == 1:
                solution['group_assignments'].setdefault(name, {}).setdefault(d, defaultdict(list))[gname_u].append(sl)
        except Exception:
            pass
    if peso_v396:
        moved = _v396_redistribute(solution, data, counting, peso_v396, blocked_days, frozen_days, gran)
        v91_rules_used['peso_reparti_v396_spostate_fasce'] = moved
    # v99.2 (D-424): massimo di cambi di reparto al giorno; senza il valore nel file resta tutto come prima.
    _cambi_max = ((cfg.get('rules_v61') or {}).get('limiti') or {}).get('max_cambi_reparto_giorno')
    _cambi_mode = _mode_v63('cambi_reparto', 'soft')
    if _cambi_max is not None and _cambi_mode != 'off':
        v91_rules_used['cambi_reparto_v424'] = _v424_fewer_changes(
            solution, data, counting, {'cambi': _cambi_mode, 'cassa': cassa_min_mode_v63, 'reparti': presidio_rep_mode_v63, 'target': presidio_target_rep_mode_v63},
            max(0, _to_int(_cambi_max, 1)), peso_v396, locked_group_cov, blocked_days, frozen_days, gran, curve,
            cash_limit=(lambda e: int(round(_v91_cash_cap_h(e, data) * 60 / gran)) or 10 ** 6) if cassa_max_mode_v63 != 'off' else None,
            native_only=fallback_rep_mode_v63 == 'hard', workers=max(1, min(2, _to_int(cfg.get('n_workers', 2), 2))))
    # Converte defaultdict in dict semplice per serializzazione JSON/diagnostica.
    for name, per_day in list(solution.get('group_assignments', {}).items()):
        for d, gm in list(per_day.items()):
            solution['group_assignments'][name][d] = {g: sorted(v) for g, v in dict(gm).items()}
    return {
        'status': status_name,
        'reason': None,
        'precheck_issues': pre_issues,
        'gran': gran,
        'slots': slots,
        'hard_min': hard_min,
        'slot_max': slot_max,
        'curve': curve,
        'solution': solution,
        'runtime_s': lex_report.get('tempo_s', 0.0),
        'time_limit_s': _time_limit_s,
        'objective_value': lex_report.get('valore_finale'),
        'ottimizzazione': lex_report,
        'allow_overtime': bool(allow_overtime),
        'mode_label': solution_label,
        'overtime_max_h': overtime_max_h,
        'overtime_slots': {n: int(solver.Value(v)) for n, v in overtime_vars.items()} if allow_overtime else {},
        'overtime_hours': {n: round(int(solver.Value(v)) * gran / 60.0, 2) for n, v in overtime_vars.items()} if allow_overtime else {},
        'total_overtime_hours': round(sum(int(solver.Value(v)) for v in overtime_vars.values()) * gran / 60.0, 2) if allow_overtime else 0.0,
    }

def _slots_to_segments(worked_slots, gran):
    if not worked_slots:
        return []
    segs = []
    start = worked_slots[0]
    prev = worked_slots[0]
    for sl in worked_slots[1:]:
        if sl == prev + gran:
            prev = sl
        else:
            segs.append([start, prev + gran])
            start = sl
            prev = sl
    segs.append([start, prev + gran])
    return segs[:2]

def _all_segments(worked_slots, gran):
    """Come _slots_to_segments ma senza limite a due parti (serve per le fasce di reparto)."""
    segs = []
    for sl in sorted(worked_slots or []):
        if segs and sl == segs[-1][1]:
            segs[-1][1] = sl + gran
        else:
            segs.append([sl, sl + gran])
    return segs


def _group_assignment_ranges(solve_result, name, d, gran):
    # v91 (BUG-014): le fasce di reparto non vanno troncate a due per reparto: un dipendente puo' tornare
    # in cassa piu' volte nella giornata e ogni fascia deve arrivare al programma.
    gm = (((solve_result.get('solution') or {}).get('group_assignments') or {}).get(name) or {}).get(d) or {}
    ranges = []
    for gruppo, sls in sorted(gm.items()):
        for a, b in _all_segments(sls, gran):
            ranges.append({'gruppo': gruppo, 'da': _fmt_time(a), 'a': _fmt_time(b)})
    return sorted(ranges, key=lambda r: (r['da'], r['gruppo']))

def _v100_split_activities(data, ranges):
    """v98.1 (EV-22): le fasce assegnate a un'attività (gruppo «ATT:…») diventano row['attivita'] con l'id del programma."""
    ids = {str(a.get('gruppo') or '').strip().upper(): a.get('id') for a in (data.get('attivita_v100') or [])}
    if not ids:
        return ranges, []
    rep, att = [], []
    for r in ranges:
        g = str(r.get('gruppo') or '').strip().upper()
        if g in ids:
            att.append({'id': ids[g], 'da': r['da'], 'a': r['a']})
        else:
            rep.append(r)
    return rep, att


def _v100_activity_slot(data, row, sl):
    """True se nella fascia la persona del turno bloccato è in un'attività che non conta nella vendita."""
    acts = row.get('attivita') or []
    if not acts:
        return False
    sale = {str(a.get('id')): bool(a.get('vendita')) for a in (data.get('attivita_v100') or [])}
    for a in acts:
        try:
            da, al = _parse_time(a.get('da')), _parse_time(a.get('a'))
        except Exception:
            continue
        if da is not None and al is not None and da <= sl < al and not sale.get(str(a.get('id')), False):
            return True
    return False


def _nota_reparto_da_ranges(emp, ranges):
    # v30: la pagina Note deve mostrare le fasce operative di reparto/cassa
    # anche quando il dipendente è già nativo di quel reparto.
    valid = [r for r in ranges if (r.get('gruppo') or '').strip().upper() and r.get('da') and r.get('a')]
    if not valid:
        return None
    return ' | '.join(f"{r['da']}-{r['a']} {str(r['gruppo']).strip().upper()}" for r in valid)

def _build_output_v20_base(data, solve_result):
    now = datetime.datetime.now().isoformat(timespec='seconds')
    gran = solve_result['gran']
    out = {
        'week_start': data['week_start'],
        'solver_status': solve_result['status'],
        'generated_at': now,
        'solver_time_limit_s': float(solve_result.get('time_limit_s', max(5.0, float(data['config'].get('tempo_max_a_s', 900) or 900)))),
        'solver_solution_mode': solve_result.get('mode_label', 'A'),
        'straordinario_sbloccato': bool(solve_result.get('allow_overtime', False)),
        'straordinario_totale_solver_h': round(float(solve_result.get('total_overtime_hours', 0.0) or 0.0), 2),
        'straordinario_per_dipendente_h': solve_result.get('overtime_hours', {}) or {},
        'solver_runtime_s': round(float(solve_result.get('runtime_s', 0.0)), 2),
        'ottimizzazione_v91': solve_result.get('ottimizzazione') or {},
        'turni': {d: [] for d in DAYS},
        'stats': {},
        'warnings': [],
        'policy': {
            'presidio_min_gen': 'hard_per_fascia_oraria',
            'curva_presidio': 'soft_proporzionale_fit_giornaliero',
            'presidio_min_rep': 'hard_se_configurato',
            'priorita_reparto_prima_curva': 'soft_lexicographic_quality',
            'cassa': 'hard_se_configurata',
            'chiavi': 'hard_apertura_chiusura_se_configurate',
            'indisponibilita': 'blocca_giorni_fasce_ma_non_aggiunge_ne_scala_ore',
            'malattia_ferie_permesso_input': 'scalano_solo_le_ore_esplicite_normalizzate; totale_assenze_non_supera_fte',
            'giorni_lavorati': 'freeze_giorni_passati_e_oggi; ricalcolo_solo_sul_residuo',
            'pausa_ccnl_30min_oltre_6h': 'hard_dinamico_gran_slot',
            'riposo_11h': 'hard',
            'giorni_chiusi_orari_giornalieri': 'hard',
            'giorni_chiusi_trattamento_ore': data.get('config', {}).get('chiusura_policy', 'riposo_flag_scala_ore'),
            'giorni_chiusi_matrice_dipendenti': 'supportata: default/riposo/scala per dipendente e giorno',
            'fit': 'ottimizzazione_per_giorno_e_fascia_non_solo_aggregata',
            'compattezza_reparto': 'soft_forte: pochi cambi persona, blocchi lunghi, priorita gruppo nativo, fallback penalizzato',
            'note_reparto_solver': 'output operativo: reparti_assegnati + nota_reparto con fasce orarie per ogni assegnazione reparto/cassa',
            'soluzione_b_straordinario': 'scenario opzionale/comparativo: A resta disponibile; B aggiunge solo ore extra positive distribuite equamente; nessun altro vincolo hard viene rilassato',
            'turni_manual_locked': 'hard: turno mantenuto esatto, ore scalate dal residuo, copertura sottratta al fabbisogno',
            'turni_manual_preferred': 'soft: il solver prova a mantenere gli slot indicati, ma può modificarli se serve per migliorare fattibilità/qualità',
            'turni_fissi_template_abc': 'dipendente fisso = scelta unica settimanale A/B/C; tutti i giorni lavorati usano lo stesso template scelto, REST resta disponibile per riposi/assenze',
        'no_spezzato_sotto_6h': 'se hard, un turno fino a 6h totali deve essere continuo: nessuna pausa e nessuno spezzato',
            'diagnostica_blocchi': 'v33: failure_analysis spiega cause probabili, dipendenti critici, turni bloccati incoerenti ed esempi di correzione'
        },
        'diagnostics': {
            'precheck_hard_min_issues': solve_result.get('precheck_issues', []),
            'summary': {
                'precheck_hard_min_issues': len(solve_result.get('precheck_issues', []))
            }
        }
    }

    if solve_result['solution'] is None:
        out['warnings'].append(f"Nessuna soluzione fattibile trovata: {solve_result['status']}")
        if not solve_result.get('allow_overtime'):
            out['warnings'].append('SOLUZIONE_B_DISPONIBILE: puoi rilanciare con straordinario equo autorizzato, se configurato.')
        return out

    if solve_result.get('allow_overtime') and float(solve_result.get('total_overtime_hours', 0.0) or 0.0) > 0:
        out['warnings'].append(
            'SOLUZIONE_B_STRAORDINARIO_EQUO: soluzione trovata usando ore extra autorizzate. Verificare straordinario_per_dipendente_h.'
        )

    active_sol = solve_result['solution']['active']
    hard_min = solve_result['hard_min']
    coverage = {d: {sl: 0 for sl in solve_result['slots']} for d in DAYS}
    curve_gap_by_day = {d: 0.0 for d in DAYS}

    # v96 (D-140): chi e' pianificato fuori presidio ha un orario ma non conta nella copertura commerciale
    _cg96 = {str(g.get('nome', '')).strip().upper() for g in (data.get('gruppi_presidio') or []) if not g.get('escludi')}
    if not _cg96:
        _cg96 = {str(e.get('gruppo_presidio', '')).strip().upper() for e in data.get('dipendenti', []) if str(e.get('gruppo_presidio', '')).strip()}
    _nc96 = {e.get('nome') for e in data.get('dipendenti', []) if _solver_excluded(e, _cg96)}
    for name, per_day in active_sol.items():
        if name in _nc96:
            continue
        for d, worked_slots in per_day.items():
            for sl in worked_slots:
                coverage[d][sl] += 1

    gap_count = 0
    for d in DAYS:
        for sl in solve_result['slots']:
            if coverage[d][sl] < hard_min[d][sl]:
                gap_count += 1
            curve_gap_by_day[d] += abs(coverage[d][sl] - float(solve_result['curve'][d][sl]))

    _ws, _td, _frozen = _week_context(data)
    abs_hours_map, _blocked_days, _blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, _frozen)
    for e in data['dipendenti']:
        name = e['nome']
        total_hours = 0.0
        worked_days = 0
        for d in DAYS:
            preserved = next((prow for prow in preserved_rows.get(d, []) if prow.get('nome') == name), None)
            if preserved is not None:
                mins_p = _row_minutes(preserved)
                row = {
                    'nome': name,
                    'e1': preserved.get('e1',''), 'u1': preserved.get('u1',''),
                    'e2': preserved.get('e2',''), 'u2': preserved.get('u2',''),
                    'e3': preserved.get('e3',''), 'u3': preserved.get('u3',''),
                    'e4': preserved.get('e4',''), 'u4': preserved.get('u4',''),
                    'manual_source': preserved.get('manual_source',''),
                    'ore': round(mins_p / 60.0, 2),
                    'tipo': 'turno' if (mins_p > 0 and not (preserved.get('causale') or '').strip()) else ('causale' if preserved.get('causale') else 'riposo'),
                    'gruppo': preserved.get('gruppo') or e.get('gruppo_presidio', ''),
                    'indennita_cassa': bool(e.get('indennita_cassa', False)),
                    'escluso_presidio': bool(e.get('escluso_presidio', False)),
                    'reparti_assegnati': copy.deepcopy(preserved.get('reparti_assegnati') or []),
                    **({'attivita': copy.deepcopy(preserved.get('attivita'))} if preserved.get('attivita') else {}),
                    'nota_reparto': preserved.get('nota_reparto'),
                    'causale': preserved.get('causale',''),
                    'turno': preserved.get('turno',''),
                    'template_turno': preserved.get('template_turno', preserved.get('turno',''))
                }
                out['turni'][d].append(row)
                if not preserved.get('causale') and mins_p > 0:
                    total_hours += mins_p / 60.0
                    worked_days += 1
                continue

            if name in active_sol:
                segs = _slots_to_segments(active_sol[name][d], gran)
                if segs:
                    worked_days += 1
                    mins = sum(b - a for a, b in segs)
                    total_hours += mins / 60.0
                    _ranges_rep = _group_assignment_ranges(solve_result, name, d, gran)
                    _ranges_rep, _att_v100 = _v100_split_activities(data, _ranges_rep)
                    row = {
                        'nome': name,
                        'e1': _fmt_time(segs[0][0]) if len(segs) >= 1 else '',
                        'u1': _fmt_time(segs[0][1]) if len(segs) >= 1 else '',
                        'e2': _fmt_time(segs[1][0]) if len(segs) >= 2 else '',
                        'u2': _fmt_time(segs[1][1]) if len(segs) >= 2 else '',
                        'ore': round(mins / 60.0, 2),
                        'tipo': 'turno',
                        'gruppo': e.get('gruppo_presidio', ''),
                        'indennita_cassa': bool(e.get('indennita_cassa', False)),
                        'escluso_presidio': bool(e.get('escluso_presidio', False)),
                        'reparti_assegnati': _ranges_rep,
                        **({'attivita': _att_v100} if _att_v100 else {}),
                        'nota_reparto': _nota_reparto_da_ranges(e, _ranges_rep),
                        'manual_source': '',
                        'turno': ((((solve_result.get('solution') or {}).get('fixed_template') or {}).get(name) or {}).get(d) if e.get('fisso') else ''),
                        'template_turno': ((((solve_result.get('solution') or {}).get('fixed_template') or {}).get(name) or {}).get(d) if e.get('fisso') else '')
                    }
                else:
                    row = {'nome': name, 'e1': '', 'u1': '', 'e2': '', 'u2': '', 'ore': 0, 'tipo': 'riposo', 'gruppo': e.get('gruppo_presidio', '')}
            else:
                row = {'nome': name, 'e1': '', 'u1': '', 'e2': '', 'u2': '', 'ore': 0, 'tipo': 'riposo', 'gruppo': e.get('gruppo_presidio', '')}
            out['turni'][d].append(row)

        _reason_map_out = _blocked_reason_map(e, _blocked_reasons)
        _base_days_out = _contract_base_days(e)
        _base_daily_out = float(e.get('fte', 0) or 0) / max(1, _base_days_out)
        _closure_adj_out = _closure_adjustment_for_employee(data, e, _frozen, _reason_map_out, _base_daily_out)
        _outside_hours_out, _outside_days_out = _outside_work_hours(e, _frozen)
        _absence_input_out = (
            _explicit_week_absence_hours(
                e,
                frozen_days=_frozen,
                closed_days={d for d in _closed_days(data) if d not in _frozen},
                reason_map=_reason_map_out,
                contract_hours=float(e.get('fte', 0) or 0),
            )[0]
            if isinstance(e.get('ore_assenza_per_giorno'), dict)
            else abs_hours_map.get(name, 0.0)
        )
        out['stats'][name] = {
            'fte': e['fte'],
            'ore_assenza_input': round(float(_absence_input_out or 0.0), 2),
            'ore_assegnate': round(total_hours, 2),
            'giorni_lavorati': worked_days,
            'ore_fatte_fino_a_oggi': round(float(worked_hours_frozen.get(name, 0.0)), 2),
            'ore_lavorate_fuori_pv': round(float(_outside_hours_out), 2),
            'ore_straordinario_solver': round(float((solve_result.get('overtime_hours') or {}).get(name, 0.0) or 0.0), 2),
            'giorni_lavorati_fuori_pv': sorted(_outside_days_out),
            'chiusura_giorni_riposo': _closure_adj_out['rest_days'],
            'chiusura_giorni_scalati': _closure_adj_out['scaled_days'],
            'ore_scalate_chiusura': round(float(_closure_adj_out['scaled_hours']), 2),
        }

    total_slots = sum(1 for d in DAYS for sl in solve_result['slots'] if solve_result['hard_min'][d][sl] > 0 or solve_result['curve'][d][sl] > 0) or (len(DAYS) * len(solve_result['slots']))
    out['stats']['_copertura'] = {
        'pct_ok': round(100.0 * (total_slots - gap_count) / total_slots, 1),
        'gap_critici': gap_count,
        'slot_totali': total_slots
    }
    out['stats']['_fit_giornaliero'] = {d: round(curve_gap_by_day[d], 2) for d in DAYS}
    return out

def _run_scheduler_core(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    cfg = data.get('config', {}) or {}
    if overtime_max_h is None:
        overtime_max_h = cfg.get('straordinario_b_max_h', cfg.get('max_straordinario_b_h', 2))
    result = _solve(
        data,
        allow_overtime=bool(allow_overtime),
        overtime_max_h=float(overtime_max_h or 0),
        solution_label=solution_label
    )
    return _build_output(data, result)

def run_scheduler_con_fallback_straordinario(data, ask=True):
    """Compatibilità legacy.
    Esegue A hard. Se A non è fattibile, può proporre B con straordinario equo.
    Se A è fattibile, restituisce A e segnala che B è generabile come scenario separato.
    Il notebook v26 gestisce invece A e B come file distinti.
    """
    cfg = data.get('config', {}) or {}
    out_a = run_scheduler(data, allow_overtime=False, solution_label='A_HARD')
    if out_a.get('solver_status') in ('OPTIMAL', 'FEASIBLE'):
        if cfg.get('straordinario_b_attivo', True):
            out_a.setdefault('warnings', []).append(
                'SOLUZIONE_B_COMPARATIVA_DISPONIBILE: A resta valida; puoi generare anche B con straordinario equo come scenario separato.'
            )
        return out_a

    enabled = cfg.get('straordinario_b_attivo', True)
    if not enabled:
        out_a.setdefault('warnings', []).append('Soluzione B straordinario non attiva nelle impostazioni HTML.')
        return out_a

    max_h = float(cfg.get('straordinario_b_max_h', cfg.get('max_straordinario_b_h', 2)) or 0)
    if max_h <= 0:
        out_a.setdefault('warnings', []).append('Soluzione B non eseguita: limite straordinario per dipendente = 0h.')
        return out_a

    proceed = True
    if ask and cfg.get('straordinario_b_chiedi', True):
        try:
            ans = input(
                f"Soluzione A non trovata ({out_a.get('solver_status')}). "
                f"Vuoi provare la Soluzione B con straordinario equo fino a {max_h}h per dipendente? [s/N] "
            ).strip().lower()
            proceed = ans in ('s','si','sì','y','yes')
        except Exception:
            proceed = False
    if not proceed:
        out_a.setdefault('warnings', []).append('Soluzione B non eseguita: straordinario non autorizzato.')
        return out_a

    out_b = run_scheduler(data, allow_overtime=True, overtime_max_h=max_h, solution_label='B_STRAORDINARIO_EQUO')
    out_b['fallimento_soluzione_A'] = {
        'solver_status': out_a.get('solver_status'),
        'warnings': out_a.get('warnings', []),
        'diagnostics_summary': (out_a.get('diagnostics') or {}).get('summary', {})
    }
    if out_b.get('solver_status') in ('OPTIMAL', 'FEASIBLE'):
        out_b.setdefault('warnings', []).insert(
            0,
            f"Soluzione A non fattibile. Applicata soluzione B con straordinario equo max {max_h}h/dipendente."
        )
    else:
        out_b.setdefault('warnings', []).insert(
            0,
            f"Anche la soluzione B con straordinario max {max_h}h/dipendente non ha trovato soluzione."
        )
    return out_b

def build_confronto_soluzioni(out_a, out_b):
    """Riepilogo sintetico A/B per il notebook Colab."""
    def _cop(out):
        return ((out.get('stats') or {}).get('_copertura') or {})
    def _fit(out):
        return ((out.get('stats') or {}).get('_fit_giornaliero') or {})
    return {
        'A': {
            'solver_status': out_a.get('solver_status'),
            'solver_solution_mode': out_a.get('solver_solution_mode'),
            'runtime_s': out_a.get('solver_runtime_s'),
            'copertura': _cop(out_a),
            'fit_giornaliero': _fit(out_a),
            'straordinario_totale_h': out_a.get('straordinario_totale_solver_h', 0),
            'warnings': out_a.get('warnings', []),
        },
        'B': None if out_b is None else {
            'solver_status': out_b.get('solver_status'),
            'solver_solution_mode': out_b.get('solver_solution_mode'),
            'runtime_s': out_b.get('solver_runtime_s'),
            'copertura': _cop(out_b),
            'fit_giornaliero': _fit(out_b),
            'straordinario_totale_h': out_b.get('straordinario_totale_solver_h', 0),
            'straordinario_per_dipendente_h': out_b.get('straordinario_per_dipendente_h', {}),
            'warnings': out_b.get('warnings', []),
        }
    }

def _generate_pdf_report_legacy(result, output_path):
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    from reportlab.lib.units import cm

    c = canvas.Canvas(output_path, pagesize=A4)
    width, height = A4
    y = height - 2*cm

    def line(txt, dy=0.55*cm, font='Helvetica', size=10):
        nonlocal y
        c.setFont(font, size)
        c.drawString(2*cm, y, txt)
        y -= dy
        if y < 2*cm:
            c.showPage()
            y = height - 2*cm

    line(f"Presidio Scheduler - Report soluzione settimana {result['week_start']}", font='Helvetica-Bold', size=13)
    line(f"Stato solver {result['solver_status']}   Runtime (s) {result.get('solver_runtime_s', 0)}   Limite tempo (s) {result.get('solver_time_limit_s', 0)}")
    line("Presidio min/max gen hard(per fascia)   Curva presidio soft/proporzionale con fit giornaliero   Max 8h hard   Pausa CCNL 30' >6h hard   Freeze <= oggi")
    if result.get('warnings'):
        line("Warning / note solver", font='Helvetica-Bold')
        for w in result['warnings']:
            line(f"- {w}")
    diag = result.get('diagnostics', {})
    summ = diag.get('summary', {})
    line("Diagnostica", font='Helvetica-Bold')
    line(f"Issue precheck hard min {summ.get('precheck_hard_min_issues', 0)}")
    cov = result.get('stats', {}).get('_copertura')
    if cov:
        line("Sintesi copertura", font='Helvetica-Bold')
        line(f"Pct ok {cov['pct_ok']}   Gap critici {cov['gap_critici']}   Slot totali {cov['slot_totali']}")
    fit = result.get('stats', {}).get('_fit_giornaliero', {})
    if fit:
        line("Fit giornaliero (scostamento assoluto vs curva)", font='Helvetica-Bold')
        for d in DAYS:
            line(f"{d}: {fit.get(d, 0)}")
    c.save()


# ─────────────────────────────────────────────────────────────────────────────
# v21 ENHANCED DIAGNOSTICS + REPORT
# Questo blocco conserva il solver v20 e aggiunge diagnostica operativa:
# - precheck più leggibile
# - audit post-soluzione per copertura, reparti, cassa, chiavi, dipendenti
# - report PDF esteso
# ─────────────────────────────────────────────────────────────────────────────


def _diag_round(x, nd=2):
    try:
        return round(float(x), nd)
    except Exception:
        return x

def _diag_employee_exclusion_reason(e, countable_groups=None):
    """Motivo per cui la persona NON riceve un orario dal motore ('' = pianificata). v96 (D-140): l'esclusione dal
    presidio non e' piu' un motivo di non pianificazione (vedi _v96_presidio_note)."""
    grp = (e.get('gruppo_presidio') or '').strip().upper()
    if e.get('in_ferie_settimana'):
        return 'FERIE_SETTIMANA'
    pian = str(e.get('pianificazione') or '').strip().lower()
    if pian == 'manuale':
        return 'PIANIFICATO_A_MANO'
    if pian in ('non_disponibile', 'non_pianificare'):
        return 'NON_DISPONIBILE'
    if e.get('escluso_pianificazione'):
        return 'ESCLUSO_PIANIFICAZIONE'
    if grp == 'REGIA':
        return 'REGIA_NON_SOLVER'
    return ''


def _v96_presidio_note(e, countable_groups=None):
    """Persona pianificata che NON conta nella copertura commerciale: motivo, altrimenti ''."""
    countable_groups = countable_groups or set()
    grp = (e.get('gruppo_presidio') or '').strip().upper()
    if e.get('escluso_presidio'):
        return 'FUORI_PRESIDIO'
    if grp and countable_groups and grp not in countable_groups:
        return 'REPARTO_FUORI_PRESIDIO'
    return ''

def _diag_segments_from_row(row):
    segs = []
    for a,b in [('e1','u1'),('e2','u2'),('e3','u3'),('e4','u4')]:
        if row.get(a) and row.get(b):
            try:
                s = _parse_time(row.get(a)); e = _parse_time(row.get(b))
                if s is not None and e is not None and e > s:
                    segs.append((s,e))
            except Exception:
                pass
    return sorted(segs)

def _diag_row_covers(row, minute):
    for s,e in _diag_segments_from_row(row):
        if s <= minute < e:
            return True
    return False

def _diag_output_rows_by_name_day(output):
    rows = {}
    for d, arr in (output.get('turni') or {}).items():
        for row in arr or []:
            n = row.get('nome')
            if n:
                rows[(n,d)] = row
    return rows

def _diag_countable_employee_map(data):
    groups = data.get('gruppi_presidio') or []
    countable_groups = {(g.get('nome') or '').strip().upper() for g in groups if not g.get('escludi') and (g.get('nome') or '').strip()}
    if not countable_groups:
        countable_groups = {(e.get('gruppo_presidio') or '').strip().upper() for e in data.get('dipendenti', []) if (e.get('gruppo_presidio') or '').strip().upper() not in ('','REGIA')}
    return countable_groups

def _diag_employee_theoretical(data, e, frozen_days=None):
    frozen_days = frozen_days or set()
    abs_hours_map, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, frozen_days)
    name = e.get('nome')
    contract_hours = float(e.get('fte', 0) or 0)
    base_days = _contract_base_days(e)
    rest_budget = _contract_rest_budget(e, base_days)
    base_daily_hours = contract_hours / max(1, base_days)
    reason_map = _blocked_reason_map(e, blocked_reasons)
    closed_future = {d for d in _closed_days(data) if d not in frozen_days}
    PLANNED_ABS = {'FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA'}
    SICKLIKE_ABS = {'MALATTIA'}  # v57: INDISPONIBILITA' blocca giorni/fasce ma NON scala FTE
    future_blocked = {d for d in DAYS if d not in frozen_days and d in reason_map and d not in closed_future}
    planned_count = sum(1 for d in future_blocked if reason_map.get(d) in PLANNED_ABS)
    sicklike_count = sum(1 for d in future_blocked if reason_map.get(d) in SICKLIKE_ABS)
    planned_abs_days = min(base_days, planned_count)
    remaining_base_days = max(0, base_days - planned_abs_days)
    sicklike_abs_days = min(remaining_base_days, sicklike_count)
    closure_adj = _closure_adjustment_for_employee(data, e, frozen_days, reason_map, base_daily_hours)
    outside_hours, outside_days = _outside_work_hours(e, frozen_days)
    partial_absence_hours = sum(
        max(0.0, float(v or 0.0))
        for d, v in (e.get('ore_assenza_parziale') or {}).items()
        if d in DAYS and d not in frozen_days and d not in closed_future
    )
    explicit_absence_hours, explicit_absence_by_day = _explicit_week_absence_hours(
        e,
        frozen_days=frozen_days,
        closed_days=closed_future,
        reason_map=reason_map,
        contract_hours=contract_hours,
    )
    past_worked = float(worked_hours_frozen.get(name, 0.0))
    absence_hours_to_scale = (
        explicit_absence_hours
        if explicit_absence_hours is not None
        else (planned_abs_days + sicklike_abs_days) * base_daily_hours
    )
    effective_hours = max(
        0.0,
        contract_hours
        - past_worked
        - outside_hours
        - partial_absence_hours
        - absence_hours_to_scale
        - float(closure_adj.get('scaled_hours', 0.0))
    )
    return {
        'fte': _diag_round(contract_hours),
        'base_days': base_days,
        'base_daily_hours': _diag_round(base_daily_hours),
        'riposi_min': rest_budget,
        'past_worked_hours': _diag_round(past_worked),
        'outside_work_hours': _diag_round(outside_hours),
        'partial_absence_hours': _diag_round(partial_absence_hours),
        'explicit_absence_hours': _diag_round(absence_hours_to_scale),
        'explicit_absence_by_day': explicit_absence_by_day,
        'outside_work_days': sorted(outside_days),
        'planned_abs_days': planned_abs_days,
        'sicklike_block_days': sicklike_count,
        'sicklike_days_scalate': sicklike_abs_days,
        'closure_rest_days': closure_adj.get('rest_days', []),
        'closure_scaled_days': closure_adj.get('scaled_days', []),
        'closure_scaled_hours': _diag_round(closure_adj.get('scaled_hours', 0.0)),
        'effective_hours_target': _diag_round(effective_hours),
        'blocked_reasons': reason_map,
    }

def _diag_input_validation(data):
    issues = []
    cfg = data.get('config', {}) or {}
    if not data.get('week_start'):
        issues.append({'severity':'WARN','tipo':'WEEK_START_MANCANTE','messaggio':'Manca week_start: freeze giorni passati non affidabile.'})
    gran = _to_int(cfg.get('gran_slot', 15), 15)
    if gran not in (15,30):
        issues.append({'severity':'ERROR','tipo':'GRAN_SLOT_INVALIDO','messaggio':f'gran_slot={gran}; ammessi solo 15 o 30.'})
    if not data.get('dipendenti'):
        issues.append({'severity':'ERROR','tipo':'NESSUN_DIPENDENTE','messaggio':'Nessun dipendente nel JSON input.'})
    for d in DAYS:
        rng = _day_open_range(data, d)
        if (cfg.get('chiuso_gg') or {}).get(d):
            continue
        if not rng:
            issues.append({'severity':'ERROR','tipo':'ORARIO_GIORNO_INVALIDO','giorno':d,'messaggio':'Giorno non chiuso ma apertura/chiusura non valida.'})
    seen = set()
    for e in data.get('dipendenti', []) or []:
        n = (e.get('nome') or '').strip()
        if not n:
            issues.append({'severity':'ERROR','tipo':'DIPENDENTE_SENZA_NOME'})
            continue
        if n in seen:
            issues.append({'severity':'ERROR','tipo':'DIPENDENTE_DUPLICATO','dipendente':n})
        seen.add(n)
        if float(e.get('fte', 0) or 0) < 0:
            issues.append({'severity':'ERROR','tipo':'FTE_NEGATIVO','dipendente':n})
    return issues

def _diag_precheck_capacity(data, slots, hard_min, day_slots, open_ranges):
    # Precheck diagnostico puro: non deve leggere parametri della Soluzione B.
    # La gestione straordinario resta dentro _solve/run_scheduler.
    partial = _partial_unavailability(data, slots)
    _ws, _td, frozen_days = _week_context(data)
    abs_hours_map, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, frozen_days)
    countable_groups = _diag_countable_employee_map(data)
    # v92: coperture assegnate dal direttore (segmenti «forzata» nei turni bloccati) contano come persone presenti
    # nel reparto indicato, anche per chi e' fuori presidio o non abilitato (stessa regola del modello).
    _gdefs92 = _coverage_group_defs(data)
    forced_group = defaultdict(set)
    forced_curve = defaultdict(set)
    for _d92, _rows92 in (preserved_rows or {}).items():
        for _r92 in _rows92 or []:
            if (_r92.get('causale') or '').strip() or not _r92.get('nome'):
                continue
            for _sl92 in _row_slots(_r92, slots):
                _fg92 = _v92_forced_group(_r92, _sl92)
                if _fg92:
                    forced_group[(_fg92, _d92, _sl92)].add(_r92['nome'])
                    if _group_counts_curve(_gdefs92.get(_fg92, {})):
                        forced_curve[(_d92, _sl92)].add(_r92['nome'])
    # v94: chi ha un turno bloccato quel giorno (giorno «bloccato» per il controllo) e' comunque in negozio nelle fasce
    # del turno: conta tra gli idonei per presidio, reparti in cui e' abilitato e chiavi. Prima veniva escluso e il
    # controllo preliminare dichiarava «non copribile» un minimo coperto proprio dal turno scritto a mano (falso
    # INPUT_ERROR: nessun orario calcolato). Il controllo resta una condizione necessaria, mai piu' severa del modello.
    _emp94 = {e.get('nome'): e for e in data.get('dipendenti', []) or []}
    locked_present = defaultdict(set)
    for _d94, _rows94 in (preserved_rows or {}).items():
        for _r94 in _rows94 or []:
            _e94 = _emp94.get(_r94.get('nome'))
            if _e94 is None or (_r94.get('causale') or '').strip() or _solver_excluded(_e94, countable_groups):
                continue
            for _sl94 in _row_slots(_r94, slots):
                locked_present[(_d94, _sl94)].add(_r94['nome'])
    global_issues = []
    for d in DAYS:
        for sl in sorted(day_slots.get(d, [])):
            eligible = []
            for e in data.get('dipendenti', []) or []:
                if (_solver_excluded(e, countable_groups) or _v96_not_planned(e)):
                    continue
                if _day_blocked(e, d, blocked_days, frozen_days):
                    continue
                if sl in partial[e.get('nome')].get(d, set()):
                    continue
                eligible.append(e.get('nome'))
            eligible += sorted(forced_curve.get((d, sl), set()) - set(eligible))
            eligible += sorted(locked_present.get((d, sl), set()) - set(eligible))
            req = int(hard_min[d][sl])
            if len(eligible) < req:
                global_issues.append({'giorno':d,'ora':_fmt_time(sl),'richiesti':req,'eligibili':len(eligible),'deficit':req-len(eligible),'nomi_eligibili':eligible[:12]})
    group_issues = []
    for gdef in data.get('gruppi_presidio') or []:
        gname = (gdef.get('nome') or '').strip()
        if not gname or gdef.get('escludi'):
            continue
        solo_cassa = bool(gdef.get('solo_cassa')) or gname.strip().upper() == 'CASSA'
        for d in DAYS:
            for sl in sorted(day_slots.get(d, [])):
                req = _group_min_for_slot(gdef, d, sl, open_ranges)
                if req <= 0:
                    continue
                eligible = []
                for e in data.get('dipendenti', []) or []:
                    if (_solver_excluded(e, countable_groups) or _v96_not_planned(e)):
                        continue
                    if _day_blocked(e, d, blocked_days, frozen_days):
                        continue
                    if sl in partial[e.get('nome')].get(d, set()):
                        continue
                    if _eligible_for_group(e, gdef):
                        eligible.append(e.get('nome'))
                eligible += sorted(forced_group.get((gname.strip().upper(), d, sl), set()) - set(eligible))
                eligible += sorted(n94 for n94 in locked_present.get((d, sl), set()) - set(eligible) if _eligible_for_group(_emp94[n94], gdef))
                if len(eligible) < req:
                    group_issues.append({'gruppo':gname,'giorno':d,'ora':_fmt_time(sl),'richiesti':req,'eligibili':len(eligible),'deficit':req-len(eligible),'nomi_eligibili':eligible[:12]})
    key_issues = []
    cfg = data.get('config', {}) or {}
    # RC-01: secondo la modalità della regola (prima solo se qualcuno aveva un flag chiavi). off/soft = nessun deficit certo.
    _kmodes = ((cfg.get('rules_v61') or cfg.get('rules_v63') or {}).get('vincoli') or {})
    min_ap = _to_int(data.get('apertura_min_chiavi', cfg.get('apertura_min_chiavi', 1)), 1)
    min_ch = _to_int(data.get('chiusura_min_chiavi', cfg.get('chiusura_min_chiavi', 1)), 1)
    if str(_kmodes.get('chiavi_apertura', 'hard')).lower() != 'hard':
        min_ap = 0
    if str(_kmodes.get('chiavi_chiusura', 'hard')).lower() != 'hard':
        min_ch = 0
    if min_ap > 0 or min_ch > 0:
        for d in DAYS:
            ds = sorted(day_slots.get(d, []))
            if not ds:
                continue
            ap_ok = []
            ch_ok = []
            for e in data.get('dipendenti', []) or []:
                if (_solver_excluded(e, countable_groups) or _v96_not_planned(e)) or _day_blocked(e, d, blocked_days, frozen_days):
                    continue
                if e.get('chiavi_apertura') and ds[0] not in partial[e.get('nome')].get(d, set()):
                    ap_ok.append(e.get('nome'))
                if e.get('chiavi_chiusura') and ds[-1] not in partial[e.get('nome')].get(d, set()):
                    ch_ok.append(e.get('nome'))
            ap_ok += sorted(n94 for n94 in locked_present.get((d, ds[0]), set()) - set(ap_ok) if _emp94[n94].get('chiavi_apertura'))
            ch_ok += sorted(n94 for n94 in locked_present.get((d, ds[-1]), set()) - set(ch_ok) if _emp94[n94].get('chiavi_chiusura'))
            if len(ap_ok) < min_ap:
                key_issues.append({'tipo':'CHIAVI_APERTURA','giorno':d,'ora':_fmt_time(ds[0]),'richiesti':min_ap,'eligibili':len(ap_ok),'deficit':min_ap-len(ap_ok),'nomi_eligibili':ap_ok})
            if len(ch_ok) < min_ch:
                key_issues.append({'tipo':'CHIAVI_CHIUSURA','giorno':d,'ora':_fmt_time(ds[-1]),'richiesti':min_ch,'eligibili':len(ch_ok),'deficit':min_ch-len(ch_ok),'nomi_eligibili':ch_ok})
    return {
        'global_hard_min_deficits': global_issues,
        'group_hard_min_deficits': group_issues,
        'key_precheck_deficits': key_issues,
        'summary': {
            'global_hard_min_deficits': len(global_issues),
            'group_hard_min_deficits': len(group_issues),
            'key_precheck_deficits': len(key_issues),
        }
    }

def _coverage_group_defs(data):
    return {str(g.get('nome') or '').strip().upper(): g for g in data.get('gruppi_presidio') or []}


def _v92_forced_group(row, sl):
    """v92: reparto della «copertura assegnata dal direttore» (segmento reparti_assegnati con forzata=True) alla
    fascia, oppure ''. Conta nel presidio anche se la persona e' fuori presidio o non abilitata al reparto."""
    if (row or {}).get('causale'):
        return ''
    for segment in (row or {}).get('reparti_assegnati') or []:
        if isinstance(segment, dict) and segment.get('forzata') and segment.get('gruppo'):
            start, end = _parse_time(segment.get('da')), _parse_time(segment.get('a'))
            if start is not None and end is not None and start <= sl < end:
                return str(segment['gruppo']).strip().upper()
    return ''


def _assigned_group_for_slot(row, emp, sl):
    group = row.get('gruppo') or emp.get('gruppo_presidio') or ''
    for segment in row.get('reparti_assegnati') or []:
        if not isinstance(segment, dict):
            continue
        start, end = _parse_time(segment.get('da')), _parse_time(segment.get('a'))
        if start is not None and end is not None and start <= sl < end and segment.get('gruppo'):
            group = segment['gruppo']
            break
    return str(group).strip().upper()


def _diag_coverage_from_output(data, output, slots, hard_min, curve, day_slots, open_ranges):
    rows_by_day = output.get('turni') or {}
    gdefs = _coverage_group_defs(data)
    countable_groups = _diag_countable_employee_map(data)
    emp_by_name = {e.get('nome'): e for e in data.get('dipendenti', []) or []}
    by_slot = []
    day_summary = {d:{'slot_aperti':0,'hard_gap_slots':0,'target_gap_slots':0,'hard_gap_tot':0.0,'target_gap_tot':0.0,'over_target_tot':0.0,'actual_person_slots':0.0,'min_required_person_slots':0.0,'target_person_slots':0.0} for d in DAYS}
    for d in DAYS:
        for sl in sorted(day_slots.get(d, [])):
            actual = 0
            for row in rows_by_day.get(d, []) or []:
                emp = emp_by_name.get(row.get('nome'), {})
                fg = _v92_forced_group(row, sl) if _diag_row_covers(row, sl) else ''
                if fg:
                    actual += 1 if _group_counts_curve(gdefs.get(fg, {})) else 0
                    continue
                if _solver_excluded(emp, countable_groups):
                    continue
                group = _assigned_group_for_slot(row, emp, sl)
                if not row.get('causale') and _diag_row_covers(row, sl) and _group_counts_curve(gdefs.get(group, {})):
                    actual += 1
            req = int(hard_min[d][sl])
            tgt = float(curve[d][sl])
            gap_hard = max(0, req - actual)
            gap_tgt = max(0.0, tgt - actual)
            over_tgt = max(0.0, actual - tgt)
            rec = {'giorno':d,'ora':_fmt_time(sl),'actual':actual,'minimo':req,'target':_diag_round(tgt),'gap_hard':gap_hard,'gap_target':_diag_round(gap_tgt),'over_target':_diag_round(over_tgt)}
            by_slot.append(rec)
            ds = day_summary[d]
            ds['slot_aperti'] += 1
            ds['hard_gap_slots'] += 1 if gap_hard > 0 else 0
            ds['target_gap_slots'] += 1 if gap_tgt > 0 else 0
            ds['hard_gap_tot'] += gap_hard
            ds['target_gap_tot'] += gap_tgt
            ds['over_target_tot'] += over_tgt
            ds['actual_person_slots'] += actual
            ds['min_required_person_slots'] += req
            ds['target_person_slots'] += tgt
    for d, ds in day_summary.items():
        slots_open = max(1, ds['slot_aperti'])
        ds['hard_gap_tot'] = _diag_round(ds['hard_gap_tot'])
        ds['target_gap_tot'] = _diag_round(ds['target_gap_tot'])
        ds['over_target_tot'] = _diag_round(ds['over_target_tot'])
        ds['actual_media'] = _diag_round(ds['actual_person_slots']/slots_open)
        ds['target_media'] = _diag_round(ds['target_person_slots']/slots_open)
        ds['min_media'] = _diag_round(ds['min_required_person_slots']/slots_open)
    top_target_gaps = sorted([r for r in by_slot if r['gap_target'] > 0], key=lambda r:(-r['gap_target'], r['giorno'], r['ora']))[:40]
    hard_gap_slots = [r for r in by_slot if r['gap_hard'] > 0]
    return {'day_summary': day_summary, 'top_target_gaps': top_target_gaps, 'hard_gap_slots': hard_gap_slots, 'by_slot': by_slot}

def _diag_group_coverage_from_output(data, output, slots, day_slots, open_ranges):
    rows_by_day = output.get('turni') or {}
    emp_by_name = {e.get('nome'): e for e in data.get('dipendenti', []) or []}
    countable_groups = _diag_countable_employee_map(data)
    deficits = []
    summaries = {}
    zone = _z445_zone(data)
    for gdef in data.get('gruppi_presidio') or []:
        gname = (gdef.get('nome') or '').strip()
        if not gname or gdef.get('escludi'):
            continue
        solo_cassa = bool(gdef.get('solo_cassa')) or gname.upper() == 'CASSA'
        summ = {'slot_controllati':0,'deficit_slots':0,'deficit_tot':0,'actual_media':0.0,'required_media':0.0}
        for d in DAYS:
            for sl in sorted(day_slots.get(d, [])):
                req = _group_min_for_slot(gdef, d, sl, open_ranges)
                if req <= 0:
                    continue
                actual = 0
                for row in rows_by_day.get(d, []) or []:
                    emp = emp_by_name.get(row.get('nome'), {})
                    if not _diag_row_covers(row, sl):
                        continue
                    fg = _v92_forced_group(row, sl)
                    if fg:
                        actual += 1 if fg == gname.upper() else 0
                        continue
                    if _solver_excluded(emp, countable_groups):
                        continue
                    if not row.get('causale') and _assigned_group_for_slot(row, emp, sl) == gname.upper() and _eligible_for_group(emp, gdef):
                        actual += 1
                if actual < req and zone.attive:
                    # D-445: chi e' in una zona vicina e segue anche questa
                    for altro, quante in zone(gname.upper(), d, sl):
                        n445 = 0
                        for row in rows_by_day.get(d, []) or []:
                            emp = emp_by_name.get(row.get('nome'), {})
                            if n445 >= quante or not emp or row.get('causale') or not _diag_row_covers(row, sl):
                                continue
                            fg = _v92_forced_group(row, sl)
                            if (fg or _assigned_group_for_slot(row, emp, sl)) == altro and _eligible_for_group(emp, gdef) and (
                                    fg or not _solver_excluded(emp, countable_groups)):
                                n445 += 1
                        actual += n445
                deficit = max(0, req - actual)
                summ['slot_controllati'] += 1
                summ['actual_media'] += actual
                summ['required_media'] += req
                if deficit > 0:
                    summ['deficit_slots'] += 1
                    summ['deficit_tot'] += deficit
                    deficits.append({'gruppo':gname,'giorno':d,'ora':_fmt_time(sl),'richiesti':req,'actual':actual,'deficit':deficit})
        if summ['slot_controllati']:
            summ['actual_media'] = _diag_round(summ['actual_media']/summ['slot_controllati'])
            summ['required_media'] = _diag_round(summ['required_media']/summ['slot_controllati'])
        summaries[gname] = summ
    return {'summary_by_group': summaries, 'deficits': sorted(deficits, key=lambda r:(-r['deficit'], r['gruppo'], r['giorno'], r['ora']))}

def _diag_employee_audit(data, output, slots, day_slots, open_ranges):
    _ws, _td, frozen_days = _week_context(data)
    countable_groups = _diag_countable_employee_map(data)
    rows_by_name_day = _diag_output_rows_by_name_day(output)
    audits = []
    hard_violations = []
    for e in data.get('dipendenti', []) or []:
        name = e.get('nome')
        theory = _diag_employee_theoretical(data, e, frozen_days)
        exclusion = _diag_employee_exclusion_reason(e, countable_groups)
        assigned = 0.0
        worked_days = 0
        day_details = {}
        prev_day_end = None
        prev_day = None
        cfg_diag = data.get('config') or {}
        min_turno_diag = _to_int(cfg_diag.get('min_turno_min', 180), 180)
        min_part_diag = _to_int(cfg_diag.get('min_parte_spezzato_min', min_turno_diag), min_turno_diag)
        max_pause_diag = _to_int(cfg_diag.get('max_pausa_spezzato_min', 180), 180)
        pausa_diag = _effective_split_pause_min(cfg_diag)
        for d in DAYS:
            row = rows_by_name_day.get((name,d), {})
            segs = _diag_segments_from_row(row)
            mins = sum(b-a for a,b in segs)
            if mins > 0:
                assigned += mins/60.0
                worked_days += 1
            day_details[d] = {'ore':_diag_round(mins/60.0),'segs':[[_fmt_time(a),_fmt_time(b)] for a,b in segs]}
            rng = open_ranges.get(d)
            if segs and not rng:
                hard_violations.append({'tipo':'TURNO_SU_GIORNO_CHIUSO','dipendente':name,'giorno':d})
            if rng:
                _ex98 = _v98_act_extra_slots(data).get(d, set())
                _g98 = _to_int((data.get('config', {}) or {}).get('gran_slot', 15), 15) or 15
                for a,b in segs:
                    _out98 = [t for t in range(a, b, _g98) if t < rng[0] or t >= rng[1]]
                    if (a < rng[0] or b > rng[1]) and not (_out98 and all(t in _ex98 for t in _out98)):
                        hard_violations.append({'tipo':'FUORI_ORARIO_APERTURA','dipendente':name,'giorno':d,'segmento':f'{_fmt_time(a)}-{_fmt_time(b)}'})
            if d in (e.get('off_days_fissi') or []) and segs:
                hard_violations.append({'tipo':'OFF_FISSO_LAVORATO','dipendente':name,'giorno':d})
            if d in (e.get('indisponibile_settimana') or []) and segs:
                hard_violations.append({'tipo':'GIORNO_INDISPONIBILE_LAVORATO','dipendente':name,'giorno':d})
            if _is_weekend_blocked(e, d) and segs:
                hard_violations.append({'tipo':'WEEKEND_NON_DISPONIBILE_LAVORATO','dipendente':name,'giorno':d})
            if mins > _to_int((data.get('config') or {}).get('max_turno_min', 480), 480) + 1:
                hard_violations.append({'tipo':'MAX_ORE_GIORNO_SUPERATO','dipendente':name,'giorno':d,'ore':_diag_round(mins/60.0)})
            for a,b in segs:
                if b-a > _d408_continuo_hard(cfg_diag):
                    hard_violations.append({'tipo':'SEGMENTO_CONTINUO_OLTRE_6H','dipendente':name,'giorno':d,'segmento':f'{_fmt_time(a)}-{_fmt_time(b)}'})
            if mins > _d408_continuo_hard(cfg_diag) and len(segs) < 2:
                hard_violations.append({'tipo':'PAUSA_MANCANTE_OLTRE_6H','dipendente':name,'giorno':d,'ore':_diag_round(mins/60.0)})
            if mins > 0 and mins < min_turno_diag:
                hard_violations.append({'tipo':'TURNO_SOTTO_MINIMO','dipendente':name,'giorno':d,'minuti':mins,'minimo':min_turno_diag})
            if len(segs) >= 2:
                # v97 (P1-2): turno con pausa breve -> parti di almeno 2 h (o il minimo se piu' basso), salvo parti obbligatorie
                _pb = _v97_pausa_breve_max(cfg_diag)
                _min_p = min_part_diag if (_v97_parti_pausa_hard(cfg_diag) or (segs[1][0] - segs[0][1]) > _pb) else min(min_part_diag, 120)
                for a,b in segs:
                    if (b-a) < _min_p:
                        hard_violations.append({'tipo':'SEGMENTO_SPEZZATO_SOTTO_MINIMO','dipendente':name,'giorno':d,'segmento':f'{_fmt_time(a)}-{_fmt_time(b)}','minuti':b-a,'minimo':min_part_diag})
                gap = segs[1][0] - segs[0][1]
                if gap < pausa_diag:
                    hard_violations.append({'tipo':'PAUSA_INSUFFICIENTE','dipendente':name,'giorno':d,'pausa_min':gap,'minimo':pausa_diag})
                if max_pause_diag and max_pause_diag > 0 and gap > max_pause_diag:
                    hard_violations.append({'tipo':'PAUSA_SPEZZATO_OLTRE_MASSIMO','dipendente':name,'giorno':d,'pausa_min':gap,'massimo':max_pause_diag})
            if prev_day_end is not None and segs:
                rest = 24*60 - prev_day_end + segs[0][0]
                if rest < _d408_riposo_hard(cfg_diag):
                    hard_violations.append({'tipo':'RIPOSO_11H_VIOLATO','dipendente':name,'da_giorno':prev_day,'a_giorno':d,'riposo_min':rest})
            if segs:
                prev_day_end = segs[-1][1]
                prev_day = d
        target_week = float(theory.get('effective_hours_target',0) or 0) + float((output.get('stats', {}).get(name) or {}).get('ore_fatte_fino_a_oggi', 0) or 0)
        diff = assigned - target_week
        audits.append({
            'dipendente': name,
            'gruppo': e.get('gruppo_presidio',''),
            'excluded_reason': exclusion,
            'fte': theory['fte'],
            'ore_target_nette': _diag_round(target_week),
            'ore_target_residue_da_pianificare': theory['effective_hours_target'],
            'ore_assegnate': _diag_round(assigned),
            'delta_vs_target': _diag_round(diff),
            'giorni_lavorati': worked_days,
            'base_days': theory['base_days'],
            'planned_abs_days': theory['planned_abs_days'],
            'sicklike_days_scalate': theory['sicklike_days_scalate'],
            'closure_scaled_hours': theory['closure_scaled_hours'],
            'blocked_reasons': theory['blocked_reasons'],
            'day_details': day_details,
        })
    return {'employees': audits, 'hard_violations': hard_violations}

def _diag_recommendations(diag):
    recs = []
    status = (diag.get('execution') or {}).get('solver_status')
    if (diag.get('execution') or {}).get('time_limit_hit'):
        recs.append('Solver arrivato al limite tempo: soluzione utilizzabile se FEASIBLE, ma non provata ottimale. Aumentare tempo, ridurre gran_slot a 30 solo per test, o allentare target soft.')
    if status and status not in ('OPTIMAL','FEASIBLE'):
        recs.append('Nessuna soluzione valida: leggere prima diagnostics.failure_analysis. Le cause sono ordinate per area: precheck, dipendenti/template, turni bloccati, reparti/cassa/chiavi.')
        fa = diag.get('failure_analysis') or {}
        for a in (fa.get('azioni_consigliate_prioritarie') or [])[:5]:
            recs.append('Azione suggerita: ' + str(a))
    pre = diag.get('precheck_capacity', {})
    if pre.get('global_hard_min_deficits'):
        recs.append('Presidio minimo generale troppo hard in alcune fasce: ridurre minimo o aumentare persone disponibili su giorno/ora segnalati.')
    if pre.get('group_hard_min_deficits'):
        recs.append('Vincoli reparto/cassa troppo hard: abilitare più dipendenti al reparto o ridurre il minimo per le fasce in deficit.')
    if pre.get('key_precheck_deficits'):
        recs.append('Vincolo chiavi critico: verificare flag chiavi apertura/chiusura e disponibilità dei key holder.')
    cov = diag.get('post_solve_coverage', {})
    top = cov.get('top_target_gaps') or []
    if top:
        worst = top[0]
        recs.append(f"Gap target principale: {worst['giorno']} {worst['ora']} mancano {worst['gap_target']} persone vs curva soft. Non è hard se presidio minimo è coperto.")
    emp = diag.get('employee_audit', {})
    bad_delta = [e for e in emp.get('employees', []) if not e.get('excluded_reason') and abs(float(e.get('delta_vs_target',0) or 0)) >= 0.5]
    if bad_delta:
        recs.append('Alcuni dipendenti hanno delta ore vs target netto: controllare assenze/vincoli/giorni lavorabili indicati nella tabella employee audit.')
    if emp.get('hard_violations'):
        recs.append('Sono presenti violazioni hard post-soluzione: non importare il planning prima di correggere il vincolo indicato.')
    if not recs:
        recs.append('Nessun blocco hard evidente: lavorare su fit curva, weekend e distribuzione qualità turni.')
    return recs

def _diag_group_compactness_from_output(data, output, slots, day_slots, open_ranges):
    rows_by_day = output.get('turni') or {}
    emp_by_name = {e.get('nome'): e for e in data.get('dipendenti', []) or []}
    out = {'summary_by_group_day': [], 'violations': []}
    for gdef in data.get('gruppi_presidio') or []:
        if not _group_compact_active(gdef):
            continue
        gname = (gdef.get('nome') or '').strip()
        if not gname or gdef.get('escludi'):
            continue
        gname_u = gname.upper()
        min_block_min = _group_compact_int(gdef, 'min_blocco_reparto_min', 300, 0, 8 * 60)
        pref_people = _group_compact_int(gdef, 'max_persone_preferite_giorno', 2, 1, 20)
        toll_people = _group_compact_int(gdef, 'max_persone_tollerate_giorno', max(pref_people, 3), 1, 20)
        for d in DAYS:
            req_slots = _group_required_slots(gdef, d, slots, day_slots, open_ranges)
            if not req_slots:
                continue
            people = []
            short_blocks = []
            fallback_people = []
            for row in rows_by_day.get(d, []) or []:
                emp = emp_by_name.get(row.get('nome'), {})
                if not emp:
                    continue
                if not _eligible_for_group(emp, gdef):
                    continue
                mins = 0
                for sl in req_slots:
                    if _diag_row_covers(row, sl):
                        mins += _to_int((data.get('config') or {}).get('gran_slot', 15), 15)
                if mins > 0:
                    people.append(row.get('nome'))
                    if mins < min_block_min:
                        short_blocks.append({'nome': row.get('nome'), 'minuti': mins, 'minimo': min_block_min})
                    if not _employee_is_native_for_group(emp, gname_u):
                        fallback_people.append(row.get('nome'))
            rec = {
                'gruppo': gname,
                'giorno': d,
                'persone': len(set(people)),
                'persone_preferite': pref_people,
                'persone_tollerate': toll_people,
                'fallback': sorted(set(fallback_people)),
                'blocchi_sotto_minimo': short_blocks[:10],
            }
            out['summary_by_group_day'].append(rec)
            if len(set(people)) > toll_people:
                out['violations'].append({'tipo':'TROPPE_PERSONE_REPARTO','gruppo':gname,'giorno':d,'persone':len(set(people)),'tollerate':toll_people})
            for sb in short_blocks:
                out['violations'].append({'tipo':'BLOCCO_REPARTO_CORTO','gruppo':gname,'giorno':d,**sb})
    return out


def _diag_day_label(d):
    return {
        'LUN':'lunedì','MAR':'martedì','MER':'mercoledì','GIO':'giovedì',
        'VEN':'venerdì','SAB':'sabato','DOM':'domenica'
    }.get(d, d)

def _diag_reject_pattern_reason(p, day_open, partial_slots, slots, min_turno_min, max_turno_min, pausa_min, min_part_min, max_pause_min, no_split_under_6h=True, cfg=None):
    mins = _pattern_minutes(p)
    if mins <= 0:
        return 'template vuoto'
    if mins < min_turno_min:
        return f'turno sotto minimo ({mins} min < {min_turno_min} min)'
    if mins > max_turno_min:
        return f'turno sopra massimo ({mins} min > {max_turno_min} min)'
    if not _pattern_within_open(p, day_open):
        return 'fuori orario apertura/chiusura del giorno'
    if not _pattern_break_ok(p, pausa_min, min_part_min, max_pause_min, no_split_under_6h, _v97_pausa_breve_max(cfg) if cfg is not None else 0, _v97_parti_pausa_hard(cfg) if cfg is not None else True, _d408_continuo_hard(cfg), _d408_spezzato_da(cfg)):
        return 'pausa/spezzato non conforme a regole configurate'
    cov = _pattern_slots(p, sorted(slots))
    if cov & set(partial_slots or []):
        return 'si sovrappone a indisponibilità fascia oraria'
    return ''

def _diag_subset_reachable(values_by_day, target_slots, max_examples=3):
    """Ritorna se il target settimanale in slot è raggiungibile e alcuni esempi.
    values_by_day = [(giorno, [(label, slots, descr), ...]), ...]
    """
    states = {0: []}
    for d, opts in values_by_day:
        new = {}
        for total, combo in states.items():
            for label, sl_count, descr in opts:
                nt = total + int(sl_count)
                if nt not in new:
                    new[nt] = combo + [(d, label, int(sl_count), descr)]
        # evita esplosione: i totali sono comunque pochi, ma teniamo il dizionario asciutto
        states = new
    if target_slots in states:
        return {'reachable': True, 'examples': [states[target_slots][:]]}
    totals = sorted(states.keys())
    below = [t for t in totals if t < target_slots]
    above = [t for t in totals if t > target_slots]
    closest = []
    if below:
        closest.append(max(below))
    if above:
        closest.append(min(above))
    examples = []
    for t in closest[:max_examples]:
        examples.append({'totale_slot': t, 'totale_ore': _diag_round((t * 15) / 60.0), 'combo': states[t]})
    return {'reachable': False, 'closest_examples': examples, 'reachable_totals_slots': totals[:200]}

def _diag_employee_feasibility(data, slots, day_slots, open_ranges):
    """Analisi pre-solve per capire perché un singolo dipendente può rendere infeasible.
    Non sostituisce CP-SAT, ma segnala i casi correggibili: ore nette non raggiungibili,
    nessun template valido per fissi, troppi blocchi, target superiore alla capacità teorica.
    """
    cfg = data.get('config', {}) or {}
    gran = _to_int(cfg.get('gran_slot', 15), 15)
    min_turno_min = _to_int(cfg.get('min_turno_min', 180), 180)
    max_turno_min = max(60, min(1440, _to_int(cfg.get('max_turno_min', 480), 480)))
    pausa_min = _effective_split_pause_min(cfg)
    min_part_min = _to_int(cfg.get('min_parte_spezzato_min', min_turno_min), min_turno_min)
    max_pause_min = _to_int(cfg.get('max_pausa_spezzato_min', 180), 180)
    vincoli_cfg = cfg.get('vincoli') or {}
    no_split_under_6h_hard = str(vincoli_cfg.get('no_spezzato_sotto_6h', 'hard')).lower() == 'hard'
    min_turno_slots = max(1, int(math.ceil(min_turno_min / gran)))
    max_turno_slots = max(1, int(math.floor(max_turno_min / gran)))
    week_start_date, today_date, frozen_days = _week_context(data)
    abs_hours_map, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, frozen_days)
    partial = _partial_unavailability(data, slots)
    countable_groups = _diag_countable_employee_map(data)

    out = {'employees': [], 'critical': [], 'warnings': [], 'examples': []}
    for e in data.get('dipendenti', []) or []:
        name = e.get('nome')
        reason_excl = _diag_employee_exclusion_reason(e, countable_groups)
        theory = _diag_employee_theoretical(data, e, frozen_days)
        target_h = float(theory.get('effective_hours_target', 0) or 0)
        target_slots = int(round(target_h * 60.0 / gran))
        rec = {
            'dipendente': name,
            'gruppo': e.get('gruppo_presidio',''),
            'fisso': bool(e.get('fisso')),
            'excluded_reason': reason_excl,
            'target_ore_nette': _diag_round(target_h),
            'target_slot': target_slots,
            'giorni_bloccati': theory.get('blocked_reasons', {}),
            'giorni_disponibili': [],
            'giorni_non_utilizzabili': [],
            'max_ore_teoriche': 0.0,
            'issues': [],
            'correzioni_possibili': []
        }
        if reason_excl:
            out['employees'].append(rec)
            continue

        # Se target è zero non deve lavorare nel residuo; segnaliamo solo se ci sono anomalie evidenti.
        values_by_day = []
        max_hours_by_day = {}
        reject_details = {}
        for d in DAYS:
            if d in frozen_days:
                rec['giorni_non_utilizzabili'].append({'giorno': d, 'motivo': 'giorno già congelato/passato o oggi'})
                values_by_day.append((d, [('RIPOSO', 0, 'giorno congelato')]))
                continue
            if not day_slots.get(d):
                rec['giorni_non_utilizzabili'].append({'giorno': d, 'motivo': 'PV chiuso / nessuno slot aperto'})
                values_by_day.append((d, [('RIPOSO', 0, 'PV chiuso')]))
                continue
            if _day_blocked(e, d, blocked_days, frozen_days):
                motivo = (theory.get('blocked_reasons') or {}).get(d, 'bloccato da causale/indisponibilità')
                rec['giorni_non_utilizzabili'].append({'giorno': d, 'motivo': motivo})
                values_by_day.append((d, [('RIPOSO', 0, str(motivo))]))
                continue

            partial_d = partial[name].get(d, set()) if name in partial else set()
            if e.get('fisso'):
                opts = [('RIPOSO', 0, 'riposo')]
                valid_templates = []
                rejected = []
                for letter, patt in (e.get('db', {}) or {}).get(d, {}).items():
                    p = {k: patt.get(k, '') for k in ['e1','u1','e2','u2']}
                    reason = _diag_reject_pattern_reason(p, open_ranges.get(d), partial_d, day_slots.get(d,set()), min_turno_min, max_turno_min, pausa_min, min_part_min, max_pause_min, no_split_under_6h_hard, cfg)
                    mins = _pattern_minutes(p)
                    if reason:
                        if mins > 0:
                            rejected.append({'turno': letter, 'ore': _diag_round(mins/60.0), 'motivo': reason, 'orario': f"{p.get('e1','')}-{p.get('u1','')} {p.get('e2','')}-{p.get('u2','')}".strip()})
                    else:
                        sl_count = int(round(mins / gran))
                        opts.append((letter, sl_count, f"{p.get('e1','')}-{p.get('u1','')}" + (f" / {p.get('e2','')}-{p.get('u2','')}" if p.get('e2') and p.get('u2') else "")))
                        valid_templates.append({'turno': letter, 'ore': _diag_round(mins/60.0), 'orario': opts[-1][2]})
                reject_details[d] = rejected[:8]
                max_sl = max([o[1] for o in opts] or [0])
                if max_sl > 0:
                    rec['giorni_disponibili'].append({'giorno': d, 'max_ore': _diag_round(max_sl*gran/60.0), 'template_validi': valid_templates})
                else:
                    rec['giorni_non_utilizzabili'].append({'giorno': d, 'motivo': 'nessun template A/B/C valido'})
                values_by_day.append((d, opts))
                max_hours_by_day[d] = max_sl * gran / 60.0
            else:
                possible_slots = sorted(set(day_slots.get(d,set())) - set(partial_d))
                max_sl = min(max_turno_slots, len(possible_slots))
                if max_sl < min_turno_slots:
                    max_sl = 0
                    rec['giorni_non_utilizzabili'].append({'giorno': d, 'motivo': 'slot disponibili inferiori al turno minimo'})
                else:
                    rec['giorni_disponibili'].append({'giorno': d, 'max_ore': _diag_round(max_sl*gran/60.0)})
                # Per i flessibili usiamo una lista prudente di durate raggiungibili: 0 o da min a max.
                opts = [('RIPOSO', 0, 'riposo')]
                for slc in range(min_turno_slots, max_sl + 1):
                    opts.append((f'{_diag_round(slc*gran/60.0)}h', slc, 'durata flessibile'))
                values_by_day.append((d, opts))
                max_hours_by_day[d] = max_sl * gran / 60.0

        # Stima giorni lavorabili massimi come nel modello, per evitare capacità fittizia su 7 giorni.
        base_days = _contract_base_days(e)
        rest_budget = _contract_rest_budget(e, base_days)
        reason_map = theory.get('blocked_reasons') or {}
        closed_future = {d for d in _closed_days(data) if d not in frozen_days}
        planned_count = sum(1 for d in DAYS if d not in frozen_days and d in reason_map and d not in closed_future and reason_map.get(d) in {'FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA'})
        sicklike_count = sum(1 for d in DAYS if d not in frozen_days and d in reason_map and d not in closed_future and reason_map.get(d) in {'MALATTIA'})
        closure_rest_count = len(theory.get('closure_rest_days') or [])
        outside_days_count = len([d for d in theory.get('outside_work_days') or [] if d not in closed_future])
        replan_days = [d for d in DAYS if d not in frozen_days]
        remaining_rest = max(0, rest_budget - closure_rest_count)  # v57: malattia/assenze non mangiano riposi; indisponibilita' non scala FTE
        max_workable_days = max(0, len(replan_days) - planned_count - closure_rest_count - outside_days_count - remaining_rest)

        top_days = sorted(max_hours_by_day.items(), key=lambda kv: kv[1], reverse=True)[:max_workable_days]
        max_h = sum(h for d,h in top_days)
        rec['max_giorni_lavorabili_residui'] = max_workable_days
        rec['max_ore_teoriche'] = _diag_round(max_h)
        rec['giorni_usati_per_capacita_teorica'] = [{'giorno':d,'max_ore':_diag_round(h)} for d,h in top_days]

        if target_h > max_h + 1e-6:
            deficit = target_h - max_h
            issue = {
                'tipo': 'ORE_TARGET_SUPERIORI_CAPACITA',
                'dipendente': name,
                'target_ore': _diag_round(target_h),
                'max_ore_teoriche': _diag_round(max_h),
                'deficit_ore': _diag_round(deficit)
            }
            rec['issues'].append(issue)
            rec['correzioni_possibili'].extend([
                f"ridurre ore residue di {name} di almeno {_diag_round(deficit)}h con ferie/formazione/permesso o giorno chiuso che scala ore",
                "aumentare giorni lavorabili o togliere un blocco/indisponibilità",
                "autorizzare Soluzione B con straordinario se il problema è di copertura generale, non di singolo dipendente"
            ])
            out['critical'].append(issue)

        # Esattezza del monte ore: causa tipica per fissi/template A/B/C.
        # Per non esplodere sui flessibili, limitiamo DP quando le combinazioni sono troppe.
        if target_slots > 0 and (e.get('fisso') or len(values_by_day) <= 7):
            try:
                reach = _diag_subset_reachable(values_by_day, target_slots)
                if not reach.get('reachable') and _v97_residuo_sotto_minimo(reason_map, target_slots, min_turno_slots):
                    out['warnings'].append({'tipo': 'ORE_RESIDUE_SOTTO_TURNO_MINIMO', 'dipendente': name, 'ore_residue': _diag_round(target_h),
                                            'turno_minimo_h': _diag_round(min_turno_slots * gran / 60.0),
                                            'messaggio': 'Dopo i turni inseriti a mano restano ore inferiori al turno minimo: restano non pianificate (avviso).'})
                elif not reach.get('reachable'):
                    issue = {
                        'tipo': 'MONTE_ORE_ESATTO_NON_RAGGIUNGIBILE',
                        'dipendente': name,
                        'target_ore': _diag_round(target_h),
                        'target_slot': target_slots,
                        'esempi_vicini': reach.get('closest_examples', [])[:4]
                    }
                    if e.get('fisso'):
                        issue['dettaglio_template_respinti'] = {d: v for d,v in reject_details.items() if v}
                    rec['issues'].append(issue)
                    rec['correzioni_possibili'].extend([
                        "aggiungere/modificare template A/B/C con durata coerente al monte ore residuo",
                        "rendere il dipendente flessibile per questa settimana",
                        "bloccare manualmente un turno e rilanciare il solver sul residuo",
                        "verificare riposi minimi, giornate bloccate e formazione/permessi"
                    ])
                    out['critical'].append(issue)
                    out['examples'].append({'dipendente': name, 'tipo': 'combinazioni_orarie_vicine', 'esempi': reach.get('closest_examples', [])[:3]})
            except Exception as ex:
                rec['warnings'].append(f'analisi raggiungibilità non completata: {ex}')

        # Fissi senza template validi.
        if e.get('fisso') and target_h > 0 and not any((gd.get('template_validi') for gd in rec.get('giorni_disponibili', []))):
            issue = {'tipo': 'FISSO_SENZA_TEMPLATE_VALIDI', 'dipendente': name, 'target_ore': _diag_round(target_h)}
            rec['issues'].append(issue)
            rec['correzioni_possibili'].extend([
                "compilare almeno un turno A/B/C valido nei giorni lavorabili",
                "controllare che A/B/C rispettino orari apertura, minimo turno, pausa e max turno",
                "se il dipendente non deve essere fisso, impostarlo flessibile nel DB"
            ])
            out['critical'].append(issue)

        out['employees'].append(rec)

    # Dedup raccomandazioni critiche leggibili.
    out['critical'] = out['critical'][:80]
    out['examples'] = out['examples'][:20]
    return out

def _diag_manual_locked_rest_conflicts(data, slots):
    """Controlla conflitti evidenti su turni congelati/manual locked: riposo 11h e formato turno."""
    cfg = data.get('config', {}) or {}
    gran = _to_int(cfg.get('gran_slot', 15), 15)
    rest_between_min = _to_int(cfg.get('riposo_tra_turni_min', 660), 660)
    vincoli_cfg = cfg.get('vincoli') or {}
    no_split_under_6h_mode = str(vincoli_cfg.get('no_spezzato_sotto_6h', 'hard')).lower()
    no_split_under_6h_hard = no_split_under_6h_mode == 'hard'
    min_turno_min = _to_int(cfg.get('min_turno_min', 180), 180)
    max_turno_min = max(60, min(1440, _to_int(cfg.get('max_turno_min', 480), 480)))
    pausa_min = _effective_split_pause_min(cfg)
    min_part_min = _to_int(cfg.get('min_parte_spezzato_min', min_turno_min), min_turno_min)
    max_pause_min = _to_int(cfg.get('max_pausa_spezzato_min', 180), 180)
    week_start_date, today_date, frozen_days = _week_context(data)
    _abs, _bd, _br, _wh, preserved_rows = _existing_state(data, frozen_days)
    out = {'violations': [], 'avvisi': [], 'by_employee': {}}
    rows_by_name_day = defaultdict(dict)
    for d, rows in preserved_rows.items():
        for r in rows:
            if r.get('nome'):
                rows_by_name_day[r.get('nome')][d] = r
    for name, per_day in rows_by_name_day.items():
        detail = []
        for d, row in per_day.items():
            mins = _row_minutes(row)
            if mins <= 0:
                continue
            segs = _diag_segments_from_row(row)
            # v97 (D-311): turno inserito a mano = decisione del direttore. Le regole organizzative diventano avvisi;
            # resta bloccante il limite di legge: nessun blocco continuo oltre 6 h senza pausa.
            manual = row.get('manual_source') == 'locked'
            sink = out['avvisi'] if manual else out['violations']
            if mins < min_turno_min:
                sink.append({'tipo':'TURNO_BLOCCATO_SOTTO_MINIMO','dipendente':name,'giorno':d,'minuti':mins,'minimo':min_turno_min})
            if mins > max_turno_min:
                sink.append({'tipo':'TURNO_BLOCCATO_SOPRA_MASSIMO','dipendente':name,'giorno':d,'minuti':mins,'massimo':max_turno_min})
            p4 = {k:row.get(k,'') for k in ['e1','u1','e2','u2']}
            if manual and any((b - a) > _d408_continuo_hard(cfg) for a, b in segs):
                out['violations'].append({'tipo':'TURNO_BLOCCATO_PAUSA_NON_CONFORME','dipendente':name,'giorno':d,'orario':str([[ _fmt_time(a), _fmt_time(b)] for a,b in segs]),'legge':f'blocco continuo oltre {_d408_continuo_hard(cfg)/60:g} h senza pausa'})
            elif not _pattern_break_ok(p4, pausa_min, min_part_min, max_pause_min, no_split_under_6h_hard, _v97_pausa_breve_max(cfg), _v97_parti_pausa_hard(cfg), _d408_continuo_hard(cfg), _d408_spezzato_da(cfg)):
                sink.append({'tipo':'TURNO_BLOCCATO_PAUSA_NON_CONFORME','dipendente':name,'giorno':d,'orario':str([[ _fmt_time(a), _fmt_time(b)] for a,b in segs])})
            if segs:
                detail.append((DAYS.index(d), d, segs[0][0], segs[-1][1]))
        detail = sorted(detail)
        for i in range(len(detail)-1):
            _, d1, _s1, end1 = detail[i]
            _, d2, start2, _e2 = detail[i+1]
            gap = 24*60 - end1 + start2
            if DAYS.index(d2) == DAYS.index(d1)+1 and gap < min(rest_between_min, _d408_riposo_hard(cfg)):
                out['violations'].append({'tipo':'RIPOSO_11H_TRA_TURNI_BLOCCATI','dipendente':name,'giorni':f'{d1}->{d2}','riposo_min':gap,'minimo':rest_between_min})
        out['by_employee'][name] = [{'giorno':d,'inizio':_fmt_time(s),'fine':_fmt_time(e)} for _,d,s,e in detail]
    return out

def _diag_failure_analysis(data, solve_result, slots, hard_min, day_slots, open_ranges):
    """Blocco diagnostico specifico per errore/INFEASIBLE/UNKNOWN.
    Obiettivo: dare al Direttore azioni concrete da provare, non solo 'infeasible'.
    """
    status = solve_result.get('status')
    analysis = {
        'status': status,
        'reason': solve_result.get('reason'),
        'lettura': '',
        'cause_probabili': [],
        'azioni_consigliate_prioritarie': [],
        'dettagli': {},
        'esempi_correzione': []
    }
    if status in ('OPTIMAL','FEASIBLE'):
        analysis['lettura'] = 'Soluzione valida trovata. Questa sezione resta di controllo preventivo.'
    elif status == 'UNKNOWN':
        analysis['lettura'] = 'Il solver si è fermato senza soluzione valida entro il tempo o per limite interno. Non è prova matematica di impossibilità: controllare i blocchi sotto e aumentare tempo solo dopo averli esclusi.'
    else:
        analysis['lettura'] = 'Nessuna soluzione valida trovata. Le cause sotto sono ordinate per probabilità/impatto operativo.'

    emp_feas = _diag_employee_feasibility(data, slots, day_slots, open_ranges)
    locked_conf = _diag_manual_locked_rest_conflicts(data, slots)
    analysis['dettagli']['employee_feasibility'] = emp_feas
    analysis['dettagli']['turni_bloccati'] = locked_conf

    pre = solve_result.get('precheck_issues') or []
    if pre:
        analysis['cause_probabili'].append({'area':'PRECHECK HARD', 'problema':'uno o più minimi sono superiori agli eleggibili disponibili', 'righe': pre[:50]})
        analysis['azioni_consigliate_prioritarie'].append('Correggere prima i PRECHECK HARD: ridurre il minimo nella fascia indicata o rendere disponibili/abilitati più dipendenti.')
    if emp_feas.get('critical'):
        analysis['cause_probabili'].append({'area':'DIPENDENTI / MONTE ORE', 'problema':'alcuni dipendenti non riescono a raggiungere esattamente il monte ore netto con vincoli/template attuali', 'righe': emp_feas.get('critical')[:40]})
        analysis['azioni_consigliate_prioritarie'].append('Controllare i dipendenti in employee_feasibility. Se FISSO, aggiungere/modificare template A/B/C o renderlo flessibile per la settimana.')
    if locked_conf.get('violations'):
        analysis['cause_probabili'].append({'area':'TURNI BLOCCATI / FISSI RIGIDI', 'problema':'turni manuali o fissi bloccati violano riposo/minimi/pausa', 'righe': locked_conf.get('violations')[:40]})
        analysis['azioni_consigliate_prioritarie'].append('Sbloccare o correggere i turni manuali/fissi indicati: il solver non può modificarli.')
    # Analisi gruppi e chiavi dal precheck diagnostico più evoluto.
    cap = _diag_precheck_capacity(data, slots, hard_min, day_slots, open_ranges)
    analysis['dettagli']['capacity_precheck_esteso'] = cap
    if cap.get('global_hard_min_deficits'):
        analysis['cause_probabili'].append({'area':'PRESIDIO GENERALE', 'problema':'minimo generale superiore a teste disponibili in fascia', 'righe': cap.get('global_hard_min_deficits')[:30]})
        analysis['azioni_consigliate_prioritarie'].append('Abbassare il presidio minimo generale nelle fasce con deficit oppure togliere blocchi/assenze da quelle fasce.')
    if cap.get('group_hard_min_deficits'):
        analysis['cause_probabili'].append({'area':'REPARTI / CASSA', 'problema':'minimo reparto/cassa superiore agli abilitati disponibili', 'righe': cap.get('group_hard_min_deficits')[:30]})
        analysis['azioni_consigliate_prioritarie'].append('Per il reparto in deficit: ridurre minimi per fascia, abilitare più persone nel DB o attivare fallback reparti aggiuntivi.')
    if cap.get('key_precheck_deficits'):
        analysis['cause_probabili'].append({'area':'CHIAVI', 'problema':'non ci sono abbastanza persone con chiavi su apertura/chiusura', 'righe': cap.get('key_precheck_deficits')[:30]})
        analysis['azioni_consigliate_prioritarie'].append('Verificare flag chiavi apertura/chiusura nel DB o ridurre il numero minimo chiavi richiesto.')

    # Esempi di correzione pratici.
    for ex in emp_feas.get('examples', [])[:5]:
        analysis['esempi_correzione'].append({
            'tipo': 'dipendente_monte_ore',
            'dipendente': ex.get('dipendente'),
            'messaggio': 'Esempi vicini di combinazione ore: se il target non è raggiungibile, aggiungi un template o modifica durata/riposo.',
            'esempi': ex.get('esempi')
        })
    if not analysis['azioni_consigliate_prioritarie']:
        if status == 'UNKNOWN':
            analysis['azioni_consigliate_prioritarie'].extend([
                'Aumentare tempo massimo A, ma solo dopo aver verificato che non ci siano turni bloccati incoerenti.',
                'Provare temporaneamente gran_slot=30 per capire se il problema è complessità e non vincolo impossibile.',
                'Ridurre vincoli soft: compattezza reparto, persone ideali/tollerate, target curva troppo aggressivo.'
            ])
        elif status not in ('OPTIMAL','FEASIBLE'):
            analysis['azioni_consigliate_prioritarie'].extend([
                'Controllare fissi rigidi e turni bloccati: sono la causa più frequente quando i precheck non segnalano deficit.',
                'Verificare dipendenti fissi senza template A/B/C validi o con monte ore non raggiungibile.',
                'Lanciare Soluzione B solo se il problema è mancanza di ore complessive; non risolve ferie/chiavi/cassa o template impossibili.'
            ])
        else:
            analysis['azioni_consigliate_prioritarie'].append('Nessuna azione bloccante: usare le altre sezioni solo come controllo qualità.')

    # Dedup mantenendo ordine.
    seen = set()
    cleaned = []
    for a in analysis['azioni_consigliate_prioritarie']:
        if a not in seen:
            cleaned.append(a); seen.add(a)
    analysis['azioni_consigliate_prioritarie'] = cleaned[:20]
    return analysis


def _enhanced_diagnostics(data, output, solve_result):
    try:
        gran, slots, hard_min, curve, day_slots, open_ranges = _build_slot_grid(data)
    except Exception:
        # fallback minimo, non deve mai bloccare l'export
        gran = _to_int((data.get('config') or {}).get('gran_slot',15), 15)
        slots = solve_result.get('slots') or []
        hard_min = solve_result.get('hard_min') or {d:{} for d in DAYS}
        curve = solve_result.get('curve') or {d:{} for d in DAYS}
        day_slots = {d:set(slots) for d in DAYS}
        open_ranges = {d:None for d in DAYS}
    limit = float(output.get('solver_time_limit_s', 0) or 0)
    runtime = float(output.get('solver_runtime_s', 0) or 0)
    status = output.get('solver_status')
    countable_groups = _diag_countable_employee_map(data)
    excluded = []
    active = []
    for e in data.get('dipendenti', []) or []:
        reason = _diag_employee_exclusion_reason(e, countable_groups)
        rec = {'nome':e.get('nome'),'gruppo':e.get('gruppo_presidio',''),'reason':reason,
               'presidio': _v96_presidio_note(e, countable_groups) or 'CONTA'}
        if reason:
            excluded.append(rec)
        else:
            active.append(rec)
    diag = {
        'version': 'v57_indisponibilita_non_scala_fte_reparto_first',
        'execution': {
            'solver_status': status,
            'runtime_s': _diag_round(runtime),
            'time_limit_s': _diag_round(limit),
            'time_limit_hit': bool(limit and runtime >= max(0.0, limit - 1.0)),
            'is_optimal': status == 'OPTIMAL',
            'feasible_not_optimal': status == 'FEASIBLE',
            'message': (
                'FEASIBLE = soluzione trovata ma non dimostrata ottimale.'
                if status == 'FEASIBLE'
                else (
                    'OPTIMAL = soluzione ottima provata.'
                    if status == 'OPTIMAL'
                    else (
                        'PARTIAL = Soluzione A utilizzabile con mancanze dichiarate.'
                        if status == 'PARTIAL'
                        else 'Nessuna soluzione valida trovata.'
                    )
                )
            ),
            'solution_mode': output.get('solver_solution_mode', 'A'),
            'straordinario_sbloccato': bool(output.get('straordinario_sbloccato', False)),
            'straordinario_totale_h': output.get('straordinario_totale_solver_h', 0),
            'straordinario_per_dipendente_h': output.get('straordinario_per_dipendente_h', {}),
        },
        'input_summary': {
            'week_start': data.get('week_start'),
            'dipendenti_totali': len(data.get('dipendenti', []) or []),
            'dipendenti_attivi_solver': len(active),
            'dipendenti_esclusi_solver': len(excluded),
            'esclusi': excluded,
            # v96 (D-140): pianificati ma fuori dalla copertura commerciale (orario si', presidio no)
            'pianificati_fuori_presidio': [r for r in active if r.get('presidio') != 'CONTA'],
            'gruppi_presidio': [g.get('nome') for g in data.get('gruppi_presidio', []) or []],
            'giorni_chiusi': [d for d in DAYS if not day_slots.get(d)],
            'gran_slot': gran,
            'slot_aperti_totali': sum(len(day_slots.get(d,set())) for d in DAYS),
        },
        'input_validation': _diag_input_validation(data),
        'precheck_original': solve_result.get('precheck_issues', []),
        'precheck_capacity': _diag_precheck_capacity(data, slots, hard_min, day_slots, open_ranges),
    }
    diag['failure_analysis'] = _diag_failure_analysis(data, solve_result, slots, hard_min, day_slots, open_ranges)
    diag['post_solve_coverage'] = _diag_coverage_from_output(data, output, slots, hard_min, curve, day_slots, open_ranges) if output.get('turni') else {}
    diag['post_solve_groups'] = _diag_group_coverage_from_output(data, output, slots, day_slots, open_ranges) if output.get('turni') else {}
    diag['post_solve_group_compactness'] = _diag_group_compactness_from_output(data, output, slots, day_slots, open_ranges) if output.get('turni') else {}
    diag['employee_audit'] = _diag_employee_audit(data, output, slots, day_slots, open_ranges) if output.get('turni') else {'employees': [], 'hard_violations': []}
    diag['summary'] = {
        'input_validation_issues': len(diag['input_validation']),
        'precheck_original_issues': len(diag.get('precheck_original') or []),
        'precheck_global_deficits': len(diag['precheck_capacity'].get('global_hard_min_deficits') or []),
        'precheck_group_deficits': len(diag['precheck_capacity'].get('group_hard_min_deficits') or []),
        'precheck_key_deficits': len(diag['precheck_capacity'].get('key_precheck_deficits') or []),
        'postsolve_hard_gap_slots': len((diag.get('post_solve_coverage') or {}).get('hard_gap_slots') or []),
        'postsolve_group_deficits': len((diag.get('post_solve_groups') or {}).get('deficits') or []),
        'postsolve_employee_hard_violations': len((diag.get('employee_audit') or {}).get('hard_violations') or []),
        'postsolve_group_compactness_violations': len((diag.get('post_solve_group_compactness') or {}).get('violations') or []),
        'failure_employee_critical': len((((diag.get('failure_analysis') or {}).get('dettagli') or {}).get('employee_feasibility') or {}).get('critical') or []),
        'failure_locked_turn_violations': len((((diag.get('failure_analysis') or {}).get('dettagli') or {}).get('turni_bloccati') or {}).get('violations') or []),
        'failure_probable_causes': len((diag.get('failure_analysis') or {}).get('cause_probabili') or []),
    }
    diag['recommendations'] = _diag_recommendations(diag)
    return diag

def _build_output(data, solve_result):
    out = _build_output_v20_base(data, solve_result)
    diag = _enhanced_diagnostics(data, out, solve_result)
    out['diagnostics'] = diag
    # warning operativo: FEASIBLE + timeout = non è errore, ma indica ottimizzazione incompleta
    if diag.get('execution', {}).get('time_limit_hit') and out.get('solver_status') == 'FEASIBLE':
        out.setdefault('warnings', []).append('TIME_LIMIT_HIT_FEASIBLE: soluzione trovata ma non dimostrata ottimale; il fit curva può migliorare con più tempo o vincoli meno stretti.')
    if diag.get('summary', {}).get('postsolve_employee_hard_violations', 0) > 0:
        out.setdefault('warnings', []).append('POSTSOLVE_HARD_VIOLATIONS: controllare diagnostics.employee_audit.hard_violations prima di importare.')
    if diag.get('summary', {}).get('postsolve_hard_gap_slots', 0) > 0:
        out.setdefault('warnings', []).append('HARD_COVERAGE_GAPS: presidio minimo non coperto in alcune fasce.')
    if diag.get('summary', {}).get('postsolve_group_compactness_violations', 0) > 0:
        out.setdefault('warnings', []).append('GROUP_COMPACTNESS_WARNINGS: alcuni reparti hanno troppi cambi persona o blocchi sotto il minimo preferito.')
    return out

def _generate_pdf_report_v45_base(result, output_path):
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    from reportlab.lib.units import cm

    c = canvas.Canvas(output_path, pagesize=A4)
    width, height = A4
    y = height - 1.5*cm
    left = 1.4*cm
    max_chars = 118

    def page():
        nonlocal y
        c.showPage()
        y = height - 1.5*cm

    def line(txt='', dy=0.43*cm, font='Helvetica', size=8.5):
        nonlocal y
        if y < 1.4*cm:
            page()
        txt = str(txt)
        c.setFont(font, size)
        # wrap grezzo per evitare tagli laterali
        parts = []
        while len(txt) > max_chars:
            cut = txt.rfind(' ', 0, max_chars)
            if cut <= 20:
                cut = max_chars
            parts.append(txt[:cut])
            txt = txt[cut:].lstrip()
        parts.append(txt)
        for p in parts:
            if y < 1.4*cm:
                page()
                c.setFont(font, size)
            c.drawString(left, y, p)
            y -= dy

    def title(txt):
        line(txt, dy=0.58*cm, font='Helvetica-Bold', size=12)

    def subtitle(txt):
        line('', dy=0.15*cm)
        line(txt, dy=0.48*cm, font='Helvetica-Bold', size=9.5)

    def kv(label, value):
        line(f"{label}: {value}")

    diag = result.get('diagnostics', {}) or {}
    summ = diag.get('summary', {}) or {}
    exe = diag.get('execution', {}) or {}

    title(f"Presidio Scheduler - Report diagnostico settimana {result.get('week_start','')}")
    kv("Stato solver", result.get('solver_status'))
    kv("Runtime / limite", f"{result.get('solver_runtime_s',0)}s / {result.get('solver_time_limit_s',0)}s")
    kv("Interpretazione", exe.get('message', ''))
    if exe.get('time_limit_hit'):
        line("ATTENZIONE: tempo limite raggiunto. FEASIBLE non significa errore, ma soluzione non provata ottimale.", font='Helvetica-Bold')

    subtitle("1. Executive summary")
    for k in ['input_validation_issues','precheck_original_issues','precheck_global_deficits','precheck_group_deficits','precheck_key_deficits','postsolve_hard_gap_slots','postsolve_group_deficits','postsolve_employee_hard_violations']:
        kv(k, summ.get(k,0))
    for r in diag.get('recommendations', []) or []:
        line(f"- {r}")

    subtitle("2. Input e perimetro solver")
    ins = diag.get('input_summary', {}) or {}
    kv("Dipendenti totali", ins.get('dipendenti_totali'))
    kv("Dipendenti attivi nel solver", ins.get('dipendenti_attivi_solver'))
    kv("Dipendenti esclusi dal solver", ins.get('dipendenti_esclusi_solver'))
    kv("Granularita slot", ins.get('gran_slot'))
    kv("Giorni chiusi", ', '.join(ins.get('giorni_chiusi') or []) or 'nessuno')
    if ins.get('esclusi'):
        line("Esclusi principali:")
        for e in (ins.get('esclusi') or [])[:25]:
            line(f"  - {e.get('nome')} | {e.get('gruppo')} | {e.get('reason')}")

    subtitle("3. Precheck hard prima del solver")
    pre = diag.get('precheck_capacity', {}) or {}
    kv("Deficit presidio generale", len(pre.get('global_hard_min_deficits') or []))
    for r in (pre.get('global_hard_min_deficits') or [])[:25]:
        line(f"- GENERALE {r['giorno']} {r['ora']}: richiesti {r['richiesti']}, eligibili {r['eligibili']}, deficit {r['deficit']}")
    kv("Deficit reparto/cassa", len(pre.get('group_hard_min_deficits') or []))
    for r in (pre.get('group_hard_min_deficits') or [])[:35]:
        line(f"- {r['gruppo']} {r['giorno']} {r['ora']}: richiesti {r['richiesti']}, eligibili {r['eligibili']}, deficit {r['deficit']}")
    kv("Deficit chiavi", len(pre.get('key_precheck_deficits') or []))
    for r in (pre.get('key_precheck_deficits') or [])[:20]:
        line(f"- {r['tipo']} {r['giorno']} {r['ora']}: richiesti {r['richiesti']}, eligibili {r['eligibili']}, deficit {r['deficit']}")

    subtitle("4. Diagnostica blocchi / correzioni suggerite")
    fa = diag.get('failure_analysis', {}) or {}
    if fa:
        line(f"Lettura: {fa.get('lettura','')}")
        acts = fa.get('azioni_consigliate_prioritarie') or []
        if acts:
            line("Azioni prioritarie:")
            for a in acts[:12]:
                line(f"  - {a}")
        causes = fa.get('cause_probabili') or []
        if causes:
            line("Cause probabili principali:")
            for c in causes[:8]:
                line(f"  - {c.get('area')}: {c.get('problema')}")
        empcrit = ((((fa.get('dettagli') or {}).get('employee_feasibility') or {}).get('critical')) or [])
        if empcrit:
            line("Dipendenti critici:")
            for r in empcrit[:20]:
                line(f"  - {r.get('dipendente')}: {r.get('tipo')} | target {r.get('target_ore','')}h | deficit {r.get('deficit_ore','')}")
        lockedv = ((((fa.get('dettagli') or {}).get('turni_bloccati') or {}).get('violations')) or [])
        if lockedv:
            line("Turni bloccati/fissi rigidi critici:")
            for r in lockedv[:20]:
                line(f"  - {r}")
        exs = fa.get('esempi_correzione') or []
        if exs:
            line("Esempi di correzione:")
            for ex in exs[:6]:
                line(f"  - {ex.get('dipendente')}: {ex.get('messaggio')}")
    else:
        line("Nessuna diagnostica blocchi disponibile.")

    subtitle("5. Copertura post-soluzione")
    cov = diag.get('post_solve_coverage', {}) or {}
    ds = cov.get('day_summary', {}) or {}
    for d in DAYS:
        s = ds.get(d, {})
        line(f"{d}: hard_gap_slots={s.get('hard_gap_slots',0)} | target_gap_tot={s.get('target_gap_tot',0)} | over_target_tot={s.get('over_target_tot',0)} | media actual/target={s.get('actual_media',0)}/{s.get('target_media',0)}")
    top = cov.get('top_target_gaps') or []
    if top:
        line("Peggiori gap vs curva soft:")
        for r in top[:30]:
            line(f"  - {r['giorno']} {r['ora']}: actual {r['actual']} / target {r['target']} | gap {r['gap_target']} | minimo {r['minimo']}")

    subtitle("6. Reparti / cassa post-soluzione")
    grp = diag.get('post_solve_groups', {}) or {}
    for g, s in (grp.get('summary_by_group') or {}).items():
        line(f"{g}: slot={s.get('slot_controllati',0)} | deficit_slots={s.get('deficit_slots',0)} | media actual/richiesta={s.get('actual_media',0)}/{s.get('required_media',0)}")
    if grp.get('deficits'):
        line("Deficit reparto/cassa:")
        for r in grp.get('deficits', [])[:35]:
            line(f"  - {r['gruppo']} {r['giorno']} {r['ora']}: actual {r['actual']} / richiesti {r['richiesti']} | deficit {r['deficit']}")

    subtitle("7. Audit dipendenti")
    ea = diag.get('employee_audit', {}) or {}
    for e in (ea.get('employees') or []):
        note = f" | escluso={e.get('excluded_reason')}" if e.get('excluded_reason') else ""
        line(f"{e.get('dipendente')}: fte {e.get('fte')} | target netto {e.get('ore_target_nette')} | assegnate {e.get('ore_assegnate')} | delta {e.get('delta_vs_target')} | gg lav {e.get('giorni_lavorati')}{note}")
        if e.get('blocked_reasons'):
            br = ', '.join([f"{k}:{v}" for k,v in (e.get('blocked_reasons') or {}).items()])
            line(f"    blocchi: {br}")
    if ea.get('hard_violations'):
        subtitle("8. Violazioni hard post-soluzione")
        for v in ea.get('hard_violations', [])[:80]:
            line(f"- {v}")
    else:
        subtitle("8. Violazioni hard post-soluzione")
        line("Nessuna violazione hard rilevata dal controllo post-soluzione.")

    c.save()



# ─────────────────────────────────────────────────────────────────────────────
# v46 — DIAGNOSTICA ERRORE PRECISA PRIMA DEL SOLVE
# Obiettivo: se Colab va in errore o il solver è infeasible/unknown, il file
# solver_diagnostics.json deve dire esattamente dove correggere:
# - input/orari/formati
# - calendario/causali/turni manuali bloccati
# - riposi minimi
# - template fissi A/B/C
# - spezzati/pausa <=6h
# - presidio generale min/max
# - reparti/cassa/chiavi
# ─────────────────────────────────────────────────────────────────────────────

import traceback as _v46_traceback

_V46_VERSION = 'v50_reparti_curva_o_solo_presidio'


def _v46_issue(severity, area, tipo, messaggio, **extra):
    rec = {
        'severity': severity,
        'area': area,
        'tipo': tipo,
        'messaggio': messaggio,
    }
    rec.update({k: v for k, v in extra.items() if v is not None})
    return rec


def _v46_is_time_value_ok(v):
    if v is None or v == '':
        return True, None
    s = str(v).strip()
    if ':' not in s:
        return False, 'manca il separatore :; formato richiesto HH:MM'
    parts = s.split(':')
    if len(parts) != 2:
        return False, 'formato orario non valido; usare HH:MM'
    try:
        hh = int(parts[0]); mm = int(parts[1])
    except Exception:
        return False, 'ore/minuti non numerici; usare HH:MM'
    if hh < 0 or hh > 47:
        return False, 'ora fuori range 00-47'
    if mm < 0 or mm > 59:
        return False, 'minuti fuori range 00-59'
    return True, None


def _v46_time_to_min_safe(v):
    ok, reason = _v46_is_time_value_ok(v)
    if not ok or v in (None, ''):
        return None
    s = str(v).strip()
    hh, mm = map(int, s.split(':'))
    return hh * 60 + mm


def _v46_validate_time_field(issues, area, context, field, value, required=False):
    if value in (None, ''):
        if required:
            issues.append(_v46_issue('ERROR', area, 'ORARIO_MANCANTE', f'Campo orario obbligatorio mancante: {field}', campo=field, valore=value, **context))
        return
    ok, reason = _v46_is_time_value_ok(value)
    if not ok:
        issues.append(_v46_issue('ERROR', area, 'ORARIO_FORMATO_INVALIDO', f'Orario non valido nel campo {field}: {value}. {reason}', campo=field, valore=value, **context))


def _v46_segment_issues(p, context, cfg, manual=False):
    # v97 (D-311, P0-2): manual=True per i turni inseriti a mano e bloccati dal direttore. Sono una sua decisione:
    # le regole organizzative (spezzato fino a 6 h, pause minima/massima configurate, durata minima delle parti)
    # diventano AVVISI; restano bloccanti solo gli errori di dati e i limiti di legge (blocco oltre 6 h, 11 h di riposo).
    issues = []
    org = 'WARN' if manual else 'ERROR'
    if manual:
        context = dict(context, decisione_manuale=True)
    pausa_min = _effective_split_pause_min(cfg)
    min_part_min = _to_int(cfg.get('min_parte_spezzato_min', cfg.get('min_turno_min', 180)), 180)
    max_pause_min = _to_int(cfg.get('max_pausa_spezzato_min', 180), 180)
    no_split_under_6h = str((cfg.get('vincoli') or {}).get('no_spezzato_sotto_6h', 'hard')).lower() == 'hard'

    segs = []
    for a, b in [('e1','u1'), ('e2','u2'), ('e3','u3'), ('e4','u4')]:
        av = p.get(a); bv = p.get(b)
        if av and not bv:
            issues.append(_v46_issue('ERROR', 'DATI ORARI', 'SEGMENTO_INCOMPLETO', f'{a} compilato ma {b} vuoto.', campo=a, valore=av, **context))
            continue
        if bv and not av:
            issues.append(_v46_issue('ERROR', 'DATI ORARI', 'SEGMENTO_INCOMPLETO', f'{b} compilato ma {a} vuoto.', campo=b, valore=bv, **context))
            continue
        if av and bv:
            s = _v46_time_to_min_safe(av); e = _v46_time_to_min_safe(bv)
            if s is None or e is None:
                continue
            if e <= s:
                issues.append(_v46_issue('ERROR', 'DATI ORARI', 'USCITA_PRIMA_DI_ENTRATA', f'Uscita {bv} non successiva a entrata {av}.', entrata=av, uscita=bv, **context))
                continue
            segs.append((s, e, a, b))
    if len(segs) >= 2:
        segs = sorted(segs)
        total = sum(e - s for s, e, _, _ in segs)
        gap = segs[1][0] - segs[0][1]
        short_pause = gap <= _v97_pausa_breve_max(cfg)  # v97: turno con pausa, non spezzato
        if no_split_under_6h and total <= _d408_spezzato_da(cfg) and not short_pause:
            issues.append(_v46_issue(org, 'SPEZZATI/PAUSE', 'SPEZZATO_SOTTO_6H_VIETATO', 'Turno spezzato con totale <=6h: vietato dalla regola hard.', ore_totali=round(total/60,2), pausa_min=gap, **context))
        if gap < pausa_min:
            issues.append(_v46_issue(org, 'SPEZZATI/PAUSE', 'PAUSA_INSUFFICIENTE', 'Pausa tra due fasce inferiore al minimo configurato.', pausa_min=gap, minimo=pausa_min, **context))
        if max_pause_min and max_pause_min > 0 and gap > max_pause_min:
            issues.append(_v46_issue(org, 'SPEZZATI/PAUSE', 'PAUSA_SUPERA_MASSIMO', 'Pausa/spezzato superiore al massimo configurato.', pausa_min=gap, massimo=max_pause_min, **context))
        if min_part_min:
            part_sev = org if (_v97_parti_pausa_hard(cfg) or not short_pause) else 'WARN'
            for s, e, a, b in segs[:2]:
                if e - s < min_part_min:
                    issues.append(_v46_issue(part_sev, 'SPEZZATI/PAUSE', 'PARTE_SPEZZATO_SOTTO_MINIMO', 'Una parte dello spezzato è inferiore al minimo configurato.', segmento=f'{_fmt_time(s)}-{_fmt_time(e)}', minuti=e-s, minimo=min_part_min, **context))
    return issues


def _v46_validate_input_schema(data):
    issues = []
    cfg = data.get('config', {}) or {}
    if not isinstance(data, dict):
        return [_v46_issue('ERROR', 'DATI MANCANTI', 'JSON_NON_OGGETTO', 'Il file caricato non è un JSON oggetto valido.')]
    if not data.get('week_start'):
        issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'WEEK_START_MANCANTE', 'Manca week_start nel JSON.'))
    else:
        try:
            datetime.date.fromisoformat(str(data.get('week_start')))
        except Exception:
            issues.append(_v46_issue('ERROR', 'DATI CALENDARIO', 'WEEK_START_INVALIDO', 'week_start non è in formato YYYY-MM-DD.', valore=data.get('week_start')))
    if not isinstance(cfg, dict) or not cfg:
        issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'CONFIG_MANCANTE', 'Manca il blocco config.'))
    if not isinstance(data.get('dipendenti'), list) or not data.get('dipendenti'):
        issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'DIPENDENTI_MANCANTI', 'Manca la lista dipendenti.'))

    # Orari apertura/chiusura per giorno, se presenti come stringhe.
    for map_name in ['apertura_gg', 'chiusura_gg']:
        m = cfg.get(map_name) or {}
        if isinstance(m, dict):
            for d, v in m.items():
                if d not in DAYS:
                    issues.append(_v46_issue('WARN', 'DATI CALENDARIO', 'GIORNO_NON_STANDARD', f'Chiave giorno non standard in {map_name}: {d}', giorno=d, campo=map_name))
                _v46_validate_time_field(issues, 'DATI CALENDARIO', {'giorno': d, 'campo_mappa': map_name}, map_name, v, required=False)
    for d in DAYS:
        if (cfg.get('chiuso_gg') or {}).get(d):
            continue
        a = (cfg.get('apertura_min_gg') or {}).get(d, cfg.get('apertura_min'))
        b = (cfg.get('chiusura_min_gg') or {}).get(d, cfg.get('chiusura_min'))
        try:
            ai = int(round(float(a))); bi = int(round(float(b)))
            if bi <= ai:
                issues.append(_v46_issue('ERROR', 'DATI CALENDARIO', 'APERTURA_CHIUSURA_INCOERENTI', 'Chiusura non successiva ad apertura.', giorno=d, apertura_min=a, chiusura_min=b))
        except Exception:
            issues.append(_v46_issue('ERROR', 'DATI CALENDARIO', 'APERTURA_MINUTI_INVALIDA', 'Apertura/chiusura in minuti non numerica.', giorno=d, apertura_min=a, chiusura_min=b))

    # Config numeriche base.
    for k in ['min_turno_min','max_turno_min','pausa_ccnl_min','max_spezzati_lunghi_sett','soglia_conteggio_spezzato_min','presidio_min_default']:
        if k in cfg:
            try:
                float(cfg.get(k))
            except Exception:
                issues.append(_v46_issue('ERROR', 'CONFIG SCHEDULER', 'VALORE_NUMERICO_INVALIDO', f'Config {k} non numerica.', campo=k, valore=cfg.get(k)))

    seen = set()
    for e in data.get('dipendenti', []) or []:
        nome = (e.get('nome') or '').strip()
        if not nome:
            issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'DIPENDENTE_SENZA_NOME', 'Dipendente senza nome.'))
            continue
        if nome in seen:
            issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'DIPENDENTE_DUPLICATO', 'Nome dipendente duplicato.', dipendente=nome))
        seen.add(nome)
        if e.get('fte') in (None, ''):
            issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'FTE_MANCANTE', 'FTE mancante.', dipendente=nome))
        else:
            try:
                if float(e.get('fte')) < 0:
                    issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'FTE_NEGATIVO', 'FTE negativo.', dipendente=nome, fte=e.get('fte')))
            except Exception:
                issues.append(_v46_issue('ERROR', 'DATI MANCANTI', 'FTE_INVALIDO', 'FTE non numerico.', dipendente=nome, fte=e.get('fte')))
        for d in e.get('indisponibile_settimana') or []:
            if d not in DAYS:
                issues.append(_v46_issue('ERROR', 'DATI CALENDARIO', 'INDISPONIBILITA_GIORNO_INVALIDO', 'Giorno indisponibilità non valido.', dipendente=nome, giorno=d))
        for d, arr in (e.get('fasce_orarie_indisp') or {}).items():
            if d not in DAYS:
                issues.append(_v46_issue('ERROR', 'DATI CALENDARIO', 'FASCIA_INDISP_GIORNO_INVALIDO', 'Giorno fascia indisponibilità non valido.', dipendente=nome, giorno=d))
            for idx, it in enumerate(arr or []):
                ctx = {'dipendente': nome, 'giorno': d, 'indice': idx, 'origine': 'fasce_orarie_indisp'}
                _v46_validate_time_field(issues, 'DATI CALENDARIO', ctx, 'dal', it.get('dal'), required=True)
                _v46_validate_time_field(issues, 'DATI CALENDARIO', ctx, 'al', it.get('al'), required=True)
                issues.extend(_v46_segment_issues({'e1': it.get('dal'), 'u1': it.get('al')}, ctx, cfg))

        # DB turni A/B/C.
        for d, daydb in (e.get('db') or {}).items():
            if d not in DAYS:
                issues.append(_v46_issue('ERROR', 'DB TURNI', 'DB_GIORNO_INVALIDO', 'Giorno DB turni non valido.', dipendente=nome, giorno=d))
            for letter, patt in (daydb or {}).items():
                ctx = {'dipendente': nome, 'giorno': d, 'turno': letter, 'origine': 'db_turni'}
                for field in ['e1','u1','e2','u2','e3','u3','e4','u4']:
                    _v46_validate_time_field(issues, 'DB TURNI', ctx, field, (patt or {}).get(field), required=False)
                # Nel DB turni segnaliamo qui solo errori di formato.
                # Le regole operative hard (pause, spezzato <=6h, fuori apertura)
                # vengono valutate nella diagnostica template fissi, tenendo conto
                # di ferie/indisponibilità e monte ore netto.

    # Turni esistenti/manual locked/preferred.
    for source_name in ['turni_esistenti', 'turni_manual_locked', 'turni_manual_preferred']:
        blob = data.get(source_name) or {}
        if not isinstance(blob, dict):
            issues.append(_v46_issue('ERROR', 'CALENDARIO/TURNI BLOCCATI', 'BLOCCO_TURNI_NON_VALIDO', f'{source_name} non è una mappa giorno->righe.', origine=source_name))
            continue
        for d, rows in blob.items():
            if d not in DAYS:
                issues.append(_v46_issue('ERROR', 'CALENDARIO/TURNI BLOCCATI', 'GIORNO_TURNO_INVALIDO', f'Giorno non valido in {source_name}.', giorno=d, origine=source_name))
            for idx, row in enumerate(rows or []):
                nome = row.get('nome') or row.get('dipendente') or ''
                ctx = {'dipendente': nome, 'giorno': d, 'indice': idx, 'origine': source_name}
                for field in ['e1','u1','e2','u2','e3','u3','e4','u4']:
                    _v46_validate_time_field(issues, 'CALENDARIO/TURNI BLOCCATI', ctx, field, row.get(field), required=False)
                is_manual = source_name == 'turni_manual_locked' or (source_name == 'turni_esistenti' and str(row.get('solver_mode') or '').lower() == 'locked')
                # v97 (P1-2, BUG-324): un turno solo «preferito» e' un suggerimento che Colab puo' cambiare: se non
                # rispetta una regola non puo' rendere impossibile la settimana (prima: IMPOSSIBILE, nessun orario).
                is_hint = source_name == 'turni_manual_preferred' or (source_name == 'turni_esistenti' and str(row.get('solver_mode') or '').lower() == 'preferred')
                seg_issues = _v46_segment_issues({k: row.get(k, '') for k in ['e1','u1','e2','u2','e3','u3','e4','u4']}, ctx, cfg, manual=is_manual)
                if is_hint and not is_manual:
                    seg_issues = [dict(i, severity='WARN', suggerimento=True) if i.get('severity') == 'ERROR' and i.get('tipo') not in ('SEGMENTO_INCOMPLETO', 'USCITA_PRIMA_DI_ENTRATA') else i for i in seg_issues]
                issues.extend(seg_issues)

    # Gruppi presidio: orari e minimi.
    for idx, g in enumerate(data.get('gruppi_presidio') or []):
        nome = (g.get('nome') or '').strip()
        ctx = {'gruppo': nome, 'indice': idx, 'origine': 'gruppi_presidio'}
        _v46_validate_time_field(issues, 'REPARTI/GRUPPI', ctx, 'ore_dal', g.get('ore_dal'), required=False)
        _v46_validate_time_field(issues, 'REPARTI/GRUPPI', ctx, 'ore_al', g.get('ore_al'), required=False)
        for d, fl in (g.get('fasce_v95') or {}).items() if isinstance(g.get('fasce_v95'), dict) else []:
            if d not in DAYS:
                issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'GRUPPO_GIORNO_INVALIDO', 'Giorno non valido nelle fasce del reparto.', gruppo=nome, giorno=d))
            for it in fl or []:
                for field in ('dal', 'al'):
                    if it.get(field):
                        _v46_validate_time_field(issues, 'REPARTI/GRUPPI', {**ctx, 'giorno': d}, field, it.get(field), required=False)
                if _to_int(it.get('min'), 0) < 0:
                    issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'MIN_REPARTO_NEGATIVO', 'Minimo reparto negativo.', gruppo=nome, giorno=d, valore=it.get('min')))
        for d, daymap in (g.get('presidio_ore') or {}).items():
            if d not in DAYS:
                issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'GRUPPO_GIORNO_INVALIDO', 'Giorno non valido nella griglia reparto.', gruppo=nome, giorno=d))
            if isinstance(daymap, dict):
                for ora, val in daymap.items():
                    ok, reason = _v46_is_time_value_ok(ora)
                    if not ok:
                        issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'ORA_GRIGLIA_REPARTO_INVALIDA', f'Ora griglia reparto non valida: {ora}. {reason}', gruppo=nome, giorno=d, ora=ora))
                    if val not in (None, ''):
                        try:
                            if float(val) < 0:
                                issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'MIN_REPARTO_NEGATIVO', 'Minimo reparto negativo.', gruppo=nome, giorno=d, ora=ora, valore=val))
                        except Exception:
                            issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'MIN_REPARTO_NON_NUMERICO', 'Minimo reparto non numerico.', gruppo=nome, giorno=d, ora=ora, valore=val))

    return issues


def _v46_validate_presidio_min_max(data):
    issues = []
    cfg = data.get('config', {}) or {}
    min_all = cfg.get('presidio_min_fasce') or data.get('presidio_min') or {}
    max_all = cfg.get('presidio_max_fasce') or data.get('presidio_max') or {}
    target_all = data.get('presidio') or {}
    default_min = _to_int(cfg.get('presidio_min_default', 0), 0)
    for d in DAYS:
        min_day = (min_all.get(d) if isinstance(min_all, dict) else {}) or {}
        max_day = (max_all.get(d) if isinstance(max_all, dict) else {}) or {}
        tgt_day = (target_all.get(d) if isinstance(target_all, dict) else {}) or {}
        hours = set(min_day.keys()) | set(max_day.keys()) | set(tgt_day.keys())
        for h in sorted([x for x in hours if not str(x).startswith('_')]):
            ok, reason = _v46_is_time_value_ok(h)
            if not ok:
                issues.append(_v46_issue('ERROR', 'PRESIDIO MIN/MAX', 'ORA_PRESIDIO_INVALIDA', f'Ora presidio non valida: {h}. {reason}', giorno=d, ora=h))
                continue
            min_val_raw = min_day.get(h, min_day.get('_min_default', default_min))
            max_val_raw = max_day.get(h, '')
            for label, val in [('minimo', min_val_raw), ('massimo', max_val_raw)]:
                if val in (None, ''):
                    continue
                try:
                    if float(val) < 0:
                        issues.append(_v46_issue('ERROR', 'PRESIDIO MIN/MAX', 'PRESIDIO_NEGATIVO', f'Presidio {label} negativo.', giorno=d, ora=h, valore=val))
                except Exception:
                    issues.append(_v46_issue('ERROR', 'PRESIDIO MIN/MAX', 'PRESIDIO_NON_NUMERICO', f'Presidio {label} non numerico.', giorno=d, ora=h, valore=val))
            try:
                if max_val_raw not in (None, ''):
                    mn = int(round(float(min_val_raw if min_val_raw not in (None, '') else default_min)))
                    mx = int(round(float(max_val_raw)))
                    if mx < mn:
                        issues.append(_v46_issue('ERROR', 'PRESIDIO MIN/MAX', 'MASSIMO_INFERIORE_AL_MINIMO', 'Massimo presidio inferiore al minimo nella stessa fascia.', giorno=d, ora=h, minimo=mn, massimo=mx))
            except Exception:
                pass
    return issues


def _v46_validate_fixed_week_templates(data, slots, day_slots, open_ranges):
    issues = []
    cfg = data.get('config', {}) or {}
    min_turno_min = _to_int(cfg.get('min_turno_min', 180), 180)
    max_turno_min = max(60, min(1440, _to_int(cfg.get('max_turno_min', 480), 480)))
    pausa_min = _effective_split_pause_min(cfg)
    min_part_min = _to_int(cfg.get('min_parte_spezzato_min', min_turno_min), min_turno_min)
    max_pause_min = _to_int(cfg.get('max_pausa_spezzato_min', 180), 180)
    no_split_under_6h = str((cfg.get('vincoli') or {}).get('no_spezzato_sotto_6h', 'hard')).lower() == 'hard'
    _ws, _td, frozen_days = _week_context(data)
    try:
        abs_hours_map, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, frozen_days)
        partial = _partial_unavailability(data, slots)
    except Exception as ex:
        return [_v46_issue('ERROR', 'CALENDARIO/TURNI BLOCCATI', 'ERRORE_LETTURA_STATO_ESISTENTE', 'Errore mentre leggevo calendario/turni esistenti.', dettaglio=str(ex))]
    for e in data.get('dipendenti', []) or []:
        if not e.get('fisso'):
            continue
        nome = e.get('nome')
        letters = {'A': {'giorni_validi': [], 'minuti': 0, 'scarti': []}, 'B': {'giorni_validi': [], 'minuti': 0, 'scarti': []}, 'C': {'giorni_validi': [], 'minuti': 0, 'scarti': []}}
        for d in DAYS:
            if d in frozen_days or not day_slots.get(d) or _day_blocked(e, d, blocked_days, frozen_days):
                continue
            db_day = (e.get('db') or {}).get(d) or {}
            for letter in ['A','B','C']:
                patt = db_day.get(letter) or {}
                p = {k: patt.get(k, '') for k in ['e1','u1','e2','u2']}
                if not any(p.values()):
                    letters[letter]['scarti'].append({'giorno': d, 'motivo': 'template vuoto/mancante'})
                    continue
                reason = _diag_reject_pattern_reason(p, open_ranges.get(d), partial[nome].get(d, set()) if nome in partial else set(), day_slots.get(d,set()), min_turno_min, max_turno_min, pausa_min, min_part_min, max_pause_min, no_split_under_6h, cfg)
                mins = 0
                try:
                    mins = _pattern_minutes(p)
                except Exception:
                    reason = 'orario template non leggibile'
                if reason:
                    letters[letter]['scarti'].append({'giorno': d, 'motivo': reason, 'orario': f"{p.get('e1','')}-{p.get('u1','')} {p.get('e2','')}-{p.get('u2','')}".strip()})
                else:
                    letters[letter]['giorni_validi'].append(d)
                    letters[letter]['minuti'] += mins
        target_h = None
        try:
            target_h = float(_diag_employee_theoretical(data, e, frozen_days).get('effective_hours_target', 0) or 0)
        except Exception:
            try:
                target_h = float(e.get('fte') or 0)
            except Exception:
                target_h = None
        # Se il dipendente è interamente coperto da ferie/malattia/assenza o target netto 0,
        # non deve avere template settimanale valido per questa settimana.
        if target_h is not None and target_h <= 0.01:
            continue
        usable = [l for l, rec in letters.items() if rec['minuti'] > 0]
        if not usable:
            issues.append(_v46_issue('ERROR', 'TEMPLATE FISSI A/B/C', 'FISSO_SENZA_TEMPLATE_SETTIMANALE_VALIDO', 'Dipendente fisso senza nessun template A/B/C utilizzabile nella settimana.', dipendente=nome, target_ore=round(float(target_h or 0),2), dettagli=letters))
            continue
        if target_h and target_h > 0:
            max_letter_h = max((rec['minuti'] for rec in letters.values()), default=0) / 60.0
            if max_letter_h + 0.01 < target_h:
                issues.append(_v46_issue('ERROR', 'TEMPLATE FISSI A/B/C', 'FISSO_MONTE_ORE_NON_RAGGIUNGIBILE_CON_TEMPLATE_UNICO', 'Con la regola A/B/C settimanale unica il dipendente non raggiunge il monte ore netto.', dipendente=nome, target_ore=round(target_h,2), max_ore_template_unico=round(max_letter_h,2), dettagli=letters))
    return issues


def _v46_validate_riposi_hard(data):
    issues = []
    cfg = data.get('config', {}) or {}
    max_turno_h = max(1.0, min(24.0, float(_to_int(cfg.get('max_turno_min', 480), 480)) / 60.0))
    _ws, _td, frozen_days = _week_context(data)
    try:
        abs_hours_map, blocked_days, blocked_reasons, worked_hours_frozen, preserved_rows = _existing_state(data, frozen_days)
    except Exception as ex:
        return [_v46_issue('ERROR', 'RIPOSI MINIMI', 'ERRORE_LETTURA_TURNI_PER_RIPOSI', 'Errore nel leggere turni/causali per calcolo riposi.', dettaglio=str(ex))]
    for e in data.get('dipendenti', []) or []:
        nome = e.get('nome')
        if not nome or e.get('escluso_pianificazione'):
            continue
        riposi_min = _to_int(e.get('riposi_min', 1), 1)
        max_work_days = max(0, 7 - riposi_min)
        locked_work_days = set()
        for d, rows in (preserved_rows or {}).items():
            for row in rows or []:
                if (row.get('nome') or row.get('dipendente')) == nome and _row_minutes(row) > 0:
                    locked_work_days.add(d)
        if len(locked_work_days) > max_work_days:
            issues.append(_v46_issue('ERROR', 'RIPOSI MINIMI', 'TURNI_BLOCCATI_SUPERANO_RIPOSI_MINIMI', 'I turni già bloccati fanno lavorare più giorni di quelli consentiti dai riposi minimi.', dipendente=nome, riposi_min=riposi_min, max_giorni_lavorabili=max_work_days, giorni_lavoro_bloccati=sorted(locked_work_days)))
        try:
            target_h = float(_diag_employee_theoretical(data, e, frozen_days).get('effective_hours_target', 0) or 0)
        except Exception:
            target_h = float(e.get('fte') or 0)
        max_hours_by_rest = max_work_days * max_turno_h
        if target_h > max_hours_by_rest + 0.01:
            issues.append(_v46_issue('ERROR', 'RIPOSI MINIMI', 'ORE_TARGET_INCOMPATIBILI_CON_RIPOSI_MINIMI', 'Monte ore netto superiore alla capacità massima rispettando i riposi minimi.', dipendente=nome, riposi_min=riposi_min, target_ore=round(target_h,2), max_ore_con_riposi=round(max_hours_by_rest,2), max_turno_giornaliero_h=max_turno_h))
    return issues


def _v46_preflight_diagnostics(data):
    diag = {
        'version': _V46_VERSION,
        'critical_errors': [],
        'warnings': [],
        'areas': {},
        'summary': {},
        'capacity_precheck': {},
        'employee_feasibility': {},
        'manual_locked_conflicts': {},
        'recommendations': []
    }
    issues = []
    try:
        issues.extend(_v46_validate_input_schema(data))
        issues.extend(_v46_validate_presidio_min_max(data))
    except Exception as ex:
        issues.append(_v46_issue('ERROR', 'DIAGNOSTICA', 'ERRORE_PREFLIGHT_SCHEMA', 'Errore nella diagnostica input schema.', dettaglio=str(ex)))

    has_format_errors = any(i.get('severity') == 'ERROR' and i.get('tipo') in {'ORARIO_FORMATO_INVALIDO','SEGMENTO_INCOMPLETO','USCITA_PRIMA_DI_ENTRATA','APERTURA_MINUTI_INVALIDA','APERTURA_CHIUSURA_INCOERENTI'} for i in issues)
    if not has_format_errors:
        try:
            gran, slots, hard_min, curve, day_slots, open_ranges = _build_slot_grid(data)
            issues.extend(_v46_validate_fixed_week_templates(data, slots, day_slots, open_ranges))
            issues.extend(_v46_validate_riposi_hard(data))
            cap = _diag_precheck_capacity(data, slots, hard_min, day_slots, open_ranges)
            diag['capacity_precheck'] = cap
            for r in cap.get('global_hard_min_deficits') or []:
                issues.append(_v46_issue('ERROR', 'PRESIDIO GENERALE', 'PRESIDIO_MINIMO_NON_COPRIBILE', 'Minimo presidio generale superiore agli eligibili nella fascia.', giorno=r.get('giorno'), ora=r.get('ora'), richiesti=r.get('richiesti'), eligibili=r.get('eligibili'), deficit=r.get('deficit'), nomi_eligibili=r.get('nomi_eligibili')))
            for r in cap.get('group_hard_min_deficits') or []:
                issues.append(_v46_issue('ERROR', 'REPARTI/GRUPPI', 'PRESIDIO_REPARTO_NON_COPRIBILE', 'Minimo reparto/cassa superiore agli eligibili nella fascia.', gruppo=r.get('gruppo'), giorno=r.get('giorno'), ora=r.get('ora'), richiesti=r.get('richiesti'), eligibili=r.get('eligibili'), deficit=r.get('deficit'), nomi_eligibili=r.get('nomi_eligibili')))
            for r in cap.get('key_precheck_deficits') or []:
                issues.append(_v46_issue('ERROR', 'CHIAVI', 'CHIAVI_NON_COPRIBILI', 'Richiesta chiavi non copribile nella fascia.', tipo_chiavi=r.get('tipo'), giorno=r.get('giorno'), ora=r.get('ora'), richiesti=r.get('richiesti'), eligibili=r.get('eligibili'), deficit=r.get('deficit'), nomi_eligibili=r.get('nomi_eligibili')))
            try:
                diag['employee_feasibility'] = _diag_employee_feasibility(data, slots, day_slots, open_ranges)
                for r in (diag['employee_feasibility'].get('critical') or []):
                    issues.append(_v46_issue('ERROR', 'DIPENDENTI / MONTE ORE', 'DIPENDENTE_NON_FATTIBILE', 'Dipendente con combinazione ore/template non fattibile secondo precheck.', dipendente=r.get('dipendente'), dettagli=r))
            except Exception as ex:
                issues.append(_v46_issue('WARN', 'DIPENDENTI / MONTE ORE', 'ERRORE_DIAGNOSTICA_DIPENDENTI', 'Errore nella diagnostica dipendenti.', dettaglio=str(ex)))
            try:
                diag['manual_locked_conflicts'] = _diag_manual_locked_rest_conflicts(data, slots)
                for r in (diag['manual_locked_conflicts'].get('violations') or []):
                    issues.append(_v46_issue('ERROR', 'CALENDARIO/TURNI BLOCCATI', 'TURNO_BLOCCATO_INCOERENTE', 'Turno bloccato/manuale/fisso viola un vincolo hard.', dettagli=r))
            except Exception as ex:
                issues.append(_v46_issue('WARN', 'CALENDARIO/TURNI BLOCCATI', 'ERRORE_DIAGNOSTICA_TURNI_BLOCCATI', 'Errore nella diagnostica turni bloccati.', dettaglio=str(ex)))
        except Exception as ex:
            issues.append(_v46_issue('ERROR', 'DIAGNOSTICA', 'ERRORE_PREFLIGHT_CAPACITA', 'Errore nella diagnostica capacità/pre-solve.', dettaglio=str(ex), traceback=_v46_traceback.format_exc(limit=6)))
    else:
        diag['recommendations'].append('Correggere prima gli orari in formato non valido: finché un campo non è HH:MM il solver non deve partire.')

    # Il preflight deve rispettare le stesse modalità HARD/SOFT/OFF del modello.
    # Le analisi restano visibili, ma una regola SOFT/OFF non può impedire l'avvio.
    vin = (data.get('config', {}) or {}).get('vincoli') or {}
    def mode_pre(name, default='hard'):
        return str(vin.get(name, default) or default).strip().lower()
    groups_by_name = {
        str(g.get('nome','')).strip().upper(): g
        for g in (data.get('gruppi_presidio') or [])
    }
    for it in issues:
        if it.get('severity') != 'ERROR':
            continue
        area, tipo = it.get('area',''), it.get('tipo','')
        relax = False
        if area == 'RIPOSI MINIMI' and (
            mode_pre('riposi_minimi') != 'hard' or mode_pre('max_ore_giorno') != 'hard'
        ):
            relax = True
        elif area == 'DIPENDENTI / MONTE ORE' and (
            mode_pre('ore_contrattuali') != 'hard'
            or mode_pre('max_ore_giorno') != 'hard'
            or mode_pre('min_ore_turno') != 'hard'
            or mode_pre('riposi_minimi') != 'hard'
            or mode_pre('min_parte_spezzato') != 'hard'
            or mode_pre('max_pausa_spezzato') != 'hard'
            or mode_pre('no_spezzato_sotto_6h') != 'hard'
        ):
            relax = True
        elif area == 'TEMPLATE FISSI A/B/C' and any(
            mode_pre(k) != 'hard'
            for k in ('max_ore_giorno','min_ore_turno','min_parte_spezzato','max_pausa_spezzato','no_spezzato_sotto_6h')
        ):
            relax = True
        elif area == 'PRESIDIO GENERALE' and mode_pre('presidio_min_gen') != 'hard':
            relax = True
        elif area == 'REPARTI/GRUPPI':
            gd = groups_by_name.get(str(it.get('gruppo','')).strip().upper(), {})
            is_cash = bool(gd.get('solo_cassa')) or str(it.get('gruppo','')).strip().upper() == 'CASSA'
            relax = mode_pre('cassa' if is_cash else 'presidio_min_rep') != 'hard'
        elif area == 'CHIAVI':
            key_type = str(it.get('tipo_chiavi') or tipo).upper()
            relax = (
                ('APERTURA' in key_type and mode_pre('chiavi_apertura') != 'hard')
                or ('CHIUSURA' in key_type and mode_pre('chiavi_chiusura') != 'hard')
            )
        elif area == 'PRESIDIO MIN/MAX' and tipo == 'MASSIMO_INFERIORE_AL_MINIMO':
            relax = mode_pre('presidio_max_gen', 'soft') != 'hard' or mode_pre('presidio_min_gen') != 'hard'
        elif area == 'CALENDARIO/TURNI BLOCCATI' and tipo == 'TURNO_BLOCCATO_INCOERENTE':
            relax = any(
                mode_pre(k) != 'hard'
                for k in ('riposo_11h','max_ore_giorno','min_ore_turno','min_parte_spezzato','max_pausa_spezzato')
            )
        if relax:
            it['severity'] = 'WARN'
            it['modalita_regola'] = 'SOFT/OFF: diagnostica non bloccante'

    by_area = defaultdict(list)
    for it in issues:
        by_area[it.get('area','ALTRO')].append(it)
    diag['areas'] = {k: v for k, v in by_area.items()}
    diag['critical_errors'] = [i for i in issues if i.get('severity') == 'ERROR']
    diag['warnings'] = [i for i in issues if i.get('severity') != 'ERROR']
    diag['summary'] = {
        'critical_errors': len(diag['critical_errors']),
        'warnings': len(diag['warnings']),
        'by_area': {k: {'errors': sum(1 for x in v if x.get('severity') == 'ERROR'), 'warnings': sum(1 for x in v if x.get('severity') != 'ERROR')} for k, v in diag['areas'].items()}
    }
    if diag['critical_errors']:
        # Raccomandazioni ordinate per impatto operativo.
        areas = diag['summary']['by_area']
        if areas.get('DATI ORARI') or areas.get('DB TURNI') or areas.get('CALENDARIO/TURNI BLOCCATI'):
            diag['recommendations'].append('Correggere i campi orario indicati: dipendente/giorno/turno/campo/valore sono riportati nel dettaglio.')
        if areas.get('PRESIDIO GENERALE') or areas.get('PRESIDIO MIN/MAX'):
            diag['recommendations'].append('Controllare presidio min/max per giorno e fascia: se min > eligibili o max < min, il modello è impossibile.')
        if areas.get('REPARTI/GRUPPI'):
            diag['recommendations'].append('Controllare minimi reparto/cassa per fascia e abilitazioni dipendenti nel DB.')
        if areas.get('TEMPLATE FISSI A/B/C'):
            diag['recommendations'].append('Per i fissi: compilare A/B/C coerenti oppure rendere flessibile il dipendente nella settimana.')
        if areas.get('RIPOSI MINIMI'):
            diag['recommendations'].append('Ridurre turni bloccati o monte ore, oppure aumentare giorni lavorabili: riposi_min è hard.')
        if areas.get('CHIAVI'):
            diag['recommendations'].append('Chiavi obbligatorie: abilitare «Chiavi apertura/chiusura» per almeno una persona disponibile in Dipendenti, oppure disattivare la regola in Regole › Cassa e chiavi.')
    else:
        diag['recommendations'].append('Preflight senza errori critici: se il solver fallisce, guardare failure_analysis e employee_feasibility.')
    return diag


def _v46_input_error_output(data, preflight, solution_label='A'):
    critical = preflight.get('critical_errors') or []
    fa = {
        'status': 'INPUT_ERROR',
        'reason': 'PREFLIGHT_CRITICAL_ERRORS',
        'lettura': 'Il solver non è stato avviato perché il JSON contiene errori bloccanti. Correggere le righe indicate e riesportare il file.',
        'cause_probabili': [],
        'azioni_consigliate_prioritarie': preflight.get('recommendations', []),
        'dettagli': {'preflight': preflight},
        'esempi_correzione': []
    }
    for area, rows in (preflight.get('areas') or {}).items():
        errs = [r for r in rows if r.get('severity') == 'ERROR']
        if errs:
            fa['cause_probabili'].append({'area': area, 'problema': f'{len(errs)} errore/i bloccante/i', 'righe': errs[:50]})
    return {
        'week_start': data.get('week_start',''),
        'solver_status': 'INPUT_ERROR',
        'solver_solution_mode': solution_label,
        'solver_runtime_s': 0,
        'solver_time_limit_s': 0,
        'straordinario_sbloccato': False,
        'straordinario_totale_solver_h': 0,
        'turni': {d: [] for d in DAYS},
        'stats': {},
        'warnings': ['INPUT_ERROR: il solver non è partito. Leggi solver_diagnostics.json -> preflight.critical_errors.'],
        'diagnostics': {
            'version': _V46_VERSION,
            'execution': {
                'solver_status': 'INPUT_ERROR',
                'message': 'Errore input prima del solve. Nessuna soluzione calcolata.',
                'is_feasible': False,
                'is_optimal': False,
                'time_limit_hit': False,
            },
            'summary': preflight.get('summary', {}),
            'preflight': preflight,
            'failure_analysis': fa,
            'recommendations': preflight.get('recommendations', [])
        }
    }


def _v46_exception_output(data, ex, preflight=None, solution_label='A'):
    tb = _v46_traceback.format_exc(limit=12)
    msg = str(ex)
    return {
        'week_start': data.get('week_start','') if isinstance(data, dict) else '',
        'solver_status': 'RUNTIME_ERROR',
        'solver_solution_mode': solution_label,
        'solver_runtime_s': 0,
        'solver_time_limit_s': 0,
        'straordinario_sbloccato': False,
        'straordinario_totale_solver_h': 0,
        'turni': {d: [] for d in DAYS},
        'stats': {},
        'warnings': [f'RUNTIME_ERROR: {msg}. Leggi solver_diagnostics.json -> failure_analysis.dettagli.traceback.'],
        'diagnostics': {
            'version': _V46_VERSION,
            'execution': {
                'solver_status': 'RUNTIME_ERROR',
                'message': 'Errore tecnico durante il solve o la diagnostica. Il traceback è salvato nei dettagli.',
                'is_feasible': False,
                'is_optimal': False,
                'time_limit_hit': False,
            },
            'summary': {'runtime_error': 1, 'critical_errors': len((preflight or {}).get('critical_errors') or [])},
            'preflight': preflight or {},
            'failure_analysis': {
                'status': 'RUNTIME_ERROR',
                'reason': type(ex).__name__,
                'lettura': 'Errore tecnico intercettato: ora non si perde più nel traceback di Colab. Usa dettagli.traceback e gli eventuali errori preflight per correggere.',
                'cause_probabili': [{'area': 'ERRORE TECNICO', 'problema': msg}],
                'azioni_consigliate_prioritarie': [
                    'Aprire solver_diagnostics.json e cercare failure_analysis.dettagli.traceback.',
                    'Se nel preflight ci sono ORARIO_FORMATO_INVALIDO o template incoerenti, correggere prima quelli.',
                    'Se il traceback punta a un campo dati, controllare dipendente/giorno/turno indicato nel preflight.'
                ],
                'dettagli': {'exception_type': type(ex).__name__, 'exception_message': msg, 'traceback': tb},
                'esempi_correzione': []
            },
            'recommendations': ['Errore runtime intercettato: non usare il traceback Colab, usare solver_diagnostics.json.']
        }
    }


_run_scheduler_v45_base = _run_scheduler_core

def _run_scheduler_v46(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    preflight = None
    try:
        preflight = _v46_preflight_diagnostics(data)
        if preflight.get('critical_errors'):
            return _v46_input_error_output(data, preflight, solution_label=solution_label)
        out = _run_scheduler_v45_base(data, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h, solution_label=solution_label)
        # Innesta sempre il preflight anche quando il solve parte, così resta auditabile.
        out.setdefault('diagnostics', {})['preflight'] = preflight
        out.setdefault('diagnostics', {})['version'] = _V46_VERSION
        out.setdefault('diagnostics', {}).setdefault('summary', {})['preflight_critical_errors'] = 0
        out.setdefault('diagnostics', {}).setdefault('summary', {})['preflight_warnings'] = len(preflight.get('warnings') or [])
        if out.get('solver_status') not in ('OPTIMAL', 'FEASIBLE'):
            # Rendi più visibili i dettagli di capacità anche quando CP-SAT torna INFEASIBLE.
            fa = out.setdefault('diagnostics', {}).setdefault('failure_analysis', {})
            fa.setdefault('dettagli', {})['preflight'] = preflight
        return out
    except Exception as ex:
        return _v46_exception_output(data if isinstance(data, dict) else {}, ex, preflight=preflight, solution_label=solution_label)



def generate_pdf_report(result, output_path):
    # Report speciale per input/runtime error: deve contenere subito le righe da correggere.
    if result.get('solver_status') in ('INPUT_ERROR', 'RUNTIME_ERROR'):
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
        from reportlab.lib.units import cm
        c = canvas.Canvas(output_path, pagesize=A4)
        width, height = A4
        y = height - 1.5*cm
        left = 1.5*cm
        def page():
            nonlocal y
            c.showPage(); y = height - 1.5*cm
        def line(txt, size=9, bold=False, dy=0.45*cm, max_chars=105):
            nonlocal y
            if y < 1.4*cm:
                page()
            c.setFont('Helvetica-Bold' if bold else 'Helvetica', size)
            txt = str(txt)
            while len(txt) > max_chars:
                cut = txt.rfind(' ', 0, max_chars)
                if cut < 20: cut = max_chars
                c.drawString(left, y, txt[:cut]); y -= dy
                txt = txt[cut:].lstrip()
                if y < 1.4*cm: page(); c.setFont('Helvetica-Bold' if bold else 'Helvetica', size)
            c.drawString(left, y, txt); y -= dy
        diag = result.get('diagnostics') or {}
        pre = diag.get('preflight') or {}
        line(f"Presidio Scheduler - Diagnostica errore settimana {result.get('week_start','')}", size=13, bold=True, dy=0.65*cm)
        line(f"Stato: {result.get('solver_status')}", bold=True)
        line('Il solver non ha prodotto una soluzione. Correggere le righe sotto e riesportare il JSON.', bold=True)
        line('Sintesi: ' + json.dumps(pre.get('summary', diag.get('summary', {})), ensure_ascii=False))
        line('Azioni prioritarie:', bold=True)
        for r in diag.get('recommendations', []) or []:
            line('- ' + r)
        line('Errori bloccanti principali:', bold=True)
        for i, err in enumerate((pre.get('critical_errors') or [])[:120], 1):
            line(f"{i}. [{err.get('area')}] {err.get('tipo')} | {err.get('messaggio')} | dettaglio={{{', '.join(f'{k}={v}' for k,v in err.items() if k not in ('severity','area','tipo','messaggio'))}}}")
        if result.get('solver_status') == 'RUNTIME_ERROR':
            fa = diag.get('failure_analysis') or {}
            det = fa.get('dettagli') or {}
            line('Errore runtime:', bold=True)
            line(det.get('exception_message',''))
            line('Traceback salvato nel JSON diagnostico.', bold=True)
        c.save()
        return
    return _generate_pdf_report_v45_base(result, output_path)



# ═══════════════════════════════════════════════════════════════════════
# v63 CONSOLIDAMENTO — normalizzazione regole e payload v62/v63
# ═══════════════════════════════════════════════════════════════════════
_V63_SOLVER_VERSION = 'v80_COPERTURA_REPARTI'
_run_scheduler_v63_base = _run_scheduler_v46

def _v63_mode(v, default='hard'):
    v = str(v or default).strip().lower()
    return v if v in ('hard','soft','off') else default

def _v63_prepare_data(data):
    d = copy.deepcopy(data or {})
    cfg = d.setdefault('config', {})
    rules = cfg.get('rules_v61') or cfg.get('rules_v63') or d.get('rules_v61') or {}
    modes = rules.get('vincoli') or {}
    # Regole di sicurezza non rilassabili: un'assenza approvata o una formazione
    # fuori PV non può diventare copertura per effetto di un click SOFT/OFF.
    for safety_rule in ('indisponibilita','ferie_malattia_permessi','formazione_fuori_pv'):
        modes[safety_rule] = 'hard'  # dati certi. D-408: riposo tra turni e ore di fila seguono Regole (valore e livello)
    # D-408: fino alla 98.8 il riposo tra turni restava obbligatorio qualunque valore ci fosse nel file; vale la scelta di
    # Regole solo nei file scritti dalla versione che la rispetta (rules_v61.meta.v408).
    if not (rules.get('meta') or {}).get('v408'):
        modes['riposo_11h'] = 'hard'
    limits = rules.get('limiti') or {}
    cfg['rules_v61'] = rules
    vin = cfg.setdefault('vincoli', {})
    mapping = {
        'ore_contrattuali':'ore_contrattuali','max_ore_giorno':'max_ore_giorno',
        'min_ore_turno':'min_ore_turno','riposo_11h':'riposo_11h','riposi_minimi':'riposi_minimi',
        'riposi_consecutivi':'riposi_consecutivi','max_giorni_consecutivi':'max_giorni_consecutivi',
        'no_spezzato_sotto_6h':'no_spezzato_sotto_6h','max_ore_continue':'max_ore_continue','regole_pausa':'regole_pausa','max_spezzati_sett':'max_spezzati_sett',
        'min_parte_spezzato':'min_parte_spezzato','max_pausa_spezzato':'max_pausa_spezzato',
        'parti_turno_con_pausa':'parti_turno_con_pausa','tipologie_settimana':'tipologie_settimana',
        'presidio_min_generale':'presidio_min_gen','presidio_max_generale':'presidio_max_gen',
        'presidio_target_curva':'presidio_target_curva','presidio_min_reparto':'presidio_min_rep',
        'presidio_target_reparto':'target_rep','fallback_reparto':'fallback_reparto',
        'cassa_min':'cassa','cassa_max_ore_persona':'cassa_max_ore_persona',
        'chiavi_apertura':'chiavi_apertura','chiavi_chiusura':'chiavi_chiusura',
        'turni_manual_locked':'turni_manual_locked','turni_manual_preferred':'turni_manual_preferred',
        'equita_chiusure':'equita_chiusure','equita_weekend':'equita_weekend','equita_spezzati':'equita_spezzati',
        'stabilita_post_pubblicazione':'stabilita_post_pubblicazione'
    }
    for src,dst in mapping.items():
        if src in modes:
            vin[dst] = _v63_mode(modes[src], 'soft' if src.startswith('equita_') else 'hard')
    # Limiti numerici realmente trasferiti al modello.
    if 'max_ore_giorno' in limits: cfg['max_turno_min'] = int(round(float(limits['max_ore_giorno'])*60))
    if 'min_ore_turno' in limits: cfg['min_turno_min'] = int(round(float(limits['min_ore_turno'])*60))
    if 'min_parte_spezzato_h' in limits: cfg['min_parte_spezzato_min'] = int(round(float(limits['min_parte_spezzato_h'])*60))
    if 'min_pausa_spezzato_h' in limits: cfg['min_pausa_spezzato_min'] = int(round(float(limits['min_pausa_spezzato_h'])*60))
    if 'max_pausa_spezzato_h' in limits: cfg['max_pausa_spezzato_min'] = int(round(float(limits['max_pausa_spezzato_h'])*60))
    if 'pausa_ccnl_min' in limits: cfg['pausa_ccnl_min'] = int(limits['pausa_ccnl_min'])
    if 'pausa_breve_max_min' in limits: cfg['pausa_breve_max_min'] = int(limits['pausa_breve_max_min'])
    for _k in ('chiusure', 'aperture', 'mattine', 'pomeriggi'):
        if f'max_{_k}_sett' in limits: cfg[f'max_{_k}_sett'] = _to_int(limits[f'max_{_k}_sett'], 0)
    if 'max_spezzati_sett' in limits: cfg['max_spezzati_lunghi_sett'] = int(limits['max_spezzati_sett'])
    if 'max_ore_continue_h' in limits: cfg['max_continuo_min'] = int(round(float(limits['max_ore_continue_h'] or 6)*60))
    if 'spezzato_min_ore_giorno' in limits: cfg['spezzato_min_giorno_min'] = int(round(float(limits['spezzato_min_ore_giorno'] or 6)*60))
    if 'riposo_tra_turni_h' in limits: cfg['riposo_tra_turni_min'] = int(round(float(limits['riposo_tra_turni_h'])*60))
    if 'apertura_min_chiavi' in limits: cfg['apertura_min_chiavi'] = int(limits['apertura_min_chiavi'])
    if 'chiusura_min_chiavi' in limits: cfg['chiusura_min_chiavi'] = int(limits['chiusura_min_chiavi'])
    # OFF: neutralizza il relativo hard constraint senza alterare gli altri.
    if _v63_mode(modes.get('riposo_11h'),'hard') == 'off': cfg['riposo_tra_turni_min'] = 0
    if _v63_mode(modes.get('max_pausa_spezzato'),'hard') == 'off': cfg['max_pausa_spezzato_min'] = 24*60
    if _v63_mode(modes.get('min_parte_spezzato'),'hard') == 'off': cfg['min_parte_spezzato_min'] = max(15,int(cfg.get('gran_slot',15) or 15))
    if _v63_mode(modes.get('max_spezzati_sett'),'soft') == 'off': cfg['max_spezzati_lunghi_sett'] = 7
    if _v63_mode(modes.get('chiavi_apertura'),'hard') == 'off': cfg['apertura_min_chiavi'] = 0
    if _v63_mode(modes.get('chiavi_chiusura'),'hard') == 'off': cfg['chiusura_min_chiavi'] = 0
    if _v63_mode(modes.get('presidio_min_generale'),'hard') == 'off':
        cfg['presidio_min_default'] = 0
        cfg['presidio_min_fasce'] = {day:{} for day in DAYS}
        d['presidio_min'] = {day:{} for day in DAYS}
    if _v63_mode(modes.get('presidio_min_reparto'),'hard') == 'off':
        for g in d.get('gruppi_presidio') or []:
            if not (g.get('solo_cassa') or str(g.get('nome','')).upper() == 'CASSA') and _group_mode_v95(g, '') not in ('hard', 'soft'):
                g['min'] = 0; g['min_persone'] = 0; g['presidio_ore'] = {}; g['vincolo_min_attivo'] = False
    if _v63_mode(modes.get('cassa_min'),'hard') == 'off':
        for g in d.get('gruppi_presidio') or []:
            if (g.get('solo_cassa') or str(g.get('nome','')).upper() == 'CASSA') and _group_mode_v95(g, '') not in ('hard', 'soft'):
                g['min'] = 0; g['min_persone'] = 0; g['presidio_ore'] = {}; g['vincolo_min_attivo'] = False
    if _v63_mode(modes.get('riposi_minimi'),'hard') == 'off':
        for emp in d.get('dipendenti') or []: emp['riposi_min'] = 0
    else:
        # v91 (T-50): «Riposi minimi full time / part time» della pagina Regole. Il riposo richiesto e' il maggiore
        # tra quello del contratto (7 - giorni) e quello della regola; full time = ore contratto >= ore_full_time.
        ft_h = float(cfg.get('ore_full_time', 40) or 40)
        for emp in d.get('dipendenti') or []:
            key = 'min_riposi_ft' if float(emp.get('fte', 0) or 0) >= ft_h - 1e-6 else 'min_riposi_pt'
            if key in limits:
                emp['_v91_riposi_regola'] = max(0, min(6, _to_int(limits.get(key), 0)))
    if limits.get('riposi_consecutivi_preferiti') is False:
        vin['riposi_consecutivi'] = 'off'
    if 'straordinario_b_step_h' in limits:
        cfg['straordinario_b_step_min'] = max(0, int(round(float(limits.get('straordinario_b_step_h') or 0) * 60)))
    if _v63_mode(modes.get('indisponibilita'),'hard') == 'off':
        d['fasce_orarie_indisp'] = {}; d['indisponibilita_settimana'] = {}
        for emp in d.get('dipendenti') or []: emp['indisponibile_settimana'] = []; emp['fasce_orarie_indisp'] = {}
    locked_mode = _v63_mode(modes.get('turni_manual_locked'),'hard')
    if locked_mode == 'soft':
        preferred = copy.deepcopy(d.get('turni_manual_preferred') or {})
        for day, rows in (d.get('turni_manual_locked') or {}).items():
            preferred.setdefault(day, []).extend(copy.deepcopy(rows or []))
        d['turni_manual_preferred'] = preferred
        d['turni_manual_locked'] = {}
    elif locked_mode == 'off':
        # OFF significa davvero ignorare il lock: non deve diventare neppure una
        # preferenza implicita. Le preferenze esplicite restano invece intatte.
        d['turni_manual_locked'] = {}
    cfg['v63_effective_modes'] = {k:_v63_mode(v,'soft' if k.startswith('equita_') else 'hard') for k,v in modes.items()}

    # v69: i driver promozioni/traffico/turismo/eventi modificano il target SOFT
    # per singolo giorno. Il presidio minimo HARD resta separato e non viene ridotto.
    # Se il payload non contiene i fattori giornalieri, resta valida la compatibilità
    # v68 con un unico fattore settimanale.
    try:
        weekly_factor = float(cfg.get('demand_factor_v68', cfg.get('demand_factor_v67', 1.0)) or 1.0)
    except Exception:
        weekly_factor = 1.0
    weekly_factor = max(0.50, min(2.00, weekly_factor))
    raw_daily = cfg.get('demand_factors_daily_v69') or {}
    daily_factors = {}
    for day in DAYS:
        try:
            day_factor = float(raw_daily.get(day, weekly_factor) or weekly_factor)
        except Exception:
            day_factor = weekly_factor
        daily_factors[day] = max(0.50, min(2.00, day_factor))
    for day, values in (d.get('presidio') or {}).items():
        if not isinstance(values, dict):
            continue
        factor = daily_factors.get(day, weekly_factor)
        if abs(factor - 1.0) <= 1e-9:
            continue
        for key, value in list(values.items()):
            if key == '_min_default':
                continue
            try:
                values[key] = round(max(0.0, float(value) * factor), 3)
            except Exception:
                pass
    cfg['demand_factor_effective_v68'] = weekly_factor
    cfg['demand_factors_daily_effective_v69'] = daily_factors
    cfg['demand_drivers_effective_v68'] = copy.deepcopy(cfg.get('demand_drivers_v68') or cfg.get('demand_drivers_v67') or {})
    cfg['demand_drivers_daily_effective_v69'] = copy.deepcopy(cfg.get('demand_drivers_daily_v69') or {})
    cfg['wfm_calibration_effective_v69'] = copy.deepcopy(cfg.get('wfm_calibration_v69') or {})
    d['solver_engine_version'] = _V63_SOLVER_VERSION
    return d

def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    prepared = _v63_prepare_data(data)
    out = _run_scheduler_v63_base(prepared, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h, solution_label=solution_label)
    out['solver_engine_version'] = _V63_SOLVER_VERSION
    out.setdefault('diagnostics', {})['v63_effective_modes'] = (prepared.get('config') or {}).get('v63_effective_modes', {})
    out.setdefault('diagnostics', {})['rotazioni_v63_loaded'] = bool(prepared.get('rotazioni_v62') or prepared.get('rotazioni_v63'))
    out.setdefault('diagnostics', {})['demand_factor_effective_v68'] = (prepared.get('config') or {}).get('demand_factor_effective_v68', 1.0)
    out.setdefault('diagnostics', {})['demand_factors_daily_effective_v69'] = (prepared.get('config') or {}).get('demand_factors_daily_effective_v69', {})
    out.setdefault('diagnostics', {})['demand_drivers_effective_v68'] = (prepared.get('config') or {}).get('demand_drivers_effective_v68', {})
    out.setdefault('diagnostics', {})['demand_drivers_daily_effective_v69'] = (prepared.get('config') or {}).get('demand_drivers_daily_effective_v69', {})
    out.setdefault('diagnostics', {})['wfm_calibration_effective_v69'] = (prepared.get('config') or {}).get('wfm_calibration_effective_v69', {})
    out.setdefault('diagnostics', {})['priorita_effettive_v71'] = _effective_priorities(prepared.get('config') or {})
    out.setdefault('diagnostics', {})['min_pausa_spezzato_effettiva_min_v71'] = _effective_split_pause_min(prepared.get('config') or {})
    return out


# ═══════════════════════════════════════════════════════════════════════
# v72 — SOLUZIONE A SEMPRE DISPONIBILE E ORE ASSENZA NORMALIZZATE
# ═══════════════════════════════════════════════════════════════════════

def _v72_date_for_day(week_start, day):
    try:
        base = datetime.date.fromisoformat(str(week_start))
        return (base + datetime.timedelta(days=DAYS.index(day))).isoformat()
    except Exception:
        return ''


def _v72_calendar_events_current_week(data, employee_name):
    calendar = data.get('calendar_v63') or data.get('calendar_v62') or {}
    years = calendar.get('ferie_annuali') or {}
    out = {}
    for day in DAYS:
        key = _v72_date_for_day(data.get('week_start'), day)
        if not key:
            continue
        event = ((years.get(key[:4]) or {}).get(employee_name) or {}).get(key)
        if isinstance(event, dict):
            out[day] = event
    return out


_V73_PARTIAL_PAID_TYPES = {'PERMESSO_ORE', 'PERMESSO_PARZIALE'}
_V73_PARTIAL_BLOCK_TYPES = {'INDISP_ORARIA', 'VINCOLO_PIANIF'}


def _v73_time_range(item):
    if not isinstance(item, dict):
        return None
    try:
        start = _parse_time(item.get('dal'))
        end = _parse_time(item.get('al'))
    except Exception:
        return None
    if start is None or end is None or end <= start:
        return None
    return start, end


def _v73_ranges_from_event(event):
    if not isinstance(event, dict):
        return []
    raw = event.get('fasce_orarie')
    if not isinstance(raw, list) or not raw:
        raw = (
            [{'dal': event.get('fascia_dal'), 'al': event.get('fascia_al')}]
            if event.get('fascia_dal') or event.get('fascia_al')
            else []
        )
    out = []
    for item in raw:
        parsed = _v73_time_range(item)
        if parsed is not None:
            out.append((parsed[0], parsed[1], str(item.get('tipo') or event.get('tipo') or '').lower()))
    return out


def _v73_merge_ranges(ranges):
    normalized = sorted(
        [(int(a), int(b), str(kind or '').lower()) for a, b, kind in ranges if b > a],
        key=lambda item: (item[0], item[1], item[2]),
    )
    merged = []
    for start, end, kind in normalized:
        if merged and merged[-1][2] == kind and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end), kind)
        else:
            merged.append((start, end, kind))
    return merged


def _v73_is_partial_calendar_event(event):
    if not isinstance(event, dict):
        return False, False
    raw_type = str(event.get('tipo', '') or '').strip().upper()
    request_kind = str(event.get('tipo_richiesta', '') or '').strip().lower()
    has_range = bool(_v73_ranges_from_event(event))
    approved_request = raw_type == 'PERM.RICHIES.' and str(
        event.get('stato', '') or ''
    ).strip().lower() in ('approvato', 'approvata', 'approved')
    paid = (
        raw_type in _V73_PARTIAL_PAID_TYPES
        or (raw_type == 'PERMESSO' and (has_range or request_kind not in ('', 'giorno')))
        or (approved_request and (has_range or request_kind not in ('', 'giorno')))
    )
    blocked_only = raw_type in _V73_PARTIAL_BLOCK_TYPES
    return paid or blocked_only, paid


def _v73_normalize_partial_events(data):
    """Normalizza ogni evento orario in una sola struttura consumabile dal solver.

    - permesso orario: blocca la fascia e riduce il monte ore della sua durata;
    - indisponibilita/vincolo orario: blocca la fascia e riduce zero ore;
    - fascia mancante o non valida: blocco prudenziale della giornata e warning,
      così un vecchio JSON sporco non può produrre un turno incompatibile.
    """
    warnings = []
    top_ranges = {}
    top_partial_hours = {}
    for employee in data.get('dipendenti') or []:
        name = employee.get('nome')
        if not name:
            continue
        by_day = defaultdict(list)
        invalid_days = {}
        valid_partial_days = set()

        # Mantiene e valida le fasce già trasferite dal programma.
        for day, items in (employee.get('fasce_orarie_indisp') or {}).items():
            day = str(day or '').strip().upper()
            if day not in DAYS:
                continue
            for item in items or []:
                parsed = _v73_time_range(item)
                if parsed is None:
                    invalid_days[day] = str((item or {}).get('tipo') or 'FASCIA_ORARIA').upper()
                    continue
                by_day[day].append((parsed[0], parsed[1], str((item or {}).get('tipo') or '').lower()))

        # Il calendario annuale è autoritativo anche per vecchi export incompleti.
        events = _v72_calendar_events_current_week(data, name)
        for day, event in events.items():
            is_partial, paid = _v73_is_partial_calendar_event(event)
            if not is_partial:
                continue
            ranges = _v73_ranges_from_event(event)
            if not ranges:
                invalid_days[day] = (
                    'PERMESSO_ORARIO_SENZA_FASCIA' if paid else 'INDISPONIBILITA_ORARIA_SENZA_FASCIA'
                )
                continue
            kind = 'permesso_ore' if paid else str(event.get('tipo') or 'indisp_oraria').lower()
            by_day[day].extend((start, end, kind) for start, end, _ in ranges)
            valid_partial_days.add(day)

        normalized_ranges = {}
        partial_hours = {}
        remaining_contract = max(0.0, float(employee.get('fte', 0) or 0))
        for day in DAYS:
            merged = _v73_merge_ranges(by_day.get(day, []))
            if merged:
                normalized_ranges[day] = [
                    {
                        'dal': _fmt_time(start),
                        'al': _fmt_time(end),
                        'tipo': kind or 'indisp_oraria',
                        'ore': round((end - start) / 60.0, 4) if 'permesso' in kind else 0,
                    }
                    for start, end, kind in merged
                ]
                paid_minutes = sum(end - start for start, end, kind in merged if 'permesso' in kind)
                if paid_minutes > 0:
                    hours = min(remaining_contract, paid_minutes / 60.0)
                    partial_hours[day] = round(hours, 4)
                    remaining_contract -= hours

        # Ore già dichiarate senza una fascia valida: non inventare un orario,
        # ma conserva le ore entro contratto e blocca prudentemente il giorno.
        existing_hours = employee.get('ore_assenza_parziale') or {}
        for day in DAYS:
            if day in partial_hours:
                continue
            try:
                hours = max(0.0, float(existing_hours.get(day, 0) or 0))
            except Exception:
                hours = 0.0
            if hours > 0:
                hours = min(hours, remaining_contract)
                partial_hours[day] = round(hours, 4)
                remaining_contract -= hours

        if invalid_days:
            blocked = set(employee.get('indisponibile_settimana') or [])
            details = list(employee.get('dettaglio_indisponibilita') or [])
            known_details = {
                (str(item.get('giorno', '')).upper(), str(item.get('motivo', '')).upper())
                for item in details if isinstance(item, dict)
            }
            for day, reason in invalid_days.items():
                blocked.add(day)
                if (day, reason) not in known_details:
                    details.append({'giorno': day, 'motivo': reason})
                warnings.append({
                    'tipo': 'FASCIA_ORARIA_INVALIDA_BLOCCO_GIORNATA',
                    'dipendente': name,
                    'giorno': day,
                    'motivo': reason,
                })
            employee['indisponibile_settimana'] = sorted(blocked, key=DAYS.index)
            employee['dettaglio_indisponibilita'] = details

        if valid_partial_days:
            employee['indisponibile_settimana'] = [
                day for day in (employee.get('indisponibile_settimana') or [])
                if day not in valid_partial_days
            ]
            employee['dettaglio_indisponibilita'] = [
                item for item in (employee.get('dettaglio_indisponibilita') or [])
                if str((item or {}).get('giorno', '') or '').strip().upper() not in valid_partial_days
            ]

        employee['fasce_orarie_indisp'] = normalized_ranges
        employee['ore_assenza_parziale'] = partial_hours
        top_ranges[name] = copy.deepcopy(normalized_ranges)
        top_partial_hours[name] = copy.deepcopy(partial_hours)

    data['fasce_orarie_indisp'] = top_ranges
    data['ore_assenza_parziale'] = top_partial_hours
    data['v73_partial_event_normalization'] = warnings
    return data


def _v72_reason_map_raw(employee, calendar_events=None):
    out = {}
    type_map = {
        'FERIE': 'FERIE',
        'MALATTIA': 'MALATTIA',
        'PERMESSO': 'PERMESSO',
        'PERMESSO_GIORNATA': 'PERMESSO',
        'CONGEDO': 'CONGEDO',
        'ASPETTATIVA': 'ASPETTATIVA',
        'ASSENZA': 'ASSENZA NON RETRIBUITA',
        'ALTRO': 'ASSENZA NON RETRIBUITA',
        'FESTIVITA': 'FESTIVITA',
        'FORMAZIONE': 'FORMAZIONE',
        'INDISP_GIORNATA': 'INDISPONIBILE',
        'INDISPONIBILE': 'INDISPONIBILE',
    }
    for item in employee.get('dettaglio_indisponibilita') or []:
        day = str(item.get('giorno', '') or '').strip().upper()
        reason = str(item.get('motivo', '') or '').strip().upper()
        if day in DAYS:
            out[day] = type_map.get(reason, reason or 'INDISPONIBILE')
    for day in employee.get('indisponibile_settimana') or []:
        day = str(day or '').strip().upper()
        if day in DAYS:
            out.setdefault(day, 'INDISPONIBILE')
    for day, event in (calendar_events or {}).items():
        raw_type = str(event.get('tipo', '') or '').strip().upper()
        if raw_type == 'PERM.RICHIES.':
            status = str(event.get('stato', '') or '').strip().lower()
            if status not in ('approvato', 'approvata', 'approved'):
                continue
            request_kind = str(event.get('tipo_richiesta', '') or '').strip().lower()
            if _v73_ranges_from_event(event) or request_kind not in ('', 'giorno'):
                continue
            raw_type = 'PERMESSO'
        if raw_type == 'PERMESSO' and (
            _v73_ranges_from_event(event)
            or str(event.get('tipo_richiesta', '') or '').strip().lower() not in ('', 'giorno')
        ):
            continue
        if raw_type in ('INDISP_ORARIA', 'PERMESSO_PARZIALE', 'PERMESSO_ORE', 'VINCOLO_PIANIF'):
            continue
        out[day] = type_map.get(raw_type, raw_type or out.get(day, 'INDISPONIBILE'))
    for day, hours in (employee.get('ore_lavorate_fuori_pv') or {}).items():
        try:
            if day in DAYS and float(hours or 0) > 0:
                out[day] = 'FORMAZIONE'
        except Exception:
            pass
    return out


def _v72_normalize_absence_hours(data):
    """Crea una sola fonte ore per ferie/malattia/permessi.

    Il budget di assenza e' il contratto meno formazione e permessi parziali.
    Una settimana 40h non puo' quindi diventare 48h.
    """
    paid_causes = {
        'FERIE', 'MALATTIA', 'PERMESSO', 'CONGEDO', 'ASPETTATIVA',
        'ASSENZA NON RETRIBUITA', 'FESTIVITA'
    }
    top_level = {}
    for employee in data.get('dipendenti') or []:
        name = employee.get('nome')
        if not name:
            continue
        try:
            contract = max(0.0, float(employee.get('fte', 0) or 0))
        except Exception:
            contract = 0.0
        base_days = max(1, _contract_base_days(employee))
        daily = contract / base_days if contract > 0 else 0.0
        events = _v72_calendar_events_current_week(data, name)
        reasons = _v72_reason_map_raw(employee, events)
        outside = sum(max(0.0, float(v or 0)) for v in (employee.get('ore_lavorate_fuori_pv') or {}).values())
        partial = sum(max(0.0, float(v or 0)) for v in (employee.get('ore_assenza_parziale') or {}).values())
        budget = max(0.0, contract - outside - partial)

        records = []
        for day in DAYS:
            if reasons.get(day) not in paid_causes:
                continue
            event = events.get(day) or {}
            try:
                raw_hours = max(0.0, float(event.get('ore', daily) if event else daily))
            except Exception:
                raw_hours = daily
            records.append((day, raw_hours))

        normalized = {}
        raw_total = sum(hours for _, hours in records)
        if len(records) >= base_days and raw_total > budget + 1e-6:
            # Settimana intera: distribuzione coerente col contratto, non 8h x 6.
            remaining = budget
            for day, _ in records:
                value = min(daily, remaining) if remaining > 0 else 0.0
                normalized[day] = round(value, 4)
                remaining -= value
        else:
            remaining = budget
            for day, raw_hours in records:
                value = min(raw_hours, remaining) if remaining > 0 else 0.0
                normalized[day] = round(value, 4)
                remaining -= value

        employee['ore_assenza_per_giorno'] = normalized
        top_level[name] = copy.deepcopy(normalized)
    data['ore_assenza_per_giorno'] = top_level
    return data


def _v72_sanitize_input(data):
    clean = copy.deepcopy(data or {})
    clean['solver_engine_version'] = _V63_SOLVER_VERSION
    _v73_normalize_partial_events(clean)
    _v72_normalize_absence_hours(clean)
    warnings = []
    employees = {e.get('nome'): e for e in clean.get('dipendenti') or [] if e.get('nome')}
    reasons = {
        name: _v72_reason_map_raw(emp, _v72_calendar_events_current_week(clean, name))
        for name, emp in employees.items()
    }
    absence_causes = {
        'MALATTIA', 'FERIE', 'PERMESSO', 'CONGEDO', 'ASPETTATIVA',
        'ASSENZA NON RETRIBUITA', 'FESTIVITA', 'FORMAZIONE', 'INDISPONIBILE'
    }

    for field in ('turni_esistenti', 'turni_manual_locked', 'turni_manual_preferred'):
        source = clean.get(field) or {}
        normalized_days = {}
        for day in DAYS:
            rows = []
            for original in source.get(day, []) or []:
                row = copy.deepcopy(original)
                name = row.get('nome') or row.get('dipendente')
                if not name:
                    continue
                row['data'] = _v72_date_for_day(clean.get('week_start'), day)
                cause = str(row.get('causale', '') or '').strip().upper()
                blocked_reason = (reasons.get(name) or {}).get(day, '')
                has_times = _row_minutes(row) > 0

                if cause in absence_causes and has_times:
                    for key in ('e1', 'u1', 'e2', 'u2', 'e3', 'u3', 'e4', 'u4'):
                        row[key] = ''
                    row['ore'] = 0
                    row['tipo'] = 'causale'
                    warnings.append({
                        'tipo': 'ORARIO_RIMOSSO_DA_CAUSALE',
                        'dipendente': name,
                        'giorno': day,
                        'causale': cause,
                        'origine': field,
                    })
                    has_times = False

                if blocked_reason and blocked_reason != 'TURNO_MANUALE_BLOCCATO' and has_times:
                    # Il calendario/indisponibilita e' autoritativo: un turno non
                    # puo' sopravvivere sotto un'assenza o un blocco giornata.
                    warnings.append({
                        'tipo': 'TURNO_RIMOSSO_DA_INDISPONIBILITA',
                        'dipendente': name,
                        'giorno': day,
                        'motivo': blocked_reason,
                        'origine': field,
                    })
                    continue
                rows.append(row)
            if rows:
                normalized_days[day] = rows
        clean[field] = normalized_days

    clean['v72_input_sanitization'] = warnings
    return clean


def _v72_prepare_guaranteed_a(clean_data):
    relaxed = copy.deepcopy(clean_data)
    cfg = relaxed.setdefault('config', {})
    rules = cfg.setdefault('rules_v61', {})
    modes = rules.setdefault('vincoli', {})
    cfg['vincoli_originali_rc'] = dict(modes)  # RC-01: per misurare le mancanze rispetto alle regole vere
    for key in (
        'ore_contrattuali', 'presidio_min_generale', 'presidio_min_reparto',
        'cassa_min', 'chiavi_apertura', 'chiavi_chiusura'
    ):
        modes[key] = 'soft'
    modes['presidio_target_curva'] = 'soft'
    modes['presidio_target_reparto'] = 'soft'
    cfg['a_guaranteed_mode_v72'] = True
    original_limit = float(cfg.get('tempo_max_a_s', 900) or 900)
    fallback_limit = float(cfg.get('tempo_a_garantita_v72_s', 120) or 120)
    cfg['tempo_max_a_s'] = max(5.0, min(original_limit, fallback_limit))
    if cfg.get('tempo_b_garantita_v91_s'):
        cfg['tempo_max_b_s'] = max(5.0, float(cfg['tempo_b_garantita_v91_s']))
    cfg.pop('_v91_first_tier_cap_s', None)
    strategy = cfg.setdefault('solver_strategy', {})
    strategy['stop_after_first_solution'] = False
    strategy['stop_after_first_feasible'] = False
    return _v63_prepare_data(relaxed)


def _v72_emergency_partial(prepared, strict_status):
    gran, slots, hard_min, curve, day_slots, open_ranges = _build_slot_grid(prepared)
    countable_groups = {
        str(g.get('nome', '') or '').strip().upper()
        for g in (prepared.get('gruppi_presidio') or [])
        if not g.get('escludi') and str(g.get('nome', '') or '').strip()
    }
    if not countable_groups:
        countable_groups = {
            str(e.get('gruppo_presidio', '') or '').strip().upper()
            for e in (prepared.get('dipendenti') or [])
            if str(e.get('gruppo_presidio', '') or '').strip()
        }
    active_names = [
        e.get('nome') for e in (prepared.get('dipendenti') or [])
        if e.get('nome') and not _v96_not_planned(e)
    ]
    excluded_names = [
        e.get('nome') for e in (prepared.get('dipendenti') or [])
        if e.get('nome') and _v96_not_planned(e)
    ]
    solution = {
        'active': {name: {day: [] for day in DAYS} for name in active_names},
        'excluded': excluded_names,
        'group_assignments': {name: {day: {} for day in DAYS} for name in active_names},
        'fixed_template': {},
        'fixed_template_week': {},
    }
    solve_result = {
        'status': 'PARTIAL',
        'reason': 'A_EMERGENCY_CON_MANCANZE',
        'precheck_issues': [],
        'gran': gran,
        'slots': slots,
        'hard_min': hard_min,
        'curve': curve,
        'solution': solution,
        'runtime_s': 0.0,
        'time_limit_s': 0.0,
        'allow_overtime': False,
        'mode_label': 'A_CON_MANCANZE_EMERGENZA',
        'overtime_max_h': 0.0,
    }
    out = _build_output(prepared, solve_result)
    out.setdefault('warnings', []).append(
        f'SOLUZIONE_A_EMERGENZA: il modello ottimizzato non ha restituito turni ({strict_status}); '
        'salvata comunque A con tutte le mancanze esplicite.'
    )
    return out


def _rc_key_shortages(prepared, out):
    """RC-01: chiavi obbligatorie non coperte nell'orario prodotto (A con mancanze). Prima non comparivano tra le
    mancanze: un orario senza chiavi risultava «0 segnalazioni»."""
    try:
        cfg = prepared.get('config', {}) or {}
        modes = cfg.get('vincoli_originali_rc') or ((cfg.get('rules_v61') or cfg.get('rules_v63') or {}).get('vincoli') or {})
        gran, slots, hard_min, curve, day_slots, open_ranges = _build_slot_grid(prepared)
        emps = {e.get('nome'): e for e in prepared.get('dipendenti', []) or []}
        no_key_ids = {str(b.get('id')) for b in (prepared.get('attivita_v100') or []) if b.get('apertura') is False}
        res = []
        for flag, key, tipo, first in (('chiavi_apertura', 'apertura_min_chiavi', 'CHIAVI_APERTURA', True), ('chiavi_chiusura', 'chiusura_min_chiavi', 'CHIAVI_CHIUSURA', False)):
            if str(modes.get(flag, 'hard')).lower() != 'hard':
                continue
            req = _to_int(prepared.get(key, cfg.get(key, 1)), 1)
            if req <= 0:
                continue
            for d in DAYS:
                # AU-01: primo ingresso / ultima uscita di ogni blocco continuo di presenza (anche fuori orario)
                rows = []
                for r in (out.get('turni') or {}).get(d, []) or []:
                    segs = []
                    for i in (1, 2, 3, 4):
                        a, b = _parse_time(r.get('e%d' % i)), _parse_time(r.get('u%d' % i))
                        if a is not None and b is not None and b > a:
                            segs.append((a, b))
                    if segs:
                        rows.append((r, segs))
                iv = sorted(sg for _, segs in rows for sg in segs)
                blocks = []
                for a, b in iv:
                    if blocks and a <= blocks[-1][1]:
                        blocks[-1][1] = max(blocks[-1][1], b)
                    else:
                        blocks.append([a, b])
                ds = sorted(day_slots.get(d, []))
                if not blocks and ds:
                    blocks = [[ds[0], ds[-1] + gran]]
                for a, b in blocks:
                    t = a if first else b
                    at = a if first else b - 1
                    have = 0
                    for r, segs in rows:
                        if not (emps.get(r.get('nome')) or {}).get(flag):
                            continue
                        if not any(x0 <= at < x1 for x0, x1 in segs):
                            continue
                        busy = any(_parse_time(z.get('da')) is not None and _parse_time(z.get('da')) <= at < (_parse_time(z.get('a')) or 0)
                                   and str(z.get('id')) in no_key_ids for z in (r.get('attivita') or []) if isinstance(z, dict))
                        if not busy:
                            have += 1
                    if have < req:
                        res.append({'tipo': tipo, 'giorno': d, 'ora': _fmt_time(t), 'richiesti': req, 'presenti': have})
        return res
    except Exception:
        return []


def _v72_collect_shortages(prepared, out):
    diag = out.get('diagnostics') or {}
    coverage = (diag.get('post_solve_coverage') or {}).get('hard_gap_slots') or []
    groups = (diag.get('post_solve_groups') or {}).get('deficits') or []
    employees = []
    for item in ((diag.get('employee_audit') or {}).get('employees') or []):
        if item.get('excluded_reason'):
            continue
        delta = float(item.get('delta_vs_target', 0) or 0)
        if abs(delta) >= 0.25:
            employees.append({
                'dipendente': item.get('dipendente'),
                'ore_target': item.get('ore_target_nette'),
                'ore_assegnate': item.get('ore_assegnate'),
                'ore_mancanti': round(max(0.0, -delta), 2),
                'ore_eccedenti': round(max(0.0, delta), 2),
            })
    hard_violations = (diag.get('employee_audit') or {}).get('hard_violations') or []
    keys = _rc_key_shortages(prepared, out)
    return {
        'chiavi': {'fasce_con_mancanza': len(keys), 'dettaglio': keys},
        'presidio': {
            'fasce_con_mancanza': len(coverage),
            'ore_persona_mancanti': round(sum(float(x.get('gap_hard', 0) or 0) for x in coverage) * (
                float((prepared.get('config') or {}).get('gran_slot', 15) or 15) / 60.0
            ), 2),
            'dettaglio': coverage[:120],
        },
        'reparti_cassa': {
            'fasce_con_mancanza': len(groups),
            'dettaglio': groups[:120],
        },
        'ore_dipendenti': {
            'dipendenti_con_scostamento': len(employees),
            'dettaglio': employees,
        },
        'violazioni_sicurezza_legali': {
            'totale': len(hard_violations),
            'dettaglio': hard_violations[:120],
        },
        'totale_segnalazioni': len(coverage) + len(groups) + len(employees) + len(hard_violations) + len(keys),
    }


def _v79_real_coverage(original, out):
    if not out.get('turni'):
        return out
    gran, slots, hard_min, curve, day_slots, open_ranges = _build_slot_grid(original)
    diag = out.setdefault('diagnostics', {})
    coverage = _diag_coverage_from_output(original, out, slots, hard_min, curve, day_slots, open_ranges)
    groups = _diag_group_coverage_from_output(original, out, slots, day_slots, open_ranges)
    diag['post_solve_coverage'] = coverage
    diag['post_solve_groups'] = groups
    total = sum(x.get('slot_aperti', 0) for x in coverage.get('day_summary', {}).values())
    gap = len(coverage.get('hard_gap_slots') or [])
    out.setdefault('stats', {})['_copertura'] = {
        'pct_ok': round(100.0*(total-gap)/total, 1) if total else 100.0,
        'gap_critici': gap, 'slot_totali': total,
        'fonte': 'riconteggio_su_vincoli_originali_v80'
    }
    summary = diag.setdefault('summary', {})
    summary['postsolve_hard_gap_slots'] = gap
    summary['postsolve_group_deficits'] = len(groups.get('deficits') or [])
    try:
        out['indicatori_v100'] = _v100_indicatori(original, out, coverage, groups, hard_min, curve, day_slots)
    except Exception as exc:  # gli indicatori non devono mai impedire il risultato
        out['indicatori_v100'] = {'errore': str(exc)}
    return out


# ═══════════════════════════════════════════════════════════════════════
# v96 — INDICATORI CON DEFINIZIONE VERIFICABILE (D-105, BUG-101/102)
# Ogni indicatore e' una percentuale 0-100 oppure None = «non disponibile» (mai 0 o 100 per convenzione).
#   pct_min_reale   fasce aperte con il presidio minimo generale coperto / fasce aperte
#   pct_curva       copertura dell'obiettivo commerciale: somma min(presenti, obiettivo) / somma obiettivo (persone x fascia).
#                   None se nessuna fascia ha un obiettivo sopra il minimo (obiettivo commerciale non significativo): prima
#                   valeva 100% anche quando l'obiettivo coincideva con il minimo (collaudo Ravenna).
#   pct_mt          stessa misura sulle sole fasce Money Time lette dal motore (None se nessuna)
#   pct_reparti     fasce di reparto con il minimo coperto / fasce di reparto controllate
#   pct_ore_esatte  dipendenti con ore assegnate = ore dovute (+-15 min) / dipendenti misurati
#   pct_ccnl        dipendenti senza violazioni delle regole individuali obbligatorie / dipendenti pianificati.
#                   Prima: 100 - 10 x (violazioni individuali + fasce sotto minimo + fasce di reparto scoperte): le scoperture
#                   di reparto (69 fasce nel collaudo) portavano a 0% una «compliance CCNL» senza alcuna violazione individuale.
#   score           0.40 minimo + 0.25 curva + 0.20 ore + 0.15 regole, sui soli indicatori disponibili (pesi rinormalizzati)
# ═══════════════════════════════════════════════════════════════════════
def _v100_indicatori(original, out, coverage, groups, hard_min, curve, day_slots):
    def pct(num, den):
        return round(100.0 * num / den, 1) if den and den > 0 else None
    by_slot = coverage.get('by_slot') or []
    open_n = len(by_slot)
    gap_n = sum(1 for r in by_slot if r.get('gap_hard', 0) > 0)
    significant = any(float(curve[d][sl]) > float(hard_min[d][sl]) + 1e-9 for d in DAYS for sl in day_slots.get(d, set()))
    tgt = sum(float(r.get('target') or 0) for r in by_slot)
    got = sum(min(float(r.get('actual') or 0), float(r.get('target') or 0)) for r in by_slot)
    mt_set = {(d, _fmt_time(sl)) for d, sl in _v91_money_time(original, curve, hard_min, day_slots)}
    mts = [r for r in by_slot if (r.get('giorno'), r.get('ora')) in mt_set]
    mt_t = sum(float(r.get('target') or 0) for r in mts)
    mt_g = sum(min(float(r.get('actual') or 0), float(r.get('target') or 0)) for r in mts)
    gsum = (groups or {}).get('summary_by_group') or {}
    g_slots = sum(int(x.get('slot_controllati', 0) or 0) for x in gsum.values())
    g_def = sum(int(x.get('deficit_slots', 0) or 0) for x in gsum.values())
    diag = out.get('diagnostics') or {}
    emps = ((diag.get('employee_audit') or {}).get('employees') or [])
    measured = [x for x in emps if x.get('delta_vs_target') is not None and not x.get('excluded_reason')]
    exact = [x for x in measured if abs(float(x.get('delta_vs_target', 0) or 0)) < 0.26]
    viol = ((diag.get('employee_audit') or {}).get('hard_violations') or [])
    viol_names = {v.get('dipendente') or v.get('nome') for v in viol if isinstance(v, dict)}
    planned = [n for n, st in (out.get('stats') or {}).items() if not str(n).startswith('_') and isinstance(st, dict) and float(st.get('ore_assegnate', 0) or 0) > 0]
    ind = {
        'pct_min_reale': pct(open_n - gap_n, open_n),
        'pct_curva': pct(got, tgt) if significant else None,
        'pct_mt': pct(mt_g, mt_t) if (significant and mts) else None,
        'pct_reparti': pct(g_slots - g_def, g_slots),
        'pct_ore_esatte': pct(len(exact), len(measured)),
        'pct_ccnl': pct(len(planned) - len(viol_names & set(planned)), len(planned)),
    }
    weights = {'pct_min_reale': .40, 'pct_curva': .25, 'pct_ore_esatte': .20, 'pct_ccnl': .15}
    avail = {k: w for k, w in weights.items() if ind[k] is not None}
    ind['score'] = round(sum(ind[k] * w for k, w in avail.items()) / sum(avail.values()), 1) if avail else None
    ind['score_su'] = sorted(avail)
    ind['obiettivo_commerciale_significativo'] = bool(significant)
    ind['ore_persona_mancanti_obiettivo'] = round((tgt - got) * (_to_int((original.get('config') or {}).get('gran_slot', 15), 15) / 60.0), 2)
    ind['straordinario_ore'] = round(sum(float((st or {}).get('ore_straordinario_solver', 0) or 0) for n, st in (out.get('stats') or {}).items() if not str(n).startswith('_') and isinstance(st, dict)), 2)
    ind['non_disponibili'] = sorted(k for k in ('pct_min_reale', 'pct_curva', 'pct_mt', 'pct_reparti', 'pct_ore_esatte', 'pct_ccnl') if ind[k] is None)
    if not significant:
        ind['avviso'] = ('Obiettivo commerciale non significativo: in tutte le fasce coincide con il presidio minimo. '
                         'La copertura della curva non e\' misurabile e non viene dichiarata.')
    return ind


def _v72_decorate(prepared, out, strict_status=None, fallback_used=False):
    out['solver_engine_version'] = _V63_SOLVER_VERSION
    out['solver_input_id'] = prepared.get('solver_input_id') or prepared.get('input_id') or ''
    out['app_input_version'] = prepared.get('app_version') or ''
    out['solution_a_always_v72'] = True
    out['solution_a_always_v73'] = True
    out['rotation_memory_v74'] = True
    out['strict_solver_status'] = strict_status
    out['a_con_mancanze'] = bool(fallback_used)
    out.setdefault('diagnostics', {})['v63_effective_modes'] = (prepared.get('config') or {}).get('v63_effective_modes', {})
    out.setdefault('diagnostics', {})['v72_input_sanitization'] = prepared.get('v72_input_sanitization') or []
    out.setdefault('diagnostics', {})['v73_partial_event_normalization'] = prepared.get('v73_partial_event_normalization') or []
    out.setdefault('diagnostics', {})['solver_input_id'] = out['solver_input_id']
    out.setdefault('diagnostics', {})['rotazioni_v63_loaded'] = bool(prepared.get('rotazioni_v62') or prepared.get('rotazioni_v63'))
    out.setdefault('diagnostics', {})['demand_factor_effective_v68'] = (prepared.get('config') or {}).get('demand_factor_effective_v68', 1.0)
    out.setdefault('diagnostics', {})['demand_factors_daily_effective_v69'] = (prepared.get('config') or {}).get('demand_factors_daily_effective_v69', {})
    out.setdefault('diagnostics', {})['priorita_effettive_v72'] = _effective_priorities(prepared.get('config') or {})
    out.setdefault('diagnostics', {})['min_pausa_spezzato_effettiva_min_v72'] = _effective_split_pause_min(prepared.get('config') or {})
    out['mancanze'] = _v72_collect_shortages(prepared, out) if out.get('turni') else {
        'totale_segnalazioni': 1,
        'errore': 'Nessun planning prodotto',
    }
    if not fallback_used and out.get('solver_status') in ('OPTIMAL', 'FEASIBLE'):
        cfg = prepared.get('config') or {}
        vin = cfg.get('vincoli') or {}
        d = out.get('diagnostics') or {}
        groups = _coverage_group_defs(prepared)
        hard_group_gap = any(
            _group_mode_v95(groups.get(x['gruppo'].upper(), {}), _v63_mode(vin.get('cassa' if (groups.get(x['gruppo'].upper(), {}).get('solo_cassa') or x['gruppo'].upper() == 'CASSA') else 'presidio_min_rep'), 'hard')) == 'hard'
            for x in (d.get('post_solve_groups') or {}).get('deficits', [])
        )
        hard_curve_gap = _v63_mode(vin.get('presidio_min_gen'), 'hard') == 'hard' and bool((d.get('post_solve_coverage') or {}).get('hard_gap_slots'))
        if hard_group_gap or hard_curve_gap:
            out['solver_status'] = 'PARTIAL'
            execution = d.setdefault('execution', {})
            execution.update(solver_status='PARTIAL', is_optimal=False, message='Il ricontrollo ha trovato fasce sotto un minimo obbligatorio.')
            out.setdefault('warnings', []).append(execution['message'])
    if fallback_used:
        out['solver_solution_mode'] = (
            'A_CON_MANCANZE'
            if out.get('solver_status') in ('OPTIMAL', 'FEASIBLE')
            else 'A_CON_MANCANZE_EMERGENZA'
        )
        if out.get('mancanze', {}).get('totale_segnalazioni', 0) > 0:
            out['solver_status'] = 'PARTIAL'
            out.setdefault('diagnostics', {}).setdefault('execution', {})['solver_status'] = 'PARTIAL'
            out['diagnostics']['execution']['message'] = 'PARTIAL = Soluzione A disponibile con mancanze dichiarate.'
        out.setdefault('warnings', []).insert(
            0,
            'SOLUZIONE_A_CON_MANCANZE: nessuno straordinario; assenze e indisponibilita rispettate; '
            'controllare il blocco "mancanze" prima di pubblicare.'
        )
    return out


_run_scheduler_v71_public = run_scheduler

_V91_ENGINE_BUILD = 'v91.1_PILOTA'  # build identificabile della prova pilota (T-51); protocollo invariato


# v99.8 (D-451): peso di un quarto d'ora-persona mancante di un minimo fisso. Sta sotto le attivita' obbligatorie (600) e
# sopra ogni altra voce del primo livello.
_V451_PESO = 100


def _v451_ha_minimi_fissi(data):
    """Ci sono minimi fissi (o quote) fuori dalla cassa? Solo questi si possono ridurre."""
    for g in data.get('gruppi_presidio') or []:
        if g.get('escludi') or g.get('solo_cassa') or str(g.get('nome') or '').strip().upper() == 'CASSA' or not g.get('v395'):
            continue
        for fasce in (g.get('fasce_v95') or {}).values():
            if any(_to_int((f or {}).get('obl'), 0) > 0 or (f or {}).get('pct_min') or (f or {}).get('pct_des') for f in fasce or []):
                return True
    return False


def _v451_minimi_mancati(original, out):
    """Minimi fissi (e quote, es. 90%) non coperti nell'orario prodotto: ore-persona per reparto e fasce. Si legge il
    risultato, non il modello."""
    gran, slots, _hm, _cu, day_slots, open_ranges = _build_slot_grid(original)
    base = {k: original.get(k) for k in original if k != 'gruppi_presidio'}
    gruppi = [g for g in original.get('gruppi_presidio') or [] if g.get('v395') and isinstance(g.get('fasce_v95'), dict)]

    def deficit(richiesti):
        L = []
        for g in gruppi:
            g2 = copy.deepcopy(g)
            for fasce in g2['fasce_v95'].values():
                for f in fasce or []:
                    f['min'] = f['des'] = richiesti(f)
            L.append(g2)
        return _diag_group_coverage_from_output(dict(base, gruppi_presidio=L), out, slots, day_slots, open_ranges)['deficits']

    per_reparto, fasce = defaultdict(float), []
    fissi = deficit(lambda f: max(0, min(_to_int(f.get('min'), 0), _to_int(f.get('obl'), 0))))
    for _g, gruppo, t, x in sorted(((DAYS.index(x['giorno']), x['gruppo'], _parse_time(x['ora']), x) for x in fissi), key=lambda z: z[:3]):
        per_reparto[gruppo] += x['deficit'] * gran / 60.0
        u = fasce[-1] if fasce else None
        if u and (u['reparto'], u['giorno'], u['mancano'], u['fissi'], u['_a']) == (gruppo, x['giorno'], x['deficit'], x['richiesti'], t):
            u['_a'] = t + gran
        else:
            fasce.append({'reparto': gruppo, 'giorno': x['giorno'], 'mancano': x['deficit'], 'fissi': x['richiesti'], '_da': t, '_a': t + gran})
    for f in fasce:
        f['da'], f['a'] = _fmt_time(f.pop('_da')), _fmt_time(f.pop('_a'))
    quote = []
    for campo, valore in (('pct_min', 'min'), ('pct_des', 'des')):
        conta = lambda f: _to_int(f.get(valore), 0) if _v448_quota(f, campo) else 0
        tot = defaultdict(lambda: [0, 0, 0])
        for g in gruppi:
            for d in DAYS:
                for sl in day_slots.get(d, []):
                    f = _v95_fascia_at(g, d, sl, open_ranges.get(d)) or {} if open_ranges.get(d) else {}
                    if conta(f) > 0:
                        t = tot[(g['nome'], str(f.get('k') or d))]
                        t[0], t[1] = _v448_quota(f, campo), t[1] + conta(f)
        if not tot:
            continue
        per_nome = {str(g['nome']).strip(): g for g in gruppi}
        for x in deficit(conta):
            g = per_nome[x['gruppo']]
            f = _v95_fascia_at(g, x['giorno'], _parse_time(x['ora']), open_ranges.get(x['giorno'])) or {}
            tot[(g['nome'], str(f.get('k') or x['giorno']))][2] += x['deficit']
        for (nome, k), (q, chieste, manca) in tot.items():
            oltre = manca - ((100 - q) * chieste) // 100
            if oltre > 0:
                per_reparto[nome] += oltre * gran / 60.0
                quote.append({'reparto': nome, 'fascia': k, 'cosa': 'minimo' if valore == 'min' else 'vorrei', 'quota': q,
                              'ore_mancanti': round(oltre * gran / 60.0, 2)})
    return {'ore_persona': round(sum(per_reparto.values()), 2), 'quote': quote,
            'per_reparto': {k: round(v, 2) for k, v in sorted(per_reparto.items(), key=lambda z: -z[1])}, 'fasce': fasce}


def _v451_testo(m):
    h = lambda v: f'{v:g}'.replace('.', ',')
    return f"{h(m['ore_persona'])} {'ora' if m['ore_persona'] == 1 else 'ore'} (" + ', '.join(f"{k} {h(v)}" for k, v in m['per_reparto'].items()) + ')'


def _v451_minimi_ridotti(clean, strict, started, original_limit, allow_overtime, overtime_max_h, solution_label, label_full, limit_key):
    """D-451 (Marco 02/01): «se metto minimi fissi il programma deve coprire quelli e poi sviluppare l'orario secondo budget e
    ingressi». Se la ricerca con tutti i minimi fissi non da' un orario, si cerca con tutte le altre regole obbligatorie e i
    minimi fissi coperti il piu' possibile. None = nessun orario neppure cosi'."""
    rest = original_limit - (time.monotonic() - started)
    if rest < 10 or not _v451_ha_minimi_fissi(clean):
        return None
    prep = _v63_prepare_data(clean)
    cfg = prep.setdefault('config', {})
    cfg['minimi_fissi_ridotti_v451'] = True
    cfg[limit_key] = rest
    # se neppure questa ricerca trova un orario resta tempo per quello con mancanze
    cfg['_v91_first_tier_cap_s'] = max(5.0, rest * 0.7)
    sol = _run_scheduler_v63_base(prep, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h,
                                  solution_label=('B' if allow_overtime else 'A') + '_MINIMI_FISSI_PIU_POSSIBILE')
    if sol.get('solver_status') not in ('OPTIMAL', 'FEASIBLE') or not sol.get('turni'):
        return None
    originale = _v63_prepare_data(clean)
    _v79_real_coverage(originale, sol)
    mancati = _v451_minimi_mancati(originale, sol)
    tutti = mancati['ore_persona'] <= 0
    res = _v72_decorate(originale, sol, strict_status=sol.get('solver_status') if tutti else (strict or {}).get('solver_status'), fallback_used=not tutti)
    res['solver_engine_build'] = _V91_ENGINE_BUILD
    diag = res.setdefault('diagnostics', {})
    diag['percorso_v91'] = ('completo: minimi fissi tutti coperti' if tutti else
                            'minimi fissi coperti il piu\' possibile, poi curva e budget')
    diag['tempo_totale_v91_s'] = round(time.monotonic() - started, 2)
    if tutti:
        res['solver_solution_mode'] = label_full
        _v91_primo_completo(res, sol, started, original_limit)
        return res
    res.setdefault('mancanze', {})['minimi_fissi'] = mancati
    if not (solution_label or 'A').upper().startswith('A') or allow_overtime:
        res['solver_solution_mode'] = 'B_CON_MANCANZE'
    diag['v93_tentativi'] = {'completo': (strict or {}).get('solver_status'), 'con_mancanze': sol.get('solver_status')}
    if strict:
        _v91_attach_attempt(res, strict, originale, started)
    return res


def _v91_strict_reasons(strict):
    """Motivi per cui l'orario completo (tutti i vincoli richiesti) non e' stato trovato, in chiaro."""
    diag = (strict or {}).get('diagnostics') or {}
    issues = list(diag.get('precheck_original') or diag.get('precheck_hard_min_issues') or [])
    if not issues:  # RC-01: impossibilità certa trovata dal preflight (es. nessuna persona con le chiavi)
        issues = [dict({k: v for k, v in x.items() if k != 'messaggio'}, tipo=x.get('tipo_chiavi') or x.get('tipo'), disponibili=x.get('eligibili')) for x in ((diag.get('preflight') or {}).get('critical_errors') or []) if isinstance(x, dict)]
    out = []
    for it in issues[:40]:
        if isinstance(it, dict):
            msg = it.get('messaggio') or it.get('message')
            if not msg:
                parts = [str(it.get(k)) for k in ('tipo', 'gruppo', 'giorno', 'fascia', 'slot', 'dipendente') if it.get(k) not in (None, '')]
                extra = [f"{k}={it.get(k)}" for k in ('richiesti', 'min', 'disponibili', 'eleggibili') if it.get(k) is not None]
                msg = ' '.join(parts + extra) or str(it)
            out.append(msg)
        else:
            out.append(str(it))
    if not out:
        status = (strict or {}).get('solver_status')
        if status in ('UNKNOWN', 'MODEL_INVALID', None):
            out.append("Nessun orario completo trovato entro il tempo disponibile: non e' una prova di impossibilita'. "
                       "Aumentare il tempo solo dopo aver controllato le mancanze indicate.")
        else:
            out.append("Con tutti i vincoli obbligatori richiesti l'orario completo e' impossibile; vedere le mancanze "
                       "della soluzione prodotta per capire quali regole non sono state soddisfatte.")
    return out


def _v91_primo_completo(result, solved, started, limit_s):
    """diagnostics.primo_orario_completo_v91: dopo quanti secondi (dall'inizio del calcolo) e' arrivato il primo
    orario completo, sul tempo impostato. Assente se l'orario completo non e' stato trovato."""
    t = ((solved or {}).get('ottimizzazione_v91') or {}).get('prima_soluzione_t')
    diag = result.setdefault('diagnostics', {})
    diag['primo_orario_completo_v91'] = {
        'secondi': round(max(0.0, t - started), 1) if t else None,
        'tempo_impostato_s': round(float(limit_s), 1),
        'tempo_totale_s': diag.get('tempo_totale_v91_s'),
    }


def _v91_attach_attempt(result, strict, strict_prepared, started):
    diag = result.setdefault('diagnostics', {})
    diag['tentativo_completo_v91'] = {
        'stato': strict.get('solver_status'),
        'motivo_tecnico': (strict.get('diagnostics') or {}).get('execution', {}).get('reason') or strict.get('reason'),
        'motivi': _v91_strict_reasons(strict),
    }
    for w in diag['tentativo_completo_v91']['motivi'][:8]:
        result.setdefault('warnings', []).append('ORARIO_COMPLETO_NON_POSSIBILE: ' + w)
    diag['tempo_totale_v91_s'] = round(time.monotonic() - started, 2)


def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    """v72/v91: viene sempre restituito un orario utilizzabile, A e (se richiesta) B.

    1) ricerca con tutti i vincoli richiesti (obiettivi gerarchici: obblighi > fabbisogno > qualita');
    2) se l'orario completo e' impossibile o non arriva entro il tempo, soluzione 'con mancanze':
       solo i minimi di presidio/reparto/cassa/chiavi e le ore contrattuali diventano scostamenti
       misurati; per la B lo straordinario resta entro il tetto autorizzato;
    3) se anche questo non restituisce turni, A di emergenza esplicita.

    Assenze, indisponibilita, chiusure e limiti di sicurezza non vengono mai
    trasformati in ore lavorate, in nessuna delle tre fasi.
    """
    clean = _v72_sanitize_input(data)
    is_solution_a = (not allow_overtime) and str(solution_label or 'A').upper().startswith('A')
    limit_key = 'tempo_max_a_s' if is_solution_a else 'tempo_max_b_s'
    limit_default = 900 if is_solution_a else 180
    label_full = 'A_COMPLETA' if is_solution_a else solution_label

    strict_prepared = _v63_prepare_data(clean)
    strict_cfg = strict_prepared.setdefault('config', {})
    original_limit = max(5.0, float(strict_cfg.get(limit_key, limit_default) or limit_default))
    fallback_reserve = min(120.0, original_limit * 0.2)
    probe_limit = float(strict_cfg.get('tempo_probe_a_v72_s', original_limit - fallback_reserve) or original_limit)
    hier = _v91_hierarchical(strict_cfg)
    # v91 (A): se la ricerca con tutti i vincoli non trova una prima soluzione entro il 35% del tempo, si cerca
    # prima l'orario con mancanze (25%) e poi di nuovo l'orario completo partendo da quello (tempo restante).
    # Misurato su org15: senza punto di partenza la prima soluzione completa arriva tardi o non arriva.
    repair = hier and is_solution_a and str((strict_cfg.get('solver_strategy') or {}).get('riparazione_v91', 'si')).lower() not in ('no', 'false', '0')
    if hier:
        # v91: la ricerca completa usa tutto il tempo; solo la PRIMA soluzione deve arrivare entro
        # (limite - riserva), altrimenti si passa subito alla soluzione con mancanze col tempo residuo.
        strict_cfg[limit_key] = original_limit
        strict_cfg['_v91_first_tier_cap_s'] = max(5.0, min(original_limit, probe_limit))
        if repair:
            strict_cfg['_v91_first_tier_cap_s'] = max(5.0, min(original_limit, probe_limit, original_limit * 0.35))
            if _v451_ha_minimi_fissi(clean):
                # D-451: se con tutti i minimi fissi il primo orario non arriva presto, la ricerca che li copre il piu' possibile
                # rende di piu' e puo' arrivare a coprirli tutti: le serve il tempo. Ravenna, caso difficile: 1 h mancata con il
                # 35% speso qui, 0 h dandole tutto il tempo.
                strict_cfg['_v91_first_tier_cap_s'] = min(strict_cfg['_v91_first_tier_cap_s'], max(180.0, original_limit * 0.12))
            if original_limit * 0.65 < 30:
                # v94: con meno di ~46 s la ripartenza dall'orario con mancanze non e' possibile (servono 30 s): la ricerca
                # completa puo' proseguire fino al 60% del tempo se non ha ancora una soluzione. Misurato su org10 a 15 s:
                # la prima soluzione completa arriva a 6-7 s (oltre il 35% = 5,25 s) e l'orario usciva parziale.
                strict_cfg['_v94_estensione_prima_completa_s'] = original_limit * 0.6
    elif is_solution_a:
        strict_cfg[limit_key] = max(5.0, min(original_limit, probe_limit))
    started = time.monotonic()
    strict = _run_scheduler_v63_base(
        strict_prepared,
        allow_overtime=allow_overtime,
        overtime_max_h=overtime_max_h,
        solution_label=label_full,
    )
    strict_status = strict.get('solver_status')
    if strict_status in ('OPTIMAL', 'FEASIBLE') and strict.get('turni'):
        _v79_real_coverage(strict_prepared, strict)
        res = _v72_decorate(strict_prepared, strict, strict_status=strict_status, fallback_used=False)
        res['solver_engine_build'] = _V91_ENGINE_BUILD
        res.setdefault('diagnostics', {})['tempo_totale_v91_s'] = round(time.monotonic() - started, 2)
        _v91_primo_completo(res, strict, started, original_limit)
        return res
    if not is_solution_a and not hier:
        # comportamento storico della B: nessun ripiego.
        _v79_real_coverage(strict_prepared, strict)
        res = _v72_decorate(strict_prepared, strict, strict_status=strict_status, fallback_used=False)
        res['solver_engine_build'] = _V91_ENGINE_BUILD
        return res

    if hier and strict_status in ('UNKNOWN', 'INFEASIBLE'):
        ridotti = _v451_minimi_ridotti(clean, strict, started, original_limit, allow_overtime, overtime_max_h, solution_label, label_full, limit_key)
        if ridotti is not None:
            return ridotti

    fallback_input = copy.deepcopy(clean)
    remaining = max(5.0, original_limit - (time.monotonic()-started))
    if repair and strict_status == 'UNKNOWN' and remaining >= 30:
        # 2) orario con mancanze, poi 3) orario completo partendo da esso.
        g_input = copy.deepcopy(clean)
        g_input.setdefault('config', {})['tempo_a_garantita_v72_s'] = max(5.0, min(remaining, original_limit * 0.25))
        g_prep = _v72_prepare_guaranteed_a(g_input)
        partial = _run_scheduler_v63_base(g_prep, allow_overtime=False, overtime_max_h=0.0, solution_label='A_CON_MANCANZE')
        rest = max(5.0, original_limit - (time.monotonic() - started))
        if partial.get('solver_status') in ('OPTIMAL', 'FEASIBLE') and partial.get('turni') and rest >= 10:
            # v99.2 (D-426): una sola ripartenza poteva restare bloccata e il risultato era l'orario con mancanze, a volte quasi
            # vuoto. Con abbastanza tempo i tentativi sono due: il secondo riparte da zero con un'altra sequenza di ricerca. Da
            # un orario con mancanze sotto il 60% delle ore dovute non si riparte: e' un cattivo punto di partenza.
            due = sum(float(e.get('fte') or 0) for e in g_prep.get('dipendenti') or [] if not e.get('escluso_presidio'))
            fatte = sum(_row_minutes(r) for rows in (partial.get('turni') or {}).values() for r in rows or [] if r.get('nome')) / 60.0
            buono = due <= 0 or fatte >= 0.6 * due
            if rest < 60:
                piano = [(True, 0, 0.9)]
            elif buono:
                piano = [(True, 0, 0.5), (False, 101, 0.9)]
            else:
                piano = [(False, 101, 0.5), (False, 202, 0.9)]
            tentativi = []
            for con_base, salto, quota in piano:
                rest = original_limit - (time.monotonic() - started)
                if rest < 10:
                    break
                s2 = _v63_prepare_data(clean)
                if con_base:
                    s2['_v91_warm_start'] = partial.get('turni') or {}
                c2 = s2.setdefault('config', {})
                c2[limit_key] = rest
                c2['_v91_first_tier_cap_s'] = max(5.0, rest * quota)
                if salto:
                    st2 = c2['solver_strategy'] = dict(c2.get('solver_strategy') or {})
                    st2['random_seed'] = _to_int(st2.get('random_seed', 7), 7) + salto
                strict2 = _run_scheduler_v63_base(s2, allow_overtime=False, overtime_max_h=0.0, solution_label=label_full)
                tentativi.append({'da_orario_con_mancanze': con_base, 'esito': strict2.get('solver_status')})
                if strict2.get('solver_status') in ('OPTIMAL', 'FEASIBLE') and strict2.get('turni'):
                    _v79_real_coverage(s2, strict2)
                    res = _v72_decorate(s2, strict2, strict_status=strict2.get('solver_status'), fallback_used=False)
                    res['solver_engine_build'] = _V91_ENGINE_BUILD
                    diag = res.setdefault('diagnostics', {})
                    diag['tempo_totale_v91_s'] = round(time.monotonic() - started, 2)
                    diag['percorso_v91'] = ('completo dopo ripartenza dall\'orario con mancanze' if con_base
                                            else 'completo dopo una nuova partenza da zero')
                    diag['ripartenze_v426'] = tentativi
                    _v91_primo_completo(res, strict2, started, original_limit)
                    return res
                if strict2.get('solver_status') != 'UNKNOWN':
                    break
        if partial.get('solver_status') in ('OPTIMAL', 'FEASIBLE') and partial.get('turni'):
            _v79_real_coverage(strict_prepared, partial)
            result = _v72_decorate(g_prep, partial, strict_status=strict_status, fallback_used=True)
            result['solver_engine_build'] = _V91_ENGINE_BUILD
            result.setdefault('diagnostics', {}).setdefault('execution', {})['is_optimal'] = result.get('solver_status') == 'OPTIMAL'
            _v91_attach_attempt(result, strict, strict_prepared, started)
            result['diagnostics']['percorso_v91'] = 'orario con mancanze: la ricerca completa non ha trovato soluzioni neppure ripartendo da esso'
            result['diagnostics']['v93_tentativi'] = {'completo': strict_status, 'con_mancanze': partial.get('solver_status')}
            return result
        # v93: nessun orario con mancanze nella quota del 25%: si prosegue con il ripiego standard (tempo restante
        # + tempo di garanzia) invece di restituire subito un orario vuoto.
        remaining = max(5.0, original_limit - (time.monotonic() - started))
    fcfg = fallback_input.setdefault('config', {})
    # v91: se la ricerca completa si chiude presto (impossibile dimostrato), la soluzione con mancanze
    # riceve tutto il tempo rimasto e non solo la riserva del 20%.
    fcfg['tempo_a_garantita_v72_s'] = remaining if hier else min(remaining, fallback_reserve)
    if is_solution_a and strict_status != 'INPUT_ERROR':
        # v93: tempo di garanzia. Se a fine tempo l'orario con mancanze non ha ancora una prima soluzione, la ricerca
        # prosegue al massimo per questi secondi (predefinito: meta' del tempo impostato, tra 10 e 120 s) e si ferma
        # appena trova un orario. Meglio un orario con mancanze dichiarate qualche secondo dopo che una griglia vuota.
        try:
            grace = float(fcfg.get('tempo_garanzia_v93_s'))
        except Exception:
            grace = min(120.0, max(10.0, original_limit * 0.5))
        fcfg['_v93_extra_prima_soluzione_s'] = max(0.0, grace)
    if not is_solution_a:
        fcfg['tempo_b_garantita_v91_s'] = remaining
    guaranteed = _v72_prepare_guaranteed_a(fallback_input)
    partial = _run_scheduler_v63_base(
        guaranteed,
        allow_overtime=allow_overtime,
        overtime_max_h=overtime_max_h,
        solution_label='A_CON_MANCANZE' if is_solution_a else 'B_CON_MANCANZE',
    )
    if partial.get('solver_status') not in ('OPTIMAL', 'FEASIBLE') or not partial.get('turni'):
        if not is_solution_a:
            _v79_real_coverage(strict_prepared, strict)
            res = _v72_decorate(strict_prepared, strict, strict_status=strict_status, fallback_used=False)
            res['solver_engine_build'] = _V91_ENGINE_BUILD
            _v91_attach_attempt(res, strict, strict_prepared, started)
            return res
        partial_status = partial.get('solver_status')
        partial = _v72_emergency_partial(guaranteed, strict_status or partial_status)
        partial.setdefault('diagnostics', {})['v93_tentativi'] = {'completo': strict_status, 'con_mancanze': partial_status}
        _pf = ((strict.get('diagnostics') or {}).get('preflight') or {}).get('critical_errors') or []
        partial['diagnostics']['v93_errori_bloccanti'] = _pf[:200]
    else:
        partial.setdefault('diagnostics', {})['v93_tentativi'] = {'completo': strict_status, 'con_mancanze': partial.get('solver_status')}
    _v79_real_coverage(strict_prepared, partial)
    result = _v72_decorate(guaranteed, partial, strict_status=strict_status, fallback_used=True)
    if not is_solution_a:
        result['solver_solution_mode'] = 'B_CON_MANCANZE'
        warns = result.setdefault('warnings', [])
        if warns and str(warns[0]).startswith('SOLUZIONE_A_CON_MANCANZE'):
            warns[0] = ('SOLUZIONE_B_CON_MANCANZE: straordinario entro il tetto autorizzato; assenze e indisponibilita '
                        'rispettate; controllare il blocco "mancanze" prima di pubblicare.')
    result['solver_engine_build'] = _V91_ENGINE_BUILD
    result.setdefault('diagnostics', {}).setdefault('execution', {})['is_optimal'] = result.get('solver_status') == 'OPTIMAL'
    _v91_attach_attempt(result, strict, strict_prepared, started)
    return result


# v91 (T-50): nessuna impostazione deve sembrare attiva ed essere ignorata. Le opzioni di «Strategia solver» che
# il motore non usa vengono elencate nell'output (diagnostics.impostazioni_non_applicate_v91) e stampate dal notebook.
# Valori predefiniti del programma (_v61DefaultSolverStrategy in app/index.html).
_V91_STRATEGIA_PREDEFINITA = {'use_two_pass': True, 'pass1_feasible_timeout_min': 12, 'pass2_quality_timeout_min': 35,
                              'prefer_repair_mode': True, 'gran_slot_diagnostico': 30, 'export_light_payload': False}
_V91_STRATEGIA_NON_APPLICATA = {
    'use_two_pass': 'sostituita dalla strategia v91 (orario completo, poi con mancanze, poi completo da quello)',
    'pass1_feasible_timeout_min': 'non usato: contano solo «Tempo massimo soluzione principale/alternativa»',
    'pass2_quality_timeout_min': 'non usato: contano solo «Tempo massimo soluzione principale/alternativa»',
    'prefer_repair_mode': 'non usato: la riparazione v91 si regola con solver_strategy.riparazione_v91',
    'gran_slot_diagnostico': 'non usato dal motore: la precisione e\' quella del file esportato (gran_slot)',
    'export_light_payload': 'opzione del programma, non del motore',
}


def _v91_impostazioni_non_applicate(data):
    strategy = ((data or {}).get('config') or {}).get('solver_strategy') or {}
    out = []
    mode = str(strategy.get('mode') or 'heavy_colab')
    if mode != 'heavy_colab':
        out.append({'impostazione': 'solver_strategy.mode', 'valore': mode,
                    'motivo': 'non applicata: il motore v91 esegue sempre il calcolo completo con ripiego'})
    for key, why in _V91_STRATEGIA_NON_APPLICATA.items():
        # Queste chiavi non sono a video e il programma le esporta sempre con il valore predefinito: si segnalano solo
        # se qualcuno le ha cambiate (cioe' si aspetta un effetto), per non riempire ogni calcolo di avvisi.
        if key in strategy and strategy.get(key) != _V91_STRATEGIA_PREDEFINITA.get(key):
            out.append({'impostazione': 'solver_strategy.' + key, 'valore': strategy.get(key), 'motivo': why})
    if strategy.get('freeze_locked_and_published') is False:
        out.append({'impostazione': 'solver_strategy.freeze_locked_and_published', 'valore': False,
                    'motivo': 'non applicata: i turni bloccati restano sempre protetti (regola «Turni bloccati»)'})
    return out


_run_scheduler_v91_core = run_scheduler


def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    out = _run_scheduler_v91_core(data, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h,
                                  solution_label=solution_label)
    if isinstance(out, dict):
        out.setdefault('diagnostics', {})['impostazioni_non_applicate_v91'] = _v91_impostazioni_non_applicate(data)
        (out.get('ottimizzazione_v91') or {}).pop('prima_soluzione_t', None)  # istante interno, gia' convertito
        _lim = (data.get('config') or {}).get('tempo_max_a_s' if not allow_overtime else 'tempo_max_b_s')
        out['diagnostics'].setdefault('primo_orario_completo_v91', {'secondi': None, 'tempo_impostato_s': _lim,
                                                                    'tempo_totale_s': out['diagnostics'].get('tempo_totale_v91_s')})
    return out


# ═══════════════════════════════════════════════════════════════════════
# v93 — ESITO DEL CALCOLO (D-49): un orario vuoto non e' mai una «soluzione con mancanze»
# ═══════════════════════════════════════════════════════════════════════
# esito_v93.codice:
#   COMPLETO          orario con tutti i vincoli richiesti
#   PARZIALE          orario con turni effettivi e mancanze dichiarate (utilizzabile dopo controllo)
#   NESSUNA_PROPOSTA  nessun turno trovato entro il tempo: NON e' prova che manchino persone
#   IMPOSSIBILE       impossibilita' dimostrata (turno manuale non conforme, dati incoerenti, regole in contrasto)
#   ERRORE_TECNICO    errore del calcolo (eccezione, modello non valido)
# Con NESSUNA_PROPOSTA / IMPOSSIBILE / ERRORE_TECNICO il programma NON importa nulla e lascia intatto l'orario presente.
_V93_ENGINE_BUILD = 'v99.8'  # v99.8: D-451 (minimi fissi coperti il piu' possibile prima di curva e budget). v99.7: D-449 (minimo e «vorrei» per fascia, fissi o con quota). v99.6: D-440 (fabbisogno: scambi tra due giorni). v99.4: D-433 (obblighi scoperti: si riaprono solo i giorni con la mancanza). v99.2: D-424 (meno cambi di reparto), D-425 (spezzati brevi con una variabile al giorno), D-426 (nuova partenza). v99.1: D-418 (ripartenza), D-419 (spezzati a parita' di copertura e Money Time). v98.9: D-405, D-408 (regole modificabili, da evitare), D-409. v98.8: D-392, D-395…D-397 (stesso numero v98.5 dal 17 al 22/12: un notebook vecchio non era riconoscibile). v98.5: revisione 17/12 (RS-16 turni da conservare con la regola della loro fonte; opzioni sperimentali spente: stabilita' in coda, partenza dalla curva). v98.4: audit 13/12 (AU-01 chiavi al primo ingresso/ultima uscita, AU-05 ore a 2 decimali). v98.2: matrice delle attività (B2): attività fuori orario, continuità, esito con attività scoperte;  v98.1: attività operative (EV-22, gruppi ATT:, verificatore);  v98.0: consolidamento RC 12/12 (chiavi senza abilitati, valori predefiniti allineati, mancanze chiavi);  v97.0: sviluppo unico 08-09/12 (turni a mano, pausa, tipologie, indicatori, spezzati, compattezza);  v96.1: copertura ridotta accettata per reparto (D-180); v96: obiettivi dalla curva (prima v95.0)
_V93_REGOLE_MANUALI = {
    'TURNO_BLOCCATO_SOTTO_MINIMO': 'turno piu\' corto della durata minima ({minimo_h} h)',
    'TURNO_BLOCCATO_SOPRA_MASSIMO': 'turno piu\' lungo della durata massima ({massimo_h} h)',
    'TURNO_BLOCCATO_PAUSA_NON_CONFORME': 'pausa o parti dello spezzato fuori dalle regole (pausa, durata minima delle parti, spezzato fino a 6 h)',
    'RIPOSO_11H_TRA_TURNI_BLOCCATI': 'meno di {minimo_h} h di riposo tra due turni ({riposo_h} h tra {giorni})',
    'SPEZZATO_SOTTO_6H_VIETATO': 'spezzato con totale fino a 6 h: vietato dalla regola «nessuno spezzato fino a 6 h»',
}


def _v93_manual_rows(data, nome, giorno):
    out = []
    for key in ('turni_manual_locked', 'turni_esistenti'):
        for r in ((data.get(key) or {}).get(giorno) or []):
            if r.get('nome') == nome and _row_minutes(r) > 0:
                fasce = ' / '.join(f"{a}-{b}" for a, b in (_diag_segments_from_row_hm(r)))
                if fasce and fasce not in out:
                    out.append(fasce)
    return ', '.join(out)


def _diag_segments_from_row_hm(row):
    return [(_fmt_time(a), _fmt_time(b)) for a, b in _diag_segments_from_row(row)]


def _v93_manual_conflicts(data, errors):
    """Errori bloccanti dovuti a turni inseriti a mano/bloccati: persona, giorno, fascia, regola da correggere."""
    out, seen = [], set()
    for err in errors or []:
        det = err.get('dettagli') if isinstance(err.get('dettagli'), dict) else err
        tipo = det.get('tipo') or err.get('tipo')
        if err.get('tipo') not in ('TURNO_BLOCCATO_INCOERENTE', 'SPEZZATO_SOTTO_6H_VIETATO'):
            continue
        if err.get('tipo') == 'SPEZZATO_SOTTO_6H_VIETATO' and err.get('origine') not in ('turni_manual_locked', 'turni_esistenti'):
            continue
        nome = det.get('dipendente') or err.get('dipendente')
        giorni = det.get('giorno') or err.get('giorno') or det.get('giorni') or ''
        key = (tipo, nome, giorni)
        if key in seen:
            continue
        seen.add(key)
        vals = {'minimo_h': round((det.get('minimo') or 0) / 60.0, 2), 'massimo_h': round((det.get('massimo') or 0) / 60.0, 2),
                'riposo_h': round((det.get('riposo_min') or 0) / 60.0, 2), 'giorni': str(giorni).replace('->', ' e ')}
        regola = _V93_REGOLE_MANUALI.get(tipo, err.get('messaggio') or str(tipo)).format(**vals)
        fasce = ' · '.join(f"{g} {_v93_manual_rows(data, nome, g)}" for g in str(giorni).split('->') if g in DAYS)
        out.append({'persona': nome, 'giorno': str(giorni).replace('->', '-'), 'fascia': fasce, 'regola': regola, 'tipo': tipo})
    return out


def _v93_counts(out):
    people, gen_people, hours, gen_hours = set(), set(), 0.0, 0.0
    for d in DAYS:
        for r in ((out.get('turni') or {}).get(d) or []):
            if not r.get('nome') or str(r.get('causale') or '').strip():
                continue
            m = _row_minutes(r)
            if m <= 0:
                continue
            people.add(r['nome']); hours += m / 60.0
            if not r.get('manual_source'):
                gen_people.add(r['nome']); gen_hours += m / 60.0
    return people, gen_people, hours, gen_hours


def _v94_preferred_rests(data, out):
    """Esito delle preferenze di riposo (fase 11): per ognuna, se nell'orario la persona non lavora quel giorno.
    v97 (P2-8, D-347): per le preferenze non rispettate anche il MOTIVO, verificato sull'orario prodotto."""
    res = []
    for it in data.get('riposi_preferiti_v94') or []:
        nm, g = (it or {}).get('nome'), str((it or {}).get('giorno') or '').strip().upper()
        if not nm or g not in DAYS:
            continue
        rows = [r for r in ((out.get('turni') or {}).get(g) or []) if r.get('nome') == nm and _row_minutes(r) > 0
                and not str(r.get('causale') or '').strip()]
        x = {'nome': nm, 'giorno': g, 'rispettata': not rows}
        if rows:
            try:
                x.update(_v97_pref_reason(data, out, nm, g, rows))
            except Exception as exc:  # il motivo non deve mai impedire il risultato
                x.update(motivo='non_determinato', spiegazione='Motivo non determinato.', errore=repr(exc))
        res.append(x)
    return res


def _v97_pref_reason(data, out, nm, g, rows):
    """Perche' una preferenza di riposo non e' stata rispettata, in ordine: turno a mano, chiavi, minimo di presidio,
    giorni disponibili per le ore di contratto, altrimenti scelta del calcolo (copertura dell'obiettivo/equita')."""
    cfg = data.get('config') or {}
    if any(r.get('manual_source') or str(r.get('solver_mode') or '').lower() in ('locked', 'preferred') for r in rows):
        return {'motivo': 'turno_a_mano', 'spiegazione': f'{g}: c\'e\' un turno scritto a mano per questa persona.'}
    segs = [s for r in rows for s in _diag_segments_from_row(r)]
    others = [r for r in ((out.get('turni') or {}).get(g) or []) if r.get('nome') != nm and _row_minutes(r) > 0
              and not str(r.get('causale') or '').strip()]
    emps = {e.get('nome'): e for e in data.get('dipendenti') or []}
    op = (cfg.get('apertura_min_gg') or {}).get(g); cl = (cfg.get('chiusura_min_gg') or {}).get(g)
    e = emps.get(nm) or {}
    if op is not None and e.get('chiavi_apertura') and any(a <= op for a, _ in segs) and not any(
            emps.get(r.get('nome'), {}).get('chiavi_apertura') and _diag_row_covers(r, op) for r in others):
        return {'motivo': 'chiavi', 'spiegazione': f'{g}: unica persona con le chiavi disponibile per l\'apertura.'}
    if cl is not None and e.get('chiavi_chiusura') and any(b >= cl for _, b in segs) and not any(
            emps.get(r.get('nome'), {}).get('chiavi_chiusura') and _diag_row_covers(r, cl - 1) for r in others):
        return {'motivo': 'chiavi', 'spiegazione': f'{g}: unica persona con le chiavi disponibile per la chiusura.'}
    mins = (data.get('presidio_min') or {}).get(g) or {}
    for hh, req in sorted(mins.items()):
        if hh.startswith('_'):
            continue
        m0 = _parse_time(hh)
        if m0 is None or not any(a <= m0 < b for a, b in segs):
            continue
        have = sum(1 for r in others if _diag_row_covers(r, m0))
        if have < _to_int(req, 0):
            return {'motivo': 'minimo_presidio', 'spiegazione': f'{g} {hh}: senza questa persona il presidio scende a {have} su {req} richiesti.'}
    days_open = [d for d in DAYS if not (cfg.get('chiuso_gg') or {}).get(d)]
    unav = set(e.get('indisponibile_settimana') or []) | set(e.get('off_days_fissi') or [])
    avail = [d for d in days_open if d not in unav]
    need = _to_int(e.get('giorni_lav_contratto'), 0)
    if need and len(avail) <= need:
        return {'motivo': 'giorni_contratto', 'spiegazione': f'{g}: la persona ha {len(avail)} giorni disponibili per {need} giorni di contratto: nessun giorno libero da scegliere.'}
    return {'motivo': 'copertura_obiettivo', 'spiegazione': f'{g}: scelta del calcolo per coprire l\'obiettivo commerciale o l\'equità; il minimo era garantito anche senza questa persona.'}


def _v98_attivita_mancanti(data, out):
    """v98.2 (EV-38): attività operative non coperte nell'orario calcolato (dal risultato, come il verificatore).
    Ritorna un elenco di {id, nome, obbligatoria, giorno, fascia, mancano, tipo} con fasce contigue raggruppate."""
    gran = _to_int((data.get('config', {}) or {}).get('gran_slot', 15), 15) or 15
    ABS = {'FERIE', 'MALATTIA', 'PERMESSO', 'CONGEDO', 'ASPETTATIVA', 'ASSENZA NON RETRIBUITA', 'FORMAZIONE', 'INDISPONIBILE', 'FESTIVITA'}
    rows = {d: [r for r in ((out.get('turni') or {}).get(d) or []) if str(r.get('causale') or '').strip().upper() not in ABS] for d in DAYS}

    def tmin(v):
        return _parse_time(v) if v else None

    def who(aid, d, sl):
        n = 0
        for r in rows.get(d) or []:
            for a in r.get('attivita') or []:
                x, y = tmin(a.get('da')), tmin(a.get('a'))
                if str(a.get('id')) == aid and x is not None and y is not None and x <= sl < y:
                    n += 1
        return n
    res = []
    for act in data.get('attivita_v100') or []:
        aid, nome, hard = str(act.get('id')), act.get('nome') or act.get('id'), bool(act.get('obbligatoria'))
        per_day = defaultdict(list)
        for r in act.get('slot_min') or []:
            if not isinstance(r, (list, tuple)) or len(r) < 3:
                continue
            d, sl, mn = r[0], _to_int(r[1], -1), _to_int(r[2], 0)
            if d in DAYS and sl >= 0 and mn > 0:
                miss = mn - who(aid, d, sl)
                if miss > 0:
                    per_day[d].append((sl, miss))
        for d, L in per_day.items():
            L.sort()
            cur = None
            for sl, miss in L:
                if cur and sl == cur['b'] and miss == cur['m']:
                    cur['b'] = sl + gran
                else:
                    if cur:
                        res.append(cur)
                    cur = {'a': sl, 'b': sl + gran, 'm': miss, 'd': d}
            if cur:
                res.append(cur)
        res = [x if 'id' in x else {'id': aid, 'nome': nome, 'obbligatoria': hard, 'tipo': 'persone', 'giorno': x['d'],
               'fascia': f"{_fmt_time(x['a'])}-{_fmt_time(x['b'])}", 'mancano': x['m']} for x in res]
        for t in act.get('totali') or []:
            need = _to_int(t.get('need', 0), 0)
            if need <= 0:
                continue
            got = sum(who(aid, r[0], _to_int(r[1], -1)) for r in (t.get('slots') or []) if isinstance(r, (list, tuple)) and len(r) >= 2)
            if got < need:
                days = sorted({r[0] for r in (t.get('slots') or [])}, key=lambda z: DAYS.index(z) if z in DAYS else 9)
                res.append({'id': aid, 'nome': nome, 'obbligatoria': hard, 'tipo': 'ore', 'giorno': ' '.join(days), 'fascia': '',
                            'mancano': round((need - got) * gran / 60.0, 2)})
    return res


_V416_VIOLAZIONI = {
    'TURNO_SU_GIORNO_CHIUSO': 'turno in un giorno chiuso', 'FUORI_ORARIO_APERTURA': "turno fuori dall'orario del negozio",
    'OFF_FISSO_LAVORATO': 'turno nel giorno libero fisso', 'GIORNO_INDISPONIBILE_LAVORATO': "turno in un giorno di assenza",
    'WEEKEND_NON_DISPONIBILE_LAVORATO': 'turno nel weekend non disponibile', 'MAX_ORE_GIORNO_SUPERATO': 'troppe ore nel giorno',
    'SEGMENTO_CONTINUO_OLTRE_6H': 'troppe ore di fila', 'PAUSA_MANCANTE_OLTRE_6H': 'pausa mancante',
    'TURNO_SOTTO_MINIMO': 'turno troppo corto', 'SEGMENTO_SPEZZATO_SOTTO_MINIMO': 'una parte del turno troppo corta',
    'PAUSA_INSUFFICIENTE': 'pausa troppo corta', 'PAUSA_SPEZZATO_OLTRE_MASSIMO': 'pausa troppo lunga',
    'RIPOSO_11H_VIOLATO': 'riposo tra due turni troppo corto',
}


def _v416_controllo_finale(data, out):
    """D-416: chiavi scoperte e regole non rispettate nell'orario prodotto. Ogni voce dice se il turno e' stato fissato a
    mano: quello e' una scelta del direttore, si dichiara ma non rende parziale il calcolo."""
    manc = out.get('mancanze') or {}
    fissati = {(r.get('nome'), g) for g, rs in ((data or {}).get('turni_manual_locked') or {}).items() for r in rs or [] if r.get('nome')}
    fissi = {e.get('nome') for e in (data or {}).get('dipendenti') or [] if e.get('fisso')}
    res = []
    for k in ((manc.get('chiavi') or {}).get('dettaglio') or []):
        res.append({'tipo': k.get('tipo'), 'giorno': k.get('giorno'), 'a_mano': False,
                    'testo': f"chiavi {'apertura' if k.get('tipo') == 'CHIAVI_APERTURA' else 'chiusura'} mancanti {k.get('giorno')} alle {k.get('ora')}"})
    for v in ((manc.get('violazioni_sicurezza_legali') or {}).get('dettaglio') or []):
        if not isinstance(v, dict):
            continue
        g = v.get('giorno') or v.get('a_giorno')
        res.append({'tipo': v.get('tipo'), 'giorno': g, 'dipendente': v.get('dipendente'),
                    'a_mano': (v.get('dipendente'), g) in fissati or v.get('dipendente') in fissi,
                    'testo': f"{v.get('dipendente')} {g}: {_V416_VIOLAZIONI.get(v.get('tipo'), v.get('tipo'))}" + (f" ({v['segmento']})" if v.get('segmento') else '')})
    return res


def _v93_esito(data, out, is_a):
    diag = out.setdefault('diagnostics', {})
    status = out.get('solver_status')
    mode = str(out.get('solver_solution_mode') or '')
    tent = diag.get('v93_tentativi') or {}
    strict = out.get('strict_solver_status') or tent.get('completo') or status
    people, gen_people, hours, gen_hours = _v93_counts(out)
    cop = (out.get('stats') or {}).get('_copertura') or {}
    manc = out.get('mancanze') or {}
    scoperture = {
        'fasce_sotto_minimo_negozio': int(((manc.get('presidio') or {}).get('fasce_con_mancanza')) or cop.get('gap_critici') or 0),
        'fasce_sotto_minimo_reparti_cassa': int(((manc.get('reparti_cassa') or {}).get('fasce_con_mancanza')) or 0),
        'ore_persona_mancanti_negozio': float(((manc.get('presidio') or {}).get('ore_persona_mancanti')) or 0.0),
    }
    primo = (diag.get('primo_orario_completo_v91') or {}).get('secondi')
    errors = diag.get('v93_errori_bloccanti') or ((diag.get('preflight') or {}).get('critical_errors')) or []
    conflitti = _v93_manual_conflicts(data, errors) if errors else []
    full = status in ('OPTIMAL', 'FEASIBLE') and not out.get('a_con_mancanze') and mode in ('A_COMPLETA', 'A', 'B', 'B_COMPLETA') or (
        status in ('OPTIMAL', 'FEASIBLE') and not is_a and not mode.endswith('CON_MANCANZE'))
    # Orario con mancanze utilizzabile: turni calcolati, oppure (ricerca con mancanze conclusa) solo turni fissati.
    has_partial = bool(gen_people) or (bool(people) and tent.get('con_mancanze') in ('OPTIMAL', 'FEASIBLE'))
    if status == 'RUNTIME_ERROR':
        code, msg = 'ERRORE_TECNICO', 'Errore tecnico del calcolo: nessun orario. Inviare il file diagnostico; l\'orario presente non viene toccato.'
    elif conflitti:
        code = 'IMPOSSIBILE'
        msg = ('Uno o piu\' turni inseriti a mano non rispettano una regola: il calcolo non e\' stato eseguito. '
               'Correggere il turno indicato (o la regola) e ricalcolare.')
    elif status == 'INPUT_ERROR' or (strict == 'INPUT_ERROR' and not has_partial):
        code, msg = 'IMPOSSIBILE', 'Dati della settimana non coerenti: correggere gli errori indicati e ricalcolare.'
    elif full and gen_people | people:
        code, msg = 'COMPLETO', 'Orario completo: tutti i vincoli richiesti sono rispettati.'
    elif full:
        code, msg = 'COMPLETO', 'Orario completo.'
    elif has_partial:
        code = 'PARZIALE'
        mf = manc.get('minimi_fissi')
        if mf and mf.get('ore_persona'):
            msg = ('Orario con tutte le ore di contratto. I minimi fissi non ' + ("possono stare tutti insieme (dimostrato)" if strict == 'INFEASIBLE'
                   else "sono stati coperti tutti") + (': manca ' if mf['ore_persona'] == 1 else ': mancano ') + _v451_testo(mf) + '. Il resto segue budget e ingressi.')
        elif strict in ('INFEASIBLE', 'INPUT_ERROR'):
            msg = ('Orario parziale con turni effettivi e mancanze dichiarate. L\'orario completo e\' dimostrato impossibile '
                   'con le regole e le persone di questa settimana: vedere le mancanze.')
        else:
            msg = ('Orario parziale con turni effettivi e mancanze dichiarate. L\'orario completo non e\' stato trovato nel '
                   'tempo disponibile: NON e\' dimostrato che manchino persone; con piu\' tempo puo\' migliorare.')
    else:
        partial_status = tent.get('con_mancanze')
        if partial_status == 'INFEASIBLE':
            code, msg = 'IMPOSSIBILE', ('Nessun orario possibile neppure accettando mancanze: alcune regole obbligatorie della '
                                       'settimana sono in contrasto tra loro (vedere la diagnostica).')
        elif partial_status in ('MODEL_INVALID',):
            code, msg = 'ERRORE_TECNICO', 'Errore tecnico del modello: nessun orario.'
        else:
            code, msg = 'NESSUNA_PROPOSTA', ('Nessun orario trovato entro il tempo disponibile. Non e\' dimostrato che manchino '
                                             'persone: aumentare il tempo di calcolo e ripetere. L\'orario presente non viene toccato.')
    # v98.2 (EV-38): un'attività obbligatoria non coperta rende l'orario PARZIALE (non approvabile finché non si
    # risolve), con la spiegazione di cosa manca e dove; le non obbligatorie restano un avviso.
    att_manc = _v98_attivita_mancanti(data, out) if data.get('attivita_v100') else []
    att_hard = [z for z in att_manc if z.get('obbligatoria')]
    if att_hard and code == 'COMPLETO':
        code = 'PARZIALE'
        msg = 'Orario calcolato ma un\'attività obbligatoria non è coperta: non approvabile finché non si risolve.'
    if att_hard and code == 'PARZIALE':
        det = '; '.join(f"{z['nome']} {z['giorno']} {z['fascia']} (mancano {z['mancano']} {('persona' if z['mancano'] == 1 else 'persone') if z['tipo'] == 'persone' else 'ore'})".replace('  ', ' ')
                        for z in att_hard[:5]) + (f' e altre {len(att_hard) - 5}' if len(att_hard) > 5 else '')
        msg = msg + ' Attività obbligatorie scoperte: ' + det + '. Controllare persone abilitate e disponibili, o spostare/annullare l\'attività.'
    # D-416 (secondo calcolo vero 23/12): «tutti i vincoli rispettati» era scritto anche con chiavi scoperte e turni fuori orario.
    finale = _v416_controllo_finale(data, out) if code in ('COMPLETO', 'PARZIALE') else []
    gravi = [z for z in finale if not z['a_mano']]
    a_mano = [z for z in finale if z['a_mano']]
    elenco = lambda L: '; '.join(z['testo'] for z in L[:5]) + (f' e altri {len(L) - 5}' if len(L) > 5 else '')
    if gravi and code == 'COMPLETO':
        code = 'PARZIALE'
        msg = 'Orario calcolato ma non a posto: ci sono problemi da correggere prima di validare.'
    if gravi:
        msg += ' Da correggere: ' + elenco(gravi) + '.'
    if a_mano:
        if code == 'COMPLETO':
            msg = 'Orario completo.'
        msg += ' Nei turni fissati da te: ' + elenco(a_mano) + '.'
    importabile = code in ('COMPLETO', 'PARZIALE')
    esito = {
        'problemi': finale,
        'attivita_mancanti': att_manc,
        'approvabile': code == 'COMPLETO',
        'codice': code,
        'messaggio': msg,
        'importabile': importabile,
        'completo_impossibile_dimostrato': strict in ('INFEASIBLE', 'INPUT_ERROR') or code == 'IMPOSSIBILE',
        'stato_ricerca_completa': strict,
        'stato_ricerca_con_mancanze': tent.get('con_mancanze'),
        'persone_con_turno': len(people),
        'persone_con_turno_calcolato': len(gen_people),
        'ore_assegnate': round(hours, 2),
        'ore_assegnate_calcolate': round(gen_hours, 2),
        'scoperture': scoperture,
        'minimi_fissi_mancati': (manc.get('minimi_fissi') or None),
        'primo_orario_completo_s': primo,
        'tempo_totale_s': diag.get('tempo_totale_v91_s'),
        'conflitti_turni_manuali': conflitti,
    }
    out['esito_v93'] = esito
    out['solver_engine_build'] = _V93_ENGINE_BUILD
    if data.get('riposi_preferiti_v94'):
        out['riposi_preferiti_v94'] = _v94_preferred_rests(data, out)
    if data.get('prese_atto_v94'):
        # Mancanze prese in carico dal direttore: riportate senza effetti sul calcolo (i minimi restano quelli impostati).
        out['prese_atto_v94'] = list(data.get('prese_atto_v94') or [])
    if not importabile:
        # Un orario vuoto non viene mai presentato come soluzione: modalita' e stato dicono cosa e' successo.
        out['solver_solution_mode'] = code
        out['solver_status'] = {'NESSUNA_PROPOSTA': 'UNKNOWN', 'IMPOSSIBILE': 'INFEASIBLE' if status != 'INPUT_ERROR' else 'INPUT_ERROR',
                                'ERRORE_TECNICO': status if status in ('RUNTIME_ERROR', 'MODEL_INVALID') else 'RUNTIME_ERROR'}[code]
        out['a_con_mancanze'] = False
        warns = [w for w in (out.get('warnings') or []) if not str(w).startswith(('SOLUZIONE_A_CON_MANCANZE', 'SOLUZIONE_A_EMERGENZA'))]
        out['warnings'] = [f'{code}: {msg}'] + [f"TURNO_MANUALE_NON_CONFORME: {c['persona']} {c['giorno']} {c['fascia']}: {c['regola']}" for c in conflitti] + warns
    return out


_run_scheduler_v91_public = run_scheduler


def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    is_a = (not allow_overtime) and str(solution_label or 'A').upper().startswith('A')
    out = _run_scheduler_v91_public(data, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h, solution_label=solution_label)
    if isinstance(out, dict):
        try:
            _v93_esito(data if isinstance(data, dict) else {}, out, is_a)
        except Exception as ex:  # la classificazione non deve mai far perdere l'orario calcolato
            out.setdefault('diagnostics', {})['esito_v93_errore'] = repr(ex)
    return out


# v96: involucro pubblico finale. Imposta la regola di arresto del file (config.arresto_v96) e allega il riepilogo
# del monitoraggio (prima soluzione completa, soluzione finale, miglioramenti, motivo dell'arresto) a ogni soluzione.
_run_scheduler_v95_public = run_scheduler


def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    cfg = (data or {}).get('config') or {}
    pol = cfg.get('arresto_v96') if isinstance(cfg.get('arresto_v96'), dict) else {}
    if str(pol.get('modalita') or '').lower() == 'approfondita':
        pol = {**pol, 'stallo_s': None}
    _V96.reset(label=str(solution_label or 'A'), policy=pol,
               meta={'tempo_max_s': cfg.get('tempo_max_b_s' if allow_overtime else 'tempo_max_a_s')})
    try:
        out = _run_scheduler_v95_public(data, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h, solution_label=solution_label)
    finally:
        _V96.finished = True
    if isinstance(out, dict):
        try:
            out['monitoraggio_v96'] = _V96.summary()
        except Exception as ex:
            out.setdefault('diagnostics', {})['monitoraggio_v96_errore'] = repr(ex)
    return out


# ═══════════════════════════════════════════════════════════════════════
# v97 (T-263, secondo collaudo punto 21): VERSIONI DISTINTE E PROTOCOLLO DATI NUMERATO
#   programma (Desktop)  GOPVVersion.version          es. 98.2.0
#   notebook             NOTEBOOK_VERSION             es. NB-98.2
#   motore               _V93_ENGINE_BUILD            es. v98.2
#   protocollo           _V63_SOLVER_VERSION          nome storico del formato (v80_COPERTURA_REPARTI, invariato)
#   protocollo dati      _V97_PROTOCOLLO_DATI         numero intero, cresce quando cambia la struttura del file
#                        PD-2 = file v96 (obiettivi dalla curva, pianificazione, versioni_v96); PD-3 = file che dichiara
#                        il proprio numero (versioni_v96.protocollo_dati) e il riepilogo dello storico rotazioni.
#   I suffissi dei campi (fasce_v95, _v100, arresto_v96, ...) sono il nome della decisione che li ha introdotti, non una
#   versione: il motore accetta un file se il suo protocollo dati e' tra quelli accettati.
# ═══════════════════════════════════════════════════════════════════════
_V97_PROTOCOLLO_DATI = 3
_V97_PROTOCOLLO_DATI_ACCETTATI = (2, 3)  # PD-2: file della 95.0.0/96 senza numero dichiarato


def _v97_input_protocol(data):
    ver = (data or {}).get('versioni_v96') or {}
    try:
        return int(ver.get('protocollo_dati')) if ver.get('protocollo_dati') is not None else 2
    except Exception:
        return None


def _v97_check_input(data):
    """Messaggio in chiaro se il file non e' compatibile con questo motore, altrimenti None."""
    if not isinstance(data, dict):
        return 'Il file non e\' un input del programma.'
    if data.get('solver_engine_expected') not in (None, _V63_SOLVER_VERSION):
        return f"Protocollo del file {data.get('solver_engine_expected')!r}, motore {_V63_SOLVER_VERSION!r}: crea un nuovo file dal programma aggiornato."
    pd = _v97_input_protocol(data)
    if pd not in _V97_PROTOCOLLO_DATI_ACCETTATI:
        return (f'Protocollo dati del file PD-{pd}, questo motore accetta PD-{min(_V97_PROTOCOLLO_DATI_ACCETTATI)}..PD-{max(_V97_PROTOCOLLO_DATI_ACCETTATI)}: '
                'usa il notebook incluso nella stessa versione del programma che ha creato il file.')
    return None


def _v97_memoria_summary(data):
    """Riepilogo dello storico rotazioni contenuto nel file (punto 13): settimane consolidate PRECEDENTI alla settimana
    calcolata, dello stesso anno di riferimento e dell'anno prima. 0 settimane = l'equita' annuale non ha dati."""
    rot = (data or {}).get('rotazioni_v62') or (data or {}).get('rotazioni_v63') or {}
    hist = rot.get('rotazioni_history') or {}
    wk = (data or {}).get('week_start') or ''
    cur = _v96_week_monday(wk) if wk else None
    yr = _v93_reference_year(wk) if wk else None
    anno, prec, future, tot = [], [], [], 0
    for k in hist:
        m = _v96_week_monday(k)
        if m is None:
            continue
        tot += 1
        if cur is not None and m >= cur:
            future.append(m.isoformat()); continue
        y = _v93_reference_year(m.isoformat())
        (anno if y == yr else prec if yr is not None and y == yr - 1 else []).append(m.isoformat())
    return {'settimane_consolidate': tot, 'anno_riferimento': yr, 'settimane_anno': len(anno), 'settimane_anno_precedente': len(prec),
            'settimane_successive_ignorate': len(future), 'ultima': max(anno + prec) if (anno or prec) else None,
            'avviso': ('Nessuna settimana validata o pubblicata prima di questa nell\'anno: le rotazioni annuali (domeniche, sabati, '
                       'chiusure...) partono da zero. Valida le settimane passate nel programma per alimentare lo storico.')
            if not anno else ''}


_run_scheduler_v96_public = run_scheduler


def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    err = _v97_check_input(data)
    if err:
        d = data if isinstance(data, dict) else {}
        return {'week_start': d.get('week_start', ''), 'solver_input_id': d.get('solver_input_id', ''), 'turni': {},
                'solver_engine_version': _V63_SOLVER_VERSION, 'solver_engine_build': _V93_ENGINE_BUILD,
                'solver_status': 'INPUT_ERROR', 'solver_solution_mode': 'ERRORE_TECNICO', 'protocollo_dati': _V97_PROTOCOLLO_DATI,
                'esito_v93': {'codice': 'ERRORE_TECNICO', 'messaggio': err, 'importabile': False}, 'warnings': [f'INCOMPATIBILE: {err}']}
    out = _run_scheduler_v96_public(data, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h, solution_label=solution_label)
    if isinstance(out, dict):
        ver = (data or {}).get('versioni_v96') or {}
        out['protocollo_dati'] = _V97_PROTOCOLLO_DATI
        out['versioni_v97'] = {'motore': _V93_ENGINE_BUILD, 'protocollo': _V63_SOLVER_VERSION, 'protocollo_dati': _V97_PROTOCOLLO_DATI,
                               'protocollo_dati_input': _v97_input_protocol(data), 'desktop_input': ver.get('desktop') or (data or {}).get('app_version'),
                               'notebook_atteso': ver.get('notebook_atteso'), 'motore_atteso': ver.get('motore_atteso')}
        try:
            out['memoria_rotazioni_v97'] = _v97_memoria_summary(data)
        except Exception as ex:
            out.setdefault('diagnostics', {})['memoria_rotazioni_v97_errore'] = repr(ex)
    return out


# ═══════════════════════════════════════════════════════════════════════
# v97 (P2-6, D-340; rifacimento del lavoro T-220 andato perso) — indicatori DISTINTI al posto del punteggio unico.
# Ogni indicatore e' misurato a parte e dichiara quando non e' disponibile (mai 0 o 100 di comodo):
#   vincoli obbligatori (turni generati; i turni inseriti a mano sono decisioni del direttore e si contano a parte),
#   presidio minimo, obiettivo commerciale, Money Time, reparti (non controllati != 100%), ore di contratto,
#   equita' della settimana tra persone confrontabili, equita' annuale (entro tolleranza), riposi preferiti,
#   continuita' di reparto nel turno. Il vecchio 'score' resta nel file solo per compatibilita'.
# ═══════════════════════════════════════════════════════════════════════
def _v97_hm(v, default=None):
    try:
        if isinstance(v, (int, float)):
            return int(v)
        h, m = str(v).split(':')[:2]
        return int(h) * 60 + int(m)
    except Exception:
        return default


def _v415_nota_reparti(data, out):
    """D-415: dice su quali reparti e' calcolata la percentuale. Con i minimi di reparto spenti restava solo la cassa e
    «100%» sembrava riferito a tutti."""
    summ = ((out.get('diagnostics') or {}).get('post_solve_groups') or {}).get('summary_by_group') or {}
    si = [g for g, x in summ.items() if int(x.get('slot_controllati', 0) or 0) > 0]
    no = [g for g, x in summ.items() if not int(x.get('slot_controllati', 0) or 0)]
    if not si:
        return 'Nessun reparto con minimi da controllare (non è 100%).'
    return ('Calcolato solo su: ' + ', '.join(si) + '. Senza minimo da controllare: ' + ', '.join(no) + '.') if no else ''


def _v97_indicatori(data, out):
    ind = dict(out.get('indicatori_v100') or {})
    if ind.get('errore'):
        return ind
    cfg = (data or {}).get('config') or {}
    pct = lambda n, d: round(100.0 * n / d, 1) if d else None
    turni = out.get('turni') or {}
    rows = {}
    for d in DAYS:
        for r in turni.get(d) or []:
            if r.get('nome') and not str(r.get('causale') or '').strip():
                sg = _diag_segments_from_row(r)
                if sg:
                    rows[(r['nome'], d)] = (r, sg)
    locked = {(r.get('nome'), d) for d, rs in ((data or {}).get('turni_manual_locked') or {}).items() for r in rs or [] if r.get('nome')}
    planned = sorted({n for n, _ in rows})
    viol = ((out.get('diagnostics') or {}).get('employee_audit') or {}).get('hard_violations') or []
    manual_v = [v for v in viol if isinstance(v, dict) and (v.get('dipendente'), v.get('giorno') or v.get('a_giorno')) in locked]
    gen_v = [v for v in viol if isinstance(v, dict) and v not in manual_v]
    bad = {v.get('dipendente') for v in gen_v}
    ind['pct_vincoli'] = pct(len([n for n in planned if n not in bad]), len(planned))
    ind['violazioni_turni_a_mano'] = len(manual_v)
    # equita' settimanale: scarto max-min <= 1 tra persone confrontabili, per tipologia
    reg = (out.get('ottimizzazione_v91') or {}).get('regole_applicate') or {}
    eq = reg.get('equita_v96') or {}
    groups = [g for g in (eq.get('gruppi_confrontabili') or []) if len(g) > 1]
    split_min = _to_int(cfg.get('soglia_conteggio_spezzato_min', 120), 120)

    # v97 (P2-4, D-343): stessa classificazione del motore (categoria principale + attributi apertura/chiusura)
    TIPI_SETT = ('mattine', 'pomeriggi', 'intermedi', 'spezzati', 'aperture', 'chiusure', 'sabati', 'domeniche')

    def cnt(n):
        c = {k: 0 for k in TIPI_SETT}
        for d in DAYS:
            x = rows.get((n, d))
            if not x:
                continue
            sg = x[1]
            a = _v97_hm((cfg.get('apertura_min_gg') or {}).get(d), _v97_hm((cfg.get('apertura_gg') or {}).get(d)))
            b = _v97_hm((cfg.get('chiusura_min_gg') or {}).get(d), _v97_hm((cfg.get('chiusura_gg') or {}).get(d)))
            c['sabati'] += d == 'SAB'
            c['domeniche'] += d == 'DOM'
            if a is None or b is None:
                continue
            tt = _v96_shift_type(sg, a, b, split_min)
            if tt:
                c[{'mattina': 'mattine', 'pomeriggio': 'pomeriggi', 'spezzato': 'spezzati'}.get(tt, 'intermedi')] += 1
            fl = _v93_shift_flags(sg, a, b, split_min)
            c['aperture'] += fl['apertura']
            c['chiusure'] += fl['chiusura']
        return c
    pairs = ok = 0
    worst = 0
    det = []
    for g in groups:
        cs = {n: cnt(n) for n in g}
        for k in TIPI_SETT:
            vals = [c[k] for c in cs.values()]
            sc = max(vals) - min(vals)
            pairs += 1
            ok += sc <= 1
            worst = max(worst, sc)
            if sc > 1:
                det.append({'tipo': k, 'scarto': sc, 'gruppo': list(g),
                            'piu': [n for n, c in cs.items() if c[k] == max(vals)], 'meno': [n for n, c in cs.items() if c[k] == min(vals)],
                            'max': max(vals), 'min': min(vals)})
    ind['equita_settimana_dettaglio'] = det
    ind['equita_settimana_tipi'] = list(TIPI_SETT)
    ind['pct_equita_settimana'] = pct(ok, pairs)
    ind['equita_settimana_scarto_max'] = worst if pairs else None
    # equita' annuale: misure entro la tolleranza (solo dove c'e' un confronto)
    tot = inside = 0
    for nm, r in (eq.get('persone') or {}).items():
        for k in ('domeniche', 'sabati', 'chiusure', 'spezzati'):
            x = r.get(k) if isinstance(r, dict) else None
            if isinstance(x, dict) and float(x.get('tolleranza') or 0) > 0:
                tot += 1
                inside += abs(float(x.get('scostamento') or 0)) <= float(x.get('tolleranza') or 0)
    ind['pct_equita_anno'] = pct(inside, tot)
    pr = out.get('riposi_preferiti_v94') or []
    ind['pct_preferenze'] = pct(sum(1 for x in pr if x.get('rispettata')), len(pr))
    ind['preferenze_totali'] = len(pr)
    try:
        cr = None
        emps = {e.get('nome'): e for e in (data or {}).get('dipendenti') or []}
        tot_r = same = 0
        for (n, d), (r, sg) in rows.items():
            ra = [x for x in (r.get('reparti_assegnati') or []) if isinstance(x, dict) and x.get('gruppo')]
            tot_r += 1
            same += len({str(x.get('gruppo')).upper() for x in ra}) <= 1
        cr = pct(same, tot_r)
    except Exception:
        cr = None
    ind['pct_continuita_reparto'] = cr
    L = [
        ('vincoli', 'Regole obbligatorie rispettate (persone)', ind.get('pct_vincoli'), 'Turni generati da Colab. ' + (f"{ind['violazioni_turni_a_mano']} scostamenti sono in turni inseriti a mano (tua decisione)." if ind['violazioni_turni_a_mano'] else '')),
        ('presidio', 'Presidio minimo coperto (fasce)', ind.get('pct_min_reale'), ''),
        ('commerciale', 'Obiettivo commerciale coperto', ind.get('pct_curva'), '' if ind.get('obiettivo_commerciale_significativo') else 'Non misurabile: l’obiettivo coincide con il minimo.'),
        ('money_time', 'Money Time coperto', ind.get('pct_mt'), ''),
        ('reparti', 'Minimi di reparto coperti', ind.get('pct_reparti'), _v415_nota_reparti(data, out)),
        ('ore', 'Ore di contratto esatte (persone)', ind.get('pct_ore_esatte'), ''),
        ('equita_settimana', 'Equità della settimana tra confrontabili', ind.get('pct_equita_settimana'), ((f"scarto massimo {worst}" + (': ' + ', '.join(sorted({x['tipo'] for x in det})) + ' oltre 1 tra persone confrontabili' if det else '')) if pairs else 'Nessun gruppo di persone confrontabili.')),
        ('equita_anno', 'Equità annuale entro tolleranza', ind.get('pct_equita_anno'), '' if tot else 'Storico insufficiente per il confronto annuale.'),
        ('preferenze', 'Riposi preferiti rispettati', ind.get('pct_preferenze'), ('; '.join(x.get('spiegazione') or '' for x in pr if not x.get('rispettata'))[:400] if pr else 'Nessuna preferenza di riposo indicata.')),
        ('continuita', 'Turni senza cambio di reparto', ind.get('pct_continuita_reparto'), ''),
    ]
    ind['indicatori'] = [{'k': k, 'etichetta': l, 'valore': v, 'disponibile': v is not None, 'nota': nt} for k, l, v, nt in L]
    ind['versione_indicatori'] = 'v97'
    return ind


_run_scheduler_v97_ind = run_scheduler


def run_scheduler(data, allow_overtime=False, overtime_max_h=None, solution_label='A'):
    out = _run_scheduler_v97_ind(data, allow_overtime=allow_overtime, overtime_max_h=overtime_max_h, solution_label=solution_label)
    if isinstance(out, dict) and isinstance(out.get('indicatori_v100'), dict) and out.get('turni'):
        try:
            out['indicatori_v100'] = _v97_indicatori(data, out)
        except Exception as exc:  # gli indicatori non devono mai impedire il risultato
            out['indicatori_v100']['errore_v97'] = repr(exc)
    if isinstance(out, dict):
        try:  # BUG-351: thread richiesti dal programma e thread usati davvero (mai oltre le CPU disponibili)
            cfg = (data or {}).get('config') or {}
            out['thread_cpu_v97'] = {'richiesti': _v91_workers_richiesti(cfg), 'usati': _v91_workers(cfg), 'cpu_disponibili': _v97_cpu_disponibili()}
        except Exception:
            pass
    return out
