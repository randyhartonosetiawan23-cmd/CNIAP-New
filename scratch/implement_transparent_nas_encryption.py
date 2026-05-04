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
            print("Step 1: Renaming 'nas' table to 'nas_secure'...")
            res = await session.execute(text("SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'nas_secure')"))
            exists = res.scalar()
            if not exists:
                await session.execute(text("ALTER TABLE nas RENAME TO nas_secure"))
                print("Table renamed to 'nas_secure'.")
            else:
                print("Table 'nas_secure' already exists.")
            
            print("Step 2: Creating encryption/decryption functions...")
            await session.execute(text(f"""
                CREATE OR REPLACE FUNCTION encrypt_nas_secret(plaintext text) 
                RETURNS bytea AS $$
                BEGIN
                    RETURN pgp_sym_encrypt(plaintext, '{ENCRYPTION_KEY}');
                END;
                $$ LANGUAGE plpgsql SECURITY DEFINER;
            """))
            await session.execute(text(f"""
                CREATE OR REPLACE FUNCTION decrypt_nas_secret(encrypted bytea) 
                RETURNS text AS $$
                BEGIN
                    RETURN pgp_sym_decrypt(encrypted, '{ENCRYPTION_KEY}');
                EXCEPTION WHEN OTHERS THEN
                    RETURN NULL;
                END;
                $$ LANGUAGE plpgsql SECURITY DEFINER;
            """))

            print("Step 3: Converting 'secret' column to encrypted BYTEA...")
            res = await session.execute(text("SELECT data_type FROM information_schema.columns WHERE table_name = 'nas_secure' AND column_name = 'secret'"))
            dtype = res.scalar()
            if dtype == 'text' or dtype == 'character varying':
                await session.execute(text("ALTER TABLE nas_secure ALTER COLUMN secret TYPE bytea USING encrypt_nas_secret(secret)"))
                print("Column 'secret' converted to BYTEA.")
            else:
                print(f"Column 'secret' is already {dtype}.")

            print("Step 4: Fetching actual columns for View creation...")
            res = await session.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'nas_secure'"))
            cols = [r[0] for r in res.fetchall()]
            
            # Construct columns for SELECT (decrypt secret)
            view_select_cols = []
            for col in cols:
                if col == 'secret':
                    view_select_cols.append("decrypt_nas_secret(secret) as secret")
                else:
                    view_select_cols.append(col)
            
            view_sql = f"CREATE OR REPLACE VIEW nas AS SELECT {', '.join(view_select_cols)} FROM nas_secure;"
            await session.execute(text(view_sql))
            print("View 'nas' created.")

            print("Step 5: Adding INSTEAD OF triggers for transparent writes...")
            # Construct columns for INSERT/UPDATE
            non_pk_cols = [c for c in cols if c != 'id']
            insert_cols = ", ".join(non_pk_cols)
            insert_vals = ", ".join([f"encrypt_nas_secret(NEW.{c})" if c == 'secret' else f"NEW.{c}" for c in non_pk_cols])
            
            update_assignments = []
            for c in non_pk_cols:
                if c == 'secret':
                    update_assignments.append("secret = CASE WHEN NEW.secret = OLD.secret THEN secret ELSE encrypt_nas_secret(NEW.secret) END")
                else:
                    update_assignments.append(f"{c} = NEW.{c}")
            update_sql = ", ".join(update_assignments)

            trigger_func_sql = f"""
                CREATE OR REPLACE FUNCTION nas_view_sync_func()
                RETURNS TRIGGER AS $$
                BEGIN
                    IF (TG_OP = 'INSERT') THEN
                        INSERT INTO nas_secure ({insert_cols}) 
                        VALUES ({insert_vals}) 
                        RETURNING id INTO NEW.id;
                        RETURN NEW;
                    ELSIF (TG_OP = 'UPDATE') THEN
                        UPDATE nas_secure SET {update_sql} WHERE id = OLD.id;
                        RETURN NEW;
                    ELSIF (TG_OP = 'DELETE') THEN
                        DELETE FROM nas_secure WHERE id = OLD.id;
                        RETURN OLD;
                    END IF;
                    RETURN NULL;
                END;
                $$ LANGUAGE plpgsql;
            """
            await session.execute(text(trigger_func_sql))
            await session.execute(text("DROP TRIGGER IF EXISTS nas_view_sync_trigger ON nas"))
            await session.execute(text("""
                CREATE TRIGGER nas_view_sync_trigger
                INSTEAD OF INSERT OR UPDATE OR DELETE ON nas
                FOR EACH ROW EXECUTE FUNCTION nas_view_sync_func()
            """))

            await session.commit()
            print("Migration successful! Transparent encryption is now active.")
            
        except Exception as e:
            await session.rollback()
            print(f"Migration failed: {e}")

if __name__ == "__main__":
    asyncio.run(run())
