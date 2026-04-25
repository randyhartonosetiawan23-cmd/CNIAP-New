import os
import re

for root, _dirs, files in os.walk("app/domains"):
    for file in files:
        if file.endswith(".py"):
            filepath = os.path.join(root, file)
            with open(filepath) as f:
                content = f.read()

            if "| None = Relationship" in content:
                # Add Optional to typing import if not there
                if "Optional" not in content:
                    content = content.replace(
                        "from typing import ",
                        "from typing import Optional, ",
                    )

                # Replace Union with Optional["Class"]
                content = re.sub(
                    r"([A-Za-z0-9_]+)\s*\|\s*None\s*=\s*Relationship",
                    r'Optional["\1"] = Relationship',
                    content,
                )

                with open(filepath, "w") as f:
                    f.write(content)
