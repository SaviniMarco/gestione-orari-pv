"""P0-2/P0-3 (D-310…D-312): turni inseriti a mano = decisione del direttore; pausa di 1 h = turno con pausa, non spezzato.

Uso (cartella desktop): python tests/test_manuali310.py — dati SINTETICI (negozio di tests/audit_equita/settimana.py).
Prima del motore v97 questi casi davano «IMPOSSIBILE» e nessun orario:
  1. pausa di 1 h con parti sotto le 3 h e totale fino a 6 h (10:00-12:30 / 13:30-17:00, 09-11 / 12-14);
  2. ore residue dopo i turni a mano inferiori al turno minimo (28 h a mano su 30 di contratto);
  3. turni a mano oltre il contratto (31 h su 30).
Resta bloccante solo il limite di legge: blocco continuo oltre 6 h senza pausa.
Verifica anche che i turni a mano restino identici e che Colab non aggiunga turni sotto il minimo per il residuo.
"""
import copy, os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'audit_equita'))
import settimana  # noqa: E402
from comune import E  # noqa: E402

SCALE = float(os.environ.get('GOPV_TEST_TIME_SCALE', '1') or 1)
DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print('PASS', msg)


def tm(s):
    return int(s[:2]) * 60 + int(s[3:5]) if s else None


def segs(r):
    out = []
    for a, b in (('e1', 'u1'), ('e2', 'u2')):
        x, y = tm(r.get(a) or ''), tm(r.get(b) or '')
        if x is not None and y is not None and y > x:
            out.append((x, y))
    return sorted(out)


def add(d, nome, day, row, gruppo):
    r = {'nome': nome, 'e1': '', 'u1': '', 'e2': '', 'u2': '', 'tipo': 'turno', 'turno': '', 'causale': '', 'gruppo': gruppo,
         'reparti_assegnati': [], 'nota_reparto': '', 'solver_mode': 'locked', 'generated_by_solver': False, **row}
    d['turni_esistenti'].setdefault(day, []).append(r)
    d['turni_manual_locked'].setdefault(day, []).append(dict(r))


def run(manual):
    d = settimana.base()
    emp = d['dipendenti'][0]
    for day, row in manual.items():
        add(d, emp['nome'], day, row, emp['gruppo_presidio'])
    d['config'].update(tempo_max_a_s=int(15 * SCALE), n_workers=4)
    d['config'].setdefault('solver_strategy', {})['random_seed'] = 7
    return emp, E.run_scheduler(copy.deepcopy(d), allow_overtime=False, solution_label='A')


def mine(out, nome):
    return {g: [r for r in (out['turni'].get(g) or []) if r.get('nome') == nome and segs(r) and not str(r.get('causale') or '').strip()] for g in DAYS}


def usable(out, label):
    es = out.get('esito_v93') or {}
    ok(es.get('importabile') and not es.get('conflitti_turni_manuali'),
       f"{label}: orario calcolato e importabile ({es.get('codice')}, {out.get('solver_solution_mode')})")


# 1. Pausa di 1 h: non e' uno spezzato; parti sotto le 3 h preferibili, non obbligatorie.
P = {'LUN': {'e1': '10:00', 'u1': '12:30', 'e2': '13:30', 'u2': '17:00'}, 'MAR': {'e1': '09:00', 'u1': '11:00', 'e2': '12:00', 'u2': '14:00'}}
emp, out = run(P)
usable(out, 'turni a mano con pausa di 1 h')
rr = mine(out, emp['nome'])
for g, row in P.items():
    ok(len(rr[g]) == 1 and segs(rr[g][0]) == segs(row), f'{g}: turno con pausa mantenuto identico {segs(row)}')
ok(E._v97_tipo_turno(segs(P['LUN']), {}) == 'pausa' and E._v97_tipo_turno([(540, 660), (750, 900)], {}) == 'spezzato'
   and E._v97_tipo_turno([(540, 660), (840, 1200)], {}) == 'spezzato_lungo', 'classificazione unica: pausa <= 60\', spezzato, spezzato lungo >= 120\'')
ok(not E._pattern_break_ok(P['MAR'], 30, 180, 180, True, 60, True), 'con «parti obbligatorie» la stessa pausa di 1 h con parti da 2 h resta vietata')

# 2. Ore residue sotto il turno minimo: avviso, nessun turno corto aggiunto.
R = {g: {'e1': '09:00', 'u1': '13:00', 'e2': '14:00', 'u2': '17:00'} for g in ('LUN', 'MAR', 'MER', 'GIO')}
emp, out = run(R)
usable(out, 'residuo di 2 h dopo 28 h a mano (turno minimo 3 h)')
rr = mine(out, emp['nome'])
extra = [g for g in DAYS if g not in R and rr[g]]
ok(not extra, f'nessun turno aggiunto sotto il minimo per il residuo ({extra})')
ok(abs(sum(b - a for g in DAYS for r in rr[g] for a, b in segs(r)) / 60 - 28) < 0.01, 'ore della persona = 28 h dei turni a mano')

# 3. Turni a mano oltre il contratto: accettati.
O = {g: {'e1': '09:00', 'u1': '13:00', 'e2': '14:00', 'u2': '17:45'} for g in ('LUN', 'MAR', 'MER', 'GIO')}
emp, out = run(O)
usable(out, 'turni a mano oltre il contratto (31 h su 30)')

# 4. Limite di legge: piu' di 6 h di fila senza pausa resta bloccante e spiegato.
emp, out = run({'LUN': {'e1': '09:00', 'u1': '16:00'}})
es = out.get('esito_v93') or {}
ok(es.get('codice') == 'IMPOSSIBILE' and any(c.get('persona') == emp['nome'] and c.get('giorno') == 'LUN' for c in es.get('conflitti_turni_manuali') or []),
   'turno a mano 09:00-16:00 senza pausa: bloccato e indicato (limite di legge)')
