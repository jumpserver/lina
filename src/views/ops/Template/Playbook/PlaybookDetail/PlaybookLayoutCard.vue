<template>
  <IBox v-loading="loading" :title="$t('OpsPlaybookEntry.Layout')" class="playbook-layout">
    <div class="playbook-layout__section">
      <div class="playbook-layout__label">{{ $t('OpsPlaybookEntry.Entries') }}</div>
      <el-table v-if="layout.entries.length" :data="layout.entries" size="small">
        <el-table-column :label="$t('OpsPlaybookEntry.Label')" prop="name" min-width="160">
          <template #default="{ row }">
            <span>{{ row.name }}</span>
            <el-tag v-if="row.is_default" class="playbook-layout__tag" size="small" type="info">
              {{ $t('OpsPlaybookEntry.Default') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          v-if="layout.kind === 'script'"
          :label="$t('OpsJobConsole.ExecutionMethod')"
          width="140"
        >
          <template #default="{ row }">{{
            { shell: 'Shell', python: 'Python', win_shell: 'PowerShell' }[row.module]
          }}</template>
        </el-table-column>
        <el-table-column
          v-else
          :label="$t('OpsPlaybookEntry.PlayCount')"
          prop="plays"
          width="120"
        />
      </el-table>
      <div v-else class="playbook-layout__empty">{{ $t('OpsPlaybookEntry.NoEntries') }}</div>
      <div class="playbook-layout__help">
        {{
          $t(
            layout.kind === 'script'
              ? 'OpsJobConsole.ScriptEntries'
              : 'OpsPlaybookEntry.EntriesHelp'
          )
        }}
      </div>
    </div>
    <div v-if="layout.kind !== 'script'" class="playbook-layout__section">
      <div class="playbook-layout__label">{{ $t('OpsPlaybookEntry.Directories') }}</div>
      <div v-if="layout.directories.length" class="playbook-layout__tags">
        <el-tag v-for="name in layout.directories" :key="name" size="small">{{ name }}/</el-tag>
      </div>
      <div v-else class="playbook-layout__empty">-</div>
    </div>
    <div v-if="layout.kind !== 'script' && layout.excluded.length" class="playbook-layout__section">
      <div class="playbook-layout__label">{{ $t('OpsPlaybookEntry.Excluded') }}</div>
      <div class="playbook-layout__tags">
        <el-tag v-for="name in layout.excluded" :key="name" size="small" type="warning">
          {{ name }}
        </el-tag>
      </div>
      <div class="playbook-layout__help">{{ $t('OpsPlaybookEntry.ExcludedHelp') }}</div>
    </div>
  </IBox>
</template>

<script>
import { IBox } from '@/components'
import { playbookLayoutUrl } from '@/utils/jms/playbookEntry'

// Entry files, standard directories and what runs leave out of a playbook project.
export default {
  name: 'PlaybookLayoutCard',
  components: { IBox },
  props: {
    playbookId: { type: String, required: true }
  },
  data() {
    return {
      loading: false,
      layout: { default: '', entries: [], directories: [], excluded: [] }
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    async load() {
      this.loading = true
      try {
        this.layout = {
          ...this.layout,
          ...(await this.$axios.get(playbookLayoutUrl(this.playbookId)))
        }
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.playbook-layout__section + .playbook-layout__section {
  margin-top: 16px;
}

.playbook-layout__label {
  margin-bottom: 8px;
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.playbook-layout__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.playbook-layout__tag {
  margin-left: 8px;
}

.playbook-layout__help,
.playbook-layout__empty {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
