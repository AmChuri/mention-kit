# Security policy

## Supported versions

| Version | Supported          |
| ------- | ------------------ |
| 0.6.x   | Yes                |
| < 0.6   | No — please update |

0.6.0 fixed mention spoofing through pasted HTML, a regular-expression
denial of service in color validation, and an unvalidated color path in the
suggestion dropdown. See [CHANGELOG.md](./CHANGELOG.md).

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through a GitHub security advisory:
https://github.com/amchuri/mention-kit/security/advisories/new

Include:

- the affected version,
- a minimal reproduction (code or steps),
- the impact you expect (for example XSS, mention spoofing, denial of service).

This is a small open-source project maintained in spare time. I aim to
acknowledge a report within 7 days and to share a fix plan or a decision after
that. Fixes are released as a new patch or minor version and credited in the
changelog unless you ask not to be named.

## Scope

In scope: code in this repository that ships in the npm package
(`@cursortag/mention-kit`): the editor, the renderers, hovercards, theming, and
the React and Vue bindings.

Out of scope: the demo site, examples, and development dependencies that do
not ship in the package. Data you pass in (user names, avatars, ids) is your
application's responsibility to validate on the server.
