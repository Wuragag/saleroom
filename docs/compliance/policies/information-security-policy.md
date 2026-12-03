# Information Security Policy

| Field | Value |
|---|---|
| Document ID | POL-01 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | Top management [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Set management's direction and commitment for protecting the confidentiality,
integrity and availability of information processed by the Dealbeam service,
and establish the information security management system (ISMS) required by
ISO/IEC 27001:2022 and the control environment assessed in SOC 2.

## 2. Scope

All information, systems and people defined in the ISMS scope
([`../README.md`](../README.md#scope)): the Dealbeam production application,
its supporting infrastructure and vendors, the source repository and CI, and
all employees, contractors and other parties with access to them.

## 3. Roles and responsibilities

In a small company one person may hold several roles; where that happens the
compensating controls in §4.6 apply.

| Role | Responsibilities |
|---|---|
| Top management (CEO / founders) [OWNER] | Approve this policy, the risk appetite, the SoA and residual risks; provide resources; chair the annual management review (ISO 9.3) |
| Security Owner / ISMS Manager [OWNER] | Run the ISMS: policies, risk assessment, SoA, access reviews, vendor reviews, training, internal audit coordination, audit liaison |
| Engineering Lead [OWNER] | Secure development, change management, vulnerability remediation, production operations, backups |
| Privacy Lead / DPO (if designated) [OWNER] | GDPR/KVKK compliance, records of processing, data-subject requests, DPAs, breach notification decisions |
| Incident Commander (rotating) | Leads response under the incident response plan |
| Asset / risk owners | Accountable for the assets and risks assigned to them |
| All personnel | Follow the policies, complete training, report events and weaknesses |

## 4. Policy statements

### 4.1 Objectives

Proposed security objectives (ISO 6.2) [DECISION]:

| Objective | Measure | Target |
|---|---|---|
| No cross-tenant data exposure | Confirmed tenant-isolation incidents | 0 per year |
| Timely vulnerability remediation | Findings closed within SLA (`vulnerability-and-patch-management.md`) | >= 95 % |
| Strong workforce authentication | Workforce accounts on in-scope systems with MFA | 100 % |
| Access hygiene | Quarterly access reviews completed on time | 4 of 4 |
| Awareness | Personnel who completed annual training | 100 % |
| Recoverability | Annual restore test meets RPO/RTO | Pass |
| Availability | Monthly availability of the app | [DECISION] e.g. 99.9 % |

### 4.2 Principles

1. **Least privilege and need-to-know.** Access is granted per role and reviewed
   (`access-control-policy.md`).
2. **Defence in depth.** Tenant isolation is enforced centrally in code
   (`src/lib/team-auth.ts`, `src/lib/deal-auth.ts`) and must not be
   re-implemented inline.
3. **Secure by default.** Secrets are stored hashed or encrypted; public storage
   holds public data only; security headers apply to every route
   (`next.config.mjs`).
4. **Risk-based decisions.** Controls are selected through the risk process
   (`risk-management.md`) and recorded in the SoA.
5. **Everything as reviewed change.** Code, configuration, migrations and these
   documents change only through reviewed pull requests
   (`secure-development-and-change-management.md`).
6. **Vendors are part of the system.** Subprocessors are assessed before use and
   reviewed annually (`vendor-and-subprocessor-management.md`).

### 4.3 Policy framework

This policy is supported by the topic-specific policies in this directory. Each
has an owner and an annual review. Procedures and runbooks may be more detailed
but may not contradict a policy.

### 4.4 Legal and contractual requirements

The company identifies and meets applicable requirements, including GDPR, UK
GDPR, KVKK (Türkiye), US state privacy laws, PCI DSS obligations delegated to
Stripe (card data is entered on Stripe and never stored by Dealbeam), and
customer contracts and DPAs. A legal register is kept by the Privacy Lead.

### 4.5 Communication

Approved policies are published to all personnel; each person acknowledges
them at onboarding and annually. External security contact and disclosure terms
are published in `SECURITY.md` and `public/.well-known/security.txt`.

### 4.6 Segregation of duties and compensating controls

Where one person holds conflicting duties: production changes require review by
another engineer; admin and audit-log activity is reviewed monthly by someone
other than the actor; top management reviews the Security Owner's own access.

### 4.7 Compliance and enforcement

Compliance is checked by internal audit and control monitoring. Violations are
handled under the disciplinary process (`human-resources-security.md`).

### 4.8 Continual improvement

Nonconformities, incidents, audit findings and review outcomes are recorded,
root-caused, and tracked to closure in a corrective-action register (ISO 10.2).

## 5. Exceptions

Exceptions to any policy require a written request stating the risk, the
compensating control and an expiry date (maximum 12 months), approval by the
Security Owner, and, for High or Critical residual risk, by top management.
Exceptions are logged and reviewed quarterly.

## 6. Review

Reviewed at least annually and after significant changes to the business, the
system, the threat landscape or the law.

## 7. Mapping

ISO/IEC 27001: clauses 5.1-5.3, 6.2, 7.4, 10; Annex A 5.1-5.4, 5.31, 5.36,
5.37. SOC 2: CC1.1-CC1.5, CC2.2, CC3.1, CC5.3.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
