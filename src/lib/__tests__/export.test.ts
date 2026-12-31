import { describe, expect, it } from 'vitest';
import { buildCsv, escapeCsvCell } from '@/lib/export';

describe('CSV export helpers', () => {
  it('escapes commas, quotes, and neutralizes formula injection', () => {
    expect(escapeCsvCell('Elamanchili, AP')).toBe('"Elamanchili, AP"');
    expect(escapeCsvCell('Say "Hi"')).toBe('"Say ""Hi"""');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
  });

  it('builds valid multi-line CSV content', () => {
    const csv = buildCsv(
      ['Code', 'Status', 'Fare'],
      [['DL-123', 'DELIVERED', 40]],
    );
    expect(csv).toBe('Code,Status,Fare\nDL-123,DELIVERED,40');
  });
});
