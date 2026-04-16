@echo off
:: ============================================================================
:: INJEKSI KONFIGURASI TAILSCALE CNIAP SMART CAMPUS
:: Tahun: 2026
:: ============================================================================
:: Script ini secara otomatis akan memaksa Tailscale di Windows
:: untuk selalu merujuk ke server kampus CNIAP (Headscale), 
:: dan BUKAN ke server publik Tailscale.com.
:: ============================================================================

echo Meminta hak akses Administrator...
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [ERROR] Harap jalankan script ini dengan "Run as Administrator"!
    pause
    exit /b 1
)

echo.
echo =======================================================
echo MEMASANG KONFIGURASI VPN SMART CAMPUS CNIAP
echo =======================================================
echo.

:: 1. Memaksa Registry Windows untuk Tailscale URL
echo [1/3] Menulis ke Windows Registry...
reg add "HKLM\Software\Tailscale IPN" /v UnattendedMode /t REG_SZ /d always /f >nul 2>&1
reg add "HKLM\Software\Tailscale IPN" /v LoginURL /t REG_SZ /d "https://acc.politala.ac.id:8443" /f >nul 2>&1
echo   - Registry berhasil diperbarui.

:: 2. Jika Tailscale sudah berjalan, restart service-nya agar registry terbaca
echo [2/3] Merestart layanan Tailscale (jika ada)...
net stop "Tailscale" >nul 2>&1
net start "Tailscale" >nul 2>&1
echo   - Layanan Tailscale di-refresh.

:: 3. Melakukan pembersihan state CLI
echo [3/3] Mengonfigurasi command line interface...
tailscale up --login-server https://acc.politala.ac.id:8443 --reset --unattended >nul 2>&1

echo.
echo =======================================================
echo [SUKSES] Laptop Anda sekarang terkunci ke server Kampus!
echo =======================================================
echo.
echo Silakan buka aplikasi Tailscale di tray icon bawah kanan,  
echo klik kanan, lalu pilih "Log in". 
echo.
echo Browser akan otomatis membuka halaman masuk sistem CNIAP.
echo Anda bisa login menggunakan akun Microsoft/Google kampus.
echo.
pause
