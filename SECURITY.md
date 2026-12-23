# Security policy

## Reporting a vulnerability

Please avoid posting exploit details, private logs, real meal photographs or credentials in a public issue. If the repository owner has enabled GitHub private vulnerability reporting, use the Security tab. Otherwise request a private contact channel before sharing sensitive details.

Helpful reports describe the version, Android version, reproduction steps with fictional data, affected behavior and expected behavior. Do not include an exported diary.

## Maintainer checklist

- Keep signing keys outside the working tree and signing passwords in local environment variables.
- Use GitHub secret scanning and push protection, and inspect all staged changes.
- Use the asset manifest to verify prepared dependencies. Review upstream release notes and vulnerabilities before upgrading or distributing APKs.
- Keep the local menu overlay, downloaded models, build products and diary exports ignored.
- Use a separate emulator or development device for testing new signing identities.

The public source edition underwent a limited secret and personal-data scan, offline JavaScript tests and an asset-preparation check. It has not undergone a full penetration test, a comprehensive dependency vulnerability audit or a complete legal review. The prepared public source should not be represented as security-certified.
