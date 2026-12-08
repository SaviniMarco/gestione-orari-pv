"""v96 (punto 38) — Misure sulle simulazioni sequenziali `sim96_<persone>_<etichetta>_<settimane>.json` (dati SINTETICI).

Uso (cartella desktop): python tests/audit_equita/analizza96.py [file ...]   (senza argomenti: tutti i sim96_*.json)
Misure (stesse definizioni del motore v96 e del report del programma):
- weekend proporzionale: domeniche e sabati lavorati contro l'atteso = tasso del gruppo x occasioni reali (settimane in
  servizio e disponibile; contratti da 2-3 giorni in proporzione); quota di persone entro la tolleranza +/-max(1; 6%);
- nuovo assunto: scostamento delle sue domeniche dall'atteso proporzionale;
- consecutivita': massimo di domeniche lavorate di fila e persone con 4 o piu';
- tipologie della settimana: tra persone confrontabili (stesso contratto, flessibili, senza ferie quella settimana)
  scarto max-min di mattine, pomeriggi, spezzati; quota di gruppi-settimana con scarto <= 1;
- copertura (% fasce senza mancanza sul minimo), scarto dalla curva, straordinari, tempo.
Scrive tests/audit_equita/risultati_sim96.json e stampa una tabella markdown.
"""
import json, pathlib, statistics, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
HERE = pathlib.Path(__file__).resolve().parent


def quota(g):
    return 1.0 if g >= 4 else max(0.4, g / 5.0)


def analyze(path):
    data = json.loads(path.read_text())
    meta, weeks, hist = data['meta'], data['settimane'], data['storico']
    roles = meta['ruoli']
    names = sorted(meta['dipendenti'])
    weekend_only = {roles.get('weekend')} if roles.get('weekend') else set()
    # chi non e' disponibile nel weekend (wk_disponibile=False) non entra nel confronto, come nel motore.
    # Per i file prodotti prima che il dato fosse salvato si rigenera l'organico sintetico (stesso generatore).
    if not all('wk_disponibile' in m for m in meta['dipendenti'].values()):
        try:
            import comune
            wk = {e['nome']: e.get('wk_disponibile', True) for e in comune.gen.build(meta['persone'])['dipendenti']}
        except Exception:
            wk = {}
        for n, m in meta['dipendenti'].items():
            m.setdefault('wk_disponibile', wk.get(n, True))
    weekend_only |= {n for n, m in meta['dipendenti'].items() if m.get('wk_disponibile') is False}
    v = {n: {'dom': 0, 'sab': 0, 'od': 0.0, 'os': 0.0, 'n_od': 0, 'n_os': 0, 'wl': 0, 'sp': 0, 'run': 0, 'maxrun': 0} for n in names}
    type_ok = type_tot = 0; spreads = {'mattine': [], 'pomeriggi': [], 'spezzati': []}
    for w in sorted(hist):
        recs = hist[w]['dipendenti']
        groups = {}
        for n in names:
            r = recs.get(n) or {}
            g = r.get('giorni', 0)
            if g <= 0:
                continue
            q = quota(r.get('contratto_giorni', 5))
            x = v[n]
            if r.get('dom_disponibile'):
                x['od'] += q; x['n_od'] += 1
            if r.get('sab_disponibile'):
                x['os'] += q; x['n_os'] += 1
            x['dom'] += r.get('domeniche', 0); x['sab'] += r.get('sabati', 0); x['wl'] += r.get('weekend_libero', 0) or 0
            x['sp'] += r.get('spezzati', 0)
            x['run'] = x['run'] + 1 if r.get('domeniche') else 0; x['maxrun'] = max(x['maxrun'], x['run'])
            m = meta['dipendenti'][n]
            if not m.get('fisso') and n not in weekend_only and r.get('sab_disponibile') and r.get('dom_disponibile'):
                groups.setdefault((r.get('contratto_ore'), r.get('contratto_giorni'), g), []).append(r)
        for grp in groups.values():
            if len(grp) < 2:
                continue
            good = True
            for k in spreads:
                s = max(x.get(k, 0) for x in grp) - min(x.get(k, 0) for x in grp)
                spreads[k].append(s); good = good and s <= 1
            type_ok += good; type_tot += 1
    pool = [n for n in names if n not in weekend_only]
    res = {}
    for day, val, opp, nopp in (('domeniche', 'dom', 'od', 'n_od'), ('sabati', 'sab', 'os', 'n_os')):
        rate = sum(v[n][val] for n in pool) / max(1e-9, sum(v[n][opp] for n in pool))
        devs = {n: v[n][val] - rate * v[n][opp] for n in pool if v[n][nopp] > 0}
        tol = {n: max(1.0, 0.06 * v[n][nopp]) for n in devs}
        res[day] = {'entro_tolleranza': round(sum(abs(devs[n]) <= tol[n] for n in devs) / max(1, len(devs)), 3),
                    'scostamento_max': round(max((abs(x) for x in devs.values()), default=0), 2),
                    'nuovo_assunto': round(devs[roles['assunto']], 2) if roles.get('assunto') in devs else None}
    wk = [x for x in weeks]
    return {'file': path.name, 'persone': meta['persone'], 'etichetta': meta['etichetta'], 'settimane': len(wk),
            'complete': sum(1 for x in wk if x['stato'] == 'A_COMPLETA'),
            'tempo_medio_s': round(statistics.mean(x['tempo_s'] for x in wk), 1),
            'copertura_media': round(statistics.mean(x['copertura_pct'] or 0 for x in wk), 2),
            'scarto_curva_medio': round(statistics.mean(x['scarto_curva'] or 0 for x in wk), 1),
            'straordinario_h': round(sum(float(x['straordinario_h'] or 0) for x in wk), 2),
            'livello_equita_risolto': sum(1 for x in wk if any(l[0] == 'equita' and l[1] in ('OPTIMAL', 'FEASIBLE') for l in x['livelli'])),
            'weekend': res, 'max_domeniche_di_fila': max(v[n]['maxrun'] for n in pool),
            'persone_4_domeniche_di_fila': sum(1 for n in pool if v[n]['maxrun'] >= 4),
            'weekend_liberi_min_max': [min(v[n]['wl'] for n in pool if v[n]['n_od']), max(v[n]['wl'] for n in pool if v[n]['n_od'])],
            'tipologie_settimana_entro_1': round(type_ok / max(1, type_tot), 3), 'gruppi_settimana': type_tot,
            'scarto_medio': {k: round(statistics.mean(s), 2) if s else None for k, s in spreads.items()}}


if __name__ == '__main__':
    files = [pathlib.Path(a) if '/' in a else HERE / a for a in sys.argv[1:]] or sorted(HERE.glob('sim96_*.json'))
    out = [analyze(f) for f in files]
    out.sort(key=lambda r: (r['persone'], r['etichetta']))
    print('| Persone | Motore | Sett. | Complete | Copertura % | Scarto curva | Dom. entro toll. | Sab. entro toll. | Nuovo assunto (dom.) | Max dom. di fila | ≥4 di fila | Tipologie sett. scarto ≤1 | Scarto medio matt/pom/spez | Tempo s |')
    print('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
    for r in out:
        s = r['scarto_medio']
        print(f"| {r['persone']} | {r['etichetta']} | {r['settimane']} | {r['complete']} | {r['copertura_media']} | {r['scarto_curva_medio']} | "
              f"{r['weekend']['domeniche']['entro_tolleranza']:.0%} | {r['weekend']['sabati']['entro_tolleranza']:.0%} | {('n.d.' if r['weekend']['domeniche']['nuovo_assunto'] is None else format(r['weekend']['domeniche']['nuovo_assunto'], '+'))} | "
              f"{r['max_domeniche_di_fila']} | {r['persone_4_domeniche_di_fila']} | {r['tipologie_settimana_entro_1']:.0%} ({r['gruppi_settimana']}) | "
              f"{s['mattine']}/{s['pomeriggi']}/{s['spezzati']} | {r['tempo_medio_s']} |")
    (HERE / 'risultati_sim96.json').write_text(json.dumps(out, indent=1, ensure_ascii=False))
