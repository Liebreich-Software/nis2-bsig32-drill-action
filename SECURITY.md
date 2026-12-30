# Security Policy

- **100% Zero-Egress & Zero Dependencies:** Never transmits incident IOCs, affected infrastructure, or internal reporter details externally.
- **Strict Workspace Path Jail (`fs.realpathSync`):** Fails closed (`exit 2`) on path traversal or symlink escapes outside `$GITHUB_WORKSPACE`.
- **CWE-1236 Safe CSV & Deterministic SHA-256 Digest:** Neutralizes spreadsheet formula triggers and computes a canonical 64-hex SHA-256 evidence digest locally.

Report vulnerabilities to `support@liebreichsoftware.com` (48h acknowledgment).
