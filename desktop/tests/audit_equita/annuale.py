"""Simulazione sequenziale di N settimane (dati SINTETICI): lo storico prodotto da ogni settimana alimenta la successiva.

Uso (cartella desktop):  python tests/audit_equita/annuale.py <negozio: comp6|org7|org10> <settimane> <secondi> <variante: attuale|senza_storico>
- attuale       : il motore riceve `rotazioni_v62.rotazioni_history` costruito come `calcRot63` del programma
                  (sabati, domeniche, weekend, chiusure = fine >= chiusura-15', spezzati = pausa >= 120') su tutte le settimane
                  precedenti, come fa oggi il programma dopo ogni pubblicazione.
- senza_storico : storico vuoto ogni settimana.
Ogni settimana: 1 giorno di ferie casuale (seme fisso) a una persona flessibile diversa; settimane dal 2027-01-04 (future:
nessun giorno congelato). Salva in tests/audit_equita/annuale_<negozio>_<variante>_<N>.json i conteggi per settimana.
"""
import copy, datetime, json, pathlib, random, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comune import gen, solve, counts, segs, tm, DAYS  # noqa: E402
import settimana  # noqa: E402

shop, N, T, variant = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]


def base():
    if shop == 'comp6':
        return settimana.base()
    d = gen.build(int(shop[3:]))
    d['turni_esistenti'] = {}; d['turni_manual_locked'] = {}  # nessun turno bloccato fisso
    for e in d['dipendenti']:  # le assenze sintetiche della settimana tipo vengono sostituite da quelle casuali
        e['indisponibile_settimana'] = []; e['dettaglio_indisponibilita'] = []; e['in_ferie_settimana'] = False
        e['ore_lavorate_fuori_pv'] = {}; e['fasce_orarie_indisp'] = {} if e['fte'] != 16 else e['fasce_orarie_indisp']
    d['indisponibilita_settimana'] = {}; d['ore_lavorate_fuori_pv'] = {}
    return d


def rot_week(inp, out):
    """Porting di calcRot63 (index.html) sull'orario in uscita."""
    cfg = inp['config']; res = {}
    for d in DAYS:
        if (cfg.get('chiuso_gg') or {}).get(d):
            continue
        cl = tm(cfg['chiusura_gg'][d])
        for r in out['turni'].get(d, []) or []:
            s = segs(r)
            if not s or (r.get('causale') or '').strip():
                continue
            x = res.setdefault(r['nome'], {'employee_id': '', 'sabati': 0, 'domeniche': 0, 'weekend': 0, 'chiusure': 0, 'spezzati': 0, 'cassa_ore': 0})
            x['chiusure'] += s[-1][1] >= cl - 15
            x['sabati'] += d == 'SAB'; x['domeniche'] += d == 'DOM'; x['weekend'] += d in ('SAB', 'DOM')
            x['spezzati'] += len(s) > 1 and max(s[i + 1][0] - s[i][1] for i in range(len(s) - 1)) >= 120
    return {'dipendenti': res}


rnd = random.Random(2027)
start = datetime.date(2027, 1, 4)
hist, weeks = {}, []
b0 = base()
flex = [e['nome'] for e in b0['dipendenti'] if not e.get('fisso') and e['fte'] >= 20]
t_all = time.time()
for w in range(N):
    d = base()
    wk = (start + datetime.timedelta(days=7 * w)).isoformat()
    d['week_start'] = wk
    who, day = flex[w % len(flex)], rnd.choice(DAYS[:5])
    e = next(x for x in d['dipendenti'] if x['nome'] == who)
    e['indisponibile_settimana'] = [day]; e['dettaglio_indisponibilita'] = [{'giorno': day, 'motivo': 'ferie'}]
    d['indisponibilita_settimana'] = {who: [day]}
    d['rotazioni_v62'] = {'rotazioni_history': copy.deepcopy(hist) if variant == 'attuale' else {}}
    t0 = time.time(); out = solve(d, T); dt = time.time() - t0
    c = counts(d, out)
    hist[wk] = rot_week(d, out)
    weeks.append({'week': wk, 'stato': out['solver_solution_mode'], 'tempo_s': round(dt, 1), 'ferie': [who, day], 'conteggi': c,
                  'livelli': [(x.get('livello'), x.get('stato')) for x in ((out.get('ottimizzazione_v91') or {}).get('livelli') or [])]})
    print(f'{wk} {out["solver_solution_mode"]:24} {dt:5.1f}s dom:' + ''.join(str(c[n]['domenica']) for n in c), flush=True)
meta = {'negozio': shop, 'settimane': N, 'tempo_s': T, 'variante': variant, 'durata_totale_s': round(time.time() - t_all),
        'dipendenti': {e['nome']: {'fte': e['fte'], 'giorni': e['giorni_lav_contratto'], 'fisso': e.get('fisso'), 'wk_disponibile': e.get('wk_disponibile', True),
                                   'off_days_fissi': e.get('off_days_fissi'), 'chiavi_ap': e.get('chiavi_apertura'), 'chiavi_ch': e.get('chiavi_chiusura')}
                       for e in b0['dipendenti']}}
pathlib.Path(__file__).with_name(f'annuale_{shop}_{variant}_{N}.json').write_text(json.dumps({'meta': meta, 'settimane': weeks}, ensure_ascii=False))
