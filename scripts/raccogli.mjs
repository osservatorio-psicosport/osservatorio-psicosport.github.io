import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const PATH_FONTI = path.join(ROOT_DIR, "config", "fonti.json");
const PATH_PAROLE_CHIAVE = path.join(ROOT_DIR, "config", "parole-chiave.json");
const PATH_NOTIZIE = path.join(ROOT_DIR, "data", "notizie.json");
const PATH_STATO = path.join(ROOT_DIR, "data", "stato.json");
const DIR_ARCHIVIO = path.join(ROOT_DIR, "data", "archivio");
const PATH_ENV = path.join(ROOT_DIR, ".env");

const USER_AGENT =
  "OsservatorioPsicologiaSport/1.0 (https://osservatorio-psicosport.github.io)";

const PRIORITA_CATEGORIA = {
  studi: 3,
  preprint: 2,
  divulgazione: 1
};

const MESI_INGLESI = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12"
};

/**
 * Legge CONTACT_EMAIL da process.env oppure dal file locale .env (senza dipendenze).
 */
function caricaEmailContatto() {
  if (process.env.CONTACT_EMAIL && process.env.CONTACT_EMAIL.trim()) {
    return process.env.CONTACT_EMAIL.trim();
  }
  if (!fs.existsSync(PATH_ENV)) return "";
  const righe = fs.readFileSync(PATH_ENV, "utf8").split(/\r?\n/);
  for (const riga of righe) {
    const pulita = riga.trim();
    if (!pulita || pulita.startsWith("#")) continue;
    const eq = pulita.indexOf("=");
    if (eq === -1) continue;
    const chiave = pulita.slice(0, eq).trim();
    let valore = pulita.slice(eq + 1).trim();
    if (
      (valore.startsWith('"') && valore.endsWith('"')) ||
      (valore.startsWith("'") && valore.endsWith("'"))
    ) {
      valore = valore.slice(1, -1);
    }
    if (chiave === "CONTACT_EMAIL" && valore) {
      return valore.trim();
    }
  }
  return "";
}

function sanitizzaTestoErrore(messaggio, email) {
  let out = String(messaggio || "Errore sconosciuto");
  if (email) {
    out = out.split(email).join("[email-nascosta]");
    out = out.split(encodeURIComponent(email)).join("[email-nascosta]");
  }
  return out;
}

function pausa(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchConTimeout(url, options = {}, timeoutMs = 20000) {
  const headers = {
    "User-Agent": USER_AGENT,
    ...(options.headers || {})
  };
  const res = await fetch(url, {
    ...options,
    headers,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} da ${new URL(url).hostname}`);
  }
  return res;
}

function formattaDataISO(date) {
  return date.toISOString().slice(0, 10);
}

function sottraiGiorni(dataIso, giorni) {
  const d = new Date(`${dataIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - giorni);
  return formattaDataISO(d);
}

function differenzaGiorni(dataA, dataB) {
  const msA = Date.parse(`${dataA}T00:00:00Z`);
  const msB = Date.parse(`${dataB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return 0;
  return Math.floor((msA - msB) / 86400000);
}

function decodificaEntita(str) {
  const mappa = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " "
  };
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#([0-9]+);/g, (_, dec) =>
      String.fromCodePoint(parseInt(dec, 10))
    )
    .replace(/&([a-zA-Z]+);/g, (match, nome) =>
      mappa[nome.toLowerCase()] ?? match
    );
}

function pulisciTesto(str) {
  if (!str) return "";
  // Decodifica prima eventuale HTML escapato dentro tag RSS/XML, poi rimuove i tag
  const passo1 = decodificaEntita(String(str));
  const senzaTag = passo1.replace(/<[^>]+>/g, " ");
  const passo2 = decodificaEntita(senzaTag);
  return passo2.replace(/\s+/g, " ").trim();
}

function troncaAbstract(str, max = 400) {
  const pulito = pulisciTesto(str);
  if (!pulito || pulito.length <= max) return pulito;
  const taglio = pulito.slice(0, max - 1);
  const ultimoSpazio = taglio.lastIndexOf(" ");
  const base = ultimoSpazio > max * 0.6 ? taglio.slice(0, ultimoSpazio) : taglio;
  return `${base.trim()}…`;
}

function normalizzaDoi(doi) {
  if (!doi) return null;
  let pulito = String(doi)
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
  return pulito || null;
}

function normalizzaUrl(rawUrl) {
  if (!rawUrl) return "";
  try {
    const u = new URL(String(rawUrl).trim());
    u.protocol = u.protocol.toLowerCase();
    u.hostname = u.hostname.toLowerCase();
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|oc$|fbclid$|gclid$)/i.test(key)) {
        u.searchParams.delete(key);
      }
    }
    let href = u.toString();
    if (href.endsWith("/") && u.pathname !== "/") {
      href = href.slice(0, -1);
    }
    return href;
  } catch {
    return String(rawUrl).trim().replace(/\/+$/, "");
  }
}

function normalizzaTitolo(titolo) {
  if (!titolo) return "";
  return String(titolo)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function creaId(doi, url) {
  const chiave = doi ? `doi:${doi}` : `url:${normalizzaUrl(url)}`;
  return crypto.createHash("sha256").update(chiave).digest("hex").slice(0, 16);
}

function creaNotizia({
  titolo,
  abstract = "",
  url,
  doi = null,
  fonte,
  rivista = null,
  categoria,
  dataPubblicazione,
  dataScoperta
}) {
  const doiNorm = normalizzaDoi(doi);
  const urlPulito = String(url || "").trim();
  return {
    id: creaId(doiNorm, urlPulito),
    titolo: pulisciTesto(titolo),
    abstract: troncaAbstract(abstract, 400),
    url: urlPulito,
    doi: doiNorm,
    fonte,
    rivista: rivista ? pulisciTesto(rivista) : null,
    categoria,
    tipoStudio: null,
    dataPubblicazione,
    dataScoperta,
    punteggio: 0,
    motivi: [],
    scartata: false,
    altriLink: []
  };
}

function estraiDataCrossref(item, oggi) {
  const candidati = [
    item.published?.["date-parts"]?.[0],
    item["published-online"]?.["date-parts"]?.[0],
    item["published-print"]?.["date-parts"]?.[0],
    item.created?.["date-parts"]?.[0]
  ];
  const createdParts = item.created?.["date-parts"]?.[0];

  for (const parts of candidati) {
    if (!Array.isArray(parts) || !parts[0]) continue;
    const anno = String(parts[0]).padStart(4, "0");
    let dataIso = `${anno}-01-01`;

    if (parts.length >= 3 && parts[1] && parts[2]) {
      dataIso = `${anno}-${String(parts[1]).padStart(2, "0")}-${String(parts[2]).padStart(2, "0")}`;
    } else if (parts.length === 2 && parts[1]) {
      dataIso = `${anno}-${String(parts[1]).padStart(2, "0")}-01`;
    } else if (
      parts.length === 1 &&
      Array.isArray(createdParts) &&
      createdParts.length >= 3 &&
      String(createdParts[0]) === String(parts[0])
    ) {
      dataIso = `${String(createdParts[0]).padStart(4, "0")}-${String(createdParts[1]).padStart(2, "0")}-${String(createdParts[2]).padStart(2, "0")}`;
    }

    // Evita date future di copertina/volume (es. numeri 2027 pubblicati online oggi)
    if (dataIso <= oggi) {
      return dataIso;
    }
  }
  return oggi;
}

async function raccogliCrossref(fonte, email, oggi, giorniDefault) {
  const giorni = fonte.giorni || giorniDefault;
  const dataInizio = sottraiGiorni(oggi, giorni);
  let url = `https://api.crossref.org/journals/${encodeURIComponent(fonte.issn)}/works?filter=from-created-date:${dataInizio}&rows=50&sort=created&order=desc`;
  if (email) {
    url += `&mailto=${encodeURIComponent(email)}`;
  }

  const res = await fetchConTimeout(url, {
    headers: { Accept: "application/json" }
  });
  const json = await res.json();
  const items = json?.message?.items || [];

  const risultati = [];
  for (const item of items) {
    const titolo = item.title?.[0];
    const doi = normalizzaDoi(item.DOI);
    const link = item.URL || (doi ? `https://doi.org/${doi}` : "");
    if (!titolo || !link) continue;

    risultati.push(
      creaNotizia({
        titolo,
        abstract: item.abstract || "",
        url: link,
        doi,
        fonte: fonte.id,
        rivista: item["container-title"]?.[0] || fonte.nome,
        categoria: fonte.categoria,
        dataPubblicazione: estraiDataCrossref(item, oggi),
        dataScoperta: oggi
      })
    );
  }
  return risultati;
}

function estraiTagSingolo(xml, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1] : "";
}

function estraiDataPubMed(blocco, oggi) {
  const pubDate =
    estraiTagSingolo(blocco, "PubDate") ||
    estraiTagSingolo(blocco, "DateCompleted");
  if (!pubDate) return oggi;

  const year = estraiTagSingolo(pubDate, "Year").trim();
  if (!year) return oggi;

  const rawMonth = estraiTagSingolo(pubDate, "Month").trim();
  let month = "01";
  if (/^\d{1,2}$/.test(rawMonth)) {
    month = rawMonth.padStart(2, "0");
  } else if (rawMonth) {
    month = MESI_INGLESI[rawMonth.slice(0, 3).toLowerCase()] || "01";
  }

  const rawDay = estraiTagSingolo(pubDate, "Day").trim();
  const day = /^\d{1,2}$/.test(rawDay) ? rawDay.padStart(2, "0") : "01";
  return `${year.padStart(4, "0")}-${month}-${day}`;
}

async function raccogliPubMed(fonte, email, oggi, giorniDefault) {
  const giorni = fonte.giorni || giorniDefault;
  const maxRisultati = fonte.maxRisultati || 60;
  let searchUrl =
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed` +
    `&term=${encodeURIComponent(fonte.query)}` +
    `&reldate=${giorni}&datetype=edat&retmax=${maxRisultati}&retmode=json&tool=osservatorio_psicologia`;
  if (email) {
    searchUrl += `&email=${encodeURIComponent(email)}`;
  }

  const searchRes = await fetchConTimeout(searchUrl, {
    headers: { Accept: "application/json" }
  });
  const searchJson = await searchRes.json();
  const idList = searchJson?.esearchresult?.idlist || [];
  if (idList.length === 0) return [];

  const risultati = [];
  const batchSize = 40;
  for (let i = 0; i < idList.length; i += batchSize) {
    await pausa(400); // Limite NCBI: max 3 richieste al secondo
    const batch = idList.slice(i, i + batchSize);
    let fetchUrl =
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed` +
      `&id=${batch.join(",")}&retmode=xml&tool=osservatorio_psicologia`;
    if (email) {
      fetchUrl += `&email=${encodeURIComponent(email)}`;
    }

    const xml = await (await fetchConTimeout(fetchUrl)).text();
    const articoli = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) || [];

    for (const art of articoli) {
      const pmid = pulisciTesto(
        estraiTagSingolo(estraiTagSingolo(art, "MedlineCitation"), "PMID")
      );
      const titolo = estraiTagSingolo(art, "ArticleTitle");
      if (!pmid || !titolo) continue;

      const abstractMatches = [
        ...art.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/gi)
      ];
      const partiAbstract = abstractMatches
        .map((m) => {
          const attrs = m[1] || "";
          const labelMatch = attrs.match(/Label="([^"]+)"/i);
          const corpo = pulisciTesto(m[2]);
          return labelMatch && corpo ? `${labelMatch[1]}: ${corpo}` : corpo;
        })
        .filter(Boolean);

      const rivista = estraiTagSingolo(estraiTagSingolo(art, "Journal"), "Title");
      const pubmedData = estraiTagSingolo(art, "PubmedData");
      const doiMatch =
        pubmedData.match(/<ArticleId\s+IdType="doi"[^>]*>([\s\S]*?)<\/ArticleId>/i) ||
        art.match(/<ELocationID\s+EIdType="doi"[^>]*>([\s\S]*?)<\/ELocationID>/i);
      const doi = doiMatch ? normalizzaDoi(pulisciTesto(doiMatch[1])) : null;

      risultati.push(
        creaNotizia({
          titolo,
          abstract: partiAbstract.join(" "),
          url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
          doi,
          fonte: fonte.id,
          rivista,
          categoria: fonte.categoria,
          dataPubblicazione: estraiDataPubMed(art, oggi),
          dataScoperta: oggi
        })
      );
    }
  }

  return risultati;
}

function passaFiltroPsyArXiv(titolo, descrizione, termini) {
  if (!Array.isArray(termini) || termini.length === 0) return true;
  const testo = `${titolo || ""} ${descrizione || ""}`.toLowerCase();
  return termini.some((termine) => {
    const t = String(termine).toLowerCase().trim();
    if (!t) return false;
    // Per radici corte o parole singole usiamo confine sinistro di parola
    const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}`, "i").test(testo);
  });
}

async function raccogliPsyArXiv(fonte, oggi, giorniDefault) {
  const giorni = fonte.giorni || giorniDefault;
  const dataInizio = sottraiGiorni(oggi, giorni);
  const maxPagine = fonte.maxPagine || 5;

  let nextUrl = `https://api.osf.io/v2/preprints/?filter[provider]=psyarxiv&filter[date_published][gte]=${dataInizio}&page[size]=100`;
  const risultati = [];

  for (let pagina = 0; pagina < maxPagine && nextUrl; pagina++) {
    if (pagina > 0) await pausa(250);
    const res = await fetchConTimeout(nextUrl, {
      headers: { Accept: "application/json" }
    });
    const json = await res.json();
    const items = json?.data || [];

    for (const item of items) {
      const attrs = item.attributes || {};
      const links = item.links || {};
      const titolo = attrs.title || "";
      const descrizione = attrs.description || "";
      const url = links.html || links.preprint_doi || "";
      if (!titolo || !url) continue;

      if (!passaFiltroPsyArXiv(titolo, descrizione, fonte.filtroTesto)) {
        continue;
      }

      const doi = normalizzaDoi(attrs.doi || links.preprint_doi);
      const dataRaw = attrs.date_published || attrs.date_created || oggi;

      risultati.push(
        creaNotizia({
          titolo,
          abstract: descrizione,
          url,
          doi,
          fonte: fonte.id,
          rivista: "PsyArXiv",
          categoria: fonte.categoria,
          dataPubblicazione: String(dataRaw).slice(0, 10),
          dataScoperta: oggi
        })
      );
    }

    nextUrl = json?.links?.next || null;
  }

  return risultati;
}

async function raccogliRss(fonte, oggi, giorniDefault) {
  const giorni = fonte.giorni || giorniDefault;
  const dataLimite = sottraiGiorni(oggi, giorni);
  const xml = await (await fetchConTimeout(fonte.url)).text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

  const risultati = [];
  for (const item of items) {
    const titolo = pulisciTesto(estraiTagSingolo(item, "title"));
    const link = pulisciTesto(estraiTagSingolo(item, "link"));
    if (!titolo || !link) continue;

    const pubDateRaw = pulisciTesto(estraiTagSingolo(item, "pubDate"));
    let dataPubblicazione = oggi;
    if (pubDateRaw) {
      const parsed = new Date(pubDateRaw);
      if (!Number.isNaN(parsed.getTime())) {
        dataPubblicazione = formattaDataISO(parsed);
        if (dataPubblicazione < dataLimite) continue;
      }
    }

    const sourceTesto = pulisciTesto(estraiTagSingolo(item, "source"));
    const descPulita = pulisciTesto(estraiTagSingolo(item, "description"));
    // Google News ripete spesso titolo + testata nella descrizione
    const normTitolo = normalizzaTitolo(titolo);
    const normDesc = normalizzaTitolo(descPulita);
    const abstract =
      !descPulita ||
      normDesc === normTitolo ||
      normDesc.startsWith(normTitolo.slice(0, 40))
        ? ""
        : descPulita;

    risultati.push(
      creaNotizia({
        titolo,
        abstract,
        url: link,
        doi: null,
        fonte: fonte.id,
        rivista: sourceTesto || null,
        categoria: fonte.categoria,
        dataPubblicazione,
        dataScoperta: oggi
      })
    );
  }

  return risultati;
}

function aggiungiLinkAlternativo(lista, fonte, url) {
  if (!url) return;
  const norm = normalizzaUrl(url);
  if (!lista.some((x) => normalizzaUrl(x.url) === norm)) {
    lista.push({ fonte, url });
  }
}

function fondiNotizie(esistente, nuova) {
  const prioEsistente = PRIORITA_CATEGORIA[esistente.categoria] || 0;
  const prioNuova = PRIORITA_CATEGORIA[nuova.categoria] || 0;
  const preferisciNuova = prioNuova > prioEsistente;

  const principale = preferisciNuova ? { ...nuova } : { ...esistente };
  const secondaria = preferisciNuova ? esistente : nuova;

  // Conserviamo sempre l'id e la prima data di scoperta di chi era già salvato
  principale.id = esistente.id;
  principale.dataScoperta =
    esistente.dataScoperta <= nuova.dataScoperta
      ? esistente.dataScoperta
      : nuova.dataScoperta;
  principale.dataPubblicazione =
    esistente.dataPubblicazione <= nuova.dataPubblicazione
      ? esistente.dataPubblicazione
      : nuova.dataPubblicazione;

  if (!principale.doi && secondaria.doi) principale.doi = secondaria.doi;
  if (!principale.rivista && secondaria.rivista) {
    principale.rivista = secondaria.rivista;
  }
  if ((secondaria.abstract || "").length > (principale.abstract || "").length) {
    principale.abstract = secondaria.abstract;
  }

  const altriLink = Array.isArray(esistente.altriLink)
    ? [...esistente.altriLink]
    : [];
  if (Array.isArray(nuova.altriLink)) {
    for (const l of nuova.altriLink) {
      aggiungiLinkAlternativo(altriLink, l.fonte, l.url);
    }
  }
  if (normalizzaUrl(secondaria.url) !== normalizzaUrl(principale.url)) {
    aggiungiLinkAlternativo(altriLink, secondaria.fonte, secondaria.url);
  }
  principale.altriLink = altriLink;

  return principale;
}

function unisciDeduplicando(esistenti, raccolte) {
  const risultato = [];
  const indiceDoi = new Map();
  const indiceUrl = new Map();
  const indiceTitolo = new Map();

  function registraIndici(idx, item) {
    if (item.doi) indiceDoi.set(item.doi, idx);
    if (item.url) indiceUrl.set(normalizzaUrl(item.url), idx);
    for (const alt of item.altriLink || []) {
      if (alt.url) indiceUrl.set(normalizzaUrl(alt.url), idx);
    }
    const nt = normalizzaTitolo(item.titolo);
    if (nt.length >= 20) indiceTitolo.set(nt, idx);
  }

  function trovaDuplicato(item) {
    if (item.doi && indiceDoi.has(item.doi)) {
      return indiceDoi.get(item.doi);
    }
    const u = normalizzaUrl(item.url);
    if (u && indiceUrl.has(u)) {
      return indiceUrl.get(u);
    }
    const nt = normalizzaTitolo(item.titolo);
    if (nt.length >= 20 && indiceTitolo.has(nt)) {
      return indiceTitolo.get(nt);
    }
    return -1;
  }

  let nuoveAggiunte = 0;
  for (const item of esistenti) {
    const idx = trovaDuplicato(item);
    if (idx === -1) {
      const nuovoIdx = risultato.length;
      risultato.push(item);
      registraIndici(nuovoIdx, item);
    } else {
      risultato[idx] = fondiNotizie(risultato[idx], item);
      registraIndici(idx, risultato[idx]);
    }
  }

  for (const item of raccolte) {
    const idx = trovaDuplicato(item);
    if (idx === -1) {
      const nuovoIdx = risultato.length;
      risultato.push(item);
      registraIndici(nuovoIdx, item);
      nuoveAggiunte++;
    } else {
      risultato[idx] = fondiNotizie(risultato[idx], item);
      registraIndici(idx, risultato[idx]);
    }
  }

  risultato.sort((a, b) => {
    if (b.dataScoperta !== a.dataScoperta) {
      return b.dataScoperta.localeCompare(a.dataScoperta);
    }
    return b.dataPubblicazione.localeCompare(a.dataPubblicazione);
  });

  return { elenco: risultato, nuoveAggiunte };
}

function leggiJsonSicuro(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function contieneTermine(testo, termine, escludiContesti = []) {
  const t = String(termine || "").trim().toLowerCase();
  if (!t) return false;
  let sorgente = String(testo || "").toLowerCase();
  for (const contesto of escludiContesti || []) {
    const c = String(contesto || "").trim().toLowerCase();
    if (c) {
      sorgente = sorgente.split(c).join(" ");
    }
  }
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(t)}(?![\\p{L}\\p{N}])`, "iu");
  return re.test(sorgente);
}

function calcolaPunteggioNotizia(notizia, mappaFonti, regole) {
  const testo = `${notizia.titolo || ""} ${notizia.abstract || ""}`;
  let punteggio = 0;
  const motivi = [];
  let tipoStudio = null;

  // 1. Parole chiave del tema
  for (const voce of regole.paroleChiave || []) {
    const candidati = [voce.parola, ...(voce.varianti || [])];
    const trovato = candidati.some((c) =>
      contieneTermine(testo, c, voce.escludiContesti)
    );
    if (trovato) {
      punteggio += voce.peso;
      const segno = voce.peso >= 0 ? `+${voce.peso}` : `${voce.peso}`;
      motivi.push(`${segno} parola chiave: ${voce.parola}`);
    }
  }

  // 2. Tipo di studio
  for (const voce of regole.tipiStudio || []) {
    const trovato = (voce.pattern || []).some((p) => contieneTermine(testo, p));
    if (trovato) {
      tipoStudio = voce.tipo;
      punteggio += voce.peso;
      motivi.push(`+${voce.peso} ${voce.etichetta}`);
      break;
    }
  }
  if (!tipoStudio) {
    if (notizia.categoria === "studi" || notizia.categoria === "preprint") {
      tipoStudio = "altro";
    } else {
      tipoStudio = null;
    }
  }

  // 3. Peso della fonte
  const fonteCfg = mappaFonti.get(notizia.fonte);
  if (fonteCfg && fonteCfg.peso) {
    punteggio += fonteCfg.peso;
    const segno = fonteCfg.peso >= 0 ? `+${fonteCfg.peso}` : `${fonteCfg.peso}`;
    if (fonteCfg.tipo === "crossref") {
      motivi.push(`${segno} rivista specializzata`);
    } else if (fonteCfg.tipo === "pubmed") {
      motivi.push(`${segno} fonte accademica (PubMed)`);
    } else if (fonteCfg.tipo === "psyarxiv") {
      motivi.push(`${segno} preprint (PsyArXiv)`);
    } else {
      motivi.push(`${segno} fonte: ${fonteCfg.nome}`);
    }
  }

  // 4. Parole da escludere
  for (const voce of regole.paroleEscluse || []) {
    if (contieneTermine(testo, voce.parola)) {
      punteggio += voce.peso;
      motivi.push(`${voce.peso} parola esclusa: ${voce.parola}`);
    }
  }

  const soglia = typeof regole.soglia === "number" ? regole.soglia : 3;
  const scartata = punteggio < soglia;

  return {
    ...notizia,
    tipoStudio,
    punteggio,
    motivi,
    scartata
  };
}

function ordinaNotizie(elenco) {
  return elenco.sort((a, b) => {
    if (b.dataScoperta !== a.dataScoperta) {
      return b.dataScoperta.localeCompare(a.dataScoperta);
    }
    if ((b.punteggio || 0) !== (a.punteggio || 0)) {
      return (b.punteggio || 0) - (a.punteggio || 0);
    }
    return b.dataPubblicazione.localeCompare(a.dataPubblicazione);
  });
}

function archiviaOltre90Giorni(elenco, oggi) {
  const recenti = [];
  const daArchiviarePerMese = new Map();

  for (const n of elenco) {
    const eta = differenzaGiorni(oggi, n.dataScoperta || oggi);
    if (eta > 90) {
      const mese = (n.dataScoperta || oggi).slice(0, 7);
      if (!daArchiviarePerMese.has(mese)) {
        daArchiviarePerMese.set(mese, []);
      }
      daArchiviarePerMese.get(mese).push(n);
    } else {
      recenti.push(n);
    }
  }

  let totaleArchiviate = 0;
  if (daArchiviarePerMese.size > 0) {
    fs.mkdirSync(DIR_ARCHIVIO, { recursive: true });
    for (const [mese, listaMese] of daArchiviarePerMese.entries()) {
      const fileMese = path.join(DIR_ARCHIVIO, `${mese}.json`);
      const giaPresenti = leggiJsonSicuro(fileMese, []);
      const { elenco: unito } = unisciDeduplicando(giaPresenti, listaMese);
      fs.writeFileSync(fileMese, JSON.stringify(unito, null, 2) + "\n", "utf8");
      totaleArchiviate += listaMese.length;
    }
  }

  return { recenti, totaleArchiviate };
}

async function main() {
  const mostraDettagli = process.argv.includes("--dettagli");
  const soloRicalcolo = process.argv.includes("--ricalcola");
  const oggi = formattaDataISO(new Date());
  const config = leggiJsonSicuro(PATH_FONTI, null);
  const regole = leggiJsonSicuro(PATH_PAROLE_CHIAVE, null);

  if (!config || !Array.isArray(config.fonti)) {
    throw new Error("File config/fonti.json mancante o non valido.");
  }
  if (!regole || !Array.isArray(regole.paroleChiave)) {
    throw new Error("File config/parole-chiave.json mancante o non valido.");
  }

  const mappaFonti = new Map(config.fonti.map((f) => [f.id, f]));

  if (soloRicalcolo) {
    const esistenti = leggiJsonSicuro(PATH_NOTIZIE, []);
    const ricalcolate = ordinaNotizie(
      esistenti.map((n) => {
        const corretta =
          n.dataPubblicazione && n.dataPubblicazione > oggi
            ? { ...n, dataPubblicazione: n.dataScoperta || oggi }
            : n;
        return calcolaPunteggioNotizia(corretta, mappaFonti, regole);
      })
    );
    fs.writeFileSync(
      PATH_NOTIZIE,
      JSON.stringify(ricalcolate, null, 2) + "\n",
      "utf8"
    );
    const valide = ricalcolate.filter((n) => !n.scartata).length;
    const scartate = ricalcolate.length - valide;
    const statoEsistente = leggiJsonSicuro(PATH_STATO, null);
    if (statoEsistente && typeof statoEsistente === "object") {
      statoEsistente.totaleNotizie = ricalcolate.length;
      statoEsistente.notizieValide = valide;
      statoEsistente.notizieScartate = scartate;
      fs.writeFileSync(
        PATH_STATO,
        JSON.stringify(statoEsistente, null, 2) + "\n",
        "utf8"
      );
    }
    console.log(
      `Ricalcolo completato: totale=${ricalcolate.length}, valide=${valide}, scartate=${scartate}`
    );
    return;
  }

  const email = caricaEmailContatto();
  const giorniDefault = config.giorniPredefiniti || 14;
  const notizieRaccolte = [];
  const statoFonti = [];

  for (const fonte of config.fonti) {
    if (!fonte.attiva) {
      statoFonti.push({
        id: fonte.id,
        nome: fonte.nome,
        categoria: fonte.categoria,
        stato: "disattivata",
        trovate: 0,
        errore: null
      });
      continue;
    }

    try {
      let trovate = [];
      if (fonte.tipo === "crossref") {
        trovate = await raccogliCrossref(fonte, email, oggi, giorniDefault);
        await pausa(200);
      } else if (fonte.tipo === "pubmed") {
        trovate = await raccogliPubMed(fonte, email, oggi, giorniDefault);
      } else if (fonte.tipo === "psyarxiv") {
        trovate = await raccogliPsyArXiv(fonte, oggi, giorniDefault);
      } else if (fonte.tipo === "rss") {
        trovate = await raccogliRss(fonte, oggi, giorniDefault);
      } else {
        throw new Error(`Tipo fonte non supportato: ${fonte.tipo}`);
      }

      notizieRaccolte.push(...trovate);
      statoFonti.push({
        id: fonte.id,
        nome: fonte.nome,
        categoria: fonte.categoria,
        stato: "ok",
        trovate: trovate.length,
        errore: null
      });

      console.log(`[OK] ${fonte.nome} (${fonte.id}): ${trovate.length} notizie`);
      if (mostraDettagli && trovate.length > 0) {
        for (const esempio of trovate.slice(0, 3)) {
          console.log(`   - ${esempio.titolo} [${esempio.dataPubblicazione}]`);
        }
      }
    } catch (err) {
      const msg = sanitizzaTestoErrore(err?.message || err, email);
      statoFonti.push({
        id: fonte.id,
        nome: fonte.nome,
        categoria: fonte.categoria,
        stato: "errore",
        trovate: 0,
        errore: msg
      });
      console.error(`[ERRORE] ${fonte.nome} (${fonte.id}): ${msg}`);
    }
  }

  const esistenti = leggiJsonSicuro(PATH_NOTIZIE, []);
  const { elenco: unite, nuoveAggiunte } = unisciDeduplicando(
    esistenti,
    notizieRaccolte
  );
  const punteggiate = ordinaNotizie(
    unite.map((n) => calcolaPunteggioNotizia(n, mappaFonti, regole))
  );
  const { recenti, totaleArchiviate } = archiviaOltre90Giorni(
    punteggiate,
    oggi
  );

  fs.mkdirSync(path.dirname(PATH_NOTIZIE), { recursive: true });
  fs.writeFileSync(
    PATH_NOTIZIE,
    JSON.stringify(recenti, null, 2) + "\n",
    "utf8"
  );

  const notizieValide = recenti.filter((n) => !n.scartata).length;
  const notizieScartate = recenti.length - notizieValide;

  const statoFinale = {
    ultimoAggiornamento: new Date().toISOString(),
    dataRaccolta: oggi,
    totaleNotizie: recenti.length,
    notizieValide,
    notizieScartate,
    nuoveAggiunte,
    archiviate: totaleArchiviate,
    fonti: statoFonti
  };
  fs.writeFileSync(
    PATH_STATO,
    JSON.stringify(statoFinale, null, 2) + "\n",
    "utf8"
  );

  console.log(
    `\nRiepilogo: raccolte=${notizieRaccolte.length}, nuove=${nuoveAggiunte}, totale=${recenti.length}, valide=${notizieValide}, scartate=${notizieScartate}, archiviate=${totaleArchiviate}`
  );
}

main().catch((err) => {
  console.error("Errore fatale:", err?.message || err);
  process.exitCode = 1;
});
