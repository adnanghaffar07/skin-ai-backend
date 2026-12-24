// Self-check for the no-capitals rule: run with `npx tsx src/clara/utils/calmCaps.check.ts`.
import assert from 'node:assert/strict';
import { calmCaps } from './calmCaps';

assert.equal(calmCaps('DRMTLGY'), 'Drmtlgy');
assert.equal(calmCaps('The INKEY List USA'), 'The Inkey List USA');
assert.equal(calmCaps('HYDRATING FACE WASH SPF 30'), 'Hydrating Face Wash SPF 30');
assert.equal(calmCaps('BarrierIQ™ g(OAT) Cleanser®'), 'BarrierIQ™ g(Oat) Cleanser®');
assert.equal(calmCaps('DOES OILY SKIN REALLY NEED A MOISTURIZER? One of the biggest', true), 'Does oily skin really need a moisturizer? One of the biggest');
for (const same of ['CeraVe', 'EltaMD', 'La Roche-Posay', 'AM Facial Moisturizing Lotion SPF 30', 'Ceramide Complex with N.M.F & A.H.A', 'BHA Liquid Exfoliant 2%', "L'Oreal Paris"]) assert.equal(calmCaps(same), same);
console.log('calmCaps ok');
