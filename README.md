# Osservatorio Psicologia dello Sport

Strumento personale e a **costo zero** che raccoglie automaticamente ogni mattina studi pubblicati, preprint e notizie divulgative sulla psicologia dello sport, li ordina con un punteggio a regole fisse (senza AI) e li mostra in una pagina web consultabile da PC e da telefono.

---

## 1. Come aprire la pagina

### Online (GitHub Pages)
Una volta pubblicato il progetto su GitHub Pages, la pagina è raggiungibile al tuo indirizzo:

`https://osservatorio-psicosport.github.io/`

### Sul tuo PC in locale (Windows PowerShell)
> **Attenzione:** non aprire `index.html` con il doppio clic, perché per sicurezza il browser blocca il caricamento dei file JSON quando la pagina viene aperta direttamente dal disco.

1. Apri la cartella `osservatorio-psicologia`, fai clic destro in uno spazio vuoto e scegli **Apri nel Terminale** (PowerShell).
2. Scrivi e avvia:
   ```powershell
   npx serve .
   ```
   *(Se chiede `Ok to proceed? (y)`, premi `y` e Invio.)*
3. Apri nel browser l'indirizzo indicato (di solito `http://localhost:3000`).
4. Quando hai finito, torna in PowerShell e premi `Ctrl + C` per chiudere il server.

---

## 2. Come modificare parole chiave, pesi e soglia

Tutte le regole del punteggio stanno nel file `config/parole-chiave.json`:

- `"soglia"`: punteggio minimo per non finire tra le notizie **Scartate** (predefinito: `3`).
- `"paroleChiave"`: elenco delle parole cercate in titolo e abstract (con il relativo peso `+1`, `+2` o `+3`).
- `"tipiStudio"`: bonus automatici per meta-analisi (`+3`), revisioni sistematiche (`+3`) e RCT (`+2`).
- `"paroleEscluse"`: parole con punteggio negativo per tenere fuori risultati indesiderati (es. scommesse, *Supplemental Material*, *Acknowledgment*).

**Come modificarlo direttamente su GitHub:**
1. Apri il file `config/parole-chiave.json` nel tuo repository su GitHub.
2. Clicca sull'icona della **matita** in alto a destra (*Edit this file*).
3. Modifica parole, pesi o soglia facendo attenzione a non togliere virgole o virgolette.
4. Clicca **Commit changes…** in alto a destra e conferma.

Se fai la modifica sul tuo PC e vuoi ricalcolare subito i punteggi sulle notizie già salvate, esegui in PowerShell:
```powershell
node scripts/raccogli.mjs --ricalcola
```

---

## 3. Come attivare, disattivare o modificare le fonti

L'elenco delle fonti si trova in `config/fonti.json`. Ogni fonte ha tra le sue opzioni:
- `"attiva": true` oppure `false` (imposta `false` per spegnere temporaneamente una fonte senza cancellarla).
- `"peso"`: i punti bonus assegnati agli articoli provenienti da quella fonte.

---

## 4. Come avviare la raccolta a mano

### Su GitHub (consigliato, aggiorna direttamente il sito online)
1. Apri il tuo repository su GitHub e clicca sulla scheda **Actions** in alto.
2. Nel menu a sinistra clicca su **Raccolta giornaliera**.
3. A destra clicca su **Run workflow**, poi sul pulsante verde **Run workflow**.
4. Attendi circa 30–60 secondi: se ci sono notizie nuove, verranno salvate automaticamente nella cartella `data/`.

### Sul tuo PC (Windows PowerShell)
```powershell
node scripts/raccogli.mjs
```

---

## 5. Come fare il backup dei giudizi (e passare da PC a telefono)

I giudizi (**Interessante**, **Ok**, **Meh**) e i **Preferiti** sono salvati nella memoria locale del browser (`localStorage`) del dispositivo che stai usando.

1. Nella pagina dell'Osservatorio clicca su **Impostazioni**.
2. Clicca **Esporta i miei giudizi** per scaricare un file `.json` di backup.
3. Per ripristinarli su un altro dispositivo (o dopo aver cambiato browser), apri **Impostazioni** sull'altro dispositivo, clicca **Importa i miei giudizi** e seleziona il file scaricato.

---

## 6. Cosa fare se una fonte smette di funzionare

Lo script è progettato per **non bloccarsi**: se una singola fonte dà errore, continua regolarmente con tutte le altre e registra il problema in `data/stato.json`.

- Se succede, vedrai un piccolo **avviso giallo** nella parte alta della pagina web con il nome della fonte che non ha risposto.
- Spesso si tratta di un problema temporaneo del sito esterno che rientra il giorno dopo.
- Se l'errore continua per più giorni, puoi aprire `config/fonti.json` e cambiare `"attiva": true` in `"attiva": false` per quella fonte.

---

## 7. Attenzione: pausa automatica di GitHub dopo lunghi periodi di inattività

Su repository pubblici gratuiti, **GitHub disattiva automaticamente le esecuzioni programmate** se il progetto resta senza modifiche manuali per circa **60 giorni** (di solito riceverai un'email di avviso da GitHub qualche giorno prima).

**Come riattivare la raccolta automatica in 3 clic:**
1. Apri il tuo repository su GitHub.
2. Clicca sulla scheda **Actions** in alto.
3. Clicca su **Raccolta giornaliera** nel menu a sinistra e poi sul pulsante **Enable workflow**.

---

## 8. Privacy dell'email tecnica

Crossref e PubMed richiedono un indirizzo email tecnico per l'accesso gratuito alle loro API. Questa email **non è scritta in chiaro in nessun file pubblico**:
- sul tuo PC resta solo nel file locale `.env` (ignorato da Git tramite `.gitignore`);
- su GitHub resta cifrata nei **Repository Secrets** con il nome `CONTACT_EMAIL`.
