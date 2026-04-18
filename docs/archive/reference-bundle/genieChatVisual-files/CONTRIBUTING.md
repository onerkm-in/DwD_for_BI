# Contributing

Thanks for considering a contribution. This document covers what you need to know before submitting code.

## Developer Certificate of Origin (DCO)

**All contributions must be signed off.** This is how you attest that you have the right to contribute the code.

The DCO is a simple statement (full text at [developercertificate.org](https://developercertificate.org/)) that you are legally entitled to submit the code, either because you wrote it, or because you received it under a compatible license, and that you agree to license your contribution under the project's MIT License.

### How to sign off

When committing, use the `-s` flag:

```bash
git commit -s -m "Your commit message"
```

This adds a line to your commit:

```
Signed-off-by: Your Name <your.email@example.com>
```

If you forget, amend the last commit:

```bash
git commit --amend -s
```

Or rebase and sign a range of commits:

```bash
git rebase --signoff HEAD~N
```

### CI enforcement

Pull requests with unsigned commits will fail the DCO check. Fix by signing off and force-pushing.

## Before you start

1. **Check existing issues and PRs** — your idea may already be in flight
2. **For large changes, open an issue first** — align on approach before writing code
3. **Small, focused PRs merge fastest** — one concern per PR

## Code standards

### TypeScript

- Strict mode — no `any` types unless genuinely unavoidable, and commented if so
- Every non-obvious block commented with `// WHY: explanation`
- Follow existing naming conventions — don't mix camelCase with snake_case

### Visual code (the `.pbiviz`)

- **XMLHttpRequest only** — never `fetch()`. Power BI Desktop blocks `fetch()` from visual iframes.
- **No external npm packages** — only the Power BI visuals SDK and React (already installed)
- **All colors via CSS custom properties** — never hardcode hex in TSX/JSX
- **LESS for styles** — no CSS-in-JS, no Tailwind
- **No organization-specific values** — no names, emails, URLs, or brand colors committed to source

### Proxy code (the Node.js server)

- **Zero external dependencies** — Node.js built-ins only (`http`, `https`, `fs`, `path`, `url`)
- **Explicit error handling** — no swallowed exceptions; every failure path logged
- **Secrets never logged** — tokens, PATs, and authorization headers must be redacted

## Pull request process

1. Fork the repo and create a branch from `main`
2. Make your changes with signed-off commits
3. Run linting and verify the visual builds:
   ```bash
   cd genieChatVisual
   npm run lint
   npm run package
   ```
4. Open a PR with:
   - Clear description of what changed and why
   - Link to any related issue
   - Screenshots or GIFs if you changed UI
   - Test steps reviewers should run
5. Respond to review feedback in a timely manner
6. Once approved and CI passes, a maintainer will merge

## What we will not accept

- Contributions without DCO sign-off
- Code that adds organization-specific references (names, brand colors, hardcoded URLs)
- Features that increase attack surface without compensating security controls
- New npm dependencies without a compelling justification
- Breaking changes to the Genie API client without a clear migration path
- Cosmetic refactors that shuffle code without improving anything measurable

## Reporting issues

- **Bugs:** Open an issue with steps to reproduce, expected vs actual behavior, and environment details
- **Features:** Open an issue describing the use case first — don't write code until we've agreed on approach
- **Security:** See [SECURITY.md](./SECURITY.md) — do not open public issues for vulnerabilities
- **Questions:** Use GitHub Discussions if enabled, otherwise open an issue labeled "question"

## Code of conduct

This project follows the [Contributor Covenant](https://www.contributor-covenant.org/) Code of Conduct. By participating, you agree to abide by its terms. See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## Attribution and credit

Contributors are credited in release notes and, where appropriate, in individual commit messages. By contributing, you agree to be credited under the name and email in your sign-off line. If you prefer a different attribution, note it in your PR description.

## License

By contributing, you agree that your contributions will be licensed under the MIT License (see [LICENSE](./LICENSE)). You retain copyright to your contribution; the MIT License grants others the rights described therein.
