# Security Policy

- **100% Zero-Egress & Zero Dependencies:** Never transmits incident IOCs, affected infrastructure, or internal reporter details externally.
- **Strict Workspace Path Jail (`fs.realpathSync`):** Fails closed (`exit 2`) on path traversal or symlink escapes outside `$GITHUB_WORKSPACE`.
- **CWE-1236 Safe CSV & Deterministic SHA-256 Digest:** Neutralizes spreadsheet formula triggers and computes a canonical 64-hex SHA-256 evidence digest locally.

Report vulnerabilities to `support@liebreichsoftware.com` (48h acknowledgment).

## Enterprise Trust & Verification Artifacts (2027)

- **Security Contact & SLA:** `support@liebreichsoftware.com` (`<= 24h` acknowledgment / `<= 72h` triage SLA)
- **Art. 28 GDPR AVV & Zero-Egress Security Pack (PDF):** https://liebreichsoftware.com/assets/docs/liebreich-zero-egress-security-avv-2027.pdf
- **Enterprise CAIQ-Lite v4.0.3 Questionnaire (PDF):** https://liebreichsoftware.com/assets/docs/liebreich-enterprise-caiq-lite-2027.pdf
- **CycloneDX 1.5 Portfolio SBOM Index (JSON):** https://liebreichsoftware.com/assets/docs/liebreich-sbom-index-2027.json
- **B2B2B Agency & ERP Partner Kit (PDF):** https://liebreichsoftware.com/assets/docs/liebreich-b2b2b-agency-api-partner-kit-2027.pdf

© 2027 Liebreich Software
