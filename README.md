# NIS2 / § 32 BSIG Incident Tabletop-Drill & Clock Gate — Zero-Egress GitHub Action & CLI

[![CI — NIS2 / § 32 BSIG Incident Drill Action](https://github.com/Liebreich-Software/nis2-bsig32-drill-action/actions/workflows/ci.yml/badge.svg)](https://github.com/Liebreich-Software/nis2-bsig32-drill-action/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![GitHub Marketplace](https://img.shields.io/badge/GitHub%20Marketplace-Install%20Action-238636.svg)](https://github.com/marketplace/actions/nis2-32-bsig-incident-drill-24h-72h-1m-gate)

> **German `§ 32 BSIG` (`NIS2UmsuCG`, in Force Since 06.12.2025) & EU `NIS2 Art. 23` Automated Tabletop-Drill CI Gate**
> Run auditable ISO-27001 / NIS2 incident response drills inside your CI pipeline with **exact statutory `24h` Frühwarnung · `72h` Zwischenmeldung · `1-Month` Abschlussbericht** clocks (`Europe/Berlin` MEZ/MESZ + UTC, leap-year & month-end clamped), **BSI-Portal JSON**, **OWASP CWE-1236 safe CSV**, and **local SHA-256 evidence digest** — **100% zero-egress Node.js 20**, **0 runtime npm dependencies**.

- **Interaktiver Zero-Egress §-32-BSIG 24h-Meldegenerator (`connect-src 'none'`):** [liebreichsoftware.com/de/nis2-24h-bsi-meldung-generator/](https://liebreichsoftware.com/de/nis2-24h-bsi-meldung-generator/)
- **§ 38 BSIG & EU AI Act Art. 4 Geschäftsleiter-Pflichtschulung inkl. `6/6` Live-Audio-Modulen (`199 €` / `490 €` / `1.490 €` · Endpreise gemäß § 19 UStG):** [liebreichsoftware.com/de/nis2-geschaeftsleiter-schulung-nachweis/](https://liebreichsoftware.com/de/nis2-geschaeftsleiter-schulung-nachweis/)

---

## Quick Start (GitHub Actions)

```yaml
name: NIS2 / § 32 BSIG Tabletop Drill Evidence

on:
  workflow_dispatch:
  push:
    paths: ["security/nis2-drills/**"]

jobs:
  bsig32-drill:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Validate § 32 BSIG Incident Drill & Emit SHA-256 BSI Evidence
        id: drill
        uses: Liebreich-Software/nis2-bsig32-drill-action@v1
        with:
          input-file: examples/ransomware_drill_pass.json
          output-dir: nis2-bsig32-drill
          fail-on-overdue: "true"
          fail-on-incomplete: "true"

      - name: Archive Auditable Drill Evidence (ISO-27001 / BSI)
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: nis2-bsig32-drill-evidence
          path: nis2-bsig32-drill/
```

---

## Local CLI Usage (Zero Network, Zero Install)

```bash
# Run 100% complete ransomware tabletop drill (exits 0 + emits BSI JSON, CSV & SHA-256)
node src/cli.js --input examples/ransomware_drill_pass.json --now-utc "2026-12-30T04:00:00Z"

# Verify fail-closed RED CI gate on breached 24h/72h SLA or missing mandatory § 32 fields (exits 1)
node src/cli.js --input examples/breached_sla_incomplete_drill.json --now-utc "2026-12-30T04:00:00Z"
```

---

## Security & Legal Notice

- **Zero Egress & Strict Workspace Jail (`fs.realpathSync`):** `0` runtime npm deps, `0` outbound network calls, blocks `..` traversal and symlink escapes (`exit 2`). Sensitive IOCs and incident details never leave your runner.
- Technische Protokollierung und Fristenberechnung — **keine Rechtsberatung gemäß § 2 RDG**. Licensed under [Apache-2.0](LICENSE).

---

## Enterprise Security, Zero-Egress Trust Pack & B2B Partner Kit

- **Security & Disclosure Policy:** [SECURITY.md](SECURITY.md) (`support@liebreichsoftware.com` · `<= 24h` acknowledgment / `<= 72h` triage SLA)
- **Art. 28 GDPR AVV & Zero-Egress Security Pack (PDF):** [liebreich-zero-egress-security-avv-2027.pdf](https://liebreichsoftware.com/assets/docs/liebreich-zero-egress-security-avv-2027.pdf)
- **Enterprise CAIQ-Lite v4.0.3 Security Questionnaire (PDF):** [liebreich-enterprise-caiq-lite-2027.pdf](https://liebreichsoftware.com/assets/docs/liebreich-enterprise-caiq-lite-2027.pdf)
- **CycloneDX 1.5 Portfolio SBOM Index (JSON):** [liebreich-sbom-index-2027.json](https://liebreichsoftware.com/assets/docs/liebreich-sbom-index-2027.json)
- **B2B2B Agency, Steuerberater & ERP White-Label Partner Kit (PDF):** [liebreich-b2b2b-agency-api-partner-kit-2027.pdf](https://liebreichsoftware.com/assets/docs/liebreich-b2b2b-agency-api-partner-kit-2027.pdf)
- **Trust Center & Pricing:** [liebreichsoftware.com/trust/](https://liebreichsoftware.com/trust/) · [liebreichsoftware.com/pricing/](https://liebreichsoftware.com/pricing/)

© 2027 Liebreich Software. All rights reserved.
