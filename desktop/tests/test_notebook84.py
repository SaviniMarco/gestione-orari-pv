"""Execute actual notebook Python locally; only upload/download are simulated."""
import json, os, runpy, sys, tempfile, types, zipfile
from pathlib import Path
from unittest.mock import patch
root=Path(__file__).resolve().parents[1]
nb=json.loads((root/'solver/1_APRI_QUESTO_SU_COLAB.ipynb').read_text())
payload=json.loads((root/'tests/fixtures/base_3_sintetico.json').read_text())
payload['solver_input_id']='solver-smoke84'
payload['solver_engine_expected']='v80_COPERTURA_REPARTI'
payload['config'].update(freeze_mode='nessuno',tempo_max_a_s=10,tempo_max_b_s=10,straordinario_b_attivo=True,straordinario_b_max_h=2)
payload['config'].pop('tempo_probe_a_v72_s',None)
fake=types.ModuleType('google.colab')
downloads=[]
fake.files=types.SimpleNamespace(upload=lambda:{'input.json':Path('input.json').read_bytes()},download=lambda name:downloads.append(name))
cells=[c for c in nb['cells'] if c['cell_type']=='code'][1:]
old=Path.cwd()
with tempfile.TemporaryDirectory(prefix='gopv84-test-') as tmp:
 try:
  os.chdir(tmp)
  script=Path('cells.py')
  source='\n\n'.join(''.join(c['source']) for c in cells)
  with patch.dict(sys.modules,{'google.colab':fake}):
   for enable,expected in [(False,{'A'}),(True,{'A','B'})]:
    downloads.clear()
    script.write_text(source.replace('GENERA_B = False',f'GENERA_B = {enable}'),encoding='utf-8')
    Path('input.json').write_text(json.dumps(payload),encoding='utf-8')
    runpy.run_path(str(script),run_name='gopv_notebook')
    assert len(downloads)==1,downloads
    with zipfile.ZipFile(downloads[0]) as z:
     result=json.loads(z.read('pianificazione_unificata.json'))
     assert result['solver_input_id']==payload['solver_input_id']
     assert set(result['soluzioni'])==expected
     assert z.read('solver_report.pdf').startswith(b'%PDF')
     assert all(x['solver_status'] in ('OPTIMAL','FEASIBLE') for x in result['soluzioni'].values())
     assert all(x['solver_engine_version']==payload['solver_engine_expected'] for x in result['soluzioni'].values())
    print('PASS notebook ZIP unico, '+'/'.join(sorted(expected)))
   bad=dict(payload);bad.pop('solver_engine_expected');Path('input.json').write_text(json.dumps(bad),encoding='utf-8')
   try:runpy.run_path(str(script),run_name='gopv_notebook')
   except ValueError as err:assert 'Versione' in str(err)
   else:raise AssertionError('Versione assente accettata')
   fake.files.upload=lambda:{'a.json':b'{}','b.json':b'{}'}
   try:runpy.run_path(str(script),run_name='gopv_notebook')
   except ValueError as err:assert 'un solo JSON' in str(err)
   else:raise AssertionError('Upload ambiguo accettato')
   print('PASS notebook rifiuta versione assente e upload multiplo')
 finally:os.chdir(old)
