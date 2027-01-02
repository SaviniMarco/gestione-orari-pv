"""Consolidamento RC, Fase 2 (docs/MATRICE_REGOLE.md): il verificatore (cella 3 del notebook) non controllava il
limite spezzati settimanali obbligatorio, che programma e motore applicano; il limite giorni consecutivi senza
valore era 6 nel motore e nel verificatore contro 5 del programma. Dati SINTETICI (7 persone).
Eseguito dalla cartella desktop: python tests/test_rc_matrice.py"""
import copy, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench')); sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

inp = gen.build(7)
name = inp['dipendenti'][0]['nome']
days = ['LUN', 'MAR', 'MER', 'GIO', 'VEN']
out = {'turni': {d: ([{'nome': name, 'e1': '09:00', 'u1': '12:00', 'e2': '16:00', 'u2': '19:00'}] if d in days else []) for d in ver.DAYS}}


def viol(modes, lim):
    d = copy.deepcopy(inp)
    r = d['config'].setdefault('rules_v61', {})
    r['vincoli'] = {**(r.get('vincoli') or {}), **modes}
    r['limiti'] = {**(r.get('limiti') or {}), **lim}
    m = ver.evaluate(d, out)
    return {x['codice'] for x in m['violazioni_dettaglio'] if name in x['dettaglio']}


assert 'TROPPI_SPEZZATI' in viol({'max_spezzati_sett': 'hard'}, {'max_spezzati_sett': 3}), 'obbligatoria: 5 spezzati su massimo 3'
assert 'TROPPI_SPEZZATI' not in viol({'max_spezzati_sett': 'soft'}, {'max_spezzati_sett': 3}), 'preferibile: non e una violazione'
assert 'TROPPI_SPEZZATI' not in viol({'max_spezzati_sett': 'hard'}, {'max_spezzati_sett': 5}), 'entro il limite'
print('PASS verificatore: limite spezzati obbligatorio controllato come nel programma e nel motore')

six = {'turni': {d: ([{'nome': name, 'e1': '09:00', 'u1': '13:00'}] if d != 'DOM' else []) for d in ver.DAYS}}
d = copy.deepcopy(inp); r = d['config'].setdefault('rules_v61', {})
r['vincoli'] = {**(r.get('vincoli') or {}), 'max_giorni_consecutivi': 'hard'}
r['limiti'] = {k: v for k, v in (r.get('limiti') or {}).items() if k != 'max_giorni_consecutivi'}
codes = {x['codice'] for x in ver.evaluate(d, six)['violazioni_dettaglio'] if name in x['dettaglio']}
assert 'GIORNI_CONSECUTIVI' in codes, '6 giorni di fila, limite predefinito 5 (come il programma)'
print('PASS verificatore: limite giorni consecutivi predefinito 5 come nel programma')
