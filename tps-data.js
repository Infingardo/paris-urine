;(function (root) {
  'use strict';

  var TPS_DATA = {
    // Fonte unica della versione. Deve restare allineata a package.json, ai
    // parametri ?v= degli script in index.html e a VERSION in sw.js: il test
    // 'coerenza versione' in tests/run.mjs fallisce se divergono.
    versione: '0.3.7',
    categoriaEstesa: {
      NON_DIAGNOSTICO: 'Campione inadeguato',
      NHGUC: 'Negativo per carcinoma uroteliale di alto grado (NHGUC)',
      AUC: 'Cellule uroteliali atipiche (AUC)',
      SHGUC: 'Sospetto per carcinoma uroteliale di alto grado (SHGUC)',
      HGUC: 'Carcinoma uroteliale di alto grado (HGUC)',
      ALTRE_NEOPLASIE: 'Altra neoplasia — primitiva o secondaria'
    },
    categoriaSigla: {
      NON_DIAGNOSTICO: 'ND', NHGUC: 'NHGUC', AUC: 'AUC', SHGUC: 'SHGUC', HGUC: 'HGUC', ALTRE_NEOPLASIE: '—'
    },
    campioneEsteso: {
      spontanea: 'urina spontanea',
      cateterismo: 'urina da cateterismo',
      washing: 'washing vescicale',
      alteVie: 'campione da alte vie escretrici'
    },
    ncLabel: {
      '<0.5': '< 0,5',
      '0.5-0.7': '0,5–0,7',
      '>=0.7': '≥ 0,7'
    },
    criterioLabel: {
      ipercromasia: 'ipercromasia',
      ipercromasiaLieve: 'ipercromasia lieve-moderata',
      ipercromasiaSevera: 'ipercromasia moderata-severa',
      membranaIrregolare: 'membrana nucleare irregolare',
      cromatinaGrossolana: 'cromatina grossolana'
    },
    // Formula fissa di chiusura della categoria diagnostica (stile referto interno).
    fraseSecondoTPS: 'secondo The Paris System (TPS) 2022.',
    // Adeguatezza
    fraseNonValutabilePerOscuranti: function (causa) {
      return 'Campione non valutabile' + (causa ? ' per ' + causa : ' per elementi oscuranti') + '.';
    },
    fraseNonDiagnosticoPerCellularita: 'Campione non diagnostico per cellularità uroteliale insufficiente.',
    fraseNonDiagnosticoPerAssenza: 'Campione non diagnostico per assenza di cellule uroteliali valutabili.',
    fraseLimitatoMaDiagnostico: function (causa) {
      return 'Campione limitato da ' + (causa || 'elementi oscuranti') +
        ', ma diagnostico per la presenza di cellule fortemente atipiche.';
    },
    // Nota per "Possibile carcinoma di alto grado, origine da definire": va nel referto
    // quando la categoria FINALE (anche manuale) e' SHGUC o HGUC.
    notaPossibileNonUroteliale: 'Il quadro morfologico è di carcinoma di alto grado; non è possibile escludere su base citologica un’origine non uroteliale (primitiva o secondaria). Si consiglia correlazione con storia clinica e imaging.',
    fraseLimitatoMaDiagnosticoNeoplastico: function (causa) {
      return 'Campione limitato da ' + (causa || 'elementi oscuranti') +
        ', ma diagnostico per la presenza di cellule neoplastiche.';
    },
    fraseCellularitaRidottaMaDiagnostico: 'Campione a cellularità ridotta, ma diagnostico per la presenza di cellule fortemente atipiche.',
    fraseAdeguatoAUC: function (limiti) {
      return 'Adeguato (' + limiti + ', ma diagnostico per la presenza di cellule uroteliali atipiche).';
    },
    fraseValutabileConLimitazioni: function (causa) {
      return 'Valutabile, con limitazioni' + (causa ? ' (' + causa + ')' : '') + '.';
    },
    // Note
    fraseSogliaAlteVie: 'Campione da alte vie escretrici: interpretazione integrata con tipo di prelievo, intensità dell’atipia e contesto clinico; TPS 2.0 non stabilisce un cutoff numerico assoluto.',
    fraseQualificatoreLGUN: 'Nel contesto di un risultato NHGUC, la presenza di frammenti papillari con autentico asse fibrovascolare e cellule citologicamente blande è compatibile con neoplasia uroteliale papillare di basso grado; la diagnosi definitiva è istologica.',
    // Motivo tracciato nel referto quando si accetta l'azione suggerita da un alert.
    motivoAlert: {
      criteriParziali: 'atipia ritenuta marcata alla revisione',
      confondente: 'confondente morfologico'
    },
    // Riclassificazione manuale AUC → ND: le atipie sono riferite al confondente e il
    // campione non soddisfa i criteri di adeguatezza per un negativo (TPS 2.0, Fig. 2.1).
    fraseRiclassificaInadeguato: function (causaAlterazioni, limite) {
      return 'Le alterazioni citologiche osservate sono riferibili a ' + causaAlterazioni +
        '; tuttavia, per ' + limite + ', il campione risulta inadeguato per escludere un carcinoma uroteliale di alto grado.';
    },
    fraseRiclassificaManuale: function (morfologicaEstesa, sceltaEstesa, motivo) {
      return 'Su valutazione del citopatologo la categoria morfologica ' + morfologicaEstesa +
        ' è stata riclassificata manualmente in ' + sceltaEstesa +
        (motivo ? ' per la presenza di ' + motivo : '') + '.';
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TPS_DATA;
  else root.TPS_DATA = TPS_DATA;
})(typeof self !== 'undefined' ? self : this);
