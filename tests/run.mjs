// Runner dei test — nessun framework. Exit code 0 = tutto verde, 1 = almeno un fallimento.
// Esecuzione:  node tests/run.mjs   (oppure: npm test)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const { classify } = require('../classifier.js');
const { buildReferto } = require('../referto.js');

let pass = 0, fail = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) { pass++; }
  else { fail++; failures.push(name + (detail ? ` — ${detail}` : '')); }
}
function eq(name, actual, expected) {
  check(name, actual === expected, `atteso ${JSON.stringify(expected)}, ottenuto ${JSON.stringify(actual)}`);
}
function section(t) { console.log(`\n• ${t}`); }

// ─────────────────────────────────────────────────────────────
// I casi vengono aggiunti nei task successivi.
// ─────────────────────────────────────────────────────────────

const { criteriLevel } = require('../classifier.js');

section('criteriLevel');
eq('nessun criterio → assenti', criteriLevel({}), 'assenti');
eq('solo ipercromasia → parziali', criteriLevel({ ipercromasia: true }), 'parziali');
eq('ipercromasia + membrana → completi', criteriLevel({ ipercromasia: true, membranaIrregolare: true }), 'completi');
eq('ipercromasia + cromatina → completi', criteriLevel({ ipercromasia: true, cromatinaGrossolana: true }), 'completi');
eq('membrana + cromatina senza ipercromasia → completi', criteriLevel({ membranaIrregolare: true, cromatinaGrossolana: true }), 'completi');

// scorciatoia per costruire input completi con default sensati
function inp(over = {}) {
  return Object.assign({
    campione: 'spontanea',
    cellularitaAdeguata: true,
    oscuramento: 'assente-lieve',
    oscuramentoCausa: '',
    ncRatio: '<0.5',
    caratteri: {},
    nCellule: '0',
    reperti: {},
    nonUrotelialeTipo: ''
  }, over);
}
function hasAlert(res, tipo) { return res.alert.some(a => a.tipo === tipo); }

section('classify — asse alto grado');

// 1 — SHGUC
eq('#1 SHGUC', classify(inp({
  ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'sottoSoglia'
})).categoria, 'SHGUC');

// 2 — HGUC
eq('#2 HGUC', classify(inp({
  ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'pariOSopraSoglia'
})).categoria, 'HGUC');

// 3 — AUC + alert criteriParziali (solo ipercromasia)
const r3 = classify(inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: true }, nCellule: 'pariOSopraSoglia' }));
eq('#3 categoria', r3.categoria, 'AUC');
check('#3 alert criteriParziali', hasAlert(r3, 'criteriParziali'));

// 4 — due criteri su tre bastano anche senza ipercromasia
const r4 = classify(inp({ ncRatio: '>=0.7', caratteri: { membranaIrregolare: true, cromatinaGrossolana: true }, nCellule: 'sottoSoglia' }));
eq('#4 categoria', r4.categoria, 'SHGUC');
check('#4 nessun alert criteriParziali', !hasAlert(r4, 'criteriParziali'));

// 5 — AUC (N/C 0.5-0.7 + 1 criterio)
eq('#5 AUC', classify(inp({ ncRatio: '0.5-0.7', caratteri: { ipercromasia: true }, nCellule: 'sottoSoglia' })).categoria, 'AUC');

// 6 — N/C elevato isolato non basta per AUC
eq('#6 NHGUC', classify(inp({ ncRatio: '>=0.7', caratteri: {}, nCellule: 'sottoSoglia' })).categoria, 'NHGUC');

// 7 — nCellule 0 → nessuna popolazione atipica → NHGUC
eq('#7 NHGUC (nCellule 0)', classify(inp({ ncRatio: '>=0.7', caratteri: {}, nCellule: '0' })).categoria, 'NHGUC');

// 17 — ALTRE_NEOPLASIE
eq('#17 ALTRE_NEOPLASIE', classify(inp({ reperti: { nonUroteliale: true }, nonUrotelialeTipo: 'adenocarcinoma' })).categoria, 'ALTRE_NEOPLASIE');

// 18 — N/C <0.5, nessun criterio → NHGUC
eq('#18 NHGUC', classify(inp({ ncRatio: '<0.5', caratteri: {}, nCellule: 'sottoSoglia' })).categoria, 'NHGUC');

// forma dell'output
const rShape = classify(inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'sottoSoglia' }));
check('output ha array motivazione', Array.isArray(rShape.motivazione));
check('output ha array alert', Array.isArray(rShape.alert));
check('output ha array promemoria', Array.isArray(rShape.promemoria));
eq('output qualificatore default null', rShape.qualificatore, null);

section('classify — LGUN / non diagnostico / NHGUC');

// 10 — LGUN qualificatore, campione non strumentato
const r10 = classify(inp({ campione: 'spontanea', reperti: { papillareFibrovascolare: true } }));
eq('#10 categoria NHGUC', r10.categoria, 'NHGUC');
eq('#10 qualificatore LGUN', r10.qualificatore, 'LGUN');

// 11 — frammenti papillari in campione strumentato: niente qualificatore, promemoria
const r11 = classify(inp({ campione: 'washing', reperti: { papillareFibrovascolare: true } }));
eq('#11 categoria NHGUC', r11.categoria, 'NHGUC');
eq('#11 qualificatore LGUN', r11.qualificatore, 'LGUN');
check('#11 promemoria presente', r11.promemoria.length > 0);

// 14 — oscuramento severo, nessuna atipia → NON_DIAGNOSTICO
eq('#14 NON_DIAGNOSTICO', classify(inp({ oscuramento: 'severo' })).categoria, 'NON_DIAGNOSTICO');

// 15 — oscuramento severo ma quadro HGUC → HGUC (adeguato per definizione)
eq('#15 HGUC nonostante oscuramento', classify(inp({
  oscuramento: 'severo', ncRatio: '>=0.7',
  caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'pariOSopraSoglia'
})).categoria, 'HGUC');

// 16 — oscuramento moderato, quadro normale → NHGUC (moderato non è inadeguatezza)
eq('#16 NHGUC con oscuramento moderato', classify(inp({ oscuramento: 'moderato' })).categoria, 'NHGUC');

// cellularità non adeguata, nessuna atipia → NON_DIAGNOSTICO
eq('cellularità non adeguata → ND', classify(inp({ cellularitaAdeguata: false })).categoria, 'NON_DIAGNOSTICO');

// 20 — oscuramento severo + frammenti papillari → NON_DIAGNOSTICO ha precedenza su LGUN
const r20 = classify(inp({ oscuramento: 'severo', reperti: { papillareFibrovascolare: true } }));
eq('#20 ND prevale su LGUN (oscuramento severo)', r20.categoria, 'NON_DIAGNOSTICO');
eq('#20 nessun qualificatore', r20.qualificatore, null);

// 21 — cellularità insufficiente + frammenti papillari → NON_DIAGNOSTICO ha precedenza
eq('#21 ND prevale su LGUN (ipocellulare)',
  classify(inp({ cellularitaAdeguata: false, reperti: { papillareFibrovascolare: true } })).categoria, 'NON_DIAGNOSTICO');

// 22 — SICUREZZA: N/C ≥ 0.7 + criteriAssenti + pariOSopraSoglia NON deve diventare HGUC
eq('#22 criteriAssenti + molte cellule → NHGUC (non AUC/HGUC)',
  classify(inp({ ncRatio: '>=0.7', caratteri: {}, nCellule: 'pariOSopraSoglia' })).categoria, 'NHGUC');

// 23 — cateterismo + frammenti papillari → promemoria, nessun qualificatore
const r23 = classify(inp({ campione: 'cateterismo', reperti: { papillareFibrovascolare: true } }));
eq('#23 NHGUC', r23.categoria, 'NHGUC');
eq('#23 qualificatore LGUN', r23.qualificatore, 'LGUN');
check('#23 promemoria presente', r23.promemoria.length > 0);

// 24 — alte vie + frammenti papillari → strumentato: promemoria, nessun qualificatore
const r24 = classify(inp({ campione: 'alteVie', reperti: { papillareFibrovascolare: true } }));
eq('#24 NHGUC', r24.categoria, 'NHGUC');
eq('#24 qualificatore LGUN', r24.qualificatore, 'LGUN');
check('#24 promemoria presente', r24.promemoria.length > 0);

// 25 — enum malformato → errore esplicito, non classificazione silenziosa
check('#25 ncRatio malformato lancia RangeError', (() => {
  try { classify(inp({ ncRatio: '0.7' })); return false; }
  catch (e) { return e instanceof RangeError; }
})());
check('#25 campione malformato lancia RangeError', (() => {
  try { classify(inp({ campione: 'vescica' })); return false; }
  catch (e) { return e instanceof RangeError; }
})());

// 26 — oscuramento severo + morfologia AUC → AUC: un campione con cellule atipiche e'
// adeguato per definizione (TPS 2.0, cap. 2, Fig. 2.1). Fino alla 0.3.6 dava ND.
eq('#26 severo + morfologia AUC → AUC (TPS 2.0: atipie = adeguato)',
  classify(inp({ oscuramento: 'severo', ncRatio: '0.5-0.7', caratteri: { ipercromasia: true }, nCellule: 'sottoSoglia' })).categoria,
  'AUC');

// purezza: classify non muta l'input
const inMut = inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'sottoSoglia' });
const snap = JSON.stringify(inMut);
classify(inMut);
eq('classify non muta l’input', JSON.stringify(inMut), snap);

section('classify — alert confondenti, litiasi, soglia alte vie');

// 8 — SHGUC + effetto terapia → SHGUC invariato + alert confondente
const r8 = classify(inp({
  ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'sottoSoglia',
  reperti: { effettoTerapia: true }
}));
eq('#8 categoria invariata', r8.categoria, 'SHGUC');
check('#8 alert confondente', hasAlert(r8, 'confondente'));
eq('#8 azioneSuggerita', r8.alert.find(a => a.tipo === 'confondente').azioneSuggerita, 'AUC');

// 9 — HGUC + polyoma → HGUC invariato + alert confondente
const r9 = classify(inp({
  ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'pariOSopraSoglia',
  reperti: { polyoma: true }
}));
eq('#9 categoria invariata', r9.categoria, 'HGUC');
check('#9 alert confondente', hasAlert(r9, 'confondente'));

// 12 — alte vie + criteri completi + N/C >=0.7 + cellule tra 5 e 9 (sottoSoglia rispetto a 10) → SHGUC
const r12 = classify(inp({
  campione: 'alteVie', ncRatio: '>=0.7',
  caratteri: { ipercromasia: true, cromatinaGrossolana: true }, nCellule: 'sottoSoglia'
}));
eq('#12 SHGUC (soglia alte vie)', r12.categoria, 'SHGUC');

// 13 — come #12 ma cellule ≥ 10 → HGUC
const r13 = classify(inp({
  campione: 'alteVie', ncRatio: '>=0.7',
  caratteri: { ipercromasia: true, cromatinaGrossolana: true }, nCellule: 'pariOSopraSoglia'
}));
eq('#13 HGUC', r13.categoria, 'HGUC');

// 19 — AUC + litiasi → AUC + alert litiasi informativo
const r19 = classify(inp({ ncRatio: '0.5-0.7', caratteri: { ipercromasia: true }, nCellule: 'sottoSoglia', reperti: { litiasi: true } }));
eq('#19 AUC', r19.categoria, 'AUC');
check('#19 alert litiasi', hasAlert(r19, 'litiasi'));

// confondente NON deve comparire su categorie non atipiche
const rNoConf = classify(inp({ reperti: { polyoma: true } }));
check('nessun alert confondente su NHGUC', !hasAlert(rNoConf, 'confondente'));

const TPS_DATA = require('../tps-data.js');

section('tps-data');
['NON_DIAGNOSTICO', 'NHGUC', 'AUC', 'SHGUC', 'HGUC', 'ALTRE_NEOPLASIE'].forEach(k => {
  check('nome esteso per ' + k, typeof TPS_DATA.categoriaEstesa[k] === 'string' && TPS_DATA.categoriaEstesa[k].length > 0);
});
check('etichetta campione spontanea', TPS_DATA.campioneEsteso.spontanea === 'urina spontanea');
check('frase soglia alte vie presente', typeof TPS_DATA.fraseSogliaAlteVie === 'string' && /alte vie/i.test(TPS_DATA.fraseSogliaAlteVie));
check('frase LGUN presente', /basso grado/i.test(TPS_DATA.fraseQualificatoreLGUN));
check('frase cellularità insufficiente presente', /cellularità uroteliale insufficiente/i.test(TPS_DATA.fraseNonDiagnosticoPerCellularita));
check('frase "valutabile con limitazioni" presente', /valutabile, con limitazioni/i.test(TPS_DATA.fraseValutabileConLimitazioni('sangue')));

section('buildReferto');

const baseInp = inp({ campione: 'spontanea' });

// A — HGUC, oscuramento severo, cellule atipiche
const iA = inp({ campione: 'spontanea', oscuramento: 'severo', oscuramentoCausa: 'flogosi',
  ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'pariOSopraSoglia' });
const tA = buildReferto(iA, classify(iA), {});
check('A — frase "ma diagnostico"', /ma diagnostico per la presenza di cellule fortemente atipiche/.test(tA));

// B — SHGUC riclassificato manualmente ad AUC per polyomavirus
const iB = inp({ campione: 'spontanea', ncRatio: '>=0.7',
  caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'sottoSoglia', reperti: { polyoma: true } });
const tB = buildReferto(iB, classify(iB), { manualCategory: 'AUC', manualReason: 'polyomavirus' });
const righeB = tB.split('\n');
const idxCatB = righeB.findIndex(l => /secondo The Paris System \(TPS\) 2022\.$/.test(l));
eq('B — riga categoria = AUC', righeB[idxCatB], 'CELLULE UROTELIALI ATIPICHE (AUC) secondo The Paris System (TPS) 2022.');
check('B — Nota: riclassificazione manuale morfologica SHGUC → AUC',
  /riclassificata manualmente in Cellule uroteliali atipiche \(AUC\)/.test(tB) &&
  /categoria morfologica Sospetto per carcinoma uroteliale di alto grado \(SHGUC\)/.test(tB));

// C — NHGUC + qualificatore LGUN
const iC = inp({ campione: 'spontanea', reperti: { papillareFibrovascolare: true } });
const tC = buildReferto(iC, classify(iC), { applicaLGUN: true });
check('C — nota morfologica LGUN', /basso grado/i.test(tC) && /asse fibrovascolare/.test(tC));

// D — campione alte vie → frase soglia restrittiva
const iD = inp({ campione: 'alteVie', ncRatio: '>=0.7',
  caratteri: { ipercromasia: true, cromatinaGrossolana: true }, nCellule: 'sottoSoglia' });
const tD = buildReferto(iD, classify(iD), {});
check('D — nota interpretativa alte vie', /cutoff numerico assoluto/.test(tD));

// E — categoria semplice senza note → blocco "Nota:" assente
const iE = inp({ campione: 'spontanea' });
const tE = buildReferto(iE, classify(iE), {});
check('E — nessun blocco Nota', !/\nNota:/.test(tE));

// F — SHGUC da alte vie: testo contiene sia "SHGUC" sia la frase soglia
check('F — SHGUC presente', /SHGUC/.test(tD));
check('F — nota alte vie presente', /cutoff numerico assoluto/.test(tD));

// G — la riga categoria mostra la scelta senza "riclassificata"; la frase sta nella Nota
check('G — riga categoria senza "riclassificata"', !/riclassificat/i.test(righeB[idxCatB]));
check('G — frase citopatologo nella Nota', /Su valutazione del citopatologo/.test(tB));

// H — oscuramento moderato + categoria NHGUC → "Valutabile, con limitazioni", mai "Adeguato"
const iH = inp({ campione: 'spontanea', oscuramento: 'moderato', oscuramentoCausa: 'flogosi' });
const tH = buildReferto(iH, classify(iH), {});
check('H — frase "Valutabile, con limitazioni"', /Valutabile, con limitazioni \(flogosi\)\./.test(tH));
check('H — non dice "Adeguato per la valutazione"', !/Adeguato per la valutazione/.test(tH));

// I — ipocellulare senza oscuranti → "non diagnostico per cellularità insufficiente"
const iI = inp({ campione: 'spontanea', cellularitaAdeguata: false });
const tI = buildReferto(iI, classify(iI), {});
check('I — frase cellularità insufficiente', /Campione non diagnostico per cellularità uroteliale insufficiente\./.test(tI));
check('I — non attribuisce a elementi oscuranti', !/non valutabile per elementi oscuranti/.test(tI));

// I2 — ipocellulare + causa testuale ma oscuramento non severo → resta frase cellularità
const iI2 = inp({ campione: 'spontanea', cellularitaAdeguata: false, oscuramento: 'moderato', oscuramentoCausa: 'flogosi' });
const tI2 = buildReferto(iI2, classify(iI2), {});
check('I2 — la causa testuale non dirotta un ND da ipocellularità',
  /Campione non diagnostico per cellularità uroteliale insufficiente\./.test(tI2));

// K — quadro citomorfologico: criteri e conteggio in frasi separate, N/C simbolico
const iK = inp({ campione: 'spontanea', ncRatio: '>=0.7',
  caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'sottoSoglia' });
const tK = buildReferto(iK, classify(iK), {});
check('K — frase criteri', /Popolazione uroteliale atipica con rapporto N\/C ≥ 0,7; si osservano ipercromasia moderata-severa e membrana nucleare irregolare\./.test(tK));
check('K — frase quantità separata', /Le cellule diagnostiche sono poche \(“few” secondo TPS 2\.0\)\./.test(tK));

// M — NHGUC con popolazione a N/C basso: niente "atipica", niente quantificatore
// few/many (terminologia TPS specifica dell'asse SHGUC/HGUC, fuorviante su un
// esito negativo — vedi revisione "avvocato del diavolo" del 2026-09-10).
const iM = inp({ campione: 'spontanea', ncRatio: '<0.5', caratteri: {}, nCellule: 'sottoSoglia' });
const rM = classify(iM);
eq('M — categoria NHGUC', rM.categoria, 'NHGUC');
const tM = buildReferto(iM, rM, {});
check('M — nessuna dicitura "atipica"', !/atipica/.test(tM));
check('M — nessun quantificatore few/many', !/“(few|many)”/.test(tM));
check('M — frase reattiva presente',
  /Popolazione uroteliale esente da atipie nucleari significative \(rapporto N\/C < 0,5\), con aspetti compatibili con modificazioni reattive\./.test(tM));

// N — AUC: "atipica" è corretto (è la categoria), ma few/many non si applica
// (quel quantificatore discrimina solo SHGUC da HGUC, non l'asse AUC).
const iN = inp({ campione: 'spontanea', ncRatio: '0.5-0.7', caratteri: { ipercromasia: true }, nCellule: 'sottoSoglia' });
const rN = classify(iN);
eq('N — categoria AUC', rN.categoria, 'AUC');
const tN = buildReferto(iN, rN, {});
check('N — dicitura "atipica" presente', /Popolazione uroteliale atipica/.test(tN));
check('N — nessun quantificatore few/many su AUC', !/“(few|many)”/.test(tN));

// J — oscuramento severo senza atipie → ND, adeguatezza dice "non valutabile per <causa>".
// (Fino alla 0.3.6 usava una morfologia AUC, che ora rende il campione adeguato: TPS 2.0.)
const iJ = inp({ campione: 'spontanea', oscuramento: 'severo', oscuramentoCausa: 'sangue' });
const tJ = buildReferto(iJ, classify(iJ), {});
check('J — categoria ND nel testo', /CAMPIONE INADEGUATO secondo The Paris System \(TPS\) 2022\./.test(tJ));
check('J — adeguatezza "non valutabile per sangue"', /Campione non valutabile per sangue\./.test(tJ));

// L — NHGUC semplice: riga categoria formattata secondo lo stile di reparto (Formato A)
const iL = inp({ campione: 'spontanea' });
const tL = buildReferto(iL, classify(iL), {});
check('L — riga categoria formato di reparto',
  tL.split('\n').includes('NEGATIVO PER CARCINOMA UROTELIALE DI ALTO GRADO (NHGUC) secondo The Paris System (TPS) 2022.'));

section('coerenza versione');

// La versione vive in quattro posti (tps-data.js, package.json, i ?v= di index.html,
// VERSION in sw.js). Se divergono, il service worker puo' servire JS vecchio insieme
// a HTML nuovo: e' esattamente il disallineamento che il versionamento deve impedire.
{
  const fs = require('node:fs');
  const TPS_DATA = require('../tps-data.js');
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const V = TPS_DATA.versione;

  check('tps-data.js espone una versione semver', /^\d+\.\d+\.\d+$/.test(V || ''), String(V));
  eq('package.json allineato', pkg.version, V);

  const attesi = ['tps-data.js', 'classifier.js', 'referto.js', 'app.js'];
  attesi.forEach(f => {
    check(`index.html carica ${f}?v=${V}`, html.includes(`src="${f}?v=${V}"`));
  });
  check('index.html non carica script senza ?v=',
    !attesi.some(f => html.includes(`src="${f}"`)));

  const mSw = sw.match(/const VERSION = '([^']+)'/);
  eq('sw.js VERSION allineata', mSw && mSw[1], V);
  attesi.forEach(f => {
    check(`sw.js precarica ${f} versionato`, sw.includes(`'./${f}?v=' + VERSION`));
  });
  check('index.html mostra la versione', html.includes('id="app-version"'));
}

section('riclassificazione manuale');

// L'alert criteriParziali propone SHGUC: il referto deve saper tracciare l'elevazione,
// non solo il declassamento ad AUC.
{
  const iUp = inp({ ncRatio: '>=0.7', caratteri: { membranaIrregolare: true }, nCellule: 'pariOSopraSoglia' });
  const rUp = classify(iUp);
  eq('morfologica resta AUC', rUp.categoria, 'AUC');
  const aUp = rUp.alert.find(a => a.tipo === 'criteriParziali');
  check('alert criteriParziali presente', !!aUp);
  eq('azioneSuggerita SHGUC', aUp && aUp.azioneSuggerita, 'SHGUC');

  const tUp = buildReferto(iUp, rUp, { manualCategory: 'SHGUC', manualReason: TPS_DATA.motivoAlert.criteriParziali });
  check('referto riporta la categoria elevata',
    tUp.includes('SOSPETTO PER CARCINOMA UROTELIALE DI ALTO GRADO (SHGUC) secondo The Paris System (TPS) 2022.'));
  check('referto traccia la riclassificazione manuale',
    /riclassificata manualmente in Sospetto per carcinoma uroteliale di alto grado \(SHGUC\) per la presenza di atipia ritenuta marcata alla revisione/.test(tUp));

  // il declassamento per confondente deve continuare a funzionare
  const iDn = inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: true, membranaIrregolare: true }, nCellule: 'pariOSopraSoglia', reperti: { polyoma: true } });
  const rDn = classify(iDn);
  const tDn = buildReferto(iDn, rDn, { manualCategory: 'AUC', manualReason: 'polyomavirus/decoy cells' });
  check('declassamento ad AUC ancora tracciato',
    /riclassificata manualmente in Cellule uroteliali atipiche \(AUC\) per la presenza di polyomavirus\/decoy cells/.test(tDn));
  eq('categoria morfologica intatta dopo il declassamento', rDn.categoria, 'HGUC');
}

section('0.3.2 — degenerazione, soglia orientativa, confondente su HGUC');
{
  const { sogliaOrientativa } = require('../classifier.js');
  const base = { ncRatio: '>=0.7', caratteri: { membranaIrregolare: true, cromatinaGrossolana: true } };

  const rMany = classify(inp({ ...base, nCellule: 'pariOSopraSoglia' }));
  eq('criteri completi + sopra soglia → HGUC', rMany.categoria, 'HGUC');
  check('motivazione HGUC elenca i criteri effettivi (niente ipercromasia fittizia)',
    rMany.motivazione.includes('membrana nucleare irregolare + cromatina grossolana') &&
    !rMany.motivazione.some(m => /ipercromasia/.test(m)));

  const iDeg = inp({ ...base, nCellule: 'pariOSopraSoglia', celluleDegenerate: true });
  const rDeg = classify(iDeg);
  eq('criteri completi + sopra soglia + degenerate → SHGUC', rDeg.categoria, 'SHGUC');
  check('motivazione cita la degenerazione', rDeg.motivazione.some(m => /degenerate/.test(m)));
  check('referto cita la degenerazione', /alterazioni degenerative/.test(buildReferto(iDeg, rDeg, {})));

  eq('degenerate + sotto soglia → SHGUC', classify(inp({ ...base, nCellule: 'sottoSoglia', celluleDegenerate: true })).categoria, 'SHGUC');
  eq('degenerate non eleva AUC', classify(inp({ ncRatio: '0.5-0.7', caratteri: { ipercromasia: true }, nCellule: 'sottoSoglia', celluleDegenerate: true })).categoria, 'AUC');

  const rHpoly = classify(inp({ ...base, nCellule: 'pariOSopraSoglia', reperti: { polyoma: true } }));
  eq('HGUC + confondente: categoria invariata', rHpoly.categoria, 'HGUC');
  eq('HGUC + confondente: suggerisce SHGUC', rHpoly.alert.find(a => a.tipo === 'confondente').azioneSuggerita, 'SHGUC');
  const rApoly = classify(inp({ ncRatio: '0.5-0.7', caratteri: { ipercromasia: true }, nCellule: 'sottoSoglia', reperti: { polyoma: true } }));
  eq('AUC + confondente: suggerisce NHGUC', rApoly.alert.find(a => a.tipo === 'confondente').azioneSuggerita, 'NHGUC');

  check('HGUC su washing → promemoria strumentazione',
    classify(inp({ ...base, campione: 'washing', nCellule: 'pariOSopraSoglia' })).promemoria.some(p => /strumentazione/.test(p)));
  check('soglia alte vie ≥10', /≥10/.test(sogliaOrientativa('alteVie')));
  check('soglia basse vie 5–10', /5–10/.test(sogliaOrientativa('spontanea')));
}

section('0.3.3 — ipercromasia graduata');
{
  eq('lieve + membrana → parziali', criteriLevel({ ipercromasia: 'lieve', membranaIrregolare: true }), 'parziali');
  eq('severa + membrana → completi', criteriLevel({ ipercromasia: 'severa', membranaIrregolare: true }), 'completi');
  eq('true retrocompatibile = severa', criteriLevel({ ipercromasia: true, cromatinaGrossolana: true }), 'completi');
  eq('solo lieve → parziali (vale per AUC)', criteriLevel({ ipercromasia: 'lieve' }), 'parziali');
  eq('stringa vuota = assente', criteriLevel({ ipercromasia: '' }), 'assenti');

  const rL = classify(inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: 'lieve', membranaIrregolare: true }, nCellule: 'pariOSopraSoglia' }));
  eq('N/C≥0.7 + lieve + membrana → AUC (non SHGUC/HGUC)', rL.categoria, 'AUC');
  check('…con alert criteriParziali verso SHGUC', rL.alert.some(a => a.tipo === 'criteriParziali' && a.azioneSuggerita === 'SHGUC'));

  eq('N/C≥0.7 + severa + membrana, sotto soglia → SHGUC',
    classify(inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, nCellule: 'sottoSoglia' })).categoria, 'SHGUC');
  eq('N/C 0.5–0.7 + solo ipercromasia lieve → AUC',
    classify(inp({ ncRatio: '0.5-0.7', caratteri: { ipercromasia: 'lieve' }, nCellule: 'sottoSoglia' })).categoria, 'AUC');
  eq('lieve + membrana + cromatina → completi (2 criteri HG senza ipercromasia)',
    criteriLevel({ ipercromasia: 'lieve', membranaIrregolare: true, cromatinaGrossolana: true }), 'completi');

  let err = null; try { classify(inp({ caratteri: { ipercromasia: 'forte' } })); } catch (e) { err = e; }
  check('ipercromasia non valida → RangeError', err instanceof RangeError);

  const iR = inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: 'lieve', membranaIrregolare: true }, nCellule: 'sottoSoglia' });
  check('referto riporta l’intensità', /ipercromasia lieve-moderata/.test(buildReferto(iR, classify(iR), {})));
  const iS = inp({ ncRatio: '>=0.7', caratteri: { ipercromasia: 'severa', cromatinaGrossolana: true }, nCellule: 'pariOSopraSoglia' });
  check('motivazione HGUC riporta ipercromasia moderata-severa', classify(iS).motivazione.some(m => /ipercromasia moderata-severa/.test(m)));
}

section('0.3.4 — validità della riclassificazione manuale');
{
  const { sceltaManualeValida, motivoRiclassifica } = require('../referto.js');
  const hg = { ncRatio: '>=0.7', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, nCellule: 'pariOSopraSoglia' };

  // HGUC + polyoma → scelta manuale SHGUC
  const i1 = inp({ ...hg, reperti: { polyoma: true } });
  const r1 = classify(i1);
  const a1 = r1.alert.find(a => a.tipo === 'confondente');
  eq('motivo polyoma', motivoRiclassifica(a1, i1), 'polyomavirus/decoy cells');
  const s1 = { manualCategory: 'SHGUC', manualReason: 'polyomavirus/decoy cells', origine: 'HGUC', alertTipo: 'confondente' };
  check('stesso quadro → scelta valida', sceltaManualeValida(s1, i1, r1));

  // il caso diventa negativo (scenario del difetto)
  const i2 = inp({ nCellule: '0' });
  check('quadro negativo → scelta HGUC→SHGUC non più valida', !sceltaManualeValida(s1, i2, classify(i2)));

  // confondente rimosso, categoria invariata
  const i3 = inp(hg);
  eq('senza confondente resta HGUC', classify(i3).categoria, 'HGUC');
  check('alert scomparso → scelta non valida', !sceltaManualeValida(s1, i3, classify(i3)));

  // categoria scende a SHGUC: l'alert ora suggerisce AUC, non SHGUC
  const i4 = inp({ ...hg, nCellule: 'sottoSoglia', reperti: { polyoma: true } });
  check('categoria cambiata (HGUC→SHGUC) → scelta non valida', !sceltaManualeValida(s1, i4, classify(i4)));

  // motivo cambiato: polyoma → effetto terapia
  const i5 = inp({ ...hg, reperti: { effettoTerapia: true } });
  check('motivo cambiato → scelta non valida', !sceltaManualeValida(s1, i5, classify(i5)));
  const s5 = { ...s1, manualReason: 'effetto terapia' };
  check('stesso quadro con effetto terapia → valida', sceltaManualeValida(s5, i5, classify(i5)));

  // elevazione AUC → SHGUC da criteriParziali
  const iU = inp({ ncRatio: '>=0.7', caratteri: { membranaIrregolare: true }, nCellule: 'pariOSopraSoglia' });
  const sU = { manualCategory: 'SHGUC', manualReason: TPS_DATA.motivoAlert.criteriParziali, origine: 'AUC', alertTipo: 'criteriParziali' };
  check('AUC criteriParziali → SHGUC valida', sceltaManualeValida(sU, iU, classify(iU)));
  const iU2 = inp({ ncRatio: '>=0.7', caratteri: { membranaIrregolare: true, cromatinaGrossolana: true }, nCellule: 'pariOSopraSoglia' });
  check('criteri diventati completi (HGUC) → elevazione non più valida', !sceltaManualeValida(sU, iU2, classify(iU2)));

  check('nessuna scelta → false', !sceltaManualeValida({ manualCategory: null }, i1, r1));
}

section('0.3.4 — paragrafo citomorfologico coerente con i reperti');
{
  // (a) ND: solo la frase di adeguatezza, nessuna descrizione citomorfologica
  // popolazione con N/C alto isolato (nessun criterio): non e' AUC, quindi il campione oscurato resta ND
  const iA = inp({ oscuramento: 'severo', ncRatio: '>=0.7', nCellule: 'sottoSoglia' });
  const rA = classify(iA); eq('a — ND', rA.categoria, 'NON_DIAGNOSTICO');
  const tA = buildReferto(iA, rA, {});
  eq('a — ND oscuramento: solo adeguatezza', tA.split('\n')[0], 'Campione non valutabile per elementi oscuranti.');
  check('a — ND: nessun "esente da atipie"', !/esente/.test(tA));
  const iA2 = inp({ cellularitaAdeguata: false });
  eq('a — ND ipocellulare: solo adeguatezza', buildReferto(iA2, classify(iA2), {}).split('\n')[0], 'Campione non diagnostico per cellularità uroteliale insufficiente.');
  const iA3 = inp({ oscuramento: 'severo', oscuramentoCausa: 'sangue' });
  eq('a — ND con causa: niente "Fondo con" duplicato', buildReferto(iA3, classify(iA3), {}).split('\n')[0], 'Campione non valutabile per sangue.');

  // (b) Altre neoplasie
  const iB = inp({ reperti: { nonUroteliale: true }, nonUrotelialeTipo: 'adenocarcinoma', ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', cromatinaGrossolana: true } });
  const tB = buildReferto(iB, classify(iB), {});
  eq('b — con criteri', tB.split('\n')[0], 'Presenza di cellule neoplastiche di natura non uroteliale (adenocarcinoma), con rapporto N/C ≥ 0,7; si osservano ipercromasia moderata-severa e cromatina grossolana.');
  check('b — nessuna popolazione uroteliale reattiva', !/Popolazione uroteliale/.test(tB));
  const iB2 = inp({ reperti: { nonUroteliale: true }, ncRatio: '>=0.7', nCellule: 'sottoSoglia' });
  eq('b — senza criteri né tipo: si ferma al N/C', buildReferto(iB2, classify(iB2), {}).split('\n')[0], 'Presenza di cellule neoplastiche di natura non uroteliale, con rapporto N/C ≥ 0,7.');
  const iB3 = inp({ reperti: { nonUroteliale: true }, nonUrotelialeTipo: 'carcinoma squamoso' });
  eq('b — nessuna popolazione inserita: niente N/C', buildReferto(iB3, classify(iB3), {}).split('\n')[0], 'Presenza di cellule neoplastiche di natura non uroteliale (carcinoma squamoso).');

  // (c) NHGUC con criteri insufficienti per AUC
  const iC = inp({ ncRatio: '<0.5', nCellule: 'sottoSoglia', caratteri: { membranaIrregolare: true } });
  const rC = classify(iC); eq('c — NHGUC', rC.categoria, 'NHGUC');
  const tC = buildReferto(iC, rC, {});
  eq('c — descrive quanto osservato', tC.split('\n')[0], 'Popolazione uroteliale con rapporto N/C < 0,5 e membrana nucleare irregolare, insufficiente per la categoria AUC; aspetti compatibili con modificazioni reattive.');
  check('c — nessun "atipica" su NHGUC', !/atipica/.test(tC));
  const iC2 = inp({ ncRatio: '<0.5', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve', membranaIrregolare: true } });
  check('c — più criteri elencati', /rapporto N\/C < 0,5, ipercromasia lieve-moderata e membrana nucleare irregolare, insufficiente/.test(buildReferto(iC2, classify(iC2), {})));

  const iL = inp({ ncRatio: '<0.5', nCellule: 'sottoSoglia', caratteri: { membranaIrregolare: true }, reperti: { papillareFibrovascolare: true } });
  const rL = classify(iL); eq('c — con LGUN: NHGUC qualificato', rL.qualificatore, 'LGUN');
  const tL = buildReferto(iL, rL, {});
  check('c — con LGUN: frase criteri + frase LGUN', /insufficiente per la categoria AUC/.test(tL) && /basso grado/.test(tL));

  // concordanza singolare/plurale
  const iS1 = inp({ ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } });
  check('AUC un criterio → "si osserva"', /; si osserva ipercromasia lieve-moderata\./.test(buildReferto(iS1, classify(iS1), {})));
  const iS2 = inp({ reperti: { nonUroteliale: true }, ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { cromatinaGrossolana: true } });
  check('Altre neoplasie un criterio → "si osserva"', /; si osserva cromatina grossolana\./.test(buildReferto(iS2, classify(iS2), {})));

  // rami invariati
  const iH = inp({ ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } });
  check('invariato — HGUC usa ancora "atipica" + many', /Popolazione uroteliale atipica.*“many”/.test(buildReferto(iH, classify(iH), {})));
  const i0 = inp({});
  eq('invariato — NHGUC senza popolazione', buildReferto(i0, classify(i0), {}).split('\n')[0], 'Non si osservano cellule uroteliali atipiche di rilievo.');
  const iMod = inp({ oscuramento: 'severo', oscuramentoCausa: 'sangue', ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', cromatinaGrossolana: true } });
  check('invariato — SHGUC su oscuramento severo resta "limitato ma diagnostico"', /limitato da sangue, ma diagnostico/.test(buildReferto(iMod, classify(iMod), {})));
}

section('0.3.5 — cellule uroteliali esplicite, etichetta CAMPIONE INADEGUATO');
{
  const { statoUroteliali } = require('../classifier.js');
  eq('default → adeguate', statoUroteliali({}), 'adeguate');
  eq('legacy cellularitaAdeguata=false → scarse', statoUroteliali({ cellularitaAdeguata: false }), 'scarse');
  eq('campo esplicito prevale', statoUroteliali({ celluleUroteliali: 'assenti', cellularitaAdeguata: true }), 'assenti');

  eq('adeguate → NHGUC', classify(inp({ celluleUroteliali: 'adeguate' })).categoria, 'NHGUC');

  const iSc = inp({ celluleUroteliali: 'scarse' });
  const rSc = classify(iSc);
  eq('scarse → ND', rSc.categoria, 'NON_DIAGNOSTICO');
  eq('scarse → referto', buildReferto(iSc, rSc, {}),
    'Campione non diagnostico per cellularità uroteliale insufficiente.\n\nCAMPIONE INADEGUATO secondo The Paris System (TPS) 2022.');

  const iAs = inp({ celluleUroteliali: 'assenti' });
  const rAs = classify(iAs);
  eq('assenti → ND', rAs.categoria, 'NON_DIAGNOSTICO');
  check('assenti → motivazione dedicata', rAs.motivazione.includes('Cellule uroteliali assenti o non valutabili'));
  eq('assenti → referto', buildReferto(iAs, rAs, {}),
    'Campione non diagnostico per assenza di cellule uroteliali valutabili.\n\nCAMPIONE INADEGUATO secondo The Paris System (TPS) 2022.');

  const iOs = inp({ celluleUroteliali: 'assenti', oscuramento: 'severo', oscuramentoCausa: 'flogosi' });
  eq('assenti + oscuramento severo → prevale la frase sugli oscuranti', buildReferto(iOs, classify(iOs), {}).split('\n')[0], 'Campione non valutabile per flogosi.');
  check('oscuramento severo → etichetta CAMPIONE INADEGUATO', /^CAMPIONE INADEGUATO secondo/m.test(buildReferto(iOs, classify(iOs), {})));

  // assenti + popolazione uroteliale atipica: combinazione impossibile → errore esplicito
  { let e = null; try { classify(inp({ celluleUroteliali: 'assenti', ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } })); } catch (x) { e = x; }
    check('assenti + AUC morfologica → RangeError', e instanceof RangeError); }
  eq('scarse + AUC morfologica → AUC (adeguato per definizione)', classify(inp({ celluleUroteliali: 'scarse', ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } })).categoria, 'AUC');
  eq('scarse + criteri HGUC → resta HGUC', classify(inp({ celluleUroteliali: 'scarse', ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } })).categoria, 'HGUC');
  { let e = null; try { classify(inp({ celluleUroteliali: 'assenti', ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } })); } catch (x) { e = x; }
    check('assenti + criteri SHGUC → RangeError', e instanceof RangeError); }
  eq('scarse + criteri SHGUC → SHGUC', classify(inp({ celluleUroteliali: 'scarse', ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } })).categoria, 'SHGUC');
  eq('assenti + altra neoplasia → ALTRE_NEOPLASIE', classify(inp({ celluleUroteliali: 'assenti', reperti: { nonUroteliale: true } })).categoria, 'ALTRE_NEOPLASIE');

  let err = null; try { classify(inp({ celluleUroteliali: 'poche' })); } catch (e) { err = e; }
  check('celluleUroteliali non valido → RangeError', err instanceof RangeError);
}

section('0.3.6 — neoplasia non uroteliale a tre voci');
{
  const { statoNonUroteliale } = require('../classifier.js');
  const NOTA_POSS = 'Il quadro morfologico è di carcinoma di alto grado; non è possibile escludere su base citologica un’origine non uroteliale (primitiva o secondaria). Si consiglia correlazione con storia clinica e imaging.';
  const hg = { ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } };

  eq('default → no', statoNonUroteliale({}), 'no');
  eq('legacy reperti.nonUroteliale → si', statoNonUroteliale({ reperti: { nonUroteliale: true } }), 'si');
  eq('campo esplicito prevale sul legacy', statoNonUroteliale({ neoplasiaNonUroteliale: 'possibile', reperti: { nonUroteliale: true } }), 'possibile');

  // "si"
  const iSi = inp({ ...hg, neoplasiaNonUroteliale: 'si', nonUrotelialeTipo: 'adenocarcinoma' });
  const rSi = classify(iSi);
  eq('si → ALTRE_NEOPLASIE', rSi.categoria, 'ALTRE_NEOPLASIE');
  eq('si → motivazione', rSi.motivazione[0], 'Cellule neoplastiche non uroteliali (adenocarcinoma)');
  check('si → nessuna nota "possibile"', !buildReferto(iSi, rSi, {}).includes('origine non uroteliale'));

  // "possibile" + HGUC
  const iPH = inp({ ...hg, neoplasiaNonUroteliale: 'possibile' });
  const rPH = classify(iPH);
  eq('possibile + criteri HGUC → HGUC', rPH.categoria, 'HGUC');
  const tPH = buildReferto(iPH, rPH, {});
  check('possibile + HGUC → nota in referto', tPH.includes('Nota:\n  ' + NOTA_POSS));
  check('possibile + HGUC → categoria HGUC nel referto', /^CARCINOMA UROTELIALE DI ALTO GRADO \(HGUC\) secondo/m.test(tPH));

  // "possibile" + SHGUC
  const iPS = inp({ ...hg, nCellule: 'sottoSoglia', neoplasiaNonUroteliale: 'possibile' });
  const rPS = classify(iPS);
  eq('possibile + criteri SHGUC → SHGUC', rPS.categoria, 'SHGUC');
  check('possibile + SHGUC → nota in referto', buildReferto(iPS, rPS, {}).includes(NOTA_POSS));

  // "possibile" incoerente (AUC, NHGUC, ND)
  [['AUC', { ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } }],
   ['NHGUC', {}],
   ['NON_DIAGNOSTICO', { celluleUroteliali: 'assenti' }]].forEach(([cat, over]) => {
    const i = inp({ ...over, neoplasiaNonUroteliale: 'possibile' });
    const r = classify(i);
    eq(`possibile incoerente → categoria ${cat} invariata`, r.categoria, cat);
    const a = r.alert.find(x => x.tipo === 'possibileIncoerente');
    check(`possibile + ${cat} → avviso solo UI`, !!a && a.soloUI === true && a.azioneSuggerita === null);
    const t = buildReferto(i, r, {});
    check(`possibile + ${cat} → né nota né avviso nel referto`, !t.includes('origine non uroteliale') && !t.includes('rivedere i criteri'));
  });

  // oscuramento severo + altra neoplasia
  const iOs = inp({ neoplasiaNonUroteliale: 'si', oscuramento: 'severo', oscuramentoCausa: 'sangue' });
  eq('altra neoplasia + oscuramento severo → limitato ma diagnostico',
    buildReferto(iOs, classify(iOs), {}).split('\n')[0],
    'Campione limitato da sangue, ma diagnostico per la presenza di cellule neoplastiche. Fondo con sangue. Presenza di cellule neoplastiche di natura non uroteliale.');
  const iOs2 = inp({ neoplasiaNonUroteliale: 'si', oscuramento: 'severo' });
  check('altra neoplasia + oscuramento severo senza causa', /^Campione limitato da elementi oscuranti, ma diagnostico per la presenza di cellule neoplastiche\./.test(buildReferto(iOs2, classify(iOs2), {})));
  const iHs = inp({ ...hg, oscuramento: 'severo', oscuramentoCausa: 'sangue' });
  check('invariato — HGUC + oscuramento severo: frase "cellule fortemente atipiche"', /ma diagnostico per la presenza di cellule fortemente atipiche/.test(buildReferto(iHs, classify(iHs), {})));

  let err = null; try { classify(inp({ neoplasiaNonUroteliale: 'forse' })); } catch (e) { err = e; }
  check('neoplasiaNonUroteliale non valido → RangeError', err instanceof RangeError);

  // la nota segue la categoria FINALE, anche manuale
  const { possibileCoerente } = require('../referto.js');
  const iUp = inp({ ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'lieve' }, neoplasiaNonUroteliale: 'possibile' });
  const rUp = classify(iUp);
  eq('possibile + ipercromasia lieve a N/C≥0.7 → AUC', rUp.categoria, 'AUC');
  check('…con alert criteriParziali verso SHGUC', rUp.alert.some(a => a.tipo === 'criteriParziali' && a.azioneSuggerita === 'SHGUC'));
  check('AUC senza riclassificazione → niente nota', !buildReferto(iUp, rUp, {}).includes(NOTA_POSS));
  const tUp = buildReferto(iUp, rUp, { manualCategory: 'SHGUC', manualReason: TPS_DATA.motivoAlert.criteriParziali });
  check('riclassificato a mano AUC → SHGUC → nota presente', tUp.includes(NOTA_POSS));
  check('…e la riga categoria è SHGUC', /^SOSPETTO PER CARCINOMA UROTELIALE DI ALTO GRADO \(SHGUC\) secondo/m.test(tUp));

  const iDn = inp({ ...hg, nCellule: 'sottoSoglia', neoplasiaNonUroteliale: 'possibile', reperti: { polyoma: true } });
  const rDn = classify(iDn);
  eq('possibile + SHGUC + polyoma → SHGUC', rDn.categoria, 'SHGUC');
  check('SHGUC → nota presente', buildReferto(iDn, rDn, {}).includes(NOTA_POSS));
  check('declassato a mano SHGUC → AUC → nota assente', !buildReferto(iDn, rDn, { manualCategory: 'AUC', manualReason: 'polyomavirus/decoy cells' }).includes(NOTA_POSS));

  check('possibileCoerente: possibile + HGUC', possibileCoerente({ neoplasiaNonUroteliale: 'possibile' }, 'HGUC'));
  check('possibileCoerente: possibile + AUC → false', !possibileCoerente({ neoplasiaNonUroteliale: 'possibile' }, 'AUC'));
  check('possibileCoerente: si + HGUC → false', !possibileCoerente({ neoplasiaNonUroteliale: 'si' }, 'HGUC'));
  // ordine nella Nota invariato rispetto a prima e nessuna duplicazione
  const iOrd = inp({ ...hg, neoplasiaNonUroteliale: 'possibile', reperti: { squamoseAtipiche: true, ghiandolariAtipiche: true } });
  const rOrd = classify(iOrd);
  check('promemoria del classificatore contiene la nota (HGUC calcolato)', rOrd.promemoria.includes(NOTA_POSS));
  const tOrd = buildReferto(iOrd, rOrd, {});
  const pN = tOrd.indexOf(NOTA_POSS), pS = tOrd.indexOf('Cellule squamose atipiche'), pG = tOrd.indexOf('Cellule ghiandolari atipiche');
  check('ordine Nota: nota "Possibile" prima di squamose e ghiandolari', pN > -1 && pN < pS && pS < pG);
  eq('nota presente una sola volta', tOrd.split(NOTA_POSS).length - 1, 1);
  eq('nota una sola volta anche con manuale HGUC→SHGUC', buildReferto(iOrd, rOrd, { manualCategory: 'SHGUC' }).split(NOTA_POSS).length - 1, 1);
  eq('elevazione manuale: nota una sola volta', tUp.split(NOTA_POSS).length - 1, 1);

  check('possibileCoerente: nessuna categoria manuale → false', !possibileCoerente({ neoplasiaNonUroteliale: 'possibile' }, null));
}

section('0.3.7 — cellularità ridotta ma diagnostico, avviso incoerenza');
{
  const FR = 'Campione a cellularità ridotta, ma diagnostico per la presenza di cellule fortemente atipiche.';
  const hgM = { ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } };
  const hgF = { ...hgM, nCellule: 'sottoSoglia' };
  const first = i => buildReferto(i, classify(i), {}).split('\n')[0];

  check('scarse + HGUC → frase cellularità ridotta', first(inp({ ...hgM, celluleUroteliali: 'scarse' })).startsWith(FR + ' Popolazione uroteliale atipica'));
  eq('scarse + HGUC → categoria HGUC', classify(inp({ ...hgM, celluleUroteliali: 'scarse' })).categoria, 'HGUC');
  check('scarse + SHGUC → frase cellularità ridotta', first(inp({ ...hgF, celluleUroteliali: 'scarse' })).startsWith(FR));
  check('legacy cellularitaAdeguata=false + HGUC → frase', first(inp({ ...hgM, cellularitaAdeguata: false })).startsWith(FR));
  check('scarse + HGUC + oscuramento moderato → prevale cellularità', first(inp({ ...hgM, celluleUroteliali: 'scarse', oscuramento: 'moderato', oscuramentoCausa: 'sangue' })).startsWith(FR));
  check('scarse + HGUC + oscuramento severo → prevale oscuramento', first(inp({ ...hgM, celluleUroteliali: 'scarse', oscuramento: 'severo', oscuramentoCausa: 'sangue' })).startsWith('Campione limitato da sangue, ma diagnostico per la presenza di cellule fortemente atipiche.'));
  check('adeguate + HGUC → nessuna frase di adeguatezza', first(inp(hgM)).startsWith('Popolazione uroteliale atipica'));
  check('scarse + altra neoplasia → nessuna frase cellularità', !first(inp({ celluleUroteliali: 'scarse', neoplasiaNonUroteliale: 'si' })).includes('cellularità ridotta'));
  eq('scarse senza alto grado → resta inadeguato', first(inp({ celluleUroteliali: 'scarse' })), 'Campione non diagnostico per cellularità uroteliale insufficiente.');

  // "assenti" con popolazione atipica non e' piu' un avviso: e' rifiutato (combinazione impossibile)
  { let e = null; try { classify(inp({ ...hgM, celluleUroteliali: 'assenti' })); } catch (x) { e = x; }
    check('assenti + cellule numerose → RangeError', e instanceof RangeError); }
  // eccezione: con neoplasia non uroteliale "si" i campi descrivono le cellule non uroteliali
  const iMet = inp({ celluleUroteliali: 'assenti', neoplasiaNonUroteliale: 'si', nonUrotelialeTipo: 'metastasi', ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa' } });
  eq('assenti + neoplasia non uroteliale "si" con N/C → ALTRE_NEOPLASIE', classify(iMet).categoria, 'ALTRE_NEOPLASIE');
  check('…il referto descrive N/C e criteri delle cellule non uroteliali', buildReferto(iMet, classify(iMet), {}).startsWith('Presenza di cellule neoplastiche di natura non uroteliale (metastasi), con rapporto N/C ≥ 0,7; si osserva ipercromasia moderata-severa.'));
  { let e = null; try { classify(inp({ ...hgM, celluleUroteliali: 'assenti', neoplasiaNonUroteliale: 'possibile' })); } catch (x) { e = x; }
    check('assenti + "possibile" con popolazione → RangeError (criteri uroteliali)', e instanceof RangeError); }
  check('assenti senza popolazione atipica → ammesso (ND)', classify(inp({ celluleUroteliali: 'assenti', nCellule: '0' })).categoria === 'NON_DIAGNOSTICO');
}

section('0.3.7 — adeguatezza sulla categoria finale; LGUN');
{
  const FR_HG = 'Campione a cellularità ridotta, ma diagnostico per la presenza di cellule fortemente atipiche.';
  const sh = { ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, reperti: { polyoma: true } };
  const first = (i, s) => buildReferto(i, classify(i), s || {}).split('\n')[0];
  const giu = { manualCategory: 'AUC', manualReason: 'polyomavirus/decoy cells' };

  const iSc = inp({ ...sh, celluleUroteliali: 'scarse' });
  eq('SHGUC + scarse + polyoma → SHGUC calcolato', classify(iSc).categoria, 'SHGUC');
  check('…senza riclassificazione: frase SHGUC', first(iSc).startsWith(FR_HG));
  check('…riclassificato ad AUC: frase AUC', first(iSc, giu).startsWith('Adeguato (cellularità ridotta, ma diagnostico per la presenza di cellule uroteliali atipiche).'));
  check('…riclassificato ad AUC: niente "fortemente atipiche"', !buildReferto(iSc, classify(iSc), giu).includes('fortemente atipiche'));

  const iOs = inp({ ...sh, oscuramento: 'severo', oscuramentoCausa: 'sangue' });
  check('SHGUC + oscuramento severo → AUC manuale: grado e causa', first(iOs, giu).startsWith('Adeguato (oscuramento severo da sangue, ma diagnostico per la presenza di cellule uroteliali atipiche).'));
  const iBoth = inp({ ...sh, celluleUroteliali: 'scarse', oscuramento: 'severo', oscuramentoCausa: 'sangue' });
  check('entrambi i limiti → "cellularità ridotta e oscuramento severo da sangue"', first(iBoth, giu).startsWith('Adeguato (cellularità ridotta e oscuramento severo da sangue, ma diagnostico per la presenza di cellule uroteliali atipiche).'));
  const iNoC = inp({ ...sh, oscuramento: 'severo' });
  check('oscuramento severo senza causa → "oscuramento severo"', first(iNoC, giu).startsWith('Adeguato (oscuramento severo, ma diagnostico'));

  const iH = inp({ ...sh, nCellule: 'pariOSopraSoglia', celluleUroteliali: 'scarse' });
  check('HGUC → SHGUC manuale: resta frase alto grado', first(iH, { manualCategory: 'SHGUC', manualReason: 'polyomavirus/decoy cells' }).startsWith(FR_HG));
  const iA = inp({ ...sh, celluleUroteliali: 'adeguate' });
  check('AUC manuale senza limiti → nessuna frase di adeguatezza', first(iA, giu).startsWith('Popolazione uroteliale atipica'));
  const iMod = inp({ ...sh, oscuramento: 'moderato', oscuramentoCausa: 'sangue' });
  eq('AUC manuale + oscuramento moderato → frase moderata invariata', first(iMod, giu).split('. ')[0] + '.', 'Valutabile, con limitazioni (sangue).');

  // LGUN su campione strumentato: promemoria con il pitfall reale
  const iL = inp({ campione: 'washing', reperti: { papillareFibrovascolare: true } });
  const rL = classify(iL);
  eq('LGUN su washing → NHGUC/LGUN', rL.categoria + '/' + rL.qualificatore, 'NHGUC/LGUN');
  check('promemoria pitfall cluster pseudopapillari', rL.promemoria.some(p => /cluster pseudopapillari di cellule uroteliali benigne da trauma meccanico/.test(p)));
  check('LGUN su spontanea → nessun promemoria strumentale', classify(inp({ reperti: { papillareFibrovascolare: true } })).promemoria.length === 0);
}

section('0.3.7 — regola di adeguatezza TPS 2.0 (cap. 2, Fig. 2.1)');
{
  const auc = { ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } };
  const first = i => buildReferto(i, classify(i), {}).split('\n')[0];

  // AUC calcolato: adeguato per definizione, con la frase dinamica
  const iS = inp({ ...auc, celluleUroteliali: 'scarse' });
  eq('AUC + scarse → AUC', classify(iS).categoria, 'AUC');
  check('AUC + scarse → frase', first(iS).startsWith('Adeguato (cellularità ridotta, ma diagnostico per la presenza di cellule uroteliali atipiche). Popolazione uroteliale atipica'));
  const iO = inp({ ...auc, oscuramento: 'severo', oscuramentoCausa: 'sangue e flogosi' });
  eq('AUC + oscuramento severo → AUC', classify(iO).categoria, 'AUC');
  check('AUC + oscuramento severo → frase con grado e causa', first(iO).startsWith('Adeguato (oscuramento severo da sangue e flogosi, ma diagnostico'));
  const iSM = inp({ ...auc, celluleUroteliali: 'scarse', oscuramento: 'moderato', oscuramentoCausa: 'sangue' });
  check('AUC + scarse + moderato → entrambi', first(iSM).startsWith('Adeguato (cellularità ridotta e oscuramento moderato da sangue, ma diagnostico'));
  const iM = inp({ ...auc, oscuramento: 'moderato', oscuramentoCausa: 'sangue' });
  check('AUC + solo moderato → frase moderata invariata', first(iM).startsWith('Valutabile, con limitazioni (sangue).'));
  check('AUC + legacy cellularitaAdeguata=false → frase', first(inp({ ...auc, cellularitaAdeguata: false })).startsWith('Adeguato (cellularità ridotta'));
  check('AUC + severo → referto categoria AUC', /^CELLULE UROTELIALI ATIPICHE \(AUC\) secondo/m.test(buildReferto(iO, classify(iO), {})));
  check('AUC + severo → nessun "fortemente atipiche"', !buildReferto(iO, classify(iO), {}).includes('fortemente'));

  // senza atipie i criteri di adeguatezza continuano ad applicarsi
  eq('nessuna atipia + scarse → ND', classify(inp({ celluleUroteliali: 'scarse' })).categoria, 'NON_DIAGNOSTICO');
  eq('nessuna atipia + oscuramento severo → ND', classify(inp({ oscuramento: 'severo' })).categoria, 'NON_DIAGNOSTICO');
  eq('LGUN + scarse → ND', classify(inp({ celluleUroteliali: 'scarse', reperti: { papillareFibrovascolare: true } })).categoria, 'NON_DIAGNOSTICO');
  const iNC = inp({ oscuramento: 'severo', ncRatio: '>=0.7', nCellule: 'sottoSoglia' });
  eq('N/C alto isolato + severo → ND', classify(iNC).categoria, 'NON_DIAGNOSTICO');
  check('…senza promemoria "N/C elevato isolato" (invariato)', !classify(iNC).promemoria.some(p => /N\/C elevato isolato/.test(p)));
  check('N/C alto isolato senza inadeguatezza → promemoria presente', classify(inp({ ncRatio: '>=0.7', nCellule: 'sottoSoglia' })).promemoria.some(p => /N\/C elevato isolato/.test(p)));
}

section('0.3.7 — confondente su AUC inadeguato → ND (TPS 2.0, Fig. 2.1)');
{
  const auc = { ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } };
  const az = i => classify(i).alert.find(a => a.tipo === 'confondente').azioneSuggerita;
  const SCUSA = 'Le alterazioni citologiche osservate sono riferibili a ';

  eq('AUC adeguato + polyoma → propone NHGUC (invariato)', az(inp({ ...auc, reperti: { polyoma: true } })), 'NHGUC');
  eq('AUC + scarse + polyoma → propone ND', az(inp({ ...auc, celluleUroteliali: 'scarse', reperti: { polyoma: true } })), 'NON_DIAGNOSTICO');
  eq('AUC + oscuramento severo + terapia → propone ND', az(inp({ ...auc, oscuramento: 'severo', reperti: { effettoTerapia: true } })), 'NON_DIAGNOSTICO');
  eq('AUC + legacy cellularitaAdeguata=false → propone ND', az(inp({ ...auc, cellularitaAdeguata: false, reperti: { polyoma: true } })), 'NON_DIAGNOSTICO');
  eq('AUC + oscuramento moderato + polyoma → propone NHGUC', az(inp({ ...auc, oscuramento: 'moderato', reperti: { polyoma: true } })), 'NHGUC');
  eq('SHGUC + scarse + polyoma → propone AUC (invariato)', az(inp({ ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, celluleUroteliali: 'scarse', reperti: { polyoma: true } })), 'AUC');
  eq('HGUC + oscuramento severo + polyoma → propone SHGUC (invariato)', az(inp({ ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, oscuramento: 'severo', reperti: { polyoma: true } })), 'SHGUC');

  // referto AUC → ND manuale, cellule scarse + polyoma
  const iP = inp({ ...auc, celluleUroteliali: 'scarse', reperti: { polyoma: true } });
  const rP = classify(iP);
  const sP = { manualCategory: 'NON_DIAGNOSTICO', manualReason: 'polyomavirus/decoy cells' };
  check('scelta ND manuale valida', require('../referto.js').sceltaManualeValida({ ...sP, origine: 'AUC', alertTipo: 'confondente' }, iP, rP));
  const tP = buildReferto(iP, rP, sP);
  eq('ND manuale → prima riga descrittiva neutra', tP.split('\n')[0], 'Popolazione uroteliale con alterazioni morfologiche (rapporto N/C 0,5–0,7); si osserva ipercromasia lieve-moderata.');
  check('ND manuale → riga categoria CAMPIONE INADEGUATO', /^CAMPIONE INADEGUATO secondo/m.test(tP));
  check('ND manuale → nessun "atipica"', !/atipica/.test(tP.split('\n')[0]));
  check('ND manuale → nota esplicativa polyoma + cellularità',
    tP.includes(SCUSA + 'effetto citopatico da polyomavirus (decoy cells); tuttavia, per cellularità uroteliale ridotta, il campione risulta inadeguato per escludere un carcinoma uroteliale di alto grado.'));
  check('ND manuale → nota di tracciatura presente', /riclassificata manualmente in Campione inadeguato per la presenza di polyomavirus\/decoy cells/.test(tP));
  check('ND manuale → nessuna frase "Adeguato (" né "Valutabile"', !/Adeguato \(|Valutabile/.test(tP));

  // terapia + oscuramento severo da sangue + cellule scarse
  const iT = inp({ ...auc, celluleUroteliali: 'scarse', oscuramento: 'severo', oscuramentoCausa: 'sangue', reperti: { effettoTerapia: true } });
  const tT = buildReferto(iT, classify(iT), { manualCategory: 'NON_DIAGNOSTICO', manualReason: 'effetto terapia' });
  check('ND manuale → terapia, cellularità e oscuramento severo da sangue',
    tT.includes(SCUSA + 'effetto terapia; tuttavia, per cellularità uroteliale ridotta e oscuramento severo da sangue, il campione risulta inadeguato'));

  // AUC adeguato → NHGUC manuale: descrizione neutra, nessuna nota di inadeguatezza
  const iN = inp({ ...auc, reperti: { polyoma: true } });
  const tN = buildReferto(iN, classify(iN), { manualCategory: 'NHGUC', manualReason: 'polyomavirus/decoy cells' });
  eq('NHGUC manuale → prima riga neutra', tN.split('\n')[0], 'Popolazione uroteliale con alterazioni morfologiche (rapporto N/C 0,5–0,7); si osserva ipercromasia lieve-moderata.');
  check('NHGUC manuale → nessuna nota di inadeguatezza', !tN.includes('risulta inadeguato'));

  // invariati: SHGUC → AUC manuale resta "atipica"; AUC senza riclassificazione resta "atipica"
  const iS = inp({ ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, reperti: { polyoma: true } });
  check('SHGUC → AUC manuale: "Popolazione uroteliale atipica"', /Popolazione uroteliale atipica/.test(buildReferto(iS, classify(iS), { manualCategory: 'AUC', manualReason: 'polyomavirus/decoy cells' })));
  check('AUC calcolato: "Popolazione uroteliale atipica"', /Popolazione uroteliale atipica/.test(buildReferto(iP, rP, {})));

}

section('0.3.8 — confondenti multipli; niente "possibile mimica" dopo ND');
{
  const auc = { ncRatio: '0.5-0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'lieve' } };
  const SCUSA = 'Le alterazioni citologiche osservate sono riferibili a ';
  const iP = inp({ ...auc, celluleUroteliali: 'scarse', reperti: { polyoma: true } });
  const rP = classify(iP);
  const tP = buildReferto(iP, rP, { manualCategory: 'NON_DIAGNOSTICO', manualReason: 'polyomavirus/decoy cells' });
  const iN = inp({ ...auc, reperti: { polyoma: true } });
  const tN = buildReferto(iN, classify(iN), { manualCategory: 'NHGUC', manualReason: 'polyomavirus/decoy cells' });
  const sP = { manualCategory: 'NON_DIAGNOSTICO', manualReason: 'polyomavirus/decoy cells' };
  // Filippo: con polyoma + terapia citare entrambi; dopo ND niente "possibile mimica di HGUC"
  const iE = inp({ ...auc, celluleUroteliali: 'scarse', reperti: { polyoma: true, effettoTerapia: true } });
  const rE = classify(iE);
  const aE = rE.alert.find(a => a.tipo === 'confondente');
  eq('motivo con entrambi i confondenti', require('../referto.js').motivoRiclassifica(aE, iE), 'polyomavirus/decoy cells ed effetto terapia');
  const tE = buildReferto(iE, rE, { manualCategory: 'NON_DIAGNOSTICO', manualReason: 'polyomavirus/decoy cells ed effetto terapia' });
  check('ND manuale → nota con entrambe le cause',
    tE.includes(SCUSA + 'effetto citopatico da polyomavirus (decoy cells) ed effetto terapia; tuttavia, per cellularità uroteliale ridotta,'));
  check('ND manuale → tracciatura con entrambi i motivi', tE.includes('per la presenza di polyomavirus/decoy cells ed effetto terapia.'));
  check('ND manuale → messaggio "possibile mimica" assente', !/possibile mimica/.test(tP) && !/possibile mimica/.test(tE));
  check('NHGUC manuale → messaggio "possibile mimica" presente (invariato)', /possibile mimica/.test(tN));
  check('AUC calcolato → messaggio "possibile mimica" presente (invariato)', /possibile mimica/.test(buildReferto(iP, rP, {})));

  const svE = require('../referto.js').sceltaManualeValida;
  const sE = { manualCategory: 'NON_DIAGNOSTICO', manualReason: 'polyomavirus/decoy cells ed effetto terapia', origine: 'AUC', alertTipo: 'confondente' };
  check('scelta ND con entrambi i confondenti → valida', svE(sE, iE, rE));
  const iE1 = inp({ ...auc, celluleUroteliali: 'scarse', reperti: { polyoma: true } });
  check('tolto un confondente → scelta annullata', !svE(sE, iE1, classify(iE1)));
  const iSH = inp({ ncRatio: '>=0.7', nCellule: 'sottoSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true }, reperti: { polyoma: true } });
  check('SHGUC → AUC manuale: "possibile mimica" presente', /possibile mimica/.test(buildReferto(iSH, classify(iSH), { manualCategory: 'AUC', manualReason: 'polyomavirus/decoy cells' })));

  // copertura aggiuntiva chiesta dalla revisione
  const sv = require('../referto.js').sceltaManualeValida;
  const iA = inp({ ...auc, reperti: { polyoma: true } });
  check('scelta ND annullata se il campione torna adeguato', !sv({ ...sP, origine: 'AUC', alertTipo: 'confondente' }, iA, classify(iA)));
  const iO = inp({ ...auc, oscuramento: 'severo', reperti: { polyoma: true } });
  check('oscuramento severo senza causa → "per oscuramento severo,"',
    buildReferto(iO, classify(iO), sP).includes('tuttavia, per oscuramento severo, il campione'));
  const iL = inp({ ...auc, cellularitaAdeguata: false, reperti: { polyoma: true } });
  check('legacy cellularitaAdeguata=false → nota con cellularità ridotta',
    buildReferto(iL, classify(iL), sP).includes('tuttavia, per cellularità uroteliale ridotta, il campione'));
}

section('0.3.9 — avviso "origineIncerta" (Sì + criteri di alto grado completi)');
{
  const hg = { ncRatio: '>=0.7', nCellule: 'pariOSopraSoglia', caratteri: { ipercromasia: 'severa', membranaIrregolare: true } };
  const trova = (r) => r.alert.find(x => x.tipo === 'origineIncerta');

  // Classe 1: Sì + N/C >= 0,7 + criteri completi → avviso, solo UI, categoria invariata
  const iA = inp({ ...hg, neoplasiaNonUroteliale: 'si', nonUrotelialeTipo: 'adenocarcinoma' });
  const rA = classify(iA);
  eq('si + criteri completi → categoria invariata ALTRE_NEOPLASIE', rA.categoria, 'ALTRE_NEOPLASIE');
  const aA = trova(rA);
  check('si + criteri completi → avviso origineIncerta solo UI, nessuna azione', !!aA && aA.soloUI === true && aA.azioneSuggerita === null);
  const tA = buildReferto(iA, rA, {});
  check('avviso origineIncerta non entra nel referto', !tA.includes('valutare “Possibile”') && !tA.includes('dubbio è tra HGUC'));
  eq('referto "si" invariato nella riga di categoria', tA.split('\n').filter(l => /secondo The Paris System/.test(l))[0],
    'ALTRA NEOPLASIA — PRIMITIVA O SECONDARIA (ADENOCARCINOMA) secondo The Paris System (TPS) 2022.');

  // Classe 2: nessun avviso se manca una delle condizioni
  check('si + nessuna popolazione (nCellule 0) → nessun avviso', !trova(classify(inp({ neoplasiaNonUroteliale: 'si', nonUrotelialeTipo: 'adenocarcinoma' }))));
  check('si + N/C < 0,7 → nessun avviso', !trova(classify(inp({ ...hg, ncRatio: '0.5-0.7', neoplasiaNonUroteliale: 'si' }))));
  check('si + criteri parziali → nessun avviso', !trova(classify(inp({ ...hg, caratteri: { ipercromasia: 'severa' }, neoplasiaNonUroteliale: 'si' }))));
  check('si + ipercromasia lieve + membrana (alto grado non completo) → nessun avviso',
    !trova(classify(inp({ ...hg, caratteri: { ipercromasia: 'lieve', membranaIrregolare: true }, neoplasiaNonUroteliale: 'si' }))));

  // Classe 3: altre voci non toccate
  check('possibile + criteri completi → nessun avviso origineIncerta', !trova(classify(inp({ ...hg, neoplasiaNonUroteliale: 'possibile' }))));
  check('no + criteri completi → nessun avviso origineIncerta', !trova(classify(inp({ ...hg, neoplasiaNonUroteliale: 'no' }))));
  check('legacy reperti.nonUroteliale + criteri completi → avviso',
    !!trova(classify(inp({ ...hg, reperti: { nonUroteliale: true } }))));
}

console.log(`\n${fail === 0 ? 'OK' : 'FALLITO'} — ${pass} pass, ${fail} fail`);
if (failures.length) { console.log('\nFallimenti:'); failures.forEach(f => console.log('  ✗ ' + f)); }
process.exit(fail === 0 ? 0 : 1);
