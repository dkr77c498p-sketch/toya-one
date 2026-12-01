const assert = require('node:assert/strict');
const engine = require('../docs/subcontract-outsource.js');

const priced = {
  name: '外注：内装解体',
  company: '協力会社A',
  qty: '2',
  unit: '人工',
  price: '60000',
  isWaste: false
};
let result = engine.normalizeItem(priced);
assert.equal(result.ok, true);
assert.equal(priced.name, '外注：内装解体');
assert.equal(priced.company, '協力会社A');
assert.equal(priced.qty, '2');
assert.equal(priced.unit, '人工');
assert.equal(priced.price, '60000');

const employeePending = {
  name: '外注：足場組立',
  company: '協力会社B',
  qty: '1',
  unit: '式',
  price: '',
  isWaste: false
};
result = engine.normalizeItem(employeePending);
assert.equal(result.ok, true);
assert.equal(employeePending.price, '');

assert.equal(engine.normalizeItem({name: '別の経費'}).tagged, false);
assert.equal(engine.normalizeItem({name: '外注：', company: 'A', qty: 1, unit: '式'}).ok, false);
assert.equal(engine.normalizeItem({name: '外注：解体', company: '', qty: 1, unit: '式'}).ok, false);
assert.equal(engine.normalizeItem({name: '外注：解体', company: 'A', qty: 0, unit: '式'}).ok, false);
assert.equal(engine.normalizeItem({name: '外注：解体', company: 'A', qty: 1, unit: '不明'}).ok, false);
assert.equal(engine.normalizeItem({name: '外注：解体', company: 'A', qty: 1, unit: '式', price: '-1'}).ok, false);

console.log('subcontract-outsource tests passed');
