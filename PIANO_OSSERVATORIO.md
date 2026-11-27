# PIANO DI PROGETTO — Osservatorio Psicologia dello Sport

> **Istruzioni per l'agente (leggere per prime)**
>
> - L'utente **non è un programmatore**. Lavora in "vibe coding": spiega ogni passaggio in italiano semplice, senza dare nulla per scontato.
> - Il computer dell'utente è **Windows**. Tutti i comandi da terminale devono essere per Windows (PowerShell).
> - Lavora **una fase alla volta**, nell'ordine indicato. Alla fine di ogni fase **fermati**, scrivi all'utente cosa hai fatto e cosa deve controllare, e aspetta il suo OK prima di passare alla fase successiva.
> - Ogni volta che l'utente deve fare qualcosa a mano (creare un account, cliccare un pulsante su un sito, avviare un comando), dagli i passaggi **numerati, uno per uno**, indicando esattamente dove cliccare e cosa scrivere.
> - **Costo zero è un requisito vincolante.** Non usare servizi a pagamento, API a pagamento, né servizi che richiedono una carta di credito. Non usare AI/LLM a pagamento.
> - Preferisci **zero dipendenze esterne**. Se una libreria è davvero necessaria, al massimo una o due, e spiega perché.
> - Tieni aggiornato il file `LOG_LAVORO.md` nella cartella del progetto: data, fase, cosa è stato fatto, problemi incontrati, decisioni prese.
> - Se una fonte indicata in questo piano non funziona o è cambiata, **non inventare**: segnalalo all'utente, proponi un'alternativa gratuita e aspetta la sua scelta.

---

## 1. Obiettivo

Uno strumento **personale** (lo usa solo l'utente) che ogni giorno raccoglie automaticamente le novità di **psicologia dello sport** e di **ricerca accademica** collegata, le ordina per importanza con un punteggio a regole fisse (senza AI) e le mostra in una pagina web con filtri, ricerca e la possibilità di dare un giudizio a ogni notizia.

Ispirazione: l'osservatorio di notizie AI su https://enkk.me/aio/ (raccolta automatica → filtro → giudizio umano Interessante/Ok/Meh).

## 2. Requisiti decisi dall'utente

| Tema | Decisione |
|---|---|
| Chi lo usa | Solo l'utente (uso personale) |
| Ambiti | Psicologia dello sport + ricerca accademica |
| Collegamento al blog mynd | Nessuno: progetto separato |
| Costi | Solo gratis. Niente AI a pagamento |
| Lingua dell'interfaccia | Italiano |

## 3. Architettura (tutto gratuito)

- **Codice e dati**: un repository su **GitHub** (account gratuito). Il repository sarà **pubblico**, perché GitHub Pages gratuito funziona solo con repository pubblici. Non contiene dati personali: le notizie sono pubbliche e i giudizi dell'utente restano solo nel suo browser.
- **Raccolta automatica**: uno script **Node.js** (versione 20 o superiore) eseguito ogni mattina da **GitHub Actions**.
- **Pagina web**: HTML + CSS + JavaScript semplice (Vanilla JS, niente framework), pubblicata con **GitHub Pages**.
- **Dati**: file JSON dentro il repository, aggiornati dallo script.
- **Giudizi, preferiti e impostazioni dell'utente**: salvati nel `localStorage` del browser, con funzione di esportazione e importazione per fare il backup.

### Struttura delle cartelle

```
osservatorio-psicologia/
├── index.html
├── style.css
├── app.js
├── config/
│   ├── fonti.json            ← elenco delle fonti, attivabili/disattivabili
│   └── parole-chiave.json    ← parole chiave e pesi del punteggio (modificabile dall'utente)
├── scripts/
│   └── raccogli.mjs          ← script di raccolta, deduplica e punteggio
├── data/
│   ├── notizie.json          ← notizie degli ultimi 90 giorni
│   └── archivio/AAAA-MM.json ← notizie più vecchie, divise per mese
├── .github/workflows/
│   └── raccolta.yml          ← automazione giornaliera
├── LOG_LAVORO.md
└── README.md                 ← istruzioni d'uso in italiano per l'utente
```

## 4. Le fonti (tutte gratuite e senza chiave API)

L'agente deve **verificare che ogni fonte risponda davvero** prima di usarla, e fermarsi a chiedere se qualcosa non funziona.

| # | Categoria | Fonte | Come si interroga |
|---|---|---|---|
| 1 | Studi pubblicati | **Crossref API** (`https://api.crossref.org`) per le riviste di psicologia dello sport | Endpoint `/journals/{ISSN}/works` con filtro sulla data di pubblicazione degli ultimi giorni. Aggiungere il parametro `mailto` (email dell'utente, da chiedere) per l'accesso "polite". Riviste da includere (trovare l'ISSN corretto con `/journals?query=...` e farlo confermare all'utente): *Psychology of Sport and Exercise*, *Journal of Applied Sport Psychology*, *Journal of Sport & Exercise Psychology*, *Sport, Exercise, and Performance Psychology*, *International Journal of Sport and Exercise Psychology*, *The Sport Psychologist*, *Journal of Clinical Sport Psychology*, *International Review of Sport and Exercise Psychology* |
| 2 | Studi pubblicati | **PubMed** tramite E-utilities (`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/`) | `esearch` con una query sui temi (es. `"sport psychology" OR athlete* AND (motivation OR anxiety OR burnout OR "mental health" OR performance)`) limitata agli ultimi giorni, poi `efetch` per titolo, abstract, rivista, DOI. Rispettare il limite di 3 richieste al secondo; passare i parametri `tool` ed `email` |
| 3 | Preprint | **PsyArXiv** tramite OSF API (`https://api.osf.io/v2/preprints/`, filtro `provider=psyarxiv`) | Scaricare i preprint recenti e tenere solo quelli che superano il punteggio. Se la API non permette un filtraggio pratico, proporre **Europe PMC** (sezione preprint) come alternativa |
| 4 | Divulgazione | **Google News RSS** | `https://news.google.com/rss/search?q=...` con due ricerche: una in italiano (`"psicologia dello sport"`, `hl=it&gl=IT&ceid=IT:it`) e una in inglese (`"sport psychology"`, `hl=en-US&gl=US&ceid=US:en`) |
| 5 | Divulgazione | **BPS Research Digest** | Verificare se esiste un feed RSS funzionante; se non esiste, segnalarlo e saltarla |

Ogni fonte in `config/fonti.json` deve avere: `id`, `nome`, `categoria` (`studi` / `preprint` / `divulgazione`), `peso` (bonus di punteggio della fonte), `attiva` (true/false).

## 5. Formato di una notizia (in `data/notizie.json`)

```json
{
  "id": "hash stabile ricavato dal DOI o dall'URL normalizzato",
  "titolo": "...",
  "abstract": "prime 400 battute dell'abstract o della descrizione",
  "url": "link alla fonte originale",
  "doi": "se presente, altrimenti null",
  "fonte": "id della fonte",
  "rivista": "nome della rivista, se è uno studio",
  "categoria": "studi | preprint | divulgazione",
  "tipoStudio": "meta-analisi | revisione | rct | altro | null",
  "dataPubblicazione": "AAAA-MM-GG",
  "dataScoperta": "AAAA-MM-GG (giorno in cui lo script l'ha trovata la prima volta)",
  "punteggio": 7,
  "motivi": ["+3 parola chiave: burnout", "+3 meta-analisi", "+2 rivista specializzata"],
  "scartata": false
}
```

**Deduplica**: la stessa notizia trovata da due fonti (stesso DOI, oppure stesso URL normalizzato, oppure titolo identico dopo aver tolto maiuscole e punteggiatura) va salvata **una volta sola**, conservando i link di entrambe le fonti in un campo `altriLink`.

## 6. Il punteggio (senza AI)

Tutte le regole stanno in `config/parole-chiave.json`, così l'utente può modificarle senza toccare il codice.

1. **Parole chiave del tema** (cercate in titolo e abstract, senza distinzione tra maiuscole e minuscole, sia in inglese sia in italiano): ognuna ha un peso da +1 a +3. Lista iniziale da proporre all'utente: *athlete, coach, sport psychology, performance anxiety, burnout, motivation, self-efficacy, mental toughness, resilience, flow, team cohesion, injury, concussion, mental health, mindfulness, imagery, goal setting, overtraining, talent development, youth sport, atleta, allenatore, psicologia dello sport, ansia da prestazione*.
2. **Tipo di studio** (riconosciuto da parole nel titolo o nell'abstract): meta-analisi +3, revisione sistematica +3, studio randomizzato controllato (RCT) +2.
3. **Fonte**: il `peso` della fonte (le riviste specializzate valgono di più di Google News).
4. **Parole da escludere** (es. *betting, scommesse, casino, sponsored*): punti in meno.
5. **Soglia**: sotto un valore stabilito nel file di configurazione (proporre 3) la notizia ha `scartata: true`. Le notizie scartate **non vengono cancellate**: restano visibili nel filtro "Scartate".
6. Ogni punto assegnato va scritto nel campo `motivi`, così l'utente vede **perché** una notizia ha quel punteggio.

## 7. La pagina web

Interfaccia in italiano, leggibile su PC e su telefono, con modalità chiara e scura.

**Struttura dall'alto verso il basso:**
1. Intestazione: titolo, data dell'ultimo aggiornamento, pulsanti "Come funziona", "Impostazioni".
2. Barra di ricerca (cerca in titolo e abstract).
3. Filtri pronti (pulsanti):
   - **Da leggere**: notizie non scartate e non ancora giudicate (filtro predefinito)
   - **La mia selezione**: giudicate "Interessante"
   - **Meglio della settimana**: punteggio più alto degli ultimi 7 giorni
   - **Solo studi** (studi pubblicati + preprint)
   - **Divulgazione**
   - **Preferiti**
   - **Scartate**
4. Filtri avanzati (pannello apribile): categoria, fonte, periodo (oggi / 7 giorni / 30 giorni / tutto), giudizio, punteggio minimo.
5. Elenco delle notizie raggruppate per giorno di scoperta. Ogni scheda mostra: data, categoria (con colore), titolo cliccabile (apre la fonte in una nuova scheda), rivista o fonte, punteggio con i `motivi` visibili al passaggio o al tocco, abstract accorciato con "mostra tutto", tre pulsanti **Interessante / Ok / Meh**, stella per i preferiti.
6. Le notizie arrivate **dopo l'ultima visita** sono evidenziate con un'etichetta "Nuova".
7. Caricamento progressivo: mostrare 50 notizie alla volta con un pulsante "Carica altre".

**Impostazioni (salvate nel `localStorage`):**
- Modalità scura sì/no
- Evidenzia le novità dall'ultima visita sì/no
- Ricorda gli ultimi filtri usati sì/no
- **Esporta i miei giudizi** (scarica un file JSON) e **Importa i miei giudizi** (carica il file), per il backup e per passare da un dispositivo all'altro

**Pagina "Come funziona"**: spiegazione semplice delle fonti, del punteggio e della soglia.

## 8. Automazione giornaliera (GitHub Actions)

File `.github/workflows/raccolta.yml`:
- Esecuzione automatica ogni giorno alle **05:00 UTC** (le 6 o le 7 in Italia, secondo l'ora legale).
- Avvio manuale possibile con un pulsante (`workflow_dispatch`), per i test.
- Passaggi: scarica il repository → installa Node 20 → esegue `scripts/raccogli.mjs` → se `data/` è cambiata, fa un commit automatico con messaggio `Raccolta del AAAA-MM-GG` → push.
- Permessi minimi necessari: `contents: write`.
- Se una fonte fallisce, lo script **non deve fermarsi**: registra l'errore, continua con le altre fonti e scrive in `data/stato.json` l'esito di ogni fonte (ok / errore / numero di notizie trovate). La pagina mostra un piccolo avviso se una fonte ha dato errore.
- Avvisare l'utente che GitHub può **disattivare le esecuzioni programmate** di un repository pubblico dopo un lungo periodo senza attività, e spiegargli come riattivarle.

## 9. Fasi di lavoro

Ogni fase si chiude con una **verifica fatta dall'utente**. Non passare alla fase successiva senza il suo OK.

### Fase 0 — Preparazione
1. Verificare se sul PC dell'utente è installato **Node.js** versione 20 o superiore (comando `node -v` in PowerShell). Se manca o è vecchio, guidare l'installazione passo per passo dal sito ufficiale nodejs.org (versione LTS).
2. Verificare se è installato **Git** (`git --version`). Se manca, guidare l'installazione.
3. Chiedere all'utente se ha un **account GitHub**. Se non ce l'ha, guidarlo nella creazione (lo crea lui, a mano).
4. Chiedere all'utente l'**email** da usare nei parametri `mailto`/`email` di Crossref e PubMed.
5. Creare la struttura delle cartelle e il file `LOG_LAVORO.md`.

**Verifica dell'utente**: `node -v` e `git --version` mostrano una versione; la cartella del progetto esiste.

### Fase 1 — Raccolta dalle fonti
1. Creare `config/fonti.json`.
2. Scrivere in `scripts/raccogli.mjs` una funzione per ogni fonte, che restituisca le notizie nel formato della sezione 5.
3. Provare ogni fonte singolarmente e mostrare all'utente quante notizie ha trovato e 2-3 titoli di esempio.
4. Aggiungere la deduplica e il salvataggio in `data/notizie.json`, unendo le notizie nuove a quelle già presenti senza duplicati e spostando quelle più vecchie di 90 giorni in `data/archivio/`.

**Verifica dell'utente**: eseguire `node scripts/raccogli.mjs` e aprire `data/notizie.json`; ci sono notizie pertinenti, senza doppioni.

### Fase 2 — Punteggio
1. Creare `config/parole-chiave.json` con la lista iniziale della sezione 6 e **mostrarla all'utente** perché la approvi o la modifichi.
2. Applicare il punteggio e il campo `motivi` a ogni notizia.
3. Mostrare all'utente le 10 notizie con punteggio più alto e 10 notizie scartate, per capire se la soglia è giusta. Regolare con lui pesi e soglia.

**Verifica dell'utente**: le notizie in cima sono davvero quelle interessanti; tra le scartate non ci sono notizie importanti.

### Fase 3 — Pagina web
1. Creare `index.html`, `style.css`, `app.js` secondo la sezione 7.
2. Spiegare all'utente come aprirla **in locale** sul PC. Attenzione: aprendo il file con doppio clic il caricamento dei dati non funziona. Serve un piccolo server locale (ad esempio `npx serve .` dalla cartella del progetto); dare il comando esatto e dire quale indirizzo aprire nel browser.
3. Provare con l'utente: filtri, ricerca, giudizi, preferiti, modalità scura, esportazione e importazione dei giudizi, etichetta "Nuova".

**Verifica dell'utente**: tutte le funzioni della sezione 7 funzionano su PC; la pagina è leggibile anche restringendo la finestra (simulazione telefono).

### Fase 4 — Pubblicazione e automazione
1. Guidare l'utente, passo per passo, nella creazione del repository pubblico `osservatorio-psicologia` su GitHub.
2. Collegare la cartella locale al repository e fare il primo invio (push), spiegando ogni comando.
3. Creare `.github/workflows/raccolta.yml` (sezione 8).
4. Guidare l'utente nell'attivazione di **GitHub Pages** (Settings → Pages → pubblicazione dal ramo principale) e dirgli l'indirizzo finale della pagina.
5. Far avviare manualmente il workflow una volta (scheda Actions → pulsante "Run workflow") e verificare con l'utente che il commit automatico compaia.
6. Scrivere il `README.md` per l'utente: come aprire la pagina, come modificare parole chiave e fonti, come avviare la raccolta a mano, come fare il backup dei giudizi, cosa fare se una fonte smette di funzionare.

**Verifica dell'utente**: la pagina si apre all'indirizzo di GitHub Pages anche dal telefono; il giorno dopo compaiono notizie nuove senza che l'utente abbia fatto nulla.

## 10. Fuori da questo piano (eventuali sviluppi futuri, NON da fare ora)

- Sincronizzazione dei giudizi tra PC e telefono con Firebase (piano gratuito Spark).
- Riassunti e traduzioni in italiano con un'AI gratuita con limiti d'uso.
- Punteggio che "impara" dai giudizi dell'utente (le parole delle notizie giudicate Interessante guadagnano peso).
- Raggruppamento delle notizie correlate sotto una notizia principale.

## 11. Criteri di completamento

Il progetto è finito quando:
- [ ] la raccolta parte da sola ogni mattina e gli errori di una fonte non bloccano le altre;
- [ ] non ci sono notizie doppie;
- [ ] ogni notizia mostra punteggio e motivi;
- [ ] tutti i filtri, la ricerca, i giudizi, i preferiti, la modalità scura e l'etichetta "Nuova" funzionano;
- [ ] l'esportazione e l'importazione dei giudizi funzionano;
- [ ] la pagina è online su GitHub Pages e leggibile da telefono;
- [ ] il `README.md` in italiano spiega all'utente come usare e modificare lo strumento;
- [ ] il costo è zero e non è stata inserita nessuna carta di credito.
