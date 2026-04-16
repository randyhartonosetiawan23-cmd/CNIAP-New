import os
import re

base_dir = "/home/ict-sysadmin/cniap-project/backend/app/domains"
for root, dirs, files in os.walk(base_dir):
    for filename in files:
        if not filename.endswith(".py"): continue
        filepath = os.path.join(root, filename)
        with open(filepath, "r") as fd:
            content = fd.read()
            
        # Optional[Class] = Relationship -> "Class | None" = Relationship
        if "Optional[" in content and "Relationship" in content:
            content = re.sub(r'Optional\[(\w+)\]\s*=\s*Relationship', r'"\1 | None" = Relationship', content)
            
        # In case we missed some plain Class | None = Relationship
        content = re.sub(r'(\w+)\s*\|\s*None\s*=\s*Relationship', r'"\1 | None" = Relationship', content)
        
        with open(filepath, "w") as fd:
            fd.write(content)

print("done")
