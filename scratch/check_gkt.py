import asyncio
import os
from sqlalchemy import create_engine, text

DATABASE_URL = "postgresql://ict_sysadmin:ict_sysadmin@localhost:5432/cniap"
engine = create_engine(DATABASE_URL)

with engine.connect() as conn:
    result = conn.execute(text("SELECT id, nasname, shortname, snmp_version, community FROM nas WHERE shortname ILIKE '%GKT%';"))
    for row in result:
        print(f"ID: {row.id}, IP: {row.nasname}, Name: {row.shortname}, Version: {row.snmp_version}, Community: {row.community}")
