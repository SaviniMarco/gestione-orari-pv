"""T-51 — prova pilota v91.1: confronto con l'orario manuale (dati SINTETICI).

Eseguito dalla cartella desktop: python tests/test_pilota91.py
1) la cella «verificatore e confronto» del notebook e' identica a solver/pilota/verifica_orario_v91.py;
2) l'input «da zero» toglie i turni scritti a mano e i preferiti, conserva assenze, causali e lucchetti espliciti;
3) il notebook con CONFRONTO_PILOTA = True produce lo ZIP «PILOTA_NON_IMPORTARE_...» con il confronto
   (fasce/reparti, Money Time, ore extra, spezzati, cambi reparto, correzioni) e SENZA file importabili;
4) i numeri del manuale nel confronto coincidono con il verificatore indipendente sullo stesso input.
"""
import copy, importlib.util, json, os, pathlib, runpy, sys, tempfile, types, zipfile
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests' / 'bench'))
sys.path.insert(0, str(ROOT / 'solver' / 'pilota'))
import genera_scenari as gen  # noqa: E402
import verifica_orario_v91 as ver  # noqa: E402

nb = json.loads((ROOT / 'solver' / '1_APRI_QUESTO_SU_COLAB.ipynb').read_text())
assert ''.join(nb['cells'][3]['source']) == (ROOT / 'solver' / 'pilota' / 'verifica_orario_v91.py').read_text()
assert 'v91.1_PILOTA' in ''.join(nb['cells'][2]['source'])
print('PASS notebook: cella del verificatore identica al file, build v91.1_PILOTA nel motore')

# Settimana «manuale» sintetica: un orario qualunque scritto nei turni esistenti, bloccato in automatico come fa il
# programma all'esportazione, piu' una ferie (causale) e un turno con lucchetto esplicito.
p = next((ROOT / 'solver').glob('*.py'))
sp = importlib.util.spec_from_file_location('e', p); e = importlib.util.module_from_spec(sp); sp.loader.exec_module(e)
data = gen.build(10)
data['config'].update(tempo_max_a_s=40, n_workers=2)
draft = e.run_scheduler(copy.deepcopy(data))
manual = {g: [dict(r, solver_mode='auto') for r in rows if r.get('nome') and (r.get('e1') or r.get('causale'))]
          for g, rows in (draft.get('turni') or {}).items()}
first = manual['LUN'][0]
first['solver_mode'] = 'locked'
data['turni_esistenti'] = copy.deepcopy(manual)
data['turni_manual_locked'] = copy.deepcopy(manual)
data['turni_manual_preferred'] = {'MAR': copy.deepcopy(manual['MAR'][:1])}
data['turni_esistenti'].setdefault('DOM', []).append({'nome': 'X FERIE', 'causale': 'FERIE', 'solver_mode': 'auto'})

z, removed = ver.input_da_zero(data)
assert z['turni_manual_preferred'] == {}
assert z['turni_manual_locked'] == {'LUN': [first]}, z['turni_manual_locked']
assert z['turni_esistenti']['LUN'] == [first] and {'nome': 'X FERIE', 'causale': 'FERIE', 'solver_mode': 'auto'} in z['turni_esistenti']['DOM']
assert removed == sum(len(v) for v in manual.values()) - 1
print(f'PASS input da zero: {removed} turni manuali tolti; restano lucchetto esplicito e causale')

# Notebook reale (solo upload/download simulati) in modalita' pilota.
data['solver_input_id'] = 'solver-pilota91'
data['solver_engine_expected'] = 'v80_COPERTURA_REPARTI'
data['config'].update(freeze_mode='nessuno', tempo_max_a_s=40)
fake = types.ModuleType('google.colab'); downloads = []
fake.files = types.SimpleNamespace(upload=lambda: {'input.json': pathlib.Path('input.json').read_bytes()},
                                   download=lambda name: downloads.append(name))
source = '\n\n'.join([''.join(c['source']) for c in nb['cells'] if c['cell_type'] == 'code'][1:])
assert source.count('CONFRONTO_PILOTA = False') == 1
old = pathlib.Path.cwd()
with tempfile.TemporaryDirectory(prefix='gopv-pilota-') as tmp:
    try:
        os.chdir(tmp)
        pathlib.Path('cells.py').write_text(source.replace('CONFRONTO_PILOTA = False', 'CONFRONTO_PILOTA = True'), encoding='utf-8')
        pathlib.Path('input.json').write_text(json.dumps(data), encoding='utf-8')
        with patch.dict(sys.modules, {'google.colab': fake}):
            runpy.run_path('cells.py', run_name='gopv_notebook')
        assert len(downloads) == 1 and pathlib.Path(downloads[0]).name.startswith('PILOTA_NON_IMPORTARE_'), downloads
        with zipfile.ZipFile(downloads[0]) as zf:
            names = set(zf.namelist())
            assert not names & {'turni_output.json', 'turni_output_B.json', 'pianificazione_unificata.json'}, names
            assert {'confronto_pilota.md', 'confronto_pilota.json', 'confronto_fasce.csv', 'confronto_persone.csv',
                    'pilota_orario_v91_NON_IMPORTARE.json', 'problemi_e_correzioni.md', 'problemi_e_correzioni.json'} <= names, names
            pil = json.loads(zf.read('pilota_orario_v91_NON_IMPORTARE.json'))
            # il programma importa solo JSON con «turni» o «soluzioni» (validateSolverJson): questo non lo e'
            assert 'turni' not in pil and 'soluzioni' not in pil and pil['turni_pilota']
            conf = json.loads(zf.read('confronto_pilota.json'))
            md = zf.read('confronto_pilota.md').decode('utf-8')
            fasce = zf.read('confronto_fasce.csv').decode('utf-8-sig').splitlines()
    finally:
        os.chdir(old)

assert conf['motore'] == 'v91.1_PILOTA' and md.startswith('# PROVA PILOTA: NON IMPORTARE')
assert ('Primo orario completo dopo' in md or 'Orario completo NON trovato' in md) and 'primo_orario_completo_s' in conf, 'tempo del primo orario completo assente nel confronto'
for voce in ('Minimo negozio', 'Money Time', 'Ore oltre contratto', 'Spezzati', 'Cambi reparto', 'Correzioni manuali'):
    assert voce in md, voce
hdr = fasce[0].split(';')
assert hdr[:7] == ['giorno', 'fascia', 'money_time', 'minimo', 'obiettivo', 'manuale', 'v91'], hdr
assert any(h.endswith(' minimo') for h in hdr[7:]) and len(fasce) > 100
# Stesso verificatore, stesso input da zero: i numeri del manuale sono riproducibili fuori dal notebook.
m_inp, _ = ver.input_da_zero(data)
man = ver.orario_manuale(data); man['diagnostics'] = {'employee_audit': {'employees': []}}
ref = ver.evaluate(m_inp, man)
for k in ('copertura_minima_pct', 'copertura_reparti_pct', 'copertura_money_time_pct', 'spezzati_conteggiati', 'cambi_reparto_nel_turno'):
    assert conf['sintesi']['manuale'][k] == ref[k], (k, conf['sintesi']['manuale'][k], ref[k])
print(f"PASS notebook pilota: ZIP non importabile; manuale minimo {ref['copertura_minima_pct']}% / Money Time "
      f"{ref['copertura_money_time_pct']}%, v91 minimo {conf['sintesi']['v91_A']['copertura_minima_pct']}% / Money Time "
      f"{conf['sintesi']['v91_A']['copertura_money_time_pct']}%, {len(conf['correzioni_v91'])} correzioni elencate")
