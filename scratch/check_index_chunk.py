import subprocess

cmd = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
       "grep -o 'page-[a-zA-Z0-9_-]*\\.js' /usr/share/nginx/html/cniap/assets/index-C-wC-WVx.js | sort -u"]
result = subprocess.run(cmd, capture_output=True, text=True)
for line in result.stdout.strip().split("\n"):
    if line.strip():
        print(line)
