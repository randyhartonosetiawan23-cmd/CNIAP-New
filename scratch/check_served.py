import subprocess

result = subprocess.run([
    "curl", "-sSk", "--resolve", "acc.politala.ac.id:443:127.0.0.1",
    "https://acc.politala.ac.id/cniap/"
], capture_output=True, text=True)

for line in result.stdout.split("\n"):
    if "src=" in line:
        for part in line.split('"'):
            if "/cniap/assets/" in part:
                print(part)
