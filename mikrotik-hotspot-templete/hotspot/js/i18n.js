(function () {
  'use strict';

  const STORAGE_KEY = 'hotspot.lang.v1';
  const DEFAULT_LANG = 'id';

  const translations = {
    id: {
      'common.language': 'Bahasa',
      'common.close': 'Tutup',
      'common.status': 'Status',
      'common.notice.info': 'Informasi',
      'common.notice.success': 'Berhasil',
      'common.notice.error': 'Tidak dapat diproses',
      'common.showPassword': 'Tampilkan password',
      'common.hidePassword': 'Sembunyikan password',
      'common.strength.empty': 'Belum diisi',
      'common.strength.basic': 'Dasar',
      'common.strength.fair': 'Cukup',
      'common.strength.good': 'Baik',
      'common.strength.strong': 'Kuat',
      'common.strength.veryStrong': 'Sangat kuat',
      'common.passwordHint': 'Password bebas. Hindari memakai password yang sama dengan akun penting lain.',
      'common.advisorTitle': 'Indikator kekuatan',
      'common.rule.length': '8+ karakter',
      'common.rule.mixed': 'Huruf besar/kecil',
      'common.rule.number': 'Angka',
      'common.rule.symbol': 'Simbol',
      'common.rule.match': 'Konfirmasi cocok',
      'common.advisorNote': 'Saran saja—angka/simbol tidak wajib. Syarat simpan hanya password terisi dan konfirmasi cocok.',
      'common.username.label': 'Username',
      'common.username.placeholder': 'NIM / NIK / NIP / username',
      'common.password.label': 'Password',
      'common.password.placeholder': 'Password',
      'common.newPassword.label': 'Password baru',
      'common.newPassword.placeholder': 'Password baru',
      'common.confirmPassword.label': 'Konfirmasi password baru',
      'common.confirmPassword.placeholder': 'Ulangi password baru',
      'common.whatsappICT': 'WhatsApp ICT',

      'login.documentTitle': 'Login Hotspot Politala',
      'login.brandSubtitle': 'Portal akses internet kampus',
      'login.title': 'Login Hotspot',
      'login.subtitle': 'Gunakan akun kampus. Password tidak disimpan.',
      'login.capsLock': 'Caps Lock aktif. Periksa kembali penulisan password.',
      'login.routerError.title': 'Login gagal.',
      'login.routerError.title.invalid-username': 'Username atau password salah.',
      'login.routerError.message': 'Login belum dapat diproses. Silakan coba kembali atau hubungi ICT jika masalah berlanjut.',
      'login.required.title': 'Buat password baru',
      'login.required.subtitle': 'Masukkan password baru untuk melanjutkan login.',
      'login.required.save': 'Simpan & login',
      'login.required.cancel': 'Batal',
      'login.remember': 'Ingat username',
      'login.clearRemembered': 'Hapus',
      'login.forgot': 'Lupa password?',
      'login.submit': 'Masuk',
      'login.divider': 'atau',
      'login.guest': 'Akses Tamu',
      'login.guestNote': 'Akses tamu bersifat terbatas dan aktivitas tetap tercatat untuk keamanan jaringan.',
      'login.helperAria': 'Bantuan penggunaan portal',
      'login.guide.button': 'Panduan',
      'login.terms.button': 'Syarat Penggunaan',
      'login.agreement': 'Dengan masuk atau memakai akses tamu, pengguna menyetujui ketentuan penggunaan jaringan Politala.',
      'login.footer': '© 2026 ICT Politeknik Negeri Tanah Laut',
      'login.guide.title': 'Panduan Login',
      'login.guide.accountTitle': 'Akun resmi',
      'login.guide.accountBody': 'Gunakan NIM, NIK, NIP, atau username resmi institusi. Password tidak disimpan oleh halaman portal.',
      'login.guide.forceTitle': 'Password wajib diganti',
      'login.guide.forceBody': 'Jika sistem menandai akun wajib ganti password, portal akan mengalihkan pengguna ke halaman password baru. Username dan password lama tidak ditampilkan ulang.',
      'login.guide.guestTitle': 'Akses tamu',
      'login.guide.guestBody': 'Akses tamu digunakan hanya untuk kebutuhan sementara. Kecepatan, durasi sesi, dan hak akses dapat dibatasi sesuai kebijakan jaringan.',
      'login.guide.helpTitle': 'Butuh bantuan?',
      'login.guide.helpBody': 'Jika tidak bisa login atau lupa password, hubungi UPA TIK/ICT melalui WhatsApp dan sertakan identitas serta detail perangkat.',
      'login.guide.whatsapp': 'Hubungi WhatsApp ICT',
      'login.forgot.title': 'Lupa Password?',
      'login.forgot.body': 'Jika masih mengetahui password lama, gunakan halaman ganti password. Jika benar-benar lupa password, reset akun harus dibantu oleh UPA TIK/ICT.',
      'login.forgot.supportTitle': 'Sertakan informasi berikut saat menghubungi ICT:',
      'login.forgot.item.identity': 'NIM, NIK, NIP, atau username.',
      'login.forgot.item.name': 'Nama lengkap.',
      'login.forgot.item.device': 'Jenis perangkat dan sistem operasi.',
      'login.forgot.item.location': 'Lokasi di area kampus.',
      'login.forgot.item.screenshot': 'Screenshot pesan error jika ada.',
      'login.forgot.changePassword': 'Ganti password',
      'login.terms.title': 'Ketentuan Penggunaan Jaringan',
      'login.terms.scopeTitle': 'Lingkup layanan',
      'login.terms.scopeBody': 'Layanan hotspot disediakan untuk mendukung kegiatan akademik, administrasi, dan operasional kampus. Akses dapat dibatasi berdasarkan kebijakan jaringan dan ketersediaan layanan.',
      'login.terms.accountTitle': 'Penggunaan akun',
      'login.terms.accountBody': 'Akun bersifat personal dan hanya boleh digunakan oleh pemilik akun. Pengguna wajib menjaga kerahasiaan username dan password serta tidak membagikan akses kepada pihak lain.',
      'login.terms.securityTitle': 'Keamanan dan kepatuhan',
      'login.terms.securityBody': 'Pengguna dilarang melakukan akses ilegal, pemindaian tanpa izin, percobaan eksploitasi, penyebaran malware, phishing, pelanggaran hak cipta, penyalahgunaan bandwidth, atau aktivitas lain yang melanggar hukum dan kebijakan institusi.',
      'login.terms.loggingTitle': 'Pencatatan dan pemantauan',
      'login.terms.loggingBody': 'Data koneksi dan aktivitas jaringan dapat dicatat untuk kebutuhan keamanan, audit, pemeliharaan layanan, pemecahan masalah, dan penanganan insiden.',
      'login.terms.responsibilityTitle': 'Tanggung jawab pengguna',
      'login.terms.responsibilityBody': 'Pengguna bertanggung jawab menjaga keamanan perangkat, menggunakan jaringan secara wajar, serta melaporkan kendala atau indikasi penyalahgunaan kepada UPA TIK/ICT.',
      'login.terms.restrictionTitle': 'Pembatasan dan penindakan',
      'login.terms.restrictionBody': 'Institusi dapat membatasi bandwidth, durasi sesi, akses tamu, atau menonaktifkan akses sementara jika ditemukan pelanggaran, indikasi penyalahgunaan, atau risiko keamanan.',

      'login.error.sessionStorage': 'Browser tidak mengizinkan penyimpanan sesi sementara. Muat ulang halaman lalu coba lagi.',
      'login.error.sessionStorageBlocked': 'Browser memblokir sessionStorage (mode privasi ketat). Aktifkan penyimpanan atau keluar dari mode incognito, lalu coba lagi.',
      'login.notice.checkFailAllowed': 'Verifikasi akun timeout tetapi login dilanjutkan sesuai konfigurasi. Hubungi ICT jika masalah berlanjut.',
      'login.error.usernameRequired': 'Username wajib diisi.',
      'login.error.noEmailAllowed': 'Gunakan NIM/NIK/NIP/Username (jangan masukkan alamat email).',
      'login.error.usernameTooLong': 'Username terlalu panjang.',
      'login.error.passwordRequired': 'Password wajib diisi.',
      'login.error.passwordTooLong': 'Password terlalu panjang.',
      'login.error.endpointCheckHttps': 'Endpoint verifikasi akun belum valid atau belum memakai HTTPS.',
      'login.error.userNotFound': 'Akun tidak ditemukan atau tidak dapat diverifikasi.',
      'login.error.checkFailed': 'Verifikasi status akun gagal.',
      'login.error.unknownCheckResponse': 'Status akun belum dapat diverifikasi. Silakan coba kembali.',
      'login.error.checkTimeout': 'Verifikasi akun sementara tidak tersedia.',
      'login.error.checkNoResponse': 'Verifikasi akun sementara tidak tersedia.',
      'login.notice.rememberCleared': 'Username tersimpan sudah dihapus dari perangkat ini.',
      'login.notice.forceReady': 'Akun terverifikasi. Silakan buat password baru.',
      // [DATE: 2026-06-06] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Added custom router error message translation keys in Indonesian.
      // REASON  : Map raw MikroTik errors to descriptive, user-friendly labels.
      // IMPACT  : Displays precise error info to users in the login card.
      // REF     : none
      'login.routerError.message.internal-error': 'Terjadi kesalahan internal. Hubungi Tim ICT.',
      'login.routerError.message.config-error': 'Konfigurasi layanan belum sesuai. Hubungi Tim ICT.',
      'login.routerError.message.not-logged-in': 'Anda belum login. Silakan login terlebih dahulu.',
      'login.routerError.message.ippool-empty': 'Alamat IP sementara tidak tersedia (IP Pool penuh). Coba lagi nanti.',
      'login.routerError.message.shutting-down': 'Layanan hotspot sedang dalam pemeliharaan. Coba lagi nanti.',
      'login.routerError.message.user-session-limit': 'Batas sesi aktif tercapai. Silakan logout dari perangkat lain terlebih dahulu.',
      'login.routerError.message.license-session-limit': 'Kapasitas layanan sedang penuh. Coba lagi nanti.',
      'login.routerError.message.wrong-mac-username': 'Akun tidak diizinkan login dari perangkat ini.',
      'login.routerError.message.chap-missing': 'Browser tidak mengirimkan respons autentikasi. Aktifkan JavaScript lalu coba lagi.',
      'login.routerError.message.invalid-username': 'Periksa kembali username dan password, lalu coba masuk lagi.',
      'login.routerError.message.invalid-mac': 'Perangkat ini tidak diizinkan menggunakan akun tersebut.',
      'login.routerError.message.uptime-limit': 'Batas waktu penggunaan (uptime) telah tercapai.',
      'login.routerError.message.traffic-limit': 'Batas kuota data (traffic limit) telah tercapai.',
      'login.routerError.message.radius-timeout': 'Server autentikasi (RADIUS) tidak merespons. Hubungi ICT jika terus terjadi.',
      'login.routerError.message.auth-in-progress': 'Autentikasi sedang diproses. Tunggu sebentar lalu coba lagi.',
      'login.routerError.message.radius-reply': 'Autentikasi gagal diselesaikan. Hubungi Tim ICT.',
      // 2026-06-03 / Add new password validation translations / Prevent 422 error display confusion / Improved error UI / none
      'login.error.newPasswordRequired': 'Password baru wajib diisi.',
      'login.error.newPasswordTooLong': 'Password baru terlalu panjang.',
      'login.error.newPasswordTooShort': 'Password baru minimal harus 8 karakter.',
      'login.error.newPasswordSameAsUsername': 'Password baru tidak boleh sama dengan username.',
      'login.error.confirmRequired': 'Konfirmasi password wajib diisi.',
      'login.error.confirmMismatch': 'Konfirmasi password tidak cocok.',
      'login.error.changeEndpointHttps': 'Endpoint ganti password harus menggunakan HTTPS.',
      'login.error.changeRejected': 'Password belum dapat diganti. Periksa kembali data yang dimasukkan.',
      'login.notice.savingPassword': 'Menyimpan password baru. Jangan tutup halaman ini.',
      'login.notice.passwordChanged': 'Password berhasil diganti. Menghubungkan ulang...',
      'login.error.changeTimeout': 'Server perubahan password terlalu lama merespons. Periksa koneksi hotspot lalu coba lagi.',
      'login.error.changeNoResponse': 'Server perubahan password tidak merespons.',
      'login.error.guestDisabled': 'Akses tamu dinonaktifkan pada konfigurasi template.',
      'login.error.guestEndpointHttps': 'Endpoint tamu harus menggunakan HTTPS.',
      'login.error.macMissing': 'Router tidak mengirimkan alamat MAC klien. Hubungi administrator jaringan.',
      'login.notice.guestRegistering': 'Mendaftarkan perangkat sebagai tamu. Jangan tutup halaman ini.',
      'login.error.guestFailed': 'Akses tamu belum dapat dibuat. Coba lagi atau gunakan akun resmi.',
      'login.notice.guestSuccess': 'Akses tamu berhasil dibuat. Menghubungkan perangkat...',
      'login.error.guestNoResponse': 'Server akses tamu tidak merespons.',
      'login.busy.saving': 'Menyimpan...',
      'login.busy.processing': 'Memproses...',
      'login.busy.checkingAccount': 'Memeriksa akun...',
      'login.notice.checkingInitial': 'Memeriksa status akun awal.',
      'login.notice.redirectChange': 'Akun wajib mengganti password. Mengalihkan ke halaman password baru...',
      'login.error.initialBlocked': 'Status akun belum dapat diverifikasi. Silakan coba kembali.',
      'login.busy.connecting': 'Menghubungkan...',

      'change.documentTitle': 'Ganti Password Hotspot Politala',
      'change.brandSubtitle': 'Ganti password hotspot',
      'change.title.normal': 'Ganti Password',
      'change.subtitle.normal': 'Gunakan hanya jika masih mengetahui password lama.',
      'change.title.forced': 'Buat password baru',
      'change.subtitle.forced': 'Akun perlu membuat password baru sebelum login. Masukkan password baru, lalu simpan.',
      'change.currentPassword.label': 'Password lama',
      'change.currentPassword.placeholder': 'Password saat ini',
      'change.submit': 'Simpan password baru',
      'change.successLogin': 'Login sekarang',
      'change.backLogin': 'Kembali ke login',
      'change.helpNote': 'Gunakan WhatsApp jika lupa password atau akun tidak dapat diverifikasi.',
      'change.notice.createNew': 'Silakan buat password baru.',
      'change.error.invalidForcedSession': 'Sesi ganti password wajib tidak valid. Silakan kembali ke halaman login dan ulangi proses.',
      'change.error.missingForcedSession': 'Sesi ganti password wajib tidak ditemukan atau sudah kedaluwarsa. Silakan kembali ke halaman login dan ulangi proses.',
      'change.error.usernameRequired': 'Username wajib diisi.',
      'change.error.noEmailAllowed': 'Gunakan NIM/NIK/NIP/Username (jangan masukkan alamat email).',
      'change.error.currentRequired': 'Password lama wajib diisi.',
      // 2026-06-03 / Add new password validation translations / Prevent 422 error display confusion / Improved error UI / none
      'change.error.newRequired': 'Password baru wajib diisi.',
      'change.error.newTooLong': 'Password baru terlalu panjang.',
      'change.error.newTooShort': 'Password baru minimal harus 8 karakter.',
      'change.error.newSameAsUsername': 'Password baru tidak boleh sama dengan username.',
      'change.error.confirmMismatch': 'Konfirmasi password tidak cocok.',
      'change.error.endpointHttps': 'Endpoint ganti password harus menggunakan HTTPS.',
      'change.busy.sending': 'Mengirim perubahan...',
      'change.error.rejected': 'Password belum dapat diganti. Periksa kembali data yang dimasukkan.',
      'change.notice.success': 'Password berhasil diganti. Gunakan password baru untuk login.',
      'change.error.timeout': 'Server perubahan password terlalu lama merespons. Periksa koneksi hotspot lalu coba lagi.',
      'change.error.noResponse': 'Server perubahan password tidak merespons.'
    },
    en: {
      'common.language': 'Language',
      'common.close': 'Close',
      'common.status': 'Status',
      'common.notice.info': 'Information',
      'common.notice.success': 'Success',
      'common.notice.error': 'Unable to continue',
      'common.showPassword': 'Show password',
      'common.hidePassword': 'Hide password',
      'common.strength.empty': 'Empty',
      'common.strength.basic': 'Basic',
      'common.strength.fair': 'Fair',
      'common.strength.good': 'Good',
      'common.strength.strong': 'Strong',
      'common.strength.veryStrong': 'Very strong',
      'common.passwordHint': 'Any password is allowed. Avoid reusing passwords from important accounts.',
      'common.advisorTitle': 'Strength indicator',
      'common.rule.length': '8+ characters',
      'common.rule.mixed': 'Upper/lowercase',
      'common.rule.number': 'Number',
      'common.rule.symbol': 'Symbol',
      'common.rule.match': 'Confirmation matches',
      'common.advisorNote': 'Guidance only—numbers/symbols are not required. Saving only requires a filled password and matching confirmation.',
      'common.username.label': 'Username',
      'common.username.placeholder': 'Student / staff ID / username',
      'common.password.label': 'Password',
      'common.password.placeholder': 'Password',
      'common.newPassword.label': 'New password',
      'common.newPassword.placeholder': 'New password',
      'common.confirmPassword.label': 'Confirm new password',
      'common.confirmPassword.placeholder': 'Repeat new password',
      'common.whatsappICT': 'WhatsApp ICT',

      'login.documentTitle': 'Politala Hotspot Login',
      'login.brandSubtitle': 'Campus internet access portal',
      'login.title': 'Hotspot Login',
      'login.subtitle': 'Use your campus account. Passwords are not stored.',
      'login.capsLock': 'Caps Lock is on. Check the password capitalization.',
      'login.routerError.title': 'Login failed.',
      'login.routerError.title.invalid-username': 'Incorrect username or password.',
      'login.routerError.message': 'Login could not be processed. Try again or contact ICT if the issue continues.',
      'login.required.title': 'Create a new password',
      'login.required.subtitle': 'Enter a new password to continue logging in.',
      'login.required.save': 'Save & login',
      'login.required.cancel': 'Cancel',
      'login.remember': 'Remember username',
      'login.clearRemembered': 'Clear',
      'login.forgot': 'Forgot password?',
      'login.submit': 'Login',
      'login.divider': 'or',
      'login.guest': 'Guest Access',
      'login.guestNote': 'Guest access is limited and activity is still recorded for network security.',
      'login.helperAria': 'Portal help',
      'login.guide.button': 'Guide',
      'login.terms.button': 'Terms of Use',
      'login.agreement': 'By logging in or using guest access, users agree to Politala network terms of use.',
      'login.footer': '© 2026 ICT Politeknik Negeri Tanah Laut',
      'login.guide.title': 'Login Guide',
      'login.guide.accountTitle': 'Official account',
      'login.guide.accountBody': 'Use your official student ID, staff ID, employee ID, or institutional username. This portal page does not store passwords.',
      'login.guide.forceTitle': 'Required password change',
      'login.guide.forceBody': 'If the system marks an account as requiring a password change, the portal will redirect the user to the new-password page. The username and old password are not displayed again.',
      'login.guide.guestTitle': 'Guest access',
      'login.guide.guestBody': 'Guest access is intended for temporary use only. Speed, session duration, and access rights may be limited according to network policy.',
      'login.guide.helpTitle': 'Need help?',
      'login.guide.helpBody': 'If you cannot log in or forgot your password, contact UPA TIK/ICT through WhatsApp and include your identity and device details.',
      'login.guide.whatsapp': 'Contact WhatsApp ICT',
      'login.forgot.title': 'Forgot Password?',
      'login.forgot.body': 'If you still know your old password, use the change-password page. If you have completely forgotten it, account reset must be assisted by UPA TIK/ICT.',
      'login.forgot.supportTitle': 'Include the following information when contacting ICT:',
      'login.forgot.item.identity': 'Student ID, staff ID, employee ID, or username.',
      'login.forgot.item.name': 'Full name.',
      'login.forgot.item.device': 'Device type and operating system.',
      'login.forgot.item.location': 'Location on campus.',
      'login.forgot.item.screenshot': 'Screenshot of the error message, if available.',
      'login.forgot.changePassword': 'Change password',
      'login.terms.title': 'Network Terms of Use',
      'login.terms.scopeTitle': 'Service scope',
      'login.terms.scopeBody': 'The hotspot service is provided to support academic, administrative, and campus operational activities. Access may be limited based on network policy and service availability.',
      'login.terms.accountTitle': 'Account use',
      'login.terms.accountBody': 'Accounts are personal and may only be used by the account owner. Users must keep usernames and passwords confidential and must not share access with others.',
      'login.terms.securityTitle': 'Security and compliance',
      'login.terms.securityBody': 'Users must not perform illegal access, unauthorized scanning, exploitation attempts, malware distribution, phishing, copyright infringement, bandwidth abuse, or other activities that violate law and institutional policy.',
      'login.terms.loggingTitle': 'Logging and monitoring',
      'login.terms.loggingBody': 'Connection data and network activity may be recorded for security, audit, service maintenance, troubleshooting, and incident handling purposes.',
      'login.terms.responsibilityTitle': 'User responsibility',
      'login.terms.responsibilityBody': 'Users are responsible for securing their devices, using the network fairly, and reporting problems or suspected misuse to UPA TIK/ICT.',
      'login.terms.restrictionTitle': 'Restrictions and enforcement',
      'login.terms.restrictionBody': 'The institution may limit bandwidth, session duration, guest access, or temporarily disable access if violations, misuse indicators, or security risks are found.',

      'login.error.sessionStorage': 'The browser does not allow temporary session storage. Reload the page and try again.',
      'login.error.sessionStorageBlocked': 'Browser blocks sessionStorage (strict privacy mode). Enable storage or exit incognito mode, then try again.',
      'login.notice.checkFailAllowed': 'Account verification timeout but login continues per configuration. Contact ICT if the problem persists.',
      'login.error.usernameRequired': 'Username is required.',
      'login.error.noEmailAllowed': 'Use NIM/NIK/NIP/Username (do not enter email address).',
      'login.error.usernameTooLong': 'Username is too long.',
      'login.error.passwordRequired': 'Password is required.',
      'login.error.passwordTooLong': 'Password is too long.',
      'login.error.endpointCheckHttps': 'The account verification endpoint is invalid or not using HTTPS.',
      'login.error.userNotFound': 'The account was not found or could not be verified.',
      'login.error.checkFailed': 'Account status verification failed.',
      'login.error.unknownCheckResponse': 'The account verification response is not recognized. Initial-account login is blocked to prevent bypassing password change.',
      'login.error.checkTimeout': 'Account verification is temporarily unavailable.',
      'login.error.checkNoResponse': 'Account verification is temporarily unavailable.',
      'login.notice.rememberCleared': 'The saved username has been removed from this device.',
      'login.notice.forceReady': 'Account verified. Please create a new password.',
      // [DATE: 2026-06-06] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Added custom router error message translation keys in English.
      // REASON  : Map raw MikroTik errors to descriptive, user-friendly labels.
      // IMPACT  : Displays precise error info to users in the login card.
      // REF     : none
      'login.routerError.message.internal-error': 'An internal error occurred. Please contact the ICT team.',
      'login.routerError.message.config-error': 'Service configuration mismatch. Please contact the ICT team.',
      'login.routerError.message.not-logged-in': 'You are not logged in. Please log in first.',
      'login.routerError.message.ippool-empty': 'IP address is temporarily unavailable. Please try again later.',
      'login.routerError.message.shutting-down': 'Hotspot service is under maintenance. Please try again later.',
      'login.routerError.message.user-session-limit': 'Active session limit reached. Disconnect from other devices first.',
      'login.routerError.message.license-session-limit': 'Service capacity is full. Please try again later.',
      'login.routerError.message.wrong-mac-username': 'This account is not allowed to log in from this device.',
      'login.routerError.message.chap-missing': 'Browser did not send authentication response. Enable JavaScript and try again.',
      'login.routerError.message.invalid-username': 'Check the username and password, then try logging in again.',
      'login.routerError.message.invalid-mac': 'This device is not allowed to use this account.',
      'login.routerError.message.uptime-limit': 'Usage time limit (uptime) has been reached.',
      'login.routerError.message.traffic-limit': 'Data quota limit (traffic limit) has been reached.',
      'login.routerError.message.radius-timeout': 'Authentication server (RADIUS) did not respond. Contact ICT if this persists.',
      'login.routerError.message.auth-in-progress': 'Authentication in progress. Please wait and try again.',
      'login.routerError.message.radius-reply': 'Authentication could not be completed. Please contact the ICT team.',
      // 2026-06-03 / Add new password validation translations / Prevent 422 error display confusion / Improved error UI / none
      'login.error.newPasswordRequired': 'New password is required.',
      'login.error.newPasswordTooLong': 'New password is too long.',
      'login.error.newPasswordTooShort': 'New password must be at least 8 characters.',
      'login.error.newPasswordSameAsUsername': 'New password cannot be the same as username.',
      'login.error.confirmRequired': 'Password confirmation is required.',
      'login.error.confirmMismatch': 'Password confirmation does not match.',
      'login.error.changeEndpointHttps': 'The password-change endpoint must use HTTPS.',
      'login.error.changeRejected': 'Password could not be changed. Check the submitted information.',
      'login.notice.savingPassword': 'Saving the new password. Do not close this page.',
      'login.notice.passwordChanged': 'Password changed successfully. Reconnecting...',
      'login.error.changeTimeout': 'The password-change server took too long to respond. Check the hotspot connection and try again.',
      'login.error.changeNoResponse': 'The password-change server did not respond.',
      'login.error.guestDisabled': 'Guest access is disabled in the template configuration.',
      'login.error.guestEndpointHttps': 'The guest endpoint must use HTTPS.',
      'login.error.macMissing': 'The router did not send the client MAC address. Contact the network administrator.',
      'login.notice.guestRegistering': 'Registering this device as a guest. Do not close this page.',
      'login.error.guestFailed': 'Guest access could not be created. Try again or use an official account.',
      'login.notice.guestSuccess': 'Guest access created successfully. Connecting device...',
      'login.error.guestNoResponse': 'The guest access server did not respond.',
      'login.busy.saving': 'Saving...',
      'login.busy.processing': 'Processing...',
      'login.busy.checkingAccount': 'Checking account...',
      'login.notice.checkingInitial': 'Checking initial-account status.',
      'login.notice.redirectChange': 'This account must change its password. Redirecting to the new-password page...',
      'login.error.initialBlocked': 'Initial-account status could not be verified. Login is blocked to prevent bypassing password change.',
      'login.busy.connecting': 'Connecting...',

      'change.documentTitle': 'Politala Hotspot Password Change',
      'change.brandSubtitle': 'Change hotspot password',
      'change.title.normal': 'Change Password',
      'change.subtitle.normal': 'Use this only if you still know your old password.',
      'change.title.forced': 'Create a new password',
      'change.subtitle.forced': 'This account needs a new password before login. Enter a new password, then save it.',
      'change.currentPassword.label': 'Old password',
      'change.currentPassword.placeholder': 'Current password',
      'change.submit': 'Save new password',
      'change.successLogin': 'Login now',
      'change.backLogin': 'Back to login',
      'change.helpNote': 'Use WhatsApp if you forgot your password or the account cannot be verified.',
      'change.notice.createNew': 'Please create a new password.',
      'change.error.invalidForcedSession': 'The required password-change session is invalid. Return to the login page and repeat the process.',
      'change.error.missingForcedSession': 'The required password-change session was not found or has expired. Return to the login page and repeat the process.',
      'change.error.usernameRequired': 'Username is required.',
      'change.error.noEmailAllowed': 'Use NIM/NIK/NIP/Username (do not enter email address).',
      'change.error.currentRequired': 'Old password is required.',
      // 2026-06-03 / Add new password validation translations / Prevent 422 error display confusion / Improved error UI / none
      'change.error.newRequired': 'New password is required.',
      'change.error.newTooLong': 'New password is too long.',
      'change.error.newTooShort': 'New password must be at least 8 characters.',
      'change.error.newSameAsUsername': 'New password cannot be the same as username.',
      'change.error.confirmMismatch': 'Password confirmation does not match.',
      'change.error.endpointHttps': 'The password-change endpoint must use HTTPS.',
      'change.busy.sending': 'Sending changes...',
      'change.error.rejected': 'Password could not be changed. Check the submitted information.',
      'change.notice.success': 'Password changed successfully. Use the new password to log in.',
      'change.error.timeout': 'The password-change server took too long to respond. Check the hotspot connection and try again.',
      'change.error.noResponse': 'The password-change server did not respond.'
    }
  };

  function normalizeLang(value) {
    return String(value || '').toLowerCase() === 'en' ? 'en' : DEFAULT_LANG;
  }

  function getStoredLang() {
    try {
      return normalizeLang(window.localStorage.getItem(STORAGE_KEY));
    } catch (_) {
      return DEFAULT_LANG;
    }
  }

  let currentLang = getStoredLang();

  function setStoredLang(lang) {
    currentLang = normalizeLang(lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, currentLang);
    } catch (_) {}
  }

  function t(key, fallback) {
    const table = translations[currentLang] || translations[DEFAULT_LANG];
    const base = translations[DEFAULT_LANG] || {};
    return table[key] || base[key] || fallback || key;
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function apply(root) {
    const scope = root || document;
    document.documentElement.lang = currentLang;

    const titleKey = document.body && document.body.getAttribute('data-i18n-title');
    if (titleKey) document.title = t(titleKey, document.title);

    qsa('[data-i18n]', scope).forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'), el.textContent);
    });
    qsa('[data-i18n-placeholder]', scope).forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'), el.getAttribute('placeholder') || ''));
    });
    qsa('[data-i18n-title]', scope).forEach(function (el) {
      if (el === document.body) return;
      el.setAttribute('title', t(el.getAttribute('data-i18n-title'), el.getAttribute('title') || ''));
    });
    qsa('[data-i18n-aria-label]', scope).forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label'), el.getAttribute('aria-label') || ''));
    });

    qsa('[data-lang-select]', scope).forEach(function (button) {
      const active = normalizeLang(button.getAttribute('data-lang-select')) === currentLang;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setLanguage(lang) {
    const next = normalizeLang(lang);
    if (next === currentLang) {
      apply(document);
      return;
    }
    setStoredLang(next);
    apply(document);
    document.dispatchEvent(new CustomEvent('hotspot:languagechange', { detail: { lang: currentLang } }));
  }

  function bind(root) {
    qsa('[data-lang-select]', root || document).forEach(function (button) {
      button.addEventListener('click', function () {
        setLanguage(button.getAttribute('data-lang-select'));
      });
    });
  }

  function init() {
    bind(document);
    apply(document);
  }

  window.HotspotI18n = {
    t: t,
    apply: apply,
    init: init,
    setLanguage: setLanguage,
    getLanguage: function () { return currentLang; }
  };

  document.addEventListener('DOMContentLoaded', init);
}());
