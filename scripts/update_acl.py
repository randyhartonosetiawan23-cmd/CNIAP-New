import json

with open('/home/ict-sysadmin/headscale-vpn/config/acl_production.json', 'r') as f:
    acl = json.load(f)

# Update groups
acl['groups']['group:mahasiswa'] = ['template-user@mhs.politala.ac.id']
acl['groups']['group:dosen'] = ['template-user@dosen.politala.ac.id']
acl['groups']['group:tendik'] = ['template-user@tendik.politala.ac.id']
acl['groups']['group:khusus'] = ['template-vendor@vendor.com']

# Update tagOwners
acl['tagOwners']['tag:dosen-research'] = ['group:admin', 'group:dosen']
acl['tagOwners']['tag:khusus'] = ['group:admin', 'group:khusus']

# Update ACLs
acl['acls'].extend([
    {
        "action": "accept",
        "src": ["group:mahasiswa"],
        "dst": ["10.200.10.0/24:80", "10.200.10.0/24:443"]
    },
    {
        "action": "accept",
        "src": ["group:dosen"],
        "dst": ["10.200.20.0/24:80", "10.200.20.0/24:443", "tag:dosen-research:*"]
    },
    {
        "action": "accept",
        "src": ["group:tendik"],
        "dst": ["10.200.30.0/24:80", "10.200.30.0/24:443", "10.200.30.0/24:1433", "10.200.30.0/24:3306"]
    },
    {
        "action": "accept",
        "src": ["group:khusus"],
        "dst": ["10.200.0.88:2284", "tag:khusus:*"]
    }
])

# Update SSH ACLs carefully if needed.
acl.setdefault('ssh', []).append({
    "action": "accept",
    "src": ["group:khusus"],
    "dst": ["tag:khusus"],
    "users": ["vendor"]
})

with open('/home/ict-sysadmin/headscale-vpn/config/acl_production.json', 'w') as f:
    json.dump(acl, f, indent=4)
print("Updated ACL")
