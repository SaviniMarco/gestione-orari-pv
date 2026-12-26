"""T-262 — Analisi della simulazione annuale (simula260.py), dati SINTETICI.

Uso (cartella desktop): python tests/audit_equita/analizza260.py tests/audit_equita/sim260_10_52.json [--verifica]
Misure per persona (solo settimane in servizio): sabati e domeniche lavorati / occasioni, weekend completamente liberi,
domeniche e weekend lavorati di fila (massimo), festivita' lavorate / disponibili, domeniche di riposo per mese civile
(ferie e indisponibilita' escluse). Confronti: tasso domeniche dei nuovi assunti contro il gruppo dalle stesse settimane
(nessun recupero di storico), regola «massimo 2 domeniche di riposo al mese», distribuzione mensile e annuale.
Con --verifica esce con errore se: limite mensile superato; un nuovo assunto lavora domeniche oltre il gruppo nelle stesse
settimane piu' della tolleranza (2 domeniche o 15 punti percentuali).
"""
import collections, datetime, json, sys

path = sys.argv[1]
CHECK = '--verifica' in sys.argv
S = json.load(open(path))
hist, meta, weeks = S['storico'], S['meta'], S['settimane']
order = sorted(hist)
people = sorted(meta['dipendenti'])


def sunday(wk):
    return (datetime.date.fromisoformat(wk) + datetime.timedelta(days=6)).isoformat()


def run_max(seq):
    m = c = 0
    for x in seq:
        c = c + 1 if x else 0
        m = max(m, c)
    return m


per = {}
for n in people:
    rec = [(wk, hist[wk]['dipendenti'].get(n)) for wk in order]
    rec = [(wk, r) for wk, r in rec if r and r.get('giorni', 0) > 0]
    dom_opp = [(wk, r) for wk, r in rec if r.get('dom_disponibile')]
    sab_opp = [(wk, r) for wk, r in rec if r.get('sab_disponibile')]
    wk_opp = [(wk, r) for wk, r in rec if 'weekend_libero' in r]
    months = collections.Counter(sunday(wk)[:7] for wk, r in dom_opp if not r.get('domeniche'))
    per[n] = {
        'settimane': len(rec), 'prima': rec[0][0] if rec else None,
        'domeniche': sum(r['domeniche'] for _, r in dom_opp), 'occasioni_dom': len(dom_opp),
        'sabati': sum(r['sabati'] for _, r in sab_opp), 'occasioni_sab': len(sab_opp),
        'weekend_liberi': sum(r['weekend_libero'] for _, r in wk_opp), 'occasioni_weekend': len(wk_opp),
        'dom_di_fila_max': run_max([bool(r['domeniche']) for _, r in dom_opp]),
        'weekend_di_fila_max': run_max([bool(r['sabati'] or r['domeniche']) for _, r in wk_opp]),
        'festivi': sum(r.get('festivi', 0) for _, r in rec), 'festivi_disponibili': sum(r.get('festivi_disponibili', 0) for _, r in rec),
        'riposi_dom_per_mese_max': max(months.values()) if months else 0, 'riposi_dom_per_mese': dict(sorted(months.items())),
        'set_dom': {wk for wk, r in dom_opp},
    }
    p = per[n]
    p['tasso_dom'] = p['domeniche'] / p['occasioni_dom'] if p['occasioni_dom'] else None
    p['tasso_sab'] = p['sabati'] / p['occasioni_sab'] if p['occasioni_sab'] else None

hires = meta.get('assunzioni') or {}
veterans = [n for n in people if n not in hires and not meta['dipendenti'][n].get('fisso') and per[n]['occasioni_dom']]
problems = []
print(f"Simulazione {meta['persone']} persone, {meta['settimane']} settimane da {meta['inizio']} ({meta['tempo_s']} s/settimana, totale {meta['durata_totale_s']} s)")
stati = collections.Counter(w['stato'] for w in weeks)
print('Esiti:', dict(stati), '| curva media', round(sum(w['pct_curva'] or 0 for w in weeks) / len(weeks), 1))
print('\nPersona                    sett  dom/occ  tasso  sab/occ  wk liberi  dom fila  wk fila  festivi  max riposi dom/mese')
for n in people:
    p = per[n]
    tag = ' (nuovo)' if n in hires else ' (fisso)' if meta['dipendenti'][n].get('fisso') else ''
    print(f"{(n[:22] + tag):26} {p['settimane']:4}  {p['domeniche']:3}/{p['occasioni_dom']:<3} {('%.2f' % p['tasso_dom']) if p['tasso_dom'] is not None else '  - ':>5}  "
          f"{p['sabati']:3}/{p['occasioni_sab']:<3} {p['weekend_liberi']:4}/{p['occasioni_weekend']:<4} {p['dom_di_fila_max']:6} {p['weekend_di_fila_max']:8} "
          f"{p['festivi']:4}/{p['festivi_disponibili']:<3} {p['riposi_dom_per_mese_max']:6}")
    if p['riposi_dom_per_mese_max'] > 2:
        problems.append(f"{n}: {p['riposi_dom_per_mese_max']} domeniche di riposo in un mese ({p['riposi_dom_per_mese']})")

print('\nNuovi assunti contro il gruppo nelle STESSE settimane (domeniche lavorate / occasioni):')
for n, start in hires.items():
    p = per[n]
    if not p['occasioni_dom']:
        print(f'  {n}: mai disponibile di domenica, fuori dal confronto')
        continue
    same = p['set_dom']
    g_w = sum(hist[wk]['dipendenti'][v]['domeniche'] for v in veterans for wk in same if (hist[wk]['dipendenti'].get(v) or {}).get('dom_disponibile') and hist[wk]['dipendenti'][v].get('giorni'))
    g_o = sum(1 for v in veterans for wk in same if (hist[wk]['dipendenti'].get(v) or {}).get('dom_disponibile') and hist[wk]['dipendenti'][v].get('giorni'))
    rate_g = g_w / g_o if g_o else 0
    exp = rate_g * p['occasioni_dom']
    first8 = sorted(same)[:8]
    f_w = sum(hist[wk]['dipendenti'][n]['domeniche'] for wk in first8)
    f_g = sum(hist[wk]['dipendenti'][v]['domeniche'] for v in veterans for wk in first8 if (hist[wk]['dipendenti'].get(v) or {}).get('dom_disponibile') and hist[wk]['dipendenti'][v].get('giorni'))
    f_o = sum(1 for v in veterans for wk in first8 if (hist[wk]['dipendenti'].get(v) or {}).get('dom_disponibile') and hist[wk]['dipendenti'][v].get('giorni'))
    print(f"  {n}: in servizio dalla settimana {start + 1} ({p['prima']}), {p['domeniche']}/{p['occasioni_dom']} domeniche (tasso {p['tasso_dom']:.2f}); "
          f"gruppo stesse settimane {rate_g:.2f} -> attese {exp:.1f}; prime 8 settimane {f_w}/{len(first8)} contro gruppo {f_g / f_o if f_o else 0:.2f}")
    if p['domeniche'] - exp > max(2.0, 0.15 * p['occasioni_dom']):
        problems.append(f"{n}: {p['domeniche']} domeniche contro {exp:.1f} attese dal gruppo nelle stesse settimane (recupero di storico)")

rates = [per[v]['tasso_dom'] for v in veterans if per[v]['tasso_dom'] is not None]
if rates:
    print(f"\nTasso domeniche (persone flessibili presenti tutto il periodo): min {min(rates):.2f} max {max(rates):.2f} scarto {max(rates) - min(rates):.2f}")
lim = sum(len(w['limite_domenica']) for w in weeks)
vio = [(w['week'], w['limite_non_rispettato']) for w in weeks if w['limite_non_rispettato']]
print(f"Regola domeniche: {lim} casi «2 riposi gia' presi nel mese -> domenica lavorata» applicati, non rispettati: {vio or 'nessuno'}")
if vio:
    problems.append(f'limite mensile non applicato dal motore: {vio}')

print('\nDistribuzione mensile (domeniche lavorate / persone disponibili, somma del mese):')
by_m = collections.defaultdict(lambda: [0, 0, 0])
for wk in order:
    m = sunday(wk)[:7]
    for n, r in hist[wk]['dipendenti'].items():
        if r.get('giorni') and r.get('dom_disponibile'):
            by_m[m][0] += r['domeniche']; by_m[m][1] += 1
            by_m[m][2] += int('weekend_libero' in r and r['weekend_libero'] == 1)
for m, (wd, av, fr) in sorted(by_m.items()):
    print(f"  {m}: {wd}/{av} domeniche lavorate ({100 * wd / av:.0f}%), weekend liberi {fr}")
print('\nESITO:', 'nessun problema' if not problems else '\n - ' + '\n - '.join(problems))
if CHECK and problems:
    sys.exit(1)
