import './utils/browser-polyfills'
import { createApp, normalizeClass, ref } from 'vue'
import ElementPlus, { ElTooltip } from 'element-plus'
import 'normalize.css/normalize.css'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import '@fortawesome/fontawesome-free/css/v4-shims.min.css'
// 导入 Element Plus CSS 变量配置（需要在 Element Plus 样式之后，自定义样式之前）
import '@/styles/element-plus-vars.scss'
// 导入默认主题配置（包含 :root CSS 变量定义）
import '@/styles/default-theme.scss'
import '@/styles/index.scss' // global css
import '@/styles/fonts/loadSans'
import App from './App.vue'
import { installInputModality } from '@/components/Settings/inputModality'
import store from './store'
import router from './router'
import { eventBus, TOOLTIP_SHOW_DELAY } from './utils/const'

import { installSvgIcon } from '@/icons' // icon
import { installElementPlusIcons } from '@/icons/element-plus-icons'
import '@/guards' // permission control
import { installDirectives } from '@/directive'
import { createButtonTooltip, tooltipText } from '@/directive/buttonTooltip'
import i18n, { elementLocale } from './i18n/i18n'
import createContextService from '@/libs/context'
import { setupErrorHandler } from '@/libs/errors'
import CookiePlugin from '@/libs/cookie'
import ResourceActivity from '@/components/Apps/ResourceActivity'
import { createDrawerLayer } from '@/components/Drawer/drawerLayer'
import CopyButton from '@/components/Common/CopyButton/index.vue'
import request from '@/utils/request'
import { message } from '@/utils/vue/message'
import { toPlainTextMessage } from '@/utils/common/message'
import xss from '@/utils/secure'
import moment, { getMomentLocale } from '@/i18n/moment'
import { getLangCode } from '@/i18n/utils'
import DOMPurify from 'dompurify'
import { ElMessageBox } from 'element-plus'

document.documentElement.lang = getLangCode()
document.documentElement.style.setProperty('--tooltip-show-delay', `${TOOLTIP_SHOW_DELAY}ms`)
moment.locale(getMomentLocale(i18n.global.locale.value))

// 构建时间：生产环境为 Docker 构建时刻，开发环境为 dev server 启动时刻（见 vite.config.js）
// 用双色徽章样式打印，与其它 console 信息区分开。
console.log(
  `%c 🚀 Lina %c Build Time: ${__BUILD_TIME__} %c`,
  'background:#409eff;color:#fff;padding:4px 8px;border-radius:4px 0 0 4px;font-weight:bold',
  'background:#1f2d3d;color:#67c23a;padding:4px 8px;border-radius:0 4px 4px 0;font-weight:bold',
  'background:transparent'
)

function installButtonTooltips(app) {
  // Touch browsers synthesize mouseenter before click. Track the actual
  // pointer so a tablet with a mouse can switch input methods at runtime.
  const canHover = ref(window.matchMedia('(hover: hover)').matches)
  const trackPointer = (event) => {
    canHover.value = event.pointerType === 'mouse'
  }
  document.addEventListener('pointerover', trackPointer, true)
  app.onUnmount(() => document.removeEventListener('pointerover', trackPointer, true))
  const hidden = () => store.getters.isMobile || !canHover.value
  Object.defineProperty(app.config.globalProperties, '$hideButtonTooltips', { get: hidden })
  app.config.globalProperties.$tooltipText = tooltipText
  app.config.globalProperties.$tooltipShowDelay = TOOLTIP_SHOW_DELAY
  const tooltip = createButtonTooltip(hidden)
  app.directive('button-tooltip', tooltip)
  app.provide('cellOverflowTooltip', tooltip)

  // Element Plus creates these buttons outside the header slot. Bind on first use,
  // before pointerenter or focusin reaches the button, and read its live sort state.
  const sortButtons = new WeakSet()
  const bindSortTooltip = ({ target }) => {
    if (
      !target.matches?.('.el-table th.is-sortable button.caret-wrapper') ||
      sortButtons.has(target)
    ) {
      return
    }
    sortButtons.add(target)
    const content = () => {
      const order = target.closest('th')?.getAttribute('aria-sort')
      if (order === 'ascending') return i18n.global.t('TableSortAscending')
      if (order === 'descending') return i18n.global.t('TableSortDescending')
      return i18n.global.t('TableSortUnsorted')
    }
    tooltip.mounted(target, { value: { content, hideOnScroll: true }, modifiers: {} })
  }
  for (const event of ['pointerover', 'focusin']) {
    document.addEventListener(event, bindSortTooltip, true)
    app.onUnmount(() => document.removeEventListener(event, bindSortTooltip, true))
  }
}

// Click menus also use ElTooltip. A delayed blur can hide a menu after it reopens.
function tooltipDelay(fallback) {
  return ({ popperClass }) => {
    const classes = normalizeClass(popperClass).split(/\s+/)
    return classes.includes('el-table-filter') || classes.includes('switch-org') ? 0 : fallback
  }
}

async function initApp() {
  // 复制配置以免影响共享这些 prop 的其他组件。
  const { showAfter, hideAfter } = ElTooltip.props
  ElTooltip.props.showAfter = { ...showAfter, default: tooltipDelay(TOOLTIP_SHOW_DELAY) }
  ElTooltip.props.hideAfter = { ...hideAfter, default: tooltipDelay(hideAfter.default) }

  const app = createApp(App)
  installInputModality(app)

  // i18n helpers (set immediately to avoid undefined)
  const identityT = (key, ...rest) => {
    try {
      return i18n.global.t(key, ...rest)
    } catch (e) {
      return key
    }
  }
  const identityTc = (key, choice, ...rest) => {
    try {
      return i18n.global.tc(key, choice, ...rest)
    } catch (e) {
      return key
    }
  }
  app.config.globalProperties.$t = identityT
  app.config.globalProperties.$tc = identityTc

  app.use(store)
  app.use(router)
  app.use(i18n)
  app.use(ElementPlus, {
    locale: elementLocale,
    size: 'small',
    // Standalone Element tables and rich cell slots render their own popper.
    table: {
      tooltipOptions: {
        placement: 'bottom',
        showArrow: false,
        offset: 4,
        popperClass: 'table-overflow-tooltip'
      }
    }
  })
  // Templates use the kebab-case tag. The layer renders the original ElDrawer.
  app.component('el-drawer', createDrawerLayer())
  app.use(CookiePlugin)
  app.use(createContextService({ router }))

  // v-sanitize: 手动注册(v-sanitize npm 包用 Vue.prototype 不兼容 Vue 3)
  const sanitizeOptions = {
    ALLOW_DATA_ATTR: true
  }
  app.config.globalProperties.$sanitize = (dirty, opts) =>
    DOMPurify.sanitize(dirty || '', { ...sanitizeOptions, ...opts })
  app.directive('sanitize', (el, binding) => {
    if (binding.value !== binding.oldValue) {
      el.innerHTML = DOMPurify.sanitize(binding.value || '', sanitizeOptions)
    }
  })

  installDirectives(app)
  installButtonTooltips(app)
  installSvgIcon(app)
  installElementPlusIcons(app)
  app.component('CopyButton', CopyButton)

  // 全局注册动态组件(被 GenericDetailPage submenu 按字符串 name 引用)
  app.component('ResourceActivity', ResourceActivity)

  app.config.globalProperties.$moment = moment
  app.config.globalProperties.$axios = request
  app.config.globalProperties.$message = message
  app.config.globalProperties.$alert = (msg, title, options = {}) => {
    const plainText = typeof msg === 'string' ? toPlainTextMessage(msg) : msg
    // Cancellable alerts use the same Escape behavior as confirmation boxes.
    return ElMessageBox.alert(plainText, title, {
      closeOnPressEscape: !!options.showCancelButton,
      ...options
    })
  }
  app.config.globalProperties.$xss = xss
  app.config.globalProperties.$eventBus = eventBus
  app.config.globalProperties.$log = console
  // Override with i18n-bound functions after plugin install
  app.config.globalProperties.$t = identityT
  app.config.globalProperties.$tc = identityTc

  // 设置全局错误处理器
  setupErrorHandler(app)

  // v-html 在模板编译阶段统一转换为 window.$xss.process(...)
  window.$xss = xss

  // 初始化明暗模式并注入当前模式的主题变量（initThemeMode 内部已立即应用模式）
  await store.dispatch('settings/initThemeMode')

  app.mount('#app')
}

initApp().catch((error) => {
  console.error('Application initialization failed', error)
  document.documentElement.classList.add('startup-error')
})
