<template>
  <GenericListTableDialog
    v-bind="config"
    :header-actions="headerActions"
    :visible="visible"
    @update:visible="$emit('update:visible', $event)"
  />
  <Dialog
    v-if="choosing"
    v-model:visible="choosing"
    :title="$t('OpsPlaybookEntry.Placeholder')"
    @confirm="loadFile"
  >
    <el-select v-model="entry" :placeholder="$t('OpsPlaybookEntry.Placeholder')">
      <el-option v-for="item in entries" :key="item.name" :value="item.name" :label="item.name" />
    </el-select>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import { projectFileUrl, SCRIPTS_URL } from '@/utils/jms/quickScript'
import { playbookLayoutUrl } from '@/utils/jms/playbookEntry'
import { GenericListTableDialog } from '@/layout/components'
import { ActionsFormatter } from '@/components/Table/TableFormatters'

export default {
  components: {
    Dialog,
    GenericListTableDialog
  },
  props: {
    account: {
      type: Object,
      default: () => ({})
    },
    visible: {
      type: Boolean,
      default: false
    }
  },
  emits: ['update:visible', 'select'],
  data() {
    return {
      choosing: false,
      project: null,
      entries: [],
      entry: '',
      loading: false,
      config: {
        title: this.$t('SelectAdhoc'),
        visible: false,
        width: '60%',
        tableConfig: {
          hasSelection: false,
          url: '/api/v1/ops/projects/catalog/?kind=script',
          columns: ['name', 'source_type', 'comment', 'actions'],
          columnsMeta: {
            name: {
              title: this.$tc('Name'),
              formatter: (row) => {
                return row?.name || '-'
              }
            },
            actions: {
              formatter: ActionsFormatter,
              formatterArgs: {
                hasUpdate: false,
                hasClone: false,
                hasDelete: false,
                extraActions: [
                  {
                    title: this.$tc('Select'),
                    name: 'select',
                    icon: 'action-import',
                    can: true,
                    type: 'primary',
                    callback: ({ row }) => this.select(row)
                  }
                ]
              }
            }
          }
        }
      },
      headerActions: {
        hasImport: false,
        hasExport: false,
        hasLeftActions: false,
        hasColumnSetting: false,
        searchConfig: {
          excludeFields: ['only_mine'],
          getUrlQuery: false
        }
      }
    }
  },
  methods: {
    async select(row) {
      if (this.loading) return
      this.loading = true
      try {
        if (row.model === 'script') {
          this.finish(await this.$axios.get(SCRIPTS_URL + row.id + '/'))
          return
        }
        const [project, layout] = await Promise.all([
          this.$axios.get('/api/v1/ops/projects/' + row.id + '/'),
          this.$axios.get(playbookLayoutUrl(row.id))
        ])
        if (!layout.entries?.length) {
          this.$message.warning(this.$t('OpsPlaybookEntry.NoEntries'))
          return
        }
        this.project = project
        this.entries = layout.entries
        this.entry = layout.default || (this.entries.length === 1 ? this.entries[0].name : '')
        if (this.entries.length > 1) this.choosing = true
        else await this.loadFile()
      } finally {
        this.loading = false
      }
    },
    async loadFile() {
      const entry = this.entries.find((item) => item.name === this.entry)
      if (!entry) return
      const { content } = await this.$axios.get(projectFileUrl(this.project.id), {
        params: { key: entry.name }
      })
      this.finish({
        ...this.project,
        projectEntry: entry.name,
        module: entry.module,
        args: content
      })
    },
    finish(script) {
      this.choosing = false
      this.$emit('select', script)
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style scoped></style>
