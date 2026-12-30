<template>
  <Dialog
    :visible="true"
    :title="item.name"
    :show-cancel="false"
    :confirm-title="canCopy ? 'OpsLibrary.CopyToWorkspace' : 'Close'"
    width="860px"
    @confirm="canCopy ? $emit('copy', current) : $emit('close')"
    @update:visible="!$event && $emit('close')"
  >
    <div v-loading="loading">
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item :label="$t('Type')">
          {{ type === 'project' ? $t('OpsRevision.Fields.project') : current.resource_type?.label }}
        </el-descriptions-item>
        <el-descriptions-item v-if="!isTemplate" :label="$t('OpsLibrary.SourceRevision')">
          {{ sourceRevision }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('OpsLibrary.Publisher')">
          {{ current.publisher?.name || current.created_by || '-' }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('OpsLibrary.Copies')">
          {{ current.copies ?? 0 }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('DateCreated')" :span="2">
          {{ dateCreated }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('Comment')" :span="2">
          {{ current.comment || '-' }}
        </el-descriptions-item>
        <template v-if="isTemplate">
          <el-descriptions-item :label="$t('OpsLibrary.JobType')">
            {{ jobTypeLabel }}
          </el-descriptions-item>
          <el-descriptions-item :label="$t('OpsRunOptions.Title')">
            {{ runOptionsText }}
          </el-descriptions-item>
          <el-descriptions-item v-if="isProjectTemplate" :label="$t('OpsPlaybookEntry.Label')">
            {{ entryText }}
          </el-descriptions-item>
          <el-descriptions-item v-else :label="$t('Module')">
            {{ moduleOf(script || content) }}
          </el-descriptions-item>
          <el-descriptions-item :label="$t('Timeout')">{{ timeoutText }}</el-descriptions-item>
        </template>
        <el-descriptions-item v-else-if="type === 'script'" :label="$t('Module')" :span="2">
          {{ moduleOf(content) }}
        </el-descriptions-item>
      </el-descriptions>

      <!-- What the copy of a job template creates besides the template. -->
      <el-alert
        v-if="bundled"
        type="info"
        :closable="false"
        class="ops-library-preview__note"
        :title="bundledText"
      />
      <el-alert
        v-if="requires"
        type="warning"
        :closable="false"
        class="ops-library-preview__note"
        :title="$t('OpsLibrary.Requires')"
      >
        <ul class="ops-library-preview__requires">
          <li v-for="line in requiresLines" :key="line">{{ line }}</li>
        </ul>
      </el-alert>

      <template v-if="code !== null">
        <h4 class="ops-library-preview__title">{{ $t('OpsLibrary.Script') }}</h4>
        <pre class="ops-library-preview__code">{{ code }}</pre>
      </template>

      <template v-if="files.length">
        <h4 class="ops-library-preview__title">{{ $t('OpsLibrary.Files') }}</h4>
        <el-alert
          v-if="gitText"
          type="info"
          :closable="false"
          :title="gitText"
          class="ops-library-preview__git"
        />
        <LibraryFiles :item-id="current.id" :files="files" />
      </template>

      <template v-for="section in parameterSections" :key="section.key">
        <h4 class="ops-library-preview__title">{{ section.title }}</h4>
        <el-table :data="section.items" size="small" :empty-text="$t('NoData')">
          <el-table-column :label="$t('Name')" prop="name" min-width="120" />
          <el-table-column
            :label="$t('OpsJobParameters.ParameterName')"
            prop="var_name"
            min-width="120"
          />
          <el-table-column :label="$t('DefaultValue')" prop="default_value" min-width="120" />
          <el-table-column :label="$t('OpsLibrary.VariableRequired')" width="90">
            <template #default="{ row }">{{ row.required ? $t('Yes') : $t('No') }}</template>
          </el-table-column>
          <el-table-column :label="$t('Tip')" prop="tips" min-width="120" show-overflow-tooltip />
        </el-table>
      </template>
    </div>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { describeRunOptions } from '@/utils/jms/runOptions'
import { entryDisplay } from '@/utils/jms/playbookEntry'
import LibraryFiles from './LibraryFiles.vue'
import { itemFiles, itemParameters, itemRequires, libraryItemUrl, resourceTypeOf } from './library'

// A market item: what was published, and for job templates what a copy brings along and
// what it has to set up again.
export default {
  name: 'LibraryItemPreview',
  components: { Dialog, LibraryFiles },
  props: {
    item: { type: Object, required: true },
    canCopy: { type: Boolean, default: false }
  },
  emits: ['close', 'copy'],
  data() {
    return {
      loading: false,
      detail: null
    }
  },
  computed: {
    current() {
      return this.detail || this.item
    },
    content() {
      return this.current.content || {}
    },
    type() {
      return resourceTypeOf(this.current)
    },
    isTemplate() {
      return this.type === 'job_template'
    },
    isProjectTemplate() {
      return this.isTemplate && !!this.content.project
    },
    script() {
      return this.isTemplate ? this.content.script || null : null
    },
    project() {
      return this.isTemplate ? this.content.project || null : null
    },
    bundled() {
      return this.script || this.project
    },
    bundledText() {
      const bundled = this.bundled
      if (!bundled) return ''
      const resource = this.script
        ? this.$t('OpsLibrary.BundledScript')
        : this.$t('OpsLibrary.BundledProject')
      const params = { resource, name: bundled.name, version: `v${bundled.revision}` }
      return bundled.pinned
        ? this.$t('OpsLibrary.BundledPinned', params)
        : this.$t('OpsLibrary.BundledLatest', params)
    },
    code() {
      if (this.type === 'script') return this.content.args || ''
      if (this.isTemplate && !this.isProjectTemplate) {
        return (this.script || this.content).args || ''
      }
      return null
    },
    files() {
      return itemFiles(this.current)
    },
    gitText() {
      const git = this.type === 'project' ? this.content.git : this.project?.git
      if (!git?.url) return ''
      return this.$t('OpsLibrary.GitSource', {
        url: git.url,
        ref: git.ref || '-',
        commit: (git.commit || '').slice(0, 7) || '-'
      })
    },
    requires() {
      return itemRequires(this.current)
    },
    requiresLines() {
      const requires = this.requires
      if (!requires) return []
      const join = (list) => list.join(', ')
      const lines = [this.$t('OpsLibrary.RequiresTargets')]
      if (requires.inventory) {
        lines.push(this.$t('OpsLibrary.RequiresInventory', { name: requires.inventory }))
      }
      if (requires.groups.length) {
        lines.push(this.$t('OpsLibrary.RequiresGroups', { names: join(requires.groups) }))
      }
      if (requires.targetGroup) {
        lines.push(this.$t('OpsLibrary.RequiresTargetGroup', { name: requires.targetGroup }))
      }
      if (requires.variableSets.length) {
        lines.push(
          this.$t('OpsLibrary.RequiresVariableSets', { names: join(requires.variableSets) })
        )
      }
      if (requires.credentials.length) {
        const names = requires.credentials.map((c) => (c.kind ? `${c.name} (${c.kind})` : c.name))
        lines.push(this.$t('OpsLibrary.RequiresCredentials', { names: join(names) }))
      }
      return lines
    },
    parameterSections() {
      const sections = [
        {
          key: 'own',
          title: this.$t('OpsJobParameters.Parameters'),
          items: itemParameters(this.current)
        }
      ]
      const inherited = this.bundled?.parameters
      if (Array.isArray(inherited) && inherited.length) {
        sections.push({
          key: 'inherited',
          title: this.$t('OpsLibrary.InheritedParameters', { name: this.bundled.name }),
          items: inherited
        })
      }
      return sections
    },
    sourceRevision() {
      const version = this.current.source_revision
      return version ? `v${version}` : '-'
    },
    jobTypeLabel() {
      return this.content.type === 'playbook' ? this.$t('PlaybookJob') : this.$t('ScriptJob')
    },
    entryText() {
      return entryDisplay(this.content.playbook_entry, this.$t('OpsPlaybookEntry.Default'))
    },
    timeoutText() {
      const timeout = Number(this.content.timeout)
      return timeout > 0 ? `${timeout}s` : '-'
    },
    runOptionsText() {
      const labels = {
        check: this.$t('OpsRunOptions.DryRun'),
        diff: this.$t('OpsRunOptions.Diff'),
        forks: this.$t('OpsRunOptions.Forks'),
        tags: this.$t('OpsRunOptions.Tags'),
        skip_tags: this.$t('OpsRunOptions.SkipTags'),
        limit: this.$t('OpsRunOptions.Limit'),
        verbosity: this.$t('OpsRunOptions.Verbosity')
      }
      const items = describeRunOptions(this.content.run_options)
      if (!items.length) return this.$t('OpsRunOptions.DefaultOptions')
      return items
        .map(({ key, value }) => (value === true ? labels[key] : `${labels[key]}: ${value}`))
        .join(' · ')
    },
    dateCreated() {
      return this.current.date_created ? toSafeLocalDateStr(this.current.date_created) : '-'
    }
  },
  async created() {
    // List rows include the content too; reload in case the row is stale.
    this.loading = true
    try {
      this.detail = await this.$axios.get(libraryItemUrl(this.item.id))
    } finally {
      this.loading = false
    }
  },
  methods: {
    moduleOf(source) {
      return source?.module || '-'
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-library-preview__title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 500;
}

.ops-library-preview__note {
  margin-top: 12px;
}

.ops-library-preview__git {
  margin-bottom: 8px;
}

.ops-library-preview__requires {
  margin: 4px 0 0;
  padding-left: 18px;
}

.ops-library-preview__code {
  max-height: 320px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  font-family: var(--el-font-family-mono, monospace);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
