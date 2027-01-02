"""Copia nel notebook Colab il motore e il verificatore (celle 2 e 3), così notebook e file .py restano identici.
Uso (cartella desktop): python tools/sync_notebook.py   — da eseguire dopo ogni modifica del motore.
         python tools/sync_notebook.py --check   — solo controllo (CI): esce con errore se il notebook non e' allineato."""
import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parents[1] / 'solver'
nb_path = root / '1_APRI_QUESTO_SU_COLAB.ipynb'
nb = json.loads(nb_path.read_text(encoding='utf-8'))
code = [c for c in nb['cells'] if c['cell_type'] == 'code']
for cell, src in ((code[1], root / 'presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'), (code[2], root / 'pilota' / 'verifica_orario_v91.py')):
    text = src.read_text(encoding='utf-8')
    assert ''.join(cell['source'])[:40] == text[:40], 'cella inattesa per ' + src.name
    cell['source'] = text.splitlines(keepends=True)
new = json.dumps(nb, ensure_ascii=False, indent=1) + '\n'
if '--check' in sys.argv:
    if new != nb_path.read_text(encoding='utf-8'):
        sys.exit('Notebook Colab NON allineato al motore/verificatore: eseguire python tools/sync_notebook.py e committare')
    print('Notebook Colab allineato al motore e al verificatore')
    sys.exit(0)
nb_path.write_text(new, encoding='utf-8')
print('Notebook allineato al motore e al verificatore')
