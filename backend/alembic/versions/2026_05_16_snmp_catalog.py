"""Add SNMP Dynamic Catalog tables

Revision ID: 2026_05_16_snmp_catalog
Revises: 2ff47b971cbe
Create Date: 2026-05-16 13:51:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '2026_05_16_snmp_catalog'
down_revision = '2ff47b971cbe'
branch_labels = None
depends_on = None

def upgrade():
    # 1. Create nas_oid_catalog table
    op.create_table(
        'nas_oid_catalog',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('vendor', sa.String(length=64), nullable=False),
        sa.Column('metric_name', sa.String(length=128), nullable=False),
        sa.Column('oid', sa.String(length=255), nullable=False),
        sa.Column('data_type', sa.String(length=32), nullable=False),
        sa.Column('zabbix_key', sa.String(length=255), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('vendor', 'metric_name', name='uq_vendor_metric')
    )
    op.create_index(op.f('ix_nas_oid_catalog_vendor'), 'nas_oid_catalog', ['vendor'], unique=False)

    # 2. Create nas_oid_mapping table (Per-device override/selection)
    op.create_table(
        'nas_oid_mapping',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('nas_id', sa.Integer(), nullable=False),
        sa.Column('catalog_id', sa.Integer(), nullable=False),
        sa.Column('polling_interval', sa.Integer(), server_default='300', nullable=False),
        sa.Column('enabled', sa.Boolean(), server_default='true', nullable=False),
        sa.ForeignKeyConstraint(['catalog_id'], ['nas_oid_catalog.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['nas_id'], ['nas.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('nas_id', 'catalog_id', name='uq_nas_catalog_mapping')
    )

def downgrade():
    op.drop_table('nas_oid_mapping')
    op.drop_table('nas_oid_catalog')
