# Security Policy

## Reporting a Vulnerability

**Please do not open public issues for security vulnerabilities.** Public disclosure before a fix is available puts users at risk.

### How to report

1. **Email:** Send details to <YOUR_SECURITY_EMAIL> (set up a dedicated address, do not use a personal one)
2. **GitHub Security Advisory:** Use GitHub's private vulnerability reporting feature at `https://github.com/<OWNER>/<REPO>/security/advisories/new`

### What to include

- A clear description of the vulnerability
- Steps to reproduce (proof of concept code if applicable)
- The version or commit hash you tested against
- Your assessment of impact (data exposure, RCE, DoS, etc.)
- Whether you've disclosed this elsewhere
- Whether you'd like to be credited in the fix announcement

### What to expect

- **Acknowledgment** within 72 hours of receipt
- **Initial assessment** within 7 days — we will tell you whether we consider it a vulnerability and our planned response timeline
- **Fix or mitigation** — timeline depends on severity, typically 30-90 days for non-critical issues
- **Coordinated disclosure** — we'll work with you on disclosure timing; default is 90 days from report or at fix release, whichever is sooner

### Safe harbor

We consider security research conducted in accordance with this policy to be authorized and will not pursue legal action against researchers who:

- Report vulnerabilities in good faith
- Do not access, modify, or destroy data beyond what's needed to demonstrate the issue
- Do not disrupt service for other users
- Do not publicly disclose before a fix is available (per the coordinated disclosure timeline above)
- Do not use the vulnerability for malicious purposes

### Out of scope

The following are generally not considered security vulnerabilities for this project:

- **Third-party service issues** — bugs in Databricks Genie, Power BI, or underlying LLMs should be reported to those vendors
- **User-misconfigured deployments** — if the issue requires the deployer to have already exposed credentials or misconfigured CORS, it's a documentation gap, not a vulnerability
- **Social engineering** — we cannot prevent users from being tricked into pasting their Databricks PAT into the wrong UI
- **Rate limiting or denial of service at scale** — the project provides rate limiting guidance but enforcement is the deployer's responsibility

### Scope

**In scope:**

- Code in this repository that ships in the `.pbiviz` or the proxy
- Documentation that could lead users to insecure deployments
- Supply chain issues in direct dependencies

**Not in scope:**

- Third-party forks or modifications
- User deployments of the software (we provide the code; deployers secure their own hosting)
- Issues in Microsoft, Databricks, or other vendor products referenced by this project

## Known security considerations

Users should be aware that this project, by its nature:

- Sends user-entered queries to an external AI service (Databricks Genie)
- Handles credentials (Databricks PAT) that grant access to potentially sensitive data
- Renders AI-generated content that may be manipulated via prompt injection
- Runs inside the Power BI iframe sandbox, inheriting Power BI's security model

See [DISCLAIMER.md](./DISCLAIMER.md) for the deployer's responsibilities around data protection, regulated industries, and compliance.

## Hall of fame

Researchers who have responsibly disclosed vulnerabilities will be credited here (with permission):

<!-- Add names and brief credit as vulnerabilities are resolved -->

*No disclosures to date.*
