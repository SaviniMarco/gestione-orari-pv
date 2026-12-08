"""Fase 10 (D-49..D-53) — esito del calcolo, turni inseriti a mano, riposo deciso, storico. Solo dati SINTETICI.

1. Turno manuale non conforme (spezzato da 6 h): esito IMPOSSIBILE con persona, giorno, fascia e regola; nessuna griglia
   presentata come soluzione (modo IMPOSSIBILE, non importabile, nessun turno calcolato).
2. Classificazione: risultato senza turni -> NESSUNA_PROPOSTA (tempo) / IMPOSSIBILE (dimostrato) / ERRORE_TECNICO;
   un orario con turni e mancanze -> PARZIALE con persone, ore e scoperture contate.
3. Calcolo reale a tempo breve sulla settimana sintetica dell'audit che usciva vuota: mai «parziale» con zero turni.
4. Riposo deciso dal direttore («R», riga senza orario bloccata con riposo_esplicito): rispettato.
5. Spezzato manuale contato una volta: con «max spezzati a settimana» = 1 (obbligatorio) il motore non ne aggiunge altri.
6. Storico: solo settimane precedenti dello stesso anno di riferimento; definizione di chiusura uguale al programma.
"""
import copy, json, pathlib, sys, time
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'audit_equita'))
import settimana as S  # noqa: E402
from comune import E, solve, counts, DAYS  # noqa: E402
import esiti  # noqa: E402


def generated_people(out):
    return {r['nome'] for d in DAYS for r in (out.get('turni') or {}).get(d) or []
            if r.get('e1') and not r.get('manual_source') and not (r.get('causale') or '').strip()}


# 1. turno manuale non conforme
d = S.base(); S.manual(d, 'MAR', S.SPLIT_BAD)
t0 = time.time(); out = solve(d, 15)
es = out['esito_v93']
assert es['codice'] == 'IMPOSSIBILE' and es['importabile'] is False, es
assert out['solver_solution_mode'] == 'IMPOSSIBILE' and not out['solver_solution_mode'].startswith('A_CON'), out['solver_solution_mode']
c = [x for x in es['conflitti_turni_manuali'] if x['persona'] == 'MARIO SINTETICO' and x['giorno'] == 'MAR']
assert c and '09:00-12:00 / 14:00-17:00' in c[0]['fascia'] and c[0]['regola'], es['conflitti_turni_manuali']
assert not generated_people(out), 'nessun turno calcolato'
print(f"PASS turno manuale non conforme -> IMPOSSIBILE in {time.time()-t0:.1f} s: {c[0]['persona']} | {c[0]['giorno']} | {c[0]['fascia']} | {c[0]['regola']}")

# 2. classificazione su risultati costruiti
def fake(turni=None, status='PARTIAL', mode='A_CON_MANCANZE_EMERGENZA', con_mancanze='UNKNOWN', strict='UNKNOWN'):
    return {'solver_status': status, 'solver_solution_mode': mode, 'strict_solver_status': strict, 'a_con_mancanze': True,
            'turni': turni or {g: [] for g in DAYS}, 'warnings': ['SOLUZIONE_A_EMERGENZA: x'],
            'diagnostics': {'v93_tentativi': {'completo': strict, 'con_mancanze': con_mancanze}}}
o = E._v93_esito({}, fake(), True)['esito_v93']
assert o['codice'] == 'NESSUNA_PROPOSTA' and not o['importabile'] and not o['completo_impossibile_dimostrato'], o
assert 'Non e\' dimostrato che manchino' in o['messaggio']
o = E._v93_esito({}, fake(con_mancanze='INFEASIBLE', strict='INFEASIBLE'), True)['esito_v93']
assert o['codice'] == 'IMPOSSIBILE' and not o['importabile'], o
o = E._v93_esito({}, fake(status='RUNTIME_ERROR'), True)['esito_v93']
assert o['codice'] == 'ERRORE_TECNICO', o
rows = {g: [] for g in DAYS}; rows['LUN'] = [{'nome': 'X', 'e1': '09:00', 'u1': '15:00'}, {'nome': 'Y', 'e1': '15:00', 'u1': '21:00'}]
r = E._v93_esito({}, fake(rows, mode='A_CON_MANCANZE', con_mancanze='FEASIBLE'), True)
assert r['esito_v93']['codice'] == 'PARZIALE' and r['esito_v93']['importabile'] and r['esito_v93']['persone_con_turno'] == 2
assert r['esito_v93']['ore_assegnate'] == 12.0 and 'NON e\' dimostrato' in r['esito_v93']['messaggio'], r['esito_v93']
r = E._v93_esito({}, fake(rows, mode='A_CON_MANCANZE', con_mancanze='FEASIBLE', strict='INFEASIBLE'), True)
assert r['esito_v93']['completo_impossibile_dimostrato'] and 'dimostrato impossibile' in r['esito_v93']['messaggio']
r = E._v93_esito({}, fake(rows, mode='A_CON_MANCANZE', con_mancanze='OPTIMAL', strict='INPUT_ERROR'), True)['esito_v93']
assert r['codice'] == 'PARZIALE' and r['importabile'] and r['completo_impossibile_dimostrato'], r  # regressione Z403 (test_multinegozio832)
r = E._v93_esito({}, fake({**{g: [] for g in DAYS}, 'LUN': [{'nome': 'X', 'e1': '09:00', 'u1': '13:00', 'manual_source': 'locked'}]},
                          mode='A_CON_MANCANZE', con_mancanze='OPTIMAL', strict='INPUT_ERROR'), True)['esito_v93']
assert r['codice'] == 'PARZIALE' and r['persone_con_turno_calcolato'] == 0, r  # solo turni fissati, ricerca conclusa (test_solver79)
r = E._v93_esito({}, fake({**{g: [] for g in DAYS}, 'LUN': [{'nome': 'X', 'e1': '09:00', 'u1': '13:00', 'manual_source': 'locked'}]}), True)['esito_v93']
assert r['codice'] == 'NESSUNA_PROPOSTA', r  # griglia d'emergenza con i soli turni fissati, senza ricerca conclusa
print('PASS classificazione: vuoto -> NESSUNA_PROPOSTA (non prova carenza) / IMPOSSIBILE / ERRORE_TECNICO; con turni -> PARZIALE con persone e ore')

# 3. calcolo reale a tempo breve, settimana sintetica dell'audit che usciva vuota (org10, 2027-01-04)
wk = esiti.week_input('org10', 0)
for T in (8, 20):
    t0 = time.time(); o = solve(wk, T); m = esiti.measure(o); es = o['esito_v93']
    assert es['codice'] in ('COMPLETO', 'PARZIALE', 'NESSUNA_PROPOSTA'), es['codice']
    assert (es['codice'] in ('COMPLETO', 'PARZIALE')) == (m['persone_con_turno'] > 0), (es['codice'], m)
    assert not str(o['solver_solution_mode']).endswith('EMERGENZA'), o['solver_solution_mode']
    print(f"PASS org10 2027-01-04 a {T} s: esito {es['codice']}, {m['persone_con_turno']} persone con turno, {m['ore_assegnate']} h, "
          f"fasce sotto minimo {m['fasce_sotto_minimo']}, prima soluzione completa {m['primo_completo_s']} s, totale {time.time()-t0:.1f} s")

# 4. riposo deciso («R»), come lo esporta il programma (riga senza orario, riposo_esplicito, bloccata)
d = S.base(); S.manual(d, 'MER', {'tipo': 'riposo', 'riposo_esplicito': True, 'solver_mode': 'locked'})
o = solve(d, 20, seed=1)
assert o['esito_v93']['importabile'], o['esito_v93']
mer = [r for r in o['turni']['MER'] if r['nome'] == 'MARIO SINTETICO' and r.get('e1')]
assert not mer, mer
print(f"PASS riposo deciso: MARIO non lavora MER ({o['esito_v93']['codice']})")

# 5. spezzato manuale nel tetto settimanale (obbligatorio = 1)
d = S.base(); S.manual(d, 'LUN', S.SPLIT)
rules = d['config'].setdefault('rules_v61', {}); rules.setdefault('limiti', {})['max_spezzati_sett'] = 1
rules.setdefault('vincoli', {})['max_spezzati_sett'] = 'hard'
o = solve(d, 20, seed=1); cnt = counts(d, o)['MARIO SINTETICO']
mc = (o.get('ottimizzazione_v91') or {}).get('turni_fissati_conteggi_v93', {}).get('MARIO SINTETICO', {})
assert mc.get('spezzati') == 1 and mc.get('aperture') == 1 and mc.get('giorni') == ['LUN'], mc
assert o['esito_v93']['importabile'] and cnt['spezzato'] == 1, (o['esito_v93']['codice'], cnt)
print(f"PASS spezzato manuale contato una volta: tetto 1 -> MARIO {cnt['spezzato']} spezzato in settimana (quello manuale)")

# 6. storico e definizioni
assert E._v93_reference_year('2025-12-29') == 2026 and E._v93_reference_year('2026-12-28') == 2026
assert E._v93_history_week_ok('2027-01-04', '2027-01-11') and not E._v93_history_week_ok('2027-01-11', '2027-01-11')
assert not E._v93_history_week_ok('2027-01-18', '2027-01-11'), 'settimana futura'
assert not E._v93_history_week_ok('2026-12-21', '2027-01-04'), 'anno precedente'
ds = list(range(9 * 60, 21 * 60, 15))
assert E._v93_close_slot(ds, 15) == 21 * 60 - 30
f = E._v93_shift_flags([(540, 780), (900, 1245)], 540, 1260, 120)
assert f == {'apertura': True, 'chiusura': True, 'spezzato': True}, f
print('PASS storico: solo settimane precedenti dello stesso anno di riferimento; chiusura = fine >= chiusura - 15\' come il programma')
