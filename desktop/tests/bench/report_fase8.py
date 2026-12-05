"""Report di confronto Fase 8: rivaluta ogni orario salvato con il verificatore indipendente e con il controllo
del programma (week-audit83 via audit_programma.js), poi stampa le tabelle in Markdown.

Uso: python report_fase8.py <scenari> <cartella_base> base <cartella_nuovo> v91 [--rescore] > report.md
"""
import argparse, json, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bench_motore as bench  # noqa: E402


def rescore(scen_dir, folder, label):
    res = {}
    for f in sorted(pathlib.Path(folder).glob(f'{label}_*.json')):
        if f.name.endswith('_output.json'):
            continue
        old = json.loads(f.read_text())
        outp = f.with_name(f.stem + '_output.json')
        scen = pathlib.Path(scen_dir) / f"{old.get('scenario')}.json"
        if not outp.exists() or not scen.exists():
            res[(old.get('scenario'), old.get('soluzione'))] = old
            continue
        inp = json.loads(scen.read_text())
        out = json.loads(outp.read_text())
        out['_bench_ot_cap_h'] = float(inp['config'].get('straordinario_b_max_h', 2)) if old.get('soluzione') == 'B' else 0.0
        m = bench.evaluate(inp, out)
        for k in ('tempo_totale_s', 'tempo_prima_soluzione_s', 'chiamate_cp_sat', 'versione_motore', 'scenario', 'motore',
                  'limite_s', 'soluzione', 'condizioni'):
            if k in old:
                m[k] = old[k]
        bench.completeness(m)
        m['sha_scenario'] = bench.sha(scen)
        m['controllo_programma'] = program_audit(scen, outp)
        f.write_text(json.dumps(m, ensure_ascii=False, indent=1))
        res[(m['scenario'], m['soluzione'])] = m
    return res


def program_audit(scen, outp):
    node = shutil.which('node')
    if not node:
        return {'esito': 'non eseguito (node assente)'}
    r = subprocess.run([node, str(HERE / 'audit_programma.js'), str(scen), str(outp)], capture_output=True, text=True)
    if r.returncode:
        return {'esito': 'errore', 'stderr': r.stderr[-400:]}
    return json.loads(r.stdout)


def f(v, nd=1):
    if v is None:
        return '—'
    if isinstance(v, bool):
        return 'sì' if v else 'no'
    if isinstance(v, float):
        return f'{v:.{nd}f}'
    return str(v)


def errs(m):
    cp = m.get('controllo_programma') or {}
    e = cp.get('errori')
    if e is None:
        return cp.get('esito', '—')
    return '0' if not e else ', '.join(f'{k} {v}' for k, v in sorted(e.items()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('scenari'); ap.add_argument('base_dir'); ap.add_argument('base_label'); ap.add_argument('new_dir'); ap.add_argument('new_label')
    a = ap.parse_args()
    base = rescore(a.scenari, a.base_dir, a.base_label)
    new = rescore(a.scenari, a.new_dir, a.new_label)
    keys = sorted(set(base) | set(new), key=lambda k: (k[0] or '', k[1] or ''))
    labs = ((a.base_label, base), (a.new_label, new))

    print('### Esito e tempi\n')
    print('| Scenario | Sol. | Motore | Esito | Modo | Orario completo | 1ª proposta s | 1ª completa s | Totale s | A+B s |')
    print('|---|---|---|---|---|---|---|---|---|---|')
    for k in keys:
        for lab, src in labs:
            m = src.get(k)
            if not m:
                continue
            ab = None
            if k[1] == 'B' and (k[0], 'A') in src:
                ab = (src[(k[0], 'A')].get('tempo_totale_s') or 0) + (m.get('tempo_totale_s') or 0)
            first_full = m.get('tempo_prima_soluzione_completa_s')
            print(f"| {k[0]} | {k[1]} | {lab} | {m.get('stato')} | {m.get('modalita')} | {f(m.get('orario_completo'))} | "
                  f"{f(m.get('tempo_prima_soluzione_s'))} | {f(first_full) if m.get('orario_completo') else 'non trovato entro il tempo'} | "
                  f"{f(m.get('tempo_totale_s'))} | {f(ab)} |")

    print('\n### Coperture (verificatore indipendente)\n')
    print('| Scenario | Sol. | Motore | Minimo negozio % | Fasce scoperte h | Ore-persona mancanti (minimo) | Reparti % | Ore-persona mancanti per reparto | Cassa % | Fabbisogno % | Ore-persona mancanti (fabbisogno) | Money Time % | Ore-persona mancanti (Money Time) |')
    print('|' + '---|' * 13)
    for k in keys:
        for lab, src in labs:
            m = src.get(k)
            if not m:
                continue
            rp = m.get('reparti_ore_persona_mancanti_h') or {}
            print(f"| {k[0]} | {k[1]} | {lab} | {f(m.get('copertura_minima_pct'), 2)} | {f(m.get('minimo_ore_fascia_scoperte_h'), 2)} | "
                  f"{f(m.get('minimo_ore_persona_mancanti_h'), 2)} | {f(m.get('copertura_reparti_pct'), 2)} | "
                  f"{', '.join(f'{g} {v}' for g, v in sorted(rp.items())) or '0'} | {f((m.get('reparti') or {}).get('CASSA'), 2)} | "
                  f"{f(m.get('copertura_fabbisogno_pct'), 2)} | {f(m.get('fabbisogno_ore_persona_mancanti_h'), 2)} | "
                  f"{f(m.get('copertura_money_time_pct'), 2)} | {f(m.get('money_time_ore_persona_mancanti_h'), 2)} |")

    print('\n### Ore, straordinari, qualità dei turni, controlli\n')
    print('| Scenario | Sol. | Motore | Ore esatte % | Entro tetto % | Ore mancanti h | Straord. h | Oltre tetto h | Spezzati (pausa ≥2h) | Giorni in 2 parti | Riposi non consecutivi (persone) | Cambi reparto | σ chiusure | σ aperture | σ weekend cum. | Violazioni (verificatore) | Errori controllo programma |')
    print('|' + '---|' * 17)
    for k in keys:
        for lab, src in labs:
            m = src.get(k)
            if not m:
                continue
            print(f"| {k[0]} | {k[1]} | {lab} | {f(m.get('dipendenti_ore_esatte_pct'))} | {f(m.get('dipendenti_ore_entro_tetto_pct'))} | "
                  f"{f(m.get('ore_mancanti_h'), 2)} | {f(m.get('straordinari_h'), 2)} | {f(m.get('ore_oltre_tetto_h'), 2)} | "
                  f"{m.get('spezzati_conteggiati')} | {m.get('giorni_in_due_parti')} | {m.get('riposi_non_consecutivi_persone')} | "
                  f"{m.get('cambi_reparto_nel_turno')} | {f(m.get('chiusure_quota_dev_std'), 3)} | {f(m.get('aperture_quota_dev_std'), 3)} | "
                  f"{f(m.get('equita_weekend_dev_std'), 3)} | {m.get('violazioni')} | {errs(m)} |")

    print('\n### Soluzione B rispetto ad A (stesso motore)\n')
    print('| Scenario | Motore | Straordinario B h | Ore-persona fabbisogno coperte in più | di cui Money Time | Ore-persona minimo recuperate | Tempo B s | A+B s |')
    print('|---|---|---|---|---|---|---|---|')
    for k in keys:
        if k[1] != 'B':
            continue
        for lab, src in labs:
            b, aa = src.get(k), src.get((k[0], 'A'))
            if not b or not aa:
                continue
            gain = (b.get('fabbisogno_ore_persona_coperte_h') or 0) - (aa.get('fabbisogno_ore_persona_coperte_h') or 0)
            mt = (aa.get('money_time_ore_persona_mancanti_h') or 0) - (b.get('money_time_ore_persona_mancanti_h') or 0)
            mn = (aa.get('minimo_ore_persona_mancanti_h') or 0) - (b.get('minimo_ore_persona_mancanti_h') or 0)
            ab = (aa.get('tempo_totale_s') or 0) + (b.get('tempo_totale_s') or 0)
            print(f"| {k[0]} | {lab} | {f(b.get('straordinari_h'), 2)} | {f(gain, 2)} | {f(mt, 2)} | {f(mn, 2)} | {f(b.get('tempo_totale_s'))} | {f(ab)} |")

    print('\n### Condizioni di prova\n')
    seen = set()
    for lab, src in labs:
        for k in keys:
            m = src.get(k)
            if not m or not m.get('condizioni'):
                continue
            c = m['condizioni']
            key = (lab, c.get('sha_motore'))
            if key in seen:
                continue
            seen.add(key)
            print(f"- {lab}: motore sha256[:16] `{c.get('sha_motore')}`, worker {c.get('n_workers')}, seed {c.get('seed')}, core {c.get('core_assegnati')}, CPU {c.get('cpu')}, Python {c.get('python')}, OR-Tools {c.get('ortools')}")
    print('- Scenari (sha256[:16]): ' + ', '.join(sorted({f"{k[0]} `{(base.get(k) or new.get(k) or {}).get('sha_scenario')}`" for k in keys})))


if __name__ == '__main__':
    main()
