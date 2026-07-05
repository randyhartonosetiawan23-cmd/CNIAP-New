"""Fix the Row tuple extraction bug in nas_outage_tasks.py."""

from pathlib import Path

BASE = Path("/home/ict-sysadmin/cniap-project/backend")

# Fix get_monitored_nas_ids in nas_outage_tasks.py
tasks_path = BASE / "app/tasks/nas_outage_tasks.py"
content = tasks_path.read_text()

old_func = '''async def get_monitored_nas_ids(session: SQLModelAsyncSession) -> list[int]:
    """Get IDs of all monitored NAS devices with device_status entries."""
    result = await session.exec(
        select(DeviceStatus.nas_id).where(DeviceStatus.nas_id.isnot(None)).distinct()
    )
    # .exec() returns Row objects; extract the scalar nas_id value
    return [
        row.nas_id if hasattr(row, "nas_id") else int(row)
        for row in result.all()
        if row is not None
    ]'''

new_func = '''async def get_monitored_nas_ids(session: SQLModelAsyncSession) -> list[int]:
    """Get IDs of all monitored NAS devices with device_status entries."""
    result = await session.exec(
        select(DeviceStatus.nas_id).where(DeviceStatus.nas_id.isnot(None)).distinct()
    )
    # .exec().scalars().all() returns plain Python values, not Row tuples
    return [int(v) for v in result.scalars().all() if v is not None]'''

if old_func in content:
    content = content.replace(old_func, new_func)
    tasks_path.write_text(content)
    print("FIXED: get_monitored_nas_ids now uses .scalars().all()")
else:
    # Try finding the function with less context
    if "row.nas_id if hasattr" in content:
        content = content.replace(
            '        row.nas_id if hasattr(row, "nas_id") else int(row)\n        for row in result.all()\n        if row is not None',
            "    )\n    # .exec().scalars().all() returns plain Python values, not Row tuples\n    return [int(v) for v in result.scalars().all() if v is not None]",
        )
        tasks_path.write_text(content)
        print("FIXED (alt pattern): get_monitored_nas_ids now uses .scalars().all()")
    else:
        print("ERROR: Could not find the function to fix")
        print("Looking for patterns...")
        for i, line in enumerate(content.split("\n"), 1):
            if "nas_id" in line.lower() and "row" in line.lower():
                print(f"  Line {i}: {line.strip()}")
