(function () {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const config = Object.assign({
    publicBase: 'https://acc.politala.ac.id/api/public/portal',
    passwordChangeEndpoint: '',
    requestTimeoutMs: 7000
  }, window.CHANGE_PASSWORD_CONFIG || {});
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
    setText(title, 'Buat Password Baru');
    setText(subtitle, 'Akun ini wajib mengganti password sebelum dapat digunakan kembali. Masukkan password baru saja.');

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

    setNotice('Silakan buat password baru.', 'warning');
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

  function passwordRules(value) {
    return {
      filled: Boolean(value),
      matched: true
    };
  }

  function updateChecklist() {
    const value = ($('#newPassword') && $('#newPassword').value) || '';
    const rules = passwordRules(value);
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
    const value = $('#newPassword').value || '';
    const score = scorePassword(value);
    const bar = $('#strengthBar');
    const label = $('#strengthLabel');
    if (bar) bar.style.width = String(score * 20) + '%';
    const labels = ['Belum diisi', 'Bisa digunakan', 'Bisa digunakan', 'Cukup', 'Kuat', 'Sangat kuat'];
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
      if (forcedChangeMode) setNotice('Sesi ganti password wajib tidak valid. Silakan kembali ke halaman login dan ulangi proses.', 'danger');
      else setError('username', 'Username wajib diisi.');
      ok = false;
    }
    if (!credentials.currentPassword) {
      if (forcedChangeMode) setNotice('Sesi ganti password wajib tidak valid. Silakan kembali ke halaman login dan ulangi proses.', 'danger');
      else setError('currentPassword', 'Password lama wajib diisi.');
      ok = false;
    }
    if (!next) {
      setError('newPassword', 'Password baru wajib diisi.');
      ok = false;
    } else if (next.length > 128) {
      setError('newPassword', 'Password baru terlalu panjang.');
      ok = false;
    }
    if (next !== confirm) { setError('confirmPassword', 'Konfirmasi password tidak cocok.'); ok = false; }
    return ok;
  }

  async function changePassword(event) {
    event.preventDefault();
    if (!validate()) return;
    const endpoint = resolveEndpoint('passwordChangeEndpoint', '/password/change');
    if (!isHttpsEndpoint(endpoint)) {
      setNotice('Endpoint ganti password harus menggunakan HTTPS.', 'danger');
      return;
    }

    const button = $('#submitChangeBtn');
    const label = $('.btn-label', button);
    button.disabled = true;
    button.classList.add('loading');
    setText(label, 'Mengirim perubahan...');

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
        const msg = data.message || data.detail || payload.message || payload.detail || 'Password belum dapat diganti. Periksa kembali data yang dimasukkan.';
        throw new Error(String(msg).slice(0, 180));
      }
      clearForcedChangeSession();
      const currentInput = $('#currentPassword');
      if (currentInput) currentInput.value = '';
      forcedChangeCredentials = null;
      $('#newPassword').value = '';
      $('#confirmPassword').value = '';
      updateStrength();
      const successActions = $('#successActions');
      if (successActions) successActions.hidden = false;
      setNotice('Password berhasil diganti. Gunakan password baru untuk login.', 'success');
    } catch (error) {
      const message = error && error.name === 'AbortError' ? 'Server perubahan password terlalu lama merespons. Periksa koneksi hotspot lalu coba lagi.' : (error && error.message ? error.message : 'Server perubahan password tidak merespons.');
      setNotice(message, 'danger');
    } finally {
      button.disabled = false;
      button.classList.remove('loading');
      setText(label, 'Simpan password baru');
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
    if (label) label.textContent = visible ? 'Tampilkan password' : 'Sembunyikan password';
    button.setAttribute('aria-label', visible ? 'Tampilkan password' : 'Sembunyikan password');
    button.setAttribute('title', visible ? 'Tampilkan password' : 'Sembunyikan password');
    if (hadFocus) {
      try {
        input.focus({ preventScroll: true });
        if (typeof start === 'number' && typeof end === 'number') input.setSelectionRange(start, end);
      } catch (_) {
        input.focus();
      }
    }
  }

  function bindToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach(function (button) {
      button.addEventListener('click', function () { togglePasswordField(button); });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    const params = new URLSearchParams(window.location.search);
    const user = params.get('user');
    const isForced = params.get('force') === '1';
    if (!isForced && user && /^[A-Za-z0-9_.@-]{1,80}$/.test(user)) $('#username').value = user;

    if (isForced) {
      const state = readForcedChangeSession(user || '');
      if (!state) {
        setNotice('Sesi ganti password wajib tidak ditemukan atau sudah kedaluwarsa. Silakan kembali ke halaman login dan ulangi proses.', 'danger');
        const form = $('#changePasswordForm');
        if (form) form.hidden = true;
        const successActions = $('#successActions');
        if (successActions) successActions.hidden = false;
      } else {
        setForcedChangeMode(state);
      }
    }

    ['username', 'currentPassword', 'newPassword'].forEach(function (id) {
      const input = $('#' + id);
      if (input) input.addEventListener('input', updateStrength);
    });
    updateStrength();
    $('#changePasswordForm').addEventListener('submit', changePassword);
    bindToggles();
    const firstInput = forcedChangeMode ? $('#newPassword') : ($('#username') || $('#newPassword'));
    if (firstInput) firstInput.focus({ preventScroll: true });
  });
}());
