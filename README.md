# Citologia urinaria — Sistema di Parigi (TPS 2022)

App web a pagina singola (HTML/CSS/JavaScript, nessuna dipendenza) per la categorizzazione
citologica secondo il Sistema di Parigi 2ª edizione (2022) e la generazione del referto.

Asse clinico: **alto grado vs non alto grado** (rule-out del carcinoma uroteliale di alto grado).

La versione 0.3 applica la regola TPS 2.0 di almeno due fra i tre criteri nucleari,
senza rendere obbligatoria l'ipercromasia. La distinzione SHGUC/HGUC usa “poche”
versus “molte” cellule diagnostiche e non un cutoff numerico rigido; la decisione deve
integrare intensità dell'atipia, tipo di campione e contesto clinico.

La versione 0.3.1 corregge il testo del referto per gli esiti negativi: "atipica" e il
quantificatore "poche/molte" sono terminologia TPS specifica dell'asse AUC/SHGUC/HGUC,
non descrittori generici — un caso NHGUC non li usa più.

La versione 0.3.2 aggiunge l'ingresso qualitativo a SHGUC: cellule con criteri completi ma
degenerate o mal preservate restano SHGUC anche se numerose. La soglia quantitativa è mostrata
come orientativa (≈5–10 cellule nelle basse vie, ≥10 nelle alte vie, da TPS 1.0; TPS 2.0 non
impone un cutoff rigido). L'avviso da confondente suggerisce di scendere di un solo gradino.
Il service worker non si registra più nelle anteprime in iframe.

La versione 0.3.3 gradua l'ipercromasia: lieve-moderata conta solo come criterio di AUC,
moderata-severa come criterio di alto grado (SHGUC/HGUC). Il confine AUC/SHGUC resta
qualitativo (N/C e numero/intensità dei criteri), non numerico.

La versione 0.3.4 corregge un difetto dell'interfaccia: una riclassificazione manuale restava
attiva anche dopo aver modificato i reperti, e il referto poteva riportare una categoria scelta
su un quadro non più presente. Ora viene annullata (con avviso) se cambiano la categoria
morfologica, l'alert che l'aveva proposta o il motivo.
Il paragrafo descrittivo del referto non nega più atipie inserite: nel non diagnostico resta solo
la frase di adeguatezza; nelle altre neoplasie si descrivono le cellule neoplastiche non uroteliali;
in un NHGUC con criteri insufficienti per AUC si riportano i criteri osservati.

La versione 0.3.5 rende esplicito il campione inadeguato: al posto della casella "Adeguatezza
verificata" c'è la scelta "Cellule uroteliali: adeguate / scarse / assenti o non valutabili".
Scarse o assenti danno campione inadeguato (in assenza di cellule atipiche: vedi 0.3.7), con frasi distinte nel
referto; l'etichetta della categoria è ora "CAMPIONE INADEGUATO".

La versione 0.3.6 sostituisce la casella "Neoplasia non uroteliale" con tre voci: No; Possibile
(carcinoma di alto grado, origine da definire: la categoria segue N/C e criteri e il referto
consiglia correlazione con storia clinica e imaging; se i criteri non raggiungono SHGUC compare
un avviso solo a schermo); Sì (morfologia non uroteliale → Altra neoplasia). Con oscuramento
severo una neoplasia non uroteliale è "limitato, ma diagnostico". Scrivere il tipo di neoplasia
con la scelta su "No" la porta a "Sì".

La versione 0.3.7: con cellule uroteliali scarse o assenti ma categoria SHGUC/HGUC il referto
dice "Campione a cellularità ridotta, ma diagnostico per la presenza di cellule fortemente
atipiche."; "assenti" con cellule diagnostiche numerose dà un avviso a schermo. Il referto
modificato a mano non viene più sovrascritto in silenzio (avviso e pulsante "Rigenera"); le
correzioni automatiche dei campi sono segnalate; il service worker non mette in cache pagine
d'errore; il pannello dei criteri chiuso non riceve il focus.
La frase di adeguatezza segue la categoria finale (anche manuale); un AUC con cellularità ridotta
o oscuramento è "Adeguato (…, ma diagnostico per la presenza di cellule uroteliali atipiche)".
Il pannello dei criteri non limita più LGUN alle urine spontanee.
Adeguatezza secondo TPS 2.0 (cap. 2, Fig. 2.1): un campione con cellule atipiche, sospette o
maligne (AUC incluso) è adeguato per definizione; fino alla 0.3.6 un AUC con cellule scarse o
oscuramento severo diventava inadeguato. "Cellule uroteliali = Assenti" azzera e disattiva i campi
di atipia uroteliale (combinazione impossibile, rifiutata anche dal classificatore).
Se un AUC su campione inadeguato viene riferito a un confondente (polyomavirus, effetto terapia),
il pulsante propone "Non diagnostico (ND)" invece di NHGUC: senza atipie si torna ai criteri di
adeguatezza. Il referto spiega il motivo in Nota; dopo una riclassificazione a NHGUC o ND la
prima riga descrive una "popolazione uroteliale con alterazioni morfologiche", non "atipica".
Dalla versione 0.3.8, se sono segnalati sia polyomavirus sia effetto terapia, il referto li cita
entrambi; dopo una riclassificazione a ND la Nota non riporta più "possibile mimica di HGUC".

La versione 0.3.9 aggiunge un avviso a schermo (non entra nel referto) quando è indicata
"neoplasia non uroteliale = Sì" ma N/C ≥ 0,7 e i criteri nucleari di alto grado sono completi:
il dubbio fra HGUC e altra neoplasia si risolve con "Possibile" (categoria dai criteri più nota
sull'origine). Nessuna riclassificazione automatica; categoria e testo del referto restano invariati.

## Uso

Aprire `index.html` in un browser (doppio clic) oppure installarla come PWA da
`https://infingardo.github.io/paris-urine/`.

## Test

    npm test

Esegue `tests/run.mjs`: casi su `classify()` e `buildReferto()`. Exit code 0 = tutti passano.

## Avvertenza

Strumento di supporto alla decisione. La categoria proposta va confermata con correlazione
clinico-strumentale. L'app non applica mai declassamenti automatici: i fattori confondenti
(polyomavirus/decoy cells, effetto terapia) generano solo un avviso; l'eventuale
riclassificazione è una scelta esplicita e tracciata del citopatologo.
