import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { i18n } from '../i18n'
import TicketMail from '../components/TicketMail.vue'
import type { UserTicketOrder } from '../api'

const order: UserTicketOrder = {
  id: 'group', sessionId: 1, movieId: 1, movieTitle: 'Demo', hallId: 1, hallName: '1',
  date: '2099-01-01', time: '12:00', purchasedAt: '', cancelledAt: null, totalCents: 1600,
  seats: ['A-1', 'A-2'], tickets: {
    'A-1': { code: null, admitted: true }, 'A-2': { code: 'remaining' },
  },
  mailStatus: 'sent', mailMode: 'smtp', resendAfter: 2,
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('counts down the server cooldown and sends only on request', async () => {
  vi.useFakeTimers()
  const request = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ mailStatus: 'pending', mailMode: 'smtp' }),
  })
  vi.stubGlobal('fetch', request)
  const wrapper = mount(TicketMail, { props: { order }, global: { plugins: [i18n] } })
  try {
    expect(wrapper.get('button').element.disabled).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    expect(wrapper.get('button').text()).toBe(i18n.global.t('delivery.remaining'))
    expect(request).not.toHaveBeenCalled()
    await wrapper.get('button').trigger('click')
    await vi.advanceTimersByTimeAsync(1)
    expect(request).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain(i18n.global.t('delivery.pending'))
  } finally { wrapper.unmount() }
  await vi.advanceTimersByTimeAsync(5000)
  expect(request).toHaveBeenCalledOnce()
})

it('hides resend after the final admission or cancellation', async () => {
  const wrapper = mount(TicketMail, {
    props: { order: { ...order, tickets: { 'A-1': { code: null, admitted: true } } } },
    global: { plugins: [i18n] },
  })
  expect(wrapper.find('button').exists()).toBe(false)
  await wrapper.setProps({ order: { ...order, cancelledAt: '2026-12-23' } })
  expect(wrapper.find('button').exists()).toBe(false)
  wrapper.unmount()
})
