// Verityn Recovery Group — client portal auth + dashboard rendering
// Friends sign in and see only their own dashboard (read-only).
(function () {
  "use strict";

  const API = window.location.origin;

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const res = await fetch(`${API}${path}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'include',
    });
    if (res.status === 401 && path.startsWith('/api/case')) {
      // Session expired — kick back to login.
      showLogin();
      throw new Error('Session expired');
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
    if (!res.ok) throw new Error(data && data.error ? data.error : `Request failed (${res.status})`);
    return data;
  }

  function $(sel) { return document.querySelector(sel); }
  function esc(t) {
    const d = document.createElement('div');
    d.textContent = t;
    return d.innerHTML;
  }

  // ---------- elements ----------
  const loginBand = $('#login-band');
  const dashboard = $('#dashboard');
  const loginForm = $('#login-form');
  const loginFields = $('#login-fields');
  const signupWrap = $('#signup-wrap');
  const loginSubmit = $('#login-submit');
  const signupSubmit = $('#signup-submit');
  const loginMsg = $('#login-msg');
  const signupMsg = $('#signup-msg');
  const adminLink = $('#admin-link');
  let pendingVerifyLink = null;

  function showLogin() {
    if (dashboard) dashboard.hidden = true;
    if (loginBand) loginBand.hidden = false;
    if (loginFields) loginFields.hidden = false;
    if (signupWrap) signupWrap.hidden = true;
    const note = $('#admin-view-note');
    if (note) note.hidden = true;
    if (loginMsg) loginMsg.textContent = '';
    if (signupMsg) signupMsg.textContent = '';
    setBtn(signupSubmit, false);
    setBtn(loginSubmit, false);
    document.body.classList.remove('dashboard-open');
  }

  function showDashboard() {
    if (loginBand) loginBand.hidden = true;
    if (dashboard) dashboard.hidden = false;
    document.body.classList.add('dashboard-open');
  }

  function setBtn(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    btn.textContent = loading ? 'Working…' : btn.dataset.orig || btn.textContent;
  }

  // ---------- session check ----------
  async function checkSession() {
    try {
      const me = await api('/api/auth/me');
      if (me && me.user) {
        if (me.user.role === 'admin' || me.user.role === 'owner') {
          if (adminLink) adminLink.hidden = false;
        }
        await loadCase();
        return;
      }
    } catch {}
    showLogin();
  }

  // ---------- auth ----------
  async function doLogin(email, password) {
    setBtn(loginSubmit, true);
    loginMsg.textContent = '';
    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      await checkSession();
    } catch (err) {
      setBtn(loginSubmit, false);
      loginMsg.textContent = err.message || 'Login failed.';
    }
  }

  async function doSignup(name, email, password) {
    if (signupSubmit && signupSubmit.disabled) return;
    setBtn(signupSubmit, true);
    if (signupMsg) { signupMsg.textContent = ''; signupMsg.style.color = ''; }
    if (loginMsg) loginMsg.textContent = '';
    try {
      const data = await api('/api/auth/signup', { method: 'POST', body: { name, email, password } });
      // When no email provider is configured, the server returns a link we can show on screen.
      if (data && data.emailPreview) pendingVerifyLink = data.emailPreview;
      setBtn(signupSubmit, false);
      signupWrap.hidden = true;
      if (loginFields) loginFields.hidden = false;
      if (loginMsg) {
        loginMsg.textContent = 'Account created. Signing you in…';
        loginMsg.style.color = 'var(--ink)';
      }
      await doLogin(email, password);
    } catch (err) {
      setBtn(signupSubmit, false);
      if (signupMsg) { signupMsg.textContent = err.message || 'Signup failed.'; signupMsg.style.color = '#b02a20'; }
    }
  }

  function maybeShowVerifyNote() {
    if (!pendingVerifyLink) return;
    const note = $('#verify-note');
    if (note) {
      note.innerHTML = `Your account was created. <a href="${esc(pendingVerifyLink)}" target="_blank" rel="noopener">Verify your email address</a> to finish setup.`;
      note.hidden = false;
    }
  }

  async function doLogout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    showLogin();
  }

  // ---------- render dashboard from config ----------
  function money(v) {
    if (v === null || v === undefined) return '$0.00';
    const s = String(v);
    return s.includes('.') ? s : s + '.00';
  }

  function statCard(c) {
    return `
      <div class="stat-card ${esc(c.theme || 'sc-gold')}">
        <div class="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="8"></circle>
            <path d="M12 8v8M9 11h6"></path>
          </svg>
        </div>
        <p class="stat-label">${esc(c.label || '')}</p>
        <p class="stat-value">${esc(money(c.value))}</p>
        <p class="stat-sub">${esc(c.sub || '')}</p>
      </div>
    `;
  }

  function pillHtml(row) {
    const cls = row.pill ? `pill ${esc(row.pill)}` : 'pill';
    return `<span class="${cls}">${esc(row.status || row.result || '')}</span>`;
  }

  function renderCase(config, user) {
    // case header
    const ch = config.caseHeader || {};
    $('#dash-case-no').textContent = ch.title || '—';
    $('#dash-case-type').textContent = ch.kicker || 'Case file';
    $('#dash-user-email').textContent = user.email || '';
    $('#case-heading').textContent = ch.title || '—';
    $('#dash-sub').innerHTML = `Signed in as ${esc(user.email || '')} &middot; Recovery officer: <span id="dash-officer">${esc(ch.officer || '—')}</span> &middot; <a href="#" id="dash-signout-2">Sign out</a>`;
    const statusPill = $('#dash-status');
    if (ch.status) { statusPill.hidden = false; statusPill.textContent = ch.status; }
    else statusPill.hidden = true;
    $('#sb-uname').textContent = user.name || 'Client User';
    $('#sb-meta').textContent = ch.title ? `Case ${ch.title}` : '';
    $('#gild-org').textContent = (config.summary && config.summary.org) || 'Verityn Recovery Group';
    $('#gild-file').textContent = (config.summary && config.summary.fileLabel) || '—';

    // stats
    const grid = $('#stat-grid');
    if (grid && config.stats && Array.isArray(config.stats)) {
      grid.innerHTML = config.stats.length
        ? config.stats.map(statCard).join('')
        : '<p class="stat-empty">No case details yet. Your recovery officer will update this file.</p>';
    }

    // ledger
    const led = config.ledger || {};
    $('#ledger-title').textContent = led.title || 'Case ledger';
    const t = $('#ledger-table');
    if (t && led.columns && led.rows) {
      t.innerHTML = `
        <thead><tr>${led.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${led.rows.map((r) => `
          <tr>
            <td>${esc(r.stage || r.check || r.document || '')}</td>
            <td>${pillHtml(r)}</td>
            <td>${money(r.recovery)}</td>
            <td>${money(r.fee)}</td>
            <td>${esc(r.updated || r.date || '')}</td>
          </tr>`).join('')}
        </tbody>
      `;
    }

    // gild figs
    const figArr = (config.summary && Array.isArray(config.summary.figs)) ? config.summary.figs : [];
    const gild = $('#gild-panel');
    if (gild) gild.hidden = figArr.length === 0;
    const figs = $('#figs-list');
    if (figs) {
      figs.innerHTML = figArr.map((f) => `
        <div class="fig${f.due ? ' fig--due' : ''}">
          <dt>${esc(f.label || '')}<span class="fig__note">${esc(f.note || '')}</span></dt>
          <dd class="${f.isId ? 'is-id' : ''}">${esc(f.value || '')}<small>${esc(f.valueDecimals || '.00')}</small></dd>
        </div>
      `).join('');
    }

    // cta
    const cta = config.cta || {};
    const feeEl = $('#fee-callout');
    if (feeEl) feeEl.hidden = !(cta.title || cta.primary);
    $('#cta-kicker').textContent = cta.kicker || '';
    $('#cta-title').textContent = cta.title || '';
    $('#cta-body').textContent = cta.body || '';
    const payBtn = $('#pay-fee');
    payBtn.textContent = cta.primary || '';
    payBtn.hidden = !cta.primary;

    // cases
    const cs = config.cases || {};
    $('#cases-sub').textContent = cs.sub || '';
    const casesCount = $('#cases-count');
    if (cs.count) { casesCount.hidden = false; casesCount.textContent = cs.count; }
    else casesCount.hidden = true;
    const ct = $('#cases-table');
    if (ct && cs.columns && cs.rows) {
      ct.innerHTML = `
        <thead><tr>${cs.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${cs.rows.map((r) => `
          <tr>
            <td>${esc(r.file || '')}</td>
            <td>${esc(r.type || '')}</td>
            <td>${pillHtml(r)}</td>
            <td>${money(r.recovery)}</td>
            <td>${money(r.fee)}</td>
          </tr>`).join('')}
        </tbody>
      `;
    }

    // kyc
    const ky = config.kyc || {};
    $('#kyc-sub').textContent = ky.sub || '';
    const kStatus = $('#kyc-status');
    if (ky.status) {
      kStatus.hidden = false;
      kStatus.textContent = ky.status;
      kStatus.className = ky.pill ? `pill ${ky.pill}` : 'pill';
    } else {
      kStatus.hidden = true;
    }
    const kRows = Array.isArray(ky.rows) ? ky.rows : [];
    const kg = $('#kyc-grid');
    if (kg) {
      kg.hidden = kRows.length === 0;
      kg.innerHTML = kRows.map((r) => `
        <div class="stat-card ${r.pill ? 'sc-green' : 'sc-gold'}">
          <p class="stat-label">${esc(r.check || '')}</p>
          <p class="stat-value">${esc(r.result || '')}</p>
          <p class="stat-sub">${esc(r.date || '')}</p>
        </div>
      `).join('');
    }
    const kt = $('#kyc-table');
    if (kt && ky.columns && ky.rows) {
      kt.innerHTML = `<thead><tr>${ky.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${ky.rows.map((r) => `<tr><td>${esc(r.check || '')}</td><td>${pillHtml(r)}</td><td>${esc(r.date || '')}</td></tr>`).join('')}</tbody>`;
    }

    // documents
    const dc = config.documents || {};
    $('#documents-sub').textContent = dc.sub || '';
    const docCount = $('#documents-count');
    if (dc.count) { docCount.hidden = false; docCount.textContent = dc.count; }
    else docCount.hidden = true;
    const dt = $('#documents-table');
    if (dt && dc.columns && dc.rows) {
      dt.innerHTML = `<thead><tr>${dc.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${dc.rows.map((r) => `<tr><td>${esc(r.document || '')}</td><td>${esc(r.type || '')}</td><td>${esc(r.added || '')}</td><td>${pillHtml(r)}</td></tr>`).join('')}</tbody>`;
    }

    // settings
    const stt = config.settings || {};
    const selt = $('#settings-table');
    if (selt && stt.rows) {
      selt.innerHTML = `<tbody>${stt.rows.map((r) => `<tr><th scope="row">${esc(r.label || '')}</th><td>${esc(r.value || '')}</td></tr>`).join('')}</tbody>`;
    }

    // footer
    const ft = config.footer || {};
    $('#footer-desc').textContent = ft.desc || '';
    $('#footer-email').textContent = ft.email || '';
    $('#footer-phone').textContent = ft.phone || '';
    $('#footer-location').textContent = ft.location || '';
    $('#footer-copy').innerHTML = esc(ft.copyright || '');
  }

  async function loadCase() {
    try {
      const params = new URLSearchParams(location.search);
      const userId = params.get('userId');
      const path = userId ? '/api/case?userId=' + encodeURIComponent(userId) : '/api/case';
      const data = await api(path);
      if (data && data.case) renderCase(data.case, data.user || {});
      if (data && data.isAdminView) {
        const note = $('#admin-view-note');
        if (note) {
          note.hidden = false;
          note.textContent = 'Administrator view — showing ' + (data.user?.name || '') + ' (' + (data.user?.email || '') + '). Only the owner can edit these figures.';
        }
      }
      showDashboard();
      wireDashboard();
      maybeShowVerifyNote();
    } catch {
      if (userId) {
        try {
          const own = await api('/api/case');
          if (own && own.case) renderCase(own.case, own.user || {});
          showDashboard();
          wireDashboard();
          maybeShowVerifyNote();
          return;
        } catch {}
      }
      showLogin();
    }
  }

  function wireDashboard() {
    // sign out buttons
    ['dash-signout', 'sidebar-signout', 'dash-signout-2', 'settings-signout'].forEach((id) => {
      const el = $(`#${id}`);
      if (el && !el.dataset.wired) {
        el.dataset.wired = '1';
        el.addEventListener('click', (e) => { e.preventDefault(); doLogout(); });
      }
    });

  }

  // ---------- login / signup wiring ----------
  if (loginForm && loginSubmit) {
    loginSubmit.dataset.orig = loginSubmit.textContent;
    loginSubmit.addEventListener('click', () => {
      const email = loginForm.querySelector('input[name="email"]').value;
      const password = loginForm.querySelector('input[name="password"]').value;
      doLogin(email, password);
    });
    loginForm.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const email = loginForm.querySelector('input[name="email"]').value;
        const password = loginForm.querySelector('input[name="password"]').value;
        doLogin(email, password);
      }
    });
  }

  const signupLink = $('#signup-link');
  const signinLink = $('#signin-link');
  if (signupLink) signupLink.addEventListener('click', (e) => { e.preventDefault(); if (loginFields) loginFields.hidden = true; signupWrap.hidden = false; });
  if (signinLink) signinLink.addEventListener('click', (e) => { e.preventDefault(); signupWrap.hidden = true; if (loginFields) loginFields.hidden = false; });

  if (signupSubmit) {
    signupSubmit.dataset.orig = signupSubmit.textContent;
    signupSubmit.addEventListener('click', () => {
      const name = signupWrap.querySelector('input[name="name"]').value;
      const email = signupWrap.querySelector('input[name="email"]').value;
      const password = signupWrap.querySelector('input[name="password"]').value;
      doSignup(name, email, password);
    });
    signupWrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const name = signupWrap.querySelector('input[name="name"]').value;
        const email = signupWrap.querySelector('input[name="email"]').value;
        const password = signupWrap.querySelector('input[name="password"]').value;
        doSignup(name, email, password);
      }
    });
  }

  // ---------- boot ----------
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkSession);
  } else {
    checkSession();
  }
})();
