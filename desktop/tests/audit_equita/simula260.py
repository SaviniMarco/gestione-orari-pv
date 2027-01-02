"""T-262 (secondo collaudo, punto 12-13) — Simulazione annuale delle rotazioni weekend con la regola delle domeniche
concordata, dati SINTETICI.

Uso (cartella desktop):
  python tests/audit_equita/simula260.py <persone> <settimane> <secondi> [inizio AAAA-MM-GG]
Ogni settimana: input come lo scrive il programma (storico consolidato delle settimane precedenti, festivita',
regola delle domeniche: «domenica_lavoro_per_limite» se la persona ha gia' 2 domeniche di riposo nel mese civile, ferie
escluse, come week-audit83.sundayLedger) -> motore -> storico della settimana (stesse misure del programma v96).
Eventi: 1 giorno di ferie a rotazione; una settimana di ferie che comprende una domenica ogni 9 settimane per una persona
diversa; due nuove assunzioni (a 1/4 e a 1/2 del periodo, senza storico); picco di traffico in dicembre.
Default inizio 2026-11-02 (attraversa dicembre, il cambio anno e la 53a settimana ISO).
Scrive tests/audit_equita/sim260_<persone>_<settimane>.json con storico, settimane e misure; analisi: analizza260.py.
"""
import copy, datetime, json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comune import gen, E, tm, classify, DAYS  # noqa: E402

N, W, T = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3])
START = datetime.date.fromisoformat(sys.argv[4]) if len(sys.argv) > 4 else datetime.date(2026, 11, 2)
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
HIRES = {flex[-1]: W // 4, flex[-2]: W // 2}  # nuovi assunti: settimana di ingresso


def sunday(wk):
    return (datetime.date.fromisoformat(wk) + datetime.timedelta(days=6)).isoformat()


def rests_in_month(hist, n, wk):
    """Domeniche di riposo nel mese civile della domenica di wk (settimane precedenti), ferie e indisponibilita' escluse."""
    m = sunday(wk)[:7]
    c = 0
    for k, h in hist.items():
        if k >= wk or sunday(k)[:7] != m:
            continue
        r = (h.get('dipendenti') or {}).get(n)
        if not r or not r.get('giorni') or not r.get('dom_disponibile'):
            continue
        c += int(not r.get('domeniche'))
    return c


def week_input(w, wk, hist):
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
    for n, start in HIRES.items():
        if w < start:  # non ancora assunto: nessun turno e nessuna riga nello storico
            emp[n]['in_ferie_settimana'] = True; off.add(n)
    cand = [n for n in flex if n not in off]
    ferie(cand[w % len(cand)], [DAYS[w % 5]])
    if w % 9 == 4:  # una settimana intera di ferie (domenica compresa) per una persona diversa
        who = cand[(w // 9) % len(cand)]
        ferie(who, DAYS)
    d['festivi_settimana'] = {DAYS[i]: 'festa' for i, dd in enumerate(days) if dd in FEST}
    if wk[5:7] == '12':
        d['config']['presidio_target_default'] = d['config'].get('presidio_target_default', 3) + 1
    cap = []
    for n, e in emp.items():
        if n in off or 'DOM' in e['indisponibile_settimana'] or 'DOM' in (e.get('off_days_fissi') or []) or e.get('wk_disponibile') is False:
            continue
        if rests_in_month(hist, n, wk) >= 2:
            e['domenica_lavoro_per_limite'] = True; cap.append(n)
    return d, off, cap


def record(inp, out, off):
    cfg = inp['config']; res = {}
    for e in inp['dipendenti']:
        n = e['nome']
        if n in off:
            continue
        r = {'employee_id': e['employee_id'], 'giorni': 0, 'ore': 0.0, 'sabati': 0, 'domeniche': 0, 'weekend': 0, 'chiusure': 0, 'aperture': 0,
             'spezzati': 0, 'mattine': 0, 'pomeriggi': 0, 'intermedi': 0, 'festivi': 0, 'festivi_disponibili': 0,
             'contratto_ore': e['fte'], 'contratto_giorni': e['giorni_lav_contratto']}
        absd = set(e['indisponibile_settimana']) | set(e.get('off_days_fissi') or [])
        if e.get('wk_disponibile') is False:
            absd |= {'SAB', 'DOM'}
        for dd in DAYS:
            if (cfg.get('chiuso_gg') or {}).get(dd):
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


def save():
    meta = {'persone': N, 'settimane': len(weeks), 'settimane_previste': W, 'tempo_s': T, 'inizio': START.isoformat(), 'assunzioni': HIRES, 'durata_totale_s': round(time.time() - t_all),
            'dipendenti': {e['nome']: {'fte': e['fte'], 'giorni': e['giorni_lav_contratto'], 'fisso': e.get('fisso'),
                                       'wk_disponibile': e.get('wk_disponibile', True), 'off': e.get('off_days_fissi') or []} for e in b0['dipendenti']}}
    pathlib.Path(__file__).with_name(f'sim260_{N}_{W}.json').write_text(json.dumps({'meta': meta, 'settimane': weeks, 'storico': hist}, ensure_ascii=False))


hist, weeks, t_all = {}, [], time.time()
for w in range(W):
    wk = (START + datetime.timedelta(days=7 * w)).isoformat()
    d, off, cap = week_input(w, wk, hist)
    d['rotazioni_v62'] = {'rotazioni_history': copy.deepcopy(hist)}
    d['config'].update(tempo_max_a_s=T, n_workers=2)
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7 + w
    t0 = time.time(); out = E.run_scheduler(d, allow_overtime=False, solution_label='A'); dt = time.time() - t0
    hist[wk] = record(d, out, off)
    viol = [n for n in cap if not any(r.get('nome') == n and (r.get('e1') or '') and not r.get('causale') for r in out['turni'].get('DOM', []))]
    ind = out.get('indicatori_v100') or {}
    weeks.append({'week': wk, 'stato': out.get('solver_solution_mode'), 'tempo_s': round(dt, 1), 'off': sorted(off), 'limite_domenica': cap,
                  'limite_non_rispettato': viol,
                  'livelli': [(x.get('livello'), x.get('stato'), x.get('valore')) for x in ((out.get('ottimizzazione_v91') or {}).get('livelli') or [])], 'pct_curva': ind.get('pct_curva'), 'pct_min': ind.get('pct_min_reale')})
    print(f"{wk} {out.get('solver_solution_mode'):16} {dt:5.1f}s curva {ind.get('pct_curva')} limite {len(cap)} viol {len(viol)} dom:" +
          ''.join(str(hist[wk]['dipendenti'].get(n, {}).get('domeniche', '-')) for n in sorted(x['nome'] for x in b0['dipendenti'])), flush=True)
    save()  # salvataggio dopo ogni settimana: un'interruzione non fa perdere le settimane gia' calcolate
