/* Liebreich Software — § 32 BSIG (NIS2) 24h / 72h / 1-Monat BSI-Meldegenerator Engine
 * 100% Local Browser RAM (connect-src 'none'), zero network calls, zero external deps.
 * Dual Browser (window.Bsig32Engine) & Node.js (module.exports) UMD module. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Bsig32Engine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var HOUR_MS = 3600 * 1000;
  var ENTITY_CLASSES = {
    besonders_wichtig: {
      id: 'besonders_wichtig',
      label: 'Besonders wichtige Einrichtung (§ 28 Abs. 1 BSIG)',
      basis: '§ 28 Abs. 1 i.V.m. § 32 BSIG (NIS2UmsuCG)'
    },
    wichtig: {
      id: 'wichtig',
      label: 'Wichtige Einrichtung (§ 28 Abs. 2 BSIG)',
      basis: '§ 28 Abs. 2 i.V.m. § 32 BSIG (NIS2UmsuCG)'
    }
  };

  var SECTORS = [
    'Energie / Strom / Wärme',
    'Transport & Verkehr',
    'Bank- & Finanzmarktinfrastruktur',
    'Gesundheitswesen',
    'Trinkwasser / Abwasser',
    'Digitale Infrastruktur / Managed Services / Rechenzentren',
    'Verarbeitendes Gewerbe / Maschinenbau / Automotive',
    'Chemie / Lebensmittel / Forschung',
    'Post- & Kurierdienste / Abfallwirtschaft',
    'Sonstiger regulierter Sektor nach Anlage 1/2 BSIG'
  ];

  function pad2(n) {
    return n < 10 ? '0' + String(n) : String(n);
  }

  function addCalendarMonthUtc(dateObj) {
    var y = dateObj.getUTCFullYear();
    var m = dateObj.getUTCMonth();
    var d = dateObj.getUTCDate();
    var hh = dateObj.getUTCHours();
    var mm = dateObj.getUTCMinutes();
    var ss = dateObj.getUTCSeconds();
    var ms = dateObj.getUTCMilliseconds();

    var targetYear = m === 11 ? y + 1 : y;
    var targetMonth = (m + 1) % 12;
    var lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    var clampedDay = Math.min(d, lastDayOfTarget);

    return new Date(Date.UTC(targetYear, targetMonth, clampedDay, hh, mm, ss, ms));
  }

  function formatBerlinDateTime(dateObj) {
    try {
      var parts = new Intl.DateTimeFormat('de-DE', {
        timeZone: 'Europe/Berlin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short'
      }).formatToParts(dateObj);
      var map = {};
      for (var i = 0; i < parts.length; i++) {
        map[parts[i].type] = parts[i].value;
      }
      var tz = map.timeZoneName || 'MEZ';
      if (tz === 'GMT+1') tz = 'MEZ';
      if (tz === 'GMT+2') tz = 'MESZ';
      return map.day + '.' + map.month + '.' + map.year + ', ' + map.hour + ':' + map.minute + ' ' + tz;
    } catch (_e) {
      return dateObj.toISOString();
    }
  }

  function parseTimestamp(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var trimmed = raw.trim();
    if (!trimmed) return null;
    var parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return null;
    return parsed;
  }

  function formatRemaining(diffMs) {
    var overdue = diffMs < 0;
    var absMin = Math.floor(Math.abs(diffMs) / 60000);
    var days = Math.floor(absMin / 1440);
    var hours = Math.floor((absMin % 1440) / 60);
    var mins = absMin % 60;
    var label = days > 0
      ? (days + ' T ' + hours + ' Std. ' + mins + ' Min.')
      : (hours + ' Std. ' + mins + ' Min.');
    return {
      overdue: overdue,
      diffMs: diffMs,
      label: overdue ? ('Überfällig seit ' + label) : ('Verbleibend: ' + label)
    };
  }

  function classifyUrgency(diffMs) {
    if (diffMs < 0) return { code: 'OVERDUE', label: 'ÜBERFÄLLIG — sofort melden' };
    if (diffMs <= 4 * HOUR_MS) return { code: 'CRITICAL', label: 'KRITISCH (<= 4 Std.)' };
    if (diffMs <= 24 * HOUR_MS) return { code: 'URGENT', label: 'DRINGEND (<= 24 Std.)' };
    return { code: 'ON_TRACK', label: 'FRIST LÄUFT' };
  }

  function sanitizeCsvCell(val) {
    var s = val == null ? '' : String(val);
    var trimmedStart = s.replace(/^[\u0000-\u0020]+/, '');
    if (/^[=+\-@\t\r]/.test(s) || /^[=+\-@]/.test(trimmedStart)) {
      s = "'" + s;
    }
    if (/[";,\r\n]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function evaluateIncident(input, nowOverride) {
    var now = nowOverride ? parseTimestamp(String(nowOverride)) || new Date(nowOverride) : new Date();
    if (isNaN(now.getTime())) now = new Date();

    var data = input || {};
    var errors = [];
    var missingFields = [];

    var discoveryDate = parseTimestamp(data.discoveryIso);
    if (!discoveryDate) {
      errors.push('Kenntnisnahme-Zeitpunkt (§ 32 Abs. 1 BSIG) fehlt oder ist ungültig.');
    } else if (discoveryDate.getTime() > now.getTime() + 5 * 60 * 1000) {
      errors.push('Kenntnisnahme-Zeitpunkt liegt in der Zukunft — bitte exakten Feststellungszeitpunkt eingeben.');
    }

    var entityInfo = ENTITY_CLASSES[data.entityClass] || null;
    if (!entityInfo) {
      missingFields.push('Einrichtungsklasse (§ 28 BSIG)');
    }

    var companyName = String(data.companyName || '').trim();
    if (!companyName) missingFields.push('Unternehmen / Einrichtung');

    var sector = String(data.sector || '').trim();
    if (!sector) missingFields.push('BSI-Sektor / Branche');

    var reporterName = String(data.reporterName || '').trim();
    if (!reporterName) missingFields.push('Meldeverantwortliche Person (CISO / IT-Leitung / GF)');

    var summary = String(data.summary || '').trim();
    if (summary.length < 15) missingFields.push('Kurzzusammenfassung des Sicherheitsvorfalls (min. 15 Zeichen)');

    var affectedServices = String(data.affectedServices || '').trim();
    if (!affectedServices) missingFields.push('Betroffene Systeme / Dienste');

    var containment = String(data.containment || '').trim();
    if (!containment) missingFields.push('Initiale Eindämmungsmaßnahmen');

    var maliciousSuspected = data.maliciousSuspected === 'yes' || data.maliciousSuspected === true
      ? 'yes'
      : (data.maliciousSuspected === 'no' || data.maliciousSuspected === false ? 'no' : 'unknown');
    var crossBorder = data.crossBorder === 'yes' || data.crossBorder === true
      ? 'yes'
      : (data.crossBorder === 'no' || data.crossBorder === false ? 'no' : 'unknown');
    var customerImpact = Boolean(data.customerImpact);

    var iocsRaw = String(data.iocs || '').trim();
    var rootCause = String(data.rootCause || '').trim();
    var bsiRegId = String(data.bsiRegId || '').trim();
    var incidentRef = String(data.incidentRef || '').trim() || ('INC-' + now.getUTCFullYear() + pad2(now.getUTCMonth() + 1) + pad2(now.getUTCDate()) + '-01');
    var severity = String(data.severity || 'hoch').trim();

    if (errors.length > 0) {
      return {
        valid: false,
        errors: errors,
        missingFields: missingFields,
        completenessPct: 0,
        deadlines: null,
        checklist: [],
        normalized: null
      };
    }

    var d24 = new Date(discoveryDate.getTime() + 24 * HOUR_MS);
    var d72 = new Date(discoveryDate.getTime() + 72 * HOUR_MS);
    var d1m = addCalendarMonthUtc(d72);
    var d30Orient = new Date(d72.getTime() + 30 * 24 * HOUR_MS);

    var rem24 = formatRemaining(d24.getTime() - now.getTime());
    var rem72 = formatRemaining(d72.getTime() - now.getTime());
    var rem1m = formatRemaining(d1m.getTime() - now.getTime());

    var mandatoryTotal = 7;
    var mandatoryDone = Math.max(0, mandatoryTotal - missingFields.length);
    var completenessPct = Math.round((mandatoryDone / mandatoryTotal) * 100);

    var checklist = [
      {
        stage: '24h',
        clause: '§ 32 Abs. 1 Satz 1 Nr. 1 BSIG',
        title: 'Frühwarnung an das BSI (unverzüglich, max. 24 Std.)',
        done: Boolean(companyName && entityInfo && summary.length >= 15 && maliciousSuspected !== 'unknown' && crossBorder !== 'unknown'),
        detail: 'Angabe, ob Verdacht auf rechtswidrige/böswillige Handlung besteht und ob grenzüberschreitende EU-Auswirkungen wahrscheinlich sind.'
      },
      {
        stage: '72h',
        clause: '§ 32 Abs. 1 Satz 1 Nr. 2 BSIG',
        title: 'Zwischenmeldung & erste Bewertung (max. 72 Std.)',
        done: Boolean(affectedServices && containment && iocsRaw.length > 0),
        detail: 'Aktualisierung der Frühwarnung inkl. erster Bewertung von Schweregrad, Auswirkungen und Kompromittierungsindikatoren (IOCs).'
      },
      {
        stage: '1M',
        clause: '§ 32 Abs. 1 Satz 1 Nr. 4 BSIG',
        title: 'Abschlussbericht (spätestens 1 Monat nach 72h-Meldung)',
        done: Boolean(rootCause.length >= 10 && containment),
        detail: 'Ausführliche Beschreibung von Vorfall, Ursache/Bedrohungsart, getroffenen Abhilfemaßnahmen und ggf. grenzüberschreitenden Folgen.'
      },
      {
        stage: 'Kunden',
        clause: '§ 35 BSIG (falls Dienste betroffen)',
        title: 'Benachrichtigung betroffener Dienstempfänger / Kunden',
        done: !customerImpact || Boolean(containment),
        detail: customerImpact
          ? 'Dienstempfänger-Auswirkung markiert: unverzügliche Information über Vorfall und mögliche Gegenmaßnahmen dokumentieren.'
          : 'Derzeit keine externe Dienstempfänger-Auswirkung markiert (bei Lageänderung nachprüfen).'
      }
    ];

    var normalized = {
      schema: 'liebreich.bsig32.incident.v1',
      legal_reference: '§ 32 BSIG n.F. (NIS2UmsuCG, in Kraft seit 06.12.2025) — technische Protokollierung, keine Rechtsberatung gemäß § 2 RDG',
      generated_utc: now.toISOString(),
      incident_ref: incidentRef,
      bsi_registration_id: bsiRegId || 'Noch nachzutragen im BSI-Portal (MUK / Mein Unternehmenskonto)',
      company_name: companyName,
      entity_class: entityInfo ? entityInfo.id : '',
      entity_class_label: entityInfo ? entityInfo.label : 'Nicht gewählt',
      sector: sector,
      reporter_name: reporterName,
      severity: severity,
      discovery_utc: discoveryDate.toISOString(),
      discovery_berlin: formatBerlinDateTime(discoveryDate),
      statutory_flags: {
        suspected_unlawful_or_malicious: maliciousSuspected,
        cross_border_eu_impact: crossBorder,
        customer_service_impact_sec35: customerImpact
      },
      summary: summary,
      affected_services: affectedServices,
      containment_measures: containment,
      iocs: iocsRaw,
      root_cause_preliminary: rootCause
    };

    return {
      valid: true,
      errors: [],
      missingFields: missingFields,
      completenessPct: completenessPct,
      deadlines: {
        stage24h: {
          stage: 'Stufe 1 · 24h-Frühwarnung',
          clause: '§ 32 Abs. 1 Nr. 1 BSIG',
          utc: d24.toISOString(),
          berlin: formatBerlinDateTime(d24),
          remaining: rem24,
          urgency: classifyUrgency(rem24.diffMs)
        },
        stage72h: {
          stage: 'Stufe 2 · 72h-Zwischenmeldung',
          clause: '§ 32 Abs. 1 Nr. 2 BSIG',
          utc: d72.toISOString(),
          berlin: formatBerlinDateTime(d72),
          remaining: rem72,
          urgency: classifyUrgency(rem72.diffMs)
        },
        stage1m: {
          stage: 'Stufe 3 · 1-Monat-Abschlussbericht',
          clause: '§ 32 Abs. 1 Nr. 4 BSIG',
          utc: d1m.toISOString(),
          berlin: formatBerlinDateTime(d1m),
          orient30dUtc: d30Orient.toISOString(),
          orient30dBerlin: formatBerlinDateTime(d30Orient),
          remaining: rem1m,
          urgency: classifyUrgency(rem1m.diffMs)
        }
      },
      checklist: checklist,
      normalized: normalized
    };
  }

  function buildCanonicalPayloadString(report) {
    return JSON.stringify({
      schema: report.normalized.schema,
      incident_ref: report.normalized.incident_ref,
      company_name: report.normalized.company_name,
      entity_class: report.normalized.entity_class,
      sector: report.normalized.sector,
      discovery_utc: report.normalized.discovery_utc,
      stage24h_utc: report.deadlines.stage24h.utc,
      stage72h_utc: report.deadlines.stage72h.utc,
      stage1m_utc: report.deadlines.stage1m.utc,
      statutory_flags: report.normalized.statutory_flags,
      summary: report.normalized.summary,
      affected_services: report.normalized.affected_services,
      containment_measures: report.normalized.containment_measures,
      iocs: report.normalized.iocs
    });
  }

  function computeSha256Hex(text) {
    var str = String(text || '');
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle && typeof TextEncoder !== 'undefined') {
      var bytes = new TextEncoder().encode(str);
      return globalThis.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
        var arr = new Uint8Array(buf);
        var hex = '';
        for (var i = 0; i < arr.length; i++) {
          hex += arr[i].toString(16).padStart(2, '0');
        }
        return hex;
      });
    }
    if (typeof require === 'function') {
      var nodeCrypto = require('crypto');
      return Promise.resolve(nodeCrypto.createHash('sha256').update(str, 'utf8').digest('hex'));
    }
    return Promise.resolve('unavailable-no-webcrypto');
  }

  function buildBsiPortalJson(report, sha256Hex) {
    if (!report || !report.valid) return null;
    return {
      schema: report.normalized.schema,
      zero_egress_proof: 'Generated 100% locally in browser RAM (connect-src none, 0 server transmission)',
      sha256_integrity_digest: sha256Hex || '',
      completeness_pct: report.completenessPct,
      missing_fields: report.missingFields,
      incident: report.normalized,
      deadlines: {
        fruehwarnung_24h: {
          clause: report.deadlines.stage24h.clause,
          deadline_utc: report.deadlines.stage24h.utc,
          deadline_berlin: report.deadlines.stage24h.berlin
        },
        zwischenmeldung_72h: {
          clause: report.deadlines.stage72h.clause,
          deadline_utc: report.deadlines.stage72h.utc,
          deadline_berlin: report.deadlines.stage72h.berlin
        },
        abschlussbericht_1_monat: {
          clause: report.deadlines.stage1m.clause,
          deadline_utc: report.deadlines.stage1m.utc,
          deadline_berlin: report.deadlines.stage1m.berlin,
          orientierung_30_tage_utc: report.deadlines.stage1m.orient30dUtc
        }
      },
      checklist: report.checklist
    };
  }

  function buildSafeCsv(report, sha256Hex) {
    if (!report || !report.valid) return '';
    var n = report.normalized;
    var d = report.deadlines;
    var rows = [
      ['Feld', 'Wert'],
      ['Referenz-ID', n.incident_ref],
      ['Unternehmen / Einrichtung', n.company_name],
      ['Einrichtungsklasse (§ 28 BSIG)', n.entity_class_label],
      ['BSI-Sektor', n.sector],
      ['BSI-Registrierungs-ID', n.bsi_registration_id],
      ['Meldeverantwortliche Person', n.reporter_name],
      ['Schweregrad', n.severity],
      ['Kenntnisnahme (Berlin)', n.discovery_berlin],
      ['Kenntnisnahme (UTC)', n.discovery_utc],
      ['Stufe 1: 24h-Frühwarnung (§ 32 Abs. 1 Nr. 1)', d.stage24h.berlin + ' (' + d.stage24h.utc + ')'],
      ['Stufe 2: 72h-Zwischenmeldung (§ 32 Abs. 1 Nr. 2)', d.stage72h.berlin + ' (' + d.stage72h.utc + ')'],
      ['Stufe 3: 1-Monat-Abschlussbericht (§ 32 Abs. 1 Nr. 4)', d.stage1m.berlin + ' (' + d.stage1m.utc + ')'],
      ['Verdacht rechtswidrig/böswillig', n.statutory_flags.suspected_unlawful_or_malicious],
      ['Grenzüberschreitende EU-Auswirkung', n.statutory_flags.cross_border_eu_impact],
      ['Kunden-/Dienstempfänger-Auswirkung (§ 35 BSIG)', n.statutory_flags.customer_service_impact_sec35 ? 'ja' : 'nein'],
      ['Kurzzusammenfassung', n.summary],
      ['Betroffene Systeme / Dienste', n.affected_services],
      ['Eindämmungsmaßnahmen', n.containment_measures],
      ['Kompromittierungsindikatoren (IOCs)', n.iocs],
      ['Vorläufige Ursache', n.root_cause_preliminary],
      ['Vollständigkeit (%)', String(report.completenessPct)],
      ['Lokaler SHA-256-Nachweis', sha256Hex || '']
    ];
    return rows.map(function (r) {
      return sanitizeCsvCell(r[0]) + ';' + sanitizeCsvCell(r[1]);
    }).join('\r\n') + '\r\n';
  }

  function toLocalDatetimeInputValue(dateObj) {
    return (
      dateObj.getFullYear() + '-' +
      pad2(dateObj.getMonth() + 1) + '-' +
      pad2(dateObj.getDate()) + 'T' +
      pad2(dateObj.getHours()) + ':' +
      pad2(dateObj.getMinutes())
    );
  }

  function getDemoRansomwareDrill(nowOverride) {
    var now = nowOverride ? new Date(nowOverride) : new Date();
    var disc = new Date(now.getTime() - (4 * HOUR_MS + 15 * 60 * 1000));
    return {
      incidentRef: 'BSIG32-DRILL-2026-01',
      bsiRegId: 'BSI-MUK-DEMO-88412',
      companyName: 'Musterbau Präzisionstechnik GmbH (Synthetische Übung)',
      entityClass: 'wichtig',
      sector: SECTORS[6],
      reporterName: 'Dr. Markus Beispiel (IT-Leitung / ISB)',
      severity: 'kritisch',
      discoveryIso: disc.toISOString(),
      discoveryLocalInput: toLocalDatetimeInputValue(disc),
      maliciousSuspected: 'yes',
      crossBorder: 'yes',
      customerImpact: true,
      summary: 'Um 06:40 Uhr wurden verschlüsselte Dateien (.locked) auf zwei internen Dateiservern sowie fehlgeschlagene SMB-Anmeldungen festgestellt. Produktions-ERP läuft isoliert weiter; Kundenportal für Bestellungen aus DE/AT/NL vorsorglich in Wartungsmodus versetzt.',
      affectedServices: 'Dateiserver FS-01/FS-02 (Fertigungszeichnungen), B2B-Kundenportal (DE/AT/NL), Active-Directory-Domänencontroller in Forensik-Prüfung',
      containment: 'Netzwerksegmentierung um 06:55 Uhr aktiviert, kompromittiertes VPN-Dienstkonto gesperrt, unveränderliche Offline-Backups (Immutable Snapshot) verifiziert, Incident-Response-Dienstleister alarmiert.',
      iocs: 'Quell-IP (RFC 5737 Demo): 198.51.100.42 | Verdächtiger Dienst: svc_backup_sync.exe | SHA-256 (Demo): e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      rootCause: 'Erster Verdacht: Kompromittierte VPN-Zugangsdaten ohne FIDO2-MFA bei einem externen Wartungskonto (forensische Bestätigung für 72h-Meldung läuft).'
    };
  }

  return {
    ENTITY_CLASSES: ENTITY_CLASSES,
    SECTORS: SECTORS,
    addCalendarMonthUtc: addCalendarMonthUtc,
    formatBerlinDateTime: formatBerlinDateTime,
    sanitizeCsvCell: sanitizeCsvCell,
    evaluateIncident: evaluateIncident,
    buildCanonicalPayloadString: buildCanonicalPayloadString,
    computeSha256Hex: computeSha256Hex,
    buildBsiPortalJson: buildBsiPortalJson,
    buildSafeCsv: buildSafeCsv,
    toLocalDatetimeInputValue: toLocalDatetimeInputValue,
    getDemoRansomwareDrill: getDemoRansomwareDrill
  };
});
