import subprocess

cmd = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
       "grep -o 'page-[a-zA-Z0-9_-]*\\.js' /usr/share/nginx/html/cniap/assets/index-C-wC-WVx.js > /tmp/pages.txt && wc -l /tmp/pages.txt"]
subprocess.run(cmd, capture_output=True, text=True)

# Search for login in page chunk
cmd2 = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
        "grep -l 'login/page\\|LoginPage' /usr/share/nginx/html/cniap/assets/page-*.js 2>/dev/null"]
result2 = subprocess.run(cmd2, capture_output=True, text=True)
print("Login chunks:", result2.stdout.strip())
