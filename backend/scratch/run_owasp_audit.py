import json

from app.security.owasp_audit import OWASPComplianceAudit


def run_audit():
    audit = OWASPComplianceAudit()
    report = audit.run_full_audit()
    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    run_audit()
