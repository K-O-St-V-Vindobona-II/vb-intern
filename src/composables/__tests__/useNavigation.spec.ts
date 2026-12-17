import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useNavigation } from '@/composables/useNavigation'
import { useAuthStore } from '@/stores/auth'
import type { User } from '@/types/member'

const mockPush = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: vi.fn(() => ({ push: mockPush })),
}))
// @/stores/auth pulls in @/services/api -> @/router, which calls the real
// vue-router createRouter()/createWebHistory() at module scope; stub it out.
vi.mock('@/router', () => ({
  default: { currentRoute: { value: { name: 'home', fullPath: '/' } }, push: vi.fn() },
}))

function buildUser(permissions: string[]): User {
  return {
    id: 'user-uuid-1',
    cn: 'Max Mustermann',
    default_image: null,
    org_id: 'vbw',
    auth_locked: false,
    permissions,
    google_linked: false,
    chroniclemail: false,
    is_fee_member: false,
    session_idle_timeout: 1800,
  }
}

// mainMenuItems.value is inferred as a deep union of differently-shaped literals
// (a group has icon+items, a leaf has command, a separator has neither). A
// structural stand-in with every field optional lets findItem/findChildItem walk
// any depth of that tree without casting a child node to the shape of a
// top-level group, which never has a `command`.
interface MenuNode {
  label?: string
  icon?: string
  visible?: boolean
  class?: string
  separator?: boolean
  command?: () => unknown
  items?: MenuNode[]
}

function findItem(items: MenuNode[], label: string): MenuNode | undefined {
  return items.find((item) => item.label === label)
}

function findChildItem(group: MenuNode | undefined, label: string): MenuNode | undefined {
  return findItem(group?.items ?? [], label)
}

describe('useNavigation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockPush.mockClear()
  })

  describe('hasPermission', () => {
    it('returns false when there is no user', () => {
      const { hasPermission } = useNavigation()
      expect(hasPermission('p4xAdmin')).toBe(false)
    })

    it('returns true when the user has the permission', () => {
      const authStore = useAuthStore()
      authStore.user = buildUser(['p4xAdmin'])
      const { hasPermission } = useNavigation()
      expect(hasPermission('p4xAdmin')).toBe(true)
    })

    it('returns false when the user lacks the permission', () => {
      const authStore = useAuthStore()
      authStore.user = buildUser(['standesdbExport'])
      const { hasPermission } = useNavigation()
      expect(hasPermission('p4xAdmin')).toBe(false)
    })
  })

  describe('mainMenuItems', () => {
    it('exposes the top-level menu groups in order', () => {
      const { mainMenuItems } = useNavigation()
      const labels = mainMenuItems.value.map((item) => item.label)
      expect(labels).toEqual([
        'Standesdatenbank',
        'Archiv',
        'Information',
        'AH-Kassen',
        'www-Administration',
        'System',
      ])
    })

    it('hides permission-gated items when the user lacks the permission', () => {
      const authStore = useAuthStore()
      authStore.user = buildUser([])
      const { mainMenuItems } = useNavigation()

      const p4xGroup = findItem(mainMenuItems.value, 'AH-Kassen')
      const systemGroup = findItem(mainMenuItems.value, 'System')
      const wwwGroup = findItem(mainMenuItems.value, 'www-Administration')
      const standesdbGroup = findItem(mainMenuItems.value, 'Standesdatenbank')
      const exportItem = findChildItem(standesdbGroup, 'Export')
      const changeRequestsItem = findChildItem(standesdbGroup, 'Änderungs-Anträge')
      const jubileeItem = findChildItem(standesdbGroup, 'Jubelbänder')

      expect(jubileeItem?.visible).toBe(false)
      expect(p4xGroup?.visible).toBe(false)
      expect(systemGroup?.visible).toBe(false)
      expect(wwwGroup?.visible).toBe(false)
      expect(exportItem?.visible).toBe(false)
      expect(changeRequestsItem?.visible).toBe(false)
    })

    it('shows "Änderungs-Anträge" for EITHER org-admin permission (OR semantics)', () => {
      const authStoreVbw = useAuthStore()
      authStoreVbw.user = buildUser(['standesdbVbwAdmin'])
      const vbwGroup = findItem(useNavigation().mainMenuItems.value, 'Standesdatenbank')
      expect(findChildItem(vbwGroup, 'Änderungs-Anträge')?.visible).toBe(true)

      const authStoreVbn = useAuthStore()
      authStoreVbn.user = buildUser(['standesdbVbnAdmin'])
      const vbnGroup = findItem(useNavigation().mainMenuItems.value, 'Standesdatenbank')
      expect(findChildItem(vbnGroup, 'Änderungs-Anträge')?.visible).toBe(true)
    })

    it('"Änderungs-Anträge" navigates to the change-requests list', () => {
      const authStore = useAuthStore()
      authStore.user = buildUser(['standesdbVbwAdmin'])
      const standesdbGroup = findItem(useNavigation().mainMenuItems.value, 'Standesdatenbank')
      const changeRequestsItem = findChildItem(standesdbGroup, 'Änderungs-Anträge')

      changeRequestsItem?.command?.()

      expect(mockPush).toHaveBeenCalledWith({ name: 'standesdb-change-requests' })
    })

    it('places "Jubelbänder" right after "Schlüsselliste" and opens the jubilee-band list', () => {
      const authStore = useAuthStore()
      authStore.user = buildUser(['keylist', 'jubileeBands'])
      const standesdbGroup = findItem(useNavigation().mainMenuItems.value, 'Standesdatenbank')
      const labels = (standesdbGroup?.items ?? []).map((item) => item.label)
      const jubileeItem = findChildItem(standesdbGroup, 'Jubelbänder')

      jubileeItem?.command?.()

      expect(labels.indexOf('Jubelbänder')).toBe(labels.indexOf('Schlüsselliste') + 1)
      expect(jubileeItem?.visible).toBe(true)
      expect(mockPush).toHaveBeenCalledWith({ name: 'standesdb-jubilee-bands' })
    })

    it('shows permission-gated items when the user has the permission', () => {
      const authStore = useAuthStore()
      authStore.user = buildUser([
        'p4xView',
        'systemAdmin',
        'standesdbExport',
        'keylist',
        'publicContentEditor',
      ])
      const { mainMenuItems } = useNavigation()

      const p4xGroup = findItem(mainMenuItems.value, 'AH-Kassen')
      const systemGroup = findItem(mainMenuItems.value, 'System')
      const wwwGroup = findItem(mainMenuItems.value, 'www-Administration')
      const standesdbGroup = findItem(mainMenuItems.value, 'Standesdatenbank')
      const exportItem = findChildItem(standesdbGroup, 'Export')
      const keylistItem = findChildItem(standesdbGroup, 'Schlüsselliste')

      expect(p4xGroup?.visible).toBe(true)
      expect(systemGroup?.visible).toBe(true)
      expect(wwwGroup?.visible).toBe(true)
      expect(exportItem?.visible).toBe(true)
      expect(keylistItem?.visible).toBe(true)
    })

    it('navigates via router.push when a command is invoked', () => {
      const { mainMenuItems } = useNavigation()
      const standesdbGroup = findItem(mainMenuItems.value, 'Standesdatenbank')
      const dashboardItem = findChildItem(standesdbGroup, 'Einsicht')

      dashboardItem?.command?.()

      expect(mockPush).toHaveBeenCalledWith({ name: 'standesdb-dashboard' })
    })

    it('every leaf menu entry navigates to a named route when its command is invoked', () => {
      // Permissions are granted so every permission-gated branch is reachable too.
      const authStore = useAuthStore()
      authStore.user = buildUser([
        'p4xView',
        'p4xAdmin',
        'systemAdmin',
        'standesdbExport',
        'keylist',
      ])
      const { mainMenuItems } = useNavigation()

      let commandCount = 0
      const invokeAllCommands = (items: MenuNode[]): void => {
        for (const item of items) {
          if (item.command) {
            commandCount++
            item.command()
          }
          if (item.items) invokeAllCommands(item.items)
        }
      }
      invokeAllCommands(mainMenuItems.value)

      expect(commandCount).toBeGreaterThan(0)
      expect(mockPush).toHaveBeenCalledTimes(commandCount)
      for (const call of mockPush.mock.calls) {
        expect(call[0]).toHaveProperty('name')
      }
    })
  })
})
