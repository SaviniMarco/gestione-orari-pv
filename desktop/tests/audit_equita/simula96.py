"""v96 (punto 38) — Simulazione sequenziale dell'equita' su piu' settimane, dati SINTETICI.

Uso (cartella desktop):
  GOPV_MOTORE=<percorso motore> python tests/audit_equita/simula96.py <persone> <settimane> <secondi> <etichetta> [inizio AAAA-MM-GG]
Lo storico di ogni settimana (come lo scrive il programma v96: giorni, sabati, domeniche, chiusure, aperture, spezzati, mattine,
pomeriggi, intermedi, disponibilita' di sabato/domenica, weekend libero, festivita', contratto; righe a zero per chi non lavora)
alimenta la settimana successiva. Lo stesso storico va al motore precedente (che ne usa solo una parte).
Eventi (deterministici): 1 giorno di ferie a rotazione ogni settimana; assenza lunga (6 settimane); nuova assunzione a 1/3 del
periodo; cessazione a 3/4; cambio contratto (30->24 h) a meta'; contratto solo weekend; riposo fisso il mercoledi';
festivita' nazionali; turno spezzato scritto a mano ogni 4 settimane; picco di traffico (target +1) nelle settimane di dicembre.
Default inizio 2026-11-02: attraversa il cambio anno e la 53a settimana ISO del 2026.
Scrive tests/audit_equita/sim96_<persone>_<etichetta>_<settimane>.json.
"""
import copy, datetime, json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comune import gen, E, segs, tm, classify, DAYS  # noqa: E402

N, W, T, LABEL = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
START = datetime.date.fromisoformat(sys.argv[5]) if len(sys.argv) > 5 else datetime.date(2026, 11, 2)
FEST = {'2026-12-08', '2026-12-25', '2026-12-26', '2027-01-01', '2027-01-06', '2027-03-28', '2027-03-29', '2027-04-25',
        '2027-05-01', '2027-06-02', '2027-08-15', '2027-11-01', '2027-12-08'}


def base():
    d = gen.build(N)
    d['turni_esistenti'] = {}; d['turni_manual_locked'] = {}; d['turni_manual_preferred'] = {}
    for e in d['dipendenti']:
        e['indisponibile_settimana'] = []; e['dettaglio_indisponibilita'] = []; e['in_ferie_settimana'] = False
        e['ore_lavorate_fuori_pv'] = {}
        if e['fte'] != 16:
            e['fasce_orarie_indisp'] = {}
    d['indisponibilita_settimana'] = {}; d['ore_lavorate_fuori_pv'] = {}
    return d


b0 = base()
flex = [e['nome'] for e in b0['dipendenti'] if not e.get('fisso') and e['fte'] >= 24]
roles = {'assunto': flex[-1], 'cessato': flex[-2] if len(flex) > 3 else None, 'assente': flex[1] if len(flex) > 2 else None,
         'cambio': next((e['nome'] for e in b0['dipendenti'] if e['fte'] == 30 and not e.get('fisso')), None),
         'riposo_fisso': flex[2] if len(flex) > 3 else None, 'manuale': flex[0],
         'weekend': next((e['nome'] for e in b0['dipendenti'] if e['fte'] == 16), None) if N >= 10 else None}


def week_input(w, wk):
    d = base()
    emp = {e['nome']: e for e in d['dipendenti']}
    d['week_start'] = wk
    days = [(datetime.date.fromisoformat(wk) + datetime.timedelta(days=i)).isoformat() for i in range(7)]
    off = set()
    def ferie(n, ds):
        e = emp[n]
        for dd in ds:
            if dd not in e['indisponibile_settimana']:
                e['indisponibile_settimana'].append(dd); e['dettaglio_indisponibilita'].append({'giorno': dd, 'motivo': 'FERIE'})
        d['indisponibilita_settimana'][n] = list(e['indisponibile_settimana'])
    if roles['assunto'] and w < W // 3:
        emp[roles['assunto']]['in_ferie_settimana'] = True; off.add(roles['assunto'])
    if roles['cessato'] and w >= 3 * W // 4:
        emp[roles['cessato']]['in_ferie_settimana'] = True; off.add(roles['cessato'])
    if roles['assente'] and W // 6 <= w < W // 6 + 6:
        emp[roles['assente']]['in_ferie_settimana'] = True; off.add(roles['assente'])
    if roles['cambio'] and w >= W // 2:
        emp[roles['cambio']].update(fte=24, giorni_lav_contratto=4, riposi_min=3)
    if roles['riposo_fisso']:
        emp[roles['riposo_fisso']]['off_days_fissi'] = ['MER']
    if roles['weekend']:
        e = emp[roles['weekend']]
        e.update(off_days_fissi=DAYS[:5], giorni_lav_contratto=2, riposi_min=5, contratto_weekend=True, fasce_orarie_indisp={})
    cand = [n for n in flex if n not in off and n != roles['riposo_fisso']]
    who = cand[w % len(cand)]
    ferie(who, [DAYS[w % 5]])
    if w % 4 == 1 and roles['manuale'] not in off:
        r = {'nome': roles['manuale'], 'e1': '09:00', 'u1': '13:00', 'e2': '16:00', 'u2': '20:00', 'tipo': 'turno', 'turno': '', 'causale': '',
             'gruppo': emp[roles['manuale']]['gruppo_presidio'], 'reparti_assegnati': [], 'solver_mode': 'locked'}
        d['turni_esistenti']['MAR'] = [r]; d['turni_manual_locked']['MAR'] = [r]
    d['festivi_settimana'] = {DAYS[i]: 'festa' for i, dd in enumerate(days) if dd in FEST}
    if wk[5:7] == '12':  # picco di traffico: obiettivo +1 persona
        d['config']['presidio_target_default'] = d['config'].get('presidio_target_default', 3) + 1
    return d, off, days


def record(inp, out, off, days):
    cfg = inp['config']; res = {}
    emp = {e['nome']: e for e in inp['dipendenti']}
    for n, e in emp.items():
        if n in off:
            res[n] = {'employee_id': e['employee_id'], 'giorni': 0, 'sabati': 0, 'domeniche': 0}  # riga a zero (roster)
            continue
        r = {'employee_id': e['employee_id'], 'giorni': 0, 'ore': 0.0, 'sabati': 0, 'domeniche': 0, 'weekend': 0, 'chiusure': 0, 'aperture': 0,
             'spezzati': 0, 'mattine': 0, 'pomeriggi': 0, 'intermedi': 0, 'festivi': 0, 'festivi_disponibili': 0,
             'contratto_ore': e['fte'], 'contratto_giorni': e['giorni_lav_contratto']}
        absd = set(e['indisponibile_settimana']) | set(e.get('off_days_fissi') or [])
        for i, dd in enumerate(DAYS):
            closed = (cfg.get('chiuso_gg') or {}).get(dd)
            if closed:
                absd.add(dd); continue
            o, c = tm(cfg['apertura_gg'][dd]), tm(cfg['chiusura_gg'][dd])
            worked = False
            for row in (out.get('turni') or {}).get(dd, []) or []:
                if row.get('nome') != n:
                    continue
                k = classify(row, o, c)
                if not k:
                    continue
                worked = True; r['giorni'] += 1; r['ore'] += k['ore']
                r[{'mattina': 'mattine', 'pomeriggio': 'pomeriggi', 'intermedio': 'intermedi', 'spezzato': 'spezzati'}[k['tipo']]] += 1
                r['aperture'] += k['apertura']; r['chiusure'] += k['chiusura']
                r['sabati'] += dd == 'SAB'; r['domeniche'] += dd == 'DOM'; r['weekend'] += dd in ('SAB', 'DOM')
            if dd in (inp.get('festivi_settimana') or {}) and dd not in absd:
                r['festivi_disponibili'] += 1; r['festivi'] += worked
        r['sab_disponibile'] = 'SAB' not in absd; r['dom_disponibile'] = 'DOM' not in absd
        if r['sab_disponibile'] and r['dom_disponibile']:
            r['weekend_libero'] = int(r['sabati'] == 0 and r['domeniche'] == 0)
        res[n] = r
    return {'dipendenti': res, 'aperto': {'sabati': True, 'domeniche': True}}


hist, weeks, t_all = {}, [], time.time()
for w in range(W):
    wk = (START + datetime.timedelta(days=7 * w)).isoformat()
    d, off, days = week_input(w, wk)
    d['rotazioni_v62'] = {'rotazioni_history': copy.deepcopy(hist)}
    d['config'].update(tempo_max_a_s=T, n_workers=2)
    t0 = time.time(); out = E.run_scheduler(d, allow_overtime=False, solution_label='A'); dt = time.time() - t0
    hist[wk] = record(d, out, off, days)
    st = out.get('stats') or {}
    weeks.append({'week': wk, 'stato': out.get('solver_solution_mode'), 'tempo_s': round(dt, 1), 'off': sorted(off),
                  'copertura_pct': (st.get('_copertura') or {}).get('pct_ok'), 'scarto_curva': round(sum((st.get('_fit_giornaliero') or {}).values()), 1),
                  'straordinario_h': out.get('straordinario_totale_solver_h') or 0,
                  'primo_completo_s': ((out.get('diagnostics') or {}).get('primo_orario_completo_v91') or {}).get('secondi'),
                  'livelli': [(x.get('livello'), x.get('stato')) for x in ((out.get('ottimizzazione_v91') or {}).get('livelli') or [])],
                  'preferenze': out.get('riposi_preferiti_v94')})
    print(f"{wk} {out.get('solver_solution_mode'):24} {dt:5.1f}s cop {weeks[-1]['copertura_pct']} dom:" +
          ''.join(str(hist[wk]['dipendenti'][n].get('domeniche', 0)) for n in sorted(hist[wk]['dipendenti'])), flush=True)
meta = {'persone': N, 'settimane': W, 'tempo_s': T, 'etichetta': LABEL, 'inizio': START.isoformat(), 'ruoli': roles,
        'durata_totale_s': round(time.time() - t_all),
        'dipendenti': {e['nome']: {'fte': e['fte'], 'giorni': e['giorni_lav_contratto'], 'fisso': e.get('fisso'), 'chiavi_ap': e.get('chiavi_apertura'),
                                   'chiavi_ch': e.get('chiavi_chiusura'),
                                   'wk_disponibile': e.get('wk_disponibile', True)} for e in b0['dipendenti']}}
pathlib.Path(__file__).with_name(f'sim96_{N}_{LABEL}_{W}.json').write_text(json.dumps({'meta': meta, 'settimane': weeks, 'storico': hist}, ensure_ascii=False))
