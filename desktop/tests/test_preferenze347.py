"""P2-8 (D-347): motivo delle preferenze di riposo non rispettate. Dati SINTETICI.
Uso (cartella desktop): python tests/test_preferenze347.py
I 4 dipendenti da 30 h chiedono tutti il lunedi' libero: con il minimo di 2 persone dalle 9 alle 20 i 2 tempi pieni
(8 h a testa) non bastano, quindi almeno una preferenza non puo' essere rispettata e il risultato dice perche'.
Tipi gia' distinti nel programma: riposo deciso («R», vincolo) / preferenza (questo test) / nessuna proposta automatica.
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
import settimana  # noqa: E402
from comune import E  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


d = settimana.base()
d['config'].update(tempo_max_a_s=int(30 * SCALE), n_workers=4)
d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
d['riposi_preferiti_v94'] = [{'nome': n, 'giorno': 'LUN'} for n in settimana.COMP]
out = E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')
pr = out.get('riposi_preferiti_v94') or []
ok(len(pr) == 4, f'4 preferenze valutate')
no = [x for x in pr if not x['rispettata']]
ok(no, f"almeno una preferenza non rispettata ({len(no)} su 4)")
MOT = {'turno_a_mano', 'chiavi', 'minimo_presidio', 'giorni_contratto', 'copertura_obiettivo'}
ok(all(x.get('motivo') in MOT and x.get('spiegazione') for x in no), 'ogni preferenza non rispettata ha motivo e spiegazione: '
   + ' | '.join(f"{x['motivo']}: {x['spiegazione']}" for x in no))
ok(all('motivo' not in x for x in pr if x['rispettata']), 'nessun motivo per quelle rispettate')
ind = next(x for x in out['indicatori_v100']['indicatori'] if x['k'] == 'preferenze')
ok(ind['valore'] is not None and ind['valore'] < 100 and ind['nota'], f"indicatore preferenze {ind['valore']}% con motivo nella nota")
ok(not any(n in ind['nota'] for n in settimana.COMP), 'la nota non contiene nomi (il risultato Colab usa pseudonimi)')
print('OK test_preferenze347')
