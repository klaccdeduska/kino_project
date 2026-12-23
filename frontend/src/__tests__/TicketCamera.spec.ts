import { afterEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import qrCode from 'qrcode-generator'
import TicketCheckView from '../views/TicketCheckView.vue'
import { i18n } from '../i18n'

const code = '4ddce4ea-df74-4054-8bef-71c1dbd53ce2'
function qrFrame(value: string) {
  const qr = qrCode(0, 'M')
  qr.addData(value)
  qr.make()
  const n = qr.getModuleCount()
  const data = new Uint8ClampedArray(480 * 480 * 4).fill(255)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x)) continue
      for (let dy = 0; dy < 10; dy++) {
        for (let dx = 0; dx < 10; dx++) {
          const pixel = 4 * ((60 + y * 10 + dy) * 480 + 60 + x * 10 + dx)
          data.fill(0, pixel, pixel + 3)
        }
      }
    }
  }
  return { data }
}

function camera(getUserMedia: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  i18n.global.locale.value = 'ru'
  return mount(TicketCheckView, { props: { embedded: true } })
}

afterEach(() => {
  sessionStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('decodes an actual ticket QR only once across consecutive frames and releases the camera', async () => {
  const stop = vi.fn()
  const track = { stop, getSettings: () => ({ facingMode: 'environment' }) }
  const getMedia = vi
    .fn()
    .mockResolvedValue({
      getTracks: () => [track],
      getVideoTracks: () => [track],
    })
  const frame = qrFrame(code)
  const read = vi.fn(() => frame)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
    getImageData: read,
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  const request = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      seat: 'C-5',
      movieTitle: 'Demo',
      category: 'student',
      seatType: 'vip',
    }),
  })
  vi.stubGlobal('fetch', request)
  const wrapper = camera(getMedia)
  try {
    expect(getMedia).not.toHaveBeenCalled()
    Object.defineProperties(wrapper.get('video').element, {
      readyState: { value: 4 },
      videoWidth: { value: 640 },
      videoHeight: { value: 480 },
    })
    await wrapper.get('.controls button').trigger('click')
    await vi.waitFor(() => expect(read.mock.calls.length).toBeGreaterThan(1), {
      timeout: 5000,
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith(
      '/api/tickets/admit/admin',
      expect.objectContaining({
        body: JSON.stringify({ code }),
      }),
    )
    expect(wrapper.get('[role=status]').text()).toContain('Студенческий')
    expect(wrapper.get('.shift b').text()).toBe('1')
    expect(wrapper.get('.history').text()).not.toContain(code)
    await wrapper.get('.controls button:last-child').trigger('click')
    await vi.waitFor(() => expect(getMedia).toHaveBeenCalledTimes(2))
    expect(getMedia).toHaveBeenLastCalledWith({
      audio: false,
      video: { facingMode: { exact: 'user' } },
    })
  } finally {
    wrapper.unmount()
  }
  expect(stop).toHaveBeenCalledTimes(2)
})

it('waits for staff to retry a disconnected scan without counting it twice', async () => {
  const request = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    ok: true, json: async () => ({ seat: 'C-5', movieTitle: 'Demo' }),
  })
  vi.stubGlobal('fetch', request)
  const wrapper = camera(vi.fn())
  try {
    await wrapper.get('#admission-code').setValue(code)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.shift b').text()).toBe('0')
    expect(request).toHaveBeenCalledOnce()
    await wrapper.get('.retry-check').trigger('click')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(2)
    for (const [, options] of request.mock.calls) {
      expect(options.body).toBe(JSON.stringify({ code }))
    }
    expect(wrapper.get('.shift b').text()).toBe('1')
    expect(wrapper.find('.retry-check').exists()).toBe(false)
  } finally { wrapper.unmount() }
})

it('retains manual admission after denied camera access and displays the opening time', async () => {
  const wrapper = camera(
    vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')),
  )
  try {
    await wrapper.get('.controls button').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Разрешите доступ'))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 410,
        json: async () => ({
          message: 'Admission opens 30 minutes before showtime',
          opensAt: '18.12.2026 11:30',
        }),
      }),
    )
    await wrapper.get('#admission-code').setValue(code)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.wait').text()).toContain('18.12.2026 11:30')
    expect(wrapper.get('.shift b').text()).toBe('0')
  } finally {
    wrapper.unmount()
  }
})
