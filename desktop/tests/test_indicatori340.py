"""P2-6 (D-340): indicatori distinti al posto del punteggio unico. Dati SINTETICI.
Uso (cartella desktop): python tests/test_indicatori340.py
1) il motore restituisce indicatori_v100.indicatori: 10 voci distinte, ognuna con valore o «non disponibile» + nota;
2) un indicatore non calcolabile non vale mai 100 (preferenze assenti -> non disponibile);
3) il verificatore (cella 3) calcola persone_senza_violazioni_obbligatorie_pct.
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import settimana  # noqa: E402
from comune import E  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


d = settimana.base()
d['config'].update(tempo_max_a_s=int(20 * SCALE), n_workers=4)
d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
for e in d['dipendenti']:
    e.pop('riposi_preferiti', None)
out = E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')
ind = out.get('indicatori_v100') or {}
L = ind.get('indicatori') or []
ok(ind.get('versione_indicatori') == 'v97' and 'errore_v97' not in ind, 'indicatori v97 calcolati senza errori')
keys = [x['k'] for x in L]
ok(keys == ['vincoli', 'presidio', 'commerciale', 'money_time', 'reparti', 'ore', 'equita_settimana', 'equita_anno', 'preferenze', 'continuita'], '10 indicatori distinti, in ordine: ' + ','.join(keys))
ok(all(x['disponibile'] == (x['valore'] is not None) for x in L), 'disponibile coerente con il valore')
ok(all(x['valore'] is None or 0 <= x['valore'] <= 100 for x in L), 'valori in percentuale')
pref = next(x for x in L if x['k'] == 'preferenze')
ok(pref['valore'] is None and pref['nota'], 'preferenze assenti: non disponibile con spiegazione (non 100%)')
ok(not any(x['k'] in ('score', 'punteggio') for x in L), 'nessun voto complessivo tra gli indicatori')
ok(set(ind.get('equita_settimana_tipi') or []) >= {'mattine', 'pomeriggi', 'intermedi', 'spezzati', 'aperture', 'chiusure'}, 'P2-4: equità della settimana su categoria principale (mattine, pomeriggi, continuati intermedi, spezzati) e attributi (aperture, chiusure)')
ok(all(x['scarto'] > 1 and x['piu'] and x['meno'] for x in ind.get('equita_settimana_dettaglio') or []), 'P2-4: dettaglio di chi ne fa di più e di meno quando lo scarto supera 1')
m = ver.evaluate(d, out)
ok(isinstance(m.get('persone_senza_violazioni_obbligatorie_pct'), (int, float)), 'verificatore: persone senza violazioni = %s%%' % m.get('persone_senza_violazioni_obbligatorie_pct'))
ok(m['persone_con_violazioni'] <= len(d['dipendenti']), 'verificatore: persone con violazioni contate per nome')
print('OK test_indicatori340')
