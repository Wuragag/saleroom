# Risk Management Policy

| Field | Value |
|---|---|
| Document ID | POL-12 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | Top management [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Define how Dealbeam identifies, analyses, evaluates, treats and monitors
information security risks (ISO/IEC 27001 clauses 6.1, 8.2, 8.3; SOC 2 CC3).

## 2. Scope

All assets, processes and vendors in the ISMS scope.

## 3. Roles

| Role | Responsibility |
|---|---|
| Top management | Sets risk appetite; accepts High/Critical residual risks; approves treatment plan |
| Security Owner | Runs the process; maintains `../risk-register.md` |
| Risk owners | Accountable for treating and monitoring assigned risks |

## 4. Policy statements

### 4.1 Method

1. **Identify** risks per asset group and process: threat, vulnerability,
   asset, consequence to confidentiality, integrity or availability. Inputs:
   asset register, data flows, vendor list, incidents, audit and pentest
   findings, threat intelligence, legal changes.
2. **Analyse** each risk with likelihood (1-5) and impact (1-5), as defined in
   `../risk-register.md`. **Score = likelihood x impact**.
3. **Evaluate** against the bands: 1-4 Low, 5-9 Medium, 10-16 High, 20-25
   Critical. Risk appetite [DECISION]: residual Medium or lower is acceptable to
   the risk owner; High or Critical residual requires top-management acceptance
   and a review date.
4. **Treat** with one or more of:
   - **Reduce** (modify): implement controls, chosen with reference to Annex A
     and recorded in the SoA;
   - **Transfer** (share): insurance, contractual transfer to a vendor;
   - **Avoid**: stop the activity or feature;
   - **Accept** (retain): document rationale and approver.
5. **Record** inherent and residual ratings, existing controls with evidence,
   treatment, owner and due date in the register.
6. **Monitor** treatment actions to completion; re-rate after implementation.

### 4.2 Fraud

The assessment explicitly considers fraud (SOC 2 CC3.3): misuse of admin or
impersonation, billing manipulation, abuse of AI credits, insider data theft.

### 4.3 Frequency

Full assessment **annually**; register reviewed **quarterly**; ad hoc
reassessment on triggers (§4.5).

### 4.4 Outputs

Risk register, risk treatment plan, updated SoA, risk-owner approvals of
residual risk. These are inputs to the management review.

### 4.5 Change triggers

Reassess when: a new subprocessor or data category is introduced; a feature
changes authentication, authorization, AI or data sharing; a significant
incident or audit finding occurs; laws or contracts change; the organization
changes materially. This also covers planning of changes to the ISMS itself
(ISO 6.3).

## 5. Exceptions

None: all in-scope risks go through this process.

## 6. Review

Annually.

## 7. Mapping

ISO/IEC 27001 clauses 6.1.1-6.1.3, 6.3, 8.2, 8.3. SOC 2 CC3.1-CC3.4, CC5.1,
CC9.1.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
