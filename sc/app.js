(() => {
  const STORAGE_KEY = 'notes';
  const THEME_KEY = 'theme';
  const TITLE_MAX = 200;
  const BODY_MAX = 10000;

  let notes = [];
  let editingId = null;
  let storageAvailable = true;

  const form = document.getElementById('note-form');
  const titleInput = document.getElementById('note-title');
  const bodyInput = document.getElementById('note-body');
  const validationMsg = document.getElementById('validation-msg');
  const notesList = document.getElementById('notes-list');
  const emptyState = document.getElementById('empty-state');
  const noteCount = document.getElementById('note-count');
  const storageBanner = document.getElementById('storage-banner');
  const themeToggle = document.getElementById('theme-toggle');
  const themeIcon = document.getElementById('theme-icon');
  const fab = document.getElementById('fab');
  const dialog = document.getElementById('create-dialog');
  const dialogCancel = document.getElementById('dialog-cancel');

  function showBanner() {
    storageAvailable = false;
    if (storageBanner) storageBanner.hidden = false;
  }

  function generateId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
    } catch (_) {}
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function isValidNoteShape(n) {
    return (
      n && typeof n === 'object' &&
      typeof n.id === 'string' &&
      typeof n.title === 'string' &&
      typeof n.body === 'string' &&
      typeof n.createdAt === 'string' &&
      typeof n.updatedAt === 'string'
    );
  }

  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        console.warn('notes storage: not an array, repaired to []');
        return [];
      }
      const allValid = parsed.every(isValidNoteShape);
      if (!allValid) {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        console.warn('notes storage: invalid shape, repaired to []');
        return [];
      }
      return parsed;
    } catch (e) {
      if (e && e.name === 'SyntaxError') {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        console.warn('notes storage: parse error, repaired to []');
        return [];
      }
      console.warn('notes storage: unavailable', e);
      showBanner();
      return [];
    }
  }

  function saveNotes(toSave) {
    try {
      const serialized = JSON.stringify(toSave);
      localStorage.setItem(STORAGE_KEY, serialized);
      return true;
    } catch (e) {
      const isQuota = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
      if (isQuota) {
        alert('Storage full — delete some notes');
        console.warn('notes storage: quota exceeded');
        return false;
      }
      console.warn('notes storage: save failed / unavailable', e);
      showBanner();
      return false;
    }
  }

  function getPreferredTheme() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch (_) {}
    return 'light';
  }

  function loadTheme() {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === 'light' || stored === 'dark') return stored;
    } catch (_) {}
    return getPreferredTheme();
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeToggle) themeToggle.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    if (themeIcon) themeIcon.textContent = theme === 'dark' ? '☾' : '◐';
  }

  function sortNotes() {
    notes.sort((a, b) => {
      const diff = new Date(b.updatedAt) - new Date(a.updatedAt);
      if (diff !== 0) return diff;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  function setValidation(msg) {
    validationMsg.textContent = msg || '';
  }

  function updateCount() {
    const count = notes.length;
    noteCount.textContent = count + ' ' + (count === 1 ? 'note' : 'notes');
  }

  function openCreateModal() {
    if (editingId) {
      editingId = null;
      render();
    }
    if (dialog) {
      if (typeof dialog.showModal === 'function') {
        try { dialog.showModal(); } catch (_) { dialog.setAttribute('open', ''); dialog.hidden = false; }
      } else {
        dialog.setAttribute('open', '');
        dialog.hidden = false;
      }
      document.body.classList.add('modal-open');
      setTimeout(() => { if (titleInput) titleInput.focus(); }, 0);
    }
  }

  function closeCreateModal() {
    if (dialog) {
      if (typeof dialog.close === 'function') {
        try { dialog.close(); } catch (_) {}
      }
      dialog.removeAttribute('open');
      // keep hidden for fallback div support, but dialog native hides automatically
      if (dialog.hasAttribute('open') === false && dialog.hidden === false && typeof dialog.showModal !== 'function') {
        dialog.hidden = true;
      }
      document.body.classList.remove('modal-open');
    }
    setValidation('');
    if (fab) fab.focus();
  }

  function createNote(title, body) {
    const t = title.trim();
    const b = body.trim();
    if (!t && !b) {
      setValidation('Enter a title or body');
      return false;
    }
    if (t.length > TITLE_MAX) {
      setValidation('Title too long');
      return false;
    }
    if (b.length > BODY_MAX) {
      setValidation('Note too long');
      return false;
    }
    const now = new Date().toISOString();
    const note = { id: generateId(), title: t, body: b, createdAt: now, updatedAt: now };
    const prev = notes.map(n => ({...n}));
    notes.unshift(note);
    sortNotes();
    const saved = saveNotes(notes);
    if (!saved) {
      if (storageAvailable) {
        notes = prev;
        sortNotes();
        return false;
      }
    }
    setValidation('');
    return true;
  }

  function updateNote(id, title, body) {
    const idx = notes.findIndex(n => n.id === id);
    if (idx === -1) {
      console.warn('updateNote: missing id', id);
      return false;
    }
    const t = title.trim();
    const b = body.trim();
    if (!t && !b) {
      return { error: 'Enter a title or body' };
    }
    if (t.length > TITLE_MAX) return { error: 'Title too long' };
    if (b.length > BODY_MAX) return { error: 'Note too long' };
    const prev = notes.map(n => ({...n}));
    notes[idx].title = t;
    notes[idx].body = b;
    notes[idx].updatedAt = new Date().toISOString();
    sortNotes();
    const saved = saveNotes(notes);
    if (!saved) {
      if (storageAvailable) {
        notes = prev;
        sortNotes();
        return false;
      }
    }
    return true;
  }

  function deleteNote(id) {
    const idx = notes.findIndex(n => n.id === id);
    if (idx === -1) {
      console.warn('deleteNote: missing id', id);
      return false;
    }
    const prev = [...notes];
    notes.splice(idx, 1);
    const saved = saveNotes(notes);
    if (!saved) {
      if (storageAvailable) {
        notes = prev;
        return false;
      }
    }
    if (editingId === id) editingId = null;
    return true;
  }

  function render() {
    sortNotes();
    notesList.textContent = '';
    updateCount();

    if (notes.length === 0) {
      emptyState.hidden = false;
      emptyState.textContent = 'No notes yet. Create your first note above.';
      return;
    }
    emptyState.hidden = true;

    for (const note of notes) {
      const li = document.createElement('li');
      li.className = 'note-card';
      li.dataset.id = note.id;

      if (editingId === note.id) {
        const titleField = document.createElement('div');
        titleField.className = 'edit-field';
        const tl = document.createElement('label');
        tl.textContent = 'Title';
        const ti = document.createElement('input');
        ti.type = 'text';
        ti.id = `edit-title-${note.id}`;
        ti.maxLength = TITLE_MAX;
        ti.value = note.title;
        ti.className = 'edit-title';
        tl.htmlFor = ti.id;
        titleField.appendChild(tl);
        titleField.appendChild(ti);

        const bodyField = document.createElement('div');
        bodyField.className = 'edit-field';
        const bl = document.createElement('label');
        bl.textContent = 'Body';
        const ta = document.createElement('textarea');
        ta.id = `edit-body-${note.id}`;
        ta.maxLength = BODY_MAX;
        ta.rows = 4;
        ta.value = note.body;
        ta.className = 'edit-body';
        bl.htmlFor = ta.id;
        bodyField.appendChild(bl);
        bodyField.appendChild(ta);

        const editActions = document.createElement('div');
        editActions.className = 'note-actions';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.textContent = 'Save';
        saveBtn.dataset.action = 'save';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.dataset.action = 'cancel';
        editActions.appendChild(saveBtn);
        editActions.appendChild(cancelBtn);

        const err = document.createElement('p');
        err.className = 'edit-error';
        err.style.color = '#b42318';
        err.style.fontSize = '0.9rem';
        err.style.minHeight = '1.2em';
        err.textContent = '';

        li.appendChild(titleField);
        li.appendChild(bodyField);
        li.appendChild(err);
        li.appendChild(editActions);
      } else {
        const h3 = document.createElement('h3');
        h3.textContent = note.title || '(Untitled)';
        const p = document.createElement('p');
        p.className = 'note-body';
        p.textContent = note.body;
        const time = document.createElement('time');
        time.dateTime = note.updatedAt;
        try {
          time.textContent = new Date(note.updatedAt).toLocaleString();
        } catch (_) {
          time.textContent = note.updatedAt;
        }
        const actions = document.createElement('div');
        actions.className = 'note-actions';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.textContent = 'Edit';
        editBtn.dataset.action = 'edit';
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = 'Delete';
        delBtn.dataset.action = 'delete';
        actions.appendChild(editBtn);
        actions.appendChild(delBtn);

        li.appendChild(h3);
        li.appendChild(p);
        li.appendChild(time);
        li.appendChild(actions);
      }

      notesList.appendChild(li);
    }
  }

  function handleCreate(e) {
    e.preventDefault();
    const title = titleInput.value;
    const body = bodyInput.value;
    const ok = createNote(title, body);
    if (ok) {
      titleInput.value = '';
      bodyInput.value = '';
      closeCreateModal();
      render();
    }
  }

  function handleListClick(e) {
    const btn = e.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    const li = btn.closest('li');
    if (!li) return;
    const id = li.dataset.id;

    if (action === 'edit') {
      editingId = id;
      render();
      const editInput = document.querySelector(`li[data-id="${id}"] .edit-title`);
      if (editInput) editInput.focus();
    } else if (action === 'cancel') {
      editingId = null;
      render();
    } else if (action === 'save') {
      const ti = li.querySelector('.edit-title');
      const ta = li.querySelector('.edit-body');
      const errEl = li.querySelector('.edit-error');
      const res = updateNote(id, ti.value, ta.value);
      if (res && res.error) {
        errEl.textContent = res.error;
        return;
      }
      if (res === false) {
        if (storageAvailable) errEl.textContent = 'Storage full — delete some notes';
        return;
      }
      editingId = null;
      render();
    } else if (action === 'delete') {
      const confirmed = window.confirm('Delete this note?');
      if (!confirmed) return;
      const ok = deleteNote(id);
      if (!ok && storageAvailable) {
        alert('Storage full — delete some notes');
      }
      render();
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      if (dialog && dialog.hasAttribute('open')) {
        closeCreateModal();
        return;
      }
      if (editingId) {
        editingId = null;
        render();
      }
    }
    // focus trap inside dialog
    if (e.key === 'Tab' && dialog && dialog.hasAttribute('open')) {
      const focusable = dialog.querySelectorAll('input, textarea, button');
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function handleDialogBackdrop(e) {
    if (e.target === dialog) closeCreateModal();
  }

  function handleThemeToggle() {
    const current = document.documentElement.getAttribute('data-theme') || loadTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    saveTheme(next);
  }

  // init theme
  const initialTheme = loadTheme();
  applyTheme(initialTheme);

  // init notes
  notes = loadNotes();
  render();

  if (form) form.addEventListener('submit', handleCreate);
  if (notesList) notesList.addEventListener('click', handleListClick);
  document.addEventListener('keydown', handleKeyDown);
  if (fab) fab.addEventListener('click', openCreateModal);
  if (dialogCancel) dialogCancel.addEventListener('click', closeCreateModal);
  if (dialog) {
    dialog.addEventListener('click', handleDialogBackdrop);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeCreateModal(); });
  }
  if (themeToggle) themeToggle.addEventListener('click', handleThemeToggle);
})();
