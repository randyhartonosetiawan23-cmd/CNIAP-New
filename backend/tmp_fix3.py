import pathlib

p = pathlib.Path(
    "/home/ict-sysadmin/cniap-project/backend/app/tasks/nas_outage_tasks.py"
)
c = p.read_text()

old = """    # .exec() returns Row objects; extract the scalar nas_id value
    return [
        row.nas_id if hasattr(row, "nas_id") else int(row)
        for row in result.all()
        if row is not None
    ]"""

new = """    # .scalars().all() returns plain Python values, not Row tuples
    return [int(v) for v in result.scalars().all() if v is not None]"""

if old in c:
    c = c.replace(old, new)
    p.write_text(c)
    print("FIXED: nas_outage_tasks.py get_monitored_nas_ids")
else:
    print("ERROR: pattern not found")
    for i, line in enumerate(c.split("\n")):
        if "row.nas_id" in line or "result.all()" in line:
            print(f"  L{i + 1}: {repr(line)}")
