"""Generatore deterministico di organici SINTETICI per il benchmark del motore Colab (Fase 8).

Nessun dato reale: nomi, contratti, storici e curve sono inventati e riproducibili (seed fisso).
Il formato replica l'input prodotto da `_schExportJSON` del programma (config, rules_v61,
solver_strategy, presidio/presidio_min, gruppi_presidio, dipendenti con indisponibilita').

Uso:  python genera_scenari.py [cartella_output]
"""
import copy, json, random, sys, pathlib

DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
WEEK = '2026-11-23'
OPEN = {'LUN': '09:00', 'MAR': '09:00', 'MER': '09:00', 'GIO': '09:00', 'VEN': '09:00', 'SAB': '09:00', 'DOM': '10:00'}
CLOSE = {'LUN': '20:00', 'MAR': '20:00', 'MER': '20:00', 'GIO': '20:00', 'VEN': '20:00', 'SAB': '21:00', 'DOM': '19:00'}

# Regole predefinite del programma (_v61DefaultRules / _v61DefaultSolverStrategy).
RULES = {
    'meta': {'version': 'v61', 'nome': 'Regole configurabili PV'},
    'vincoli': {'ore_contrattuali': 'hard', 'max_ore_giorno': 'hard', 'min_ore_turno': 'hard', 'riposo_11h': 'hard',
                'riposi_minimi': 'hard', 'riposi_consecutivi': 'soft', 'max_giorni_consecutivi': 'soft',
                'no_spezzato_sotto_6h': 'hard', 'max_spezzati_sett': 'soft', 'max_pausa_spezzato': 'hard',
                'min_parte_spezzato': 'hard', 'presidio_min_generale': 'hard', 'presidio_max_generale': 'soft',
                'presidio_target_curva': 'soft', 'presidio_min_reparto': 'hard', 'presidio_target_reparto': 'soft',
                'fallback_reparto': 'soft', 'cassa_min': 'hard', 'cassa_max_ore_persona': 'soft',
                'chiavi_apertura': 'hard', 'chiavi_chiusura': 'hard', 'indisponibilita': 'hard',
                'ferie_malattia_permessi': 'hard', 'formazione_fuori_pv': 'hard', 'turni_manual_locked': 'hard',
                'turni_manual_preferred': 'soft', 'equita_chiusure': 'soft', 'equita_weekend': 'soft',
                'equita_spezzati': 'soft', 'stabilita_post_pubblicazione': 'soft'},
    'limiti': {'max_ore_giorno': 8, 'min_ore_turno': 3, 'min_parte_spezzato_h': 3, 'pausa_ccnl_min': 30,
               'min_pausa_spezzato_h': 0.5, 'max_pausa_spezzato_h': 3, 'max_spezzati_sett': 3, 'min_riposi_ft': 2,
               'min_riposi_pt': 1, 'max_giorni_consecutivi': 5, 'riposi_consecutivi_preferiti': True,
               'presidio_min_default': 3, 'presidio_target_default': 4, 'apertura_min_chiavi': 1,
               'chiusura_min_chiavi': 1, 'max_ore_cassa_sett_default': 0, 'straordinario_b_max_h': 2,
               'straordinario_b_step_h': 0.5},
    'pesi': {'copertura_picchi': 5, 'presidio_min': 10, 'presidio_reparto': 8, 'reparto_nativo': 4, 'cassa': 9,
             'chiavi': 9, 'equita_chiusure': 3, 'equita_weekend': 3, 'equita_spezzati': 2, 'stabilita_turni': 4,
             'straordinari': 6, 'microturni': 5, 'fallback_reparto': 5},
}
STRATEGY = {'mode': 'heavy_colab', 'gran_slot_final': 15, 'tempo_max_a_min': 25, 'tempo_max_b_min': 12, 'n_workers': 2,
            'stop_after_first_feasible': False, 'use_two_pass': True, 'enable_presolve': True, 'random_seed': 7,
            'relative_gap_limit': 0.03}
PRIORITA = {'copertura_picchi': 5, 'reparto_nativo': 4, 'straordinari_equi': 6, 'rotazione_weekend': 3,
            'spezzati_picchi': 2, 'giorni_critici': 5}

# Composizione per taglia: (minimo generale, reparti curva, magazzino, chiusura straordinaria, ferie settimana intera)
SIZES = {
    5: dict(min_gen=1, groups=['VENDITA'], magazzino=False, closed=None, full_leave=0, cash_min=1),  # v96 (test equita')
    7: dict(min_gen=2, groups=['VENDITA'], magazzino=False, closed=None, full_leave=0, cash_min=1),
    10: dict(min_gen=2, groups=['CALZATURE', 'ABBIGLIAMENTO'], magazzino=False, closed='GIO', full_leave=0, cash_min=1),
    13: dict(min_gen=3, groups=['CALZATURE', 'ABBIGLIAMENTO'], magazzino=False, closed=None, full_leave=1, cash_min=1),  # EV-30
    15: dict(min_gen=3, groups=['CALZATURE', 'ABBIGLIAMENTO', 'ATTREZZI'], magazzino=False, closed=None, full_leave=1, cash_min=1),
    20: dict(min_gen=4, groups=['CALZATURE', 'ABBIGLIAMENTO', 'ATTREZZI'], magazzino=True, closed=None, full_leave=1, cash_min=1),  # EV-30
    25: dict(min_gen=5, groups=['CALZATURE', 'ABBIGLIAMENTO', 'ATTREZZI', 'TECNICO'], magazzino=True, closed='GIO', full_leave=2, cash_min=1),
    30: dict(min_gen=6, groups=['CALZATURE', 'ABBIGLIAMENTO', 'ATTREZZI', 'TECNICO'], magazzino=True, closed='GIO', full_leave=2, cash_min=1),  # EV-30
    33: dict(min_gen=6, groups=['CALZATURE', 'ABBIGLIAMENTO', 'ATTREZZI', 'TECNICO'], magazzino=True, closed=None, full_leave=2, cash_min=1),  # v96
    40: dict(min_gen=8, groups=['CALZATURE', 'ABBIGLIAMENTO', 'ATTREZZI', 'TECNICO', 'BAMBINO'], magazzino=True, closed=None, full_leave=3, cash_min=2),
}
# Contratti misti: (ore, giorni contrattuali, riposi minimi)
CONTRACTS = [(40, 5, 2), (30, 5, 2), (24, 4, 3), (40, 5, 2), (20, 4, 3), (30, 5, 2), (16, 3, 4), (24, 4, 3)]


def hm(m):
    return f'{m // 60:02d}:{m % 60:02d}'


def tm(s):
    h, m = s.split(':')
    return int(h) * 60 + int(m)


def fixed_templates(hours, days, day):
    """Modelli A/B/C validi per un dipendente fisso (rispettano spezzato, pause e apertura)."""
    o, c = tm(OPEN[day]), tm(CLOSE[day])
    daily = (hours * 60 // days) // 15 * 15
    if daily > 360:  # oltre 6h: spezzato con pausa 60'
        half = daily // 2
        starts = [o, c - daily - 60, o + 60]
        out = {}
        for letter, s in zip('ABC', starts):
            s = max(o, min(s, c - daily - 60))
            out[letter] = {'e1': hm(s), 'u1': hm(s + half), 'e2': hm(s + half + 60), 'u2': hm(s + daily + 60)}
        return out
    starts = [o, c - daily, o + (c - o - daily) // 2 // 15 * 15]
    return {letter: {'e1': hm(s), 'u1': hm(s + daily), 'e2': '', 'u2': ''} for letter, s in zip('ABC', starts)}


def demand_profile(day, hour):
    """Curva ingressi sintetica: picchi pranzo/sera nei feriali, pomeriggio sabato e domenica."""
    if day == 'SAB':
        return {9: .45, 10: .65, 11: .8, 12: .75, 13: .7, 14: .8, 15: 1.0, 16: 1.0, 17: 1.0, 18: .95, 19: .8, 20: .55}.get(hour, .4)
    if day == 'DOM':
        return {10: .4, 11: .55, 12: .6, 13: .55, 14: .65, 15: .85, 16: .9, 17: .85, 18: .6}.get(hour, .4)
    base = {9: .3, 10: .4, 11: .5, 12: .62, 13: .62, 14: .45, 15: .45, 16: .5, 17: .66, 18: .72, 19: .55}.get(hour, .3)
    return base * (1.12 if day == 'VEN' else 1.0)


def build(n, variant='base'):
    spec = SIZES[n]
    rnd = random.Random(1000 + n)
    groups = list(spec['groups'])
    closed = spec['closed']
    chiuso = {d: (d == closed) for d in DAYS}
    cfg = {
        'apertura': '09:00', 'chiusura': '20:00', 'apertura_min': 540, 'chiusura_min': 1200,
        'apertura_gg': dict(OPEN), 'chiusura_gg': dict(CLOSE), 'chiuso_gg': chiuso,
        'chiusura_policy': 'riposo_flag_scala_ore',
        'chiusura_policy_gg': {d: 'default' for d in DAYS}, 'chiusura_dip_policy_gg': {d: {} for d in DAYS},
        'apertura_min_gg': {d: (-1 if chiuso[d] else tm(OPEN[d])) for d in DAYS},
        'chiusura_min_gg': {d: (-1 if chiuso[d] else tm(CLOSE[d])) for d in DAYS},
        'min_turno_min': 180, 'max_turno_min': 480, 'min_parte_spezzato_min': 180, 'pausa_ccnl_min': 30,
        'min_pausa_spezzato_min': 30, 'max_pausa_spezzato_min': 180, 'soglia_conteggio_spezzato_min': 120,
        'max_spezzati_lunghi_sett': 3, 'tempo_max_a_s': 1500, 'tempo_max_b_s': 720, 'n_workers': 2, 'gran_slot': 15,
        'straordinario_b_attivo': True, 'straordinario_b_chiedi': True, 'straordinario_b_max_h': 2,
        'straordinario_b_step_h': 0.5, 'straordinario_b_mode': 'comparativa', 'export_mode': 'completa_blocca',
        'fixed_template_rotation': True, 'vincoli': {}, 'no_spezzato_sotto_6h': 'hard', 'priorita': dict(PRIORITA),
        'rules_v61': copy.deepcopy(RULES), 'solver_strategy': dict(STRATEGY), 'all_rules_configurable': True,
        'presidio_min_default': spec['min_gen'], 'presidio_target_default': spec['min_gen'] + 1,
        'presidio_min_fasce': {}, 'presidio_max_fasce': {}, 'freeze_mode': 'nessuno',
    }
    cfg['rules_v61']['limiti']['presidio_min_default'] = spec['min_gen']
    cfg['vincoli'] = {'ore_contrattuali': 'hard', 'riposo_11h': 'hard', 'no_spezzato_sotto_6h': 'hard', 'presidio_min_gen': 'hard',
                      'presidio_min_rep': 'hard', 'target_rep': 'soft', 'cassa': 'hard', 'chiavi': 'hard', 'riposi_consecutivi': 'soft'}

    people = []
    all_groups = groups + ['CASSA'] + (['MAGAZZINO'] if spec['magazzino'] else [])
    n_cash = max(2, round(n * .18))
    n_mag = 2 if spec['magazzino'] else 0
    for i in range(n):
        hours, days, rests = CONTRACTS[i % len(CONTRACTS)]
        if i < n_cash:
            native = 'CASSA'
        elif i < n_cash + n_mag:
            native = 'MAGAZZINO'
        else:
            native = groups[(i - n_cash - n_mag) % len(groups)]
        skills = {native}
        if native != 'CASSA' and rnd.random() < .45:
            skills.add('CASSA')
        if native in groups and len(groups) > 1 and rnd.random() < .5:
            skills.add(rnd.choice([g for g in groups if g != native]))
        if native == 'CASSA':
            skills.add(rnd.choice(groups))
        if native == 'MAGAZZINO':
            skills.add(groups[0])
        # fisso solo se le ore giornaliere sono un multiplo di 15' (modelli A/B/C identici ogni giorno) e non studente
        fisso = (i % 7 == 3) and (hours * 60) % (days * 15) == 0 and hours != 16
        e = {
            'nome': f'DIPENDENTE {i + 1:02d} SINTETICO', 'employee_id': f'syn-{n}-{i + 1:02d}', 'matricola': f'S{n:02d}{i + 1:03d}',
            'fte': hours, 'giorni_lav_contratto': days, 'fisso': fisso, 'wk_disponibile': True, 'riposi_min': rests,
            'riposi_consecutivi': True, 'chiusura_come_riposo': (i % 2 == 0), 'chiusura_policy_giorni': {},
            'gruppo_presidio': native, 'indennita_cassa': 'CASSA' in skills, 'ore_cassa_max_sett': (16 if (native != 'CASSA' and 'CASSA' in skills and i % 3 == 0) else 0),
            'off_days_fissi': [], 'note_scheduler': '', 'storico_anno': {}, 'db': {d: {} for d in DAYS},
            'reparti_abilitati': sorted(skills), 'chiavi_apertura': hours >= 30 and i % 3 != 2, 'chiavi_chiusura': hours >= 30 and i % 3 != 1,
            'indisponibile_settimana': [], 'in_ferie_settimana': False, 'fasce_orarie_indisp': {}, 'ore_lavorate_fuori_pv': {},
            'dettaglio_indisponibilita': [],
        }
        if fisso:
            for d in DAYS:
                if not chiuso[d]:
                    e['db'][d] = fixed_templates(hours, days, d)
            e['storico_anno'] = {'template_counts': {'A': rnd.randint(4, 12), 'B': rnd.randint(4, 12), 'C': rnd.randint(4, 12)}}
        if hours == 16:  # studente: solo pomeriggi e weekend
            e['off_days_fissi'] = ['LUN', 'MAR']
            e['fasce_orarie_indisp'] = {d: [{'dal': '09:00', 'al': '14:00', 'tipo': 'indisp_oraria', 'ore': 0}] for d in ['MER', 'GIO', 'VEN']}
        people.append(e)

    # Abilitazioni cassa sufficienti: ore delle persone abilitate >= 1,6 x ore di cassa obbligatorie.
    # (variante 'cassa_insufficiente': si salta, per testare la diagnostica dei casi impossibili)
    open_h = sum((tm(CLOSE[d]) - tm(OPEN[d])) / 60 for d in DAYS if not chiuso[d])
    if variant != 'cassa_insufficiente':
        for e in people:
            if sum(x['fte'] for x in people if 'CASSA' in x['reparti_abilitati']) >= 1.6 * open_h * spec['cash_min']:
                break
            if 'CASSA' not in e['reparti_abilitati'] and e['gruppo_presidio'] != 'MAGAZZINO' and not e['fisso']:
                e['reparti_abilitati'] = sorted(set(e['reparti_abilitati']) | {'CASSA'}); e['indennita_cassa'] = True

    def absent(e, day, motivo):
        if day not in e['indisponibile_settimana']:
            e['indisponibile_settimana'].append(day)
        e['dettaglio_indisponibilita'].append({'giorno': day, 'motivo': motivo})

    flex = [e for e in people if not e['fisso'] and e['fte'] >= 24 and e['gruppo_presidio'] not in ('CASSA', 'MAGAZZINO')]
    # Ferie settimana intera
    for e in flex[-spec['full_leave']:] if spec['full_leave'] else []:
        for d in DAYS:
            absent(e, d, 'ferie')
        e['in_ferie_settimana'] = True
    rest = [e for e in flex if not e['in_ferie_settimana']]
    if rest:
        absent(rest[0], 'MAR', 'ferie'); absent(rest[0], 'MER', 'ferie')            # ferie 2 giorni
    if len(rest) > 1:
        absent(rest[1], 'VEN', 'malattia')                                           # malattia 1 giorno
    if len(rest) > 2:
        absent(rest[2], 'LUN', 'indisponibile')                                      # indisponibilita giornata
    if len(rest) > 3:
        absent(rest[3], 'MER', 'FORMAZIONE'); rest[3]['ore_lavorate_fuori_pv'] = {'MER': 8}  # formazione fuori PV
    if len(rest) > 4:                                                                # permesso orario
        rest[4]['fasce_orarie_indisp'].setdefault('SAB', []).append({'dal': '09:00', 'al': '12:00', 'tipo': 'permesso_ore', 'ore': 3})
    if n >= 10:  # una persona flessibile non disponibile nel weekend
        next(e for e in reversed(people) if not e['fisso'] and not e['in_ferie_settimana'] and not e['off_days_fissi'])['wk_disponibile'] = False

    # Domenica precedente: alcuni hanno chiuso alle 19:00
    dom_prec = {people[i]['nome']: 1140 for i in range(0, n, 4)}

    # Storico rotazioni sintetico (8 settimane), volutamente sbilanciato.
    hist = {}
    for w in range(8):
        wk = f'2026-{9 + w // 4:02d}-{1 + (w % 4) * 7:02d}'
        hist[wk] = {'dipendenti': {}}
        for i, e in enumerate(people):
            skew = 1 if i % 3 == 0 else 0
            hist[wk]['dipendenti'][e['nome']] = {
                'employee_id': e['employee_id'], 'sabati': int(rnd.random() < .45 + .35 * skew),
                'domeniche': int(rnd.random() < .25 + .4 * skew), 'chiusure': rnd.randint(0, 2 + 2 * skew),
                'spezzati': rnd.randint(0, 1 + skew), 'cassa_ore': 0}
            hist[wk]['dipendenti'][e['nome']]['weekend'] = hist[wk]['dipendenti'][e['nome']]['sabati'] + hist[wk]['dipendenti'][e['nome']]['domeniche']

    # Capacita' (ore effettive) e curva obiettivo scalata per superarla del 10%.
    def eff_hours(e):
        if e['in_ferie_settimana']:
            return 0
        days_abs = sum(1 for x in e['dettaglio_indisponibilita'] if x['motivo'] in ('ferie', 'malattia', 'FORMAZIONE'))
        return max(0, e['fte'] - days_abs * e['fte'] / e['giorni_lav_contratto'])
    capacity = sum(eff_hours(e) for e in people if e['gruppo_presidio'] != 'MAGAZZINO')
    weights = {(d, h): demand_profile(d, h) for d in DAYS if not chiuso[d] for h in range(tm(OPEN[d]) // 60, tm(CLOSE[d]) // 60)}
    scale = capacity * 1.10 / sum(weights.values())
    presidio, presidio_min, money = {}, {}, {}
    for d in DAYS:
        presidio[d], presidio_min[d], money[d] = {}, {}, {}
        cfg['presidio_min_fasce'][d], cfg['presidio_max_fasce'][d] = {}, {}
        if chiuso[d]:
            presidio[d]['_min_default'] = spec['min_gen']; presidio_min[d]['_min_default'] = spec['min_gen']
            continue
        day_max = max(w for (dd, _), w in weights.items() if dd == d)
        for h in range(tm(OPEN[d]) // 60, tm(CLOSE[d]) // 60):
            k = f'{h:02d}:00'
            mn = spec['min_gen'] + (1 if d == 'SAB' and 15 <= h < 19 and n >= 15 else 0)
            target = max(mn, round(weights[(d, h)] * scale))
            presidio[d][k] = target; presidio_min[d][k] = mn; cfg['presidio_min_fasce'][d][k] = mn
            if weights[(d, h)] >= .8 * day_max:
                money[d][k] = True
        presidio[d]['_min_default'] = spec['min_gen']; presidio_min[d]['_min_default'] = spec['min_gen']
    cfg['money_time'] = money

    gruppi = []
    for g in groups:
        gruppi.append({'nome': g, 'target': 2, 'min': 1 if n >= 15 else 0, 'solo_cassa': False, 'ore_dal': '', 'ore_al': '',
                       'escludi': False, 'vincolo_min_attivo': n >= 15, 'presidio_ore_attivo': False, 'priorita': 5,
                       'presidio_ore': {}, 'compact_reparto_attivo': True, 'min_blocco_reparto_min': 300,
                       'max_persone_preferite_giorno': 2, 'max_persone_tollerate_giorno': 3, 'preferisci_gruppo_nativo': True,
                       'consenti_fallback_reparti': True, 'segue_curva_ingressi': True, 'priorita_reparto_prima_curva': True,
                       'peso_compattezza_reparto': 4, 'peso_fallback_reparto': 6})
    gruppi.append({'nome': 'CASSA', 'target': spec['cash_min'], 'min': spec['cash_min'], 'solo_cassa': True, 'ore_dal': '', 'ore_al': '',
                   'escludi': False, 'vincolo_min_attivo': True, 'presidio_ore_attivo': False, 'priorita': 5, 'presidio_ore': {},
                   'compact_reparto_attivo': True, 'min_blocco_reparto_min': 240, 'max_persone_preferite_giorno': 3,
                   'max_persone_tollerate_giorno': 4, 'preferisci_gruppo_nativo': True, 'consenti_fallback_reparti': True,
                   'segue_curva_ingressi': True, 'priorita_reparto_prima_curva': True, 'peso_compattezza_reparto': 4, 'peso_fallback_reparto': 6})
    if spec['magazzino']:
        gruppi.append({'nome': 'MAGAZZINO', 'target': 1, 'min': 1, 'solo_cassa': False, 'ore_dal': '09:00', 'ore_al': '13:00',
                       'escludi': False, 'vincolo_min_attivo': True, 'presidio_ore_attivo': False, 'priorita': 5, 'presidio_ore': {},
                       'compact_reparto_attivo': True, 'min_blocco_reparto_min': 240, 'max_persone_preferite_giorno': 1,
                       'max_persone_tollerate_giorno': 2, 'preferisci_gruppo_nativo': True, 'consenti_fallback_reparti': True,
                       'segue_curva_ingressi': False, 'priorita_reparto_prima_curva': True, 'peso_compattezza_reparto': 4, 'peso_fallback_reparto': 6})

    # Un turno bloccato dal direttore (flessibile, giorno lavorabile)
    locked = {}
    cand = [e for e in people if not e['fisso'] and not e['in_ferie_settimana'] and 'SAB' not in e['indisponibile_settimana'] and e['fte'] >= 30]
    if cand:
        e = cand[0]
        # base: turno da 8h coerente; variante 'blocco_incoerente': 7,5h che rende irraggiungibili le 40h (4 x 8h + 7,5h)
        e1 = '13:00' if variant == 'blocco_incoerente' else '12:30'
        locked['SAB'] = [{'nome': e['nome'], 'e1': e1, 'u1': '16:30' if e1 == '12:30' else '17:00', 'e2': '17:00' if e1 == '12:30' else '17:30', 'u2': '21:00', 'tipo': 'turno', 'turno': '', 'causale': '',
                          'ore': 8 if e1 == '12:30' else 7.5, 'gruppo': e['gruppo_presidio'], 'reparti_assegnati': [], 'nota_reparto': '', 'solver_mode': 'locked',
                          'generated_by_solver': False}]

    payload = {
        'week_start': WEEK, 'domenica_precedente': dom_prec, 'config': cfg, 'presidio': presidio, 'presidio_min': presidio_min,
        'presidio_max': {d: {} for d in DAYS}, 'dipendenti': people, 'gruppi_presidio': gruppi,
        'indisponibilita_settimana': {e['nome']: e['indisponibile_settimana'] for e in people if e['indisponibile_settimana']},
        'fasce_orarie_indisp': {e['nome']: e['fasce_orarie_indisp'] for e in people if e['fasce_orarie_indisp']},
        'ore_lavorate_fuori_pv': {e['nome']: e['ore_lavorate_fuori_pv'] for e in people if e['ore_lavorate_fuori_pv']},
        'turni_esistenti': copy.deepcopy(locked), 'turni_manual_locked': locked, 'turni_manual_preferred': {},
        'rotazioni_v62': {'rotazioni_history': hist}, 'apertura_min_chiavi': 1, 'chiusura_min_chiavi': 1,
        'solver_engine_expected': 'v80_COPERTURA_REPARTI', 'solver_input_id': f'solver-bench-{n:02d}-{variant}',
        'app_version': 'benchmark-sintetico', 'schema_version': 'sintetico',
    }
    return payload


def write_all(out_dir):
    out = pathlib.Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    names = []
    for n in SIZES:
        p = out / f'org{n:02d}.json'
        p.write_text(json.dumps(build(n), ensure_ascii=False, indent=1), encoding='utf-8')
        names.append(p.name)
    for n, variant in ((7, 'cassa_insufficiente'), (10, 'blocco_incoerente')):
        p = out / f'org{n:02d}_{variant}.json'
        p.write_text(json.dumps(build(n, variant), ensure_ascii=False, indent=1), encoding='utf-8')
        names.append(p.name)
    return names


if __name__ == '__main__':
    print(write_all(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).with_name('scenari')))
