<template>
  <GenericListTable
    ref="list"
    :key="workspaceId"
    :header-actions="headerActions"
    :table-config="tableConfig"
    :table-metadata-provider="getMetadata"
    :drawer-props="{ groups, initialType: selectedType }"
    :get-drawer-title="getActionDrawerTitle"
    @detail-delete-success="$refs.list.reloadTable()"
  />
</template>

<script>
import { createSourceIdCache } from '@/api/common'
import GenericListTable from '@/components/Table/DrawerListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { deleteBound } from '@/views/ops/Binding/deleteGuard'
import {
  variableType,
  loadWorkspaceVariables,
  structuredKinds,
  variableGroups,
  variableTypeLabel,
  workspaceVariablePage
} from '@/utils/jms/credentials'

function resource(row) {
  return row.model === 'credential' ? 'Credential' : 'VariableSet'
}

export default {
  components: { GenericListTable },
  data() {
    return {
      groups: [],
      selectedType: '',
      tableConfig: {
        // Shared table identity. The request and metadata providers join the two resource APIs.
        name: 'OpsWorkspaceVariables',
        url: '/api/v1/ops/workspace-variables/',
        request: this.requestPage,
        hasSelection: this.can('delete', 'variableset') || this.can('delete', 'credential'),
        canSelect: (row) => this.can('delete', row.model),
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'type',
            'group',
            'value',
            'comment',
            'created_by',
            'date_updated',
            'actions'
          ]
        },
        columnsMeta: {
          name: { formatterArgs: { can: true, getRoute: ({ row }) => resource(row) + 'Detail' } },
          type: { formatter: (row) => variableTypeLabel(this.$t, row.type) },
          value: {
            formatter: (row) => {
              if (row.type === 'text') return row.variables[0].value
              if (row.type === 'bundle') return row.variables.map((item) => item.name).join(', ')
              return '******'
            }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasClone: false,
              hasUpdate: true,
              canUpdate: ({ row }) => this.can('change', row.model),
              onUpdate: ({ row }) =>
                this.$refs.list.onUpdate({
                  row,
                  route: { name: resource(row) + 'Update', params: { id: row.id } }
                }),
              hasDelete: true,
              canDelete: ({ row }) => this.can('delete', row.model),
              onDelete: ({ row, reload }) =>
                deleteBound(this, {
                  url: '/api/v1/ops/' + row.path + '/' + row.id + '/',
                  name: row.name,
                  onDeleted: reload
                })
            }
          }
        }
      }
    }
  },
  computed: {
    workspaceId() {
      return this.$store.getters['opsWorkspace/current']?.id
    },
    createTypes() {
      return [
        ...(this.can('add', 'variableset') ? ['text', 'secret'] : []),
        ...(this.can('add', 'credential') ? structuredKinds : [])
      ]
    },
    headerActions() {
      const types = this.createTypes
      const bulk = this.can('delete', 'variableset') || this.can('delete', 'credential')
      return {
        hasCreate: false,
        canCreate: !!types.length,
        moreCreates: types.length
          ? {
              name: 'actionMoreCreate',
              title: this.$t('OpsVariableSet.Create'),
              icon: 'plus',
              type: 'primary',
              dropdown: types.map((name) => ({
                name,
                title: variableTypeLabel(this.$t, name),
                divided: name === 'username_password' && types.includes('text')
              })),
              callback: ({ name }) => this.create(name)
            }
          : null,
        hasRefresh: true,
        hasImport: false,
        hasExport: false,
        hasMoreActions: bulk,
        hasBulkDelete: bulk,
        canBulkDelete: bulk,
        performBulkDelete: this.deleteSelected
      }
    }
  },
  methods: {
    can(action, model) {
      return (
        this.$store.getters['opsWorkspace/perms'].edit &&
        this.$hasPerm('ops.' + action + '_' + model)
      )
    },
    async getMetadata() {
      const field = (key) => ({ type: 'string', label: this.$t(key), operators: ['icontains'] })
      const name = field('Name'),
        group = field('OpsJobParameters.Group'),
        comment = field('Comment')
      const kinds = [
        ...(this.$hasPerm('ops.view_variableset') ? ['text', 'secret', 'bundle'] : []),
        ...(this.$hasPerm('ops.view_credential') ? structuredKinds : [])
      ]
      const type = {
        label: this.$t('Type'),
        type: 'choice',
        multiple: false,
        operators: ['exact'],
        choices: kinds.map((value) => ({ value, label: variableTypeLabel(this.$t, value) }))
      }
      return {
        actions: {
          GET: {
            name,
            type,
            group,
            value: field('OpsVariableSet.Value'),
            comment,
            created_by: field('CreatedBy'),
            date_updated: { type: 'datetime', label: this.$t('DateUpdated') }
          }
        },
        filters: { name, type, group, comment },
        search: {
          param: 'search',
          fields: [name, group, comment].map((f, i) => ({
            ...f,
            name: ['name', 'group', 'comment'][i],
            lookup: 'icontains'
          })),
          operators: ['icontains_any', 'icontains_all'],
          default_operator: 'icontains_any'
        },
        ordering: { fields: ['name', 'group', 'type', 'date_updated'].map((name) => ({ name })) }
      }
    },
    async requestPage(url, { signal }) {
      const rows = await loadWorkspaceVariables(this, signal)
      if (!signal?.aborted) this.groups = variableGroups(rows).map((group) => group.name)
      return { data: workspaceVariablePage(rows, url) }
    },
    create(type) {
      if (!this.createTypes.includes(type)) return
      this.selectedType = type
      const component = structuredKinds.includes(type)
        ? () => import('../Credential/CredentialCreateUpdate.vue')
        : () => import('./VariableSetCreateUpdate.vue')
      this.$refs.list.onCreate({ payload: { component } })
    },
    getActionDrawerTitle({ action, row }) {
      if (action === 'detail') return row.name
      const type = action === 'create' ? this.selectedType : variableType(row)
      if (action === 'update') this.selectedType = type
      return (
        this.$t(action === 'update' ? 'OpsVariableSet.Update' : 'OpsVariableSet.Create') +
        ' · ' +
        variableTypeLabel(this.$t, type)
      )
    },
    async deleteSelected(selected) {
      const workspaceId = this.workspaceId
      for (const path of new Set(selected.map((row) => row.path))) {
        const ids = selected
          .filter((row) => row.path === path && this.can('delete', row.model))
          .map((row) => row.id)
        if (!ids.length) continue
        const { spm } = await createSourceIdCache(ids)
        if (!spm || workspaceId !== this.workspaceId) throw new Error(this.$t('BulkDeleteErrorMsg'))
        await this.$axios.delete('/api/v1/ops/' + path + '/?spm=' + encodeURIComponent(spm))
      }
    }
  }
}
</script>
