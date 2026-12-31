import path from 'node:path'
import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import autoprefixer from 'autoprefixer'
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import { createObjectProperty, createSimpleExpression } from '@vue/compiler-core'
import localeAliases from './src/i18n/localeAliases.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const assetsDir = 'assets'
const outputDir = 'lina'

// 配置加载即求值：生产环境下等于 Docker 构建时刻，开发环境下等于 dev server 启动时刻。
// 容器默认 UTC，这里统一格式化为北京时间避免时区困惑。
const BUILD_TIME = new Date().toLocaleString('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hour12: false
})

function resolvePath(dir) {
  return path.resolve(__dirname, dir)
}

function pageLoadingLabels() {
  const dir = resolvePath('src/i18n/langs')
  const labels = {}
  for (const file of readdirSync(dir)) {
    if (!/^[a-z_]+\.json$/.test(file)) continue
    const messages = JSON.parse(readFileSync(path.join(dir, file), 'utf8'))
    labels[path.basename(file, '.json')] = {
      loading: messages.PageLoading,
      failed: messages.LoadFailed,
      retry: messages.Retry
    }
  }
  for (const [alias, locale] of Object.entries(localeAliases)) {
    labels[alias] = labels[locale]
  }
  return JSON.stringify(labels).replaceAll('<', '\\u003c')
}

function normalizePublicPath(value) {
  if (!value) {
    return '/ui/'
  }
  return value.endsWith('/') ? value : `${value}/`
}

function createHtmlDirectiveTransform() {
  return function html(dir) {
    const expression = dir.exp ? dir.exp.content : ''
    return {
      props: [
        createObjectProperty(
          createSimpleExpression('innerHTML', true),
          createSimpleExpression(`window.$xss.process(String(${expression} || ''))`, false)
        )
      ]
    }
  }
}

function createClientEnv(mode) {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    ...env,
    NODE_ENV: mode === 'development' ? 'development' : 'production'
  }
}

function createAssetFileName(assetInfo) {
  const ext = path.extname(assetInfo.name || '').toLowerCase()

  if (ext === '.css') {
    return `${assetsDir}/css/[name].[hash][extname]`
  }
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.svg'].includes(ext)) {
    return `${assetsDir}/img/[name].[hash][extname]`
  }
  if (['.woff', '.woff2', '.eot', '.ttf', '.otf'].includes(ext)) {
    return `${assetsDir}/fonts/[name].[hash][extname]`
  }
  return `${assetsDir}/[name].[hash][extname]`
}

function createProxy(target, ws = false, changeOrigin = true) {
  return {
    target,
    changeOrigin,
    ws
  }
}

function createCorsOptions() {
  return {
    // JumpServer uses real OPTIONS requests for table/form metadata.
    // Vite's default CORS middleware ends OPTIONS early, before proxying.
    preflightContinue: true
  }
}

// Group only the modules already needed at startup. Keep route imports lazy.
function devEntryChunks() {
  return {
    groups: [
      {
        name: 'dev-vue',
        tags: ['$initial'],
        test: /node_modules\/(?:@vue|vue|vue-router|vuex)\//,
        priority: 3
      },
      {
        name: 'dev-widget-deps',
        tags: ['$initial'],
        test: /node_modules\/(?:lodash-es|@vueuse|@element-plus|@floating-ui|@ctrl|@popperjs)\//,
        priority: 2
      },
      {
        name: 'dev-element',
        tags: ['$initial'],
        test: /node_modules\/element-plus\//,
        priority: 2
      },
      { name: 'dev-vendor', tags: ['$initial'], test: /node_modules\//, priority: 1 },
      {
        name: 'dev-images',
        tags: ['$initial'],
        test: /src\/(?:icons\/svg|assets)\//,
        priority: 1
      },
      { name: 'dev-lina', tags: ['$initial'] }
    ]
  }
}

function preloadDevModules(base) {
  return {
    name: 'preload-dev-modules',
    transformIndexHtml(_html, { bundle }) {
      if (!bundle) return
      // Discover generated URLs from the live bundle. Never pin file hashes.
      const tags = []
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue
        const locale = /\/src\/i18n\/langs\/(en|zh)\.json$/.test(file.facadeModuleId || '')
        if (!locale && file.name !== 'Echart') continue
        tags.push({
          tag: 'link',
          attrs: {
            rel: 'modulepreload',
            crossorigin: true,
            href: base + file.fileName,
            fetchpriority: locale ? 'auto' : 'low'
          }
        })
      }
      return tags
    }
  }
}

// Rolldown can omit index.html from a rebuild even when Vite has rendered
// new entry hashes. Keep the current HTML alongside the new scripts.
function keepBundledDevEntry() {
  let server
  let entry
  return {
    name: 'keep-bundled-dev-entry',
    enforce: 'post',
    configureServer(devServer) {
      server = devServer
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { path, bundle }) {
        if (bundle && path === '/index.html') entry = html
      }
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        if (entry && !bundle['index.html']) {
          server?.environments.client.bundledDev?.memoryFiles.set('index.html', { source: entry })
        }
        entry = undefined
      }
    }
  }
}

export default defineConfig(({ command, mode }) => {
  const env = createClientEnv(mode)
  // Opt in locally on high-latency connections. Keep Vite HMR and avoid per-module requests.
  const bundledDev = command === 'serve' && mode === 'development' && env.LINA_BUNDLED_DEV === '1'
  const publicPath = normalizePublicPath(env.VITE_PUBLIC_PATH || '/ui/')
  const coreHost = env.VITE_CORE_HOST || 'http://127.0.0.1:8080'
  const kaelHost = env.VITE_KAEL_HOST || 'http://127.0.0.1:8083'
  const kokoHost = env.VITE_KOKO_HOST || 'http://127.0.0.1:5050'
  const lunaHost = env.VITE_LUNA_HOST || 'http://127.0.0.1:3000'
  const port = Number(process.env.PORT || process.env.port || process.env.npm_config_port || 9528)

  return {
    base: publicPath,
    experimental: { bundledDev },
    envPrefix: 'VITE_',
    publicDir: 'public',
    resolve: {
      alias: {
        '@': resolvePath('src'),
        'markdown-it/lib/token$': resolvePath('node_modules/markdown-it/lib/token.mjs')
      },
      extensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json', '.vue']
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify(env.NODE_ENV),
      __BUILD_TIME__: JSON.stringify(BUILD_TIME),
      __VUE_OPTIONS_API__: JSON.stringify(true),
      __VUE_PROD_DEVTOOLS__: JSON.stringify(false),
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: JSON.stringify(false)
    },
    plugins: [
      {
        name: 'page-loading-labels',
        transformIndexHtml(html) {
          return html.replace('__PAGE_LOADING_LABELS__', pageLoadingLabels)
        }
      },
      vue({
        template: {
          compilerOptions: {
            preserveWhitespace: true,
            directiveTransforms: {
              html: createHtmlDirectiveTransform()
            }
          }
        }
      }),
      vueJsx(),
      bundledDev && preloadDevModules(publicPath),
      bundledDev && keepBundledDevEntry()
    ],
    css: {
      // Bundled dev inlines CSS source maps in every page's JavaScript.
      devSourcemap: mode === 'development' && !bundledDev,
      postcss: {
        plugins: [autoprefixer()]
      },
      preprocessorOptions: {
        scss: {
          quietDeps: true
        }
      }
    },
    server: {
      host: '0.0.0.0',
      port,
      // The local reverse proxy routes to this port. Never silently start a second copy.
      strictPort: true,
      watch: { ignored: ['**/.codex-tests/**'] },
      // Keep the HMR connection active on mobile networks.
      ws: bundledDev ? { timeout: 5000 } : undefined,
      open: false,
      cors: createCorsOptions(),
      // A worktree can share node_modules with another checkout. Allow only the font assets.
      fs: {
        allow: [
          searchForWorkspaceRoot(__dirname),
          realpathSync(resolvePath('node_modules/@fontsource/open-sans/files')),
          realpathSync(resolvePath('node_modules/@fortawesome/fontawesome-free/webfonts'))
        ]
      },
      proxy: {
        // Keep the browser-facing Host so Kael can verify Origin as same-origin.
        '/kael/': createProxy(kaelHost, false, false),
        '/api/': createProxy(coreHost),
        '/ws/': createProxy(coreHost, true),
        '/koko/': createProxy(kokoHost, true),
        '/chen/': createProxy('http://127.0.0.1:9523', true),
        '/guacamole/': createProxy('http://127.0.0.1:8081', true),
        '/luna/': createProxy(lunaHost, true),
        '/facelive/': createProxy(coreHost, true),
        '/core/': createProxy(coreHost),
        '/static/': createProxy(coreHost),
        '/media/': createProxy(coreHost),
        '/private-media/': createProxy(coreHost)
      }
    },
    preview: {
      host: '0.0.0.0',
      port: 9526,
      cors: createCorsOptions()
    },
    build: {
      // Match the minimum partially supported browsers in the product policy.
      // Vite's default Baseline target is newer than these versions.
      target: ['chrome97', 'edge97', 'firefox96', 'safari15'],
      outDir: outputDir,
      assetsDir,
      // Keep unicode-range font subsets as external files so browsers only fetch needed subsets
      // instead of downloading small subsets (e.g. greek-ext) base64-inlined into entry CSS.
      assetsInlineLimit(filePath) {
        if (/\.(woff2?|eot|ttf|otf)$/i.test(filePath)) {
          return false
        }
      },
      minify: 'oxc',
      cssMinify: 'esbuild',
      rollupOptions: {
        // The lazy compiler fetches /@vite/lazy outside the /ui/ base path.
        experimental: bundledDev ? { devMode: { lazy: false } } : undefined,
        output: {
          codeSplitting: bundledDev ? devEntryChunks() : undefined,
          entryFileNames: `${assetsDir}/js/[name].[hash].js`,
          chunkFileNames: `${assetsDir}/js/[name].[hash].js`,
          assetFileNames: createAssetFileName
        }
      }
    }
  }
})
