'use strict';
// Stesso percorso di test_cr_import_attivita_ui.js con il MOTORE VERO ricalcolato (dipende dalla velocità della CPU:
// tra i test di prestazione non bloccanti su CircleCI, decisione di Marco 17/12). Richiede GOPV_TEST_PYTHON.
process.env.GOPV_CR_MOTORE='reale';
require('./test_cr_import_attivita_ui.js');
