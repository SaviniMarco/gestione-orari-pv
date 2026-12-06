"""Fase 10 — prova ripetibile dell'esito del calcolo sulle settimane SINTETICHE dell'audit che uscivano vuote.

Uso (cartella desktop):
  python tests/audit_equita/esiti.py <negozio comp6|org10> <settimane es. 0,1,5> <secondi es. 15,60> [motore.py alternativo]
Ricostruisce l'input della settimana come annuale.py (variante «senza storico», stesso seme 2027), lo risolve con il
motore indicato (predefinito: quello del repository) e stampa per ogni prova: esito, stato, persone con almeno un turno,
ore assegnate, fasce sotto il minimo, secondi alla prima soluzione completa, tempo totale. Risultati in
tests/audit_equita/esiti_<negozio>_<motore>.json. Prove in sandbox: non sostituiscono la prova su Colab reale.
"""
import datetime, importlib.util, json, pathlib, random, sys, time
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from comune import DAYS, solve as _solve, gen  # noqa: E402,F401
import comune  # noqa: E402
import settimana  # noqa: E402


def week_input(shop, wi):
    if shop == 'comp6':
        base = settimana.base
    else:
        def base():
            d = gen.build(int(shop[3:]))
            d['turni_esistenti'] = {}; d['turni_manual_locked'] = {}
            for e in d['dipendenti']:
                e['indisponibile_settimana'] = []; e['dettaglio_indisponibilita'] = []; e['in_ferie_settimana'] = False
                e['ore_lavorate_fuori_pv'] = {}; e['fasce_orarie_indisp'] = {} if e['fte'] != 16 else e['fasce_orarie_indisp']
            d['indisponibilita_settimana'] = {}; d['ore_lavorate_fuori_pv'] = {}
            return d
    rnd = random.Random(2027)
    flex = [e['nome'] for e in base()['dipendenti'] if not e.get('fisso') and e['fte'] >= 20]
    for w in range(wi + 1):
        who, day = flex[w % len(flex)], rnd.choice(DAYS[:5])
    d = base()
    d['week_start'] = (datetime.date(2027, 1, 4) + datetime.timedelta(days=7 * wi)).isoformat()
    e = next(x for x in d['dipendenti'] if x['nome'] == who)
    e['indisponibile_settimana'] = [day]; e['dettaglio_indisponibilita'] = [{'giorno': day, 'motivo': 'ferie'}]
    d['indisponibilita_settimana'] = {who: [day]}
    d['rotazioni_v62'] = {'rotazioni_history': {}}
    return d


def measure(out):
    rows = [r for d in DAYS for r in ((out.get('turni') or {}).get(d) or []) if r.get('nome') and not str(r.get('causale') or '').strip()]
    mins = lambda r: sum(max(0, comune.tm(r.get(b)) - comune.tm(r.get(a))) for a, b in (('e1', 'u1'), ('e2', 'u2'))
                         if comune.tm(r.get(a)) is not None and comune.tm(r.get(b)) is not None)
    work = [r for r in rows if mins(r) > 0]
    es = out.get('esito_v93') or {}
    manc = out.get('mancanze') or {}
    return {'esito': es.get('codice', '(non presente: motore v91)'), 'modo': out.get('solver_solution_mode'), 'stato': out.get('solver_status'),
            'persone_con_turno': len({r['nome'] for r in work}), 'ore_assegnate': round(sum(mins(r) for r in work) / 60, 1),
            'fasce_sotto_minimo': ((manc.get('presidio') or {}).get('fasce_con_mancanza')),
            'fasce_reparti_sotto_minimo': ((manc.get('reparti_cassa') or {}).get('fasce_con_mancanza')),
            'primo_completo_s': ((out.get('diagnostics') or {}).get('primo_orario_completo_v91') or {}).get('secondi')}


if __name__ == '__main__':
    shop, weeks, times = sys.argv[1], [int(x) for x in sys.argv[2].split(',')], [float(x) for x in sys.argv[3].split(',')]
    tag = 'repository'
    if len(sys.argv) > 4:
        sp = importlib.util.spec_from_file_location('motore_alt', sys.argv[4]); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
        comune.E = m; tag = pathlib.Path(sys.argv[4]).stem
    res = []
    for wi in weeks:
        d = week_input(shop, wi)
        for t in times:
            t0 = time.time(); out = comune.solve(d, t); dt = round(time.time() - t0, 1)
            r = {'settimana': d['week_start'], 'indice': wi, 'tempo_impostato_s': t, 'tempo_totale_s': dt, **measure(out)}
            res.append(r); print(json.dumps(r, ensure_ascii=False), flush=True)
    (HERE / f'esiti_{shop}_{tag}.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
