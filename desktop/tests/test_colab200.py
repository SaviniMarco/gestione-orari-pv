"""T-200 · notebook: caricamento con trascinamento (_gopv_upload). Simula google.colab.output e IPython.display:
il file arriva a pezzi, viene scritto nella cartella di lavoro ed e' identico; se l'area non funziona si usa files.upload."""
import base64, json, os, sys, tempfile, types
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
nb = json.loads((ROOT / 'solver' / '1_APRI_QUESTO_SU_COLAB.ipynb').read_text(encoding='utf-8'))
src = next(''.join(c['source']) for c in nb['cells'] if c['cell_type'] == 'code' and '_gopv_upload' in ''.join(c['source']))
block = src[src.index('# --- T-200'):src.index('# --- fine T-200 ---')]
assert 'uploaded = _gopv_upload()' in src and 'files.upload()' not in src.replace(block, ''), 'il caricamento passa da _gopv_upload'
assert "NOTEBOOK_VERSION = 'NB-98.5'" in src
version_js = (ROOT / 'app' / 'version.js').read_text(encoding='utf-8')
assert "notebook:'NB-98.5'" in version_js, 'version.js allineato al notebook'
assert "f'risultato_{week}_{input_id[-12:]}.zip'" in src, 'nome dello ZIP con settimana e identificativo (contratto con il programma, D-204)'
print('PASS cella di caricamento: usa _gopv_upload, notebook NB-98.5 allineato a version.js')

content = json.dumps({'week_start': '2026-12-07', 'pad': 'è' * 700000}).encode('utf-8')
b64 = base64.b64encode(content).decode()
CH = 1048576
shown, calls, std = [], [], []


def run(eval_js, with_output=True):
    colab = types.ModuleType('google.colab')
    colab.files = types.SimpleNamespace(upload=lambda: std.append(1) or {'std.json': b'{}'})
    mods = {'google': types.ModuleType('google'), 'google.colab': colab,
            'IPython.display': types.SimpleNamespace(HTML=lambda h: h, display=lambda h: shown.append(h))}
    if with_output:
        colab.output = types.SimpleNamespace(eval_js=eval_js)
        mods['google.colab.output'] = colab.output
    g = {'files': colab.files, 'os': os}
    with patch.dict(sys.modules, mods):
        exec(block, g)
        return g['_gopv_upload']()


def ok_js(script, timeout_sec=0):
    calls.append(script)
    if script == 'window._gopvFile':
        return {'name': '..\\scheduler_input_2026-12-07.json', 'size': len(content), 'parts': -(-len(b64) // CH)}
    i = int(script[len('window._gopvPart('):-1])
    return b64[i * CH:(i + 1) * CH]


old = Path.cwd()
with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    try:
        res = run(ok_js)
        (got,) = res.values()
        assert got == content and len(calls) > 2, 'contenuto identico, letto in piu pezzi'
        assert list(res) == ['scheduler_input_2026-12-07.json'], 'nome senza percorso'
        assert Path(next(iter(res))).read_bytes() == content and Path(next(iter(res))).parent == Path('.'), 'scritto nella cartella di lavoro'
        assert shown and 'gopv-drop' in shown[0] and 'Documenti' in shown[0], 'area di trascinamento mostrata'
        assert not std
        print('PASS file trascinato: arriva a pezzi, identico, scritto nella cartella di lavoro')

        def short_js(script, timeout_sec=0):
            r = ok_js(script)
            return r if script == 'window._gopvFile' else r[:-4]
        assert run(short_js) == {'std.json': b'{}'} and std, 'file incompleto: si usa files.upload'
        std.clear()
        assert run(ok_js, with_output=False) == {'std.json': b'{}'} and std, 'senza google.colab.output: files.upload'
        print('PASS area non disponibile o file incompleto: caricamento standard di Colab')
    finally:
        os.chdir(old)
