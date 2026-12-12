/** CSV « Excel français » : séparateur point-virgule, BOM UTF-8, champs échappés. */
export function versCsv(entetes: string[], lignes: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [entetes, ...lignes].map((l) => l.map(esc).join(';')).join('\r\n') + '\r\n';
}
