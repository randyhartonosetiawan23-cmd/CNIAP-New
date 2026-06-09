import subprocess

cmd = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
       "grep -c 'login' /usr/share/nginx/html/cniap/assets/index-C-wC-WVx.js"]
result = subprocess.run(cmd, capture_output=True, text=True)
print(f"Login refs in index: {result.stdout.strip()}")

cmd2 = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
        "grep -o 'page-[a-zA-Z0-9_-]*\\.js' /usr/share/nginx/html/cniap/assets/index-C-wC-WVx.js | sort -u | wc -l"]
result2 = subprocess.run(cmd2, capture_output=True, text=True)
print(f"Unique page chunks: {result2.stdout.strip()}")
