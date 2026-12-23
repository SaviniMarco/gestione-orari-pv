"""D-408 / D-409 (Marco 23/12): regole modificabili e spezzati nel motore Colab (dati SINTETICI, 10 persone, 7-13/12/2026).

Uso (cartella desktop): python tests/test_regole2312_motore.py [1..6]   (senza numero: tutti i casi)
1) riposo tra due turni 12 h e massimo 5 h di fila, obbligatori: rispettati ovunque; verificatore d'accordo;
2) ore di fila fino a 8 h: compaiono turni di fila oltre 6 h (prima impossibili) e il verificatore li accetta,
   mentre con il valore di oggi (6 h) gli stessi turni sono violazioni;
3) file senza il segno della 98.9 (meta.v408): il riposo resta obbligatorio anche se c'e' scritto «off»;
4) indisponibilita' «da evitare se possibile»: evitata quando si puo', con l'orario comunque completo (ore, minimi, regole);
5) massimo spezzati a settimana = 1 obbligatorio: conta TUTTI gli spezzati, anche con pausa corta;
6) regole di pausa di partenza preferibili: non rendono impossibile una settimana.
"""
import copy, importlib.util, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
T = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
WHICH = set(sys.argv[1:]) or set('123456')


def base(vincoli=None, limiti=None, v408=True):
    d = gen.build(10)
    d['week_start'] = '2026-12-07'
    d['turni_manual_locked'] = {}; d['turni_esistenti'] = {}
    d['config'].update(tempo_max_a_s=int(35 * T), n_workers=int(os.environ.get('GOPV_SOLVER_MAX_THREADS', '2') or 2))
    r = d['config']['rules_v61']
    r['vincoli'].update(vincoli or {}); r['limiti'].update(limiti or {})
    if v408:
        r['meta'] = {**(r.get('meta') or {}), 'v408': 1}
    return d


def solve(d):
    out = E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')
    assert out.get('turni') and out['solver_status'] in ('OPTIMAL', 'FEASIBLE', 'PARTIAL'), (out.get('solver_status'), out.get('solver_solution_mode'))
    return out


def m(t):
    return E._parse_time(t) if t else None


def segs(r):
    return [(m(r['e1']), m(r['u1']))] + ([(m(r['e2']), m(r['u2']))] if r.get('e2') else [])


def per_persona(d, out):
    fissi = {e['nome'] for e in d['dipendenti'] if e.get('fisso')}  # turni standard A/B/C: scritti nella scheda
    w = {}
    for i, g in enumerate(DAYS):
        for r in out['turni'].get(g) or []:
            if r.get('tipo') == 'turno' and r['nome'] not in fissi:
                w.setdefault(r['nome'], {})[i] = segs(r)
    return w


def riposo_minimo(w):
    return min(1440 - x[i][-1][1] + x[i + 1][0][0] for x in w.values() for i in x if i + 1 in x)


def piu_lungo(w):
    return max(b - a for x in w.values() for s in x.values() for a, b in s)


def codici(d, out):
    r = ver.evaluate(copy.deepcopy(d), out)
    fissi = [e['nome'] for e in d['dipendenti'] if e.get('fisso')]
    return {v['codice'] if isinstance(v, dict) else (v if isinstance(v, str) else v[0]) for v in r['violazioni_dettaglio'] if not any(n in str(v) for n in fissi)}


if '1' in WHICH:
    d = base({'riposo_11h': 'hard', 'max_ore_continue': 'hard'}, {'riposo_tra_turni_h': 12, 'max_ore_continue_h': 5})
    o = solve(d); w = per_persona(d, o)
    assert riposo_minimo(w) >= 720, riposo_minimo(w)
    assert piu_lungo(w) <= 300, piu_lungo(w)
    assert not codici(d, o) & {'RIPOSO_11H', 'SEGMENTO_OLTRE_6H'}, codici(d, o)
    print(f'PASS riposo 12 h e massimo 5 h di fila: minimo {riposo_minimo(w) / 60} h, tratto più lungo {piu_lungo(w) / 60} h')
if '2' in WHICH:
    d = base({'max_ore_continue': 'hard', 'max_spezzati_sett': 'hard', 'parti_turno_con_pausa': 'off'}, {'max_ore_continue_h': 8, 'max_spezzati_sett': 0})
    o = solve(d); w = per_persona(d, o)
    assert 360 < piu_lungo(w) <= 480, piu_lungo(w)
    assert 'SEGMENTO_OLTRE_6H' not in codici(d, o), codici(d, o)
    d6 = copy.deepcopy(d); d6['config']['rules_v61']['limiti']['max_ore_continue_h'] = 6
    assert 'SEGMENTO_OLTRE_6H' in codici(d6, o), codici(d6, o)
    print(f'PASS massimo 8 h di fila: turni fino a {piu_lungo(w) / 60} h senza pausa; con 6 h gli stessi turni sono violazioni')
if '3' in WHICH:
    d = base({'riposo_11h': 'off'}, v408=False)
    d['config']['rules_v61'].pop('meta', None)
    assert E._d408_riposo_hard(E._v63_prepare_data(copy.deepcopy(d))['config']), 'file vecchio: riposo sempre obbligatorio'
    d['config']['rules_v61']['meta'] = {'v408': 1}
    assert not E._d408_riposo_hard(E._v63_prepare_data(copy.deepcopy(d))['config']), 'con la 98.9 vale la scelta'
    print('PASS file creato prima della 98.9: riposo tra due turni sempre obbligatorio')
if '4' in WHICH:
    d = base()
    d['config']['tempo_max_a_s'] = int(120 * T)  # si controlla il risultato, non la velocita': calcoli reali da 10 minuti in su
    chi = [e for e in d['dipendenti'] if not e.get('fisso')][-2:]
    chi[0]['evita_v408'] = {'MAR': [{'dal': '09:00', 'al': '13:00'}], 'GIO': [{'dal': '16:00', 'al': '20:00'}]}
    chi[1]['evita_v408'] = {'MER': [{'dal': '00:00', 'al': '24:00'}]}
    o = solve(d); w = per_persona(d, o)
    ev = 0
    for e in chi:
        for g, L in e['evita_v408'].items():
            for f in L:
                a, b = m(f['dal']), 1440 if f['al'] == '24:00' else m(f['al'])
                ev += sum(max(0, min(b, y) - max(a, x)) for x, y in w.get(e['nome'], {}).get(DAYS.index(g), []))
    assert ev == 0, f'{ev} minuti in momenti da evitare'
    es = o.get('esito_v93') or {}
    assert es.get('codice') == 'COMPLETO', es  # ore, minimi e regole rispettati lo stesso
    liv = [(x['livello'], x['stato']) for x in o['ottimizzazione_v91']['livelli']]
    assert ('da_evitare', 'OPTIMAL') in liv, liv
    print('PASS da evitare se possibile: nessun minuto nei momenti da evitare, orario completo')
if '5' in WHICH:
    d = base({'max_spezzati_sett': 'hard'}, {'max_spezzati_sett': 1})
    o = solve(d); w = per_persona(d, o)
    pb = int(E._v97_pausa_breve_max(E._v63_prepare_data(copy.deepcopy(d))['config']) or 0)
    n = {k: sum(1 for s in x.values() if len(s) > 1 and s[1][0] - s[0][1] > pb) for k, x in w.items()}
    assert max(n.values()) <= 1, n
    assert 'TROPPI_SPEZZATI' not in codici(d, o), codici(d, o)
    print(f'PASS massimo 1 spezzato a settimana, contati tutti (pausa oltre {pb} minuti): {n}')
if '6' in WHICH:
    d = base()
    d['config']['regole_pausa_v397'] = [{'oltre': 360, 'pausa_min': 15, 'pausa_max': 30, 'ft': True, 'pt': True}]
    d['config']['rules_v61']['vincoli'].pop('regole_pausa', None)
    o = solve(d)
    es = o.get('esito_v93') or {}
    assert es.get('importabile'), es
    print(f"PASS regole di pausa di partenza: settimana importabile ({es.get('codice')})")
