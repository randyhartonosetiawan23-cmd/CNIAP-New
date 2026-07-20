(function () {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const config = Object.assign({
    // 2026-06-03 / Add fallback for local development / Enable HTTPS fallback to HTTP on internal network / none
    publicBase: 'https://acc.politala.ac.id:8443/api/public/portal',
    enableGuestRegistration: true,
    enableForcedPasswordChange: true,
    guestEndpoint: '',
    userCheckEndpoint: '',
    passwordChangeEndpoint: '',
    userCheckFailMode: 'block',
    requestTimeoutMs: 3500,
    passwordChangeTimeoutMs: 7000
  }, window.PORTAL_CONFIG || {});

  const i18n = window.HotspotI18n || null;
  function tr(key, fallback) {
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, fallback) : (fallback || key);
  }

  const ctx = Object.assign({ dst: '', mac: '', ip: '', identity: '' }, window.MT_CONTEXT || {});
  const REMEMBER_USERNAME_KEY = 'hotspot.rememberedUsername.v1';
  const FORCED_CHANGE_SESSION_KEY = 'hotspot.forcePasswordChange.v2';
  const FORCED_CHANGE_SESSION_TTL_MS = 10 * 60 * 1000;
  let forcedChangeState = null;

  // Normalize accidental whitespace without silently changing legitimate
  // internal spaces in passwords. Usernames never allow whitespace.
  const ALL_WHITESPACE_RE = /[\s\u00A0\u1680\u180E\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g;
  const EDGE_WHITESPACE_RE = /^[\s\u00A0\u1680\u180E\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+|[\s\u00A0\u1680\u180E\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+$/g;
  const INVISIBLE_OR_CONTROL_RE = /[\u0000-\u001F\u007F\u200B-\u200D\u2060]/g;

  function normalizeUsername(value) {
    return String(value == null ? '' : value)
      .replace(INVISIBLE_OR_CONTROL_RE, '')
      .replace(ALL_WHITESPACE_RE, '')
      .slice(0, 64);
  }

  function normalizePassword(value) {
    return String(value == null ? '' : value)
      .replace(INVISIBLE_OR_CONTROL_RE, '')
      .replace(EDGE_WHITESPACE_RE, '')
      .slice(0, 128);
  }

  function normalizeField(input, normalizer) {
    if (!input || typeof normalizer !== 'function') return '';
    const normalized = normalizer(input.value);
    if (input.value !== normalized) input.value = normalized;
    return normalized;
  }

  function isRouterValue(value) {
    const text = String(value || '');
    return Boolean(text) && text.indexOf('$(') !== 0;
  }

  function decodeRouterValue(value) {
    if (!isRouterValue(value)) return '';
    try {
      return decodeURIComponent(String(value).replace(/\+/g, '%20'));
    } catch (_) {
      return String(value);
    }
  }

  function setText(el, value) {
    if (el) el.textContent = value == null ? '' : String(value);
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    button.disabled = Boolean(busy);
    button.classList.toggle('loading', Boolean(busy));
    button.setAttribute('aria-busy', busy ? 'true' : 'false');
    const form = button.closest('form');
    if (form) form.setAttribute('aria-busy', busy ? 'true' : 'false');
    const labelEl = $('.btn-label', button);
    if (labelEl && label) labelEl.textContent = label;
  }

  function setFieldError(fieldId, message) {
    const field = $('#' + fieldId);
    const error = $('#' + fieldId + 'Error');
    if (field) {
      field.setAttribute('aria-invalid', message ? 'true' : 'false');
      const fieldWrap = field.closest('.field');
      if (fieldWrap) fieldWrap.classList.toggle('has-error', Boolean(message));
    }
    if (error) error.textContent = message || '';
  }

  function showNotice(message, type) {
    const notice = $('#clientNotice');
    if (!notice) return;
    const normalizedType = type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'danger';
    notice.className = 'alert ' + (normalizedType === 'success' ? 'alert-success' : normalizedType === 'warning' ? 'alert-warning' : 'alert-danger');
    notice.setAttribute('role', normalizedType === 'danger' ? 'alert' : 'status');
    setText($('.alert-message', notice), message);

    const titleEl = $('#clientNoticeTitle');
    if (titleEl) {
      const titleKey = normalizedType === 'success'
        ? 'common.notice.success'
        : normalizedType === 'danger'
          ? 'common.notice.error'
          : 'common.notice.info';
      titleEl.setAttribute('data-i18n', titleKey);
      titleEl.textContent = tr(titleKey);
    }

    const iconEl = $('.alert-icon', notice);
    if (iconEl) iconEl.textContent = normalizedType === 'success' ? '✓' : normalizedType === 'warning' ? 'i' : '!';

    const routerError = $('#routerError');
    if (routerError) routerError.hidden = true;
    notice.hidden = false;

    if (normalizedType === 'danger') {
      window.requestAnimationFrame(function () {
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        notice.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
      });
    }
  }

  function hideNotice() {
    const notice = $('#clientNotice');
    if (notice) notice.hidden = true;
  }

  function sanitizeRememberedUsername(value) {
    const cleaned = normalizeUsername(value);
    return /^[A-Za-z0-9_.@-]{1,64}$/.test(cleaned) ? cleaned : '';
  }

  function getStoredUsername() {
    try {
      return sanitizeRememberedUsername(window.localStorage.getItem(REMEMBER_USERNAME_KEY));
    } catch (_) {
      return '';
    }
  }

  function setStoredUsername(username) {
    try {
      if (username) {
        window.localStorage.setItem(REMEMBER_USERNAME_KEY, username);
      } else {
        window.localStorage.removeItem(REMEMBER_USERNAME_KEY);
      }
    } catch (_) {
      // Storage may be disabled. Login must still work.
    }
  }


  function getPublicBase() {
    return String(config.publicBase || '').replace(/\/+$/, '');
  }

  function resolvePortalEndpoint(configKey, fallbackPath) {
    const explicit = String(config[configKey] || '').trim();
    if (explicit) return explicit;
    const base = getPublicBase();
    return base ? base + fallbackPath : fallbackPath;
  }

  function appendQuery(url, key, value) {
    const separator = String(url).indexOf('?') === -1 ? '?' : '&';
    return String(url) + separator + encodeURIComponent(key) + '=' + encodeURIComponent(value);
  }

  function isHttpsEndpoint(url) {
    return /^https:\/\//i.test(String(url || ''));
  }

  function storeForcedChangeSession(username, currentPassword) {
    const safeUsername = sanitizeRememberedUsername(username);
    const safeCurrentPassword = normalizePassword(currentPassword);
    if (!safeUsername || !safeCurrentPassword) return false;
    try {
      window.sessionStorage.setItem(FORCED_CHANGE_SESSION_KEY, JSON.stringify({
        username: safeUsername,
        current_password: safeCurrentPassword,
        created_at: Date.now(),
        expires_at: Date.now() + FORCED_CHANGE_SESSION_TTL_MS
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function isSessionStorageBlocked() {
    try {
      const testKey = '__storage_test__';
      window.sessionStorage.setItem(testKey, '1');
      window.sessionStorage.removeItem(testKey);
      return false;
    } catch (_) {
      return true;
    }
  }

  function redirectToForcedPasswordChange(username, currentPassword) {
    if (isSessionStorageBlocked()) {
      showNotice(tr('login.error.sessionStorageBlocked'), 'danger');
      return;
    }
    if (!storeForcedChangeSession(username, currentPassword)) {
      showNotice(tr('login.error.sessionStorage'), 'danger');
      return;
    }
    const target = 'change-password.html?force=1&user=' + encodeURIComponent(username);
    window.location.assign(target);
  }

  function updateRememberClearButton() {
    const clearButton = $('#clearRememberedUsername');
    if (clearButton) clearButton.hidden = !getStoredUsername();
  }

  function persistRememberedUsername(username) {
    const checkbox = $('#rememberUsername');
    if (!checkbox) return;
    const safeUsername = sanitizeRememberedUsername(username);
    if (checkbox.checked && safeUsername) {
      setStoredUsername(safeUsername);
    } else if (!checkbox.checked) {
      setStoredUsername('');
    }
    updateRememberClearButton();
  }

  function initRememberUsername() {
    const usernameInput = $('#username');
    const passwordInput = $('#password');
    const checkbox = $('#rememberUsername');
    const clearButton = $('#clearRememberedUsername');
    if (!usernameInput || !checkbox) return;

    const savedUsername = getStoredUsername();
    if (savedUsername && !usernameInput.value) {
      usernameInput.value = savedUsername;
      checkbox.checked = true;
      if (passwordInput) passwordInput.focus();
    }

    if (clearButton) {
      clearButton.addEventListener('click', function () {
        setStoredUsername('');
        checkbox.checked = false;
        usernameInput.value = '';
        updateRememberClearButton();
        usernameInput.focus();
        showNotice(tr('login.notice.rememberCleared'), 'success');
      });
    }

    checkbox.addEventListener('change', function () {
      if (!checkbox.checked) {
        setStoredUsername('');
        updateRememberClearButton();
      }
    });

    updateRememberClearButton();
  }

  function setDestinationFields() {
    const decodedDst = decodeRouterValue(ctx.dst);
    const dst = decodedDst && /^https?:\/\//i.test(decodedDst) ? decodedDst : '';
    const loginDst = $('#dstField');
    const chapDst = $('#chapDstField');
    if (loginDst) loginDst.value = dst;
    if (chapDst) chapDst.value = dst;
  }

  function submitCredentials(username, password) {
    setDestinationFields();
    const loginForm = $('#loginForm');
    const chapForm = $('#chapForm');

    // [2026-06-09] / FIX CHAP JS READ / Read CHAP credentials from window.MT_CHAP object to prevent DOM truncation / CNIAP-RADIUS-CHAP-01
    const mtChap = window.MT_CHAP || {};
    const chapId = mtChap.id || '';
    const chapChallenge = mtChap.challenge || '';

    if (typeof window.hexMD5 === 'function' && chapForm && isRouterValue(chapId) && isRouterValue(chapChallenge)) {
      chapForm.elements.username.value = username;
      chapForm.elements.password.value = window.hexMD5(chapId + password + chapChallenge);
      chapForm.submit();
      return;
    }

    if (!loginForm) return;
    loginForm.elements.username.value = username;
    loginForm.elements.password.value = password;
    loginForm.submit();
  }

  function validateLogin(username, password) {
    let ok = true;
    setFieldError('username', '');
    setFieldError('password', '');

    if (!username) {
      setFieldError('username', tr('login.error.usernameRequired'));
      ok = false;
    } else if (username.indexOf('@') !== -1) {
      setFieldError('username', tr('login.error.noEmailAllowed'));
      ok = false;
    } else if (username.length > 64) {
      setFieldError('username', tr('login.error.usernameTooLong'));
      ok = false;
    }

    if (!password) {
      setFieldError('password', tr('login.error.passwordRequired'));
      ok = false;
    } else if (password.length > 128) {
      setFieldError('password', tr('login.error.passwordTooLong'));
      ok = false;
    }
    return ok;
  }

  function isInitialPassword(username, password) {
    const u = String(username || '').trim();
    const p = String(password || '');
    // Final rule: only the exact initial-password pattern triggers /user/check.
    // Any other password is handed directly to MikroTik/RADIUS.
    return Boolean(u && p) && u === p;
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = window.setTimeout(function () { controller.abort(); }, timeoutMs);
    try {
      return await fetch(url, Object.assign({}, options, { signal: controller.signal, credentials: 'omit', cache: 'no-store' }));
    } finally {
      window.clearTimeout(timer);
    }
  }

  function getPayloadData(payload) {
    return payload && payload.data ? payload.data : (payload || {});
  }

  // [DATE: 2026-06-06] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Added mapRouterError function.
  // REASON  : Maps raw RouterOS or translated errors to specific user-friendly translation keys.
  // IMPACT  : Displays descriptive error notifications on hotspot login failure.
  // REF     : none
  function mapRouterError(rawError) {
    if (!rawError) return null;
    const err = String(rawError).toLowerCase();

    if (err.includes('session-limit') || err.includes('session limit') || err.includes('sesi aktif tercapai') || err.includes('sesi aktif')) {
      return 'user-session-limit';
    }
    if (err.includes('uptime-limit') || err.includes('uptime limit') || err.includes('waktu penggunaan tercapai')) {
      return 'uptime-limit';
    }
    if (err.includes('traffic-limit') || err.includes('traffic limit') || err.includes('kuota data tercapai')) {
      return 'traffic-limit';
    }
    if (err.includes('invalid-username') || err.includes('invalid username') || err.includes('username atau password tidak valid') || err.includes('username atau password salah') || err.includes('password tidak valid')) {
      return 'invalid-username';
    }
    if (err.includes('radius-timeout') || err.includes('radius timeout') || err.includes('tidak merespons') || err.includes('not responding')) {
      return 'radius-timeout';
    }
    if (err.includes('invalid-mac') || err.includes('cannot login from this mac') || err.includes('tidak diizinkan menggunakan akun tersebut')) {
      return 'invalid-mac';
    }
    if (err.includes('wrong-mac-username') || err.includes('not allowed to log in from this mac') || err.includes('tidak diizinkan login dari perangkat ini')) {
      return 'wrong-mac-username';
    }
    if (err.includes('ippool-empty') || err.includes('ip pool') || err.includes('alamat ip sementara tidak tersedia')) {
      return 'ippool-empty';
    }
    if (err.includes('license-session-limit') || err.includes('no more sessions') || err.includes('kapasitas layanan sedang penuh')) {
      return 'license-session-limit';
    }
    if (err.includes('shutting-down') || err.includes('shutting down') || err.includes('sedang dalam pemeliharaan')) {
      return 'shutting-down';
    }
    if (err.includes('chap-missing') || err.includes('web chap') || err.includes('javascript') || err.includes('respons autentikasi')) {
      return 'chap-missing';
    }
    if (err.includes('auth-in-progress') || err.includes('auth in progress') || err.includes('sedang diproses')) {
      return 'auth-in-progress';
    }
    if (err.includes('radius-reply') || err.includes('pergantian password') || err.includes('ganti password')) {
      return 'radius-reply';
    }
    if (err.includes('config-error') || err.includes('configuration error') || err.includes('konfigurasi layanan belum sesuai')) {
      return 'config-error';
    }
    if (err.includes('not-logged-in') || err.includes('not logged in') || err.includes('belum login')) {
      return 'not-logged-in';
    }
    if (err.includes('internal-error') || err.includes('internal error') || err.includes('kesalahan internal')) {
      return 'internal-error';
    }

    return null;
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

  function pickMessage(payload, fallback, response = null) {
    if (response && Number(response.status) >= 500) {
      return fallback || tr('login.error.checkFailed');
    }
    // [2026-06-03] randyhartonosetiawan23@mhs.politala.ac.id
    // CHANGE  : Parse FastAPI validation details in pickMessage.
    // REASON  : Handle 422 HTTP responses containing structured Pydantic errors.
    // IMPACT  : Displays user-friendly error messages on validation failure instead of generic "Validation Error".
    if (payload && payload.meta && Array.isArray(payload.meta.details)) {
      const msgs = payload.meta.details.map(d => {
        if (d.type === 'string_too_short' && d.loc && d.loc.includes('new_password')) {
          return tr('login.error.newPasswordTooShort', 'Password baru minimal harus 8 karakter.');
        }
        if (d.msg && d.msg.includes('same as username')) {
          return tr('login.error.newPasswordSameAsUsername', 'Password baru tidak boleh sama dengan username.');
        }
        return d.msg;
      });
      return msgs.join(', ').slice(0, 180);
    }
    const data = getPayloadData(payload);
    const rawMsg = String(
      (data && (data.message || data.detail || data.error)) ||
      (payload && (payload.message || payload.detail || payload.error)) ||
      fallback ||
      ''
    );
    if (isTechnicalError(rawMsg)) {
      return fallback || tr('login.error.checkFailed');
    }
    return rawMsg.slice(0, 180);
  }

  function normalizeApiBoolean(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0 || value == null) return false;
    const text = String(value).trim().toLowerCase();
    return text === 'true' || text === '1' || text === 'yes' || text === 'required' || text === 'must_change_password' || text === 'change_required';
  }

  function findFlagDeep(source, names, depth) {
    if (!source || typeof source !== 'object' || depth > 4) return undefined;
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(source, name)) return source[name];
    }
    for (const key of Object.keys(source)) {
      const value = source[key];
      if (value && typeof value === 'object') {
        const found = findFlagDeep(value, names, depth + 1);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  }

  function isPasswordChangeRequired(payload) {
    const flag = findFlagDeep(payload, [
      'must_change_password',
      'force_change',
      'change_required',
      'initial_password',
      'required'
    ], 0);
    if (normalizeApiBoolean(flag)) return true;

    const status = String(findFlagDeep(payload, ['status'], 0) || '').toLowerCase();
    return status === 'must_change_password' || status === 'change_required';
  }

  function hasKnownUserCheckShape(payload) {
    if (!payload || typeof payload !== 'object') return false;
    if (payload.success === true || payload.status === 'success') return true;
    if (findFlagDeep(payload, ['must_change_password', 'force_change', 'change_required', 'initial_password', 'required'], 0) !== undefined) return true;
    if (payload.data && typeof payload.data === 'object') return true;
    return false;
  }

  function isExplicitCredentialReject(response, payload) {
    const status = response ? Number(response.status) : 0;
    if (status >= 500) return false;
    const code = String(findFlagDeep(payload, ['code', 'reason', 'status'], 0) || '').toLowerCase();
    const message = pickMessage(payload, '', response).toLowerCase();
    return status === 400 || status === 401 || status === 403 || status === 404 || status === 422 ||
      code === 'invalid_credentials' || code === 'invalid_password' || code === 'not_authenticated' || code === 'forbidden' || code === 'not_found' || code === 'user_not_found' ||
      /invalid credential|invalid password|wrong password|unauthorized|forbidden|not found|tidak valid|password salah|akun tidak ditemukan|user tidak ditemukan/.test(message);
  }

  async function checkPasswordChangeRequirement(username) {
    const endpoint = resolvePortalEndpoint('userCheckEndpoint', '/user/check');
    if (!isHttpsEndpoint(endpoint)) {
      return {
        ok: false,
        required: false,
        allowLogin: false,
        transient: false,
        message: tr('login.error.endpointCheckHttps')
      };
    }

    try {
      const response = await fetchWithTimeout(appendQuery(endpoint, 'username', username), {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }, Number(config.requestTimeoutMs) || 3500);

      const payload = await response.json().catch(function () { return {}; });
      if (!response.ok || payload.success === false || String(findFlagDeep(payload, ['status'], 0) || '').toLowerCase() === 'error') {
        const isExplicitReject = isExplicitCredentialReject(response, payload);
        return {
          ok: false,
          required: false,
          allowLogin: false,
          transient: !isExplicitReject,
          message: pickMessage(payload, isExplicitReject ? tr('login.error.userNotFound') : tr('login.error.checkFailed'), response)
        };
      }

      if (!hasKnownUserCheckShape(payload)) {
        return {
          ok: false,
          required: false,
          allowLogin: false,
          transient: false,
          message: tr('login.error.unknownCheckResponse')
        };
      }

      return {
        ok: true,
        required: isPasswordChangeRequired(payload),
        allowLogin: true,
        transient: false,
        message: pickMessage(payload, '', response)
      };
    } catch (error) {
      const isTimeout = error && error.name === 'AbortError';
      return {
        ok: false,
        required: false,
        allowLogin: false,
        transient: true,
        noResponse: !isTimeout,
        message: isTimeout
          ? tr('login.error.checkTimeout')
          : tr('login.error.checkNoResponse')
      };
    }
  }

  function scorePassword(value) {
    if (!value) return 0;
    let score = 1;
    if (value.length >= 8) score += 1;
    if (value.length >= 12) score += 1;
    if (/[A-Z]/.test(value) || /\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 1;
    if ((/[a-z]/.test(value) && /[A-Z]/.test(value)) || (/\d/.test(value) && /[^A-Za-z0-9]/.test(value))) score += 1;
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

  function updateRequiredChecklist() {
    const value = ($('#requiredNewPassword') && $('#requiredNewPassword').value) || '';
    const confirmValue = ($('#requiredConfirmPassword') && $('#requiredConfirmPassword').value) || '';
    const rules = passwordRules(value, confirmValue);
    Object.keys(rules).forEach(function (rule) {
      const item = $('[data-required-rule="' + rule + '"]');
      if (item) item.classList.toggle('passed', Boolean(rules[rule]));
    });
  }

  function strengthLabels() {
    return [
      tr('common.strength.empty'),
      tr('common.strength.basic'),
      tr('common.strength.fair'),
      tr('common.strength.good'),
      tr('common.strength.strong'),
      tr('common.strength.veryStrong')
    ];
  }

  function updateRequiredStrength() {
    const value = ($('#requiredNewPassword') && $('#requiredNewPassword').value) || '';
    const score = scorePassword(value);
    const bar = $('#requiredStrengthBar');
    const label = $('#requiredStrengthLabel');
    const advisor = $('#requiredPasswordAdvisor');
    if (bar) bar.style.width = String(score * 20) + '%';
    if (advisor) advisor.setAttribute('data-strength', String(score));
    const labels = strengthLabels();
    if (label) label.textContent = labels[score];
    updateRequiredChecklist();
  }

  function setLoginFieldsLocked(locked) {
    const form = $('#loginForm');
    if (form) form.classList.toggle('force-change-active', Boolean(locked));
    ['username', 'password'].forEach(function (id) {
      const input = $('#' + id);
      if (!input) return;
      input.readOnly = Boolean(locked);
      input.setAttribute('aria-readonly', locked ? 'true' : 'false');
    });
    const submitButton = $('#loginSubmitBtn');
    if (submitButton) submitButton.disabled = Boolean(locked);
    const mainToggle = $('#togglePassword');
    if (mainToggle) mainToggle.disabled = Boolean(locked);
  }

  function setRequiredLockedFields(username, currentPassword) {
    const requiredUsername = $('#requiredUsername');
    const requiredCurrentPassword = $('#requiredCurrentPassword');
    if (requiredUsername) requiredUsername.value = username || '';
    if (requiredCurrentPassword) requiredCurrentPassword.value = currentPassword || '';
  }

  function openRequiredChange(username, currentPassword, options) {
    const panel = $('#requiredChangePanel');
    forcedChangeState = { username: username, currentPassword: currentPassword, source: 'api' };
    setRequiredLockedFields(username, currentPassword);
    setLoginFieldsLocked(true);
    if (panel) panel.hidden = false;
    setFieldError('password', '');
    showNotice(tr('login.notice.forceReady'), 'warning');
    updateRequiredStrength();
    const newPassword = $('#requiredNewPassword');
    if (newPassword) newPassword.focus({ preventScroll: true });
  }

  function closeRequiredChange() {
    const panel = $('#requiredChangePanel');
    if (panel) panel.hidden = true;
    forcedChangeState = null;
    setLoginFieldsLocked(false);
    setRequiredLockedFields('', '');
    ['requiredNewPassword', 'requiredConfirmPassword'].forEach(function (id) {
      const input = $('#' + id);
      if (input) input.value = '';
      setFieldError(id, '');
    });
    updateRequiredStrength();
    hideNotice();
    const passwordInput = $('#password');
    if (passwordInput) passwordInput.focus();
  }

  function validateRequiredChange() {
    if (!forcedChangeState) return false;
    const nextInput = $('#requiredNewPassword');
    const confirmInput = $('#requiredConfirmPassword');
    const next = normalizeField(nextInput, normalizePassword);
    const confirm = normalizeField(confirmInput, normalizePassword);
    let ok = true;
    setFieldError('requiredNewPassword', '');
    setFieldError('requiredConfirmPassword', '');

    if (!next) {
      setFieldError('requiredNewPassword', tr('login.error.newPasswordRequired'));
      ok = false;
    } else if (next.length < 8) {
      // [2026-06-03] randyhartonosetiawan23@mhs.politala.ac.id
      // CHANGE  : Added client-side validation for minimum password length.
      // REASON  : Prevent sending invalid passwords to backend and hitting 422 validation errors.
      // IMPACT  : Displays a nice error message directly under the input field.
      setFieldError('requiredNewPassword', tr('login.error.newPasswordTooShort', 'Password baru minimal harus 8 karakter.'));
      ok = false;
    } else if (forcedChangeState.username && next.toLowerCase() === forcedChangeState.username.toLowerCase()) {
      // [2026-06-03] randyhartonosetiawan23@mhs.politala.ac.id
      // CHANGE  : Added client-side validation for password matching username.
      // REASON  : Prevent password changes that match the username.
      // IMPACT  : Displays a nice error message directly under the input field.
      setFieldError('requiredNewPassword', tr('login.error.newPasswordSameAsUsername', 'Password baru tidak boleh sama dengan username.'));
      ok = false;
    } else if (next.length > 128) {
      setFieldError('requiredNewPassword', tr('login.error.newPasswordTooLong'));
      ok = false;
    }
    if (!confirm) {
      setFieldError('requiredConfirmPassword', tr('login.error.confirmRequired'));
      ok = false;
    } else if (next !== confirm) {
      setFieldError('requiredConfirmPassword', tr('login.error.confirmMismatch'));
      ok = false;
    }
    return ok;
  }

  async function saveRequiredChange() {
    if (!validateRequiredChange()) return;
    const passwordChangeEndpoint = resolvePortalEndpoint('passwordChangeEndpoint', '/password/change');
    if (!isHttpsEndpoint(passwordChangeEndpoint)) {
      showNotice(tr('login.error.changeEndpointHttps'), 'danger');
      return;
    }

    const button = $('#saveRequiredChangeBtn');
    // [DATE: 2026-06-09] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Added .trim() on new password value before sending to backend.
    // REASON  : Prevent storing a password with accidental leading/trailing whitespace
    //           when user uses forced-change panel (initial login flow).
    // IMPACT  : saveRequiredChange - new_password sent to /password/change is always trimmed.
    // REF     : import_service.py already trims; this aligns the frontend flow.
    const next = normalizeField($('#requiredNewPassword'), normalizePassword);
    const state = Object.assign({}, forcedChangeState);
    setBusy(button, true, tr('login.busy.saving'));
    showNotice(tr('login.notice.savingPassword'), 'warning');

    try {
      const response = await fetchWithTimeout(passwordChangeEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          username: state.username,
          current_password: state.currentPassword,
          new_password: next
        })
      }, Number(config.passwordChangeTimeoutMs) || 7000);

      const payload = await response.json().catch(function () { return {}; });

      // [2026-06-02] randyhartonosetiawan23@mhs.politala.ac.id
      // CHANGE  : Fixed password change response validation.
      // REASON  : FastAPI wraps successful HTTP 200 responses in an envelope {"status": "success", "data": {...}}.
      //           A failed password change returns status="failed" inside payload.data, which portal.js bypassed,
      //           causing it to think the password change succeeded and submit the wrong password to MikroTik.
      // IMPACT  : portal.js - accurately blocks and displays errors when password change is rejected by backend.
      // REF     : app/api/public/schemas.py (PasswordChangeResponse)
      const data = getPayloadData(payload);
      const isFailed = !response.ok ||
        payload.success === false ||
        payload.status === 'error' ||
        payload.status === 'failed' ||
        data.status === 'failed' ||
        data.status === 'error' ||
        data.success === false;

      if (isFailed) {
        const msg = pickMessage(payload, tr('login.error.changeRejected'), response);
        throw new Error(msg);
      }

      persistRememberedUsername(state.username);
      forcedChangeState = null;
      showNotice(tr('login.notice.passwordChanged'), 'success');
      submitCredentials(state.username, next);
    } catch (error) {
      const message = error && error.name === 'AbortError'
        ? tr('login.error.changeTimeout')
        : (error && error.message ? error.message : tr('login.error.changeNoResponse'));
      showNotice(message, 'danger');
      setBusy(button, false, tr('login.required.save'));
    }
  }

  async function handleGuestLogin() {
    const guestButton = $('#guestLoginBtn');
    if (!config.enableGuestRegistration) {
      showNotice(tr('login.error.guestDisabled'), 'warning');
      return;
    }
    const guestEndpoint = resolvePortalEndpoint('guestEndpoint', '/guest/register-mac');
    if (!isHttpsEndpoint(guestEndpoint)) {
      showNotice(tr('login.error.guestEndpointHttps'), 'danger');
      return;
    }

    const mac = decodeRouterValue(ctx.mac);
    if (!mac) {
      showNotice(tr('login.error.macMissing'), 'danger');
      return;
    }

    setBusy(guestButton, true, tr('login.busy.processing'));
    showNotice(tr('login.notice.guestRegistering'), 'warning');

    try {
      const response = await fetchWithTimeout(guestEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          mac: mac,
          ip: decodeRouterValue(ctx.ip),
          nas_id: decodeRouterValue(ctx.identity)
        })
      }, Number(config.requestTimeoutMs) || 3500);

      const payload = await response.json().catch(function () { return {}; });
      const data = payload && payload.data ? payload.data : payload;
      if (!response.ok || !data || data.status !== 'success' || !data.username || !data.password) {
        const isServerErr = response && Number(response.status) >= 500;
        let msg = '';
        if (!isServerErr && data && data.message) {
          msg = String(data.message);
          if (isTechnicalError(msg)) msg = '';
        }
        if (!msg) msg = tr('login.error.guestFailed');
        throw new Error(msg.slice(0, 160));
      }

      showNotice(tr('login.notice.guestSuccess'), 'success');
      submitCredentials(String(data.username), String(data.password));
    } catch (error) {
      showNotice(error && error.message ? error.message : tr('login.error.guestNoResponse'), 'danger');
      setBusy(guestButton, false, tr('login.guest'));
    }
  }

  function bindLogin() {
    const form = $('#loginForm');
    const submitButton = $('#loginSubmitBtn');
    const usernameInput = $('#username');
    const passwordInput = $('#password');
    const routerError = $('#routerError');
    const capsLockHint = $('#passwordCapsLock');
    if (!form) return;

    function clearLoginFeedback(fieldId) {
      const hadRouterError = Boolean(routerError && !routerError.hidden);
      if (routerError) routerError.hidden = true;
      const notice = $('#clientNotice');
      if (notice && notice.classList.contains('alert-danger')) hideNotice();
      if (hadRouterError) {
        setFieldError('username', '');
        setFieldError('password', '');
      } else if (fieldId) {
        setFieldError(fieldId, '');
      }
    }

    if (usernameInput) {
      usernameInput.addEventListener('input', function () {
        normalizeField(usernameInput, normalizeUsername);
        clearLoginFeedback('username');
      });
      usernameInput.addEventListener('paste', function () {
        window.setTimeout(function () { normalizeField(usernameInput, normalizeUsername); }, 0);
      });
    }

    if (passwordInput) {
      passwordInput.addEventListener('input', function () { clearLoginFeedback('password'); });
      passwordInput.addEventListener('blur', function () { normalizeField(passwordInput, normalizePassword); });
      passwordInput.addEventListener('paste', function () {
        window.setTimeout(function () { normalizeField(passwordInput, normalizePassword); }, 0);
      });
      const updateCapsLock = function (event) {
        if (!capsLockHint || typeof event.getModifierState !== 'function') return;
        capsLockHint.hidden = !event.getModifierState('CapsLock');
      };
      passwordInput.addEventListener('keydown', updateCapsLock);
      passwordInput.addEventListener('keyup', updateCapsLock);
      passwordInput.addEventListener('blur', function () {
        if (capsLockHint) capsLockHint.hidden = true;
      });
    }

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      hideNotice();
      if (routerError) routerError.hidden = true;
      // Apply a final normalization immediately before validation and submission.
      // Username: remove every whitespace/invisible character.
      // Password: remove control/invisible characters and surrounding whitespace only.
      const username = normalizeField(form.elements.username, normalizeUsername);
      const password = normalizeField(form.elements.password, normalizePassword);
      if (!validateLogin(username, password)) {
        const firstInvalid = !username ? usernameInput : passwordInput;
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      persistRememberedUsername(username);

      // Final rule:
      // - username !== password: do not call API; submit directly to MikroTik/RADIUS.
      // - username === password: call /user/check and block login if the check fails.
      if (config.enableForcedPasswordChange && isInitialPassword(username, password)) {
        setBusy(submitButton, true, tr('login.busy.checkingAccount'));
        const check = await checkPasswordChangeRequirement(username);

        if (check.ok && check.required) {
          setBusy(submitButton, false, tr('login.submit'));
          showNotice(tr('login.notice.redirectChange'), 'warning');
          redirectToForcedPasswordChange(username, password);
          return;
        }

        if (!check.ok) {
          setBusy(submitButton, false, tr('login.submit'));

          // Jika layanan verifikasi akun tidak tersedia atau timeout, jangan tampilkan
          // pesan status tambahan. Teruskan autentikasi ke MikroTik/RADIUS agar
          // pengguna hanya menerima satu hasil login yang relevan.
          if (check.noResponse || check.transient) {
            hideNotice();
            setBusy(submitButton, true, tr('login.busy.connecting'));
            submitCredentials(username, password);
            return;
          }

          // Penolakan eksplisit tetap ditampilkan karena berasal dari hasil verifikasi akun.
          showNotice(check.message || tr('login.error.initialBlocked'), 'danger');
          return;
        }

        // API sudah menjawab valid dan tidak mewajibkan ganti password. Login normal boleh dilanjutkan.
      }

      setBusy(submitButton, true, tr('login.busy.connecting'));
      submitCredentials(username, password);
    });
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
    $$('[data-toggle-password]').forEach(function (button) {
      const visible = button.classList.contains('is-visible');
      const labelText = visible ? tr('common.hidePassword') : tr('common.showPassword');
      const label = button.querySelector('.sr-only');
      if (label) label.textContent = labelText;
      button.setAttribute('aria-label', labelText);
      button.setAttribute('title', labelText);
    });
  }

  function bindPasswordToggles() {
    const mainToggle = $('#togglePassword');
    if (mainToggle) mainToggle.setAttribute('data-toggle-password', 'password');
    $$('[data-toggle-password]').forEach(function (button) {
      button.addEventListener('click', function () { togglePasswordField(button); });
    });
    syncPasswordToggleLabels();
  }

  function bindModal() {
    $$('[data-modal-open]').forEach(function (trigger) {
      trigger.addEventListener('click', function () {
        const modal = $('#' + trigger.getAttribute('data-modal-open'));
        if (modal) {
          modal.classList.add('open');
          const closeButton = $('.modal-close', modal);
          if (closeButton) closeButton.focus();
        }
      });
    });
    $$('[data-modal-close]').forEach(function (trigger) {
      trigger.addEventListener('click', function () {
        const modal = trigger.closest('.modal-backdrop');
        if (modal) modal.classList.remove('open');
      });
    });
    $$('.modal-backdrop').forEach(function (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) modal.classList.remove('open');
      });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        $$('.modal-backdrop.open').forEach(function (modal) { modal.classList.remove('open'); });
      }
    });
  }

  function bindGuest() {
    const guestButton = $('#guestLoginBtn');
    if (guestButton) guestButton.addEventListener('click', handleGuestLogin);
  }

  function bindRequiredChange() {
    const newPassword = $('#requiredNewPassword');
    const confirmPassword = $('#requiredConfirmPassword');
    const saveButton = $('#saveRequiredChangeBtn');
    const cancelButton = $('#cancelRequiredChangeBtn');
    if (newPassword) {
      newPassword.addEventListener('input', updateRequiredStrength);
      newPassword.addEventListener('blur', function () {
        normalizeField(newPassword, normalizePassword);
        updateRequiredStrength();
      });
      newPassword.addEventListener('paste', function () {
        window.setTimeout(function () {
          normalizeField(newPassword, normalizePassword);
          updateRequiredStrength();
        }, 0);
      });
    }
    if (confirmPassword) {
      confirmPassword.addEventListener('input', function () { setFieldError('requiredConfirmPassword', ''); });
      confirmPassword.addEventListener('blur', function () { normalizeField(confirmPassword, normalizePassword); });
      confirmPassword.addEventListener('paste', function () {
        window.setTimeout(function () { normalizeField(confirmPassword, normalizePassword); }, 0);
      });
    }
    if (saveButton) saveButton.addEventListener('click', saveRequiredChange);
    if (cancelButton) cancelButton.addEventListener('click', closeRequiredChange);
    updateRequiredStrength();
  }

  // [DATE: 2026-06-06] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Hide .stat card element if the RouterOS variable is empty or not applicable.
  // REASON  : Prevent showing empty dashboard slots (e.g. sisa waktu/kuota when unlimited).
  // IMPACT  : Clean, modern, dynamic grid that only shows active parameters.
  // REF     : none
  function initDataValues() {
    $$('[data-mt-value]').forEach(function (el) {
      const decoded = decodeRouterValue(el.getAttribute('data-mt-value'));
      setText(el, decoded);
      const parent = el.closest('.stat');
      if (parent) {
        parent.style.display = decoded ? '' : 'none';
      }
    });

    const routerError = $('#routerError');
    if (routerError) {
      const rawError = routerError.getAttribute('data-router-error');
      const hasError = isRouterValue(rawError);
      routerError.hidden = !hasError;

      // [DATE: 2026-06-06] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Dynamically translate and show descriptive error message instead of generic fallback.
      // REASON  : Better UX/UI to tell users exactly why their login failed (e.g. limit reached vs wrong credentials).
      // IMPACT  : Displays precise messages using mapped router error translation keys.
      // REF     : none
      if (hasError) {
        const decoded = decodeRouterValue(rawError);
        const key = mapRouterError(decoded);
        const titleEl = $('#routerErrorTitle');
        const messageEl = $('#routerErrorMessage');

        if (titleEl && messageEl) {
          const titleKey = key === 'invalid-username'
            ? 'login.routerError.title.invalid-username'
            : 'login.routerError.title';
          titleEl.setAttribute('data-i18n', titleKey);
          if (key) {
            messageEl.setAttribute('data-i18n', 'login.routerError.message.' + key);
          } else {
            // Do not expose raw RouterOS/RADIUS text. Unknown messages may contain
            // technical details that are confusing to users and unsafe to display.
            messageEl.setAttribute('data-i18n', 'login.routerError.message');
          }
          if (window.HotspotI18n && typeof window.HotspotI18n.apply === 'function') {
            window.HotspotI18n.apply();
          }

          if (key === 'invalid-username') {
            const usernameInput = $('#username');
            const passwordInput = $('#password');
            if (usernameInput) {
              usernameInput.setAttribute('aria-invalid', 'true');
              const usernameWrap = usernameInput.closest('.field');
              if (usernameWrap) usernameWrap.classList.add('has-error');
            }
            if (passwordInput) {
              passwordInput.value = '';
              passwordInput.setAttribute('aria-invalid', 'true');
              const passwordWrap = passwordInput.closest('.field');
              if (passwordWrap) passwordWrap.classList.add('has-error');
            }
          }
        }
      }
    }

    setDestinationFields();
  }

  // 2026-06-03 / Auto login after password change / Process auto-login payload stored in sessionStorage from change password page / Unified UX / none
  function checkAutoLogin() {
    const AUTO_LOGIN_KEY = 'hotspot.autoLogin.v1';
    try {
      const raw = window.sessionStorage.getItem(AUTO_LOGIN_KEY);
      if (!raw) return;
      window.sessionStorage.removeItem(AUTO_LOGIN_KEY);

      const data = JSON.parse(raw);
      const username = String(data.username || '').trim();
      // [DATE: 2026-06-09] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Added .trim() on auto-login password from sessionStorage.
      // REASON  : If change-password.js stored a password without trimming, the stored value
      //           could carry whitespace into the auto-login flow silently.
      // IMPACT  : checkAutoLogin - auto-submit will always use a whitespace-free password.
      // REF     : Aligned with bindLogin trim fix (same session).
      const password = String(data.password || '').trim();
      const expiresAt = Number(data.expires_at || 0);

      if (!username || !password || expiresAt < Date.now()) {
        return;
      }

      const form = $('#loginForm');
      if (form) {
        form.elements.username.value = username;
        form.elements.password.value = password;
      }

      const submitButton = $('#loginSubmitBtn');
      setBusy(submitButton, true, tr('login.busy.connecting', 'Menghubungkan...'));
      showNotice(tr('login.notice.passwordChanged', 'Password berhasil diganti. Menghubungkan ulang...'), 'success');

      window.setTimeout(function () {
        submitCredentials(username, password);
      }, 1000);
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    initDataValues();
    initRememberUsername();
    bindLogin();
    bindPasswordToggles();
    bindModal();
    bindGuest();
    bindRequiredChange();
    checkAutoLogin();
    document.addEventListener('hotspot:languagechange', function () {
      updateRequiredStrength();
      syncPasswordToggleLabels();
    });
  });
}());
