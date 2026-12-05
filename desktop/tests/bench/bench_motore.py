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

DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
ABS = {'FERIE', 'MALATTIA', 'PERMESSO', 'CONGEDO', 'ASPETTATIVA', 'ASSENZA NON RETRIBUITA', 'FORMAZIONE', 'INDISPONIBILE', 'FESTIVITA'}


def tm(s):
    if not s:
        return None
    h, m = str(s).split(':')
    return int(h) * 60 + int(m)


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


# ───────────────────────────── verificatore indipendente ─────────────────────────────
def segments(row):
    out = []
    for a, b in (('e1', 'u1'), ('e2', 'u2'), ('e3', 'u3'), ('e4', 'u4')):
        s, e = tm(row.get(a)), tm(row.get(b))
        if s is not None and e is not None and e > s:
            out.append((s, e))
    return sorted(out)


def opening(inp, d):
    cfg = inp['config']
    if (cfg.get('chiuso_gg') or {}).get(d):
        return None
    o = (cfg.get('apertura_min_gg') or {}).get(d, cfg.get('apertura_min'))
    c = (cfg.get('chiusura_min_gg') or {}).get(d, cfg.get('chiusura_min'))
    if o is None or c is None or o < 0 or c <= o:
        return None
    return int(o), int(c)


def group_at(row, emp, sl, explicit_only=False):
    """Reparto alla fascia: assegnazione esplicita, altrimenti reparto di appartenenza (come il programma)."""
    for r in row.get('reparti_assegnati') or []:
        a, b = tm(r.get('da')), tm(r.get('a'))
        if a is not None and b is not None and a <= sl < b:
            return str(r.get('gruppo') or '').strip().upper()
    return None if explicit_only else (str((emp or {}).get('gruppo_presidio') or '').strip().upper() or None)


def can_cover(emp, g):
    skills = {str(x).strip().upper() for x in [emp.get('gruppo_presidio')] + list(emp.get('reparti_abilitati') or []) if x}
    return (g in skills) or (g == 'CASSA' and bool(emp.get('indennita_cassa')))


def evaluate(inp, out, previous=None):
    cfg = inp['config']
    rules = (cfg.get('rules_v61') or {})
    lim = rules.get('limiti') or {}
    modes = rules.get('vincoli') or {}
    gran = int(cfg.get('gran_slot', 15) or 15)
    emps = {e['nome']: e for e in inp['dipendenti']}
    gdefs = {str(g['nome']).upper(): g for g in inp.get('gruppi_presidio') or [] if not g.get('escludi')}
    curve_groups = {n for n, g in gdefs.items() if g.get('segue_curva_ingressi', True) is not False}
    money = cfg.get('money_time') or {}
    turni = out.get('turni') or {}
    rows = {d: {r['nome']: r for r in turni.get(d, []) if r.get('nome')} for d in DAYS}
    viol = []

    def v(code, msg):
        viol.append({'codice': code, 'dettaglio': msg})

    min_shift = int(round(float(lim.get('min_ore_turno', 3)) * 60))
    max_shift = int(round(float(lim.get('max_ore_giorno', 8)) * 60))
    min_part = int(round(float(lim.get('min_parte_spezzato_h', 3)) * 60))
    min_pause = max(int(lim.get('pausa_ccnl_min', 30)), int(round(float(lim.get('min_pausa_spezzato_h', .5)) * 60)))
    max_pause = int(round(float(lim.get('max_pausa_spezzato_h', 3)) * 60))
    rest_min = 660
    split_thr = int(cfg.get('soglia_conteggio_spezzato_min', 120) or 120)
    locked = {(d, r['nome']): r for d, rs in (inp.get('turni_manual_locked') or {}).items() for r in rs or []}

    per = {n: {'h': 0.0, 'days': [], 'span': {}, 'splits': 0, 'split_any': 0, 'weekend': 0, 'close': 0, 'open': 0, 'dept_changes': 0} for n in emps}
    for d in DAYS:
        op = opening(inp, d)
        for n, r in rows[d].items():
            segs = segments(r)
            caus = str(r.get('causale') or '').strip().upper()
            e = emps.get(n)
            if not e or not segs or caus in ABS:
                continue
            tot = sum(b - a for a, b in segs)
            p = per[n]
            p['h'] += tot / 60.0; p['days'].append(d); p['span'][d] = (segs[0][0], segs[-1][1])
            if d in ('SAB', 'DOM'):
                p['weekend'] += 1
            if op and segs[-1][1] >= op[1]:
                p['close'] += 1
            if op and segs[0][0] <= op[0]:
                p['open'] += 1
            # assenze / indisponibilita
            reasons = {str(x.get('giorno')).upper(): str(x.get('motivo')).upper() for x in e.get('dettaglio_indisponibilita') or []}
            if d in (e.get('indisponibile_settimana') or []) or e.get('in_ferie_settimana'):
                v('LAVORO_IN_ASSENZA', f'{d} {n} ({reasons.get(d, "INDISPONIBILE")})')
            if d in (e.get('off_days_fissi') or []):
                v('GIORNO_OFF_FISSO', f'{d} {n}')
            if d in ('SAB', 'DOM') and e.get('wk_disponibile') is False:
                v('WEEKEND_NON_DISPONIBILE', f'{d} {n}')
            for it in (e.get('fasce_orarie_indisp') or {}).get(d, []):
                a, b = tm(it.get('dal')), tm(it.get('al'))
                if any(min(s2, b) > max(s1, a) for s1, s2 in segs):
                    v('INDISPONIBILITA_ORARIA', f'{d} {n} {it.get("dal")}-{it.get("al")}')
            if not op:
                v('TURNO_GIORNO_CHIUSO', f'{d} {n}')
            elif segs[0][0] < op[0] or segs[-1][1] > op[1]:
                v('FUORI_APERTURA', f'{d} {n}')
            if (d, n) in locked:
                if segments(locked[(d, n)]) != segs:
                    v('TURNO_BLOCCATO_MODIFICATO', f'{d} {n}')
                continue  # le regole di durata non si applicano ai turni bloccati dall'utente
            if tot < min_shift:
                v('TURNO_TROPPO_CORTO', f'{d} {n} {tot}m')
            if tot > max_shift:
                v('TURNO_TROPPO_LUNGO', f'{d} {n} {tot}m')
            if any(b - a > 360 for a, b in segs):
                v('SEGMENTO_OLTRE_6H', f'{d} {n}')
            if tot > 360 and len(segs) < 2:
                v('PAUSA_MANCANTE', f'{d} {n}')
            if len(segs) > 2:
                v('PIU_DI_DUE_PARTI', f'{d} {n}')
            if len(segs) >= 2:
                gaps = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]
                p['split_any'] += 1
                if max(gaps) >= split_thr:
                    p['splits'] += 1
                if tot <= 360:
                    v('SPEZZATO_SOTTO_6H', f'{d} {n}')
                if any(b - a < min_part for a, b in segs):
                    v('PARTE_SPEZZATO_CORTA', f'{d} {n}')
                if min(gaps) < min_pause:
                    v('PAUSA_CORTA', f'{d} {n}')
                if max(gaps) > max_pause:
                    v('PAUSA_LUNGA', f'{d} {n}')
            # cambi reparto dentro il turno
            seq = [group_at(r, e, sl) for a, b in segs for sl in range(a, b, gran)]
            seq = [g for g in seq if g]
            p['dept_changes'] += sum(1 for i in range(1, len(seq)) if seq[i] != seq[i - 1])

    dom_prev = inp.get('domenica_precedente') or {}
    for n, p in per.items():
        e = emps[n]
        if 'LUN' in p['span'] and n in dom_prev and (1440 - int(dom_prev[n]) + p['span']['LUN'][0]) < rest_min:
            v('RIPOSO_11H', f'{n} DOM prec-LUN')
        for i in range(6):
            a, b = p['span'].get(DAYS[i]), p['span'].get(DAYS[i + 1])
            if a and b and 1440 - a[1] + b[0] < rest_min:
                v('RIPOSO_11H', f'{n} {DAYS[i]}-{DAYS[i + 1]}')
        base_days = int(e.get('giorni_lav_contratto') or (7 - int(e.get('riposi_min', 2))))
        outside = sum(1 for x in (e.get('ore_lavorate_fuori_pv') or {}).values() if float(x or 0) > 0)
        if len(p['days']) + outside > base_days:
            v('RIPOSI_MINIMI', f'{n} {len(p["days"])}+{outside} giorni, massimo {base_days}')
        if str(modes.get('max_giorni_consecutivi', 'soft')) == 'hard':
            run = best = 0
            for d in DAYS:
                run = run + 1 if d in p['span'] else 0; best = max(best, run)
            if best > int(lim.get('max_giorni_consecutivi', 6)):
                v('GIORNI_CONSECUTIVI', n)

    # coperture
    cov_min_tot = cov_min_gap = 0
    min_pers_gap = 0  # persone-fascia mancanti sul minimo di negozio
    rep_tot = rep_gap = 0
    rep_pers = {}  # reparto -> persone-fascia mancanti
    tgt_tot = tgt_met = mt_tot = mt_met = over = mismatch = 0
    per_rep = {}
    hour = lambda sl: f'{sl // 60:02d}:00'
    pmin = cfg.get('presidio_min_fasce') or inp.get('presidio_min') or {}
    keys_gap = []
    keys_conf = any(e.get('chiavi_apertura') or e.get('chiavi_chiusura') for e in emps.values())
    for d in DAYS:
        op = opening(inp, d)
        if not op:
            continue
        target_day = (inp.get('presidio') or {}).get(d) or {}
        min_day = pmin.get(d) or {}
        default_min = int(cfg.get('presidio_min_default', 3))
        working = [(n, r, segments(r)) for n, r in rows[d].items() if segments(r) and str(r.get('causale') or '').strip().upper() not in ABS and n in emps]
        for sl in range(op[0], op[1], gran):
            present = [(n, r) for n, r, segs in working if any(a <= sl < b for a, b in segs)]
            general = 0
            gcount = {}
            for n, r in present:
                e = emps[n]
                g = group_at(r, e, sl)
                if e.get('escluso_presidio') or e.get('escluso_pianificazione') or str(e.get('gruppo_presidio', '')).upper() == 'REGIA':
                    continue
                if g and can_cover(e, g):
                    gcount[g] = gcount.get(g, 0) + 1
                eff = g or str(e.get('gruppo_presidio') or '').upper()
                if eff in curve_groups or eff not in gdefs:
                    general += 1
            req = int(min_day.get(hour(sl), min_day.get('_min_default', default_min)) or 0)
            tgt = float(target_day.get(hour(sl), req) or req)
            tgt = max(req, int(round(tgt)))
            cov_min_tot += 1
            if general < req:
                cov_min_gap += 1
                min_pers_gap += req - general
            tgt_tot += tgt; tgt_met += min(general, tgt); over += max(0, general - tgt); mismatch += abs(general - tgt)
            if (money.get(d) or {}).get(hour(sl)):
                mt_tot += tgt; mt_met += min(general, tgt)
            for gname, gd in gdefs.items():
                if gd.get('vincolo_min_attivo') is False:
                    continue
                gs, ge = tm(gd.get('ore_dal')) or op[0], tm(gd.get('ore_al')) or op[1]
                if not (gs <= sl < ge):
                    continue
                r_req = int(gd.get('min', 0) or 0)
                if r_req <= 0:
                    continue
                rep_tot += 1
                have = gcount.get(gname, 0)
                x = per_rep.setdefault(gname, [0, 0]); x[0] += 1
                if have < r_req:
                    rep_gap += 1; x[1] += 1
                    rep_pers[gname] = rep_pers.get(gname, 0) + (r_req - have)
        if keys_conf:
            first, last = op[0], op[1] - gran
            for flag, sl, lab in (('chiavi_apertura', first, 'CHIAVI_APERTURA'), ('chiavi_chiusura', last, 'CHIAVI_CHIUSURA')):
                have = sum(1 for n, r, segs in working if emps[n].get(flag) and any(a <= sl < b for a, b in segs))
                if have < int(inp.get('apertura_min_chiavi' if flag == 'chiavi_apertura' else 'chiusura_min_chiavi', 1) or 1):
                    keys_gap.append(f'{lab} {d}')

    # ore contrattuali (target netto del motore: stessa regola nelle due versioni)
    audit = {x.get('dipendente'): x for x in ((out.get('diagnostics') or {}).get('employee_audit') or {}).get('employees') or []}
    hours_abs_dev = 0.0; exact = measured = 0; ot_h = 0.0; under_h = 0.0
    ot_cap = float(out.get('_bench_ot_cap_h', 0.0) or 0.0)
    within = 0; over_cap_h = 0.0; per_emp_hours = {}
    for n, e in emps.items():
        a = audit.get(n)
        if not a or a.get('excluded_reason') or a.get('ore_target_nette') is None:
            continue
        tgt = float(a['ore_target_nette'])
        got = per[n]['h'] + sum(float(x or 0) for x in (e.get('ore_lavorate_fuori_pv') or {}).values()) * 0  # fuori PV gia' scalato dal target
        dev = got - tgt
        measured += 1
        exact += abs(dev) < .26
        hours_abs_dev += abs(dev)
        ot_h += max(0.0, dev); under_h += max(0.0, -dev)
        within += (dev > -.26 and dev < ot_cap + .26)
        over_cap_h += max(0.0, dev - ot_cap)
        per_emp_hours[n] = {'contratto_netto_h': round(tgt, 2), 'assegnate_h': round(got, 2), 'scarto_h': round(dev, 2)}

    # equita' rotazioni: tasso cumulato (storico 8 settimane + settimana) per giorno contrattuale
    hist = ((inp.get('rotazioni_v62') or {}).get('rotazioni_history') or {})
    weeks = len(hist) + 1
    def cum(n, key):
        return sum(int(((w.get('dipendenti') or {}).get(n) or {}).get(key, 0) or 0) for w in hist.values())
    wk_rates, cl_rates, sp_rates = [], [], []
    for n, e in emps.items():
        if e.get('in_ferie_settimana') or e.get('wk_disponibile') is False or not per[n]['days']:
            continue
        days = weeks * int(e.get('giorni_lav_contratto') or 5)
        wk_rates.append((cum(n, 'sabati') + cum(n, 'domeniche') + per[n]['weekend']) / days)
        cl_rates.append((cum(n, 'chiusure') + per[n]['close']) / days)
        sp_rates.append((cum(n, 'spezzati') + per[n]['splits']) / days)
    sd = lambda xs: round(statistics.pstdev(xs), 4) if len(xs) > 1 else 0.0

    # rotazione corrente vs storico: chi ha lavorato piu' weekend in passato dovrebbe farne meno ora
    pairs = [(cum(n, 'sabati') + cum(n, 'domeniche'), per[n]['weekend']) for n, e in emps.items()
             if not e.get('in_ferie_settimana') and e.get('wk_disponibile') is not False and per[n]['days']]
    corr = None
    if len(pairs) > 2:
        xs, ys = zip(*pairs)
        if statistics.pstdev(xs) > 0 and statistics.pstdev(ys) > 0:
            corr = round(statistics.correlation(xs, ys), 3)

    # stabilita' rispetto a un piano precedente (rigenerazione parziale)
    changed = None
    if previous:
        prev_rows = {d: {r['nome']: segments(r) for r in previous.get(d, []) if r.get('nome')} for d in DAYS}
        frozen = set(out.get('_bench_frozen_days') or [])
        changed = 0
        for d in DAYS:
            if d in frozen:
                continue
            for n in emps:
                if prev_rows[d].get(n, []) != segments(rows[d].get(n, {})):
                    changed += 1

    # riposi non consecutivi (preferenza): giorni non lavorati e non di assenza/chiusura non adiacenti
    nonconsec = 0
    for n, e in emps.items():
        if e.get('in_ferie_settimana') or not per[n]['days']:
            continue
        absent = set(e.get('indisponibile_settimana') or [])
        rest = [i for i, d in enumerate(DAYS) if d not in per[n]['span'] and d not in absent and opening(inp, d)]
        if len(rest) >= 2 and any(rest[i + 1] - rest[i] > 1 for i in range(len(rest) - 1)):
            nonconsec += 1
    worked = [n for n in emps if per[n]['days']]
    op_rate = [per[n]['open'] / len(per[n]['days']) for n in worked]
    cl_rate = [per[n]['close'] / len(per[n]['days']) for n in worked]
    split_days = sum(p['splits'] for p in per.values())
    split_any = sum(p['split_any'] for p in per.values())
    pct = lambda a, b: round(100.0 * a / b, 2) if b else 100.0
    m = {
        'stato': out.get('solver_status'), 'modalita': out.get('solver_solution_mode'),
        'copertura_minima_pct': pct(cov_min_tot - cov_min_gap, cov_min_tot), 'fasce_sotto_minimo': cov_min_gap,
        'copertura_reparti_pct': pct(rep_tot - rep_gap, rep_tot), 'fasce_reparto_sotto_minimo': rep_gap,
        'reparti': {g: pct(t - gp, t) for g, (t, gp) in per_rep.items()},
        'copertura_fabbisogno_pct': pct(tgt_met, tgt_tot), 'copertura_money_time_pct': pct(mt_met, mt_tot),
        'persone_fascia_oltre_fabbisogno': over, 'scarto_fabbisogno_persone_fascia': mismatch,
        'dipendenti_ore_esatte_pct': pct(exact, measured), 'scarto_ore_totale_h': round(hours_abs_dev, 2),
        'ore_mancanti_h': round(under_h, 2), 'straordinari_h': round(ot_h, 2),
        'straordinario_dichiarato_h': out.get('straordinario_totale_solver_h', 0),
        'equita_weekend_dev_std': sd(wk_rates), 'equita_chiusure_dev_std': sd(cl_rates), 'equita_spezzati_dev_std': sd(sp_rates),
        'correlazione_weekend_storico_vs_settimana': corr,
        'spezzati_conteggiati': split_days, 'giorni_in_due_parti': split_any,
        'cambi_reparto_nel_turno': sum(p['dept_changes'] for p in per.values()),
        'chiavi_mancanti': len(keys_gap),
        'minimo_ore_fascia_scoperte_h': round(cov_min_gap * gran / 60.0, 2),
        'minimo_ore_persona_mancanti_h': round(min_pers_gap * gran / 60.0, 2),
        'reparti_ore_fascia_scoperte_h': {g: round(gp * gran / 60.0, 2) for g, (t, gp) in per_rep.items() if gp},
        'reparti_ore_persona_mancanti_h': {g: round(v * gran / 60.0, 2) for g, v in rep_pers.items()},
        'fabbisogno_ore_persona_mancanti_h': round((tgt_tot - tgt_met) * gran / 60.0, 2),
        'money_time_ore_persona_mancanti_h': round((mt_tot - mt_met) * gran / 60.0, 2),
        'fabbisogno_ore_persona_coperte_h': round(tgt_met * gran / 60.0, 2),
        'dipendenti_ore_entro_tetto_pct': pct(within, measured), 'ore_oltre_tetto_h': round(over_cap_h, 2),
        'ore_per_dipendente': per_emp_hours,
        'riposi_non_consecutivi_persone': nonconsec,
        'aperture_quota_dev_std': sd(op_rate), 'chiusure_quota_dev_std': sd(cl_rate),
        'violazioni': len(viol), 'violazioni_dettaglio': viol[:40],
        'turni_cambiati_vs_piano_precedente': changed,
    }
    # Indice di qualita' (0-100, trasparente): minimi 35%, reparti 15%, fabbisogno 20%, Money Time 10%,
    # ore esatte 10%, assenza violazioni 10% (ogni violazione -2 punti fino a 0).
    m['indice_qualita'] = round(.35 * m['copertura_minima_pct'] + .15 * m['copertura_reparti_pct'] + .20 * m['copertura_fabbisogno_pct']
                                + .10 * m['copertura_money_time_pct'] + .10 * m['dipendenti_ore_esatte_pct']
                                + .10 * max(0.0, 100.0 - 20.0 * len(viol)), 2)
    return m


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
