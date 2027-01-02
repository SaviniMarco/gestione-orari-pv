"""Giorni non retribuiti «riposi compresi» (richiesta Marco 13/12): ore da pianificare nel MOTORE con un'assenza che
comprende un giorno chiuso. Dati SINTETICI. Il giorno chiuso si toglie una volta sola (la chiusura lo governa), come
nel controllo finale del programma (tests/test_nr_riposi.js). Prima: la chiusura era saltata perché c'era un'assenza e
l'assenza era saltata perché il giorno era chiuso → quel giorno non si toglieva per niente (32 h invece di 24).
Eseguito dalla cartella desktop: python tests/test_nr_riposi_motore.py"""
import importlib.util, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
DAYS = e.DAYS
def data(absent, policy='riposo_flag_scala_ore'):
    # come il file per Colab dopo la normalizzazione del motore (_v72_reason_map_raw: assenza → ASSENZA NON RETRIBUITA)
    return {'week_start': '2027-03-01', 'config': {'chiuso_gg': {'DOM': True}, 'chiusura_policy': policy},
            'dipendenti': [{'nome': 'A', 'fte': 40, 'giorni_lav_contratto': 5, 'fisso': False,
                            'indisponibile_settimana': list(absent),
                            'dettaglio_indisponibilita': [{'giorno': d, 'motivo': 'ASSENZA NON RETRIBUITA'} for d in absent]}]}
def eff(absent, policy='riposo_flag_scala_ore'):
    d = data(absent, policy)
    t = e._diag_employee_theoretical(d, d['dipendenti'][0])
    return t
base = eff([])
print('riferimento senza assenze:', base['effective_hours_target'] if 'effective_hours_target' in base else base)
def ok(c, m):
    if not c: raise AssertionError(m)
    print('PASS', m)
h = lambda absent: eff(absent)['effective_hours_target']
ok(h([]) == 32.0, 'senza assenze: 40 − 8 (domenica chiusa, ore scalate) = 32')
ok(h(['LUN', 'MAR', 'MER']) == 8.0, 'LUN–MER non retribuiti: 32 − 24 = 8 (come il controllo finale)')
v = h(['SAB', 'DOM'])
ok(v == 24.0, f'SAB–DOM con domenica chiusa: 40 − 8 (SAB) − 8 (DOM, una volta sola) = 24, trovato {v}')
ok(h(DAYS) == 0.0, 'settimana intera: 0')
print('OK test_nr_riposi_motore')
