# Statement of Applicability (draft)

ISO/IEC 27001:2022 clause 6.1.3 d). Draft for approval by top management
[OWNER]. Version 0.1, [DATE].

- **Scope:** the Dealbeam service and supporting organization as defined in
  [`README.md`](README.md#scope).
- **Basis for inclusion:** risk assessment ([`risk-register.md`](risk-register.md)),
  legal/contractual requirements (GDPR, UK GDPR, KVKK, customer DPAs), and
  customer expectations for a B2B SaaS holding sales and buyer-engagement data.
- **Implementation status** uses the vocabulary of
  [`gap-analysis.md`](gap-analysis.md); evidence and next steps are recorded
  there and are not repeated here.
- Physical controls marked "Inherited" are applicable but operated by Vercel,
  Neon and AWS; their reports are the evidence.
- Default assumption: the company is fully remote and operates no premises
  holding in-scope assets [DECISION]. If that changes, 7.3 and 7.6 become
  applicable.

Legend for the "Applicable" column: **Yes** = included; **No** = excluded with
justification.

## 5 Organizational controls

| ID | Control | Applicable | Justification | Status |
|---|---|---|---|---|
| 5.1 | Policies for information security | Yes | Required to direct the ISMS | Partial |
| 5.2 | Information security roles and responsibilities | Yes | Accountability for controls | Org action |
| 5.3 | Segregation of duties | Yes | Limits fraud and error by privileged staff (R10) | Partial |
| 5.4 | Management responsibilities | Yes | Leadership must enforce policy | Org action |
| 5.5 | Contact with authorities | Yes | GDPR/KVKK breach notification | Org action |
| 5.6 | Contact with special interest groups | Yes | Timely advisories for the stack | Org action |
| 5.7 | Threat intelligence | Yes | Supply-chain and web threats (R09) | Partial |
| 5.8 | Information security in project management | Yes | Features handle tenant and buyer data | Partial |
| 5.9 | Inventory of information and other associated assets | Yes | Basis for risk assessment | Partial |
| 5.10 | Acceptable use of information and other associated assets | Yes | Staff handle customer data | Org action |
| 5.11 | Return of assets | Yes | Offboarding | Org action |
| 5.12 | Classification of information | Yes | Differing sensitivity of data held | Partial |
| 5.13 | Labelling of information | Yes | Supports classification | Partial |
| 5.14 | Information transfer | Yes | Share emails, APIs, MCP | Partial |
| 5.15 | Access control | Yes | Multi-tenant SaaS (R01) | Implemented (code) |
| 5.16 | Identity management | Yes | Customer and workforce identities | Partial |
| 5.17 | Authentication information | Yes | Passwords, MFA, API keys, tokens (R02, R03) | Implemented (code) |
| 5.18 | Access rights | Yes | Provisioning and review | Partial |
| 5.19 | Information security in supplier relationships | Yes | Service depends on cloud vendors | Partial |
| 5.20 | Addressing information security within supplier agreements | Yes | DPAs with subprocessors | Org action |
| 5.21 | Managing information security in the ICT supply chain | Yes | npm dependency risk (R09) | Partial |
| 5.22 | Monitoring, review and change management of supplier services | Yes | Vendor changes affect the service | Org action |
| 5.23 | Information security for use of cloud services | Yes | Entire service is cloud-hosted | Partial |
| 5.24 | Information security incident management planning and preparation | Yes | Incident readiness | Partial |
| 5.25 | Assessment and decision on information security events | Yes | Triage | Org action |
| 5.26 | Response to information security incidents | Yes | Containment and notification | Org action |
| 5.27 | Learning from information security incidents | Yes | Prevent recurrence | Org action |
| 5.28 | Collection of evidence | Yes | Legal and contractual claims | Partial |
| 5.29 | Information security during disruption | Yes | Maintain security in outages (R07) | Org action |
| 5.30 | ICT readiness for business continuity | Yes | Availability commitments (R07, R08) | Partial |
| 5.31 | Legal, statutory, regulatory and contractual requirements | Yes | GDPR, UK GDPR, KVKK, US state laws, contracts | Partial |
| 5.32 | Intellectual property rights | Yes | Open-source licences, customer content | Org action |
| 5.33 | Protection of records | Yes | Audit logs and ISMS records | Partial |
| 5.34 | Privacy and protection of PII | Yes | Processes account and buyer PII | Partial |
| 5.35 | Independent review of information security | Yes | Required assurance | Org action |
| 5.36 | Compliance with policies, rules and standards for information security | Yes | Verify policies are followed | Org action |
| 5.37 | Documented operating procedures | Yes | Repeatable operations | Partial |

## 6 People controls

| ID | Control | Applicable | Justification | Status |
|---|---|---|---|---|
| 6.1 | Screening | Yes | Staff have production access (R10) | Org action |
| 6.2 | Terms and conditions of employment | Yes | Contractual security duties | Org action |
| 6.3 | Information security awareness, education and training | Yes | Phishing, secure coding | Org action |
| 6.4 | Disciplinary process | Yes | Enforce policy | Org action |
| 6.5 | Responsibilities after termination or change of employment | Yes | Ongoing confidentiality | Org action |
| 6.6 | Confidentiality or non-disclosure agreements | Yes | Customer data confidentiality | Org action |
| 6.7 | Remote working | Yes | Staff work remotely | Org action |
| 6.8 | Information security event reporting | Yes | Internal and external reporting | Partial |

## 7 Physical controls

| ID | Control | Applicable | Justification | Status |
|---|---|---|---|---|
| 7.1 | Physical security perimeters | Yes | Inherited from Vercel/Neon/AWS data centres | Org action (inherited) |
| 7.2 | Physical entry | Yes | Inherited | Org action (inherited) |
| 7.3 | Securing offices, rooms and facilities | No | No company premises hold in-scope assets [DECISION] | N/A |
| 7.4 | Physical security monitoring | Yes | Inherited | Org action (inherited) |
| 7.5 | Protecting against physical and environmental threats | Yes | Inherited | Org action (inherited) |
| 7.6 | Working in secure areas | No | No company-operated secure areas [DECISION] | N/A |
| 7.7 | Clear desk and clear screen | Yes | Remote laptops display customer data | Org action |
| 7.8 | Equipment siting and protection | Yes | Inherited for servers; home-working guidance for laptops | Org action (inherited) |
| 7.9 | Security of assets off-premises | Yes | All laptops are off-premises | Org action |
| 7.10 | Storage media | Yes | Removable media rules; DC media inherited | Org action |
| 7.11 | Supporting utilities | Yes | Inherited | Org action (inherited) |
| 7.12 | Cabling security | Yes | Inherited | Org action (inherited) |
| 7.13 | Equipment maintenance | Yes | Laptop maintenance; servers inherited | Org action |
| 7.14 | Secure disposal or re-use of equipment | Yes | Laptops may hold data; DC disposal inherited | Org action |

## 8 Technological controls

| ID | Control | Applicable | Justification | Status |
|---|---|---|---|---|
| 8.1 | User endpoint devices | Yes | Laptops access production consoles | Org action |
| 8.2 | Privileged access rights | Yes | Admin console, impersonation, infra consoles (R10, R11) | Partial |
| 8.3 | Information access restriction | Yes | Tenant isolation (R01) | Implemented (code) |
| 8.4 | Access to source code | Yes | Source holds security logic | Partial |
| 8.5 | Secure authentication | Yes | Account takeover risk (R02) | Implemented (code) |
| 8.6 | Capacity management | Yes | Availability and cost (R07, R15) | Partial |
| 8.7 | Protection against malware | Yes | Uploads and endpoints | Partial |
| 8.8 | Management of technical vulnerabilities | Yes | Web app and dependencies (R09) | Partial |
| 8.9 | Configuration management | Yes | Security headers, vendor settings | Partial |
| 8.10 | Information deletion | Yes | GDPR storage limitation (R17) | Implemented (code) |
| 8.11 | Data masking | Yes | Replay and secrets display | Implemented (code) |
| 8.12 | Data leakage prevention | Yes | AI-assistant exfiltration (R04) | Partial |
| 8.13 | Information backup | Yes | Data loss (R08) | Partial |
| 8.14 | Redundancy of information processing facilities | Yes | Availability (R07) | Partial |
| 8.15 | Logging | Yes | Detection and evidence | Partial |
| 8.16 | Monitoring activities | Yes | Detection (R19) | Org action |
| 8.17 | Clock synchronization | Yes | Log correlation; inherited from vendors | Org action (inherited) |
| 8.18 | Use of privileged utility programs | Yes | Direct DB tooling | Partial |
| 8.19 | Installation of software on operational systems | Yes | Deploy pipeline integrity | Partial |
| 8.20 | Networks security | Yes | Vendor-managed networks; DB exposure | Partial |
| 8.21 | Security of network services | Yes | TLS, vendor network services | Partial |
| 8.22 | Segregation of networks | Yes | Production vs preview environments | Partial |
| 8.23 | Web filtering | Yes | Reduces malware/phishing on staff laptops | Org action |
| 8.24 | Use of cryptography | Yes | Secrets, tokens, transport | Implemented (code) |
| 8.25 | Secure development life cycle | Yes | In-house development | Partial |
| 8.26 | Application security requirements | Yes | Web app and APIs | Partial |
| 8.27 | Secure system architecture and engineering principles | Yes | Multi-tenant architecture | Implemented (code) |
| 8.28 | Secure coding | Yes | In-house code | Implemented (code) |
| 8.29 | Security testing in development and acceptance | Yes | Regression of security controls | Partial |
| 8.30 | Outsourced development | Yes | Contractors and AI coding assistants may contribute code [DECISION] | Org action |
| 8.31 | Separation of development, test and production environments | Yes | Prevent test access to production data | Partial |
| 8.32 | Change management | Yes | All changes via git | Partial |
| 8.33 | Test information | Yes | No production data in test | Partial |
| 8.34 | Protection of information systems during audit testing | Yes | Pentests and audits touch production | Org action |

## Summary

| Theme | Controls | Applicable | Excluded |
|---|---|---|---|
| 5 Organizational | 37 | 37 | 0 |
| 6 People | 8 | 8 | 0 |
| 7 Physical | 14 | 12 | 2 (7.3, 7.6) |
| 8 Technological | 34 | 34 | 0 |
| **Total** | **93** | **91** | **2** |

## Approval

| Role | Name | Signature / date |
|---|---|---|
| Top management | [OWNER] | [DATE] |
| Security Owner | [OWNER] | [DATE] |

| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft |
