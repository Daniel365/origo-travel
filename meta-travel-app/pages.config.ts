import { defineUniPages } from '@uni-helper/vite-plugin-uni-pages'

export default defineUniPages({
  pages: [],
  globalStyle: {
    // 标题走页面内的 AppNavbar（i18n），原生导航栏统一关闭
    navigationStyle: 'custom',
    navigationBarTitleText: '沅弈游',
    navigationBarBackgroundColor: '@navBgColor',
    navigationBarTextStyle: '@navTxtStyle',
    backgroundColor: '@bgColor',
    backgroundTextStyle: '@bgTxtStyle',
    backgroundColorTop: '@bgColorTop',
    backgroundColorBottom: '@bgColorBottom',
    enablePullDownRefresh: false,
    onReachBottomDistance: 50,
    animationType: 'pop-in',
    animationDuration: 300,
  },
  /**
   * 分包预下载：主包只有 4 个 tab 页，进入后台下载下一步会用到的分包。
   * 行程详情 / 排序在 subTrip，圈子详情 / 发布在 subCircle，登录在 subUser。
   */
  preloadRule: {
    'pages/index/index': { network: 'all', packages: ['subTrip', 'subUser', 'subCircle'] },
    'pages/trips/index': { network: 'all', packages: ['subTrip', 'subCircle'] },
    'pages/circles/index': { network: 'all', packages: ['subCircle', 'subTrip'] },
    'pages/mine/index': { network: 'all', packages: ['subUser'] },
  },
  tabBar: {
    custom: true,
    // #ifdef MP-ALIPAY
    customize: true,
    overlay: true,
    // #endif
    height: '0',
    color: '@tabColor',
    selectedColor: '@tabSelectedColor',
    backgroundColor: '@tabBgColor',
    borderStyle: '@tabBorderStyle',
    list: [
      { pagePath: 'pages/index/index' },
      { pagePath: 'pages/trips/index' },
      { pagePath: 'pages/circles/index' },
      { pagePath: 'pages/mine/index' },
    ],
  },
})
