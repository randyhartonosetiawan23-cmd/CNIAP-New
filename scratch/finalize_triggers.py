import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

# Key from .env
ENCRYPTION_KEY = "dev_secret_key_insecure_do_not_use_in_prod_12345"

async def run():
    async with get_async_session() as session:
        try:
            print("Finalizing triggers with exhaustive NOT NULL handling...")
            
            await session.execute(text(f"""
                CREATE OR REPLACE FUNCTION nas_view_sync_func()
                RETURNS TRIGGER AS $$
                BEGIN
                    IF (TG_OP = 'INSERT') THEN
                        INSERT INTO nas_secure (
                            nasname, shortname, type, ports, secret, server, community, 
                            description, site_id, rack_id, room_id, rack_position,
                            snmp_version, snmp_port, zabbix_host_id, is_monitored,
                            is_enabled, created_at, updated_at, created_by, extra_data, version, is_deleted, comment, tags
                        ) VALUES (
                            NEW.nasname, 
                            COALESCE(NEW.shortname, NEW.nasname), -- Auto-fallback to nasname
                            COALESCE(NEW.type, 'other'), 
                            NEW.ports, 
                            encrypt_nas_secret(NEW.secret), 
                            NEW.server, 
                            NEW.community,
                            NEW.description, 
                            NEW.site_id, 
                            NEW.rack_id, 
                            NEW.room_id, 
                            NEW.rack_position,
                            COALESCE(NEW.snmp_version, 'v2c'), 
                            COALESCE(NEW.snmp_port, 161), 
                            NEW.zabbix_host_id, 
                            COALESCE(NEW.is_monitored, true),
                            COALESCE(NEW.is_enabled, true), 
                            COALESCE(NEW.created_at, now()), 
                            NEW.updated_at, 
                            NEW.created_by, 
                            COALESCE(NEW.extra_data, '{{}}'::jsonb), 
                            COALESCE(NEW.version, 1), 
                            COALESCE(NEW.is_deleted, false), 
                            NEW.comment, 
                            NEW.tags
                        ) RETURNING id INTO NEW.id;
                        RETURN NEW;
                    ELSIF (TG_OP = 'UPDATE') THEN
                        UPDATE nas_secure SET
                            nasname = NEW.nasname,
                            shortname = COALESCE(NEW.shortname, NEW.nasname),
                            type = COALESCE(NEW.type, 'other'),
                            ports = NEW.ports,
                            secret = CASE 
                                WHEN NEW.secret = OLD.secret THEN secret 
                                ELSE encrypt_nas_secret(NEW.secret) 
                            END,
                            server = NEW.server,
                            community = NEW.community,
                            description = NEW.description,
                            site_id = NEW.site_id,
                            rack_id = NEW.rack_id,
                            room_id = NEW.room_id,
                            rack_position = NEW.rack_position,
                            snmp_version = COALESCE(NEW.snmp_version, 'v2c'),
                            snmp_port = COALESCE(NEW.snmp_port, 161),
                            zabbix_host_id = NEW.zabbix_host_id,
                            is_monitored = COALESCE(NEW.is_monitored, true),
                            is_enabled = COALESCE(NEW.is_enabled, true),
                            updated_at = COALESCE(NEW.updated_at, now()),
                            version = NEW.version + 1,
                            is_deleted = COALESCE(NEW.is_deleted, false),
                            comment = NEW.comment,
                            tags = NEW.tags,
                            extra_data = NEW.extra_data
                        WHERE id = OLD.id;
                        NEW.version = NEW.version + 1;
                        RETURN NEW;
                    ELSIF (TG_OP = 'DELETE') THEN
                        DELETE FROM nas_secure WHERE id = OLD.id;
                        RETURN OLD;
                    END IF;
                    RETURN NULL;
                END;
                $$ LANGUAGE plpgsql;
            """))

            await session.commit()
            print("Triggers finalized.")
            
        except Exception as e:
            await session.rollback()
            print(f"Finalization failed: {e}")

if __name__ == "__main__":
    asyncio.run(run())
