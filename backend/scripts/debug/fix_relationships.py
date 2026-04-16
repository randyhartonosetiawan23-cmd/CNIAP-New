import re
import os

files_to_fix = [
    "app/domains/hotspot/models/hotspot_models.py",
    "app/domains/academic/models/academic.py",
    "app/domains/academic/models/profile.py",
    "app/domains/analytics/models/analytics_meta_model.py",
    "app/domains/radius/models/radius_models.py",
    "app/domains/billing/models/billing.py",
    "app/domains/automation/models/automation_model.py"
]

pattern = re.compile(r"(\s+[a-zA-Z0-9_]+:\s*)([a-zA-Z0-9_]+)\s*\|\s*None\s*=\s*Relationship\(")

for fp in files_to_fix:
    full_path = "/home/ict-sysadmin/cniap-project/backend/" + fp
    with open(full_path, "r") as f:
        content = f.read()

    # Add Optional to typing import if not present
    if "from typing import" in content and "Optional" not in content.split("from typing import")[1].split("\n")[0]:
        typing_line = re.search(r"from typing import.*", content).group(0)
        content = content.replace(typing_line, typing_line + ", Optional")
    elif "from typing import" not in content and "import typing" not in content:
        content = "from typing import Optional\n" + content

    # Replace | None = Relationship( with Optional[...] = Relationship(
    new_content = pattern.sub(r"\1Optional['\2'] = Relationship(", content)

    if content != new_content:
        with open(full_path, "w") as f:
            f.write(new_content)
        print(f"Fixed {fp}")
    else:
        print(f"No changes (or regex mismatch) in {fp}")
