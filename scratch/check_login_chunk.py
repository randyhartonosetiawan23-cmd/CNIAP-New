import subprocess

cmd = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
       "ls /usr/share/nginx/html/cniap/assets/page-*.js"]
result = subprocess.run(cmd, capture_output=True, text=True)
count = len(result.stdout.strip().split("\n"))
print(f"Total page chunks: {count}")
# Check for login
for line in result.stdout.strip().split("\n"):
    if line.strip():
        cmd2 = ["docker", "exec", "cniap-v2-ui-frontend-vite", "sh", "-c",
                f"grep -l 'login/page' {line.strip()}"]
        r2 = subprocess.run(cmd2, capture_output=True, text=True)
        if r2.stdout.strip():
            print(f"Login chunk: {line.strip()}")
