import os
import sys
import logging
import psycopg2
from pyzabbix import ZabbixAPI

# ============================================================================
# [2026-05-16] Antigravity
# CHANGE  : Created Zabbix OID Scraper to automate multivendor OID discovery.
# REASON  : Transitioning to Rust-native SNMP polling while maintaining Zabbix's
#           extensive multivendor template library.
# IMPACT  : nas_oid_catalog, rust_engine polling logic.
# ============================================================================

# Logging configuration
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Environment variables
ZABBIX_URL = os.getenv("ZABBIX_URL", "http://zabbix-web:8080/api_jsonrpc.php")
ZABBIX_USER = os.getenv("ZABBIX_USER", "Admin")
ZABBIX_PASS = os.getenv("ZABBIX_PASSWORD", "zabbix")
DB_URL = os.getenv("DATABASE_URL", "postgres://postgres:postgres@db:5432/db_cniap")

# Metric mapping: Zabbix item name/key fragment -> CNIAP metric_name
METRIC_MAPPING = {
    "cpu": "cpu_load",
    "memory": "memory_used",
    "temp": "temperature",
    "uptime": "uptime",
    "storage": "storage_used",
}

def get_db_connection():
    try:
        conn = psycopg2.connect(DB_URL)
        return conn
    except Exception as e:
        logger.error(f"Failed to connect to database: {e}")
        sys.exit(1)

def scrape():
    logger.info(f"Connecting to Zabbix API at {ZABBIX_URL}")
    zapi = ZabbixAPI(ZABBIX_URL)
    try:
        zapi.login(ZABBIX_USER, ZABBIX_PASS)
    except Exception as e:
        logger.error(f"Zabbix login failed: {e}")
        sys.exit(1)

    logger.info("Fetching templates with SNMP items...")
    
    # Pre-fetch all templates to avoid N+1 query
    templates = zapi.template.get(output=["templateid", "name"])
    template_map = {t['templateid']: t['name'] for t in templates}

    # We fetch items of type 20 (SNMP agent) or 1 (SNMPv1 agent) or 4 (SNMPv2 agent) or 6 (SNMPv3 agent)
    # Filter by items that belong to template hosts
    template_ids = list(template_map.keys())
    items = zapi.item.get(
        output=["name", "key_", "snmp_oid", "value_type", "hostid"],
        hostids=template_ids,
        filter={"type": [1, 4, 6, 20]},
    )

    logger.info(f"Found {len(items)} SNMP items across templates.")
    logger.info(f"Template map size: {len(template_map)}")
    # logger.info(f"Sample template mapping: {list(template_map.items())[:5]}")

    db_conn = get_db_connection()
    cursor = db_conn.cursor()

    count = 0
    for i, item in enumerate(items):
        name = item['name'].lower()
        key = item['key_'].lower()
        oid = item['snmp_oid']
        
        if i < 5:
            logger.info(f"DEBUG Item {i}: {name}, T_ID: {item.get('templateid')}, OID: {oid}")

        
        if not oid or "{" in oid: # Skip items with macros for now
            continue

        metric_name = None
        for hint, m_name in METRIC_MAPPING.items():
            if hint in name or hint in key:
                metric_name = m_name
                break
        
        if not metric_name:
            continue

        # Determine vendor from template name
        h_id = item.get('hostid')
        t_name = template_map.get(h_id, "Generic")
        vendor = t_name.split(" by ")[0].split(" SNMP")[0].strip()
        
        if i < 5:
            logger.info(f"DEBUG Item {i}: {name}, H_ID: {h_id}, T_Name: {t_name}, Vendor: {vendor}")
        
        # Simplified mapping: use template-level vendor if known
        if "MikroTik" in t_name: vendor = "MikroTik"
        elif "Cisco" in t_name: vendor = "Cisco"
        elif "Ubiquiti" in t_name: vendor = "Ubiquiti"
        elif "Huawei" in t_name: vendor = "Huawei"
        elif "Juniper" in t_name: vendor = "Juniper"
        elif "Fortinet" in t_name: vendor = "Fortinet"
        elif "Arista" in t_name: vendor = "Arista"

        data_type = "gauge" # Default
        if item['value_type'] == '3': data_type = "integer"
        elif item['value_type'] == '0': data_type = "float"

        try:
            cursor.execute(
                """
                INSERT INTO nas_oid_catalog (vendor, metric_name, oid, data_type, zabbix_key)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (vendor, metric_name) DO UPDATE 
                SET oid = EXCLUDED.oid, zabbix_key = EXCLUDED.zabbix_key
                """,
                (vendor, metric_name, oid, data_type, item['key_'])
            )
            count += 1
        except Exception as e:
            logger.warning(f"Failed to insert OID for {name} ({vendor}): {e}")
            db_conn.rollback()
        else:
            db_conn.commit()

    logger.info(f"Successfully cataloged {count} SNMP OIDs.")
    # zapi.logout() is sometimes not available or named user.logout in some versions
    try:
        zapi.user.logout()
    except:
        pass
    db_conn.close()

if __name__ == "__main__":
    scrape()
