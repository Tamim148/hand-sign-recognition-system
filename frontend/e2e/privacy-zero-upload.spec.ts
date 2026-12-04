import { expect, test, type Request } from '@playwright/test'

const LESSON = '/learn/asl/asl-t1-alphabet-az/asl-letters-a-c'

test('webcam practice sends 0 bytes of image, video, or bulk binary off the device', async ({ page }) => {
  const leaks: string[] = []
  const inspect = (req: Request) => {
    const type = req.headers()['content-type'] ?? ''
    const size = req.postDataBuffer()?.length ?? 0
    if (/^(image|video)\//i.test(type) || type.includes('multipart/form-data') || size > 4096) {
      leaks.push(`${req.method()} ${req.url()} ${type} ${size}B`)
    }
  }
  page.on('request', inspect)
  page.on('websocket', (ws) => {
    if (!ws.url().includes('5173')) leaks.push(`websocket ${ws.url()}`) // only Vite's own HMR socket is expected
  })

  await page.goto(LESSON)
  await page.getByRole('button', { name: 'Start camera' }).click()
  await expect(page.getByText(/[1-9]\d* fps/)).toBeVisible({ timeout: 45_000 }) // worker is processing live frames
  await page.waitForTimeout(3000) // keep practicing for a few seconds
  expect(leaks).toEqual([])
})

test('exiting the studio stops every camera track', async ({ page }) => {
  // Keep a handle on the stream the app opens so we can check it was released.
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await original(c)
      const w = window as unknown as { __streams?: MediaStream[] }
      w.__streams = [...(w.__streams ?? []), stream] // StrictMode opens (and closes) one extra in dev
      return stream
    }
  })
  await page.goto(LESSON)
  await page.getByRole('button', { name: 'Start camera' }).click()
  await expect(page.getByText(/[1-9]\d* fps/)).toBeVisible({ timeout: 45_000 })
  await page.getByRole('link', { name: 'Exit' }).click()
  await expect(page).toHaveURL(/\/learn$/)
  // Navigation commits in a transition, so poll until the studio has unmounted.
  await expect
    .poll(() => page.evaluate(() =>
      (window as unknown as { __streams: MediaStream[] }).__streams.flatMap((s) => s.getTracks().map((t) => t.readyState)).join(),
    ))
    .toMatch(/^ended(,ended)*$/)
})

test('falls back to the receptive quiz when the camera is denied', async ({ browser }) => {
  const context = await browser.newContext({ permissions: [] })
  const page = await context.newPage()
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'))
  })
  await page.goto(LESSON)
  await page.getByRole('button', { name: 'Start camera' }).click()
  await expect(page.getByRole('heading', { name: 'Which sign matches this description?' })).toBeVisible()
  await context.close()
})
