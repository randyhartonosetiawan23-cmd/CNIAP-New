import asyncio

from app.db.session import engine
from sqlalchemy import text


async def fix() -> None:
    async with engine.begin() as conn:
        # radius_profiles
        await conn.execute(
            text(
                "ALTER TABLE radius_profiles ADD COLUMN IF NOT EXISTS mikrotik_address_list VARCHAR(64)",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radius_profiles ADD COLUMN IF NOT EXISTS mikrotik_group VARCHAR(64)",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radius_profiles ADD COLUMN IF NOT EXISTS session_timeout INTEGER",
            ),
        )

        # radius_bandwidth_profiles
        await conn.execute(
            text(
                "ALTER TABLE radius_bandwidth_profiles ADD COLUMN IF NOT EXISTS max_data_mb INTEGER",
            ),
        )

        # radcheck
        await conn.execute(
            text("ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS comment VARCHAR(255)"),
        )
        await conn.execute(
            text(
                "ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)",
            ),
        )

        # radreply
        await conn.execute(
            text("ALTER TABLE radreply ADD COLUMN IF NOT EXISTS comment VARCHAR(255)"),
        )
        await conn.execute(
            text(
                "ALTER TABLE radreply ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radreply ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radreply ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)",
            ),
        )

        # radusergroup
        await conn.execute(
            text(
                "ALTER TABLE radusergroup ADD COLUMN IF NOT EXISTS comment VARCHAR(255)",
            ),
        )
        await conn.execute(
            text(
                "ALTER TABLE radusergroup ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()",
            ),
        )

        # coa_audit
        await conn.execute(
            text(
                "ALTER TABLE coa_audit ADD COLUMN IF NOT EXISTS latency_ms DOUBLE PRECISION",
            ),
        )

        # voucher_templates
        await conn.execute(
            text(
                "ALTER TABLE voucher_templates ADD COLUMN IF NOT EXISTS radius_profile_id INTEGER REFERENCES radius_profiles(id)",
            ),
        )


if __name__ == "__main__":
    asyncio.run(fix())
