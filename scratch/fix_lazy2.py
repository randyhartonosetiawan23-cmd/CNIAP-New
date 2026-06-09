import re
import sys

path = sys.argv[1]
with open(path, 'r') as f:
    content = f.read()

new_content = re.sub(r'\.then\(m\s*=>\s*m\.([\w.]+)\)', r'.then(m => ({default: m.\1}))', content)

with open(path, 'w') as f:
    f.write(new_content)

print("Fixed:", path)
