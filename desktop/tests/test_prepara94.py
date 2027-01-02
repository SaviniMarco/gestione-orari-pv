"""Fase 11 - «Prepara la settimana»: regole del motore (dati SINTETICI, file creato dal programma nel test
tests/test_prepara94_ui.js e anonimizzato: P00001..P00007).

Eseguito dalla cartella desktop: python tests/test_prepara94.py
Scenario: sabato 14-20; cassa 3 persone 17-19 (P00003 in ferie); P00007 = direttore (fuori presidio, pianificato a mano: v96) in turno 14-20
assegnato alla cassa 17-19 (copertura decisa); P00004 = unico in vendita sabato, turno scritto a mano bloccato 14-17.
1) controllo preliminare del motore: chi ha un turno bloccato conta tra gli idonei del reparto nelle fasce del turno.
   Prima del correttivo il motore dichiarava «vendita SAB 14-17 non copribile» (INPUT_ERROR, nessun orario calcolato)
   pur essendo coperta proprio dal turno bloccato; il programma diceva il contrario.
2) orario completo con la decisione del direttore: 14-20 invariato (6 h) e cassa 17-19.
3) preferenza di riposo («Lascia come preferenza»): il motore la riporta e prova a rispettarla senza renderla vincolante;
   il riposo confermato («R») e' invece una riga bloccata.
"""
import copy, importlib.util, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); E = importlib.util.module_from_spec(sp); sp.loader.exec_module(E)
BASE = json.loads((ROOT / 'tests' / 'fixtures' / 'prepara94_input.json').read_text(encoding='utf-8'))
DIR, V1 = 'P00007', 'P00004'


def run(d, t=20):
    d = copy.deepcopy(d); d['config'].update(tempo_max_a_s=t, n_workers=2)
    return E.run_scheduler(d)


# 1) controllo preliminare
pf = E._v46_preflight_diagnostics(copy.deepcopy(BASE))
assert not pf.get('critical_errors'), pf.get('critical_errors')[:2]
gran, slots, hard_min, curve, day_slots, open_ranges = E._build_slot_grid(BASE)
cap = E._diag_precheck_capacity(BASE, slots, hard_min, day_slots, open_ranges)
assert not cap['group_hard_min_deficits'] and not cap['key_precheck_deficits'], cap['group_hard_min_deficits'][:2]
print('PASS controllo preliminare: il turno bloccato 14-17 conta per la vendita del sabato (nessun falso «non copribile»)')
# senza quel turno e con la vendita richiesta e P00004 non disponibile il deficit resta segnalato (il controllo non e' disattivato)
d0 = copy.deepcopy(BASE)
d0['turni_manual_locked']['SAB'] = [r for r in d0['turni_manual_locked']['SAB'] if r['nome'] != V1]
for x in d0['dipendenti']:
    if x['nome'] == V1:
        x['indisponibile_settimana'] = sorted(set(x.get('indisponibile_settimana') or []) | {'SAB'})
cap0 = E._diag_precheck_capacity(d0, slots, hard_min, day_slots, open_ranges)
assert any(r['gruppo'] == 'VENDITA' and r['giorno'] == 'SAB' for r in cap0['group_hard_min_deficits']), 'deficit reale non segnalato'
print('PASS controllo preliminare: senza il turno e con la persona assente il deficit vendita SAB e\' ancora segnalato')

# 2) orario completo con la decisione
out = run(BASE)
assert out['esito_v93']['codice'] == 'COMPLETO', out['esito_v93']
row = next(r for r in out['turni']['SAB'] if r['nome'] == DIR)
assert (row['e1'], row['u1'], row.get('e2') or '') == ('14:00', '20:00', ''), row
assert {'da': '17:00', 'a': '19:00', 'gruppo': 'CASSA', 'forzata': True} in row['reparti_assegnati'], row
v1 = next(r for r in out['turni']['SAB'] if r['nome'] == V1)
assert (v1['e1'], v1['u1']) == ('14:00', '17:00'), v1
print('PASS motore: COMPLETO; direttore SAB 14:00-20:00 (6 h) con cassa 17:00-19:00; turno bloccato 14:00-17:00 invariato')

# 3) preferenza di riposo: entra nell'obiettivo (v96: un termine nel fabbisogno e uno nel livello equita', D-145),
#    e' riportata nel risultato con «rispettata» calcolata sull'orario, non diventa mai un vincolo.
#    NB: in questo scenario non viene rispettata (altri criteri dello stesso livello prevalgono): il test non lo pretende.
orig = E._v91_lex_solve; seen = []
def spy(model, tiers, cfg, t, first_cap_s=None, **kw):
    seen.append([len(x[1]) for x in tiers]); return orig(model, tiers, cfg, t, first_cap_s, **kw)
E._v91_lex_solve = spy
worked = lambda o, n, g: any(r['nome'] == n and r.get('e1') and not (r.get('causale') or '').strip() for r in o['turni'].get(g) or [])
cand = next(n for n in ('P00005', 'P00006', 'P00001', 'P00002') if worked(out, n, 'LUN'))
seen.clear(); run(BASE, 6); n0 = sum(seen[0])
d3 = copy.deepcopy(BASE); d3['riposi_preferiti_v94'] = [{'nome': cand, 'giorno': 'LUN'}]
seen.clear(); o3 = run(d3); n1 = sum(seen[0])
E._v91_lex_solve = orig
assert n1 == n0 + 2, (n0, n1)  # v96 (D-145): livello fabbisogno + livello equita'
rp = o3.get('riposi_preferiti_v94') or []
assert rp and rp[0]['nome'] == cand and rp[0]['giorno'] == 'LUN', rp
assert rp[0]['rispettata'] is (not worked(o3, cand, 'LUN')), (rp, worked(o3, cand, 'LUN'))
assert o3['esito_v93']['codice'] == 'COMPLETO', o3['esito_v93']
assert not any(r.get('riposo_esplicito') for r in (d3['turni_manual_locked'].get('LUN') or [])), 'la preferenza non diventa un vincolo'
print(f"PASS preferenza: {cand} LUN entra nell'obiettivo (fabbisogno + equita', D-145), riportata con rispettata={rp[0]['rispettata']}, nessun vincolo")
# il riposo CONFERMATO e' vincolante: riga bloccata con riposo_esplicito
d4 = copy.deepcopy(BASE); d4['turni_manual_locked'].setdefault('LUN', []).append({'nome': cand, 'e1': '', 'u1': '', 'tipo': 'riposo', 'riposo_esplicito': True, 'solver_mode': 'locked', 'causale': ''})
o4 = run(d4)
assert o4['esito_v93']['codice'] == 'COMPLETO' and not worked(o4, cand, 'LUN'), o4['esito_v93']
print(f'PASS riposo confermato («R»): {cand} non lavora LUN nell\'orario completo')
