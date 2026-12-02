;(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var LS_TEMA = 'paris.tema';

  // origine/alertTipo: categoria morfologica e alert da cui e' nata la scelta
  // manuale; servono a invalidarla se il quadro cambia (TPS.sceltaManualeValida).
  var stato = { manualCategory: null, manualReason: '', origine: null, alertTipo: null, avvisoAnnullata: false,
    // refertoManuale: il testo e' stato modificato a mano e non va sovrascritto in silenzio.
    refertoManuale: false,
    // avvisi delle correzioni automatiche, per id del campo corretto: restano a
    // schermo finche' l'utente non cambia quel campo o non avvia un nuovo caso.
    avvisiVincoli: {} };
  function azzeraManuale() {
    stato.manualCategory = null; stato.manualReason = ''; stato.origine = null; stato.alertTipo = null;
  }

  // ── Tema ───────────────────────────────────────────────
  function applicaTema(t) {
    document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
    try { localStorage.setItem(LS_TEMA, t); } catch (e) {}
  }
  applicaTema((function () { try { return localStorage.getItem(LS_TEMA) || 'light'; } catch (e) { return 'light'; } })());
  $('theme-toggle').addEventListener('click', function () {
    applicaTema(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  // ── Bigino criteri TPS (pannello a comparsa) ───────────
  var bigino = $('bigino');
  function toggleBigino(force) {
    var open = force != null ? force : !bigino.classList.contains('open');
    bigino.classList.toggle('open', open);
    bigino.setAttribute('aria-hidden', open ? 'false' : 'true');
    // inert: da chiuso il pannello non riceve focus ne' click (tasto Tab incluso).
    if (open) bigino.removeAttribute('inert'); else bigino.setAttribute('inert', '');
  }
  $('btn-bigino').addEventListener('click', function () { toggleBigino(); });
  $('btn-bigino-close').addEventListener('click', function () { toggleBigino(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggleBigino(false); });

  // Unisce una lista in italiano: "a", "a e b", "a, b e c".
  function joinIt(a) {
    if (a.length < 2) return a[0] || '';
    return a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
  }

  // Cause dell'oscuramento: checkbox multiple + campo "altro" → stringa unica.
  var CAUSE_OSC = [
    ['osc-sangue', 'sangue'],
    ['osc-flogosi', 'flogosi'],
    ['osc-cristalli', 'cristalli'],
    ['osc-batteri', 'abbondante flora batterica'],
    ['osc-conservazione', 'scarsa conservazione/citolisi'],
    ['osc-degenerazione', 'degenerazione']
  ];
  function causeOscuramento() {
    var l = CAUSE_OSC.filter(function (x) { return $(x[0]).checked; }).map(function (x) { return x[1]; });
    var altro = $('osc-altro').value.trim();
    if (altro) l.push(altro);
    return joinIt(l);
  }

  // ── Lettura form → input per classify ─────────────────
  function leggiInput() {
    return {
      campione: $('campione').value,
      celluleUroteliali: $('celluleUroteliali').value,
      oscuramento: $('oscuramento').value,
      oscuramentoCausa: causeOscuramento(),
      ncRatio: $('ncRatio').value,           // i value dell'option sono già '<0.5' / '0.5-0.7' / '>=0.7'
      caratteri: {
        ipercromasia: $('car-ipercromasia').value || false,
        membranaIrregolare: $('car-membrana').checked,
        cromatinaGrossolana: $('car-cromatina').checked
      },
      nCellule: $('nCellule').value,
      celluleDegenerate: $('celluleDegenerate').checked,
      reperti: {
        papillareFibrovascolare: $('rep-papillare').checked,
        squamoseAtipiche: $('rep-squamose').checked,
        ghiandolariAtipiche: $('rep-ghiandolari').checked,
        polyoma: $('rep-polyoma').checked,
        effettoTerapia: $('rep-terapia').checked,
        litiasi: $('rep-litiasi').checked
      },
      neoplasiaNonUroteliale: $('neoplasiaNonUroteliale').value,
      nonUrotelialeTipo: $('nonUrotelialeTipo').value.trim()
    };
  }

  // ── Vincoli UI tra campi (assenti/atipia, criteri/nCellule, tipo/neoplasia) ──
  // Campi di atipia uroteliale: mutuamente esclusivi con "Cellule uroteliali = Assenti".
  var CAMPI_ATIPIA = ['ncRatio', 'car-ipercromasia', 'car-membrana', 'car-cromatina', 'nCellule', 'celluleDegenerate'];
  var VALORE_NEUTRO = { ncRatio: '<0.5', 'car-ipercromasia': '', nCellule: '0' };

  // Ogni correzione automatica viene detta a schermo (#avviso-vincoli).
  function sincronizzaVincoli(input) {
    var cambiato = false;
    // Con neoplasia non uroteliale "Sì" i campi descrivono le cellule non uroteliali: restano attivi.
    var assenti = $('celluleUroteliali').value === 'assenti' && $('neoplasiaNonUroteliale').value !== 'si';
    var azzerati = false;
    CAMPI_ATIPIA.forEach(function (id) {
      var el = $(id);
      if (assenti) {
        if (el.type === 'checkbox') { if (el.checked) { el.checked = false; azzerati = true; } }
        else if (el.value !== VALORE_NEUTRO[id]) { el.value = VALORE_NEUTRO[id]; azzerati = true; }
      }
      el.disabled = assenti;
    });
    if (azzerati) {
      stato.avvisiVincoli.celluleUroteliali = 'Cellule uroteliali “Assenti”: i campi di atipia uroteliale sono stati azzerati e disattivati (restano attivi con neoplasia non uroteliale “Sì”).';
      delete stato.avvisiVincoli.nCellule;   // la correzione precedente su nCellule non vale piu'
      cambiato = true;
      // i criteri appena azzerati non devono far scattare la regola su nCellule
      input = leggiInput();
    }
    // Tipo di neoplasia scritto con scelta ancora "No": vale come "Sì", per non
    // perdere in silenzio il tipo indicato. Da "Possibile" non si cambia.
    if (input.nonUrotelialeTipo && $('neoplasiaNonUroteliale').value === 'no') {
      $('neoplasiaNonUroteliale').value = 'si';
      stato.avvisiVincoli.neoplasiaNonUroteliale = '“Neoplasia non uroteliale” impostata su “Sì” perché è stato indicato il tipo di neoplasia.';
      cambiato = true;
    }
    var qualcheCriterio = input.caratteri.ipercromasia || input.caratteri.membranaIrregolare || input.caratteri.cromatinaGrossolana;
    if (qualcheCriterio && $('nCellule').value === '0') {
      $('nCellule').value = 'sottoSoglia';
      stato.avvisiVincoli.nCellule = 'Numero di cellule portato da “Nessuna” a “Sotto la soglia” perché è stato indicato un criterio nucleare.';
      cambiato = true;
    }
    var msg = Object.keys(stato.avvisiVincoli).map(function (k) { return stato.avvisiVincoli[k]; });
    var av = $('avviso-vincoli');
    av.textContent = msg.join(' ');
    av.hidden = msg.length === 0;
    return cambiato;
  }

  function etichettaSoglia(input) {
    $('hint-soglia').textContent = TPS.sogliaOrientativa(input.campione) +
      ' Integrare intensità dell’atipia e contesto clinico.';
  }

  function hintCampione(input) {
    var strumentato = input.campione !== 'spontanea';
    $('hint-campione').textContent = strumentato
      ? 'Adeguatezza orientativa: >20 cellule uroteliali/10 HPF; 10–20 limitato; <10 non diagnostico. Non sovrastimare aggregati da strumentazione.'
      : 'Adeguatezza orientativa: volume >25 mL con ThinPrep o >30 mL con SurePath.';
  }

  // ── Render risultato ─────────────────────────────────
  function render(input, result) {
    var estesa = TPS_DATA.categoriaEstesa[stato.manualCategory || result.categoria] || (stato.manualCategory || result.categoria);
    $('risultato-categoria').textContent = estesa;
    if (result.qualificatore === 'LGUN' && !stato.manualCategory) {
      var b = document.createElement('span'); b.className = 'badge'; b.textContent = 'qualificatore LGUN';
      $('risultato-categoria').appendChild(b);
    }

    var ul = $('risultato-motivazione'); ul.innerHTML = '';
    result.motivazione.forEach(function (m) { var li = document.createElement('li'); li.textContent = m; ul.appendChild(li); });

    var ab = $('risultato-alert'); ab.innerHTML = '';
    result.alert.forEach(function (a) {
      // Dopo una riclassificazione manuale a SHGUC/HGUC, "Possibile" diventa coerente.
      if (a.tipo === 'possibileIncoerente' && TPS.possibileCoerente(input, stato.manualCategory)) return;
      var d = document.createElement('div');
      d.className = 'alert' + (a.tipo === 'confondente' ? ' confondente' : '');
      d.textContent = a.messaggio;
      // Il bottone e' guidato da azioneSuggerita, non dal tipo di alert: cosi'
      // l'elevazione proposta da 'criteriParziali' (-> SHGUC) e' realmente
      // eseguibile, e non solo enunciata. Il declassamento resta uno dei due versi.
      if (a.azioneSuggerita && !stato.manualCategory) {
        var motivo = TPS.motivoRiclassifica(a, input);
        var btn = document.createElement('button');
        btn.textContent = 'Riclassifica manualmente come ' +
          (a.azioneSuggerita === 'NON_DIAGNOSTICO' ? 'Non diagnostico (ND)' : a.azioneSuggerita) +
          (motivo ? ' — ' + motivo : '');
        btn.addEventListener('click', function () {
          stato.manualCategory = a.azioneSuggerita;
          stato.manualReason = motivo;
          stato.origine = result.categoria;
          stato.alertTipo = a.tipo;
          aggiorna();
        });
        d.appendChild(document.createElement('br'));
        d.appendChild(btn);
      }
      ab.appendChild(d);
    });
    if (stato.manualCategory) {
      var undo = document.createElement('button');
      undo.textContent = 'Annulla riclassificazione manuale';
      undo.addEventListener('click', function () { azzeraManuale(); aggiorna(); });
      ab.appendChild(undo);
    }
    if (stato.avvisoAnnullata) {
      var av = document.createElement('div');
      av.className = 'alert';
      av.textContent = 'Riclassificazione manuale annullata: sono cambiati la categoria morfologica, l’alert che la proponeva o il motivo. Rivalutare.';
      ab.appendChild(av);
    }

    var pb = $('risultato-promemoria'); pb.innerHTML = '';
    // A schermo i promemoria seguono la stessa regola del referto per la nota "Possibile".
    var notaPoss = TPS_DATA.notaPossibileNonUroteliale;
    var vuoleNota = TPS.possibileCoerente(input, stato.manualCategory || result.categoria);
    var prom = result.promemoria.filter(function (p) { return p !== notaPoss || vuoleNota; });
    if (vuoleNota && prom.indexOf(notaPoss) === -1) prom.push(notaPoss);
    prom.forEach(function (p) { var d = document.createElement('div'); d.className = 'alert'; d.textContent = p; pb.appendChild(d); });
  }

  // ── Ciclo di aggiornamento ───────────────────────────
  function aggiorna() {
    var input = leggiInput();
    if (sincronizzaVincoli(input)) input = leggiInput();
    etichettaSoglia(input);
    hintCampione(input);
    var result = TPS.classify(input);
    stato.avvisoAnnullata = false;
    if (stato.manualCategory && !TPS.sceltaManualeValida(stato, input, result)) {
      azzeraManuale();
      stato.avvisoAnnullata = true;
    }
    render(input, result);
    var testo = TPS.buildReferto(input, result, {
      manualCategory: stato.manualCategory,
      manualReason: stato.manualReason,
      applicaLGUN: true
    });
    scriviReferto(testo, false);
  }

  // Il referto modificato a mano non viene sovrascritto in silenzio: se i reperti
  // cambiano, resta com'e' e compare l'avviso con il pulsante per rigenerarlo.
  var ultimoGenerato = '';
  var generatoAllaModifica = '';   // referto generato nel momento della modifica manuale
  function scriviReferto(testo, forza) {
    ultimoGenerato = testo;
    if (stato.refertoManuale && !forza) {
      if ($('referto').value === testo) {
        // il testo a mano coincide con quello generato: nessuna modifica da proteggere
        stato.refertoManuale = false;
        $('avviso-referto').hidden = true;
      } else {
        // avviso solo se i reperti hanno davvero cambiato il referto generato
        $('avviso-referto').hidden = testo === generatoAllaModifica;
      }
      return;
    }
    stato.refertoManuale = false;
    $('referto').value = testo;
    $('avviso-referto').hidden = true;
  }
  $('referto').addEventListener('input', function () {
    if (!stato.refertoManuale) generatoAllaModifica = ultimoGenerato;
    stato.refertoManuale = $('referto').value !== ultimoGenerato;
  });
  $('btn-rigenera').addEventListener('click', function () { scriviReferto(ultimoGenerato, true); });

  // ── Eventi ───────────────────────────────────────────
  ['campione','celluleUroteliali','oscuramento','ncRatio',
   'osc-sangue','osc-flogosi','osc-cristalli','osc-batteri','osc-conservazione','osc-degenerazione','osc-altro',
   'car-ipercromasia','car-membrana','car-cromatina','nCellule','celluleDegenerate',
   'rep-papillare','rep-squamose','rep-ghiandolari','neoplasiaNonUroteliale','rep-polyoma','rep-terapia','rep-litiasi',
   'nonUrotelialeTipo'].forEach(function (id) {
    var el = $(id);
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', function () {
      // L'utente ha toccato un campo corretto in automatico: il relativo avviso non serve piu'.
      delete stato.avvisiVincoli[id];
      aggiorna();
    });
  });

  $('btn-nuovo-caso').addEventListener('click', function () {
    $('form-panel').querySelectorAll('input[type=text]').forEach(function (i) { i.value = ''; });
    $('form-panel').querySelectorAll('input[type=checkbox]').forEach(function (c) { c.checked = false; });
    $('campione').value = 'spontanea';
    $('celluleUroteliali').value = 'adeguate';
    $('neoplasiaNonUroteliale').value = 'no';
    $('oscuramento').value = 'assente-lieve';
    $('ncRatio').value = '<0.5';
    $('car-ipercromasia').value = '';
    $('nCellule').value = '0';
    azzeraManuale();
    stato.refertoManuale = false;
    stato.avvisiVincoli = {};
    aggiorna();
  });

  // Copia con esito SEMPRE visibile: senza catch, un rifiuto della Clipboard API
  // (contesto non sicuro, es. apertura via file://) lasciava il bottone invariato e
  // l'utente incollava il referto precedente credendo di avere quello nuovo.
  function esitoCopia(msg) {
    var b = $('btn-copia');
    b.textContent = msg;
    setTimeout(function () { b.textContent = 'Copia negli appunti'; }, 2500);
  }
  function copiaFallback(testo) {
    var ta = document.createElement('textarea');
    ta.value = testo;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  $('btn-copia').addEventListener('click', function () {
    var testo = $('referto').value;
    var fallback = function () {
      esitoCopia(copiaFallback(testo) ? 'Copiato ✓' : 'Copia non riuscita — seleziona e copia a mano');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(testo).then(function () { esitoCopia('Copiato ✓'); }, fallback);
    } else {
      fallback();
    }
  });

  $('btn-scarica').addEventListener('click', function () {
    var blob = new Blob([$('referto').value], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'referto-citologia-urinaria.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    // revoca differita: revocare in modo sincrono puo' abortire il download.
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 100);
  });

  var elVer = $('app-version');
  if (elVer) elVer.textContent = 'v' + (TPS_DATA.versione || '?');

  aggiorna();
})();
