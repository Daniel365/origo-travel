/// <reference types="@uni-helper/vite-plugin-uni-pages/client" />
import { pages, subPackages } from 'virtual:uni-pages'

function generateRoutes() {
  const routes = pages.map(page => ({ ...page, path: `/${page.path}` }))
  subPackages?.forEach((subPackage) => {
    routes.push(...subPackage.pages.map((page: any) => ({ ...page, path: `/${subPackage.root}/${page.path}` })))
  })
  return routes
}

const router = createRouter({
  routes: generateRoutes(),
})

/** 需要登录的页面；H5 直接打开链接时不走守卫，由接口 401 兜底 */
const PROTECTED = ['trip', 'tripSort', 'circleDetail', 'circlePublish', 'profile', 'membership']

router.beforeEach((to, _from, next) => {
  if (PROTECTED.includes(String(to.name)) && !useUserStore().isLoggedIn) {
    next({ name: 'login' })
    return
  }
  next()
})

export default router
