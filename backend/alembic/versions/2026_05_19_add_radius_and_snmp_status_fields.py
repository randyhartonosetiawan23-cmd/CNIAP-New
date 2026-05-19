# [2026-05-19] engineer@sistem.id
# CHANGE  : Created migration for NOC-Grade dynamic status columns on device_status table.
# REASON  : Satisfy user concern for server portability (portabilitas migrasi server) by automating DDL changes through Alembic instead of direct container queries.
# IMPACT  : TimescaleDB schema, device_status table structure
# REF     : none

"""add_radius_and_snmp_status_fields

Revision ID: 2026_05_19_radius_status
Revises: 2026_05_16_snmp_catalog
Create Date: 2026-05-19 03:45:00.000000

"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = '2026_05_19_radius_status'
down_revision = '2026_05_16_snmp_catalog'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Defensively inspect columns to prevent crashes on systems where columns were added manually
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = [col['name'] for col in inspector.get_columns('device_status')]

    if 'is_snmp_active' not in columns:
        op.add_column(
            'device_status',
            sa.Column(
                'is_snmp_active',
                sa.Boolean(),
                server_default='false',
                nullable=False,
            ),
        )

    if 'is_radius_active' not in columns:
        op.add_column(
            'device_status',
            sa.Column(
                'is_radius_active',
                sa.Boolean(),
                server_default='false',
                nullable=False,
            ),
        )

    if 'last_radius_seen' not in columns:
        op.add_column(
            'device_status',
            sa.Column(
                'last_radius_seen',
                sa.DateTime(timezone=True),
                nullable=True,
            ),
        )


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = [col['name'] for col in inspector.get_columns('device_status')]

    if 'last_radius_seen' in columns:
        op.drop_column('device_status', 'last_radius_seen')

    if 'is_radius_active' in columns:
        op.drop_column('device_status', 'is_radius_active')

    if 'is_snmp_active' in columns:
        op.drop_column('device_status', 'is_snmp_active')
