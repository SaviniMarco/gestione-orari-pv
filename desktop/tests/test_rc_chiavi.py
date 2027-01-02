"""RC-01 (audit 12/12 su 97.0.0): chiavi di apertura/chiusura obbligatorie e NESSUNA persona abilitata.
Prima: controllo prima di Colab, motore (precheck e capacità) e verificatore saltavano il controllo se nessuno aveva
un flag chiavi; il controllo finale dichiarava valido l'orario. Ora: impossibilità certa ovunque; regola disattivata
o minimo 0 = nessun blocco. Dati SINTETICI (tests/bench/genera_scenari.py, 7 persone).
Eseguito dalla cartella desktop: python tests/test_rc_chiavi.py"""
import copy, importlib.util, json, pathlib, shutil, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench')); sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402
p = ROOT / 'solver' / 'presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
node = shutil.which('node'); TMP = pathlib.Path(tempfile.mkdtemp(prefix='gopv-rc01-'))


def feas(data):
    f = TMP / 'in.json'; f.write_text(json.dumps(data))
    r = subprocess.run([node, str(ROOT / 'tests' / 'bench' / 'fattibilita_programma.js'), str(f)], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def no_keys(d):
    for x in d['dipendenti']:
        x['chiavi_apertura'] = False; x['chiavi_chiusura'] = False
    return d


def run(d, t=8):
    d = copy.deepcopy(d); d['config'].update(tempo_max_a_s=t, n_workers=2)
    out = e.run_scheduler(d, allow_overtime=False, solution_label='A')
    dg = out.get('diagnostics') or {}
    cap = (dg.get('precheck_capacity') or (dg.get('preflight') or {}).get('capacity_precheck') or {}).get('key_precheck_deficits') or []
    return out, dg.get('tentativo_completo_v91') or {}, cap


base = gen.build(7)
d = no_keys(copy.deepcopy(base))
# 1) controllo prima di Colab
if node:
    probs = feas(d)
    txt = json.dumps(probs, ensure_ascii=False)
    assert 'Chiavi apertura impossibili' in txt and 'Chiavi chiusura impossibili' in txt and 'nessuno ha le chiavi' in txt, txt[:600]
    print('PASS controllo prima di Colab: «Chiavi apertura/chiusura impossibili — nessuno ha le chiavi»')
# 2) motore: tentativo completo impossibile per le chiavi + deficit di capacità
out, tent, cap = run(d)
assert tent.get('stato') in ('INFEASIBLE', 'INPUT_ERROR') and any(str(m).startswith('CHIAVI_APERTURA') for m in tent.get('motivi') or []), tent
print('PASS motore: orario completo dichiarato impossibile prima del calcolo (%s), motivi: %s …' % (tent.get('stato'), tent['motivi'][0]))
# 3) verificatore indipendente sull'orario prodotto
m = ver.evaluate(d, out)
assert m.get('chiavi_mancanti', 0) > 0, m.get('chiavi_mancanti')
print('PASS verificatore: %d chiavi mancanti' % m['chiavi_mancanti'])
# 4) regola disattivata o minimo 0: nessun blocco (né qui né nel motore)
for label, mod in (('regola disattivata', lambda x: x['config']['rules_v61']['vincoli'].update(chiavi_apertura='off', chiavi_chiusura='off')),
                   ('minimo 0', lambda x: (x.update(apertura_min_chiavi=0, chiusura_min_chiavi=0), x['config'].update(apertura_min_chiavi=0, chiusura_min_chiavi=0)))):
    x = copy.deepcopy(d); mod(x)
    if node:
        assert 'Chiavi' not in json.dumps(feas(x), ensure_ascii=False), label
    o2, t2, c2 = run(x)
    assert not any(str(mm).startswith('CHIAVI') for mm in t2.get('motivi') or []) and not c2, (label, t2, c2)
    assert ver.evaluate(x, o2).get('chiavi_mancanti', 0) == 0, label
    print('PASS %s: nessun blocco (controllo, motore, verificatore)' % label)
