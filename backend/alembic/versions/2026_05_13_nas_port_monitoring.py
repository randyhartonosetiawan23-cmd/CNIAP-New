"""[2026-05-13] engineer@sistem.id
CHANGE  : Add nas_interface_monitoring table for port-level monitoring
REASON  : Enable per-port/VLAN monitoring with throughput, bandwidth, error tracking
IMPACT  : NAS management UI, Rust SNMP poller, telemetry pipeline
REF     : NAS-PERF-OPTIMIZATION
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlmodel import SQLModel


# revision identifiers, used by Alembic.
revision: str = '2026_05_13_nas_port_monitoring'
down_revision: Union[str, None] = 'c92ad3c49637'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create nas_interface_monitoring table
    op.create_table(
        'nas_interface_monitoring',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('nas_id', sa.Integer(), sa.ForeignKey('nas.id', ondelete='CASCADE'), nullable=False),
        sa.Column('interface_index', sa.Integer(), nullable=False, comment='SNMP ifIndex'),
        sa.Column('interface_name', sa.String(64), nullable=True, comment='ifDescr (e.g., eth1, ge-0/0/0)'),
        sa.Column('interface_alias', sa.String(64), nullable=True, comment='ifAlias (configured description)'),
        sa.Column('vlan_id', sa.Integer(), nullable=True, comment='VLAN ID (if tagged)'),
        sa.Column('is_enabled', sa.Boolean(), default=True, nullable=False, comment='Enable monitoring for this interface'),
        sa.Column('monitor_bandwidth', sa.Boolean(), default=True, nullable=False, comment='Track throughput'),
        sa.Column('monitor_errors', sa.Boolean(), default=True, nullable=False, comment='Track ifInErrors/ifOutErrors'),
        sa.Column('monitor_discards', sa.Boolean(), default=True, nullable=False, comment='Track ifInDiscards/ifOutDiscards'),
        sa.Column('if_speed_bps', sa.BigInteger(), nullable=True, comment='Interface speed from ifSpeed'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), onupdate=sa.text('NOW()'), nullable=False),
        sa.UniqueConstraint('nas_id', 'interface_index', 'vlan_id', name='uq_nas_interface_vlan'),
        sa.Index('idx_nas_interface_nas', 'nas_id'),
        sa.Index('idx_nas_interface_enabled', 'is_enabled'),
    )
    
    # Add comment to table
    op.execute("COMMENT ON TABLE nas_interface_monitoring IS 'Per-port/VLAN monitoring configuration for NAS devices'")
    
    # Create telemetry partition for port metrics (TimescaleDB hypertable)
    # This will store real-time port metrics from SNMP/Rust poller
    op.execute("""
        CREATE TABLE IF NOT EXISTS nas_interface_telemetry (
            id SERIAL,
            nas_id INTEGER NOT NULL,
            interface_index INTEGER NOT NULL,
            vlan_id INTEGER,
            timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (id, timestamp),
            
            -- Throughput metrics (calculated from octet deltas)
            throughput_in_bps BIGINT,
            throughput_out_bps BIGINT,
            packets_in_per_sec BIGINT,
            packets_out_per_sec BIGINT,
            
            -- Error metrics
            errors_in BIGINT,
            errors_out BIGINT,
            error_rate_in_pct FLOAT,
            error_rate_out_pct FLOAT,
            
            -- Discard metrics
            discards_in BIGINT,
            discards_out BIGINT,
            discard_rate_in_pct FLOAT,
            discard_rate_out_pct FLOAT,
            
            -- Bandwidth utilization
            bandwidth_utilization_pct FLOAT,  -- vs if_speed_bps
            
            -- Raw SNMP counters (for delta calculation)
            if_in_octets BIGINT,
            if_out_octets BIGINT,
            if_in_packets BIGINT,
            if_out_packets BIGINT,
            
            CONSTRAINT fk_nas_interface_telemetry_nas 
                FOREIGN KEY (nas_id) REFERENCES nas(id) ON DELETE CASCADE
        );
    """)
    
    # Convert to TimescaleDB hypertable for time-series optimization
    op.execute("""
        SELECT create_hypertable('nas_interface_telemetry', 'timestamp', 
                                 chunk_time_interval => INTERVAL '1 hour');
    """)
    
    # Add retention policy (keep 30 days of detailed port metrics)
    op.execute("""
        SELECT add_retention_policy('nas_interface_telemetry', INTERVAL '30 days');
    """)
    
    # Create indexes for efficient queries
    # [2026-05-13] Antigravity
    # CHANGE  : Split multi-statement index creation into individual execution blocks
    # REASON  : asyncpg treats single op.execute strings as prepared statements and forbids multiple commands separated by semicolons
    op.execute("""
        CREATE INDEX idx_nas_interface_telemetry_nas_time 
            ON nas_interface_telemetry (nas_id, timestamp DESC);
    """)
    op.execute("""
        CREATE INDEX idx_nas_interface_telemetry_interface_time 
            ON nas_interface_telemetry (nas_id, interface_index, timestamp DESC);
    """)


def downgrade() -> None:
    # Drop indexes first
    op.execute("DROP INDEX IF EXISTS idx_nas_interface_telemetry_interface_time")
    op.execute("DROP INDEX IF EXISTS idx_nas_interface_telemetry_nas_time")
    
    # Remove retention policy
    op.execute("SELECT remove_retention_policy('nas_interface_telemetry')")
    
    # Drop hypertable
    op.execute("DROP TABLE IF EXISTS nas_interface_telemetry CASCADE")
    
    # Drop monitoring config table
    op.drop_table('nas_interface_monitoring')
