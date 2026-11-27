(() => {
  "use strict";

  const STORAGE_KEYS = {
    ratings: "obs_psicologia_giudizi",
    favorites: "obs_psicologia_preferiti",
    settings: "obs_psicologia_impostazioni",
    filters: "obs_psicologia_filtri",
    lastSeenDay: "obs_psicologia_ultimo_giorno_visto"
  };

  const DEFAULT_SETTINGS = {
    darkMode: false,
    highlightNew: true,
    rememberFilters: true
  };

  const DEFAULT_FILTERS = {
    preset: "da-leggere",
    search: "",
    category: "tutte",
    source: "tutte",
    period: "tutto",
    rating: "tutti",
    minScore: "tutti"
  };

  const PAGE_SIZE = 50;

  const state = {
    news: [],
    stato: null,
    fonti: [],
    fontiMap: new Map(),
    regole: null,
    ratings: {},
    favorites: new Set(),
    settings: { ...DEFAULT_SETTINGS },
    filters: { ...DEFAULT_FILTERS },
    sessionLastSeenDay: null,
    maxDiscoveryDate: "",
    visibleLimit: PAGE_SIZE,
    ratedDuringDaLeggere: new Set(),
    expandedAbstracts: new Set(),
    openPopoverId: null,
    lastFocusedBeforeModal: null
  };

  const els = {};

  function cacheDom() {
    const ids = [
      "last-updated",
      "header-counts",
      "btn-theme-quick",
      "theme-icon",
      "btn-how-it-works",
      "btn-settings",
      "source-error-banner",
      "source-error-text",
      "new-items-banner",
      "new-items-text",
      "btn-mark-seen",
      "search-input",
      "btn-clear-search",
      "results-summary",
      "btn-toggle-advanced",
      "advanced-active-badge",
      "advanced-panel",
      "filter-category",
      "filter-source",
      "filter-period",
      "filter-rating",
      "filter-min-score",
      "btn-reset-filters",
      "news-container",
      "load-more-wrap",
      "btn-load-more",
      "modal-settings",
      "opt-dark-mode",
      "opt-highlight-new",
      "opt-remember-filters",
      "backup-stats",
      "btn-export",
      "btn-import",
      "input-import-file",
      "import-feedback",
      "modal-how",
      "how-sources-list",
      "how-scoring-details"
    ];
    for (const id of ids) {
      els[id] = document.getElementById(id);
    }
    els.presetButtons = [...document.querySelectorAll(".preset-btn")];
  }

  function safeStorageGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignora eventuali limiti di spazio o navigazione privata restrittiva
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHttpUrl(url) {
    try {
      const u = new URL(String(url || ""));
      if (u.protocol === "http:" || u.protocol === "https:") {
        return u.toString();
      }
      return "#";
    } catch {
      return "#";
    }
  }

  function formatDateItalian(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || "—";
    const d = new Date(`${isoDate}T12:00:00Z`);
    return new Intl.DateTimeFormat("it-IT", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(d);
  }

  function formatShortDate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || "";
    const d = new Date(`${isoDate}T12:00:00Z`);
    return new Intl.DateTimeFormat("it-IT", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC"
    }).format(d);
  }

  function formatDateTime(isoTimestamp) {
    if (!isoTimestamp) return "—";
    const d = new Date(isoTimestamp);
    if (Number.isNaN(d.getTime())) return isoTimestamp;
    return new Intl.DateTimeFormat("it-IT", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(d);
  }

  function daysBetweenIso(todayIso, pastIso) {
    const a = Date.parse(`${todayIso}T00:00:00Z`);
    const b = Date.parse(`${pastIso}T00:00:00Z`);
    if (Number.isNaN(a) || Number.isNaN(b)) return 9999;
    return Math.floor((a - b) / 86400000);
  }

  function getTodayReferenceIso() {
    const nowIso = new Date().toISOString().slice(0, 10);
    if (state.maxDiscoveryDate && state.maxDiscoveryDate > nowIso) {
      return state.maxDiscoveryDate;
    }
    return nowIso;
  }

  function isNewItem(item) {
    if (!state.settings.highlightNew || !item.dataScoperta) return false;
    if (!state.sessionLastSeenDay) {
      return item.dataScoperta === state.maxDiscoveryDate;
    }
    return item.dataScoperta > state.sessionLastSeenDay;
  }

  function applyTheme() {
    const dark = Boolean(state.settings.darkMode);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    els["theme-icon"].textContent = dark ? "☀️" : "🌙";
    els["opt-dark-mode"].checked = dark;
  }

  function loadLocalState() {
    const savedRatings = safeStorageGet(STORAGE_KEYS.ratings, {});
    if (savedRatings && typeof savedRatings === "object" && !Array.isArray(savedRatings)) {
      state.ratings = savedRatings;
    }

    const savedFavs = safeStorageGet(STORAGE_KEYS.favorites, []);
    if (Array.isArray(savedFavs)) {
      state.favorites = new Set(savedFavs.filter((x) => typeof x === "string"));
    }

    const savedSettings = safeStorageGet(STORAGE_KEYS.settings, {});
    if (savedSettings && typeof savedSettings === "object") {
      state.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    }

    const savedDay = safeStorageGet(STORAGE_KEYS.lastSeenDay, null);
    state.sessionLastSeenDay = typeof savedDay === "string" ? savedDay : null;

    if (state.settings.rememberFilters) {
      const savedFilters = safeStorageGet(STORAGE_KEYS.filters, null);
      if (savedFilters && typeof savedFilters === "object") {
        state.filters = { ...DEFAULT_FILTERS, ...savedFilters };
      }
    }
  }

  function saveFiltersIfEnabled() {
    if (state.settings.rememberFilters) {
      safeStorageSet(STORAGE_KEYS.filters, state.filters);
    }
  }

  function persistLastSeenDay() {
    if (state.maxDiscoveryDate) {
      safeStorageSet(STORAGE_KEYS.lastSeenDay, state.maxDiscoveryDate);
    }
  }

  function syncFilterControlsFromState() {
    els["search-input"].value = state.filters.search;
    els["btn-clear-search"].hidden = !state.filters.search;
    els["filter-category"].value = state.filters.category;
    els["filter-source"].value = state.filters.source;
    els["filter-period"].value = state.filters.period;
    els["filter-rating"].value = state.filters.rating;
    els["filter-min-score"].value = state.filters.minScore;

    for (const btn of els.presetButtons) {
      const active = btn.dataset.preset === state.filters.preset;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    }

    const hasAdvanced =
      state.filters.category !== "tutte" ||
      state.filters.source !== "tutte" ||
      state.filters.period !== "tutto" ||
      state.filters.rating !== "tutti" ||
      state.filters.minScore !== "tutti";
    els["advanced-active-badge"].hidden = !hasAdvanced;
  }

  function populateSourcesSelect() {
    const select = els["filter-source"];
    const current = state.filters.source;
    select.innerHTML = '<option value="tutte">Tutte le fonti</option>';
    for (const f of state.fonti) {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.nome;
      select.appendChild(opt);
    }
    if ([...select.options].some((o) => o.value === current)) {
      select.value = current;
    } else {
      state.filters.source = "tutte";
    }
  }

  function renderHeaderAndBanners() {
    if (state.stato) {
      els["last-updated"].textContent = formatDateTime(state.stato.ultimoAggiornamento);
    } else {
      els["last-updated"].textContent = formatShortDate(state.maxDiscoveryDate) || "—";
    }

    const valide = state.news.filter((n) => !n.scartata).length;
    const scartate = state.news.length - valide;
    els["header-counts"].textContent = `${valide} notizie valide · ${scartate} scartate`;

    // Errori fonti
    const fontiErrore = (state.stato?.fonti || []).filter((f) => f.stato === "errore");
    if (fontiErrore.length > 0) {
      const nomi = fontiErrore.map((f) => f.nome).join(", ");
      els["source-error-text"].textContent =
        `Alcune fonti non hanno risposto nell'ultimo aggiornamento (${nomi}). Le altre fonti funzionano regolarmente.`;
      els["source-error-banner"].hidden = false;
    } else {
      els["source-error-banner"].hidden = true;
    }

    // Banner novità
    const nuoveCount = state.news.filter((n) => !n.scartata && isNewItem(n)).length;
    if (nuoveCount > 0) {
      els["new-items-text"].textContent =
        nuoveCount === 1
          ? "C'è 1 notizia nuova rispetto alla tua ultima visita."
          : `Ci sono ${nuoveCount} notizie nuove rispetto alla tua ultima visita.`;
      els["new-items-banner"].hidden = false;
    } else {
      els["new-items-banner"].hidden = true;
    }
  }

  function matchesPreset(item, preset, includePendingDaLeggere = true) {
    const today = getTodayReferenceIso();
    const rating = state.ratings[item.id] || null;
    const isFav = state.favorites.has(item.id);

    switch (preset) {
      case "da-leggere":
        if (item.scartata) return false;
        if (state.filters.rating !== "tutti") return true;
        if (!rating) return true;
        return includePendingDaLeggere && state.ratedDuringDaLeggere.has(item.id);
      case "selezione":
        return rating === "interessante";
      case "meglio-settimana":
        return !item.scartata && daysBetweenIso(today, item.dataScoperta) <= 7;
      case "solo-studi":
        return !item.scartata && (item.categoria === "studi" || item.categoria === "preprint");
      case "divulgazione":
        return !item.scartata && item.categoria === "divulgazione";
      case "preferiti":
        return isFav;
      case "scartate":
        return Boolean(item.scartata);
      default:
        return true;
    }
  }

  function updatePresetCounts() {
    const presets = [
      "da-leggere",
      "selezione",
      "meglio-settimana",
      "solo-studi",
      "divulgazione",
      "preferiti",
      "scartate"
    ];
    for (const p of presets) {
      const count = state.news.filter((n) => matchesPreset(n, p, false)).length;
      const badge = document.querySelector(`[data-count-for="${p}"]`);
      if (badge) badge.textContent = String(count);
    }
  }

  function getFilteredNews() {
    const today = getTodayReferenceIso();
    const query = state.filters.search.trim().toLowerCase();

    const list = state.news.filter((item) => {
      if (!matchesPreset(item, state.filters.preset, true)) return false;

      if (state.filters.category !== "tutte" && item.categoria !== state.filters.category) {
        return false;
      }

      if (state.filters.source !== "tutte" && item.fonte !== state.filters.source) {
        return false;
      }

      if (state.filters.period !== "tutto") {
        const diff = daysBetweenIso(today, item.dataScoperta);
        if (state.filters.period === "oggi" && diff !== 0) return false;
        if (state.filters.period === "7" && diff > 7) return false;
        if (state.filters.period === "30" && diff > 30) return false;
      }

      const rating = state.ratings[item.id] || null;
      if (state.filters.rating === "non-giudicate" && rating !== null) return false;
      if (
        ["interessante", "ok", "meh"].includes(state.filters.rating) &&
        rating !== state.filters.rating
      ) {
        return false;
      }

      if (state.filters.minScore !== "tutti") {
        const min = Number(state.filters.minScore);
        if ((item.punteggio || 0) < min) return false;
      }

      if (query) {
        const fonteNome = state.fontiMap.get(item.fonte)?.nome || item.fonte || "";
        const haystack = [
          item.titolo,
          item.abstract,
          item.rivista,
          fonteNome,
          ...(item.motivi || [])
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    if (state.filters.preset === "meglio-settimana") {
      list.sort((a, b) => {
        if ((b.punteggio || 0) !== (a.punteggio || 0)) {
          return (b.punteggio || 0) - (a.punteggio || 0);
        }
        return (b.dataScoperta || "").localeCompare(a.dataScoperta || "");
      });
    } else {
      list.sort((a, b) => {
        if ((b.dataScoperta || "") !== (a.dataScoperta || "")) {
          return (b.dataScoperta || "").localeCompare(a.dataScoperta || "");
        }
        if ((b.punteggio || 0) !== (a.punteggio || 0)) {
          return (b.punteggio || 0) - (a.punteggio || 0);
        }
        return (b.dataPubblicazione || "").localeCompare(a.dataPubblicazione || "");
      });
    }

    return list;
  }

  function categoryLabel(cat) {
    if (cat === "studi") return "Studi";
    if (cat === "preprint") return "Preprint";
    if (cat === "divulgazione") return "Divulgazione";
    return cat || "Altro";
  }

  function studyTypeLabel(tipo) {
    if (tipo === "meta-analisi") return "Meta-analisi";
    if (tipo === "revisione") return "Revisione sistematica";
    if (tipo === "rct") return "RCT";
    return null;
  }

  function buildCardHtml(item) {
    const rating = state.ratings[item.id] || null;
    const isFav = state.favorites.has(item.id);
    const isNew = isNewItem(item);
    const fonteNome = state.fontiMap.get(item.fonte)?.nome || item.fonte;
    const rivistaTesto = item.rivista && item.rivista !== fonteNome
      ? `${item.rivista} · ${fonteNome}`
      : item.rivista || fonteNome;

    const studyLabel = studyTypeLabel(item.tipoStudio);
    const safeUrl = safeHttpUrl(item.url);

    const motiviHtml = (item.motivi && item.motivi.length > 0
      ? item.motivi
      : ["Nessuna regola attivata"]
    )
      .map((m) => `<li>${escapeHtml(m)}</li>`)
      .join("");

    const altriLinksHtml = (item.altriLink || [])
      .map((alt) => {
        const nomeAlt = state.fontiMap.get(alt.fonte)?.nome || alt.fonte;
        return `<a href="${escapeHtml(safeHttpUrl(alt.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(nomeAlt)}</a>`;
      })
      .join(", ");

    const rawAbstract = item.abstract || "";
    const isLongAbstract = rawAbstract.length > 180;
    const isExpanded = state.expandedAbstracts.has(item.id);
    const shownAbstract =
      isLongAbstract && !isExpanded
        ? `${rawAbstract.slice(0, 175).trimEnd()}…`
        : rawAbstract;

    const pendingInDaLeggere =
      state.filters.preset === "da-leggere" &&
      state.filters.rating === "tutti" &&
      rating &&
      state.ratedDuringDaLeggere.has(item.id);

    const isPopoverOpen = state.openPopoverId === item.id;

    return `
      <article class="news-card${isNew ? " is-new" : ""}" data-id="${escapeHtml(item.id)}">
        <div class="card-top">
          <div class="card-badges">
            <span class="badge badge-${escapeHtml(item.categoria)}">${escapeHtml(categoryLabel(item.categoria))}</span>
            ${studyLabel ? `<span class="badge badge-study-type">${escapeHtml(studyLabel)}</span>` : ""}
            ${isNew ? '<span class="badge badge-new">Nuova</span>' : ""}
            <span class="card-date">Pubbl. ${escapeHtml(formatShortDate(item.dataPubblicazione))}</span>
          </div>

          <div class="score-wrap">
            <button
              type="button"
              class="score-trigger${(item.punteggio || 0) >= 6 ? " is-high" : ""}"
              data-action="toggle-score"
              aria-expanded="${isPopoverOpen ? "true" : "false"}"
              title="Vedi motivi del punteggio"
            >
              Punteggio: ${escapeHtml(String(item.punteggio ?? 0))}
            </button>
            <div class="score-popover" ${isPopoverOpen ? "" : "hidden"}>
              <p class="score-popover-title">Perché ha questo punteggio</p>
              <ul class="score-reasons">${motiviHtml}</ul>
            </div>
          </div>
        </div>

        <h3 class="card-title">
          <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(item.titolo)}
          </a>
        </h3>

        <p class="card-source">
          ${escapeHtml(rivistaTesto)}
          ${altriLinksHtml ? `<span class="card-alt-links">· Presente anche su: ${altriLinksHtml}</span>` : ""}
        </p>

        ${
          rawAbstract
            ? `<div class="card-abstract-wrap">
                <p class="card-abstract">${escapeHtml(shownAbstract)}</p>
                ${
                  isLongAbstract
                    ? `<button type="button" class="btn-link" data-action="toggle-abstract">
                        ${isExpanded ? "Mostra meno" : "Mostra tutto"}
                      </button>`
                    : ""
                }
              </div>`
            : ""
        }

        <div class="card-actions">
          <div class="rating-group" role="group" aria-label="Giudizio sulla notizia">
            <button
              type="button"
              class="rate-btn${rating === "interessante" ? " is-active" : ""}"
              data-action="rate"
              data-rate="interessante"
            >
              Interessante
            </button>
            <button
              type="button"
              class="rate-btn${rating === "ok" ? " is-active" : ""}"
              data-action="rate"
              data-rate="ok"
            >
              Ok
            </button>
            <button
              type="button"
              class="rate-btn${rating === "meh" ? " is-active" : ""}"
              data-action="rate"
              data-rate="meh"
            >
              Meh
            </button>
            ${
              pendingInDaLeggere
                ? '<span class="card-pending-note">Giudizio salvato</span>'
                : ""
            }
          </div>

          <button
            type="button"
            class="fav-btn${isFav ? " is-active" : ""}"
            data-action="favorite"
            aria-pressed="${isFav ? "true" : "false"}"
          >
            <span aria-hidden="true">${isFav ? "★" : "☆"}</span>
            <span>${isFav ? "Preferita" : "Preferiti"}</span>
          </button>
        </div>
      </article>
    `;
  }

  function renderNewsList() {
    updatePresetCounts();
    syncFilterControlsFromState();

    const filtered = getFilteredNews();
    const total = filtered.length;
    const slice = filtered.slice(0, state.visibleLimit);

    els["results-summary"].textContent =
      total === 1 ? "1 notizia trovata" : `${total} notizie trovate`;

    if (total === 0) {
      els["news-container"].innerHTML = `
        <div class="state-box">
          <h2>Nessuna notizia trovata</h2>
          <p>Prova a cambiare filtro o a svuotare la casella di ricerca.</p>
        </div>
      `;
      els["load-more-wrap"].hidden = true;
      return;
    }

    if (state.filters.preset === "meglio-settimana") {
      els["news-container"].innerHTML = `
        <section class="day-group">
          <div class="day-heading">
            <strong>Migliori degli ultimi 7 giorni</strong>
            <span>${slice.length} di ${total}</span>
          </div>
          <div class="cards-stack">
            ${slice.map(buildCardHtml).join("")}
          </div>
        </section>
      `;
    } else {
      const groups = new Map();
      for (const item of slice) {
        const day = item.dataScoperta || "Senza data";
        if (!groups.has(day)) groups.set(day, []);
        groups.get(day).push(item);
      }

      const sectionsHtml = [...groups.entries()]
        .map(([day, items]) => {
          const label = day === "Senza data" ? day : formatDateItalian(day);
          const countLabel = items.length === 1 ? "1 notizia" : `${items.length} notizie`;
          return `
            <section class="day-group">
              <div class="day-heading">
                <strong>${escapeHtml(label)}</strong>
                <span>${escapeHtml(countLabel)}</span>
              </div>
              <div class="cards-stack">
                ${items.map(buildCardHtml).join("")}
              </div>
            </section>
          `;
        })
        .join("");

      els["news-container"].innerHTML = sectionsHtml;
    }

    const remaining = total - slice.length;
    if (remaining > 0) {
      els["btn-load-more"].textContent = `Carica altre (rimanenti: ${remaining})`;
      els["load-more-wrap"].hidden = false;
    } else {
      els["load-more-wrap"].hidden = true;
    }
  }

  function renderHowItWorksModal() {
    if (state.regole) {
      const kw3 = (state.regole.paroleChiave || []).filter((x) => x.peso >= 3).map((x) => x.parola);
      const kw2 = (state.regole.paroleChiave || []).filter((x) => x.peso === 2).map((x) => x.parola);
      const kw1 = (state.regole.paroleChiave || []).filter((x) => x.peso === 1).map((x) => x.parola);
      const excl = (state.regole.paroleEscluse || []).map((x) => `${x.parola} (${x.peso})`);

      els["how-scoring-details"].innerHTML = `
        <ul>
          <li><strong>Soglia minima attuale:</strong> ${escapeHtml(String(state.regole.soglia))} punti.</li>
          <li><strong>Parole chiave +3:</strong> ${escapeHtml(kw3.join(", "))}</li>
          <li><strong>Parole chiave +2:</strong> ${escapeHtml(kw2.join(", "))}</li>
          <li><strong>Parole chiave +1:</strong> ${escapeHtml(kw1.join(", "))}</li>
          <li><strong>Tipo di studio:</strong> Meta-analisi (+3), Revisione sistematica (+3), Studio randomizzato controllato / RCT (+2).</li>
          <li><strong>Peso della fonte:</strong> Riviste specializzate (+3), PubMed (+1), PsyArXiv (+1), Google News (0).</li>
          <li><strong>Penalità:</strong> ${escapeHtml(excl.join(", "))}.</li>
        </ul>
      `;
    }

    const statoMap = new Map((state.stato?.fonti || []).map((f) => [f.id, f]));
    els["how-sources-list"].innerHTML = state.fonti
      .map((f) => {
        const st = statoMap.get(f.id);
        const statusTxt = !f.attiva
          ? "disattivata"
          : st?.stato === "errore"
          ? "errore nell'ultimo controllo"
          : `${st?.trovate ?? 0} trovate nell'ultimo controllo`;
        return `<li><strong>${escapeHtml(f.nome)}</strong> (${escapeHtml(categoryLabel(f.categoria))}, peso ${escapeHtml(String(f.peso))}) — ${escapeHtml(statusTxt)}</li>`;
      })
      .join("");
  }

  function updateBackupStats() {
    const rCount = Object.keys(state.ratings).length;
    const fCount = state.favorites.size;
    els["backup-stats"].textContent = `Giudizi salvati: ${rCount} · Preferiti: ${fCount}`;
  }

  function openModal(modalId) {
    const modal = els[modalId];
    if (!modal) return;
    state.lastFocusedBeforeModal = document.activeElement;
    if (modalId === "modal-settings") {
      els["opt-dark-mode"].checked = state.settings.darkMode;
      els["opt-highlight-new"].checked = state.settings.highlightNew;
      els["opt-remember-filters"].checked = state.settings.rememberFilters;
      els["import-feedback"].hidden = true;
      updateBackupStats();
    } else if (modalId === "modal-how") {
      renderHowItWorksModal();
    }
    modal.hidden = false;
    const closeBtn = modal.querySelector("[data-close-modal]");
    if (closeBtn) closeBtn.focus();
  }

  function closeModal(modalId) {
    const modal = els[modalId];
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (state.lastFocusedBeforeModal && typeof state.lastFocusedBeforeModal.focus === "function") {
      state.lastFocusedBeforeModal.focus();
    }
  }

  function exportBackup() {
    const oggi = new Date().toISOString().slice(0, 10);
    const payload = {
      app: "osservatorio-psicologia",
      versione: 1,
      esportatoIl: new Date().toISOString(),
      giudizi: state.ratings,
      preferiti: [...state.favorites],
      impostazioni: state.settings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + "\n"], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `osservatorio-giudizi-${oggi}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function importBackup(file) {
    const feedback = els["import-feedback"];
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Il file non contiene dati validi.");
      }

      let importedRatings = 0;
      if (parsed.giudizi && typeof parsed.giudizi === "object" && !Array.isArray(parsed.giudizi)) {
        for (const [id, val] of Object.entries(parsed.giudizi)) {
          if (["interessante", "ok", "meh"].includes(val)) {
            state.ratings[id] = val;
            importedRatings++;
          }
        }
        safeStorageSet(STORAGE_KEYS.ratings, state.ratings);
      }

      let importedFavs = 0;
      if (Array.isArray(parsed.preferiti)) {
        for (const id of parsed.preferiti) {
          if (typeof id === "string" && id) {
            state.favorites.add(id);
            importedFavs++;
          }
        }
        safeStorageSet(STORAGE_KEYS.favorites, [...state.favorites]);
      }

      if (parsed.impostazioni && typeof parsed.impostazioni === "object") {
        state.settings = { ...DEFAULT_SETTINGS, ...parsed.impostazioni };
        safeStorageSet(STORAGE_KEYS.settings, state.settings);
        applyTheme();
        els["opt-highlight-new"].checked = state.settings.highlightNew;
        els["opt-remember-filters"].checked = state.settings.rememberFilters;
      }

      updateBackupStats();
      renderHeaderAndBanners();
      renderNewsList();

      feedback.classList.remove("is-error");
      feedback.textContent = `Importazione completata: ${importedRatings} giudizi e ${importedFavs} preferiti caricati.`;
      feedback.hidden = false;
    } catch (err) {
      feedback.classList.add("is-error");
      feedback.textContent = `Impossibile importare il file: ${err?.message || "formato non valido"}.`;
      feedback.hidden = false;
    }
  }

  function resetFiltersToDefault() {
    state.filters = { ...DEFAULT_FILTERS };
    state.ratedDuringDaLeggere.clear();
    state.visibleLimit = PAGE_SIZE;
    saveFiltersIfEnabled();
    renderNewsList();
  }

  function bindEvents() {
    // Ricerca
    els["search-input"].addEventListener("input", (e) => {
      state.filters.search = e.target.value;
      state.visibleLimit = PAGE_SIZE;
      saveFiltersIfEnabled();
      renderNewsList();
    });

    els["btn-clear-search"].addEventListener("click", () => {
      state.filters.search = "";
      state.visibleLimit = PAGE_SIZE;
      saveFiltersIfEnabled();
      renderNewsList();
      els["search-input"].focus();
    });

    // Filtri pronti
    for (const btn of els.presetButtons) {
      btn.addEventListener("click", () => {
        state.filters.preset = btn.dataset.preset;
        state.ratedDuringDaLeggere.clear();
        state.visibleLimit = PAGE_SIZE;
        state.openPopoverId = null;
        saveFiltersIfEnabled();
        renderNewsList();
      });
    }

    // Pannello avanzato
    els["btn-toggle-advanced"].addEventListener("click", () => {
      const open = els["advanced-panel"].hidden;
      els["advanced-panel"].hidden = !open;
      els["btn-toggle-advanced"].setAttribute("aria-expanded", open ? "true" : "false");
    });

    const selectBindings = [
      ["filter-category", "category"],
      ["filter-source", "source"],
      ["filter-period", "period"],
      ["filter-rating", "rating"],
      ["filter-min-score", "minScore"]
    ];
    for (const [elId, key] of selectBindings) {
      els[elId].addEventListener("change", (e) => {
        state.filters[key] = e.target.value;
        state.visibleLimit = PAGE_SIZE;
        saveFiltersIfEnabled();
        renderNewsList();
      });
    }

    els["btn-reset-filters"].addEventListener("click", resetFiltersToDefault);

    // Carica altre
    els["btn-load-more"].addEventListener("click", () => {
      state.visibleLimit += PAGE_SIZE;
      renderNewsList();
    });

    // Segna novità come viste
    els["btn-mark-seen"].addEventListener("click", () => {
      state.sessionLastSeenDay = state.maxDiscoveryDate;
      persistLastSeenDay();
      renderHeaderAndBanners();
      renderNewsList();
    });

    // Event delegation sulle schede notizia
    els["news-container"].addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const card = btn.closest(".news-card");
      if (!card) return;
      const id = card.dataset.id;
      const action = btn.dataset.action;

      if (action === "toggle-score") {
        e.stopPropagation();
        state.openPopoverId = state.openPopoverId === id ? null : id;
        renderNewsList();
        return;
      }

      if (action === "toggle-abstract") {
        if (state.expandedAbstracts.has(id)) {
          state.expandedAbstracts.delete(id);
        } else {
          state.expandedAbstracts.add(id);
        }
        renderNewsList();
        return;
      }

      if (action === "rate") {
        const rate = btn.dataset.rate;
        if (state.ratings[id] === rate) {
          delete state.ratings[id];
          state.ratedDuringDaLeggere.delete(id);
        } else {
          state.ratings[id] = rate;
          if (state.filters.preset === "da-leggere") {
            state.ratedDuringDaLeggere.add(id);
          }
        }
        safeStorageSet(STORAGE_KEYS.ratings, state.ratings);
        renderNewsList();
        return;
      }

      if (action === "favorite") {
        if (state.favorites.has(id)) {
          state.favorites.delete(id);
        } else {
          state.favorites.add(id);
        }
        safeStorageSet(STORAGE_KEYS.favorites, [...state.favorites]);
        renderNewsList();
      }
    });

    // Apertura/chiusura popover punteggio anche al passaggio del mouse su desktop
    els["news-container"].addEventListener("mouseover", (e) => {
      const wrap = e.target.closest(".score-wrap");
      if (!wrap) return;
      const pop = wrap.querySelector(".score-popover");
      const trig = wrap.querySelector(".score-trigger");
      if (pop && trig) {
        pop.hidden = false;
        trig.setAttribute("aria-expanded", "true");
      }
    });

    els["news-container"].addEventListener("mouseout", (e) => {
      const wrap = e.target.closest(".score-wrap");
      if (!wrap || wrap.contains(e.relatedTarget)) return;
      const card = wrap.closest(".news-card");
      if (card && state.openPopoverId === card.dataset.id) return;
      const pop = wrap.querySelector(".score-popover");
      const trig = wrap.querySelector(".score-trigger");
      if (pop && trig) {
        pop.hidden = true;
        trig.setAttribute("aria-expanded", "false");
      }
    });

    // Chiudi popover cliccando fuori
    document.addEventListener("click", (e) => {
      if (state.openPopoverId && !e.target.closest(".score-wrap")) {
        state.openPopoverId = null;
        renderNewsList();
      }
    });

    // Tema rapido + modali
    els["btn-theme-quick"].addEventListener("click", () => {
      state.settings.darkMode = !state.settings.darkMode;
      safeStorageSet(STORAGE_KEYS.settings, state.settings);
      applyTheme();
    });

    els["btn-settings"].addEventListener("click", () => openModal("modal-settings"));
    els["btn-how-it-works"].addEventListener("click", () => openModal("modal-how"));

    for (const el of document.querySelectorAll("[data-close-modal]")) {
      el.addEventListener("click", () => closeModal(el.dataset.closeModal));
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal("modal-settings");
        closeModal("modal-how");
        if (state.openPopoverId) {
          state.openPopoverId = null;
          renderNewsList();
        }
      }
    });

    // Impostazioni checkbox
    els["opt-dark-mode"].addEventListener("change", (e) => {
      state.settings.darkMode = e.target.checked;
      safeStorageSet(STORAGE_KEYS.settings, state.settings);
      applyTheme();
    });

    els["opt-highlight-new"].addEventListener("change", (e) => {
      state.settings.highlightNew = e.target.checked;
      safeStorageSet(STORAGE_KEYS.settings, state.settings);
      renderHeaderAndBanners();
      renderNewsList();
    });

    els["opt-remember-filters"].addEventListener("change", (e) => {
      state.settings.rememberFilters = e.target.checked;
      safeStorageSet(STORAGE_KEYS.settings, state.settings);
      if (state.settings.rememberFilters) {
        saveFiltersIfEnabled();
      } else {
        try {
          localStorage.removeItem(STORAGE_KEYS.filters);
        } catch {
          // ignore
        }
      }
    });

    // Backup Esporta / Importa
    els["btn-export"].addEventListener("click", exportBackup);
    els["btn-import"].addEventListener("click", () => {
      els["input-import-file"].value = "";
      els["input-import-file"].click();
    });
    els["input-import-file"].addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) importBackup(file);
    });

    window.addEventListener("pagehide", persistLastSeenDay);
  }

  async function loadJson(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} su ${path}`);
    }
    return res.json();
  }

  async function init() {
    cacheDom();
    loadLocalState();
    applyTheme();
    bindEvents();

    if (window.location.protocol === "file:") {
      els["header-counts"].textContent = "Server locale necessario";
      els["results-summary"].textContent = "Avvia il server locale per caricare i dati";
      els["news-container"].innerHTML = `
        <div class="state-box">
          <h2>Apri questa pagina tramite server locale</h2>
          <p>
            Per motivi di sicurezza il browser blocca i file dati quando apri <code>index.html</code> con un doppio clic.
          </p>
          <p>
            Apri PowerShell nella cartella <code>osservatorio-psicologia</code>, esegui <code>npx serve .</code> e poi apri l'indirizzo mostrato (di solito <code>http://localhost:3000</code>).
          </p>
        </div>
      `;
      return;
    }

    try {
      const [notizie, stato, fontiCfg, paroleCfg] = await Promise.all([
        loadJson("data/notizie.json"),
        loadJson("data/stato.json").catch(() => null),
        loadJson("config/fonti.json").catch(() => ({ fonti: [] })),
        loadJson("config/parole-chiave.json").catch(() => null)
      ]);

      state.news = Array.isArray(notizie) ? notizie : [];
      state.stato = stato;
      state.fonti = Array.isArray(fontiCfg?.fonti) ? fontiCfg.fonti : [];
      state.fontiMap = new Map(state.fonti.map((f) => [f.id, f]));
      state.regole = paroleCfg;

      state.maxDiscoveryDate = state.news.reduce((max, item) => {
        return item.dataScoperta && item.dataScoperta > max ? item.dataScoperta : max;
      }, "");

      populateSourcesSelect();
      renderHeaderAndBanners();
      renderNewsList();
    } catch (err) {
      els["header-counts"].textContent = "Errore di caricamento";
      els["results-summary"].textContent = "Impossibile caricare le notizie";
      els["news-container"].innerHTML = `
        <div class="state-box">
          <h2>Impossibile caricare i dati delle notizie</h2>
          <p>${escapeHtml(err?.message || "Errore sconosciuto")}</p>
          <p>Se stai aprendo la pagina sul tuo PC, assicurati di usare un server locale (<code>npx serve .</code>).</p>
        </div>
      `;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
