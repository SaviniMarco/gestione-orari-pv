"""D-445 (Marco 28/12: «specificare chi è presente nel reparto e se deve gestire più zone»): motore, dati SINTETICI.

Il lunedì 9–11 il negozio può avere al massimo 2 persone: una è in cassa, l'altra deve bastare per due reparti con minimo 1.
1) senza abbinamento qualcosa resta per forza scoperto;
2) con «Calzature con Abbigliamento» in quella fascia l'orario è completo, chi vale per due è abilitato a tutti e due, e fuori
   da quella fascia ogni reparto ha la sua persona.
Uso (cartella desktop): python tests/test_zone445_motore.py
"""
import copy, importlib.util, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
T = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
A, B = 'CALZATURE', 'ABBIGLIAMENTO'


def scenario(zone):
    d = copy.deepcopy(gen.build(10))
    for g in d['gruppi_presidio']:
        g.update(min=1, target=0, vincolo_min_attivo=True)
    c = d['config']
    c.update(tempo_max_a_s=int(100 * T), n_workers=2)
    c['rules_v61']['vincoli']['presidio_max_generale'] = 'hard'
    for h in ('09:00', '10:00'):
        c.setdefault('presidio_min_fasce', {}).setdefault('LUN', {})[h] = 2
        c.setdefault('presidio_max_fasce', {}).setdefault('LUN', {})[h] = 2
        (d.get('presidio') or {}).setdefault('LUN', {})[h] = 2
    if zone:
        d['zone_insieme_v445'] = [{'a': A, 'b': B, 'giorni': ['LUN'], 'dal': '', 'al': '11:00', 'persone': 1}]
    return d


def scoperte(d, out, zone):
    """Conto indipendente dal motore: (scoperte, fasce coperte da una persona per due reparti)."""
    emp = {e['nome']: e for e in d['dipendenti']}
    m = lambda t: int(t[:2]) * 60 + int(t[3:])
    ko, due = [], 0
    for g, ap in d['config']['apertura_min_gg'].items():
        for t in range(ap, d['config']['chiusura_min_gg'][g], 15) if ap >= 0 else ():
            who = {A: [], B: [], 'CASSA': []}
            for r in out['turni'][g]:
                if r.get('causale') or not any(r.get(a) and m(r[a]) <= t < m(r[b]) for a, b in (('e1', 'u1'), ('e2', 'u2'))):
                    continue
                rep = next((x['gruppo'] for x in r.get('reparti_assegnati') or [] if m(x['da']) <= t < m(x['a'])), emp[r['nome']]['gruppo_presidio'])
                who[rep].append(r['nome'])
            for x, y in ((A, B), (B, A), ('CASSA', None)):
                if who[x]:
                    continue
                if zone and g == 'LUN' and t < 660 and y and any(x in emp[n]['reparti_abilitati'] for n in who[y]):
                    due += 1
                else:
                    ko.append((x, g, t))
    return ko, due


d = scenario(False); out = E.run_scheduler(d, allow_overtime=False, solution_label='A')
ko = scoperte(d, out, False)[0] if out.get('turni') and any(out['turni'].values()) else ['nessun orario']
assert ko and out['esito_v93']['codice'] != 'COMPLETO', (out['esito_v93'], ko)
print('PASS senza abbinamento resta scoperto:', out['esito_v93']['codice'], len(ko), 'fasce')
d = scenario(True); out = E.run_scheduler(d, allow_overtime=False, solution_label='A')
assert out['esito_v93']['codice'] == 'COMPLETO', out['esito_v93']
ko, due = scoperte(d, out, True)
assert not ko and due == 8, (ko, due)
print('PASS con l’abbinamento: completo, 8 fasce su 8 con una persona per due reparti, altrove una per reparto')
