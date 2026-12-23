#@title ③ Verificatore indipendente degli orari (codice nascosto)
"""Verificatore indipendente degli orari (Fase 8) e confronto pilota con l'orario manuale (v91.1).

Fonte unica usata:
  * dal benchmark (`desktop/tests/bench/bench_motore.py`, che lo importa);
  * dal notebook Colab, cella «Verificatore e confronto pilota» (copia identica, controllata da test_pilota91.py).
Non usa le statistiche del motore, tranne il target ore netto per dipendente (`employee_audit`), la cui regola
e' la stessa per l'orario manuale e per quello del motore (dipende solo dall'input).
Nessuna dipendenza oltre la libreria standard di Python.
"""
import copy, csv, io, json, statistics

DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
ABS = {'FERIE', 'MALATTIA', 'PERMESSO', 'CONGEDO', 'ASPETTATIVA', 'ASSENZA NON RETRIBUITA', 'FORMAZIONE', 'INDISPONIBILE', 'FESTIVITA'}


def tm(s):
    if not s:
        return None
    h, m = str(s).split(':')
    return int(h) * 60 + int(m)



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


def forced_at(row, sl):
    """v92: reparto della copertura assegnata dal direttore (reparti_assegnati con forzata) alla fascia, oppure ''."""
    for r in (row or {}).get('reparti_assegnati') or []:
        a, b = tm(r.get('da')), tm(r.get('a'))
        if r.get('forzata') and a is not None and b is not None and a <= sl < b:
            return str(r.get('gruppo') or '').strip().upper()
    return ''


def can_cover(emp, g):
    skills = {str(x).strip().upper() for x in [emp.get('gruppo_presidio')] + list(emp.get('reparti_abilitati') or []) if x}
    return (g in skills) or (g == 'CASSA' and bool(emp.get('indennita_cassa')))


def group_min_v95(gd, d, sl, op):
    """v95: minimo della fascia del reparto (fasce_v95 risolte dal programma); '' = apertura/chiusura."""
    for it in (gd.get('fasce_v95') or {}).get(d) or []:
        a = tm(it.get('dal')) if it.get('dal') else op[0]
        b = tm(it.get('al')) if it.get('al') else op[1]
        if a <= sl < b:
            try:
                return max(0, int(float(it.get('min') or 0)))
            except (TypeError, ValueError):
                return 0
    return 0


def group_min(gd, d, sl):
    """Minimo del reparto alla fascia, come lo esporta il programma: griglia min/ora attiva -> solo le celle > 0
    (vuota o 0 = nessun minimo); griglia spenta -> minimo fisso del reparto. Fascia oraria ore_dal/ore_al gia' filtrata."""
    grid = gd.get('presidio_ore') or {}
    active = bool(gd.get('presidio_ore_attivo')) if 'presidio_ore_attivo' in gd else (isinstance(grid, dict) and bool(grid))
    if active and isinstance(grid, dict):
        try:
            return max(0, int(float(((grid.get(d) or {}).get(f'{sl // 60:02d}:00')) or 0)))
        except (TypeError, ValueError):
            return 0
    try:
        return max(0, int(float(gd.get('min', gd.get('target', 0)) or 0)))
    except (TypeError, ValueError):
        return 0


def group_off(modes, gname, gd):
    """D-415: minimo del reparto spento nelle Regole (generale «reparti» o «cassa»), salvo scelta propria del reparto."""
    norm = lambda v: str(v or '').strip().lower()
    own = norm(gd.get('modalita_v95'))
    if own in ('hard', 'soft', 'off'):
        return own == 'off'
    return norm(modes.get('cassa_min' if gd.get('solo_cassa') or gname == 'CASSA' else 'presidio_min_reparto')) == 'off'


def evaluate(inp, out, previous=None, dettaglio=None):
    """dettaglio: lista facoltativa; se passata riceve una riga per giorno/fascia (minimo, presenti, obiettivo,
    Money Time, reparti {nome: [presenti, minimo]})."""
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
    # D-408: riposo tra turni, ore di fila e ore minime per spezzare sono valori di Regole (predefiniti 11 h, 6 h, 6 h);
    # con regola preferibile o spenta non sono violazioni.
    def _ore(k, d):
        try:
            x = float(lim.get(k, d))
        except (TypeError, ValueError):
            x = d
        return int(round((x if x > 0 else d) * 60))
    rest_min = _ore('riposo_tra_turni_h', 11) if (str(modes.get('riposo_11h', 'hard')).lower() == 'hard' or not (rules.get('meta') or {}).get('v408')) else 0
    max_cont = _ore('max_ore_continue_h', 6) if str(modes.get('max_ore_continue', 'hard')).lower() == 'hard' else 1440
    split_from = _ore('spezzato_min_ore_giorno', 6)
    no6_hard = str(modes.get('no_spezzato_sotto_6h', 'hard')).lower() == 'hard'
    # v97 (P1-2): «turno con pausa» (pausa fino a pausa_breve_max_min, 60' predefiniti) non e' uno spezzato.
    pausa_breve = 0 if str(modes.get('parti_turno_con_pausa', 'soft')).lower() == 'off' else int(lim.get('pausa_breve_max_min', cfg.get('pausa_breve_max_min', 60)) or 0)
    parti_pausa_hard = str(modes.get('parti_turno_con_pausa', 'soft')).lower() == 'hard'
    split_thr = int(cfg.get('soglia_conteggio_spezzato_min', 120) or 120)
    locked = {(d, r['nome']): r for d, rs in (inp.get('turni_manual_locked') or {}).items() for r in rs or []}
    # v98.1 (EV-22): attività operative. Chi è in un'attività non «vendita» non conta nel presidio né nei reparti.
    acts = inp.get('attivita_v100') or []
    act_sale = {str(a.get('id')): bool(a.get('vendita')) for a in acts}

    def act_at(row, sl):
        for a in (row or {}).get('attivita') or []:
            x, y = tm(a.get('da')), tm(a.get('a'))
            if x is not None and y is not None and x <= sl < y:
                return str(a.get('id'))
        return None

    per = {n: {'h': 0.0, 'days': [], 'span': {}, 'splits': 0, 'splits_tutti': 0, 'split_any': 0, 'weekend': 0, 'close': 0, 'open': 0, 'dept_changes': 0} for n in emps}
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
                # v98.2 (EV-36): fuori orario ammesso solo se in quei minuti la persona fa un'attività operativa
                acts98 = [(tm(z.get('da')), tm(z.get('a'))) for z in (r.get('attivita') or []) if isinstance(z, dict)]
                acts98 = [(x, y) for x, y in acts98 if x is not None and y is not None and y > x]
                outside = [(s1, min(s2, op[0])) for s1, s2 in segs if s1 < op[0]] + [(max(s1, op[1]), s2) for s1, s2 in segs if s2 > op[1]]
                # D-392: pre-apertura / post-chiusura della regola, per chi è tra gli «ammessi»
                f392 = [(int(t), int(t) + 15) for w in ((inp.get('fuori_orario_v392') or {}).get(d) or []) if n in (w.get('ammessi') or [])
                        for t0 in (w.get('slots') or []) for t in range(int(t0), int(t0) + int((inp.get('config') or {}).get('gran_slot', 15) or 15), 15)]
                acts98 = acts98 + f392
                if not all(all(any(x <= t < y for x, y in acts98) for t in range(o1, o2)) for o1, o2 in outside if o2 > o1):
                    v('FUORI_APERTURA', f'{d} {n}')
            if (d, n) in locked:
                if segments(locked[(d, n)]) != segs:
                    v('TURNO_BLOCCATO_MODIFICATO', f'{d} {n}')
                continue  # le regole di durata non si applicano ai turni bloccati dall'utente
            if tot < min_shift:
                v('TURNO_TROPPO_CORTO', f'{d} {n} {tot}m')
            if tot > max_shift:
                v('TURNO_TROPPO_LUNGO', f'{d} {n} {tot}m')
            if any(b - a > max_cont for a, b in segs):
                v('SEGMENTO_OLTRE_6H', f'{d} {n}')
            if tot > max_cont and len(segs) < 2:
                v('PAUSA_MANCANTE', f'{d} {n}')
            if len(segs) > 2:
                v('PIU_DI_DUE_PARTI', f'{d} {n}')
            if len(segs) >= 2:
                gaps = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]
                p['split_any'] += 1
                if max(gaps) >= split_thr:
                    p['splits'] += 1
                con_pausa = max(gaps) <= pausa_breve
                p['splits_tutti'] += int(not con_pausa)  # D-409: il massimo a settimana li conta tutti
                if no6_hard and tot <= split_from and not con_pausa:
                    v('SPEZZATO_SOTTO_6H', f'{d} {n}')
                if any(b - a < (min_part if (parti_pausa_hard or not con_pausa) else min(min_part, 120)) for a, b in segs):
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
        # T-50: vale anche il minimo riposi full time / part time della pagina Regole (se presente)
        ft_h = float(cfg.get('ore_full_time', 40) or 40)
        rule_key = 'min_riposi_ft' if float(e.get('fte', 0) or 0) >= ft_h - 1e-6 else 'min_riposi_pt'
        if str(modes.get('riposi_minimi', 'hard')) != 'off' and lim.get(rule_key) is not None:
            base_days = min(base_days, 7 - max(0, min(6, int(lim.get(rule_key) or 0))))
        outside = sum(1 for x in (e.get('ore_lavorate_fuori_pv') or {}).values() if float(x or 0) > 0)
        if len(p['days']) + outside > base_days:
            v('RIPOSI_MINIMI', f'{n} {len(p["days"])}+{outside} giorni, massimo {base_days}')
        if str(modes.get('max_giorni_consecutivi', 'soft')) == 'hard':
            run = best = 0
            for d in DAYS:
                run = run + 1 if d in p['span'] else 0; best = max(best, run)
            if best > int(lim.get('max_giorni_consecutivi', 5)):
                v('GIORNI_CONSECUTIVI', n)
        # RC-2 (matrice regole): il limite spezzati obbligatorio era controllato
        # dal programma e dal motore ma non dal verificatore.
        if str(modes.get('max_spezzati_sett', 'soft')).lower() == 'hard':
            _ms = int(lim.get('max_spezzati_sett', cfg.get('max_spezzati_lunghi_sett', 3)) or 0)
            if p['splits_tutti'] > _ms:
                v('TROPPI_SPEZZATI', f'{n} {p["splits_tutti"]} spezzati, massimo {_ms}')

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
    # RC-01: le chiavi si verificano sempre secondo la regola (prima solo se qualcuno aveva un flag chiavi).
    def _kmin(k):
        v_ = inp.get(k, cfg.get(k, lim.get(k, 1)))
        try:
            return max(0, int(round(float(1 if v_ is None or v_ == '' else v_))))
        except (TypeError, ValueError):
            return 1
    keys_conf = True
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
                aid = act_at(r, sl)
                if aid is not None and not act_sale.get(aid, False):
                    continue
                fg = forced_at(r, sl)
                if fg:  # copertura assegnata dal direttore: conta anche se fuori presidio o non abilitato
                    gcount[fg] = gcount.get(fg, 0) + 1
                    if fg in curve_groups or fg not in gdefs:
                        general += 1
                    continue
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
            row_det = None
            if dettaglio is not None:
                row_det = {'giorno': d, 'fascia': f'{sl // 60:02d}:{sl % 60:02d}', 'minimo': req, 'presenti': general,
                           'obiettivo': tgt, 'money_time': bool((money.get(d) or {}).get(hour(sl))), 'reparti': {}}
                dettaglio.append(row_det)
            for gname, gd in gdefs.items():
                if gd.get('vincolo_min_attivo') is False or group_off(modes, gname, gd):
                    continue
                if isinstance(gd.get('fasce_v95'), dict):
                    r_req = group_min_v95(gd, d, sl, op)
                else:
                    gs, ge = tm(gd.get('ore_dal')) or op[0], tm(gd.get('ore_al')) or op[1]
                    if not (gs <= sl < ge):
                        continue
                    r_req = group_min(gd, d, sl)
                if r_req <= 0:
                    continue
                rep_tot += 1
                have = gcount.get(gname, 0)
                if row_det is not None:
                    row_det['reparti'][gname] = [have, r_req]
                x = per_rep.setdefault(gname, [0, 0]); x[0] += 1
                if have < r_req:
                    rep_gap += 1; x[1] += 1
                    rep_pers[gname] = rep_pers.get(gname, 0) + (r_req - have)
        if keys_conf:
            # AU-01 (audit 13/12): chiavi al primo ingresso e all'ultima uscita di ogni blocco continuo di presenza
            # (attività prima dell'apertura / dopo la chiusura comprese), non solo sullo slot commerciale.
            no_key = {str(b.get('id')) for b in (inp.get('attivita_v100') or []) if b.get('apertura') is False}
            iv = sorted(sg for _, _, segs in working for sg in segs)
            blocks = []
            for a, b in iv:
                if blocks and a <= blocks[-1][1]:
                    blocks[-1][1] = max(blocks[-1][1], b)
                else:
                    blocks.append([a, b])
            if not blocks:
                blocks = [[op[0], op[1]]]

            def _busy(r, at):
                for z in r.get('attivita') or []:
                    if isinstance(z, dict) and str(z.get('id')) in no_key and (tm(z.get('da')) or 0) <= at < (tm(z.get('a')) or 0):
                        return True
                return False
            for flag, lab, first in (('chiavi_apertura', 'CHIAVI_APERTURA', True), ('chiavi_chiusura', 'CHIAVI_CHIUSURA', False)):
                if str(modes.get(flag, 'hard')).lower() == 'off':
                    continue
                for a, b in blocks:
                    at = a if first else b - 1
                    have = sum(1 for n, r, segs in working if emps[n].get(flag) and any(x <= at < y for x, y in segs) and not _busy(r, at))
                    if have < _kmin('apertura_min_chiavi' if flag == 'chiavi_apertura' else 'chiusura_min_chiavi'):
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
    # v98.1 (EV-22): requisiti delle attività operative (al netto dei turni bloccati, come nel blocco del programma).
    act_short_slots = 0
    act_short_slots_hard = 0
    if acts:
        def act_people(d, aid, sl, src):
            return [n for n, r in src.items() if str(r.get('causale') or '').strip().upper() not in ABS
                    and any(str(a.get('id')) == aid and tm(a.get('da')) is not None and tm(a.get('da')) <= sl < (tm(a.get('a')) or 0)
                            for a in r.get('attivita') or [])]
        lk_rows = {d: {r.get('nome'): r for r in (inp.get('turni_manual_locked') or {}).get(d) or [] if r.get('nome')} for d in DAYS}
        for a in acts:
            aid, nome = str(a.get('id')), a.get('nome') or a.get('id')
            hard = bool(a.get('obbligatoria'))
            ab = set(a.get('abilitati') or [])
            for d in DAYS:
                for n, r in rows[d].items():
                    if (d, n) in locked:
                        continue
                    if any(str(x.get('id')) == aid for x in r.get('attivita') or []) and n not in ab:
                        v('ATTIVITA_NON_ABILITATO', f'{n} {d}: assegnato a «{nome}» senza abilitazione')
            for d, sl, mn, mx in a.get('slot_min') or []:
                if d not in DAYS:
                    continue
                net = len(act_people(d, aid, sl, rows[d])) - len(act_people(d, aid, sl, lk_rows[d]))
                if net < int(mn or 0):
                    act_short_slots += 1
                    if hard:
                        act_short_slots_hard += 1
                if net > int(mx or 0) >= 0 and int(mx or 0) > 0:
                    v('ATTIVITA_PERSONE_ECCEDENTI', f'«{nome}» {d} {sl // 60:02d}:{sl % 60:02d}: {net} persone oltre il massimo {mx}')
            for t in a.get('totali') or []:
                got = 0
                for d, sl in t.get('slots') or []:
                    if d in DAYS:
                        got += len(act_people(d, aid, int(sl), rows[d])) - len(act_people(d, aid, int(sl), lk_rows[d]))
                if got < int(t.get('need') or 0):
                    act_short_slots += int(t.get('need') or 0) - got
                    if hard:
                        v('ATTIVITA_ORE_MANCANTI', f'«{nome}»: {round((int(t.get("need") or 0) - got) * gran / 60.0, 2)} ore-persona mancanti')
            if hard and act_short_slots_hard:
                v('ATTIVITA_SCOPERTA', f'«{nome}»: {act_short_slots_hard} fasce sotto il minimo di persone')
                act_short_slots_hard = 0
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
        'chiavi_mancanti_dettaglio': keys_gap,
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
        'attivita_fasce_persona_mancanti': act_short_slots,
    }
    # P2-6 (D-340): indicatore distinto, non un voto: persone senza violazioni di regole obbligatorie.
    import re as _re
    _pv = set()
    for it in viol:
        for n in emps:
            if _re.search(r'(^|\s)' + _re.escape(str(n)) + r'(\s|$|\()', str(it.get('dettaglio', ''))):
                _pv.add(n)
    m['persone_con_violazioni'] = len(_pv)
    m['persone_senza_violazioni_obbligatorie_pct'] = pct(len(worked) - len(_pv & set(worked)), len(worked))
    # Indice di qualita' (0-100, trasparente): minimi 35%, reparti 15%, fabbisogno 20%, Money Time 10%,
    # ore esatte 10%, assenza violazioni 10% (ogni violazione -2 punti fino a 0).
    m['indice_qualita'] = round(.35 * m['copertura_minima_pct'] + .15 * m['copertura_reparti_pct'] + .20 * m['copertura_fabbisogno_pct']
                                + .10 * m['copertura_money_time_pct'] + .10 * m['dipendenti_ore_esatte_pct']
                                + .10 * max(0.0, 100.0 - 20.0 * len(viol)), 2)
    return m



# ───────────────────────────── diagnosi: perche' e dove correggere ─────────────────────────────
# Nomi delle pagine e dei campi come appaiono nel programma (menu a sinistra e schede).
P_PERSONE = 'Dipendenti e contratti'
P_REGOLE = 'Regole e presidi'
P_FERIE = 'Ferie e assenze'
P_GRIGLIA = 'Pianificazione turni'

VIOLAZIONI = {  # codice -> (perche', dove correggere)
    'LAVORO_IN_ASSENZA': ("turno assegnato in un giorno di assenza/indisponibilita'",
                          f"{P_GRIGLIA}: togliere il turno (se bloccato a mano); {P_FERIE}: controllare l'assenza"),
    'GIORNO_OFF_FISSO': ('turno nel giorno libero fisso della persona', f'{P_GRIGLIA}: turno bloccato; {P_PERSONE}: giorni liberi fissi'),
    'WEEKEND_NON_DISPONIBILE': ('turno nel weekend per chi non e\' disponibile nel weekend',
                                f'{P_PERSONE} -> scheda -> «Disponibile nel weekend»; {P_GRIGLIA}: turno bloccato'),
    'INDISPONIBILITA_ORARIA': ("turno sovrapposto a una fascia di indisponibilita'", f'{P_FERIE}: fascia oraria; {P_GRIGLIA}: turno bloccato'),
    'TURNO_GIORNO_CHIUSO': ('turno in un giorno di chiusura', f'{P_REGOLE} -> Orari di apertura; {P_GRIGLIA}: turno bloccato'),
    'FUORI_APERTURA': ("turno fuori dall'orario di apertura", f'{P_REGOLE} -> Orari di apertura; {P_GRIGLIA}: turno bloccato'),
    'TURNO_BLOCCATO_MODIFICATO': ('il turno con lucchetto e\' stato cambiato', f'{P_GRIGLIA}: turno con lucchetto di quella persona'),
    'TURNO_TROPPO_CORTO': ('turno piu\' corto della durata minima', f'{P_REGOLE} -> Durata dei turni -> minimo'),
    'TURNO_TROPPO_LUNGO': ('turno oltre il massimo ore al giorno', f'{P_REGOLE} -> Durata dei turni -> massimo'),
    'SEGMENTO_OLTRE_6H': ('piu\' di 6 ore continuative senza pausa', f'{P_GRIGLIA}: dividere il turno; {P_REGOLE} -> Turni spezzati'),
    'PAUSA_MANCANTE': ('oltre 6 ore senza pausa', f'{P_GRIGLIA}: inserire la pausa; {P_REGOLE} -> Turni spezzati'),
    'PIU_DI_DUE_PARTI': ('turno in piu\' di due parti', f'{P_GRIGLIA}: turno di quella persona'),
    'SPEZZATO_SOTTO_6H': ('spezzato con meno di 6 ore totali', f'{P_REGOLE} -> Turni spezzati -> «Niente spezzato sotto le 6 ore»'),
    'PARTE_SPEZZATO_CORTA': ('una parte dello spezzato e\' sotto il minimo', f'{P_REGOLE} -> Turni spezzati -> «Durata minima di ogni parte»'),
    'PAUSA_CORTA': ('pausa tra le due parti sotto il minimo', f'{P_REGOLE} -> Turni spezzati -> «Pausa tra le due parti»'),
    'PAUSA_LUNGA': ('pausa tra le due parti oltre il massimo', f'{P_REGOLE} -> Turni spezzati -> «Pausa tra le due parti»'),
    'RIPOSO_11H': ('meno di 11 ore tra la fine di un turno e l\'inizio del successivo',
                   f'{P_GRIGLIA}: turni di quei due giorni (anche la domenica precedente); {P_REGOLE} -> Riposi'),
    'RIPOSI_MINIMI': ('piu\' giorni lavorati di quelli ammessi (contratto o riposi minimi)',
                      f'{P_PERSONE} -> «Giorni lavorativi a settimana»; {P_REGOLE} -> Riposi -> tempo pieno / part time'),
    'GIORNI_CONSECUTIVI': ('troppi giorni lavorati di fila', f'{P_REGOLE} -> Riposi -> «Massimo giorni lavorati di fila»'),
}


def _hm(m):
    return f'{m // 60:02d}:{m % 60:02d}'


def _absence(e, d, sl=None):
    """Motivo per cui la persona NON puo' lavorare al giorno/fascia, oppure None."""
    reasons = {str(x.get('giorno')).upper(): str(x.get('motivo') or 'INDISPONIBILE').upper() for x in e.get('dettaglio_indisponibilita') or []}
    if e.get('in_ferie_settimana'):
        return reasons.get(d, 'FERIE')
    if d in (e.get('indisponibile_settimana') or []):
        return reasons.get(d, 'INDISPONIBILE')
    if d in (e.get('off_days_fissi') or []):
        return 'giorno libero fisso'
    if d in ('SAB', 'DOM') and e.get('wk_disponibile') is False:
        return 'non disponibile nel weekend'
    if sl is not None:
        for it in (e.get('fasce_orarie_indisp') or {}).get(d, []):
            a, b = tm(it.get('dal')), tm(it.get('al'))
            if a is not None and b is not None and a <= sl < b:
                return f"indisponibile {it.get('dal')}-{it.get('al')}"
    return None


def _excluded(e):
    return bool(e.get('escluso_presidio') or e.get('escluso_pianificazione') or str(e.get('gruppo_presidio', '')).upper() == 'REGIA')


def _names(xs, n=6):
    xs = list(xs)
    return ', '.join(xs[:n]) + (f' e altri {len(xs) - n}' if len(xs) > n else '')


def _motivo_dove(msg):
    m = str(msg).upper()
    if 'CASSA' in m:
        return f"{P_PERSONE} -> «Abilitato alla cassa» / «Massimo ore in cassa a settimana»; {P_REGOLE} -> Cassa e chiavi"
    if 'SERVONO' in m and 'AL MASSIMO' in m:
        return f'{P_GRIGLIA}: turni bloccati della persona indicata; {P_PERSONE} -> «Ore settimanali di contratto»'
    if 'CHIAV' in m:
        return f'{P_PERSONE} -> «Chiavi apertura» / «Chiavi chiusura»; {P_REGOLE} -> Cassa e chiavi'
    if 'ORE' in m and 'CONTRATT' in m:
        return f"{P_PERSONE} -> «Ore settimanali di contratto» / «Giorni lavorativi a settimana»; {P_FERIE}: assenze della settimana"
    if 'TEMPO' in m:
        return f'{P_REGOLE} -> Calcolo con Colab -> «Tempo massimo soluzione A» (solo dopo aver controllato le mancanze)'
    if 'REPARTO' in m or 'PRESIDIO' in m or 'MINIMO' in m:
        return f'{P_REGOLE} -> Presidio minimo / Reparti; {P_PERSONE} -> «Può coprire anche»'
    return f'{P_REGOLE}: regola indicata nel messaggio'


def diagnosi(inp, out):
    """Elenco dei problemi dell'orario con: dove (giorno, fascia, persona), perche' (causa misurata sui dati) e dove
    correggere (pagina e campo del programma). Lista vuota = nessun problema."""
    det = []
    m = evaluate(inp, out, dettaglio=det)
    cfg = inp['config']
    gran = int(cfg.get('gran_slot', 15) or 15)
    emps = {e['nome']: e for e in inp['dipendenti']}
    gdefs = {str(g['nome']).upper(): g for g in inp.get('gruppi_presidio') or [] if not g.get('escludi')}
    curve_groups = {n for n, g in gdefs.items() if g.get('segue_curva_ingressi', True) is not False}
    probs = []

    def add(tipo, dove, perche, correggi):
        probs.append({'tipo': tipo, 'dove': dove, 'perche': perche, 'dove_correggere': correggi})

    # 0) motivi del motore (orario completo non trovato)
    att = ((out.get('diagnostics') or {}).get('tentativo_completo_v91') or {})
    for msg in att.get('motivi') or []:
        add('Orario completo non trovato', 'settimana', str(msg), _motivo_dove(msg))
    for it in (out.get('diagnostics') or {}).get('impostazioni_non_applicate_v91') or []:
        add('Impostazione non applicata', 'settimana', f"{it.get('impostazione')} = {it.get('valore')}: {it.get('motivo')}",
            f'{P_REGOLE} -> Calcolo con Colab')

    # 1) minimo negozio e 2) minimi di reparto, fascia per fascia. Le fasce con la stessa causa diventano UNA riga
    #    con l'elenco degli intervalli (es. «LUN 19:30-20:00, GIO 09:00-10:45»).
    week_need = sum(r['minimo'] for r in det) * gran / 60.0
    week_cap = sum(float((x or {}).get('contratto_netto_h') or 0) for x in (m.get('ore_per_dipendente') or {}).values())
    root = bool(att.get('motivi'))
    if week_cap + 1e-6 < week_need:
        cons = (f'le ore di contratto della settimana ({week_cap:.1f} h) sono meno delle ore-persona minime richieste '
                f'({week_need:.1f} h)', f"{P_PERSONE} -> «Ore settimanali di contratto»; {P_REGOLE} -> Presidio minimo")
    elif root:
        cons = (f"le ore bastano ({week_cap:.1f} h di contratto contro {week_need:.1f} h minime): questa scopertura e' una "
                "conseguenza del motivo «Orario completo non trovato» indicato sopra", 'correggere prima il motivo indicato sopra')
    else:
        cons = (f"le ore bastano ({week_cap:.1f} h di contratto contro {week_need:.1f} h minime) e le persone ci sono, ma con le "
                "regole di durata, riposi e spezzati il calcolo non le ha distribuite su questa fascia",
                f"{P_REGOLE} -> Durata dei turni / Riposi / Turni spezzati, oppure {P_GRIGLIA}: coprire a mano")
    groups = {}  # (tipo, perche, correggi) -> [(giorno, slot, valore)]

    def gap(tipo, perche, corr, d, sl, val):
        groups.setdefault((tipo, perche, corr), []).append((d, sl, val))
    for r in det:
        d, sl = r['giorno'], tm(r['fascia'])
        if r['presenti'] < r['minimo']:
            avail, away = [], []
            for n, e in emps.items():
                if _excluded(e):
                    continue
                g = str(e.get('gruppo_presidio') or '').upper()
                if g and g in gdefs and g not in curve_groups:
                    continue
                why = _absence(e, d, sl)
                (away.append(f'{n} ({why})') if why else avail.append(n))
            if len(avail) < r['minimo']:
                gap('Minimo negozio scoperto',
                    f"a quell'ora possono lavorare solo {len(avail)} persone su {r['minimo']} richieste" + (f"; assenti: {_names(away)}" if away else ''),
                    f"{P_FERIE}: assenze di quel giorno; {P_REGOLE} -> Presidio minimo (eccezione per quella fascia)",
                    d, sl, f"{r['presenti']}/{r['minimo']}")
            else:
                gap('Minimo negozio scoperto', cons[0], cons[1], d, sl, f"{r['presenti']}/{r['minimo']}")
        for g, (have, req) in sorted(r['reparti'].items()):
            if have >= req:
                continue
            able = [n for n, e in emps.items() if not _excluded(e) and can_cover(e, g)]
            free = [n for n in able if not _absence(emps[n], d, sl)]
            away = [f'{n} ({_absence(emps[n], d, sl)})' for n in able if _absence(emps[n], d, sl)]
            field = '«Abilitato alla cassa»' if g == 'CASSA' else f'«Può coprire anche» {g}'
            if len(free) < req:
                perche = (f"abilitati a {g} disponibili a quell'ora: {len(free)} su {req} richiesti"
                          + (f"; assenti: {_names(away)}" if away else '') + ('' if able else f"; nessuna persona e' abilitata a {g}"))
                corr = f"{P_PERSONE} -> scheda persona -> {field}; {P_REGOLE} -> Reparti -> minimo di {g}"
            else:
                capped = [n for n in able if g == 'CASSA' and float(emps[n].get('ore_cassa_max_sett') or 0) > 0]
                perche = (f"le persone abilitate a {g} ({_names(able)}) ci sono, ma le loro ore servono anche altrove "
                          "(reparto di origine, minimo negozio)" + (f"; con limite ore cassa: {_names(capped)}" if capped else '')
                          + ('; vedi anche il motivo indicato sopra' if root else ''))
                corr = (f"{P_PERSONE} -> {field} per altre persone" + ("; «Massimo ore in cassa a settimana»" if capped else '')
                        + f"; {P_REGOLE} -> Reparti -> minimo di {g}")
            gap(f'Minimo reparto {g} scoperto', perche, corr, d, sl, f'{g} {have}/{req}')
    for (tipo, perche, corr), items in groups.items():
        items.sort(key=lambda t: (DAYS.index(t[0]), t[1]))
        spans, cur = [], None
        for d, sl, val in items:
            if cur and cur[0] == d and cur[2] == sl:
                cur[2] = sl + gran; cur[3].add(val)
            else:
                if cur:
                    spans.append(cur)
                cur = [d, sl, sl + gran, {val}]
        spans.append(cur)
        ore = len(items) * gran / 60.0
        dove = '; '.join(f"{d} {_hm(a)}-{_hm(b)} ({', '.join(sorted(v))})" for d, a, b, v in spans)
        add(tipo, f'{ore:g} h di fascia: {dove}', perche, corr)

    # 3) chiavi
    for k in m.get('chiavi_mancanti_dettaglio') or []:
        lab, d = k.split(' ', 1)
        ap = lab == 'CHIAVI_APERTURA'
        flag, campo, momento = ('chiavi_apertura', 'Chiavi apertura', "all'apertura") if ap else ('chiavi_chiusura', 'Chiavi chiusura', 'alla chiusura')
        hold = [n for n, e in emps.items() if e.get(flag)]
        free = [n for n in hold if not _absence(emps[n], d)]
        if not free:
            perche = (f"nessuna persona con le {campo.lower()} puo' lavorare quel giorno"
                      + (f" (hanno le chiavi: {_names(f'{n} ({_absence(emps[n], d)})' for n in hold)})" if hold else ' (nessuno ha le chiavi)'))
            corr = f'{P_PERSONE} -> «{campo}» per un\'altra persona; {P_FERIE}: assenze di quel giorno'
        else:
            perche = (f"con le chiavi e disponibili quel giorno: {_names(free)}, ma nessuno di loro e' in turno {momento}"
                      + ('; conseguenza del motivo indicato sopra' if root else ''))
            corr = f'{P_GRIGLIA}: mettere {momento} una di queste persone; {P_REGOLE} -> Cassa e chiavi'
        add(campo + ' mancanti', d, perche, corr)

    # 4) regole violate
    for v in m.get('violazioni_dettaglio') or []:
        perche, corr = VIOLAZIONI.get(v['codice'], (v['codice'], P_REGOLE))
        add('Regola violata: ' + v['codice'], v['dettaglio'], perche, corr)

    # 5) ore per persona
    lim = (cfg.get('rules_v61') or {}).get('limiti') or {}
    max_day = float(lim.get('max_ore_giorno', 8) or 8)
    ot_auth = out.get('straordinario_per_dipendente_h') or {}
    for n, x in sorted((m.get('ore_per_dipendente') or {}).items()):
        dev = float(x.get('scarto_h') or 0)
        if abs(dev) < .26:
            continue
        e = emps.get(n, {})
        if dev < 0:
            days = [d for d in DAYS if opening(inp, d) and not _absence(e, d)]
            cap = len(days) * max_day
            if cap + 1e-6 < float(x['contratto_netto_h']):
                perche = (f"ore dovute {x['contratto_netto_h']} h ma giorni disponibili {len(days)} x massimo {max_day:g} h = "
                          f"{cap:g} h")
                corr = f"{P_PERSONE} -> «Ore settimanali di contratto»; {P_FERIE}: assenze; {P_REGOLE} -> Durata dei turni -> massimo"
            else:
                perche = (f"assegnate {x['assegnate_h']} h su {x['contratto_netto_h']} h: le ore erano raggiungibili; "
                          + ("e' una conseguenza del motivo «Orario completo non trovato» indicato sopra" if root else
                             "il calcolo le ha lasciate per rispettare minimi, riposi o durata dei turni"))
                corr = f'{P_GRIGLIA}: aggiungere ore a mano, oppure {P_REGOLE} -> Durata dei turni / Riposi'
            add('Ore sotto contratto', n, perche, corr)
        else:
            auth = float(ot_auth.get(n, 0) or 0)
            if auth >= dev - .26:
                continue  # straordinario autorizzato della soluzione B, entro il tetto
            add('Ore oltre contratto', n, f"assegnate {x['assegnate_h']} h su {x['contratto_netto_h']} h senza straordinario autorizzato",
                f'{P_GRIGLIA}: turni bloccati della persona; {P_PERSONE} -> «Ore settimanali di contratto»')
    return probs


def problemi_markdown(probs, titolo='Problemi e dove correggere'):
    if not probs:
        return f'# {titolo}\n\nNessun problema: minimi di negozio e di reparto, chiavi, ore e regole rispettati.\n'
    lines = [f'# {titolo}', '', f'{len(probs)} problemi. Per ognuno: dove nell\'orario, perche\' (causa misurata sui dati) e dove correggere nel programma.', '',
             '| # | Problema | Dove nell\'orario | Perche\' | Dove correggere |', '|---|---|---|---|---|']
    for i, p in enumerate(probs, 1):
        cell = lambda t: str(t).replace('|', '/').replace('\n', ' ')
        lines.append(f"| {i} | {cell(p['tipo'])} | {cell(p['dove'])} | {cell(p['perche'])} | {cell(p['dove_correggere'])} |")
    return '\n'.join(lines) + '\n'


def primo_completo_testo(out):
    """Riga leggibile: dopo quanti secondi e' arrivato il primo orario completo (diagnostics del motore v91.1)."""
    pc = (out.get('diagnostics') or {}).get('primo_orario_completo_v91') or {}
    lim, tot = pc.get('tempo_impostato_s'), pc.get('tempo_totale_s')
    if pc.get('secondi') is not None:
        return f"Primo orario completo dopo {pc['secondi']:g} s (tempo impostato {_fmt(lim)} s, calcolo durato {_fmt(tot)} s)"
    return f"Orario completo NON trovato entro il tempo impostato ({_fmt(lim)} s, calcolo durato {_fmt(tot)} s)"


def stampa_problemi(probs, etichetta, massimo=20):
    if not probs:
        print(f'{etichetta}: nessun problema (minimi, reparti, chiavi, ore e regole rispettati).', flush=True)
        return
    print(f'{etichetta}: {len(probs)} problemi. Dettaglio completo in problemi_e_correzioni.md nello ZIP.', flush=True)
    for i, p in enumerate(probs[:massimo], 1):
        print(f"  {i}. {p['tipo']} | {p['dove']}\n     PERCHE': {p['perche']}\n     DOVE CORREGGERE: {p['dove_correggere']}", flush=True)
    if len(probs) > massimo:
        print(f'  ... altri {len(probs) - massimo} nel file.', flush=True)


# ───────────────────────────── confronto pilota con l'orario manuale (v91.1) ─────────────────────────────
PILOTA_BUILD = 'v91.1_PILOTA'
AVVISO_PILOTA = 'PROVA PILOTA: NON IMPORTARE NEL DATABASE OPERATIVO E NON PUBBLICARE'


def input_da_zero(data):
    """Input per calcolare l'orario v91 da zero sulla stessa settimana del manuale.
    Restano: anagrafica, assenze, causali e turni con lucchetto ESPLICITO (solver_mode = locked).
    Spariscono: turni scritti a mano (il programma li blocca in automatico all'esportazione), turni preferiti e
    punto di partenza, che altrimenti farebbero ricopiare al motore l'orario manuale."""
    d = copy.deepcopy(data)
    keep = lambda r: bool(str(r.get('causale') or '').strip()) or r.get('solver_mode') == 'locked'
    removed = 0
    for key in ('turni_esistenti', 'turni_manual_locked'):
        out = {}
        for g, rows in (d.get(key) or {}).items():
            kept = [r for r in rows or [] if keep(r)]
            if key == 'turni_esistenti':
                removed += len(rows or []) - len(kept)
            if kept:
                out[g] = kept
        d[key] = out
    d['turni_manual_preferred'] = {}
    d.pop('_v91_warm_start', None)
    return d, removed


def orario_manuale(data):
    """L'orario scritto a mano, cosi' come il programma lo ha esportato (turni_esistenti)."""
    return {'turni': {g: [r for r in rows or [] if r.get('nome')] for g, rows in (data.get('turni_esistenti') or {}).items()},
            'solver_status': 'MANUALE', 'solver_solution_mode': 'MANUALE'}


def confronta(data, out_v91, out_b=None):
    """Confronto manuale vs v91 sulla stessa settimana, con lo stesso verificatore e lo stesso input (da zero)."""
    inp, _ = input_da_zero(data)
    gran = int(inp['config'].get('gran_slot', 15) or 15)
    manual = orario_manuale(data)
    # target ore netto per dipendente: dipende solo dall'input, identico per i due orari
    manual['diagnostics'] = {'employee_audit': (out_v91.get('diagnostics') or {}).get('employee_audit') or {}}
    det_m, det_v = [], []
    mm = evaluate(inp, manual, dettaglio=det_m)
    mv = evaluate(inp, out_v91, dettaglio=det_v)
    sol = {'manuale': mm, 'v91_A': mv}
    if out_b:
        ob = dict(out_b); ob['_bench_ot_cap_h'] = float(inp['config'].get('straordinario_b_max_h', 2) or 0)
        sol['v91_B'] = evaluate(inp, ob)

    reps = sorted({g for r in det_v for g in r['reparti']})
    fasce = []
    for a, b in zip(det_m, det_v):
        row = {'giorno': a['giorno'], 'fascia': a['fascia'], 'money_time': 'si' if a['money_time'] else '',
               'minimo': a['minimo'], 'obiettivo': a['obiettivo'], 'manuale': a['presenti'], 'v91': b['presenti']}
        for g in reps:
            have_m, req = a['reparti'].get(g, [0, 0]); have_v, _ = b['reparti'].get(g, [0, 0])
            row[f'{g} minimo'] = req; row[f'{g} manuale'] = have_m; row[f'{g} v91'] = have_v
        fasce.append(row)

    # differenze per persona e giorno
    seg = lambda r: (segments(r or {}), str((r or {}).get('causale') or '').strip().upper())
    rows_m = {d: {r['nome']: r for r in manual['turni'].get(d, [])} for d in DAYS}
    rows_v = {d: {r['nome']: r for r in (out_v91.get('turni') or {}).get(d, []) if r.get('nome')} for d in DAYS}
    persone, diversi = [], 0
    for e in inp['dipendenti']:
        n = e['nome']
        dd = [d for d in DAYS if seg(rows_m[d].get(n)) != seg(rows_v[d].get(n))]
        diversi += len(dd)
        hm_ = (mm.get('ore_per_dipendente') or {}).get(n) or {}
        hv_ = (mv.get('ore_per_dipendente') or {}).get(n) or {}
        persone.append({'persona': n, 'ore_contratto_nette': hv_.get('contratto_netto_h', hm_.get('contratto_netto_h')),
                        'ore_manuale': hm_.get('assegnate_h'), 'ore_v91': hv_.get('assegnate_h'),
                        'scarto_manuale_h': hm_.get('scarto_h'), 'scarto_v91_h': hv_.get('scarto_h'),
                        'giorni_diversi': ' '.join(dd)})

    # correzioni manuali necessarie sull'orario v91, con perche' e dove correggere
    correzioni = diagnosi(inp, out_v91)
    return {'avviso': AVVISO_PILOTA, 'build_confronto': PILOTA_BUILD, 'week_start': data.get('week_start'),
            'motore': out_v91.get('solver_engine_build'), 'modo_v91': out_v91.get('solver_solution_mode'),
            'tempo_v91_s': (out_v91.get('diagnostics') or {}).get('tempo_totale_v91_s'),
            'primo_orario_completo': primo_completo_testo(out_v91),
            'primo_orario_completo_s': ((out_v91.get('diagnostics') or {}).get('primo_orario_completo_v91') or {}).get('secondi'),
            'sintesi': sol, 'fasce': fasce, 'reparti': reps, 'persone': persone,
            'persona_giorni_diversi': diversi, 'correzioni_v91': correzioni}


VOCI = [('copertura_minima_pct', 'Minimo negozio rispettato (% fasce)'), ('minimo_ore_fascia_scoperte_h', 'Ore di fascia sotto il minimo'),
        ('minimo_ore_persona_mancanti_h', 'Ore-persona mancanti sul minimo'), ('copertura_reparti_pct', 'Minimi di reparto rispettati (% fasce)'),
        ('reparti_ore_persona_mancanti_h', 'Ore-persona mancanti per reparto'), ('copertura_money_time_pct', 'Copertura Money Time (%)'),
        ('money_time_ore_persona_mancanti_h', 'Ore-persona mancanti in Money Time'), ('copertura_fabbisogno_pct', 'Copertura fabbisogno (%)'),
        ('straordinari_h', 'Ore oltre contratto (extra)'), ('ore_mancanti_h', 'Ore sotto contratto'),
        ('dipendenti_ore_esatte_pct', 'Persone con ore esatte (%)'), ('spezzati_conteggiati', 'Spezzati (pausa >= 2 h)'),
        ('giorni_in_due_parti', 'Giornate in due parti'), ('cambi_reparto_nel_turno', 'Cambi reparto nel turno'),
        ('riposi_non_consecutivi_persone', 'Persone con riposi non affiancati'), ('chiavi_mancanti', 'Aperture/chiusure senza chiavi'),
        ('violazioni', 'Regole violate'), ('persone_senza_violazioni_obbligatorie_pct', 'Persone senza violazioni di regole obbligatorie (%)')]


def _fmt(v):
    if isinstance(v, dict):
        return ', '.join(f'{k} {x}' for k, x in sorted(v.items())) or '0'
    if isinstance(v, float):
        return f'{v:.2f}'.rstrip('0').rstrip('.').replace('.', ',')
    return '—' if v is None else str(v)


def report_markdown(c):
    cols = list(c['sintesi'])
    lines = [f"# {c['avviso']}", '', f"Settimana {c['week_start']} · confronto {c['build_confronto']} · motore {c['motore']} · "
             f"orario v91: {c['modo_v91']} in {c['tempo_v91_s']} s", '',
             c.get('primo_orario_completo', ''), '',
             'Stesso input per i due orari; v91 calcolato da zero (senza i turni scritti a mano); stesso verificatore.', '',
             '| Voce | ' + ' | '.join(cols) + ' |', '|---|' + '---|' * len(cols)]
    for k, lab in VOCI:
        lines.append(f'| {lab} | ' + ' | '.join(_fmt(c['sintesi'][s].get(k)) for s in cols) + ' |')
    lines += ['', f"Turni persona-giorno diversi tra manuale e v91: {c['persona_giorni_diversi']}", '',
              '## Correzioni manuali necessarie sull\'orario v91', '']
    lines += [f"- **{x['tipo']}** · {x['dove']} — perche': {x['perche']} — dove correggere: {x['dove_correggere']}"
              for x in c['correzioni_v91']] or ['- nessuna']
    for s in cols:
        det = c['sintesi'][s].get('violazioni_dettaglio') or []
        if det and s == 'manuale':
            lines += ['', '## Regole non rispettate dall\'orario manuale (per confronto)', '']
            lines += [f"- {v['codice']}: {v['dettaglio']}" for v in det]
    lines += ['', 'Dettaglio per fascia e reparto: confronto_fasce.csv · per persona: confronto_persone.csv']
    return '\n'.join(lines) + '\n'


def _csv(rows):
    if not rows:
        return ''
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(rows[0]), delimiter=';')
    w.writeheader(); w.writerows(rows)
    return buf.getvalue()


def scrivi_confronto(c, folder):
    """Scrive confronto_pilota.md/.json, confronto_fasce.csv e confronto_persone.csv (separatore ; per Excel)."""
    import pathlib
    folder = pathlib.Path(folder)
    (folder / 'confronto_pilota.md').write_text(report_markdown(c), encoding='utf-8')
    (folder / 'confronto_pilota.json').write_text(json.dumps(c, ensure_ascii=False, indent=1, default=str), encoding='utf-8')
    (folder / 'confronto_fasce.csv').write_text('﻿' + _csv(c['fasce']), encoding='utf-8')
    (folder / 'confronto_persone.csv').write_text('﻿' + _csv(c['persone']), encoding='utf-8')
