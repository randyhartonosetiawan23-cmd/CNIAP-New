#!/usr/bin/env python3
"""
Fix Prometheus RabbitMQ scrape configuration
 
The issue: replacement pattern uses $1:15692 but should properly reference the source label
The fix: Change the relabel_config to properly use the Docker network IP
"""

import yaml
import shutil
from datetime import datetime

CONFIG_PATH = '/home/ict-sysadmin/agmain/monitoring/prometheus/prometheus.yml'
BACKUP_SUFFIX = f'.backup_{datetime.now().strftime("%Y%m%d_%H%M%S")}'

def fix_prometheus_config():
    # Backup original
    shutil.copy(CONFIG_PATH, CONFIG_PATH + BACKUP_SUFFIX)
    print(f"✅ Backed up config to: {CONFIG_PATH + BACKUP_SUFFIX}")
    
    # Read config
    with open(CONFIG_PATH, 'r') as f:
        config = yaml.safe_load(f)
    
    # Find and fix RabbitMQ job
    for job in config.get('scrape_configs', []):
        if job.get('job_name') == 'rabbitmq':
            print(f"\n📝 Found RabbitMQ job configuration")
            
            # Fix the relabel_configs
            for relabel in job.get('relabel_configs', []):
                if relabel.get('target_label') == '__address__':
                    old_replacement = relabel.get('replacement', '')
                    print(f"   Current replacement: {old_replacement}")
                    
                    # The issue is that $1 needs to be ${1} or we need to add regex
                    # Better approach: use the label value directly
                    if '$1' in old_replacement:
                        # Change to proper format
                        relabel['replacement'] = '${1}:15692'
                        print(f"   Fixed replacement: ${1}:15692")
    
    # Write fixed config
    with open(CONFIG_PATH, 'w') as f:
        yaml.dump(config, f, default_flow_style=False, sort_keys=False)
    
    print(f"\n✅ Configuration fixed and saved to: {CONFIG_PATH}")
    print("\nNext steps:")
    print("1. Reload Prometheus config: docker exec prometheus kill -HUP 1")
    print("2. Or restart Prometheus: docker restart prometheus")

if __name__ == '__main__':
    try:
        fix_prometheus_config()
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
