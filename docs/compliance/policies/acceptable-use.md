# Acceptable Use Policy

| Field | Value |
|---|---|
| Document ID | POL-15 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Set the rules for using Dealbeam information, systems and devices.

## 2. Scope

All personnel and all company systems, accounts, devices and data, including
customer data accessed for support.

## 3. Roles

All personnel comply and acknowledge annually; managers ensure their teams
comply; the Security Owner interprets the policy.

## 4. Policy statements

### 4.1 General

1. Use company systems for business purposes; limited personal use is allowed
   if it does not affect security or work.
2. Access only the data you need for an assigned task. Customer data is
   accessed only for support, incident or legal reasons, preferably through
   the audited impersonation feature rather than direct database queries.
3. Do not attempt to bypass security controls, disable MDM or endpoint
   protection, or share credentials.
4. Do not install unapproved software that handles company data or browser
   extensions with broad page access on devices used for production work.
5. Report suspected incidents, phishing and lost devices immediately to
   `security@dealbeam.com`.

### 4.2 Data and AI tools

1. Handle data according to `data-classification-and-handling.md`.
2. Never paste Restricted data (secrets, tokens, keys) anywhere other than its
   approved store.
3. Do not put Confidential data (customer content, buyer data, exports) into
   AI assistants, translation tools or other SaaS unless the tool is on the
   approved list for that class (`ai-usage-and-llm-security.md`).
4. Do not forward company or customer data to personal accounts.

### 4.3 Clear desk and screen

Lock the screen when leaving the device; automatic lock <= 5 minutes. Do not
display customer data in public places or on shared screens unnecessarily.

### 4.4 Remote working

Work on managed devices; use trusted networks or a hotspot (public Wi-Fi only
with all traffic over HTTPS/TLS; company VPN not required because all systems
are SaaS over TLS [DECISION]); keep devices physically secure; do not let
others use work devices; prevent shoulder-surfing.

### 4.5 Email and communications

Treat unexpected links and attachments with suspicion; verify payment or
credential requests out-of-band; do not use personal messaging for Restricted
or Confidential data.

### 4.6 Monitoring

Company systems may be logged and monitored for security purposes, in line
with applicable law and the employee privacy notice.

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually.

## 7. Mapping

ISO/IEC 27001 Annex A 5.10, 6.7, 7.7, 8.1. SOC 2 CC1.1, CC2.2.

## Acknowledgment

I have read and will comply with this policy.
Name: ________ Signature: ________ Date: ________

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
