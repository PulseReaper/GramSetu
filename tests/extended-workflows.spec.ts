import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

const STORAGE_KEY = 'gramsetu-demo-data-v1'

test.describe('Extended primary workflows', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('household registration with water-source link creates shared record and timeline event', async ({ page }) => {
    await loginAsRole(page, 'ASHA / Field Worker')

    // Capture pre-registration household count via localStorage (table is paginated)
    await page.goto('/households')
    await expect(page.getByText(/Household register/i)).toBeVisible()
    const countBefore = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.households?.length || 0
    }, STORAGE_KEY)

    // Open registration modal
    await page.getByRole('button', { name: /Register household/i }).click()
    await expect(page.getByRole('dialog', { name: /Register a household/i })).toBeVisible()

    // Fill valid data
    const headName = 'Test Registration Behera'
    await page.getByLabel(/Head of household/i).fill(headName)
    await page.getByLabel(/Mobile number/i).fill('9876543210')

    // Link a water source (Chhanaghar has WS-001 and WS-004)
    await page.getByLabel(/Drinking-water source/i).selectOption('WS-001')

    // Submit
    await page.getByRole('button', { name: /Create shared record/i }).click()

    // Should navigate to new household detail
    await expect(page).toHaveURL(/\/households\/hh-/i)
    await expect(page.getByText(headName).first()).toBeVisible()

    // Water source should be linked
    await expect(page.getByText(/Tube well near Chhanaghar/i)).toBeVisible()

    // Timeline should contain HouseholdRegistered event
    await expect(page.getByText(/Household registered/i).first()).toBeVisible()
    await expect(page.getByText(/HouseholdRegistered/i).first()).toBeVisible()

    // Verify via localStorage that the record was actually persisted
    const householdIds = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.households?.map((h: { headName: string; id: string }) => ({ headName: h.headName, id: h.id })) || []
    }, STORAGE_KEY)
    const match = householdIds.find((h: { headName: string }) => h.headName === headName)
    expect(match).toBeTruthy()

    // Return to register and confirm total count increased via localStorage
    await page.goto('/households')
    await page.waitForSelector('.household-table tbody tr')
    const countAfter = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.households?.length || 0
    }, STORAGE_KEY)
    expect(countAfter).toBe(countBefore + 1)
  })

  test('Safety SOS confirmation flow, anonymous incident report, and quick exit', async ({ page }) => {
    await loginAsRole(page, 'Citizen')
    await page.goto('/modules/safety')
    await expect(page.getByText(/Privacy-first safety/i)).toBeVisible()

    // --- SOS Cancel ---
    await page.getByRole('button', { name: /Silent SOS/i }).click()
    await expect(page.getByRole('dialog', { name: /Confirm silent SOS/i })).toBeVisible()
    await page.getByRole('button', { name: /Cancel/i }).click()
    await expect(page.getByRole('dialog', { name: /Confirm silent SOS/i })).not.toBeVisible()

    // --- SOS Trigger ---
    const eventsBefore = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.length || 0
    }, STORAGE_KEY)

    await page.getByRole('button', { name: /Silent SOS/i }).click()
    await expect(page.getByRole('dialog', { name: /Confirm silent SOS/i })).toBeVisible()
    await page.getByRole('button', { name: /Queue silent SOS/i }).click()
    await expect(page.getByRole('dialog', { name: /Confirm silent SOS/i })).not.toBeVisible()

    // Event count should increase
    const eventsAfter = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.length || 0
    }, STORAGE_KEY)
    expect(eventsAfter).toBeGreaterThan(eventsBefore)

    // Recent safety events should show the SOS
    await expect(page.locator('.safety-events').getByText(/Silent SOS/i).first()).toBeVisible()

    // --- Anonymous incident report ---
    const incidentText = 'A stranger was seen loitering near the anganwadi after dark. Please increase patrol.'
    await page.getByLabel(/What would you like to report/i).fill(incidentText)
    await page.getByRole('button', { name: /Queue anonymous report/i }).click()

    // Should show success state
    await expect(page.getByText(/Confidential report queued/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /Submit another/i })).toBeVisible()

    // --- Quick exit to /quiet ---
    await page.getByRole('button', { name: /Quick exit/i }).first().click()
    await expect(page).toHaveURL(/\/quiet/)
    await expect(page.getByRole('textbox', { name: /Notes/i })).toBeVisible()

    // Return to dashboard
    await page.getByRole('button', { name: /Close notes/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('support ticket creation and Super Admin resolution', async ({ page }) => {
    // Citizen creates a ticket
    await loginAsRole(page, 'Citizen')
    await page.goto('/support')
    await expect(page.getByText(/Support desk/i)).toBeVisible()

    const ticketDesc = 'The household register search is not returning results when I type a partial name.'
    await page.getByLabel(/Category/i).selectOption('Field workflow')
    await page.getByLabel(/Description/i).fill(ticketDesc)
    await page.getByRole('button', { name: /Create support ticket/i }).click()

    // Ticket should appear in the queue
    await expect(page.locator('.ticket-list article').getByText(/Field workflow/i).first()).toBeVisible()
    await expect(page.locator('.ticket-list article').filter({ hasText: ticketDesc })).toBeVisible()

    // Super Admin resolves
    await loginAsRole(page, 'Super Admin')
    await page.goto('/support')
    await expect(page.getByText(/Support desk/i)).toBeVisible()

    // Find the ticket and resolve it
    const ticketArticle = page.locator('.ticket-list article').filter({ hasText: ticketDesc })
    await expect(ticketArticle).toBeVisible()
    await ticketArticle.getByRole('button', { name: /Mark resolved/i }).click()

    // Ticket should now show Resolved
    await expect(ticketArticle.getByText(/Resolved/i)).toBeVisible()

    // Verify via localStorage
    const ticketStatus = await page.evaluate(({ key, desc }) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      const ticket = data.tickets?.find((t: { description: string }) => t.description === desc)
      return ticket?.status
    }, { key: STORAGE_KEY, desc: ticketDesc })
    expect(ticketStatus).toBe('Resolved')
  })

  test('sanitation complaint creation and panchayat resolution with filename-only after-photo', async ({ page }) => {
    // Citizen files a complaint
    await loginAsRole(page, 'Citizen')
    await page.goto('/modules/sanitation')
    await expect(page.getByText(/Issue reports/i)).toBeVisible()

    const complaintDesc = 'Garbage heap near the community centre emitting foul smell for three days.'
    await page.getByLabel(/Issue category/i).selectOption('Overflowing waste point')
    await page.getByLabel(/Description & landmark/i).fill(complaintDesc)

    // Simulate a before-photo file selection (filename only)
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.locator('input[type="file"]').first().evaluate((el: HTMLElement) => el.click()),
    ])
    await fileChooser.setFiles([{ name: 'waste_heap_before.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake-image') }])

    await page.getByRole('button', { name: /File complaint/i }).click()

    // Complaint should appear in the queue
    const complaintArticle = page.locator('.complaint-list article').filter({ hasText: complaintDesc })
    await expect(complaintArticle).toBeVisible()
    await expect(complaintArticle.getByText(/waste_heap_before.jpg/i)).toBeVisible()

    // Panchayat officer resolves with after-photo
    await loginAsRole(page, 'Panchayat Officer')
    await page.goto('/modules/sanitation')
    await expect(page.getByText(/Issue reports/i)).toBeVisible()

    const panchayatComplaint = page.locator('.complaint-list article').filter({ hasText: complaintDesc })
    await expect(panchayatComplaint).toBeVisible()

    // Upload after-photo (filename only)
    const [afterFileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      panchayatComplaint.locator('label.resolution-upload input[type="file"]').evaluate((el: HTMLElement) => el.click()),
    ])
    await afterFileChooser.setFiles([{ name: 'waste_heap_after.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake-after') }])

    // Should show resolved status and after photo
    await expect(panchayatComplaint.getByText(/Resolved/i)).toBeVisible()
    await expect(panchayatComplaint.getByText(/waste_heap_after.jpg/i)).toBeVisible()

    // Verify via localStorage
    const complaintRecord = await page.evaluate(({ key, desc }) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.complaints?.find((c: { description: string }) => c.description.includes(desc))
    }, { key: STORAGE_KEY, desc: complaintDesc })
    expect(complaintRecord?.status).toBe('Resolved')
    expect(complaintRecord?.resolutionPhotoName).toBe('waste_heap_after.jpg')
  })

  test('disaster alert issuance creates event and updates timeline', async ({ page }) => {
    await loginAsRole(page, 'District / Block Officer')
    await page.goto('/modules/disaster')
    await expect(page.getByText(/Readiness built from shared records/i)).toBeVisible()

    const eventsBefore = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.filter((e: { type: string }) => e.type === 'DisasterAlertIssued').length || 0
    }, STORAGE_KEY)

    const message = 'Flood warning: river level rising. Move livestock to high ground and verify evacuation kits.'
    await page.getByLabel(/Translated broadcast message/i).fill(message)
    await page.getByRole('button', { name: /Queue village alert/i }).click()

    // Event count for DisasterAlertIssued should increase
    const eventsAfter = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.filter((e: { type: string }) => e.type === 'DisasterAlertIssued').length || 0
    }, STORAGE_KEY)
    expect(eventsAfter).toBe(eventsBefore + 1)

    // Live event chain on dashboard should reflect it
    await page.goto('/dashboard')
    await expect(page.locator('.compact-event-list').getByText(/Flood/i).first()).toBeVisible()
  })

  test('education attendance toggle persists across reload', async ({ page }) => {
    await loginAsRole(page, 'Teacher')
    await page.goto('/modules/education')
    await expect(page.getByText(/Shared-device classroom/i)).toBeVisible()

    // Find first student present toggle and mark absent
    const firstToggle = page.locator('.attendance-toggle').first()
    await expect(firstToggle).toBeVisible()
    const studentName = await firstToggle.locator('..').locator('.student-name strong').textContent() || ''

    // Toggle from Present -> Absent
    await firstToggle.click()
    await expect(firstToggle).not.toHaveClass(/present/)
    await expect(firstToggle.getByText(/Absent/i)).toBeVisible()

    // Count present before reload
    const presentBeforeReload = await page.locator('.attendance-toggle.present').count()

    // Reload page
    await page.reload({ waitUntil: 'networkidle' })
    await expect(page.getByText(/Shared-device classroom/i)).toBeVisible()

    // Same student should still be absent
    const persistedToggle = page.locator('.student-name').filter({ hasText: studentName }).locator('..').locator('.attendance-toggle')
    await expect(persistedToggle).not.toHaveClass(/present/)
    await expect(persistedToggle.getByText(/Absent/i)).toBeVisible()

    // Present count should match
    const presentAfterReload = await page.locator('.attendance-toggle.present').count()
    expect(presentAfterReload).toBe(presentBeforeReload)

    // Toggle back to present for clean state
    await persistedToggle.click()
    await expect(persistedToggle).toHaveClass(/present/)
  })
})
