;(function (root) {
  'use strict';

  var CATEGORIE = ['NON_DIAGNOSTICO', 'NHGUC', 'AUC', 'SHGUC', 'HGUC', 'ALTRE_NEOPLASIE'];

  var NC_VALIDI = { '<0.5': 1, '0.5-0.7': 1, '>=0.7': 1 };
  var NCEL_VALIDI = { '0': 1, sottoSoglia: 1, pariOSopraSoglia: 1 };
  var CAMPIONI_VALIDI = { spontanea: 1, cateterismo: 1, washing: 1, alteVie: 1 };
  var OSCURAMENTO_VALIDI = { 'assente-lieve': 1, moderato: 1, severo: 1 };
  var UROTELIALI_VALIDI = { adeguate: 1, scarse: 1, assenti: 1 };
  var NONUROT_VALIDI = { no: 1, possibile: 1, si: 1 };
  var NOTA_POSSIBILE = (typeof TPS_DATA !== 'undefined' ? TPS_DATA
    : (typeof require !== 'undefined' ? require('./tps-data.js') : {})).notaPossibileNonUroteliale;
  // Ipercromasia graduata (TPS): 'lieve' = lieve-moderata (criterio solo per AUC),
  // 'severa' = moderata-severa (criterio per l'asse di alto grado). true e' accettato
  // per retrocompatibilita' ed equivale a 'severa'; false/'' = assente.
  var IPER_VALIDI = { lieve: 1, severa: 1 };

  function iperGrado(v) {
    if (v === true || v === 'severa') return 'severa';
    if (v === 'lieve') return 'lieve';
    return null;
  }

  // Rifiuta esplicitamente enum malformati: meglio un errore visibile che una
  // classificazione silenziosa verso la categoria più benigna. I campi assenti
  // (null/undefined) restano ammessi e ricadono sui default.
  function validaInput(input) {
    if (input.ncRatio != null && !NC_VALIDI[input.ncRatio])
      throw new RangeError('ncRatio non valido: ' + JSON.stringify(input.ncRatio));
    if (input.nCellule != null && !NCEL_VALIDI[input.nCellule])
      throw new RangeError('nCellule non valido: ' + JSON.stringify(input.nCellule));
    if (input.campione != null && !CAMPIONI_VALIDI[input.campione])
      throw new RangeError('campione non valido: ' + JSON.stringify(input.campione));
    if (input.celluleUroteliali != null && input.celluleUroteliali !== '' && !UROTELIALI_VALIDI[input.celluleUroteliali])
      throw new RangeError('celluleUroteliali non valido: ' + JSON.stringify(input.celluleUroteliali));
    if (input.neoplasiaNonUroteliale != null && input.neoplasiaNonUroteliale !== '' && !NONUROT_VALIDI[input.neoplasiaNonUroteliale])
      throw new RangeError('neoplasiaNonUroteliale non valido: ' + JSON.stringify(input.neoplasiaNonUroteliale));
    if (input.oscuramento != null && !OSCURAMENTO_VALIDI[input.oscuramento])
      throw new RangeError('oscuramento non valido: ' + JSON.stringify(input.oscuramento));
    // Cellule uroteliali assenti e popolazione uroteliale atipica sono mutuamente
    // esclusive (indicazione di Filippo): l'interfaccia lo impedisce, l'API lo rifiuta.
    // Eccezione: con neoplasia non uroteliale "si" gli stessi campi descrivono le
    // cellule NON uroteliali (es. metastasi in un campione senza cellule uroteliali).
    if (input.celluleUroteliali === 'assenti' && input.nCellule != null && input.nCellule !== '0' &&
        statoNonUroteliale(input) !== 'si')
      throw new RangeError('celluleUroteliali "assenti" incompatibile con nCellule ' + JSON.stringify(input.nCellule));
    var ip = input.caratteri && input.caratteri.ipercromasia;
    if (typeof ip === 'string' && ip !== '' && !IPER_VALIDI[ip])
      throw new RangeError('ipercromasia non valida: ' + JSON.stringify(ip));
  }

  // Cellule uroteliali: 'adeguate' | 'scarse' | 'assenti' (assenti o non valutabili).
  // Il vecchio campo booleano cellularitaAdeguata === false equivale a 'scarse'.
  function statoUroteliali(input) {
    if (input.celluleUroteliali) return input.celluleUroteliali;
    return input.cellularitaAdeguata === false ? 'scarse' : 'adeguate';
  }

  // Neoplasia non uroteliale: 'no' | 'possibile' | 'si'.
  //   'si'        = morfologia non uroteliale ("non mi pare un HGUC") → ALTRE_NEOPLASIE
  //   'possibile' = carcinoma di alto grado di origine da definire ("mi pare HGUC, ma
  //                 servono storia e imaging") → categoria dai criteri + nota
  // Il vecchio booleano reperti.nonUroteliale === true equivale a 'si'.
  function statoNonUroteliale(input) {
    if (input.neoplasiaNonUroteliale) return input.neoplasiaNonUroteliale;
    return (input.reperti && input.reperti.nonUroteliale) ? 'si' : 'no';
  }

  // Criteri di adeguatezza non soddisfatti (oscuramento severo o cellule uroteliali
  // scarse/assenti): rilevanti solo in assenza di atipie (regola 4).
  function campioneInadeguato(input) {
    return input.oscuramento === 'severo' || statoUroteliali(input) !== 'adeguate';
  }

  // Soglia quantitativa ORIENTATIVA tra SHGUC e HGUC. Valori da TPS 1.0
  // (5–10 cellule basse vie, >=10 alte vie); TPS 2.0 riconosce dati insufficienti
  // e non impone un cutoff rigido. Usata solo per testi di aiuto, mai per classificare.
  function sogliaOrientativa(campione) {
    if (campione === 'alteVie')
      return 'Orientativo: ≥10 cellule diagnostiche nelle alte vie (TPS 1.0). TPS 2.0 non fissa un cutoff rigido.';
    return 'Orientativo: ~5–10 cellule diagnostiche nelle basse vie (TPS 1.0). TPS 2.0 non fissa un cutoff rigido.' +
      (campione === 'cateterismo' || campione === 'washing'
        ? ' Campione strumentato: maggiore cautela prima di HGUC.' : '');
  }

  function elencoCriteri(caratteri) {
    var c = [];
    var g = iperGrado(caratteri.ipercromasia);
    if (g) c.push(g === 'severa' ? 'ipercromasia moderata-severa' : 'ipercromasia lieve-moderata');
    if (caratteri.membranaIrregolare) c.push('membrana nucleare irregolare');
    if (caratteri.cromatinaGrossolana) c.push('cromatina grossolana');
    return c.join(' + ');
  }

  // 'assenti' | 'parziali' | 'completi'
  // completi = almeno due dei tre criteri di ALTO GRADO (TPS 2.0): ipercromasia
  // moderata-severa, membrana irregolare, cromatina grossolana. L'ipercromasia non
  // e' obbligatoria (esistono HGUC ipo-/normocromatici), ma quella lieve-moderata
  // conta solo come criterio di AUC, non di alto grado.
  function criteriLevel(caratteri) {
    caratteri = caratteri || {};
    var g = iperGrado(caratteri.ipercromasia);
    var memb = !!caratteri.membranaIrregolare;
    var crom = !!caratteri.cromatinaGrossolana;
    if (!g && !memb && !crom) return 'assenti';
    if (Number(g === 'severa') + Number(memb) + Number(crom) >= 2) return 'completi';
    return 'parziali';
  }

  function classify(input) {
    input = input || {};
    validaInput(input);

    var caratteri = input.caratteri || {};
    var reperti = input.reperti || {};
    var crit = criteriLevel(caratteri);
    var nCel = input.nCellule || '0';
    var nc = input.ncRatio || '<0.5';

    var out = {
      categoria: null,
      qualificatore: null,
      motivazione: [],
      alert: [],
      promemoria: []
    };

    // Regola 1 — morfologia non uroteliale
    if (statoNonUroteliale(input) === 'si') {
      out.categoria = 'ALTRE_NEOPLASIE';
      out.motivazione.push('Cellule neoplastiche non uroteliali' +
        (input.nonUrotelialeTipo ? ' (' + input.nonUrotelialeTipo + ')' : ''));
      // "Si'" ha la precedenza sui criteri nucleari (dichiarazione del citopatologo),
      // ma se la popolazione inserita soddisfa N/C >= 0,7 e i criteri di alto grado
      // l'incertezza HGUC vs altra neoplasia e' reale: avviso SOLO a schermo, nessuna
      // riclassificazione automatica e nessun testo nel referto.
      if (nCel !== '0' && nc === '>=0.7' && crit === 'completi') {
        out.alert.push({
          tipo: 'origineIncerta',
          messaggio: 'Indicata morfologia non uroteliale, ma N/C ≥ 0,7 e i criteri nucleari di alto grado sono completi. Se il dubbio è tra HGUC e altra neoplasia, valutare “Possibile”: categoria dai criteri (SHGUC/HGUC) con nota sull’origine da definire.',
          azioneSuggerita: null,
          soloUI: true
        });
      }
      return finalize(out, reperti, input);
    }

    // Criteri di adeguatezza (usati dalla regola 4, solo in assenza di atipie).
    var severo = input.oscuramento === 'severo';
    var uro = statoUroteliali(input);
    var inadeguato = campioneInadeguato(input);

    // Senza popolazione atipica (nCellule = 0) i rami di alto grado e AUC non si applicano.
    var popolazioneAtipica = nCel !== '0';

    // Regole 2–3 — asse di alto grado. Il confine SHGUC/HGUC e' quantitativo
    // (sotto/sopra soglia per HGUC), ma SHGUC accoglie anche cellule con criteri
    // completi la cui valutazione e' limitata da degenerazione/preservazione
    // subottimale: in quel caso HGUC e' bloccato indipendentemente dal numero.
    if (popolazioneAtipica && nc === '>=0.7' && crit === 'completi') {
      var criteriTxt = elencoCriteri(caratteri);
      var degenerate = !!input.celluleDegenerate;
      if (nCel === 'pariOSopraSoglia' && !degenerate) {
        out.categoria = 'HGUC';
        out.motivazione.push('N/C ≥ 0.7', criteriTxt,
          'cellule diagnostiche sopra la soglia quantitativa per HGUC');
        if (input.campione === 'cateterismo' || input.campione === 'washing')
          out.promemoria.push('Campione strumentato: escludere gruppi di cellule basali/intermedie e artefatti da strumentazione prima di confermare HGUC.');
      } else {
        out.categoria = 'SHGUC';
        out.motivazione.push('N/C ≥ 0.7', criteriTxt);
        if (degenerate)
          out.motivazione.push('cellule diagnostiche degenerate / preservazione subottimale → SHGUC anziché HGUC' +
            (nCel === 'pariOSopraSoglia' ? ' (anche se numerose)' : ''));
        else
          out.motivazione.push('cellule diagnostiche sotto la soglia quantitativa per HGUC → SHGUC');
      }
    }

    // Regola 5 — cellule uroteliali atipiche (AUC). Richiede popolazione atipica.
    if (!out.categoria && popolazioneAtipica) {
      if (nc === '0.5-0.7' && crit !== 'assenti') {
        out.categoria = 'AUC';
        out.motivazione.push('N/C 0.5–0.7 con almeno un criterio nucleare');
      } else if (nc === '>=0.7' && crit === 'parziali') {
        out.categoria = 'AUC';
        out.motivazione.push('N/C ≥ 0.7 ma criteri nucleari incompleti');
        out.alert.push({
          tipo: 'criteriParziali',
          messaggio: 'N/C ≥ 0.7 con criteri nucleari di alto grado incompleti (l’ipercromasia lieve-moderata non conta per l’alto grado): considerare SHGUC secondo giudizio se l’atipia è marcata.',
          azioneSuggerita: 'SHGUC'
        });
      } else if (nc === '>=0.7' && crit === 'assenti' && !inadeguato) {
        out.promemoria.push('N/C elevato isolato: non sufficiente per AUC; escludere cellule basali, strumentazione e degenerazione.');
      }
    }

    // Regola 4 — non diagnostico. Fonte: The Paris System for Reporting Urinary
    // Cytology, 2nd ed. (Wojcik EM, Kurtycz DFI, Rosenthal DL, eds. Springer 2022),
    // cap. 2 "Adequacy of Urine Specimens", algoritmo di adeguatezza (Fig. 2.1): il
    // primo nodo e' "Presence of any atypical, suspicious, or malignant cells?". Se si'
    // (AUC, SHGUC, HGUC, altre neoplasie) il campione e' adeguato per definizione,
    // qualunque siano volume, cellularita' o oscuramento; solo in assenza di atipie si
    // applicano i criteri di adeguatezza, che separano NHGUC (e LGUN) da ND.
    // Se oscuramento o degenerazione impediscono di stabilire se le cellule siano
    // atipiche, il citopatologo non seleziona AUC a monte e il caso resta ND.
    if (!out.categoria && inadeguato) {
      out.categoria = 'NON_DIAGNOSTICO';
      out.motivazione.push(severo
        ? 'Valutazione compromessa da elementi oscuranti'
        : uro === 'assenti'
          ? 'Cellule uroteliali assenti o non valutabili'
          : 'Cellularità uroteliale insufficiente per la valutazione');
    }

    // Regola 6 — LGUN non e' piu' una categoria autonoma in TPS 2.0. Un autentico
    // asse fibrovascolare con cellule blande puo' essere segnalato sotto NHGUC anche
    // nei campioni strumentati, con la dovuta cautela morfologico-clinica.
    if (!out.categoria && reperti.papillareFibrovascolare) {
      out.categoria = 'NHGUC';
      out.qualificatore = 'LGUN';
      out.motivazione.push('Frammenti papillari con autentico asse fibrovascolare e citologia di basso grado');
      if (input.campione !== 'spontanea')
        out.promemoria.push('Campione strumentato: distinguere un autentico asse fibrovascolare dai cluster pseudopapillari di cellule uroteliali benigne da trauma meccanico della strumentazione; correlare con il quadro endoscopico.');
    }

    // Regola 7 — default
    if (!out.categoria) {
      out.categoria = 'NHGUC';
      out.motivazione.push('Assenza di criteri per AUC o categoria superiore');
    }

    return finalize(out, reperti, input);
  }

  // finalize: aggiunge SOLO alert — non modifica mai la categoria.
  function finalize(out, reperti, input) {
    var atipica = out.categoria === 'AUC' || out.categoria === 'SHGUC' || out.categoria === 'HGUC';

    if ((reperti.polyoma || reperti.effettoTerapia) && atipica) {
      out.alert.push({
        tipo: 'confondente',
        messaggio: 'Polyomavirus/decoy cells o effetto terapia segnalati: possibile mimica di HGUC. ' +
                   'Il confondente può coesistere con un carcinoma vero.',
        // Un gradino sotto la categoria proposta; mai automatico. Da AUC il gradino
        // sotto e' NHGUC solo se il campione soddisfa i criteri di adeguatezza: se le
        // atipie sono riferite al confondente si torna al secondo nodo dell'algoritmo
        // TPS 2.0 (cap. 2, Fig. 2.1) e un campione inadeguato non valida un negativo
        // → ND (indicazione di Filippo).
        azioneSuggerita: out.categoria === 'HGUC' ? 'SHGUC' : (out.categoria === 'SHGUC' ? 'AUC'
          : (campioneInadeguato(input) ? 'NON_DIAGNOSTICO' : 'NHGUC'))
      });
    }

    if (reperti.litiasi) {
      out.alert.push({
        tipo: 'litiasi',
        messaggio: 'Litiasi segnalata: possibili atipie reattive/degenerative da correlare.',
        azioneSuggerita: null
      });
    }

    // "Possibile carcinoma di alto grado, origine da definire": la categoria resta
    // quella dei criteri. Con SHGUC/HGUC calcolato la nota entra nei promemoria
    // (stessa posizione di prima); buildReferto la toglie o la aggiunge se una
    // riclassificazione manuale cambia la categoria finale. Altrimenti avviso solo-UI.
    if (statoNonUroteliale(input) === 'possibile') {
      if (out.categoria === 'SHGUC' || out.categoria === 'HGUC') {
        out.promemoria.push(NOTA_POSSIBILE);
      } else {
        out.alert.push({
          tipo: 'possibileIncoerente',
          messaggio: 'Indicato “possibile carcinoma di alto grado, origine da definire”, ma N/C e criteri inseriti non raggiungono SHGUC: rivedere i criteri o la scelta.',
          azioneSuggerita: null,
          soloUI: true
        });
      }
    }

    if (reperti.squamoseAtipiche)
      out.promemoria.push('Cellule squamose atipiche: descrivere separatamente; non includere nella categoria AUC.');
    if (reperti.ghiandolariAtipiche)
      out.promemoria.push('Cellule ghiandolari atipiche: descrivere separatamente; non includere nella categoria AUC.');

    return out;
  }

  var api = { CATEGORIE: CATEGORIE, criteriLevel: criteriLevel, statoUroteliali: statoUroteliali, statoNonUroteliale: statoNonUroteliale, sogliaOrientativa: sogliaOrientativa, classify: classify };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.TPS = root.TPS || {}; for (var k in api) root.TPS[k] = api[k]; }
})(typeof self !== 'undefined' ? self : this);
