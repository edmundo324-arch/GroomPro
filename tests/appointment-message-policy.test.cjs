const test=require('node:test'),assert=require('node:assert/strict');require('./load-ts.cjs');
const {defaultAppointmentMessagePolicy:d,appointmentMessagePolicy,appointmentMessageTimes,messageTimes}=require('../src/lib/appointment-message-policy.ts');
test('factory requests use approved days/times and remain on',()=>{assert.equal(d.enabled,true);assert.deepEqual(d.confirmationTimes,[7,5,3,2].map(daysBefore=>({daysBefore,time:'09:00'})).concat({daysBefore:0,time:'07:00'}));assert.deepEqual(appointmentMessagePolicy(d),d)});
test('multiple customer-selected clocks remain distinct and malformed or duplicate times are rejected',()=>{assert.equal(messageTimes([{daysBefore:2,time:'10:00'},{daysBefore:1,time:'18:00'}]).length,2);assert.throws(()=>messageTimes([{daysBefore:1,time:'24:00'}]),/valid clock/);assert.throws(()=>messageTimes([{daysBefore:1,time:'18:00'},{daysBefore:1,time:'18:00'}]),/already/);assert.throws(()=>appointmentMessagePolicy({...d,feeReminder:'{madeUp}'}),/listed/)});
test('shop clock stays at 9 AM across daylight saving; morning requests never follow the appointment',()=>{const times=appointmentMessageTimes(new Date('2026-11-02T16:00:00Z'),'America/Chicago',[{daysBefore:2,time:'09:00'},{daysBefore:1,time:'09:00'},{daysBefore:0,time:'07:00'}]);assert.deepEqual(times.map(t=>t.at.toISOString()),['2026-10-31T14:00:00.000Z','2026-11-01T15:00:00.000Z','2026-11-02T13:00:00.000Z']);assert.equal(appointmentMessageTimes(new Date('2026-11-02T12:00:00Z'),'America/Chicago',[{daysBefore:0,time:'07:00'}]).length,0)});

test('customer website uses a public secure origin, never a private preview capability',()=>{const {messagePublicOrigin}=require('../src/lib/appointment-message-policy.ts');assert.equal(messagePublicOrigin('https://groompro.example/'),'https://groompro.example');for(const url of ['http://groompro.example','https://localhost','https://groompro.example/?shareToken=secret','https://user:pass@groompro.example','https://groompro.example/other'])assert.throws(()=>messagePublicOrigin(url));});

test('pickup notices snooze defaults to five minutes and retains the tenant choice',()=>{const old={...d};delete old.pickupNoticeSnoozeMinutes;assert.equal(appointmentMessagePolicy(old).pickupNoticeSnoozeMinutes,5);assert.equal(appointmentMessagePolicy({...d,pickupNoticeSnoozeMinutes:12}).pickupNoticeSnoozeMinutes,12);assert.equal(appointmentMessagePolicy({...d,pickupNoticeSnoozeMinutes:0}).pickupNoticeSnoozeMinutes,0);for(const value of [-1,1.5,1441])assert.throws(()=>appointmentMessagePolicy({...d,pickupNoticeSnoozeMinutes:value}),/reminder interval/);});

test('pickup popup defaults existing and new shops to today and saves all days',()=>{
 const legacy={...d};delete legacy.pickupNoticesTodayOnly;
 assert.equal(d.pickupNoticesTodayOnly,true);
 assert.equal(appointmentMessagePolicy(legacy).pickupNoticesTodayOnly,true);
 assert.equal(appointmentMessagePolicy({...d,pickupNoticesTodayOnly:false}).pickupNoticesTodayOnly,false);
});
