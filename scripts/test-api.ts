/**
 * Local end-to-end check of the queue API against the real database.
 * Run: node --env-file=.env.local --import tsx scripts/test-api.ts
 */
import { handle } from '../api/q';
import { Pool } from 'pg';

const pool = new Pool({
  connectionString:
    String(process.env.DATABASE_URL).replace(/^["']|["']$/g, '').split('?')[0] + '?sslmode=require',
});

const call = (method: string, action: string, body: any = {}) => handle({ method, action, body });

let failures = 0;
function check(label: string, cond: boolean, extra?: unknown) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${cond ? '' : '  ' + JSON.stringify(extra)}`);
  if (!cond) failures++;
}

const phones = ['01700000001', '01700000002', '01700000003', '01700000004', '01700000041', '01700000042'];

async function cleanup() {
  await pool.query(
    `delete from salon_bookings where customer_id in (select id from salon_customers where phone = any($1::text[]) or name like 'Sim %' or name = 'Walk In')`,
    [phones],
  );
  await pool.query(
    `delete from salon_customers where phone = any($1::text[]) or name like 'Sim %' or name = 'Walk In'`,
    [phones],
  );
  // restore settings
  await pool.query(
    'update salon_settings set default_service_duration = 30, booking_enabled = true, queue_closed = false where id = 1',
  );
  await pool.query(
    "update salon_barbers set name = case name when 'Barber A' then 'Barber 1' when 'Barber B' then 'Barber 2' when 'Barber C' then 'Barber 3' else name end, is_active = true",
  );
}

await cleanup();

// 0. Queue state
const q0 = await call('GET', 'queue');
check('GET queue returns 200', q0.status === 200, q0);
const date = q0.body.business_date;
check('timezone is Asia/Dhaka', q0.body.timezone === 'Asia/Dhaka');
check('three barbers seeded', q0.body.barbers.length === 3);
check('phone numbers not exposed', !JSON.stringify(q0.body).includes('0170000000'));

// 1-3. Sequential bookings + barber distribution
const b1 = await call('POST', 'book', { name: 'Test One', phone: phones[0] });
const b2 = await call('POST', 'book', { name: 'Test Two', phone: phones[1] });
const b3 = await call('POST', 'book', { name: 'Test Three', phone: phones[2] });
check('booking 1 ok', b1.status === 200, b1);
check('booking 2 ok', b2.status === 200, b2);
check('booking 3 ok', b3.status === 200, b3);

const base = q0.body.bookings.length ? Math.max(...q0.body.bookings.map((b: any) => b.queue_number)) : 0;
check(
  'queue numbers sequential',
  [b1, b2, b3].every((r: any) => r.status === 200) &&
    b1.body.booking.queue_number === base + 1 &&
    b2.body.booking.queue_number === base + 2 &&
    b3.body.booking.queue_number === base + 3,
  [b1.body, b2.body, b3.body],
);
const barberIds = new Set([b1.body.booking.assigned_barber_id, b2.body.booking.assigned_barber_id, b3.body.booking.assigned_barber_id]);
check('3 bookings spread across 3 barbers', barberIds.size === 3, [...barberIds]);

// Admin queue exposes phone numbers, public queue must not
const adminQ = await call('GET', 'admin_queue');
const adminMatch = adminQ.body.bookings.find((x: any) => x.id === b1.body.booking.id);
check('admin_queue exposes phone for staff', adminMatch?.phone === phones[0], adminMatch);
const publicQ = await call('GET', 'queue');
check('public queue still hides phone', !JSON.stringify(publicQ.body).includes(phones[0]));

// 4. Duplicate phone same day
const dup = await call('POST', 'book', { name: 'Test One Again', phone: phones[0] });
check('duplicate phone rejected (409)', dup.status === 409, dup);

// 5. Least-loaded barber gets next booking
const q1 = await call('GET', 'queue');
const loads = q1.body.barbers.map((b: any) => ({ id: b.id, w: b.workload_minutes }));
const minLoad = Math.min(...loads.map((l: any) => l.w));
const least = loads.filter((l: any) => l.w === minLoad);
const b4 = await call('POST', 'book', { name: 'Test Four', phone: phones[3] });
check('4th booking ok', b4.status === 200, b4);
check('4th booking goes to least-loaded barber', least.some((l: any) => l.id === b4.body.booking.assigned_barber_id), { least, got: b4.body.booking });

// 6. Simultaneous bookings get unique queue numbers
const simulPhones = ['01700000011', '01700000012', '01700000013', '01700000014', '01700000015'];
const simul = await Promise.all(
  simulPhones.map((p, i) => call('POST', 'book', { name: `Sim ${i}`, phone: p })),
);
const nums = simul.map((r: any) => r.body?.booking?.queue_number).filter(Boolean);
check('5 simultaneous bookings all succeed', simul.every((r: any) => r.status === 200), simul.map((r: any) => r.status));
check('simultaneous queue numbers unique', new Set(nums).size === nums.length, nums);

// 7. Queue front auto-promotes to In Service; slot ETAs are sequential; completing promotes the next
const q2 = await call('GET', 'queue');
const inService = q2.body.bookings.filter((x: any) => x.status === 'in_service');
const activeNums = q2.body.bookings
  .filter((x: any) => x.status === 'waiting' || x.status === 'in_service')
  .map((x: any) => x.queue_number);
check(
  'front of queue auto in service',
  inService.length === 1 && inService[0].queue_number === Math.min(...activeNums),
  inService,
);
const waitingSorted = q2.body.bookings
  .filter((x: any) => x.status === 'waiting')
  .sort((a: any, b: any) => a.queue_number - b.queue_number);
const estTimes = waitingSorted.map((x: any) => new Date(x.estimated_start_time).getTime());
check(
  'waiting customers get sequential slot ETAs',
  estTimes.length > 0 && estTimes.every((t: number, i: number) => i === 0 || t > estTimes[i - 1]),
  estTimes,
);
const front = inService[0];
const completed = await call('POST', 'complete', { booking_id: front.id });
check('complete ok', completed.status === 200, completed);
const q3 = await call('GET', 'queue');
const nextInService = q3.body.bookings.filter((x: any) => x.status === 'in_service');
check(
  'next waiting auto-promoted after complete',
  nextInService.length === 1 && nextInService[0].queue_number > front.queue_number,
  nextInService,
);
check('completed counted in stats', q3.body.stats.completed >= 1, q3.body.stats);

// 8. Skip + restore
const skipped = await call('POST', 'skip', { booking_id: b2.body.booking.id });
check('skip ok', skipped.status === 200, skipped);
const restored = await call('POST', 'restore', { booking_id: b2.body.booking.id });
check('restore ok', restored.status === 200, restored);

// 9. Reassign barber (use a waiting booking — the restored one is auto-promoted to in-service)
const targetBarber = q3.body.barbers.find((b: any) => b.id !== b3.body.booking.assigned_barber_id);
const reassigned = await call('POST', 'reassign', { booking_id: b3.body.booking.id, barber_id: targetBarber.id });
check('reassign ok', reassigned.status === 200, reassigned);

// 10. Swap queue order
const swapRes = await call('POST', 'swap', { a_id: b3.body.booking.id, b_id: b4.body.booking.id });
check('swap ok', swapRes.status === 200, swapRes);
const q4 = await call('GET', 'queue');
const b3After = q4.body.bookings.find((x: any) => x.id === b3.body.booking.id);
const b4After = q4.body.bookings.find((x: any) => x.id === b4.body.booking.id);
check(
  'queue numbers swapped',
  b3After.queue_number === b4.body.booking.queue_number &&
    b4After.queue_number === b3.body.booking.queue_number,
  [b3After, b4After],
);

// 11. Lookup by phone
const lookup = await call('POST', 'lookup', { phone: phones[1] });
check('lookup ok', lookup.status === 200 && lookup.body.booking.id === b2.body.booking.id, lookup);
const lookupNo = await call('POST', 'lookup', { phone: '01999999999' });
check('lookup unknown returns 404', lookupNo.status === 404, lookupNo);

// 12. Settings: duration + pause/resume + close
const s1 = await call('POST', 'settings', { default_service_duration: 45 });
check('duration change ok', s1.status === 200, s1);
const q5 = await call('GET', 'queue');
check('duration reflected', q5.body.settings.default_service_duration === 45);
const s2 = await call('POST', 'settings', { booking_enabled: false });
check('pause ok', s2.status === 200, s2);
const pausedBook = await call('POST', 'book', { name: 'Test Five', phone: '01700000021' });
check('booking blocked while paused', pausedBook.status === 403, pausedBook);
await call('POST', 'settings', { booking_enabled: true });
const s3 = await call('POST', 'settings', { queue_closed: true });
check('close queue ok', s3.status === 200, s3);
const closedBook = await call('POST', 'book', { name: 'Test Five', phone: '01700000021' });
check('booking blocked while closed', closedBook.status === 403, closedBook);
await call('POST', 'settings', { queue_closed: false, default_service_duration: 30 });

// 13. Barber rename + deactivate (guard against deactivating all)
const barbers = q5.body.barbers;
const ren = await call('POST', 'barber_update', { barber_id: barbers[0].id, name: 'Barber A' });
check('barber rename ok', ren.status === 200, ren);
const q6 = await call('GET', 'queue');
check('barber renamed', q6.body.barbers.some((b: any) => b.name === 'Barber A'));
const off = await call('POST', 'barber_update', { barber_id: barbers[0].id, is_active: false });
check('barber deactivate ok', off.status === 200, off);
const off2 = await call('POST', 'barber_update', { barber_id: barbers[1].id, is_active: false });
const off3 = await call('POST', 'barber_update', { barber_id: barbers[2].id, is_active: false });
check('last active barber cannot be deactivated', off3.status === 409, off3);
await call('POST', 'barber_update', { barber_id: barbers[1].id, is_active: true });

// 14. Walk-in works even with bookings paused; admin can pick the barber
await call('POST', 'settings', { booking_enabled: false });
const walkin = await call('POST', 'walkin', { name: 'Walk In' });
check('walk-in ok while paused', walkin.status === 200, walkin);
const q7 = await call('GET', 'queue');
const chosenBarber = q7.body.barbers.find((x: any) => x.is_active);
const walkinChosen = await call('POST', 'walkin', { name: 'Walk In', barber_id: chosenBarber.id });
check(
  'walk-in respects chosen barber',
  walkinChosen.status === 200 && walkinChosen.body.booking.assigned_barber_id === chosenBarber.id,
  walkinChosen,
);
await call('POST', 'settings', { booking_enabled: true });

// 15. Cancel
const cancel = await call('POST', 'cancel', { booking_id: b4.body.booking.id });
check('cancel ok', cancel.status === 200, cancel);

// 16. Appointment slot booking: customer picks a later clock time
const slotAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
const dhakaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const sameDay = dhakaDay.format(slotAt) === dhakaDay.format(new Date());
if (sameDay) {
  const slotRes = await call('POST', 'book', { name: 'Slot Test', phone: phones[4], slot: slotAt.toISOString() });
  check('slot booking ok', slotRes.status === 200, slotRes);
  check('slot stored on booking', slotRes.body?.booking?.scheduled_for === slotAt.toISOString(), slotRes.body?.booking);
  check(
    'slot sets estimated clock time',
    new Date(slotRes.body?.booking?.estimated_start_time).getTime() >= slotAt.getTime(),
    slotRes.body?.booking,
  );
  const queueAfterSlot = await call('GET', 'queue');
  const slotBooking = queueAfterSlot.body.bookings.find((x: any) => x.id === slotRes.body.booking.id);
  check('future slot stays waiting (not promoted)', slotBooking && slotBooking.status === 'waiting', slotBooking);
} else {
  console.log('SKIP slot test (too close to midnight)');
}
const pastRes = await call('POST', 'book', {
  name: 'Slot Test',
  phone: phones[5],
  slot: new Date(Date.now() - 3600_000).toISOString(),
});
check('past slot rejected', pastRes.status === 400, pastRes);

// Cleanup test rows
const allPhones = [...phones, ...simulPhones];
await pool.query(
  `delete from salon_bookings where customer_id in (select id from salon_customers where phone = any($1::text[]) or name like 'Sim %' or name = 'Walk In')`,
  [allPhones],
);
await pool.query(
  `delete from salon_customers where phone = any($1::text[]) or name like 'Sim %' or name = 'Walk In'`,
  [allPhones],
);
await cleanup();

const finalQ = await call('GET', 'queue');
check('queue API healthy after cleanup', finalQ.status === 200, finalQ);

console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`);
await pool.end();
process.exit(failures === 0 ? 0 : 1);
