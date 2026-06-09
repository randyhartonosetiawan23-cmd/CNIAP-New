import re
import sys

path = sys.argv[1]
with open(path, 'r') as f:
    content = f.read()

# Fix patterns like: .then((mod) => mod.MapContainer) -> .then((mod) => ({default: mod.MapContainer}))
# But NOT if already wrapped with {default: ...}
new_content = re.sub(r'\.then\(\(?(\w+)\)?\s*=>\s*\1\.(\w+(?:\.\w+)*)\)(?!\s*})', r'.then((\1) => ({default: \1.\2}))', content)

with open(path, 'w') as f:
    f.write(new_content)

print("Fixed:", path)
