import subprocess, re

result = subprocess.run(
    ["curl", "-sSk", "--resolve", "acc.politala.ac.id:443:127.0.0.1",
     "https://acc.politala.ac.id/cniap/"],
    capture_output=True, text=True
)
html = result.stdout
scripts = re.findall(r'src="([^"]+)"', html)
for s in scripts:
    print(s)
