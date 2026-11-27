# Diario di lavoro — Osservatorio Psicologia dello Sport

## 2026-11-27 — Fase 0: Preparazione

### Cosa è stato fatto
- Verificato Node.js: presente versione `v25.9.0` (requisito: >= 20).
- Verificato Git: presente versione `2.56.1.windows.1`.
- Create le cartelle del progetto: `config/`, `scripts/`, `data/`, `data/archivio/`, `.github/workflows/`.
- Creato questo file `LOG_LAVORO.md`.
- Confermato dall'utente il possesso di un account GitHub.
- Salvata l'email di contatto per Crossref e PubMed esclusivamente nel file locale `.env`, protetto da `.gitignore` (mai scritta nel repository né in questo diario).

### Problemi incontrati
- Nessuno.

### Decisioni e punti in attesa
- Fase 0 completata e chiusa.

---

## 2026-11-27 — Fase 1: Raccolta dalle fonti

### Cosa è stato fatto
- Creati `.gitignore`, `.env.example` e `config/fonti.json` con le 12 fonti attive (8 riviste Crossref, PubMed, PsyArXiv, Google News Italiano e Google News Inglese).
- Scritto `scripts/raccogli.mjs` con zero dipendenze esterne (solo moduli nativi Node.js): raccolta per singola fonte, pulizia testi/abstract a max 400 caratteri, deduplica (per DOI, URL normalizzato e titolo normalizzato), archiviazione automatica oltre i 90 giorni in `data/archivio/` e salvataggio dello stato in `data/stato.json`.
- Eseguita la prima raccolta: tutte le 12 fonti hanno risposto `[OK]`, raccogliendo **137 notizie** salvate in `data/notizie.json`.
- Eseguita una seconda raccolta di prova per verificare la deduplica: `nuove=0`, `totale=137` (nessun duplicato creato).
- Verificato che l'email privata non compaia in nessuno dei file destinati al repository pubblico.

### Problemi incontrati e decisioni prese
- **BPS Research Digest**: verificati i possibili indirizzi RSS/FeedBurner, ma il feed non è più disponibile (errori 404/500 e FeedBurner chiuso). Come previsto dal piano, la fonte è stata esclusa.
- **Journal of Sport & Exercise Psychology**: su Crossref il titolo ufficiale usa la parola "and" invece di "&"; individuati e verificati gli ISSN corretti (`0895-2779`, `1543-2904`).
- Controllo finale sulla Fase 1 eseguito: tutti i campi validi, 0 duplicati, 0 email esposte; corrette le date future di Crossref (volumi con data di copertina futura pubblicati online oggi).

### Decisioni e punti in attesa
- Fase 1 completata e verificata.

---

## 2026-11-27 — Fase 2: Punteggio

### Cosa è stato fatto
- Creato `config/parole-chiave.json` con parole chiave (+1 / +2 / +3), tipi di studio (+2 / +3), parole escluse (-3 / -6) e soglia iniziale impostata a `3`.
- Aggiornato `scripts/raccogli.mjs` con:
  - correzione automatica delle date future Crossref alla data reale disponibile / data odierna;
  - calcolo automatico di `punteggio`, `motivi`, `tipoStudio` e `scartata`;
  - opzione `node scripts/raccogli.mjs --ricalcola` per ricalcolare subito i punteggi in locale dopo ogni modifica a `config/parole-chiave.json`;
  - salvataggio in `data/stato.json` dei conteggi `notizieValide` e `notizieScartate`.
- Rieseguita la raccolta completa e il test `--ricalcola`: **136 notizie totali**, di cui **64 valide** e **72 scartate**.

### Problemi incontrati e decisioni prese
- Dalle prime 10 scartate emerge che alcuni articoli pertinenti pubblicati sulle riviste specializzate (peso +2) restano appena sotto soglia (punteggio 2) se Crossref non fornisce l'abstract e il titolo contiene termini come `stress`, `group cohesion`, `attentional focus` o `satisfaction` non ancora presenti in `config/parole-chiave.json`.

### Decisioni e punti in attesa
- Taratura finale approvata dall'utente:
  - Portato a `+3` il peso delle 8 riviste specializzate in `config/fonti.json` così che tutti i loro articoli superino la soglia `3`.
  - Portata a `-12` la penalità per `supplemental material`, `acknowledgment`, `erratum` e `corrigendum` in `config/parole-chiave.json`, così restano sempre scartati.
  - Aggiornato `scripts/raccogli.mjs --ricalcola` per aggiornare anche i conteggi in `data/stato.json`.
  - Nuovi conteggi dopo il ricalcolo: **136 notizie totali**, **87 valide**, **49 scartate** (tra le scartate di Crossref rimangono solo 3 *Supplemental Material* e 1 *Acknowledgment*).
- Fase 2 completata e approvata.

---

## 2026-11-27 — Fase 3: Pagina web

### Cosa è stato fatto
- Creata l'interfaccia web completa in italiano con zero dipendenze esterne:
  - `index.html`: intestazione con data aggiornamento e banner errori/novità, barra di ricerca, 7 filtri pronti (*Da leggere*, *La mia selezione*, *Meglio della settimana*, *Solo studi*, *Divulgazione*, *Preferiti*, *Scartate*), pannello filtri avanzati, caricamento progressivo 50 notizie alla volta, modale *Impostazioni* e modale *Come funziona*.
  - `style.css`: design pulito e responsive per PC e telefono, con modalità chiara e modalità scura.
  - `app.js`: caricamento dati JSON, ricerca, filtri combinati, motivi del punteggio al passaggio o al tocco, espansione abstract ("Mostra tutto"), giudizi (*Interessante*, *Ok*, *Meh*), preferiti, etichetta *Nuova* dall'ultima visita, salvataggio in `localStorage`, esportazione e importazione JSON per il backup.
- Verifiche tecniche eseguite: sintassi JS valida (`node --check app.js`), corrispondenza di tutti gli ID tra `app.js` e `index.html`, test HTTP `200` su tutte le risorse e assenza di email nei file pubblici.

### Problemi incontrati
- Nessuno.

### Decisioni e punti in attesa
- Fase 3 completata e approvata.

---

## 2026-11-27 — Fase 4: Pubblicazione e automazione

### Cosa è stato fatto
- Creato `.github/workflows/raccolta.yml` con esecuzione giornaliera alle `05:00 UTC` (06:00/07:00 in Italia), avvio manuale `workflow_dispatch`, permessi minimi `contents: write`, lettura del Secret `CONTACT_EMAIL` e commit automatico solo se `data/` cambia.
- Creato `README.md` in italiano semplice con istruzioni d'uso, personalizzazione di fonti e parole chiave, avvio manuale, backup giudizi, gestione errori fonti e riattivazione del workflow dopo inattività.
- Creata l'Organization gratuita e neutra `osservatorio-psicosport` su GitHub (con appartenenza dell'utente impostata come **Private**).
- Creato il repository pubblico `https://github.com/osservatorio-psicosport/osservatorio-psicosport.github.io` e salvato il Secret `CONTACT_EMAIL` nelle impostazioni Actions.
- Rigenerata una storia Git locale pulita con autore neutro (`Osservatorio <noreply@osservatorio-psicosport.github.io>`), escluso `.env` tramite `.gitignore` e caricato il progetto su `main`.
- Attivato **GitHub Pages** su `main` (`/ (root)`) e verificato online su `https://osservatorio-psicosport.github.io/` (`HTTP 200` su tutti i file, **87 notizie valide** e **51 scartate**).
- Eseguita la prima prova manuale del workflow **Raccolta giornaliera**: conclusa con successo (`48s`) e creazione del commit automatico `9356c26` (`Raccolta del 2026-11-27`) da `github-actions[bot]`.
- Eliminato definitivamente il repository temporaneo iniziale.
- Verificato che nessun file destinato al repository pubblico contenga l'email privata né il nome personale dell'utente.

### Decisioni e punti in attesa
- **Progetto completato.** In attesa solo della verifica dell'utente dal telefono e del controllo automatico di domani mattina.


