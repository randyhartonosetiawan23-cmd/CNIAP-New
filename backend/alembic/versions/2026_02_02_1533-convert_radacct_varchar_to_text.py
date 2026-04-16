"""convert_radacct_varchar_to_text

Revision ID: f8a932bc1de7
Revises: db94497f5ee3
Create Date: 2026-02-02 15:33:00.000000

"""
from alembic import op


# revision identifiers, used by Alembic.
revision = 'f8a932bc1de7'
down_revision = 'db94497f5ee3'
branch_labels = None
depends_on = None


def upgrade():
    """
    Convert VARCHAR columns to TEXT in radacct table.
    PostgreSQL best practice: Use TEXT instead of VARCHAR for unlimited strings.
    """
    # ALTER TYPE from VARCHAR to TEXT (safe, no data loss)
    op.execute('ALTER TABLE radacct ALTER COLUMN acctsessionid TYPE text USING acctsessionid::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN acctuniqueid TYPE text USING acctuniqueid::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN username TYPE text USING username::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN groupname TYPE text USING groupname::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN realm TYPE text USING realm::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN nasipaddress TYPE text USING nasipaddress::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN nasportid TYPE text USING nasportid::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN nasporttype TYPE text USING nasporttype::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN calledstationid TYPE text USING calledstationid::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN callingstationid TYPE text USING callingstationid::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN acctterminatecause TYPE text USING acctterminatecause::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN servicetype TYPE text USING servicetype::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN framedprotocol TYPE text USING framedprotocol::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN framedipaddress TYPE text USING framedipaddress::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN acctauthentic TYPE text USING acctauthentic::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN connectinfo_start TYPE text USING connectinfo_start::text;')
    op.execute('ALTER TABLE radacct ALTER COLUMN connectinfo_stop TYPE text USING connectinfo_stop::text;')


def downgrade():
    """
    Revert TEXT back to VARCHAR (with original lengths).
    WARNING: May truncate data if values exceed VARCHAR limits!
    """
    op.execute('ALTER TABLE radacct ALTER COLUMN acctsessionid TYPE varchar(64);')
    op.execute('ALTER TABLE radacct ALTER COLUMN acctuniqueid TYPE varchar(32);')
    op.execute('ALTER TABLE radacct ALTER COLUMN username TYPE varchar(64);')
    op.execute('ALTER TABLE radacct ALTER COLUMN groupname TYPE varchar(64);')
    op.execute('ALTER TABLE radacct ALTER COLUMN realm TYPE varchar(64);')
    op.execute('ALTER TABLE radacct ALTER COLUMN nasipaddress TYPE varchar(45);')
    op.execute('ALTER TABLE radacct ALTER COLUMN nasportid TYPE varchar(15);')
    op.execute('ALTER TABLE radacct ALTER COLUMN nasporttype TYPE varchar(32);')
    op.execute('ALTER TABLE radacct ALTER COLUMN calledstationid TYPE varchar(50);')
    op.execute('ALTER TABLE radacct ALTER COLUMN callingstationid TYPE varchar(50);')
    op.execute('ALTER TABLE radacct ALTER COLUMN acctterminatecause TYPE varchar(32);')
    op.execute('ALTER TABLE radacct ALTER COLUMN servicetype TYPE varchar(32);')
    op.execute('ALTER TABLE radacct ALTER COLUMN framedprotocol TYPE varchar(32);')
    op.execute('ALTER TABLE radacct ALTER COLUMN framedipaddress TYPE varchar(45);')
    op.execute('ALTER TABLE radacct ALTER COLUMN acctauthentic TYPE varchar(32);')
    op.execute('ALTER TABLE radacct ALTER COLUMN connectinfo_start TYPE varchar(50);')
    op.execute('ALTER TABLE radacct ALTER COLUMN connectinfo_stop TYPE varchar(50);')
