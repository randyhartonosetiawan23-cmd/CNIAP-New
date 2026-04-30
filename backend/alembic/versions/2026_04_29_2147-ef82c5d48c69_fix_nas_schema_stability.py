"""fix_nas_schema_stability

Revision ID: ef82c5d48c69
Revises: 9af33eee8a1a
Create Date: 2026-04-29 21:47:00

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = 'ef82c5d48c69'
down_revision = '9af33eee8a1a'
branch_labels = None
depends_on = None

def upgrade() -> None:
    # [STABILITY FIX] Adding missing columns to 'nas' table to match SQLModel
    
    # 1. SNMP & Monitoring
    op.add_column('nas', sa.Column('snmp_port', sa.Integer(), server_default='161', nullable=False))
    op.add_column('nas', sa.Column('zabbix_host_id', sqlmodel.sql.sqltypes.AutoString(length=64), nullable=True))
    op.add_column('nas', sa.Column('is_monitored', sa.Boolean(), server_default='true', nullable=False))
    
    # 2. Metadata & Tagging
    op.add_column('nas', sa.Column('comment', sqlmodel.sql.sqltypes.AutoString(length=255), nullable=True))
    op.add_column('nas', sa.Column('tags', postgresql.ARRAY(sa.String()), nullable=True))
    
    # 3. Audit Fields
    op.add_column('nas', sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True))
    op.add_column('nas', sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('nas', sa.Column('created_by', sqlmodel.sql.sqltypes.AutoString(length=64), nullable=True))
    
    # 4. Extra Data & Location
    op.add_column('nas', sa.Column('extra_data', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False))
    op.add_column('nas', sa.Column('site_id', sa.Integer(), nullable=True))
    op.add_column('nas', sa.Column('rack_id', sa.Integer(), nullable=True))
    op.add_column('nas', sa.Column('room_id', sa.Integer(), nullable=True))
    op.add_column('nas', sa.Column('rack_position', sa.Integer(), nullable=True))
    
    # 5. Versioning (Optimistic Locking)
    op.add_column('nas', sa.Column('version', sa.Integer(), server_default=sa.text('1'), nullable=False))
    
    # 6. Indexes
    op.create_index(op.f('ix_nas_zabbix_host_id'), 'nas', ['zabbix_host_id'], unique=False)
    # ix_nas_is_deleted ALREADY EXISTS, skipping.
    op.create_index('ix_nas_extra_data', 'nas', ['extra_data'], postgresql_using='gin')

def downgrade() -> None:
    op.drop_index('ix_nas_extra_data', table_name='nas')
    op.drop_index(op.f('ix_nas_zabbix_host_id'), table_name='nas')
    
    op.drop_column('nas', 'version')
    op.drop_column('nas', 'rack_position')
    op.drop_column('nas', 'room_id')
    op.drop_column('nas', 'rack_id')
    op.drop_column('nas', 'site_id')
    op.drop_column('nas', 'extra_data')
    op.drop_column('nas', 'created_by')
    op.drop_column('nas', 'updated_at')
    op.drop_column('nas', 'created_at')
    op.drop_column('nas', 'tags')
    op.drop_column('nas', 'comment')
    op.drop_column('nas', 'is_monitored')
    op.drop_column('nas', 'zabbix_host_id')
    op.drop_column('nas', 'snmp_port')
