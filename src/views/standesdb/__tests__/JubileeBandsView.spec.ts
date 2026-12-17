import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import JubileeBandsView from '../JubileeBandsView.vue'
import PrimeVue from 'primevue/config'
import type { JubileeBandsResponse } from '@/types/standesdb'

const FIRST_ID = '11111111-1111-1111-1111-111111111111'
const SECOND_ID = '22222222-2222-2222-2222-222222222222'

const mockGetJubileeBands = vi.fn()
vi.mock('@/services/standesdbService', () => ({
  default: {
    getJubileeBands: (...args: unknown[]) => mockGetJubileeBands(...args),
  },
}))

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/standesdb/jubilee-bands',
      name: 'standesdb-jubilee-bands',
      component: JubileeBandsView,
    },
    {
      path: '/standesdb/members/:id',
      name: 'standesdb-member-show',
      component: { template: '<div />' },
    },
  ],
})

function buildReport(overrides: Partial<JubileeBandsResponse> = {}): JubileeBandsResponse {
  return {
    upcoming: [
      {
        member: { id: FIRST_ID, cn: 'Max Muster v/o Testikus', state_label: 'Urphilister' },
        band: '50-Semester-Jubelband',
        semesters: 50,
        semester_label: 'SS 2027',
        basis_kind: 'aufnahme',
        basis_label: '15. Oktober 2002',
        imprecise: false,
      },
      {
        member: { id: SECOND_ID, cn: 'Erika Beispiel', state_label: null },
        band: '100-Semester-Jubelband',
        semesters: 100,
        semester_label: 'SS 2027 bis SS 2028',
        basis_kind: 'burschung',
        basis_label: '1977',
        imprecise: true,
      },
    ],
    overdue: [
      {
        member: { id: SECOND_ID, cn: 'Erika Beispiel', state_label: null },
        semesters: [50, 75],
        basis_kind: 'burschung',
        basis_label: '1977',
        imprecise: true,
      },
    ],
    undated_count: 0,
    ...overrides,
  }
}

async function mountView() {
  await router.push('/standesdb/jubilee-bands')
  await router.isReady()
  const wrapper = mount(JubileeBandsView, { global: { plugins: [PrimeVue, router] } })
  await flushPromises()
  return wrapper
}

describe('JubileeBandsView', () => {
  beforeEach(() => {
    mockGetJubileeBands.mockReset()
    mockGetJubileeBands.mockResolvedValue({ data: buildReport() })
  })

  it('lists the upcoming bands with semester, band, basis date and status', async () => {
    const wrapper = await mountView()

    const rows = wrapper.findAll('.upcoming-section tbody tr').map((row) => row.text())
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain('SS 2027')
    expect(rows[0]).toContain('Max Muster v/o Testikus')
    expect(rows[0]).toContain('50-Semester-Jubelband')
    expect(rows[0]).toContain('Aufnahme: 15. Oktober 2002')
    expect(rows[0]).toContain('Urphilister')
    expect(rows[1]).toContain('Burschung: 1977')
    expect(rows[1]).toContain('-')
  })

  it('keeps the order the server sorted the rows in', async () => {
    const wrapper = await mountView()

    const names = wrapper.findAll('.upcoming-section a.member-link').map((a) => a.text())
    expect(names).toEqual(['Max Muster v/o Testikus', 'Erika Beispiel'])
  })

  it('marks only imprecise rows and explains the mark', async () => {
    const wrapper = await mountView()

    const upcomingRows = wrapper.findAll('.upcoming-section tbody tr')
    expect(upcomingRows[0]!.find('.imprecise-tag').exists()).toBe(false)
    const tag = upcomingRows[1]!.find('.imprecise-tag')
    expect(tag.text()).toBe('ungenau')
    expect(tag.attributes('title')).toContain('nur jahrgenau')
    expect(wrapper.find('.overdue-section .imprecise-tag').exists()).toBe(true)
  })

  it('lists all missing bands of an overdue member in one row', async () => {
    const wrapper = await mountView()

    const rows = wrapper.findAll('.overdue-section tbody tr').map((row) => row.text())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('Erika Beispiel')
    expect(rows[0]).toContain('50, 75 Semester')
    expect(rows[0]).toContain('Burschung: 1977')
  })

  it('links a member name to the member page', async () => {
    const wrapper = await mountView()

    const link = wrapper.find('.overdue-section a.member-link')
    expect(link.attributes('href')).toBe(`/standesdb/members/${SECOND_ID}`)
    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('standesdb-member-show')
    expect(router.currentRoute.value.params['id']).toBe(SECOND_ID)
  })

  it('says so when nothing is due or overdue', async () => {
    mockGetJubileeBands.mockResolvedValue({ data: buildReport({ upcoming: [], overdue: [] }) })

    const wrapper = await mountView()

    expect(wrapper.find('.upcoming-section').text()).toContain(
      'In den nächsten 12 Monaten wird kein Jubelband fällig.',
    )
    expect(wrapper.find('.overdue-section').text()).toContain('Keine überfälligen Jubelbänder.')
  })

  describe('members without a usable date', () => {
    it('shows no note when every member has a date', async () => {
      const wrapper = await mountView()

      expect(wrapper.find('.undated-note').exists()).toBe(false)
    })

    it('names a single member in the singular', async () => {
      mockGetJubileeBands.mockResolvedValue({ data: buildReport({ undated_count: 1 }) })

      const wrapper = await mountView()

      expect(wrapper.find('.undated-note').text()).toContain(
        '1 Mitglied hat weder ein Aufnahme- noch ein Burschungsdatum',
      )
    })

    it('counts several members in the plural', async () => {
      mockGetJubileeBands.mockResolvedValue({ data: buildReport({ undated_count: 4 }) })

      const wrapper = await mountView()

      expect(wrapper.find('.undated-note').text()).toContain(
        '4 Mitglieder haben weder ein Aufnahme- noch ein Burschungsdatum',
      )
    })
  })

  describe('a load that fails', () => {
    it('says so instead of showing empty tables', async () => {
      mockGetJubileeBands.mockRejectedValue({ response: { status: 500 } })

      const wrapper = await mountView()

      expect(wrapper.text()).toContain('Die Jubelbänder konnten nicht geladen werden.')
      expect(wrapper.find('.upcoming-section').exists()).toBe(false)
      expect(wrapper.find('.overdue-section').exists()).toBe(false)
    })

    it('loads the list after "Erneut versuchen"', async () => {
      mockGetJubileeBands.mockRejectedValueOnce({ response: { status: 500 } })
      const wrapper = await mountView()

      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Erneut versuchen')!
        .trigger('click')
      await flushPromises()

      expect(mockGetJubileeBands).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('Max Muster v/o Testikus')
      expect(wrapper.text()).not.toContain('konnten nicht geladen werden')
    })
  })
})
