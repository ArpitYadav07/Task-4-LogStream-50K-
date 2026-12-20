(() => {
  "use strict";
  const MAX_NODES = 60;
  const OVERSCAN = 4;
  const INITIAL_LOGS = 50000;
  const STREAM_INTERVAL = 40;
  const $ = id => document.getElementById(id);
  const viewport = $("logViewport"), spacer = $("spacer"), rowsLayer = $("rowsLayer");
  const searchInput = $("searchInput"), jumpBtn = $("jumpBtn");
  const allLogs = window.LogStreamGenerator.createInitialLogs(INITIAL_LOGS);
  let filteredIndices = [];
  let activeLevel = "ALL", query = "", matches = [], currentMatch = -1;
  let paused = false, pinnedToBottom = true, programmaticScroll = false;
  let renderQueued = false, filterQueued = false, stopStream = null;
  let rowHeight = 28, scrollIntentVersion = 0;
  const numberFormat = new Intl.NumberFormat("en-US");
  const lower = value => String(value).toLowerCase();

  function matchesLog(log) {
    return (activeLevel === "ALL" || log.level === activeLevel) &&
      (!query || (lower(log.message).includes(query) || lower(log.service).includes(query) || lower(log.level).includes(query) || String(log.id).includes(query)));
  }
  function rebuildFilter() {
    filteredIndices = [];
    matches = [];
    for (let i = 0; i < allLogs.length; i++) {
      if (matchesLog(allLogs[i])) {
        filteredIndices.push(i);
        if (query) matches.push(i);
      }
    }
    currentMatch = matches.length ? Math.min(Math.max(currentMatch, 0), matches.length - 1) : -1;
    $("totalLogs").textContent = numberFormat.format(allLogs.length);
    $("filteredCount").textContent = numberFormat.format(filteredIndices.length);
    $("filterSummary").textContent = activeLevel === "ALL" ? "All severities" : `${activeLevel} only`;
    $("matchCount").textContent = `${numberFormat.format(matches.length)} matches`;
    $("emptyState").hidden = filteredIndices.length !== 0;
    spacer.style.height = `${filteredIndices.length * rowHeight}px`;
    if (pinnedToBottom) scrollToBottom(false);
    else viewport.scrollTop = Math.min(viewport.scrollTop, Math.max(0, spacer.offsetHeight - viewport.clientHeight));
    scheduleRender();
  }
  function scheduleFilter() {
    if (filterQueued) return;
    filterQueued = true;
    requestAnimationFrame(() => { filterQueued = false; rebuildFilter(); });
  }
  function calculateRowHeight() {
    // At extreme zoom levels, enlarge rows enough that no more than 52 fit in
    // the viewport; with overscan the rendered pool remains <= 60.
    const safeVisible = MAX_NODES - OVERSCAN * 2;
    rowHeight = Math.max(24, Math.ceil(viewport.clientHeight / safeVisible));
    document.documentElement.style.setProperty("--row-h", `${rowHeight}px`);
  }
  function getVisibleRange(scrollTop) {
    const visible = Math.ceil(viewport.clientHeight / rowHeight);
    const capacity = Math.min(MAX_NODES, visible + OVERSCAN * 2);
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
    const end = Math.min(filteredIndices.length, start + capacity);
    return { start, end, offsetY: start * rowHeight };
  }
  function render() {
    renderQueued = false;
    calculateRowHeight();
    const { start, end, offsetY } = getVisibleRange(viewport.scrollTop);
    const fragment = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
      const log = allLogs[filteredIndices[i]];
      const row = document.createElement("div");
      row.className = "log-row";
      row.setAttribute("role", "row");
      const time = document.createElement("span"); time.className = "log-time"; time.textContent = log.timestamp;
      const level = document.createElement("span"); level.className = `log-level level-${log.level}`; level.textContent = log.level;
      const service = document.createElement("span"); service.className = "log-service"; service.textContent = log.service;
      const message = document.createElement("span"); message.className = "log-message";
      // Highlighting uses a text-built fragment; untrusted log content is never parsed as HTML.
      if (query) {
        const source = log.message, low = source.toLowerCase();
        let from = 0, at;
        while ((at = low.indexOf(query, from)) !== -1) {
          message.append(document.createTextNode(source.slice(from, at)));
          const mark = document.createElement("mark"); mark.textContent = source.slice(at, at + query.length); message.append(mark);
          from = at + query.length;
        }
        message.append(document.createTextNode(source.slice(from)));
      } else message.textContent = log.message;
      row.append(time, level, service, message);
      fragment.append(row);
    }
    rowsLayer.replaceChildren(fragment);
    rowsLayer.style.transform = `translateY(${offsetY}px)`;
    $("domNodes").textContent = `${rowsLayer.childElementCount} / ${MAX_NODES}`;
    $("windowLabel").textContent = filteredIndices.length ? `${start + 1}–${end}` : "0–0";
    $("rangeLabel").textContent = filteredIndices.length ? `Showing ${numberFormat.format(start + 1)}–${numberFormat.format(end)} of ${numberFormat.format(filteredIndices.length)}` : "No visible events";
  }
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(render);
  }
  function scrollToBottom(smooth = true) {
    const intentAtStart = scrollIntentVersion;
    programmaticScroll = true;
    viewport.scrollTo({ top: Math.max(0, filteredIndices.length * rowHeight - viewport.clientHeight), behavior: smooth ? "smooth" : "auto" });
    pinnedToBottom = true;
    jumpBtn.hidden = true;
    // A wheel/touch/scrollbar gesture cancels this suppression immediately.
    // The timeout is only a fallback for browsers that emit no scroll event.
    setTimeout(() => {
      if (scrollIntentVersion === intentAtStart) programmaticScroll = false;
    }, smooth ? 400 : 40);
  }
  function appendLog(log) {
    allLogs.push(log);
    $("totalLogs").textContent = numberFormat.format(allLogs.length);
    if (matchesLog(log)) {
      filteredIndices.push(allLogs.length - 1);
      if (query) matches.push(allLogs.length - 1);
      $("filteredCount").textContent = numberFormat.format(filteredIndices.length);
      $("matchCount").textContent = `${numberFormat.format(matches.length)} matches`;
      spacer.style.height = `${filteredIndices.length * rowHeight}px`;
      $("emptyState").hidden = true;
      if (pinnedToBottom) scrollToBottom(false);
      scheduleRender();
    }
  }
  function jumpToMatch(direction) {
    if (!matches.length) return;
    if (currentMatch < 0) currentMatch = direction > 0 ? 0 : matches.length - 1;
    else currentMatch = (currentMatch + direction + matches.length) % matches.length;
    const sourceIndex = matches[currentMatch];
    // Binary search maps the original log index into the filtered view, so
    // navigation remains correct after a severity filter is applied.
    let lo = 0, hi = filteredIndices.length - 1, position = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, value = filteredIndices[mid];
      if (value === sourceIndex) { position = mid; break; }
      if (value < sourceIndex) { lo = mid + 1; position = mid; } else hi = mid - 1;
    }
    pinnedToBottom = false;
    jumpBtn.hidden = false;
    viewport.scrollTo({ top: Math.max(0, position * rowHeight - viewport.clientHeight / 2), behavior: "smooth" });
    $("matchCount").textContent = `${numberFormat.format(matches.length)} matches · ${currentMatch + 1}/${matches.length}`;
  }
  const cancelProgrammaticScroll = () => { scrollIntentVersion++; programmaticScroll = false; };
  viewport.addEventListener("wheel", cancelProgrammaticScroll, { passive: true });
  viewport.addEventListener("touchstart", cancelProgrammaticScroll, { passive: true });
  viewport.addEventListener("pointerdown", cancelProgrammaticScroll, { passive: true });
  viewport.addEventListener("scroll", () => {
    if (!programmaticScroll) {
      const atBottom = viewport.scrollTop + viewport.clientHeight >= spacer.offsetHeight - rowHeight * 1.5;
      pinnedToBottom = atBottom;
      jumpBtn.hidden = atBottom;
      $("footStatus").textContent = atBottom ? "Pinned to latest" : "Auto-scroll paused";
    }
    scheduleRender();
  }, { passive: true });
  searchInput.addEventListener("input", () => {
    query = searchInput.value.trim().toLowerCase();
    currentMatch = -1;
    scheduleFilter();
  });
  document.querySelectorAll(".filter-chip").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".filter-chip").forEach(b => b.classList.toggle("active", b === button));
    activeLevel = button.dataset.level;
    currentMatch = -1;
    scheduleFilter();
  }));
  $("pauseBtn").addEventListener("click", () => {
    paused = !paused;
    if (paused) { if (stopStream) stopStream(); $("pauseBtn").innerHTML = "▶ Resume stream"; $("streamStatus").textContent = "STREAM PAUSED"; $("footStatus").textContent = "Stream paused"; }
    else { startStream(); $("pauseBtn").innerHTML = "Ⅱ Pause stream"; $("streamStatus").textContent = "STREAM CONNECTED"; $("footStatus").textContent = "Receiving events"; }
  });
  function startStream() { stopStream = window.LogStreamGenerator.startStream(appendLog, STREAM_INTERVAL); }
  jumpBtn.addEventListener("click", () => scrollToBottom(true));
  $("prevMatchBtn").addEventListener("click", () => jumpToMatch(-1));
  $("nextMatchBtn").addEventListener("click", () => jumpToMatch(1));
  $("clearSearchBtn").addEventListener("click", () => {
    searchInput.value = ""; query = ""; activeLevel = "ALL"; currentMatch = -1;
    document.querySelectorAll(".filter-chip").forEach(b => b.classList.toggle("active", b.dataset.level === "ALL"));
    scheduleFilter();
  });
  document.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchInput.focus(); }
    if (event.key === "Enter" && document.activeElement === searchInput) { event.preventDefault(); jumpToMatch(1); }
  });
  window.addEventListener("resize", () => { calculateRowHeight(); spacer.style.height = `${filteredIndices.length * rowHeight}px`; scheduleRender(); });
  function updateClock() { $("clock").textContent = new Date().toLocaleTimeString("en-GB", { hour12: false }); }
  updateClock(); setInterval(updateClock, 1000);
  calculateRowHeight();
  filteredIndices = allLogs.map((_, i) => i);
  spacer.style.height = `${filteredIndices.length * rowHeight}px`;
  $("totalLogs").textContent = numberFormat.format(allLogs.length);
  $("filteredCount").textContent = numberFormat.format(filteredIndices.length);
  pinnedToBottom = true;
  scheduleRender();
  startStream();
})();