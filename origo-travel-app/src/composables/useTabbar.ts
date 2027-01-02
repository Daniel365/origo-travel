export interface TabbarItem {
  name: string
  /** i18n key：tabbar.<titleKey> */
  titleKey: string
  icon: string
}

const tabbarList: TabbarItem[] = [
  { name: 'home', titleKey: 'home', icon: 'home' },
  { name: 'trips', titleKey: 'trips', icon: 'unordered-list' },
  { name: 'circles', titleKey: 'circles', icon: 'message' },
  { name: 'mine', titleKey: 'mine', icon: 'user' },
]

const active = ref('home')

export function useTabbar() {
  return { tabbarList, active }
}
