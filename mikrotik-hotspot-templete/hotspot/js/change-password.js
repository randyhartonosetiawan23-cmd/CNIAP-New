(function () {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const config = Object.assign({
    publicBase: 'https://acc.politala.ac.id:8443/api/public/portal',
    passwordChangeEndpoint: '',
    requestTimeoutMs: 7000
  }, window.CHANGE_PASSWORD_CONFIG || {});
  const i18n = window.HotspotI18n || null;
  function tr(key, fallback) {
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, fallback) : (fallback || key);
  }

  // 2026-06-03 / Filter technical errors / Prevent raw server, database, or LDAP errors from showing to users / Better UX and security / none
  function isTechnicalError(msg) {
    if (!msg) return false;
    const testMsg = String(msg).toLowerCase();
    const technicalKeywords = [
      'database', 'sql', 'query', 'ldap', 'active directory', 'ldap_bind',
      'connection', 'connect', 'timeout', 'exception', 'traceback', 'internal server error',
      '500', 'system error', 'operationalerror', 'programmingerror', 'pymysql',
      'psycopg2', 'sqlalchemy', 'driver', 'socket', 'network error'
    ];
    return technicalKeywords.some(keyword => testMsg.includes(keyword));
  }

  const FORCED_CHANGE_SESSION_KEY = 'hotspot.forcePasswordChange.v2';
  const REQUEST_TIMEOUT_MS = Number(config.requestTimeoutMs) || 7000;
  let forcedChangeMode = false;
  let forcedChangeCredentials = null;

  function getPublicBase() {
    return String(config.publicBase || '').replace(/\/+$/, '');
  }

  function resolveEndpoint(configKey, fallbackPath) {
    const explicit = String(config[configKey] || '').trim();
    if (explicit) return explicit;
    const base = getPublicBase();
    return base ? base + fallbackPath : fallbackPath;
  }

  function isHttpsEndpoint(url) {
    return /^https:\/\//i.test(String(url || ''));
  }

  function setText(el, value) {
    if (el) el.textContent = value == null ? '' : String(value);
  }

  function setError(id, message) {
    const error = $('#' + id + 'Error');
    const field = $('#' + id);
    if (error) error.textContent = message || '';
    if (field) field.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function setNotice(message, type) {
    const notice = $('#changeNotice');
    if (!notice) return;
    notice.className = 'alert ' + (type === 'success' ? 'alert-success' : type === 'warning' ? 'alert-warning' : 'alert-danger');
    setText($('.alert-message', notice), message);
    const iconEl = $('.alert-icon', notice);
    if (iconEl) {
      iconEl.textContent = type === 'success' ? '✓' : type === 'warning' ? 'i' : '!';
    }
    notice.hidden = false;
  }


  function clearForcedChangeSession() {
    try {
      window.sessionStorage.removeItem(FORCED_CHANGE_SESSION_KEY);
    } catch (_) {}
  }

  function readForcedChangeSession(expectedUsername) {
    try {
      const raw = window.sessionStorage.getItem(FORCED_CHANGE_SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const username = String(data.username || '').trim();
      const currentPassword = String(data.current_password || '');
      const expiresAt = Number(data.expires_at || 0);
      if (!username || !currentPassword || !expiresAt || Date.now() > expiresAt) {
        clearForcedChangeSession();
        return null;
      }
      if (expectedUsername && username.toLowerCase() !== String(expectedUsername).toLowerCase()) {
        clearForcedChangeSession();
        return null;
      }
      return { username: username, currentPassword: currentPassword };
    } catch (_) {
      clearForcedChangeSession();
      return null;
    }
  }

  function setForcedChangeMode(state) {
    forcedChangeMode = true;
    forcedChangeCredentials = {
      username: String(state.username || '').trim(),
      currentPassword: String(state.currentPassword || '')
    };

    document.documentElement.classList.add('is-forced-password-change');

    const form = $('#changePasswordForm');
    if (form) form.classList.add('change-password-form--forced');
    const title = $('#changeTitle');
    const subtitle = $('#changeSubtitle');
    setText(title, tr('change.title.forced'));
    setText(subtitle, tr('change.subtitle.forced'));

    ['usernameField', 'currentPasswordField'].forEach(function (id) {
      const field = $('#' + id);
      if (!field) return;
      field.hidden = true;
      field.style.display = 'none';
      field.setAttribute('aria-hidden', 'true');
      const input = field.querySelector('input');
      if (input) {
        input.value = '';
        input.required = false;
        input.disabled = true;
      }
    });

    setNotice(tr('change.notice.createNew'), 'warning');
  }


  function syncPageModeText() {
    const title = $('#changeTitle');
    const subtitle = $('#changeSubtitle');
    if (forcedChangeMode) {
      setText(title, tr('change.title.forced'));
      setText(subtitle, tr('change.subtitle.forced'));
    } else {
      setText(title, tr('change.title.normal'));
      setText(subtitle, tr('change.subtitle.normal'));
    }
  }

  function scorePassword(value) {
    if (!value) return 0;

    const hasLower = /[a-z]/.test(value);
    const hasUpper = /[A-Z]/.test(value);
    const hasNumber = /\d/.test(value);
    const hasSymbol = /[^A-Za-z0-9]/.test(value);
    let score = 1;

    if (value.length >= 8) score += 1;
    if (value.length >= 12) score += 1;
    if (hasLower && hasUpper) score += 1;
    if (hasNumber) score += 1;
    if (hasSymbol) score += 1;

    return Math.min(score, 5);
  }

  function passwordRules(value, confirmValue) {
    return {
      length: value.length >= 8,
      mixed: /[a-z]/.test(value) && /[A-Z]/.test(value),
      number: /\d/.test(value),
      symbol: /[^A-Za-z0-9]/.test(value),
      match: Boolean(value) && value === confirmValue
    };
  }

  function updateChecklist() {
    const value = ($('#newPassword') && $('#newPassword').value) || '';
    const confirmValue = ($('#confirmPassword') && $('#confirmPassword').value) || '';
    const rules = passwordRules(value, confirmValue);
    Object.keys(rules).forEach(function (rule) {
      const item = document.querySelector('[data-rule="' + rule + '"]');
      if (item) item.classList.toggle('passed', Boolean(rules[rule]));
    });
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = window.setTimeout(function () { controller.abort(); }, timeoutMs);
    try {
      return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
    } finally {
      window.clearTimeout(timer);
    }
  }

  function updateStrength() {
    const value = ($('#newPassword') && $('#newPassword').value) || '';
    const score = scorePassword(value);
    const bar = $('#strengthBar');
    const label = $('#strengthLabel');
    const advisor = $('#passwordAdvisor');
    if (bar) bar.style.width = String(score * 20) + '%';
    if (advisor) advisor.setAttribute('data-strength', String(score));
    const labels = [
      tr('common.strength.empty'),
      tr('common.strength.basic'),
      tr('common.strength.fair'),
      tr('common.strength.good'),
      tr('common.strength.strong'),
      tr('common.strength.veryStrong')
    ];
    if (label) label.textContent = labels[score];
    updateChecklist();
  }

  function getCredentialPayload() {
    if (forcedChangeMode && forcedChangeCredentials) {
      return {
        username: forcedChangeCredentials.username,
        currentPassword: forcedChangeCredentials.currentPassword
      };
    }
    return {
      username: ($('#username') && $('#username').value.trim()) || '',
      currentPassword: ($('#currentPassword') && $('#currentPassword').value) || ''
    };
  }

  function validate() {
    const credentials = getCredentialPayload();
    const next = $('#newPassword').value;
    const confirm = $('#confirmPassword').value;
    let ok = true;
    ['username', 'currentPassword', 'newPassword', 'confirmPassword'].forEach(id => setError(id, ''));

    if (!credentials.username) {
      if (forcedChangeMode) setNotice(tr('change.error.invalidForcedSession'), 'danger');
      else setError('username', tr('change.error.usernameRequired'));
      ok = false;
    }
    if (!credentials.currentPassword) {
      if (forcedChangeMode) setNotice(tr('change.error.invalidForcedSession'), 'danger');
      else setError('currentPassword', tr('change.error.currentRequired'));
      ok = false;
    }
    if (!next) {
      setError('newPassword', tr('change.error.newRequired'));
      ok = false;
    } else if (next.length < 8) {
      // [2026-06-03] randyhartonosetiawan23@mhs.politala.ac.id
      // CHANGE  : Added client-side validation for minimum password length.
      // REASON  : Prevent sending invalid passwords to backend and hitting 422 validation errors.
      // IMPACT  : Displays a nice error message directly under the input field.
      setError('newPassword', tr('change.error.newTooShort'));
      ok = false;
    } else if (credentials.username && next.toLowerCase() === credentials.username.toLowerCase()) {
      // [2026-06-03] randyhartonosetiawan23@mhs.politala.ac.id
      // CHANGE  : Added client-side validation for password matching username.
      // REASON  : Prevent password changes that match the username.
      // IMPACT  : Displays a nice error message directly under the input field.
      setError('newPassword', tr('change.error.newSameAsUsername'));
      ok = false;
    } else if (next.length > 128) {
      setError('newPassword', tr('change.error.newTooLong'));
      ok = false;
    }
    if (next !== confirm) { setError('confirmPassword', tr('change.error.confirmMismatch')); ok = false; }
    return ok;
  }

  async function changePassword(event) {
    event.preventDefault();
    if (!validate()) return;
    const endpoint = resolveEndpoint('passwordChangeEndpoint', '/password/change');
    if (!isHttpsEndpoint(endpoint)) {
      setNotice(tr('change.error.endpointHttps'), 'danger');
      return;
    }

    const button = $('#submitChangeBtn');
    const label = $('.btn-label', button);
    button.disabled = true;
    button.classList.add('loading');
    setText(label, tr('change.busy.sending'));

    let isSuccess = false;
    try {
      const response = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'omit',
        cache: 'no-store',
        body: JSON.stringify({
          username: getCredentialPayload().username,
          current_password: getCredentialPayload().currentPassword,
          new_password: $('#newPassword').value
        })
      }, REQUEST_TIMEOUT_MS);
      const payload = await response.json().catch(() => ({}));
      
      // [2026-06-02] randyhartonosetiawan23@mhs.politala.ac.id
      // CHANGE  : Fixed password change response validation.
      // REASON  : FastAPI wraps successful HTTP 200 responses in an envelope {"status": "success", "data": {...}}.
      //           A failed password change returns status="failed" inside payload.data, which change-password.js bypassed,
      //           causing it to think the password change succeeded when it actually failed.
      // IMPACT  : change-password.js - accurately blocks and displays errors when password change is rejected by backend.
      // REF     : app/api/public/schemas.py (PasswordChangeResponse)
      const data = payload && payload.data ? payload.data : (payload || {});
      const isFailed = !response.ok || 
                      payload.success === false || 
                      payload.status === 'error' || 
                      payload.status === 'failed' ||
                      data.status === 'failed' || 
                      data.status === 'error' ||
                      data.success === false;

      if (isFailed) {
        // [2026-06-03] randyhartonosetiawan23@mhs.politala.ac.id
        // CHANGE  : Handle FastAPI validation error list format.
        // REASON  : 422 responses wrap validation details under payload.meta.details. Displaying raw "Validation Error" is confusing.
        // IMPACT  : Better descriptive error reporting when backend validations fail.
        let msg = '';
        const isServerErr = response && Number(response.status) >= 500;
        if (!isServerErr && payload.meta && Array.isArray(payload.meta.details)) {
          msg = payload.meta.details.map(d => {
            if (d.type === 'string_too_short' && d.loc && d.loc.includes('new_password')) {
              return tr('change.error.newTooShort');
            }
            if (d.msg && d.msg.includes('same as username')) {
              return tr('change.error.newSameAsUsername');
            }
            return d.msg;
          }).join(', ');
        }
        if (!msg) {
          const rawMsg = (!isServerErr && (data.message || data.detail || payload.message || payload.detail)) || '';
          msg = (rawMsg && !isTechnicalError(rawMsg)) ? rawMsg : tr('change.error.rejected');
        }
        throw new Error(String(msg).slice(0, 180));
      }

      isSuccess = true;

      const newPassword = $('#newPassword').value;
      const username = getCredentialPayload().username;

      clearForcedChangeSession();
      const currentInput = $('#currentPassword');
      if (currentInput) currentInput.value = '';
      forcedChangeCredentials = null;

      // 2026-06-03 / Auto login after password change / Save auto-login payload in sessionStorage for login page to process / Unified UX / none
      try {
        window.sessionStorage.setItem('hotspot.autoLogin.v1', JSON.stringify({
          username: username,
          password: newPassword,
          expires_at: Date.now() + 30000
        }));
      } catch (_) {}

      $('#newPassword').value = '';
      $('#confirmPassword').value = '';
      updateStrength();
      const successActions = $('#successActions');
      if (successActions) successActions.hidden = false;
      setNotice(tr('login.notice.passwordChanged', 'Password berhasil diganti. Menghubungkan ulang...'), 'success');

      window.setTimeout(function () {
        const params = new URLSearchParams(window.location.search);
        params.delete('force');
        params.delete('user');
        const paramStr = params.toString();
        window.location.href = 'login.html' + (paramStr ? '?' + paramStr : '');
      }, 1500);
    } catch (error) {
      const message = error && error.name === 'AbortError' ? tr('change.error.timeout') : (error && error.message ? error.message : tr('change.error.noResponse'));
      setNotice(message, 'danger');
    } finally {
      if (!isSuccess) {
        button.disabled = false;
        button.classList.remove('loading');
        setText(label, tr('change.submit'));
      }
    }
  }

  function togglePasswordField(button) {
    const input = $('#' + button.getAttribute('data-toggle-password'));
    if (!input) return;
    const visible = input.type === 'text';
    const hadFocus = document.activeElement === input;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.type = visible ? 'password' : 'text';
    button.classList.toggle('is-visible', !visible);
    const label = button.querySelector('.sr-only');
    if (label) label.textContent = visible ? tr('common.showPassword') : tr('common.hidePassword');
    button.setAttribute('aria-label', visible ? tr('common.showPassword') : tr('common.hidePassword'));
    button.setAttribute('title', visible ? tr('common.showPassword') : tr('common.hidePassword'));
    if (hadFocus) {
      try {
        input.focus({ preventScroll: true });
        if (typeof start === 'number' && typeof end === 'number') input.setSelectionRange(start, end);
      } catch (_) {
        input.focus();
      }
    }
  }

  function syncPasswordToggleLabels() {
    document.querySelectorAll('[data-toggle-password]').forEach(function (button) {
      const visible = button.classList.contains('is-visible');
      const labelText = visible ? tr('common.hidePassword') : tr('common.showPassword');
      const label = button.querySelector('.sr-only');
      if (label) label.textContent = labelText;
      button.setAttribute('aria-label', labelText);
      button.setAttribute('title', labelText);
    });
  }

  function bindToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach(function (button) {
      button.addEventListener('click', function () { togglePasswordField(button); });
    });
    syncPasswordToggleLabels();
  }

  document.addEventListener('DOMContentLoaded', function () {
    const params = new URLSearchParams(window.location.search);
    const user = params.get('user');
    const isForced = params.get('force') === '1';
    if (!isForced && user && /^[A-Za-z0-9_.@-]{1,80}$/.test(user)) $('#username').value = user;

    if (isForced) {
      const state = readForcedChangeSession(user || '');
      if (!state) {
        setNotice(tr('change.error.missingForcedSession'), 'danger');
        const form = $('#changePasswordForm');
        if (form) form.hidden = true;
        // Jangan pakai successActions (yang untuk sukses), pastikan link recovery visible
        const supportRow = $('.change-support-row');
        if (supportRow) supportRow.hidden = false;
      } else {
        setForcedChangeMode(state);
      }
    }

    ['username', 'currentPassword', 'newPassword', 'confirmPassword'].forEach(function (id) {
      const input = $('#' + id);
      if (input) input.addEventListener('input', updateStrength);
    });
    updateStrength();
    $('#changePasswordForm').addEventListener('submit', changePassword);
    bindToggles();
    document.addEventListener('hotspot:languagechange', function () {
      syncPageModeText();
      updateStrength();
      syncPasswordToggleLabels();
    });
    syncPageModeText();
    const firstInput = forcedChangeMode ? $('#newPassword') : ($('#username') || $('#newPassword'));
    if (firstInput) firstInput.focus({ preventScroll: true });
  });
}());
