"""Misure sulle simulazioni sequenziali (annuale_<negozio>_<variante>_<N>.json).

Uso (cartella desktop): python tests/audit_equita/analisi.py annuale_comp6_attuale_52.json [altri ...]
Per ogni dipendente: domeniche, sabati, weekend completamente liberi, chiusure, aperture, spezzati, mattine, pomeriggi,
massimo di domeniche lavorate consecutive. Gruppi comparabili = stesse ore e giorni da contratto, flessibili, stessa
disponibilita' nel weekend (proporzione: valore / settimane disponibili; qui nessuna assenza nel weekend).
Scarto del gruppo = max - min; «entro tolleranza» = |valore - media del gruppo| <= tolleranza proposta per l'orizzonte.
"""
import json, math, pathlib, statistics, sys

HERE = pathlib.Path(__file__).resolve().parent
KEYS = ['domenica', 'sabato', 'wk_libero', 'chiusura', 'apertura', 'spezzato', 'mattina', 'pomeriggio']


def tol(key, weeks):
    # Tolleranza proposta (report §16): annuale weekend ±max(1, 6% delle settimane), turni ordinari ±max(1, 10%).
    return max(1.0, (0.06 if key in ('domenica', 'sabato', 'wk_libero') else 0.10) * weeks)


def analyze(path):
    data = json.loads((HERE / path).read_text())
    meta, weeks = data['meta'], data['settimane']
    names = list(meta['dipendenti'])
    tot = {n: {k: 0 for k in KEYS} for n in names}
    run = {n: 0 for n in names}; maxrun = {n: 0 for n in names}
    for w in weeks:
        for n in names:
            c = w['conteggi'][n]
            for k in KEYS:
                if k in c:
                    tot[n][k] += c[k]
            tot[n]['wk_libero'] += (c['sabato'] == 0 and c['domenica'] == 0)
            run[n] = run[n] + 1 if c['domenica'] else 0; maxrun[n] = max(maxrun[n], run[n])
    groups = {}
    for n, m in meta['dipendenti'].items():
        if m.get('fisso') or m.get('off_days_fissi') or not m.get('wk_disponibile', True):
            continue
        groups.setdefault((m['fte'], m['giorni']), []).append(n)
    N = len(weeks)
    res = {'file': path, 'settimane': N, 'complete': sum(w['stato'] == 'A_COMPLETA' for w in weeks),
           'tempo_medio_s': round(statistics.mean(w['tempo_s'] for w in weeks), 1), 'gruppi': {}, 'max_domeniche_consecutive': maxrun, 'totali': tot}
    inside = total = 0
    for g, ns in groups.items():
        if len(ns) < 2:
            continue
        gr = {}
        for k in KEYS:
            vals = [tot[n][k] for n in ns]; mu = statistics.mean(vals)
            ok = sum(abs(v - mu) <= tol(k, N) for v in vals); inside += ok; total += len(vals)
            gr[k] = {'min': min(vals), 'max': max(vals), 'scarto': max(vals) - min(vals), 'entro_tolleranza': f'{ok}/{len(vals)}'}
        res['gruppi'][f'{g[0]}h/{g[1]}gg ({len(ns)} persone)'] = gr
    res['quota_entro_tolleranza'] = round(inside / total, 3) if total else None
    return res


if __name__ == '__main__':
    out = [analyze(p) for p in sys.argv[1:]]
    for r in out:
        print(f"\n## {r['file']}: {r['complete']}/{r['settimane']} settimane complete, {r['tempo_medio_s']} s/settimana, "
              f"entro tolleranza {r['quota_entro_tolleranza']}")
        for g, gr in r['gruppi'].items():
            print('  ', g, ' '.join(f"{k}:{v['min']}-{v['max']}" for k, v in gr.items()))
        print('   max domeniche consecutive:', r['max_domeniche_consecutive'])
    (HERE / 'risultati_annuali.json').write_text(json.dumps(out, indent=1, ensure_ascii=False))
