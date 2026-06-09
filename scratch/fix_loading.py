import re
import sys

path = sys.argv[1]
with open(path, 'r') as f:
    content = f.read()

# Remove LoadingPlaceholder definition block (includes comment before it)
content = re.sub(
    r'// \[DIAGNOSTIC\].*?\nconst LoadingPlaceholder = .*?\);\n',
    '',
    content,
    flags=re.DOTALL
)

# Remove all `, { loading: LoadingPlaceholder }` references from dynamic() calls
content = re.sub(r',\s*\{\s*loading:\s*LoadingPlaceholder\s*\}', '', content)

with open(path, 'w') as f:
    f.write(content)

print("Cleaned:", path)
