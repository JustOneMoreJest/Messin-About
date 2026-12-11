(() => {
  const KEY = "jest-hub-notes-v2";
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const homeView = $("#homeView");
  const notesView = $("#notesView");
  const noteList = $("#noteList");
  const titleInput = $("#noteTitle");
  const bodyEditor = $("#noteBody");
  const categorySelect = $("#category");
  const searchInput = $("#search");
  const sortSelect = $("#sort");

  let saveTimer;
  let filter = "All";
  let viewMode = "all";
  let currentId = null;
  let notes = loadNotes();

  if (!notes.length) {
    notes = [makeNote({
      title: "A place to begin",
      body: "<p>Welcome to Jest Hub.</p><p>Use this space for ideas, plans, lists, and passing thoughts.</p><ul><li><input type=\"checkbox\"> Make a plan</li><li><input type=\"checkbox\"> Capture an idea</li></ul>",
      category: "Ideas"
    })];
  }
  currentId = notes[0].id;

  function makeId() {
    if (window.crypto?.randomUUID) return crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function makeNote(values = {}) {
    const now = new Date().toISOString();
    return {
      id: values.id || makeId(),
      title: values.title || "",
      body: values.body || "",
      category: ["Ideas", "Projects", "Personal"].includes(values.category) ? values.category : "Ideas",
      favorite: Boolean(values.favorite),
      created: values.created || now,
      updated: values.updated || now
    };
  }

  function loadNotes() {
    try {
      const saved = localStorage.getItem(KEY) ?? localStorage.getItem("jest-hub-notes-v1");
      const parsed = JSON.parse(saved || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed.map((note) => makeNote(note));
    } catch {
      return [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(notes));
      $("#saveState").textContent = "Saved";
    } catch {
      $("#saveState").textContent = "Storage unavailable";
    }
  }

  function plainText(html) {
    const element = document.createElement("div");
    element.innerHTML = html;
    return (element.innerText || element.textContent || "").replace(/\u00a0/g, " ").trim();
  }

  function relativeDate(value) {
    const date = new Date(value);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return "Today";
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
  }

  function currentNote() {
    return notes.find((note) => note.id === currentId) || null;
  }

  function visibleNotes() {
    const query = searchInput.value.trim().toLowerCase();
    const shown = notes.filter((note) => {
      const categoryMatches = filter === "All" || note.category === filter;
      const favoriteMatches = viewMode !== "favorites" || note.favorite;
      const textMatches = !query || `${note.title} ${plainText(note.body)} ${note.category}`.toLowerCase().includes(query);
      return categoryMatches && favoriteMatches && textMatches;
    });

    return shown.sort((a, b) => {
      if (sortSelect.value === "title") return (a.title || "Untitled").localeCompare(b.title || "Untitled");
      if (sortSelect.value === "created") return new Date(b.created) - new Date(a.created);
      return new Date(b.updated) - new Date(a.updated);
    });
  }

  function counts() {
    $("#allCount").textContent = notes.length;
    $("#favoriteCount").textContent = notes.filter((note) => note.favorite).length;
    for (const category of ["Ideas", "Projects", "Personal"]) {
      const count = notes.filter((note) => note.category === category).length;
      $(`#${category.toLowerCase()}Count`).textContent = `${count} ${count === 1 ? "note" : "notes"}`;
    }
    $("#homeNoteCount").textContent = `${notes.length} ${notes.length === 1 ? "note" : "notes"}`;
  }

  function updateTextStats() {
    const text = plainText(bodyEditor.innerHTML);
    const words = text ? text.split(/\s+/).length : 0;
    $("#words").textContent = `${words} ${words === 1 ? "word" : "words"}`;
    $("#characters").textContent = `${text.length} ${text.length === 1 ? "character" : "characters"}`;
  }

  function renderEditor() {
    const note = currentNote();
    const controls = [titleInput, bodyEditor, categorySelect, $("#favorite"), $("#duplicate"), $("#export"), $("#print"), $("#delete")];
    controls.forEach((control) => control.toggleAttribute?.("disabled", !note));

    if (!note) {
      titleInput.value = "";
      bodyEditor.innerHTML = "";
      $("#edited").textContent = "";
      $("#favorite").classList.remove("active");
      $("#favorite").textContent = "♡";
      updateTextStats();
      return;
    }

    titleInput.value = note.title;
    bodyEditor.innerHTML = note.body;
    categorySelect.value = note.category;
    $("#edited").textContent = `Edited ${relativeDate(note.updated).toLowerCase()}`;
    $("#favorite").classList.toggle("active", note.favorite);
    $("#favorite").textContent = note.favorite ? "♥" : "♡";
    updateTextStats();
  }

  function renderList() {
    const shown = visibleNotes();
    noteList.replaceChildren();
    $("#listCount").textContent = shown.length;
    $("#listHeading").textContent = viewMode === "favorites"
      ? "Favorites"
      : filter === "All" ? "All notes" : filter;

    if (!shown.length) {
      const empty = document.createElement("div");
      empty.className = "empty-list";
      empty.textContent = searchInput.value
        ? "No notes match this search."
        : "No notes in this view yet.";
      noteList.append(empty);
      return;
    }

    for (const note of shown) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `note-item${note.id === currentId ? " selected" : ""}`;
      button.innerHTML = `
        <span class="note-item-title">${note.favorite ? "♥ " : ""}${escapeHtml(note.title || "Untitled")}</span>
        <span class="note-item-preview">${escapeHtml(plainText(note.body) || "No additional text")}</span>
        <span class="note-item-meta"><span>${escapeHtml(note.category)}</span><span>${relativeDate(note.updated)}</span></span>
      `;
      button.addEventListener("click", () => {
        currentId = note.id;
        renderList();
        renderEditor();
      });
      noteList.append(button);
    }
  }

  function escapeHtml(value) {
    const element = document.createElement("span");
    element.textContent = value;
    return element.innerHTML;
  }

  function renderRecent() {
    const root = $("#recent");
    root.replaceChildren();
    const recent = [...notes]
      .sort((a, b) => new Date(b.updated) - new Date(a.updated))
      .slice(0, 3);

    if (!recent.length) {
      root.innerHTML = '<div class="empty-recent">Your first note is waiting to happen.</div>';
      return;
    }

    for (const note of recent) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "recent-item";
      button.innerHTML = `
        <span><strong>${escapeHtml(note.title || "Untitled")}</strong><small>${escapeHtml(plainText(note.body) || "No additional text")}</small></span>
        <span class="recent-meta">${escapeHtml(relativeDate(note.updated))}</span>
      `;
      button.addEventListener("click", () => openNoteView("All", "all", note.id));
      root.append(button);
    }
  }

  function showScreen(screen) {
    const notesMode = screen === "notes";
    homeView.classList.toggle("active", !notesMode);
    notesView.classList.toggle("active", notesMode);
    $("#homeNav").classList.toggle("active", !notesMode);
    $("#writingNav").classList.toggle("active", notesMode && viewMode === "all" && filter === "All");
    $("#favoritesNav").classList.toggle("active", notesMode && viewMode === "favorites");
    $("#mobileHomeNav").classList.toggle("active", !notesMode);
    $$(".collection").forEach((button) => button.classList.toggle("active", notesMode && button.dataset.filter === filter));
    if (notesMode) renderList();
  }

  function openNoteView(nextFilter = "All", nextMode = "all", noteId = null) {
    filter = nextFilter;
    viewMode = nextMode;
    if (noteId) currentId = noteId;
    const heading = viewMode === "favorites" ? "Favorites" : filter === "All" ? "Writing & Notes" : filter;
    $("#notesHeading").textContent = heading;
    showScreen("notes");
    renderEditor();
  }

  function saveNote() {
    const note = currentNote();
    if (!note) return;
    note.title = titleInput.value;
    note.body = bodyEditor.innerHTML;
    note.category = categorySelect.value;
    note.updated = new Date().toISOString();
    persist();
    $("#edited").textContent = "Edited just now";
    updateTextStats();
    renderList();
    renderRecent();
    counts();
  }

  function scheduleSave() {
    $("#saveState").textContent = "Saving…";
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNote, 280);
  }

  function createNote() {
    const note = makeNote({
      title: "",
      body: "",
      category: filter === "All" ? "Ideas" : filter
    });
    notes.unshift(note);
    currentId = note.id;
    filter = "All";
    viewMode = "all";
    searchInput.value = "";
    openNoteView();
    persist();
    counts();
    renderRecent();
    titleInput.focus();
  }

  function deleteNote() {
    const note = currentNote();
    if (!note) return;
    if (!window.confirm(`Delete “${note.title || "Untitled"}”?`)) return;
    notes = notes.filter((item) => item.id !== note.id);
    currentId = notes[0]?.id || null;
    persist();
    counts();
    renderList();
    renderEditor();
    renderRecent();
  }

  function duplicateNote() {
    const note = currentNote();
    if (!note) return;
    const copy = makeNote({
      title: `${note.title || "Untitled"} copy`,
      body: note.body,
      category: note.category,
      favorite: false
    });
    notes.unshift(copy);
    currentId = copy.id;
    persist();
    counts();
    renderList();
    renderEditor();
    renderRecent();
  }

  function exportNote() {
    const note = currentNote();
    if (!note) return;
    const filename = (note.title || "jest-hub-note")
      .replace(/[^a-z0-9-_ ]/gi, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "jest-hub-note";
    const content = `${note.title || "Untitled"}\n${note.category} · ${new Date(note.updated).toLocaleString()}\n\n${plainText(note.body)}`;
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function runCommand(command, value = null) {
    bodyEditor.focus();
    document.execCommand(command, false, value);
    scheduleSave();
  }

  $("#homeNav").addEventListener("click", () => showScreen("home"));
  $("#mobileHomeNav").addEventListener("click", () => showScreen("home"));
  $("#mobileBack").addEventListener("click", () => showScreen("home"));
  $("#writingNav").addEventListener("click", () => openNoteView("All", "all"));
  $("#favoritesNav").addEventListener("click", () => openNoteView("All", "favorites"));
  $("#openWriting").addEventListener("click", () => openNoteView("All", "all"));
  $("#newButton").addEventListener("click", createNote);

  $$(".collection").forEach((button) => {
    button.addEventListener("click", () => openNoteView(button.dataset.filter));
  });
  $$("[data-open]").forEach((button) => {
    button.addEventListener("click", () => openNoteView(button.dataset.open));
  });

  titleInput.addEventListener("input", scheduleSave);
  bodyEditor.addEventListener("input", () => {
    updateTextStats();
    scheduleSave();
  });
  categorySelect.addEventListener("change", saveNote);
  searchInput.addEventListener("input", renderList);
  sortSelect.addEventListener("change", renderList);

  $$(".format-bar [data-command]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => runCommand(button.dataset.command));
  });
  $("#blockStyle").addEventListener("change", (event) => runCommand("formatBlock", event.target.value));
  $("#checklist").addEventListener("mousedown", (event) => event.preventDefault());
  $("#checklist").addEventListener("click", () => {
    bodyEditor.focus();
    document.execCommand("insertHTML", false, '<ul><li><input type="checkbox"> <span>New task</span></li></ul><p><br></p>');
    scheduleSave();
  });

  $("#favorite").addEventListener("click", () => {
    const note = currentNote();
    if (!note) return;
    note.favorite = !note.favorite;
    note.updated = new Date().toISOString();
    persist();
    counts();
    renderEditor();
    renderList();
    renderRecent();
  });
  $("#duplicate").addEventListener("click", duplicateNote);
  $("#export").addEventListener("click", exportNote);
  $("#print").addEventListener("click", () => window.print());
  $("#delete").addEventListener("click", deleteNote);

  document.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey)) return;
    if (event.key.toLowerCase() === "n") {
      event.preventDefault();
      createNote();
    }
    if (event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveNote();
    }
  });

  window.addEventListener("beforeunload", () => {
    window.clearTimeout(saveTimer);
    saveNote();
  });

  $("#today").textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(new Date());

  persist();
  counts();
  renderRecent();
  showScreen("home");
})();
