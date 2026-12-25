import assert from 'node:assert/strict'
import test from 'node:test'
import { app, createOffice, prisma } from './helpers.js'

test.after(async () => { await app.close(); await prisma.$disconnect() })

test('the utilisation trend counts hours and measures a part month against its own working days', async () => {
  const office = await createOffice(['admin'], { building: { workingHoursStart: '08:00', workingHoursEnd: '18:00' } })
  try {
    // May 2035 has 23 working days. 1 to 5 June has 3: Friday, Monday, Tuesday.
    const book = (day: string, start: string, end: string) => prisma.booking.create({ data: {
      userId: office.users.admin.id, assetId: office.desk.id, status: 'COMPLETED',
      startsAt: new Date(`${day}T${start}:00Z`), endsAt: new Date(`${day}T${end}:00Z`),
    } })
    await book('2035-05-02', '08:00', '18:00')
    await book('2035-06-01', '08:00', '13:00')
    await book('2035-06-01', '13:00', '18:00')
    await book('2035-06-04', '08:00', '13:00')

    const query = `buildingId=${office.building.id}&startDate=2035-05-01&endDate=2035-06-05`
    const res = await office.as('admin', 'GET', `/analytics/utilisation-trend?${query}`)
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.deepEqual(res.body.data, [
      { month: '2035-05', bookingCount: 1, utilisationPct: 4 },
      { month: '2035-06', bookingCount: 3, utilisationPct: 50 },
    ])

    const summary = await office.as('admin', 'GET', `/analytics/summary?buildingId=${office.building.id}&startDate=2035-06-01&endDate=2035-06-05`)
    assert.equal(summary.body.data.overallUtilisationPct, 50)
  } finally { await office.cleanUp() }
})
