"""RS-16 (revisione straordinaria 17/12, confronto con StaffScheduler): le due fonti di turni da conservare hanno
ciascuna la SUA regola. Turni preferiti a mano (fonte 'manuale') con «turni preferiti» SPENTA e «stabilita' dopo la
pubblicazione» OBBLIGATORIA: prima diventavano obbligatori (qui impossibili: 56 h su un contratto da meno), ora no.
Controprova: senza fonte (file di versioni precedenti) il comportamento resta quello di prima; fonte 'manuale' con la
sua regola obbligatoria resta obbligatoria. Dati SINTETICI (bench/genera_scenari). Dalla cartella desktop."""
import copy, importlib.util, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
import genera_scenari as gen  # noqa: E402
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
base = gen.build(10)
who = next(x for x in base['dipendenti'] if not x.get('fisso') and float(x.get('fte') or 0) <= 32)
days = [d for d in e.DAYS if not base['config']['chiuso_gg'].get(d)]


def case(fonte, manual_mode, stab_mode, t=40):
    d = copy.deepcopy(base)
    d['config'].update(tempo_max_a_s=t, n_workers=2)
    v = d['config']['rules_v61']['vincoli']; v['turni_manual_preferred'] = manual_mode; v['stabilita_post_pubblicazione'] = stab_mode
    row = {'nome': who['nome'], 'e1': '10:00', 'u1': '18:00', 'solver_mode': 'preferred'}
    if fonte:
        row['fonte_stabilita'] = fonte
    d['turni_manual_preferred'] = {g: [dict(row)] for g in days}
    out = e.run_scheduler(d, allow_overtime=False, solution_label='A')
    worked = sum(1 for g in e.DAYS for r in (out.get('turni') or {}).get(g, []) if r.get('nome') == who['nome'] and r.get('e1'))
    reg = (out.get('ottimizzazione_v91') or {}).get('regole_applicate') or {}
    return out.get('solver_solution_mode'), worked, reg


mode_new, worked_new, reg = case('manuale', 'off', 'hard')
assert reg.get('preferiti_per_fonte') == {'pubblicata': 'hard', 'manuale': 'off'}, reg
assert mode_new == 'A_COMPLETA', f'fonte manuale spenta: atteso orario completo, trovato {mode_new}'
assert worked_new <= int(who.get('giorni_lav_contratto') or 5), worked_new
print(f'PASS preferiti a mano con regola spenta non diventano obbligatori ({mode_new}, {worked_new} giorni di {who["nome"]})')
mode_old, worked_old, _ = case('', 'off', 'hard')
assert mode_old != 'A_COMPLETA', f'controprova (file senza fonte = comportamento storico): atteso conflitto, trovato {mode_old}'
print(f'PASS controprova: righe senza fonte come prima (modalita unica obbligatoria -> {mode_old})')
mode_h, _, _ = case('manuale', 'hard', 'off')
assert mode_h != 'A_COMPLETA', f'fonte manuale obbligatoria: atteso conflitto, trovato {mode_h}'
print(f'PASS fonte manuale con la sua regola obbligatoria resta obbligatoria ({mode_h})')
