"""Diagnosi «perche' e dove correggere» (dati SINTETICI).

Eseguito dalla cartella desktop: python tests/test_diagnosi91.py
1) orario completo -> nessun problema;
2) errore inserito a mano (turno in un giorno di assenza) -> problema con persona/giorno, perche' e pagina da correggere;
3) cassa insufficiente -> primo problema = motivo del motore su CASSA, da correggere in «Abilitato alla cassa»;
4) turni bloccati incoerenti -> motivo sulla persona, da correggere nei turni bloccati di «Pianificazione turni»;
5) tempo del primo orario completo registrato (assente se impossibile);
6) ogni problema ha sempre i quattro campi compilati e il file markdown li riporta.
"""
import copy, importlib.util, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)


def run(data, t):
    d = copy.deepcopy(data); d['config'].update(tempo_max_a_s=t, n_workers=2)
    return e.run_scheduler(d, allow_overtime=False, solution_label='A')


def check_fields(probs, caso):
    for i, pr in enumerate(probs, 1):
        for k in ('tipo', 'dove', 'perche', 'dove_correggere'):
            assert str(pr.get(k) or '').strip(), f'{caso}: problema {i} senza «{k}": {pr}'
    md = ver.problemi_markdown(probs, caso)
    assert all(str(pr['dove_correggere']).replace('|', '/') in md for pr in probs), f'{caso}: il file .md non riporta tutte le correzioni'


# 1) orario completo
data = gen.build(10)
out = run(data, 40)
assert out['solver_solution_mode'] == 'A_COMPLETA', f"atteso A_COMPLETA su org10 in 40 s, trovato {out['solver_solution_mode']}"
probs = ver.diagnosi(data, out)
assert probs == [], f'orario completo: attesi 0 problemi, trovati {len(probs)}: {probs[:3]}'
assert 'Nessun problema' in ver.problemi_markdown(probs)
pc = out['diagnostics']['primo_orario_completo_v91']
assert pc['secondi'] is not None and 0 < pc['secondi'] <= pc['tempo_totale_s'] + 0.1, f'tempo del primo orario completo non valido: {pc}'
assert pc['tempo_impostato_s'] == 40 and 'prima_soluzione_t' not in out.get('ottimizzazione_v91', {}), pc
print(f"PASS orario completo: nessun problema segnalato; {ver.primo_completo_testo(out)}")

# 2) errore inserito: la stessa persona risulta indisponibile in un giorno in cui l'orario la fa lavorare
day, row = next((g, r) for g in e.DAYS for r in out['turni'].get(g, []) if r.get('nome') and r.get('e1') and not r.get('causale'))
bad = copy.deepcopy(data)
emp = next(x for x in bad['dipendenti'] if x['nome'] == row['nome'])
emp.setdefault('indisponibile_settimana', []).append(day)
probs = ver.diagnosi(bad, out)
hit = [pr for pr in probs if pr['tipo'] == 'Regola violata: LAVORO_IN_ASSENZA']
assert hit, f"atteso LAVORO_IN_ASSENZA per {row['nome']} {day}, trovati: {[pr['tipo'] for pr in probs]}"
assert row['nome'] in hit[0]['dove'] and day in hit[0]['dove'], hit[0]
assert 'Pianificazione turni' in hit[0]['dove_correggere'] and 'Ferie e calendario' in hit[0]['dove_correggere'], hit[0]
check_fields(probs, 'errore inserito')
print(f"PASS errore inserito: «{hit[0]['dove']}» -> perche': {hit[0]['perche']} -> dove correggere: {hit[0]['dove_correggere']}")

# 3) cassa insufficiente
data = gen.build(7, 'cassa_insufficiente')
out = run(data, 20)
probs = ver.diagnosi(data, out)
assert probs, 'cassa insufficiente: attesi problemi, trovata lista vuota'
first = probs[0]
assert first['tipo'] == 'Orario completo non trovato' and 'CASSA' in first['perche'].upper(), f'primo problema inatteso: {first}'
assert 'Abilitato alla cassa' in first['dove_correggere'], first
assert any(pr['tipo'] == 'Minimo reparto CASSA scoperto' for pr in probs), [pr['tipo'] for pr in probs]
check_fields(probs, 'cassa insufficiente')
pc = out['diagnostics']['primo_orario_completo_v91']
assert pc['secondi'] is None and 'NON trovato' in ver.primo_completo_testo(out), f'orario completo impossibile ma tempo registrato: {pc}'
print(f"PASS cassa insufficiente: {len(probs)} problemi; primo: {first['perche'][:90]}... -> {first['dove_correggere']}")

# 4) turni bloccati incoerenti
data = gen.build(10, 'blocco_incoerente')
out = run(data, 20)
probs = ver.diagnosi(data, out)
assert probs and probs[0]['tipo'] == 'Orario completo non trovato', [pr['tipo'] for pr in probs[:3]]
assert 'Pianificazione turni' in probs[0]['dove_correggere'] and 'bloccati' in probs[0]['dove_correggere'], probs[0]
check_fields(probs, 'blocco incoerente')
print(f"PASS turni bloccati incoerenti: primo problema «{probs[0]['perche'][:80]}...» -> {probs[0]['dove_correggere']}")
