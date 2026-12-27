import { expect, test } from 'vitest';
import { antworten, faelle } from './faelle.ts';

const alle = antworten();
for (const [regel, liste] of Object.entries(alle)) {
  liste.forEach((ist, i) => {
    const f = (faelle as unknown as Record<string, Record<string, unknown>[]>)[regel]![i]!;
    test(`${regel}: ${f.fall}`, () => {
      if (f.absage) {
        expect(ist).toMatchObject({ absage: f.absage });
        if (f.text) expect(ist).toMatchObject({ text: f.text });
        if (f.mehr) expect(ist).toMatchObject({ mehr: f.mehr });
      } else expect(ist).toEqual({ ergebnis: regel === 'code' ? { code: f.ergebnis, form: f.form } : f.ergebnis });
    });
  });
}
