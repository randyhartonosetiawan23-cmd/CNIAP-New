"""add admin realm to radacct

Revision ID: b7d2e3f4g5h6
Revises: ef82c5d48c69
Create Date: 2026-04-30 13:30:00.000000

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = 'b7d2e3f4g5h6'
down_revision = 'ef82c5d48c69'
branch_labels = None
depends_on = None

def upgrade():
    # 1. Add nas_name column to radacct
    op.add_column('radacct', sa.Column('nas_name', sa.Text(), nullable=True))
    
    # 2. Add index for realm
    # realm column already exists but we want to make sure 'admin' tagging is indexed
    # and maybe set a default if not already set (though hotspot is the common case)
    op.create_index('ix_radacct_realm', 'radacct', ['realm'], unique=False)

def downgrade():
    op.drop_index('ix_radacct_realm', table_name='radacct')
    op.drop_column('radacct', 'nas_name')
