import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import CancellationNotice from '../components/CancellationNotice.vue'
import { cancellationDeadline } from '../utils/session'
import { i18n } from '../i18n'

it('allows exactly three hours and closes without reloading', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-17T13:00:00Z'))
  const wrapper = mount(CancellationNotice, {
    props: { date: '2026-12-17', time: '18:00', showNotice: true },
    slots: { default: '<button>Cancel</button>' },
  })
  try {
    expect(wrapper.text()).toContain('17.12.2026 15:00')
    await wrapper.setProps({ showNotice: false })
    expect(wrapper.find('.deadline').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.find('.deadline').exists()).toBe(false)
    await wrapper.setProps({ showNotice: true })
    expect(wrapper.text()).toContain(i18n.global.t('cancel.closed'))
    expect(wrapper.find('button').exists()).toBe(false)
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

it('uses Tallinn time across midnight and the spring clock change', () => {
  expect(cancellationDeadline('2026-07-12', '01:30').label).toBe('11.07.2026 22:30')
  expect(cancellationDeadline('2026-03-29', '05:30').label).toBe('29.03.2026 01:30')
})
