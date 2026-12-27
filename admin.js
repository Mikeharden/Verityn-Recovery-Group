(function () {
  "use strict";

  const API = window.location.origin;

  async function api(path, opts = {}) {
    const res = await fetch(`${API}${path}`, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'include',
    });
    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
    if (!res.ok) throw new Error(data && data.error ? data.error : `Request failed (${res.status})`);
    return data;
  }

  function $(sel) { return document.querySelector(sel); }
  function esc(t) { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function trimVal(v) { return (v == null ? '' : String(v)).trim(); }

  const denied = $('#admin-denied');
  const bodyEl = $('#admin-body');
  const userList = $('#user-list');
  const userSearch = $('#user-search');
  const editorWrap = $('#editor-wrap');
  const editorStatus = $('#editor-status');
  const editorTitle = $('#editor-title');
  const editorSub = $('#editor-sub');
  const editorJson = $('#editor-json');
  const saveMsg = $('#save-msg');
  const dirtyBadge = $('#dirty-badge');
  const btnSave = $('#btn-save');
  const btnApplyJson = $('#btn-apply-json');
  const btnResetDefaults = $('#btn-reset-defaults');
  const btnOpenDashboard = $('#btn-open-dashboard');
  const btnCreateUser = $('#btn-create-user');
  const btnDeleteUser = $('#btn-delete-user');
  const btnResetPassword = $('#btn-reset-password');
  const createForm = $('#create-user-form');
  const navSignout = $('#nav-signout');
  const storageBadge = $('#storage-badge');
  const loginForm2 = $('#login-form');
  const loginSubmit2 = $('#login-submit');
  const loginMsg2 = $('#login-msg');
  const profName = $('#prof-name');
  const profEmail = $('#prof-email');
  const caseTitle = $('#case-title');
  const caseStatus = $('#case-status');
  const caseOfficer = $('#case-officer');
  const ctaTitle = $('#cta-title');
  const ctaBody = $('#cta-body');
  const ctaPrimary = $('#cta-primary');
  const statCards = $('#stat-cards');

  let users = [];
  let defaults = null;
  let themes = ['sc-gold', 'sc-green', 'sc-red', 'sc-blue'];
  let selected = null;
  let state = null;
  let dirty = false;

  function themeLabel(t) {
    return (t || '').replace(/^sc-/, '').replace(/_/g, ' ');
  }

  function showStatus(text, kind) {
    saveMsg.textContent = text;
    saveMsg.className = 'callout callout--' + (kind || 'info');
    saveMsg.hidden = false;
  }

  function clearStatus() {
    saveMsg.hidden = true;
    saveMsg.textContent = '';
  }

  function syncJson() {
    if (editorJson && state) editorJson.value = JSON.stringify(state, null, 2);
  }

  function markDirty() {
    dirty = true;
    if (dirtyBadge) dirtyBadge.hidden = false;
    syncJson();
  }

  function clearDirty() {
    dirty = false;
    if (dirtyBadge) dirtyBadge.hidden = true;
    syncJson();
  }

  // ---------- simple form rendering ----------

  function statInput(value, id, onChange) {
    const input = document.createElement('input');
    input.type = 'text';
    input.id = id;
    input.value = value == null ? '' : String(value);
    input.addEventListener('input', () => onChange(input.value));
    return input;
  }

  function renderEditor() {
    if (!state) return;

    profName.value = selected.name || '';
    profEmail.value = selected.email || '';

    const ch = state.caseHeader || (state.caseHeader = {});
    caseTitle.value = ch.title || '';
    caseStatus.value = ch.status || '';
    caseOfficer.value = ch.officer || '';

    const cta = state.cta || (state.cta = {});
    ctaTitle.value = cta.title || '';
    ctaBody.value = cta.body || '';
    ctaPrimary.value = cta.primary || '';

    // four stat card groups
    if (!Array.isArray(state.stats)) state.stats = [];
    statCards.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const card = state.stats[i] || {};
      const group = document.createElement('div');
      group.className = 'stat-edit';

      const label = document.createElement('div');
      label.className = 'field';
      const l1 = document.createElement('label');
      l1.textContent = 'Card ' + (i + 1) + ' — Heading';
      const lInput = statInput(card.label, 'stat-' + i + '-label', (v) => { card.label = v; markDirty(); });
      label.appendChild(l1);
      label.appendChild(lInput);

      const value = document.createElement('div');
      value.className = 'field';
      const l2 = document.createElement('label');
      l2.textContent = 'Amount';
      const vInput = statInput(card.value, 'stat-' + i + '-value', (v) => { card.value = v; markDirty(); });
      value.appendChild(l2);
      value.appendChild(vInput);

      const sub = document.createElement('div');
      sub.className = 'field';
      const l3 = document.createElement('label');
      l3.textContent = 'Small print below';
      const sInput = statInput(card.sub, 'stat-' + i + '-sub', (v) => { card.sub = v; markDirty(); });
      sub.appendChild(l3);
      sub.appendChild(sInput);

      const color = document.createElement('div');
      color.className = 'field';
      const l4 = document.createElement('label');
      l4.textContent = 'Top color';
      const sel = document.createElement('select');
      sel.id = 'stat-' + i + '-theme';
      for (const t of themes) {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = themeLabel(t) || 'Gold';
        sel.appendChild(opt);
      }
      if (!themes.includes(card.theme) && card.theme) {
        const opt = document.createElement('option');
        opt.value = card.theme;
        opt.textContent = themeLabel(card.theme);
        opt.selected = true;
        sel.appendChild(opt);
      }
      sel.value = card.theme || themes[0];
      sel.addEventListener('change', () => { card.theme = sel.value; markDirty(); });
      color.appendChild(l4);
      color.appendChild(sel);

      group.appendChild(label);
      group.appendChild(value);
      group.appendChild(sub);
      group.appendChild(color);
      statCards.appendChild(group);
    }
    state.stats = state.stats.slice(0, 4);

    syncJson();
  }

  // ---------- status / dirty ----------

  function setEditorHeading() {
    editorTitle.textContent = `Editing ${selected.name || ''}'s dashboard`;
    editorSub.textContent = `${selected.email || ''} · ${selected.role || 'member'}`;
    editorStatus.innerHTML = `<span>Showing <b>${esc(selected.name || '')}</b> (${esc(selected.email || '')}). Only the owner can edit these figures.</span>`;
  }

  // ---------- session / loading ----------

  async function checkSession() {
    try {
      const me = await api('/api/auth/me');
      if (me && me.user && (me.user.role === 'admin' || me.user.role === 'owner')) {
        denied.hidden = true;
        bodyEl.hidden = false;
        if (navSignout) navSignout.hidden = false;
        if (storageBadge) {
          const h = await api('/api/health');
          const labels = {
            supabase: 'Database connected (Supabase)',
            blob: 'Database connected (secure cloud storage)',
          };
          storageBadge.textContent = h.durable
            ? labels[h.storage] || 'Database connected'
            : 'Local database only — accounts are not shared or saved between visits';
          storageBadge.title = 'Accounts and dashboard edits are saved permanently.';
        }
        await load();
        return;
      }
    } catch {}
    denied.hidden = false;
    bodyEl.hidden = true;
    if (navSignout) navSignout.hidden = true;
  }

  async function load() {
    const data = await api('/api/admin?action=users');
    users = data.users || [];
    defaults = data.defaults;
    if (Array.isArray(data.themes)) themes = data.themes;
    renderUserList();
    const wantedId = new URL(location.href).searchParams.get('userId');
    if (wantedId && users.some((u) => u.id === wantedId)) {
      selected = users.find((u) => u.id === wantedId);
    }
    if (selected) {
      const fresh = users.find((u) => u.id === selected.id);
      if (fresh) await selectUser(fresh.id);
      else { selected = null; state = null; editorWrap.hidden = true; }
    }
  }

  function renderUserList() {
    const q = (userSearch.value || '').toLowerCase();
    userList.innerHTML = '';
    let shown = 0;
    for (const u of users) {
      if (q && !u.email.toLowerCase().includes(q) && !u.name.toLowerCase().includes(q)) continue;
      const li = document.createElement('li');
      li.className = (selected && selected.id === u.id) ? 'selected' : '';
      const name = document.createElement('span');
      name.className = 'user-name';
      name.textContent = u.name || '';
      const meta = document.createElement('span');
      meta.className = 'user-meta';
      meta.appendChild(document.createTextNode((u.email || '') + ' '));
      const role = document.createElement('span');
      role.className = 'role-pill role-' + (u.role || 'member');
      role.textContent = u.role || 'member';
      meta.appendChild(role);
      li.appendChild(name);
      li.appendChild(meta);
      li.addEventListener('click', () => selectUser(u.id));
      userList.appendChild(li);
      shown++;
    }
    $('#user-empty').hidden = shown !== 0;
  }

  async function selectUser(id) {
    selected = users.find((u) => u.id === id);
    if (!selected) return;
    renderUserList();
    setEditorHeading();
    btnOpenDashboard.href = `portal.html?userId=${encodeURIComponent(selected.id)}`;
    editorWrap.hidden = false;
    clearStatus();
    clearDirty();
    try {
      const data = await api(`/api/case?userId=${encodeURIComponent(selected.id)}`);
      state = data.case || {};
      renderEditor();
    } catch (err) {
      showStatus('Failed to load dashboard: ' + err.message, 'err');
    }
  }

  // ---------- save ----------

  function readFormIntoState() {
    const ch = state.caseHeader || (state.caseHeader = {});
    ch.title = trimVal(caseTitle.value);
    ch.status = trimVal(caseStatus.value);
    ch.officer = trimVal(caseOfficer.value);

    const cta = state.cta || (state.cta = {});
    cta.title = trimVal(ctaTitle.value);
    cta.body = trimVal(ctaBody.value);
    cta.primary = trimVal(ctaPrimary.value);

    state.stats = [];
    for (let i = 0; i < 4; i++) {
      const card = {
        label: trimVal($('#stat-' + i + '-label').value),
        value: trimVal($('#stat-' + i + '-value').value),
        sub: trimVal($('#stat-' + i + '-sub').value),
        theme: $('#stat-' + i + '-theme').value || themes[0],
      };
      if (card.label || card.value || card.sub) state.stats.push(card);
    }
  }

  btnSave.addEventListener('click', async () => {
    if (!selected || !state) return showStatus('Select a friend first.', 'err');
    btnSave.disabled = true;
    btnSave.textContent = 'Saving…';
    try {
      const name = trimVal(profName.value);
      const email = trimVal(profEmail.value).toLowerCase();
      if (name !== selected.name || email !== selected.email) {
        const r = await api('/api/admin?action=update-user', {
          method: 'POST',
          body: { userId: selected.id, name, email },
        });
        selected.name = r.user.name;
        selected.email = r.user.email;
        const idx = users.findIndex((u) => u.id === selected.id);
        if (idx >= 0) users[idx] = { ...users[idx], ...r.user };
        setEditorHeading();
      }
      readFormIntoState();
      await api('/api/admin?action=save-case', {
        method: 'POST',
        body: { userId: selected.id, config: state },
      });
      renderUserList();
      clearDirty();
      showStatus(`Saved. ${selected.name || ''} will see these changes when they sign in.`, 'ok');
    } catch (err) {
      showStatus('Save failed: ' + err.message, 'err');
    } finally {
      btnSave.disabled = false;
      btnSave.textContent = 'Save changes';
    }
  });

  btnApplyJson.addEventListener('click', () => {
    try {
      state = JSON.parse(editorJson.value);
      markDirty();
      renderEditor();
      showStatus('JSON applied. Press "Save changes" to store it.', 'info');
    } catch (err) {
      showStatus('Invalid JSON: ' + err.message, 'err');
    }
  });

  btnResetDefaults.addEventListener('click', async () => {
    if (!selected || !defaults) return;
    if (!confirm(`Reset ${selected.name || ''}'s dashboard to the default template? This replaces their current figures and text with the pre-filled starter content.`)) return;
    try {
      const def = clone(defaults);
      await api('/api/admin?action=save-case', {
        method: 'POST',
        body: { userId: selected.id, config: def },
      });
      state = def;
      renderEditor();
      clearDirty();
      showStatus(`Reset ${selected.name || ''}'s dashboard to the default template.`, 'ok');
    } catch (err) {
      showStatus('Reset failed: ' + err.message, 'err');
    }
  });

  async function deleteFriend() {
    if (!selected) return;
    if (!confirm(`Delete friend account "${selected.name || ''}" (${selected.email || ''})? This cannot be undone.`)) return;
    try {
      await api('/api/admin?action=delete-user', { method: 'POST', body: { userId: selected.id } });
      showStatus(`Deleted ${selected.name || ''}.`, 'ok');
      selected = null; state = null; editorWrap.hidden = true;
      await load();
    } catch (err) {
      showStatus('Delete failed: ' + err.message, 'err');
    }
  }

  async function resetPassword() {
    if (!selected) return;
    const pwd = prompt(`Enter a new password (min 10 chars) for ${selected.name || ''}:`);
    if (!pwd) return;
    if (pwd.length < 10) { alert('Password must be at least 10 characters.'); return; }
    try {
      await api('/api/admin?action=reset-password', { method: 'POST', body: { userId: selected.id, password: pwd } });
      showStatus(`Password reset for ${selected.name || ''}.`, 'ok');
    } catch (err) {
      showStatus('Reset failed: ' + err.message, 'err');
    }
  }

  // ---------- sidebar / account creation / login ----------

  userSearch.addEventListener('input', renderUserList);
  if (btnCreateUser) {
    btnCreateUser.addEventListener('click', () => {
      const nameInput = createForm.querySelector('input[name="name"]');
      createForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (nameInput) nameInput.focus({ preventScroll: true });
    });
  }
  if (btnDeleteUser) btnDeleteUser.addEventListener('click', deleteFriend);
  if (btnResetPassword) btnResetPassword.addEventListener('click', resetPassword);

  createForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(createForm);
    const name = fd.get('name');
    const email = fd.get('email');
    const password = fd.get('password');
    if (!name || !email || !password) return showStatus('Fill in all fields.', 'err');
    if (password.length < 10) return showStatus('Password must be at least 10 characters.', 'err');
    try {
      await api('/api/admin?action=create-user', {
        method: 'POST',
        body: { name, email, password },
      });
      createForm.reset();
      showStatus('Friend account created.', 'ok');
      await load();
    } catch (err) {
      showStatus('Create failed: ' + err.message, 'err');
    }
  });

  if (navSignout) {
    navSignout.addEventListener('click', async (e) => {
      e.preventDefault();
      try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
      location.href = 'portal.html';
    });
  }

  async function doAdminLogin(email, password) {
    if (loginSubmit2) { loginSubmit2.disabled = true; loginSubmit2.textContent = 'Working…'; }
    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      await checkSession();
    } catch (err) {
      if (loginSubmit2) { loginSubmit2.disabled = false; loginSubmit2.textContent = 'Access admin panel'; }
      if (loginMsg2) loginMsg2.textContent = err.message || 'Login failed.';
    }
  }

  if (loginForm2 && loginSubmit2) {
    loginSubmit2.addEventListener('click', () => {
      const email = loginForm2.querySelector('input[name="email"]').value;
      const password = loginForm2.querySelector('input[name="password"]').value;
      doAdminLogin(email, password);
    });
    loginForm2.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const email = loginForm2.querySelector('input[name="email"]').value;
        const password = loginForm2.querySelector('input[name="password"]').value;
        doAdminLogin(email, password);
      }
    });
  }

  checkSession();
})();
