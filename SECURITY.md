# Security Policy

This policy explains how to report a security vulnerability in Dealbeam and
what you can expect from us.

## Reporting a vulnerability

Email **security@dealbeam.com** with:

- a description of the issue and its impact,
- steps to reproduce (URLs, requests, accounts used),
- any proof-of-concept code or screenshots,
- how you would like to be credited, if at all.

Please do not report vulnerabilities through public GitHub issues, social
media or customer support channels. If you need to send sensitive details
encrypted, ask for a PGP key in your first email [DECISION: publish a key].

Our machine-readable contact file is at `/.well-known/security.txt`
([RFC 9116](https://www.rfc-editor.org/rfc/rfc9116)).

## Scope

In scope:

- The Dealbeam web application at `https://[DOMAIN]` and its subdomains
  operated by us, including the authenticated app, admin console, public deal
  pages (`/p/...`), the REST API (`/api/...`), the MCP endpoint (`/api/mcp`)
  and the OAuth endpoints (`/.well-known/...`, `/oauth/...`, `/api/oauth/...`).
- This source repository.

Out of scope:

- Third-party services we use (Vercel, Neon, Stripe, Resend, Upstash,
  Anthropic, GitHub). Report those to the vendor.
- Content embedded by customers from third parties (YouTube, Vimeo, Loom,
  Google Docs, Airtable, Calendly).
- Denial-of-service or volumetric attacks, load testing, and attacks that
  degrade the service for others.
- Social engineering, phishing or physical attacks against our staff or
  customers.
- Findings without a demonstrable security impact, for example: missing
  headers on non-sensitive pages, clickjacking on pages without sensitive
  actions, self-XSS, logout CSRF, user enumeration through timing alone
  without further impact, reports from automated scanners without validation,
  outdated software versions without a working exploit.
- Rate-limit bypass that requires an unrealistic number of IP addresses.

## Rules of engagement

- Test only against accounts and workspaces you own, or that you created for
  testing. Do not access, modify or delete other users' data. If you
  inadvertently access someone else's data, stop, do not keep a copy, and tell
  us.
- Do not use automated scanning that generates significant traffic.
- Do not exfiltrate more data than needed to show the issue.
- Do not attempt to run up costs (for example AI credits or emails) beyond
  what is needed for a proof of concept, and do not send emails to people who
  have not agreed to receive them.
- Give us reasonable time to fix the issue before any disclosure (see below).

## Safe harbour

If you make a good-faith effort to follow this policy, we will consider your
research authorized, will not pursue or support legal action against you, and
will not report you to law enforcement for that research. If a third party
takes legal action against you for activity that followed this policy, we will
make it known that your actions were authorized by us. This does not authorize
activity that breaks applicable law or violates the rights of others, and it
does not bind third parties.

## Our commitments

| Stage | Target |
|---|---|
| Acknowledge your report | Within 2 business days |
| Initial assessment and severity | Within 5 business days |
| Status updates | At least every 14 days until resolved |
| Fix (after confirmation) | Critical: 7 days; High: 30 days; Medium: 90 days; Low: best effort |

These targets follow our internal vulnerability management policy and are
goals, not contractual guarantees. We will tell you when the issue is fixed and
agree on a disclosure date with you; our default is coordinated disclosure 90
days after the report or when a fix is released, whichever comes first.

We do not currently run a paid bug bounty [DECISION]. We are happy to credit
researchers in release notes or a hall of fame with their permission.

## Supported versions

Dealbeam is a hosted service; only the current production deployment is
supported. Fixes are deployed to production; there are no versioned releases
to patch.
