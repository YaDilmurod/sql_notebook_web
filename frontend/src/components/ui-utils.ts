export const SPINNER_SVG =
  '<svg class="spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px; margin-right:4px">' +
  '<circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg>';

export function processingHtml(label: string): string {
  return `${SPINNER_SVG} <span style="color:var(--text-muted)">${label}</span>`;
}

export function formatElapsed(ms: number | undefined | null): string {
  const safe = ms ?? 0;
  return safe < 1000 ? `${safe.toFixed(1)}ms` : `${(safe / 1000).toFixed(2)}s`;
}

export function exportButtonsHtml(idx: number): string {
  const svgIcon =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>' +
    '<polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';

  return `<span style="margin-left:auto;display:flex;gap:6px;">
    <button class="sqlnb-export-btn" data-export-type="excel" data-export-idx="${idx}" title="Export" style="padding:4px 6px;">${svgIcon}</button>
  </span>`;
}

export function formatNumber(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str === '' || isNaN(Number(str))) return str;
  const num = Number(str);
  if (!isFinite(num)) return str;

  const isNeg = num < 0;
  const absStr = isNeg ? str.replace(/^-/, '') : str;

  let intPart: string;
  let decPart: string | undefined;

  if (absStr.includes('.')) {
    const parts = absStr.split('.');
    intPart = parts[0];
    const raw = parts[1];
    decPart = raw.length > 2 ? raw.slice(0, 2) : raw;
  } else {
    intPart = absStr;
  }

  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
  const result = decPart !== undefined ? `${grouped}.${decPart}` : grouped;
  return isNeg ? `-${result}` : result;
}

export function formatCompactNumber(value: number): string {
  if (value === null || value === undefined || isNaN(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e9) return (value / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (abs >= 1e6) return (value / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (abs >= 1e3) return (value / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return formatNumber(value);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || bytes === 0) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

export function formatPercentage(value: number, total: number): string {
  if (total === 0 || value == null || total == null) return '0%';
  return (value / total * 100).toFixed(1) + '%';
}

export function oidToType(oid: number): string {
  const map: Record<number, string> = {
    16: 'bool', 17: 'bytea', 18: 'char', 19: 'name', 20: 'int8', 21: 'int2', 23: 'int4',
    25: 'text', 26: 'oid', 28: 'xid', 114: 'json', 142: 'xml',
    700: 'float4', 701: 'float8', 790: 'money',
    1042: 'bpchar', 1043: 'varchar', 1082: 'date', 1083: 'time without time zone',
    1114: 'timestamp without time zone', 1184: 'timestamp with time zone', 1186: 'interval',
    1266: 'time with time zone', 1560: 'bit', 1562: 'varbit',
    1700: 'numeric', 2950: 'uuid', 3802: 'jsonb',
    2249: 'record', 3220: 'pg_lsn', 3614: 'tsvector', 3615: 'tsquery',
    3926: 'int4range', 3927: 'numrange', 2951: '_uuid',
    1009: '_text', 1007: '_int4', 1016: '_int8', 1021: '_float4', 1022: '_float8',
  };
  return map[oid] || (oid > 10000 ? 'custom' : `type:${oid}`);
}

export function parseQualifiedName(name: string): string[] {
  const parts: string[] = [];
  const regex = /"([^"]*(?:""[^"]*)*)"|([^.]+)/g;
  let match;
  while ((match = regex.exec(name)) !== null) {
    if (match[1] !== undefined) {
      parts.push(match[1].replace(/""/g, '"'));
    } else if (match[2] !== undefined) {
      const trimmed = match[2].trim();
      if (trimmed) parts.push(trimmed);
    }
  }
  return parts;
}

export function getSafeQualifiedName(name: string): string {
  const parts = parseQualifiedName(name);
  return parts.map(p => `"${p.replace(/"/g, '""')}"`).join('.');
}
