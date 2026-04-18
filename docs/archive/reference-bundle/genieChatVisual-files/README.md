# Genie AI Assistant for Power BI

An open-source Power BI custom visual that embeds AI-powered analytics directly into Power BI reports by integrating with Databricks Genie (natural-language-to-SQL).

> ## ⚠️ Important Notices — Read Before Using
>
> **This software is provided AS IS with no warranty.** See [LICENSE](./LICENSE) and [DISCLAIMER.md](./DISCLAIMER.md) for full terms.
>
> - 🤖 **AI output is not guaranteed accurate.** Verify before acting on any insight, number, or recommendation this tool produces.
> - 🔒 **Your data flows through third-party services.** This visual sends prompt context to Databricks, which may pass it to underlying LLM providers. You are responsible for compliance with your own data protection obligations (GDPR, HIPAA, CCPA, etc.).
> - 🏛️ **Not certified for regulated industries.** Financial services, healthcare, government, and similar domains require additional review this project does not provide.
> - 📋 **Not affiliated with Microsoft or Databricks.** Power BI is a trademark of Microsoft Corporation. Databricks and Genie are trademarks of Databricks Inc.
> - 🛠️ **No SLA, no support guarantee.** Open-source community effort — issues are addressed on a best-effort basis.
>
> **By using this software, you acknowledge you have read and understood [DISCLAIMER.md](./DISCLAIMER.md).**

---

## What it does

...

## Installation

...

## Configuration

...

## Architecture

...

## Known limitations

See [DISCLAIMER.md](./DISCLAIMER.md) for the complete list. Key items:

- Runs in the Power BI iframe sandbox — no clipboard access, no fullscreen, no file system access
- `fetch()` is blocked in Power BI Desktop; uses `XMLHttpRequest` only
- Requires a proxy server for CORS reasons in Power BI Service deployments
- AI insights can be incorrect; all output should be verified

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). All contributors must sign off commits per the Developer Certificate of Origin.

## Security

Please report security vulnerabilities privately per [SECURITY.md](./SECURITY.md) — do not open public issues for security concerns.

## License

This project is licensed under the MIT License — see [LICENSE](./LICENSE) for details.

## Third-party dependencies

Full license manifest for all dependencies is available in [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) (regenerated on each release).

## Acknowledgments

This project is not affiliated with, endorsed by, or officially connected to Microsoft, Databricks, or any organization whose product names may appear herein. Product names are used only to describe technical interoperability.
