$remoteport = 1812
$found_ip = python.exe -c "import socket; s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('8.8.8.8', 80)); print(s.getsockname()[0]); s.close()"
$connectport = 1812

Write-Host "WSL IP Address: $found_ip"
Write-Host "Forwarding UDP port $remoteport to $found_ip:$connectport"

# Hapus rule lama jika ada
Invoke-Expression "netsh interface portproxy delete v4tov4 listenport=$remoteport listenaddress=0.0.0.0"

# Tambahkan rule baru (NOTE: netsh portproxy aslinya TCP only, untuk UDP kita butuh tool lain atau pendekatan berbeda)
# KARENA netsh tidak support UDP, script ini menggunakan 'socat' di sisi Windows atau pendekatan wsl-bridge.
# Namun, solusi paling reliable tanpa install 3rd party di Windows adalah menggunakan script ini
# untuk memberi tahu user IP WSL agar mereka bisa update config di client testing mereka.

Write-Warning "Windows native port forwarding (netsh) DOES NOT SUPPORT UDP."
Write-Host "To test Radius from Windows, point your calling station to: $found_ip"
Write-Host "OR"
Write-Host "Run this command inside WSL to create a bridge if you really need to hit localhost on Windows:"
Write-Host "  sudo apt install socat"
Write-Host "  socat -v UDP4-LISTEN:1812,fork,bind=0.0.0.0 UDP4:127.0.0.1:1812"

Pause
