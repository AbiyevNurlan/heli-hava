import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMetar, assess, densityAlt, fuel } from './wx.js';
const now = new Date('2026-12-18T16:20:00Z'), lim = { wind: 25, gust: 30, vis: 5000, ceiling: 1500 };

test('real METAR oxunur', () => {
  const m = parseMetar('UBBB 181600Z 32016KT 9999 BKN016 OVC027 05/02 Q1032 NOSIG', now);
  assert.deepEqual([m.wind, m.vis, m.ceiling, m.temp, m.dew, m.qnh], [16, 9999, 1600, 5, 2, 1032]);
});
test('AUTO /// bulud naməlum sayılır', () => {
  const m = parseMetar('UBBF 181600Z AUTO 08002KT 050V110 9999 // ///084/// 03/01 Q1031', now);
  assert.equal(m.cloudKnown, false); assert.equal(m.vis, 9999);
});
test('ildırım, dondurucu yağıntı və aşağı görünüş qırmızıdır', () => {
  const m = parseMetar('UBBB 181600Z 18030G45KT 1200 +TSRA FZFG BKN004CB M01/M01 Q1001', now);
  const r = assess(m, lim);
  assert.equal(r.level, 2); assert.ok(r.reasons.length >= 5);
});
test('məlumat yoxdursa yaşıl deyil', () => assert.ok(assess({ cloudKnown: false }, lim).level >= 1));
test('köhnə METAR sarıdır, yaşıl deyil', () => assert.equal(assess({ age: 90, vis: 9999, wind: 3, cloudKnown: true }, lim).level, 1));
test('hesablamalar', () => { assert.equal(densityAlt(0, 1013.25, 15), 0); assert.equal(fuel(40, 120, false), 120); });
