# Disclaimer

**Please read this document carefully before using, deploying, or distributing this software.**

This project is an open-source Power BI custom visual that integrates with Databricks Genie, an AI service that translates natural-language questions into SQL queries. The following disclaimers are important for both deployers (organizations installing the visual) and end users (people asking questions through the visual).

## 1. No warranty

This software is provided "AS IS" without warranty of any kind, as detailed in the LICENSE file. The authors and contributors make no guarantees regarding:

- **Correctness of output** — AI-generated answers, insights, SQL queries, charts, or recommendations may be incorrect, misleading, or hallucinated
- **Availability or uptime** — This project has no SLA, no guaranteed support, and may fail at any time
- **Security** — While the project aims to follow security best practices, users are responsible for their own security review before deployment
- **Fitness for a particular purpose** — This software is a general-purpose tool; it has not been certified for any specific industry, regulated use case, or compliance framework

## 2. AI-generated content

This software uses Large Language Model (LLM) technology via Databricks Genie. AI-generated output carries inherent risks:

- **Hallucinations** — AI may state plausible-sounding information that is factually incorrect
- **Bias** — AI output may reflect biases in training data or model design
- **Confidence mismatch** — AI often presents uncertain answers with high confidence
- **Context limitations** — AI may miss nuances the user considered obvious

**No decision with material consequences — financial, medical, legal, employment, or otherwise — should be made based solely on output from this tool.** Always verify critical information against authoritative sources before acting.

## 3. Data flow and privacy

This visual transmits data between multiple parties:

- **Power BI (Microsoft)** — hosts the visual and provides data context
- **Databricks Genie** — receives prompts and returns AI-generated answers
- **Underlying LLM providers** — Databricks Genie is powered by third-party AI models; your prompts and data may pass through those providers per Databricks' own terms
- **The proxy server** — deployers host their own proxy; it may log traffic for diagnostic purposes

**Data that leaves your boundary:** The visual sends prompt context to Databricks. This context can include filter values from your Power BI report. If those filters contain personal data, trade secrets, or regulated information, that data is being processed by Databricks and its sub-processors.

**This project does not provide:**
- A Data Processing Agreement (DPA)
- A Business Associate Agreement (BAA) for HIPAA
- Any contractual relationship between the project authors and end users

**The deployer (your organization) is responsible for:**
- Reviewing Databricks' and Microsoft's data handling terms
- Ensuring all required agreements are in place for your use case
- Determining whether this tool is appropriate for the data types you will use it with
- Obtaining necessary user consents under applicable law (GDPR, CCPA, HIPAA, PIPEDA, LGPD, etc.)
- Maintaining audit logs and compliance documentation

## 4. Regulated industries

**This tool is not certified for use in regulated industries.** If you operate in any of the following contexts, conduct a full compliance review before deployment:

- Financial services (SOX, MiFID II, Basel III, GLBA)
- Healthcare (HIPAA in US, GDPR Article 9 in EU, equivalent laws elsewhere)
- Government or public sector (FedRAMP, IL-series, Common Criteria)
- Critical infrastructure (NIS2 in EU, equivalent)
- Education (FERPA in US, equivalent student-data laws)
- Children's data (COPPA, age-appropriate design codes)

In these contexts, AI-assisted analytics often require human-in-the-loop review, audit trails, explainability documentation, and explicit regulatory sign-off that this project does not provide by default.

## 5. Third-party trademarks and non-affiliation

- **Power BI** and **Microsoft** are trademarks of Microsoft Corporation
- **Databricks** and **Genie** are trademarks of Databricks Inc
- This project is an independent open-source effort and is **not affiliated with, endorsed by, sponsored by, or officially connected to** Microsoft or Databricks in any way
- References to these products in this project are for technical interoperability purposes only

If you are Microsoft or Databricks and have trademark concerns, please open an issue on the project repository.

## 6. Contributions and intellectual property

- Contributors to this project do so under the terms described in CONTRIBUTING.md
- By submitting code, contributors attest that they have the right to contribute it under the project's license
- The project authors do not claim ownership over contributors' work — copyright is retained by respective authors under the LICENSE's terms

## 7. Modifications and derivatives

Per the MIT License, you are free to modify this software and use it internally or in derivative works. If you do:

- You retain the obligation to include the original copyright and license text
- You assume responsibility for your modifications — the original authors are not liable for behavior introduced by your changes
- You may not represent that your modified version is endorsed by the original project or authors

## 8. Limitation of liability

To the maximum extent permitted by applicable law, the authors, contributors, and maintainers of this project shall not be liable for any direct, indirect, incidental, special, consequential, or exemplary damages (including but not limited to procurement of substitute goods or services, loss of use, data, or profits, or business interruption) arising from the use of, inability to use, or misuse of this software — even if advised of the possibility of such damages.

## 9. Reporting issues

- **Bugs and feature requests:** Open an issue on the project repository
- **Security vulnerabilities:** See SECURITY.md for private disclosure process — do not post security issues publicly
- **Legal or trademark concerns:** Open an issue labeled "legal" or contact the maintainer directly

## 10. Acceptance

By using, deploying, modifying, or distributing this software, you acknowledge that you have read and understood this disclaimer, and you agree to use the software at your own risk and in compliance with all applicable laws and regulations.

---

*Last updated: <YYYY-MM-DD>. This disclaimer may be updated without notice; the latest version lives in the project repository.*
