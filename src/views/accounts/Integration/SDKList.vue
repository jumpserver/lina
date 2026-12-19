<template>
  <IBox :title="$t('SDKCenter')" class="sdk-docs-shell">
    <template #header>
      <div class="documentation-controls">
        <SegmentedControl
          :model-value="documentationTab"
          :options="documentationOptions"
          :aria-label="$t('SDKCenter')"
          @update:model-value="selectDocumentation"
        />
        <el-select
          :model-value="documentationTab"
          :aria-label="$t('SDKCenter')"
          class="documentation-picker"
          @change="selectDocumentation"
        >
          <el-option v-for="option in documentationOptions" :key="option.value" v-bind="option" />
        </el-select>
        <el-select
          v-if="documentationTab === 'sdk'"
          :model-value="sdkLanguage"
          :aria-label="$t('SDKProgrammingLanguage')"
          class="sdk-language-select"
          @change="selectSDKLanguage"
        >
          <el-option
            v-for="language in sdkLanguages"
            :key="language.value"
            :label="language.label"
            :value="language.value"
          />
        </el-select>
        <el-button
          :disabled="documentationLoading || documentationError || !activeDocument"
          :loading="exportLoading"
          @click="exportPdf"
        >
          {{ $t('ExportAsPDF') }}
        </el-button>
      </div>
    </template>

    <main ref="docsMain" class="sdk-docs-main" @scroll.passive="queueHeadingUpdate">
      <el-skeleton v-if="documentationLoading" :rows="8" animated />

      <div v-else-if="documentationError" class="documentation-state" role="alert">
        <h3>{{ $t('LoadFailed') }}</h3>
        <p>{{ $t('SDKDocumentationLoadFailed') }}</p>
        <el-button type="primary" @click="loadDocumentation">{{ $t('Retry') }}</el-button>
      </div>

      <el-empty v-else-if="!hasDocumentation" :description="$t('SDKDocumentationEmpty')">
        <el-button @click="loadDocumentation">{{ $t('Retry') }}</el-button>
      </el-empty>

      <template v-else>
        <header class="documentation-header">
          <h1>{{ documentationTitle }}</h1>
          <p>{{ documentationDescription }}</p>
          <div class="documentation-meta">
            <template v-if="documentationTab === 'agent'">
              <el-tag effect="plain" size="small">Linux / macOS / Windows</el-tag>
              <el-tag effect="plain" size="small" type="info">Linux systemd</el-tag>
            </template>
            <template v-else-if="documentationTab === 'socket'">
              <el-tag effect="plain" size="small">Unix Domain Socket</el-tag>
              <el-tag effect="plain" size="small" type="info">HTTP / WebSocket</el-tag>
            </template>
            <template v-else-if="documentationTab === 'sdk'">
              <el-tag effect="plain" size="small">{{ sdkRuntime }}</el-tag>
              <el-tag effect="plain" size="small" type="info">
                {{ $t(credentialPolicies ? 'ApplicationCredential' : 'CurlExample') }}
              </el-tag>
            </template>
          </div>
          <nav class="documentation-links">
            <router-link
              :to="{ name: 'IntegrationApplicationList', query: { tab: 'rotations' } }"
              >{{ $t('IntegrationDocsRotationLink') }}</router-link
            >
          </nav>
        </header>

        <el-empty v-if="!activeDocument" :description="$t('SDKDocumentationEmpty')" />
        <div v-else class="documentation-layout" :class="{ 'has-outline': headings.length }">
          <nav
            v-if="headings.length"
            ref="jump"
            class="documentation-jump"
            :aria-label="$t('OnThisPage')"
          >
            <span>{{ $t('OnThisPage') }}</span>
            <el-select
              :model-value="activeHeading"
              :aria-label="$t('OnThisPage')"
              @change="scrollToHeading"
            >
              <el-option
                v-for="heading in headings"
                :key="heading.id"
                :label="heading.text"
                :value="heading.id"
              />
            </el-select>
          </nav>
          <article ref="content" class="documentation-content">
            <MarkdownRenderer
              :source="activeDocument"
              collect-headings
              copyable-code
              class="readme-content"
              @headings-change="onHeadingsChange"
            />
          </article>

          <aside v-if="headings.length" ref="outline" class="documentation-outline">
            <nav :aria-label="$t('OnThisPage')">
              <h3>{{ $t('OnThisPage') }}</h3>
              <button
                v-for="heading in headings"
                :key="heading.id"
                :class="[
                  'outline-link',
                  `outline-link--level-${heading.level}`,
                  { active: activeHeading === heading.id }
                ]"
                :aria-current="activeHeading === heading.id ? 'location' : undefined"
                type="button"
                @click="scrollToHeading(heading.id)"
              >
                {{ heading.text }}
              </button>
            </nav>
          </aside>
        </div>
      </template>
    </main>
  </IBox>
</template>

<script>
import MarkdownRenderer from '@/components/Widgets/MarkdownRenderer/index.vue'
import IBox from '@/components/Common/IBox/index.vue'
import SegmentedControl from '@/components/Common/SegmentedControl/index.vue'
import { printDocumentation } from './documentationPrint'

const sdkLanguageValues = ['python', 'go', 'java', 'node']
const documentationTitles = {
  overview: (t) => t('IntegrationDocsOverview'),
  agent: (t) => t('AgentAccess'),
  socket: (t) => t('SocketAPIAccess'),
  sdk: (t) => t('SDKAccess'),
  protocol: (t) => t('IntegrationDocsProtocol')
}
const documentationTabs = Object.keys(documentationTitles)

export default {
  name: 'SDKList',
  components: {
    IBox,
    MarkdownRenderer,
    SegmentedControl
  },
  data() {
    return {
      activeHeading: '',
      documentationError: false,
      documentationLoading: false,
      documentationRequestId: 0,
      exportLoading: false,
      documentationTab: documentationTabs.includes(this.$route.query.documentation)
        ? this.$route.query.documentation
        : sdkLanguageValues.includes(this.$route.query.sdk_language)
          ? 'sdk'
          : 'overview',
      credentialPolicies: true,
      headingObserver: null,
      headingFrame: null,
      pinnedHeading: '',
      headings: [],
      readme: '',
      sdkLanguage: sdkLanguageValues.includes(this.$route.query.sdk_language)
        ? this.$route.query.sdk_language
        : 'python',
      sdkLanguages: [
        { value: 'python', label: 'Python' },
        { value: 'go', label: 'Go' },
        { value: 'java', label: 'Java' },
        { value: 'node', label: 'Node.js' }
      ],
      sdkRuntime: 'Python 3.9+'
    }
  },
  computed: {
    activeLanguage() {
      return this.documentationTab === 'sdk' ? this.sdkLanguage : 'python'
    },
    documentationOptions() {
      return documentationTabs.map((value) => ({
        value,
        label: documentationTitles[value](this.$t)
      }))
    },
    documentationTitle() {
      return documentationTitles[this.documentationTab](this.$t)
    },
    documentationDescription() {
      if (this.documentationTab === 'agent') return this.$t('AgentDescription')
      if (this.documentationTab === 'socket') return this.$t('SocketAPIDescription')
      if (this.documentationTab === 'overview') return this.$t('IntegrationDocsOverviewDescription')
      if (this.documentationTab === 'protocol') return this.$t('IntegrationDocsProtocolDescription')
      return this.credentialPolicies ? this.$t('SDKDescription') : this.$t('CurlDescription')
    },
    activeDocument() {
      const marker = `${this.documentationTab}-doc`
      const startMarker = `<!-- ${marker}:start -->`
      const endMarker = `<!-- ${marker}:end -->`
      const start = this.readme.indexOf(startMarker)
      const end = this.readme.indexOf(endMarker)
      if (start === -1 || end === -1 || end <= start) {
        return ['overview', 'protocol', 'socket'].includes(this.documentationTab) ? '' : this.readme
      }
      return this.readme.slice(start + startMarker.length, end).trim()
    },
    hasDocumentation() {
      return Boolean(this.readme)
    }
  },
  watch: {
    '$i18n.locale'() {
      this.loadDocumentation()
    },
    '$route.query.documentation'() {
      if (this.$route.name === 'IntegrationApplicationList' && this.$route.query.tab === 'docs') {
        this.syncDocumentationFromRoute()
      }
    },
    '$route.query.sdk_language'() {
      if (this.$route.name === 'IntegrationApplicationList' && this.$route.query.tab === 'docs') {
        this.syncDocumentationFromRoute()
      }
    }
  },
  mounted() {
    this.loadDocumentation()
  },
  activated() {
    this.syncDocumentationFromRoute()
    this.$nextTick(this.observeHeadings)
  },
  deactivated() {
    this.disconnectHeadingObserver()
  },
  beforeUnmount() {
    this.documentationRequestId += 1
    this.disconnectHeadingObserver()
  },
  methods: {
    async exportPdf() {
      if (
        this.exportLoading ||
        this.documentationLoading ||
        this.documentationError ||
        !this.activeDocument
      ) {
        return
      }
      this.exportLoading = true
      const label =
        this.documentationTab === 'agent'
          ? this.$t('AgentAccess')
          : this.documentationTab === 'sdk'
            ? `${this.sdkLanguages.find(({ value }) => value === this.sdkLanguage)?.label || this.sdkLanguage} SDK`
            : this.documentationTitle
      try {
        await this.$nextTick()
        await printDocumentation(this.$refs.docsMain, {
          title: `JumpServer PAM - ${label}`,
          language: this.$i18n.locale
        })
      } catch {
        this.$message.error(this.$t('Failed'))
      } finally {
        this.exportLoading = false
      }
    },
    syncDocumentationFromRoute() {
      const language = this.$route.query.sdk_language
      const requestedTab = this.$route.query.documentation
      const tab = documentationTabs.includes(requestedTab)
        ? requestedTab
        : sdkLanguageValues.includes(language)
          ? 'sdk'
          : 'overview'
      const sdkLanguage = sdkLanguageValues.includes(language) ? language : 'python'
      if (this.documentationTab === tab && (tab !== 'sdk' || this.sdkLanguage === sdkLanguage)) {
        return
      }
      const previousLanguage = this.activeLanguage
      this.disconnectHeadingObserver()
      this.documentationTab = tab
      if (tab === 'sdk') this.sdkLanguage = sdkLanguage
      this.headings = []
      this.activeHeading = ''
      this.$refs.docsMain?.scrollTo({ top: 0 })
      if (previousLanguage !== this.activeLanguage) this.loadDocumentation()
    },
    async loadDocumentation() {
      const requestId = ++this.documentationRequestId
      const language = this.activeLanguage
      this.disconnectHeadingObserver()
      this.headings = []
      this.activeHeading = ''
      this.documentationLoading = true
      this.documentationError = false
      try {
        const data = await this.$axios.get('/api/v1/accounts/integration-applications/sdks/', {
          params: { language }
        })
        if (requestId !== this.documentationRequestId) return
        this.readme = data.readme || ''
        this.sdkRuntime = data.runtime || language
        this.credentialPolicies = data.credential_policies ?? language === 'python'
        if (data.languages?.length) this.sdkLanguages = data.languages
      } catch {
        if (requestId !== this.documentationRequestId) return
        this.readme = ''
        this.documentationError = true
      } finally {
        if (requestId === this.documentationRequestId) this.documentationLoading = false
      }
    },
    onHeadingsChange(headings) {
      this.headings = headings
      this.activeHeading = headings[0]?.id || ''
      this.$nextTick(this.observeHeadings)
    },
    selectDocumentation(tab) {
      if (!documentationTabs.includes(tab) || this.documentationTab === tab) {
        return
      }
      const previousLanguage = this.activeLanguage
      this.disconnectHeadingObserver()
      this.documentationTab = tab
      this.syncLanguageQuery()
      this.headings = []
      this.activeHeading = ''
      this.$refs.docsMain?.scrollTo({ top: 0 })
      if (previousLanguage !== this.activeLanguage) this.loadDocumentation()
    },
    selectSDKLanguage(language) {
      if (this.sdkLanguage === language) return
      this.sdkLanguage = language
      this.syncLanguageQuery()
      this.$refs.docsMain?.scrollTo({ top: 0 })
      this.loadDocumentation()
    },
    syncLanguageQuery() {
      const language = this.documentationTab === 'sdk' ? this.sdkLanguage : undefined
      if (
        this.$route.query.sdk_language === language &&
        this.$route.query.documentation === this.documentationTab
      ) {
        return
      }
      const query = { ...this.$route.query }
      query.documentation = this.documentationTab
      if (language) query.sdk_language = language
      else delete query.sdk_language
      this.$router.replace({ path: this.$route.path, query, hash: this.$route.hash })
    },
    disconnectHeadingObserver() {
      this.headingObserver?.disconnect()
      this.headingObserver = null
      if (this.headingFrame !== null) cancelAnimationFrame(this.headingFrame)
      this.headingFrame = null
      this.pinnedHeading = ''
    },
    observeHeadings() {
      this.disconnectHeadingObserver()
      const { docsMain, content } = this.$refs
      if (!docsMain || !content || !this.headings.length) return
      this.headingObserver = new ResizeObserver(this.queueHeadingUpdate)
      this.headingObserver.observe(docsMain)
      this.headingObserver.observe(content)
      this.queueHeadingUpdate()
    },
    queueHeadingUpdate() {
      if (this.headingFrame !== null || !this.headings.length) return
      this.headingFrame = requestAnimationFrame(() => {
        this.headingFrame = null
        this.updateActiveHeading()
      })
    },
    headingAnchor() {
      return (
        this.$refs.docsMain.getBoundingClientRect().top + (this.$refs.jump?.offsetHeight || 0) + 16
      )
    },
    updateActiveHeading() {
      const { docsMain, content } = this.$refs
      if (!docsMain?.clientHeight || !content || !this.headings.length) return
      const max = docsMain.scrollHeight - docsMain.clientHeight
      // Several short sections can share the same final scroll position.
      if (max > 0 && docsMain.scrollTop >= max - 1) {
        this.activeHeading = this.pinnedHeading || this.headings.at(-1).id
      } else if (max > 0) {
        this.pinnedHeading = ''
        const anchor = this.headingAnchor()
        let current = this.headings[0].id
        for (const heading of content.querySelectorAll('h2[id], h3[id]')) {
          if (heading.getBoundingClientRect().top > anchor + 1) break
          current = heading.id
        }
        this.activeHeading = current
      }
      this.$nextTick(this.revealHeading)
    },
    revealHeading() {
      const outline = this.$refs.outline
      const link = outline?.querySelector('.outline-link.active')
      if (!link?.offsetHeight) return
      if (this.activeHeading === this.headings[0]?.id) {
        outline.scrollTop = 0
        return
      }
      const item = link.getBoundingClientRect()
      const bounds = outline.getBoundingClientRect()
      if (item.top < bounds.top) outline.scrollTop += item.top - bounds.top
      if (item.bottom > bounds.bottom) outline.scrollTop += item.bottom - bounds.bottom
    },
    scrollToHeading(id) {
      const { docsMain, content } = this.$refs
      const target = content?.querySelector('#' + CSS.escape(id))
      if (!target || !docsMain) return
      const top = docsMain.scrollTop + target.getBoundingClientRect().top - this.headingAnchor()
      this.pinnedHeading = top >= docsMain.scrollHeight - docsMain.clientHeight - 1 ? id : ''
      docsMain.scrollTop = top
      this.activeHeading = id
      this.$nextTick(this.revealHeading)
    }
  }
}
</script>

<style lang="scss" scoped>
.sdk-docs-shell {
  display: flex;
  flex-direction: column;
  container-type: inline-size;
  height: 100%;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
  flex: 1 1 auto !important;
}

.sdk-docs-shell :deep(> .el-card__header) {
  flex-shrink: 0;
}

.sdk-docs-shell :deep(> .el-card__body) {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.documentation-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.documentation-controls .el-button {
  margin-left: auto;
}

.documentation-picker {
  display: none;
}

.sdk-language-select {
  width: 128px;
}

.sdk-docs-main {
  container-type: size;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  color: var(--el-text-color-primary);
}

.documentation-header {
  max-width: 1240px;
  margin: 0 auto 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.documentation-header h1 {
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
}

.documentation-header p {
  max-width: 80ch;
  margin: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.75;
}

.documentation-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.documentation-meta:empty {
  display: none;
}

.documentation-links {
  margin-top: 12px;
  font-size: 12px;
}

.documentation-links a {
  color: var(--el-color-primary);
  color: color-mix(in srgb, var(--el-color-primary) 65%, var(--el-text-color-primary));
  text-decoration: underline;
  text-underline-offset: 3px;
}

.documentation-links a:hover {
  color: var(--el-color-primary-dark-2);
}

.documentation-state {
  display: flex;
  min-height: 220px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  text-align: center;
}

.documentation-state h3 {
  margin: 0 0 8px;
  font-size: 16px;
}

.documentation-state p {
  max-width: 52ch;
  margin: 0 0 16px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.6;
}

.documentation-layout {
  display: grid;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  align-items: start;
  gap: 24px;
  grid-template-columns: minmax(0, 1fr);
}

.documentation-layout.has-outline {
  grid-template-columns: minmax(0, 1fr) 200px;
}

.documentation-content {
  min-width: 0;
}

.documentation-jump {
  display: none;
  align-items: center;
  position: sticky;
  top: 0;
  z-index: 2;
  gap: 12px;
  padding: 8px 0;
  background: var(--panel-background-color, var(--el-bg-color));
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.documentation-jump :deep(.el-select) {
  flex: 1 1 220px;
  min-width: 0;
  max-width: 460px;
}

.documentation-outline {
  position: sticky;
  top: 0;
  min-width: 0;
  align-self: start;
  grid-column: 2;
  grid-row: 1;
  max-height: 100cqh;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.documentation-outline nav {
  display: flex;
  padding-left: 16px;
  border-left: 1px solid var(--el-border-color-lighter);
  flex-direction: column;
  gap: 3px;
}

.documentation-outline h3 {
  margin: 0 0 8px;
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 600;
}

.outline-link {
  min-height: 30px;
  padding: 5px 8px;
  border: 0;
  border-radius: 4px;
  color: var(--el-text-color-regular);
  background: transparent;
  cursor: pointer;
  font-size: 12px;
  line-height: 1.5;
  text-align: left;
  overflow-wrap: anywhere;
}

.outline-link--level-3 {
  padding-left: 20px;
}

.outline-link--level-2 {
  margin-top: 8px;
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.outline-link--level-2:first-of-type {
  margin-top: 0;
}

.outline-link:hover,
.outline-link.active {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.outline-link:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.readme-content {
  width: 100%;
  max-width: 1000px;
  color: var(--el-text-color-primary);
  font-size: 13px;
  line-height: 1.75;
}

.readme-content :deep(h1:first-child) {
  display: none;
}

.readme-content :deep(h2),
.readme-content :deep(h3) {
  color: var(--el-text-color-primary);
  line-height: 1.5;
  scroll-margin-top: 16px;
}

.readme-content :deep(h2) {
  margin: 28px 0 12px;
  padding-top: 20px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 18px;
  font-weight: 600;
}

.readme-content :deep(h2:first-of-type) {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}

.readme-content :deep(h3) {
  margin: 20px 0 10px;
  font-size: 15px;
  font-weight: 600;
}

.readme-content :deep(p),
.readme-content :deep(ul),
.readme-content :deep(ol) {
  margin: 0 0 14px;
}

.readme-content :deep(ul),
.readme-content :deep(ol) {
  padding-left: 22px;
}

.readme-content :deep(li) {
  margin: 5px 0;
}

.readme-content :deep(code:not(pre code)) {
  padding: 2px 4px;
  border-radius: 4px;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-light);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.readme-content :deep(.markdown-code-block) {
  border-radius: 4px;
}

.readme-content :deep(pre) {
  padding: 12px;
  background: var(--el-fill-color-light);
  line-height: 1.6;
}

.readme-content :deep(pre code) {
  background: transparent;
  color: var(--el-text-color-primary);
  font-size: 12px;
}

.readme-content :deep(blockquote) {
  margin: 16px 0;
  padding: 10px 14px;
  border-left: 2px solid var(--el-color-primary);
  color: var(--el-text-color-regular);
  background: var(--el-color-primary-light-9);
}

.readme-content :deep(blockquote > :last-child) {
  margin-bottom: 0;
}

.readme-content :deep(table) {
  display: block;
  width: 100%;
  max-width: 100%;
  margin: 16px 0;
  overflow-x: auto;
  border-collapse: collapse;
}

.readme-content :deep(th),
.readme-content :deep(td) {
  min-width: 140px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.readme-content :deep(th) {
  background: var(--el-fill-color-light);
  font-size: 12px;
  font-weight: 600;
}

.readme-content :deep(a) {
  color: var(--el-color-primary);
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
}

.readme-content :deep(*)::selection {
  background: var(--el-color-primary-light-7);
}

@container (max-width: 1000px) {
  .documentation-layout.has-outline {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }

  .documentation-header {
    margin-bottom: 0;
    border-bottom: 0;
    padding-bottom: 8px;
  }

  .documentation-jump {
    display: flex;
  }

  .documentation-outline {
    display: none;
  }
}

@container (max-width: 860px) {
  .documentation-controls .segmented-control {
    display: none;
  }

  .documentation-picker {
    display: inline-block;
    flex: 1 1 136px;
    min-width: 0;
    max-width: 320px;
  }

  .sdk-language-select {
    width: 96px;
  }
}

@container (max-width: 560px) {
  .sdk-docs-shell :deep(> .el-card__header),
  .sdk-docs-shell :deep(> .el-card__body) {
    padding: 12px;
  }

  .sdk-docs-shell :deep(> .el-card__body) {
    padding-bottom: 32px;
  }

  .documentation-controls {
    gap: 8px;
  }

  .documentation-controls:has(.sdk-language-select) .documentation-picker {
    flex-basis: 90px;
  }

  .documentation-controls :deep(.el-select__wrapper),
  .documentation-controls .el-button,
  .documentation-jump :deep(.el-select__wrapper) {
    min-height: 32px;
  }

  .documentation-jump .el-select {
    flex-basis: 0;
  }
}
</style>
