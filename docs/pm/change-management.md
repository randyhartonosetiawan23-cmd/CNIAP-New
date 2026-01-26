# Change Management Process

**Version**: 1.0  
**Last Updated**: 2026-01-26  
**Owner**: DevOps & Engineering Team

---

## Overview

This document defines the change management process for CNIAP Enterprise to ensure controlled, safe, and trackable changes to production systems.

---

## Change Categories

### Standard Changes (Pre-Approved)
**Approval Required**: No (automated)  
**Examples**:
- Dependency updates (Dependabot)
- Configuration changes via GitOps
- Hotspot portal content updates
- Documentation updates

**Process**: Submit PR → Auto-merge (if CI passes)

---

### Normal Changes
**Approval Required**: Yes (1 approver)  
**Examples**:
- New features
- Bug fixes
- Performance improvements
- Non-critical infrastructure changes

**Process**: RFC → PR → Review → Merge → Deploy

---

### Major Changes
**Approval Required**: Yes (2+ approvers + stakeholder)  
**Examples**:
- Database schema changes
- Architecture modifications
- Security updates
- API breaking changes

**Process**: RFC → Technical Review → Stakeholder Approval → Implementation

---

### Emergency Changes
**Approval Required**: Post-implementation review  
**Examples**:
- Security hotfixes
- Production outages
- Data loss prevention

**Process**: Fix → Deploy → Document → Post-mortem

---

## Change Request Process

### 1. Request for Comments (RFC)

Create RFC document for major changes:

```markdown
# RFC: [Change Title]

**Author**: [Name]  
**Date**: [Date]  
**Status**: Draft | Review | Approved | Rejected

## Problem Statement
[What problem does this change solve?]

## Proposed Solution
[How will you solve it?]

## Alternatives Considered
[What other options were evaluated?]

## Impact Analysis
- **Systems Affected**: [List]
- **Downtime Required**: [Yes/No, duration]
- **Rollback Plan**: [Description]
- **Risk Level**: Low | Medium | High

## Implementation Plan
1. Step 1
2. Step 2
3. Step 3

## Testing Strategy
[How will you validate this change?]

## Stakeholders
- **Approvers**: [@user1, @user2]
- **Reviewers**: [@user3]
- **Notified**: [@team]
```

**Location**: `docs/rfcs/YYYY-MM-DD-title.md`

---

### 2. Change Approval Matrix

| Change Type | Approver | Notification | Lead Time |
|:------------|:---------|:-------------|:---------:|
| Standard | Automated | None | 0 days |
| Normal | Tech Lead | Team | 2 days |
| Major | CTO + Stakeholder | All teams | 1 week |
| Emergency | Post-review | Incident channel | 0 days |

---

### 3. Change Implementation

#### Pre-Change Checklist
- [ ] RFC approved (if required)
- [ ] Tested in staging environment
- [ ] Rollback plan documented
- [ ] Stakeholders notified
- [ ] Backup taken (if applicable)
- [ ] Monitoring alerts configured

#### During Change
- [ ] Follow runbook/procedure
- [ ] Document all actions taken
- [ ] Monitor system health
- [ ] Communication channel open

#### Post-Change Checklist
- [ ] Validate change successful
- [ ] Monitor for 30 minutes
- [ ] Update documentation
- [ ] Close change ticket
- [ ] Notify stakeholders

---

## Change Windows

### Planned Maintenance Windows

| Environment | Day | Time (WIB) | Duration |
|:------------|:----|:-----------|:--------:|
| **Production** | Tuesday | 02:00 - 04:00 | 2 hours |
| **Staging** | Anytime | - | - |
| **Development** | Anytime | - | - |

**Emergency changes**: Allowed anytime with post-approval

---

## Change Documentation

### Change Log

All changes tracked in:
- **GitHub**: Pull requests and issues
- **CHANGELOG.md**: User-facing changes
- **Runbooks**: Operational procedures

### Change Record Template

```markdown
# Change Record: [ID]

**Date**: [Date]  
**Type**: Standard | Normal | Major | Emergency  
**Status**: Planned | In Progress | Completed | Rolled Back

## Details
- **Requestor**: [Name]
- **Implementer**: [Name]
- **Approver**: [Name]
- **Affected Systems**: [List]

## Implementation
- **Start Time**: [Time]
- **End Time**: [Time]
- **Downtime**: [Duration]

## Validation
- [x] Automated tests passed
- [x] Manual validation completed
- [x] Stakeholders notified

## Issues Encountered
- [List any issues and resolutions]

## Rollback
- **Required**: Yes | No
- **Reason**: [If rolled back]
```

---

## Rollback Procedures

### When to Rollback

**Immediate rollback if**:
- Critical functionality broken
- Security vulnerability introduced
- Data corruption detected
- SLO breach (availability < 99%)

### Rollback Process

See [rollback-procedures.md](../operations/rollback-procedures.md) for detailed steps.

**Decision Time**: 15 minutes after deployment

---

## Communication

### Pre-Change Notification

**For major changes**, send notification 48 hours before:

```
Subject: [CHANGE NOTICE] Production Deployment - [Date]

Team,

A major change is scheduled for production:

**Change**: [Description]
**Date**: [Date]
**Time**: [Time]
**Duration**: [Expected duration]
**Impact**: [User-facing impact]
**Downtime**: [Yes/No]

**Contact**: [Name] for questions

Rollback plan: See [link]
```

**Channels**: Email, Slack (#announcements)

### Post-Change Notification

```
Subject: [COMPLETED] Production Deployment - [Date]

Team,

The scheduled change has been completed successfully.

**Status**: ✅ Complete | ⚠️ Partial | ❌ Rolled Back
**Actual Duration**: [Duration]
**Issues**: [None | Description]

System is stable and monitoring continues.
```

---

## Metrics & KPIs

### Change Success Rate

**Target**: > 95%

**Formula**: (Successful changes / Total changes) × 100

### Change Lead Time

**Target**: < 2 days (normal changes)

**Measured**: Time from RFC to production

### Mean Time to Recover (MTTR)

**Target**: < 1 hour

**Measured**: Time from failed change to rollback/fix

---

## Review & Continuous Improvement

### Monthly Review
- Review all changes
- Analyze failures
- Update processes

### Quarterly Audit
- Change success rate
- Process compliance
- Improvement recommendations

---

## References

- [Rollback Procedures](../operations/rollback-procedures.md)
- [Deployment Guide](../../deployment/README.md)
- [RFC Process](https://github.com/randyhartonosetiawan23-cmd/CNIAP/discussions)
