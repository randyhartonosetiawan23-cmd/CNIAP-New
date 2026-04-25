import os
import re

for root, _dirs, files in os.walk("app/domains"):
    for file in files:
        if file.endswith(".py"):
            filepath = os.path.join(root, file)
            with open(filepath) as f:
                content = f.read()

            # Revert Optional["Class"] to Optional[Class]
            if 'Optional["' in content:
                content = re.sub(
                    r'Optional\["([A-Za-z0-9_]+)"\]',
                    r"\1 | None",
                    content,
                )
                with open(filepath, "w") as f:
                    f.write(content)
