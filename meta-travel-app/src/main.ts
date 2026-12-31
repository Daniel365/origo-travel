import { createSSRApp } from 'vue'
import App from './App.vue'
import { localeManager } from './locales'
import router from './router'
import { useSiteConfigStore } from './store/siteConfigStore'
import 'uno.css'

const pinia = createPinia()
pinia.use(persistPlugin)

export function createApp() {
  const app = createSSRApp(App)
  app.use(router)
  app.use(pinia)
  localeManager.setup(app)
  void useSiteConfigStore().load()
  return {
    app,
  }
}
