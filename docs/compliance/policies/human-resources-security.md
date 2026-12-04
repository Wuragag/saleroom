# Human Resources Security Policy

| Field | Value |
|---|---|
| Document ID | POL-14 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] with HR / People lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Ensure that personnel understand their security responsibilities, are suitable
for their roles, and that access and obligations are handled at joining,
changing role and leaving.

## 2. Scope

Employees, contractors, interns and temporary staff with access to in-scope
systems or Confidential data.

## 3. Roles

People lead runs hiring and offboarding; managers confirm access needs;
Security Owner runs training and tracks completion.

## 4. Policy statements

### 4.1 Screening

Before access to production or Confidential data, and where permitted by local
law: identity verification, right-to-work check, reference check, and a
background check proportionate to the role (criminal record check for roles
with production admin access) [DECISION]. Results are recorded (not the
details) in the personnel file.

### 4.2 Terms and conditions

Employment and contractor agreements include confidentiality, IP assignment,
acceptable use, security duties, and consequences of violations. NDAs are
signed before access. Policies are acknowledged at onboarding.

### 4.3 Awareness and training

| Training | Audience | When |
|---|---|---|
| Security and privacy awareness (phishing, passwords/MFA, data handling, incident reporting, AI tool rules) | Everyone | Within 30 days of joining, then annually |
| Secure coding (OWASP Top 10, OWASP LLM Top 10, this codebase's rules in `CLAUDE.md`) | Engineers | Within 30 days, then annually |
| Incident response roles | On-call and IR roles | Annually via tabletop |
| Privacy (GDPR/KVKK) | Staff handling personal data or DSARs | Annually |

Completion is recorded with date and content version. Phishing simulations
[DECISION: twice a year].

### 4.4 Onboarding checklist

Contract and NDA signed; screening complete; IdP account with MFA; managed
device enrolled; access granted per role (`access-control-policy.md`); policies
acknowledged; training scheduled.

### 4.5 Offboarding and role change

1. Manager or People lead notifies the Security Owner before or on the last day.
2. **All access is removed within 24 hours** (immediately for involuntary
   termination), including vendor consoles, GitHub, Dealbeam admin flag and
   any personal API keys; shared secrets known to the person are rotated where
   warranted.
3. Company devices and data are returned; devices wiped.
4. The person is reminded of continuing confidentiality obligations.
5. The checklist is signed off and retained.

On role change, access is re-evaluated within 5 business days.

### 4.6 Disciplinary process

Breaches of security policies are handled through a fair, documented
disciplinary process proportionate to the severity and intent, consistent with
employment law.

### 4.7 Remote working

Covered in `acceptable-use.md` §4.4.

## 5. Exceptions

Where law prohibits a screening step, it is skipped and recorded.

## 6. Review

Annually.

## 7. Mapping

ISO/IEC 27001 Annex A 6.1-6.6, 5.11; clauses 7.2, 7.3. SOC 2 CC1.4, CC1.5,
CC2.2, CC6.2.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
