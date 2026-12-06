"""Tabella di confronto tra due serie di risultati del benchmark (Fase 8).

Uso: python confronta.py <cartella_base> <etichetta_base> <cartella_nuovo> <etichetta_nuovo> [> tabella.md]
"""
import json, pathlib, sys

COLS = [
    ('stato', 'Stato'), ('modalita', 'Modo'), ('tempo_prima_soluzione_s', '1ª sol. s'), ('tempo_totale_s', 'Totale s'),
    ('copertura_minima_pct', 'Minimi %'), ('copertura_reparti_pct', 'Reparti %'), ('copertura_fabbisogno_pct', 'Fabbisogno %'),
    ('copertura_money_time_pct', 'Money T. %'), ('dipendenti_ore_esatte_pct', 'Ore esatte %'), ('straordinari_h', 'Straord. h'),
    ('equita_weekend_dev_std', 'Equità WE (σ)'), ('spezzati_conteggiati', 'Spezzati'), ('cambi_reparto_nel_turno', 'Cambi rep.'),
    ('violazioni', 'Violazioni'), ('indice_qualita', 'Qualità'),
]


def load(folder, label):
    res = {}
    for f in sorted(pathlib.Path(folder).glob(f'{label}_*.json')):
        if f.name.endswith('_output.json'):
            continue
        m = json.loads(f.read_text())
        res[(m.get('scenario'), m.get('soluzione'))] = m
    return res


def fmt(v):
    if v is None:
        return '—'
    if isinstance(v, float):
        return f'{v:.2f}'.rstrip('0').rstrip('.')
    return str(v)


def main():
    bdir, blab, ndir, nlab = sys.argv[1:5]
    base, new = load(bdir, blab), load(ndir, nlab)
    keys = sorted(set(base) | set(new), key=lambda k: (k[0] or '', k[1] or ''))
    print('| Scenario | Sol. | Motore | ' + ' | '.join(c[1] for c in COLS) + ' |')
    print('|' + '---|' * (3 + len(COLS)))
    for k in keys:
        for lab, src in ((blab, base), (nlab, new)):
            m = src.get(k)
            if not m:
                continue
            vals = [fmt(m.get(c[0])) for c in COLS]
            print(f'| {k[0]} | {k[1]} | {lab} | ' + ' | '.join(vals) + ' |')


if __name__ == '__main__':
    main()
