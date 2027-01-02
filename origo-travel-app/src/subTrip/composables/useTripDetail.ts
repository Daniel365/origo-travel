import type { Trip } from '@/api/types'
import { Apis } from '@/api'

/** 行程详情页的数据：加载、整单更新、清单勾选 */
export function useTripDetail() {
  const trip = ref<Trip | null>(null)
  const loading = ref(false)
  const failed = ref(false)

  async function load(id: string) {
    loading.value = true
    failed.value = false
    try {
      trip.value = await Apis.trips.details({ pathParams: { id } })
    }
    catch {
      failed.value = true
    }
    finally {
      loading.value = false
    }
  }

  /** 执行返回最新行程的接口；失败时保留当前数据（提示由请求层给出） */
  async function apply(request: (current: Trip) => PromiseLike<Trip>): Promise<boolean> {
    if (!trip.value) {
      return false
    }
    try {
      trip.value = await request(trip.value)
      return true
    }
    catch {
      return false
    }
  }

  /** 勾选先改本地，失败回滚；不用返回值覆盖，避免连续点击时互相冲掉 */
  async function toggle(key: string) {
    const current = trip.value
    if (!current) {
      return
    }
    const checked = !current.checklist[key]
    current.checklist[key] = checked
    if (!useUserStore().isLoggedIn) {
      return
    }
    try {
      await Apis.trips.updateChecklist({ pathParams: { id: current.id }, data: { key, checked } })
    }
    catch {
      current.checklist[key] = !checked
    }
  }

  return { trip, loading, failed, load, apply, toggle }
}

/** 清单键用条目文字而不是下标，管理端增删条目后勾选不会错位。后端限长 200 */
export function checkKey(...parts: (string | number)[]): string {
  return parts.join(':').slice(0, 200)
}
