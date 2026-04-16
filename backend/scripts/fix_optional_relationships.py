import os
import re

files = [
    "hotspot/models/hotspot_models.py",
    "academic/models/academic.py",
    "academic/models/profile.py",
    "ipam/models/ipam_models.py",
    "analytics/models/analytics_meta_model.py",
    "radius/models/radius_models.py",
    "billing/models/billing.py",
    "automation/models/automation_model.py",
    "topology/models/topology_model.py",
    "device/models/device_model.py" # adding a few common ones just in case
]

base_dir = "/home/ict-sysadmin/cniap-project/backend/app/domains"

for f in files:
    filepath = os.path.join(base_dir, f)
    if not os.path.exists(filepath):
        continue
        
    with open(filepath, "r") as fd:
        content = fd.read()
    
    # Add Optional to typing import if not there
    if "from typing import" in content and "Optional" not in content:
        content = re.sub(r"from typing import (.*)", r"from typing import Optional, \1", content, count=1)
    
    # Replace Class | None = Relationship( with Optional[Class] = Relationship(
    # Be careful not to replace string literals inside Quotes unless it matches perfectly
    content = re.sub(r'(\w+)\s*\|\s*None\s*=\s*Relationship', r'Optional[\1] = Relationship', content)
    content = re.sub(r'"(\w+)\s*\|\s*None"\s*=\s*Relationship', r'Optional["\1"] = Relationship', content)
    content = re.sub(r"'(\w+)\s*\|\s*None'\s*=\s*Relationship", r"Optional['\1'] = Relationship", content)
    
    with open(filepath, "w") as fd:
        fd.write(content)
        
print("Replacement script complete.")
