import assert from 'node:assert/strict';
import test from 'node:test';
import {convertScale, fretRows} from '../app/fret-spacing-calculator/measurements.ts';

const near = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

for (const [inches, mm] of [[25.4,645.16], [24.75,628.65], [25.5,647.7]]) {
  test(`${inches} in converts in both directions and all 24 fret distances agree`, () => {
    assert.equal(convertScale(inches,'in','mm'), mm);
    near(convertScale(mm,'mm','in'), inches);
    let roundTrip = inches;
    for (let i = 0; i < 100; i++) {
      roundTrip = convertScale(convertScale(roundTrip,'in','mm'),'mm','in');
    }
    near(roundTrip, inches);

    for (const scale of [inches, mm]) {
      const rows = fretRows(scale,24);
      assert.equal(rows.length,24);
      let remaining = scale;
      for (const row of rows) {
        const next = remaining / 2 ** (1/12);
        near(row.fromNut, scale - next);
        near(row.fromPrevious, remaining - next);
        remaining = next;
      }
      near(rows[11].fromNut, scale / 2);
      near(rows[23].fromNut, scale * 0.75);
    }

    const imperial = fretRows(inches,24);
    const metric = fretRows(mm,24);
    imperial.forEach((row,i) => {
      near(metric[i].fromNut, row.fromNut * 25.4);
      near(metric[i].fromPrevious, row.fromPrevious * 25.4);
    });
  });
}

test('metric presets and custom scales preserve physical length', () => {
  for (const mm of [650, 628, 643.636, 647.12345]) {
    const inches = convertScale(mm,'mm','in');
    near(inches, mm / 25.4);
    near(convertScale(inches,'in','mm'), mm);
    assert.equal(convertScale(mm,'mm','mm'), mm);
  }
});
