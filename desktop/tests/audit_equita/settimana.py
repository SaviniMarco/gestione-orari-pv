"""Audit equita' settimanale e turni inseriti a mano prima della generazione (dati SINTETICI).

Uso (cartella desktop):  python tests/audit_equita/settimana.py [secondi] [ripetizioni]
Negozio sintetico: 4 dipendenti comparabili flessibili da 30 h / 5 giorni (MARIO, LUCA, ANNA, MARCO SINTETICO),
tutti con chiavi e cassa, piu' 2 dipendenti da 40 h. Scenari:
  S0 nessun turno manuale
  S1 MARIO: spezzato manuale LUN 09:00-13:00 / 15:00-18:00 (7 h), esportato come fa il programma («completa e blocca»)
  S2 MARIO: due spezzati manuali (LUN, MAR)
  S3 MARIO: mattina manuale LUN 09:00-15:00
  S4 MARIO: riposo manuale MER (riga senza orario e senza causale, come la scrive la griglia: NON bloccata dall'export)
  S4b MARIO: riposo manuale MER con lucchetto esplicito (solver_mode locked)
  S5 MARIO: sabato manuale 15:00-21:00
  S7 MARIO: spezzato manuale da 6 h 09-12/14-17 (vietato dalla regola predefinita «nessuno spezzato fino a 6 h»)
  S6 storico squilibrato: MARIO 10 domeniche nelle settimane precedenti, gli altri 0
Stampa per ogni persona mattine/pomeriggi/spezzati/intermedi/aperture/chiusure/sabato/domenica/ore/giorni
(conteggi dell'orario finale, turni manuali compresi) e lo scarto massimo tra i 4 comparabili.
"""
import copy, json, sys, time, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comune import gen, solve, counts, DAYS  # noqa: E402

COMP = ['MARIO SINTETICO', 'LUCA SINTETICO', 'ANNA SINTETICO', 'MARCO SINTETICO']


def base():
    d = gen.build(7)
    tpl = copy.deepcopy(d['dipendenti'][1])
    people = []
    for i, n in enumerate(COMP + ['FT1 SINTETICO', 'FT2 SINTETICO']):
        e = copy.deepcopy(tpl)
        ft = i >= 4
        e.update(nome=n, employee_id=f'syn-aud-{i}', matricola=f'SA{i:03d}', fte=40 if ft else 30, giorni_lav_contratto=5,
                 riposi_min=2, fisso=False, wk_disponibile=True, gruppo_presidio='CASSA' if i in (0, 4) else 'VENDITA',
                 reparti_abilitati=['CASSA', 'VENDITA'], indennita_cassa=True, ore_cassa_max_sett=0, chiavi_apertura=True,
                 chiavi_chiusura=True, chiusura_come_riposo=False, off_days_fissi=[], indisponibile_settimana=[],
                 dettaglio_indisponibilita=[], fasce_orarie_indisp={}, ore_lavorate_fuori_pv={}, in_ferie_settimana=False,
                 storico_anno={}, db={x: {} for x in DAYS})
        people.append(e)
    d['dipendenti'] = people
    for k in ('indisponibilita_settimana', 'fasce_orarie_indisp', 'ore_lavorate_fuori_pv', 'domenica_precedente'):
        d[k] = {}
    d['turni_esistenti'] = {}; d['turni_manual_locked'] = {}; d['turni_manual_preferred'] = {}
    d['rotazioni_v62'] = {'rotazioni_history': {}}
    return d


def manual(d, day, row, locked=True):
    """Come _schExportJSON in modalita' «completa_blocca»: turno scritto a mano -> turni_esistenti + turni_manual_locked."""
    r = {'nome': 'MARIO SINTETICO', 'e1': '', 'u1': '', 'e2': '', 'u2': '', 'tipo': 'turno', 'turno': '', 'causale': '',
         'gruppo': 'CASSA', 'reparti_assegnati': [], 'nota_reparto': '', 'solver_mode': 'auto', 'generated_by_solver': False, **row}
    d['turni_esistenti'].setdefault(day, []).append(r)
    if locked:
        d['turni_manual_locked'].setdefault(day, []).append({**r, 'solver_mode': 'locked'} if row.get('solver_mode') == 'locked' else r)
    return d


SPLIT = {'e1': '09:00', 'u1': '13:00', 'e2': '15:00', 'u2': '18:00'}  # 7 h, pausa 2 h: conforme alle regole predefinite
SPLIT_BAD = {'e1': '09:00', 'u1': '12:00', 'e2': '14:00', 'u2': '17:00'}  # 6 h: vietato da «nessuno spezzato fino a 6 h» (hard)
SC = {
    'S0 nessun manuale': lambda d: d,
    'S1 spezzato manuale LUN': lambda d: manual(d, 'LUN', SPLIT),
    'S2 due spezzati manuali LUN+MAR': lambda d: manual(manual(d, 'LUN', SPLIT), 'MAR', SPLIT),
    'S3 mattina manuale LUN': lambda d: manual(d, 'LUN', {'e1': '09:00', 'u1': '15:00'}),
    'S4 riposo manuale MER (non bloccato)': lambda d: manual(d, 'MER', {'tipo': 'riposo', 'turno': 'R'}, locked=False),
    'S4b riposo manuale MER bloccato': lambda d: manual(d, 'MER', {'tipo': 'riposo', 'turno': 'R', 'solver_mode': 'locked'}),
    'S5 sabato manuale': lambda d: manual(d, 'SAB', {'e1': '15:00', 'u1': '21:00'}),
    'S7 spezzato manuale 6 h (regola no spezzato <=6 h)': lambda d: manual(d, 'LUN', SPLIT_BAD),
}


def hist_mario_dom(d):
    h = {}
    for w in range(10):
        wk = f'2026-{9 + w // 4:02d}-{1 + (w % 4) * 7:02d}'
        h[wk] = {'dipendenti': {n: {'employee_id': '', 'giorni': 5, 'sabati': 0, 'domeniche': int(n == COMP[0]), 'weekend': int(n == COMP[0]),
                                    'chiusure': 0, 'spezzati': 0} for n in COMP + ['FT1 SINTETICO', 'FT2 SINTETICO']}}
    d['rotazioni_v62'] = {'rotazioni_history': h}
    return d


SC['S6 storico: MARIO 10 domeniche'] = hist_mario_dom

if __name__ == '__main__':
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    REP = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    results = {}
    only = [a for a in sys.argv[3:]]
    for name, f in SC.items():
        if only and not any(name.startswith(o) for o in only):
            continue
        for rep in range(REP):
            d = f(base())
            t0 = time.time(); out = solve(d, T, seed=7 + rep); dt = time.time() - t0
            c = counts(d, out)
            comp = {n: c[n] for n in COMP}
            spread = {k: max(v[k] for v in comp.values()) - min(v[k] for v in comp.values())
                      for k in ('mattina', 'pomeriggio', 'spezzato', 'apertura', 'chiusura', 'domenica')}
            mario_mer = [r for r in out['turni'].get('MER', []) if r.get('nome') == COMP[0]]
            mario_lun = [r for r in out['turni'].get('LUN', []) if r.get('nome') == COMP[0]]
            results.setdefault(name, []).append({'stato': out['solver_solution_mode'], 'tempo_s': round(dt, 1), 'conteggi': c,
                                                 'scarto_comparabili': spread,
                                                 'mario_LUN': [(r.get('e1'), r.get('u1'), r.get('e2'), r.get('u2')) for r in mario_lun],
                                                 'mario_MER': [(r.get('e1'), r.get('u1'), r.get('e2'), r.get('u2'), r.get('tipo')) for r in mario_mer]})
            print(f'\n== {name} (rip {rep + 1}) · {out["solver_solution_mode"]} · {dt:.0f} s', flush=True)
            print('  persona          matt pom spez int  apr chi sab dom   ore gg')
            for n, v in c.items():
                print(f"  {n[:16]:16} {v['mattina']:4} {v['pomeriggio']:3} {v['spezzato']:4} {v['intermedio']:3}  {v['apertura']:3} {v['chiusura']:3} "
                      f"{v['sabato']:3} {v['domenica']:3} {v['ore']:5.1f} {v['giorni']:2}")
            print('  scarto max tra i 4 comparabili:', spread, '| MARIO LUN', results[name][-1]['mario_LUN'], '| MER', results[name][-1]['mario_MER'])
    pathlib.Path(__file__).with_name('risultati_settimana' + ('_' + '_'.join(only) if only else '') + '.json').write_text(json.dumps(results, indent=1, ensure_ascii=False))
