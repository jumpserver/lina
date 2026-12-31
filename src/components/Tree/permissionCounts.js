// Keep scopes in display order for the menu and row selection.
export function permissionCountSettings(vm, userTree = false) {
  const t = vm.$t
  const options = [
    {
      value: 'direct',
      label: t('PermissionTree.Direct'),
      help: userTree ? t('UserTreePermissionScopeDirect') : t('NodeAssetTreePermissionScopeDirect'),
      helpByType: userTree
        ? {
            user_group: t('UserTreeAmountTipGroupDirect'),
            user: t('UserTreeAmountTipUserDirect')
          }
        : {
            node: t('NodeAssetTreeAmountTipPermissionNodeDirect'),
            asset: t('NodeAssetTreeAmountTipPermissionAssetDirect')
          },
      icon: userTree ? 'nav-user-check' : 'nav-shield'
    }
  ]
  // Only the asset tree has a distinct intermediate scope. Groups never
  // inherit, and a user's total already includes every group membership.
  if (!userTree) {
    options.push({
      value: 'effective',
      label: t('PermissionTree.Effective'),
      help: t('NodeAssetTreePermissionScopeEffective'),
      helpByType: {
        node: t('NodeAssetTreeAmountTipPermissionNodeEffective'),
        asset: t('NodeAssetTreeAmountTipPermissionAssetEffective')
      },
      icon: 'tree-shield-inherited'
    })
  }
  options.push({
    value: 'total',
    label: t('PermissionTree.Total'),
    help: userTree ? t('PermissionTree.UserTreeTotalHelp') : t('PermissionTree.TotalHelp'),
    helpByType: userTree
      ? {
          organization: t('UserTreeAmountTipOrganization'),
          ungrouped_users: t('UserTreeAmountTipUngroupedUsers'),
          user_group: t('PermissionTree.GroupTotalHelp'),
          user: t('PermissionTree.UserTotalHelp')
        }
      : {},
    icon: 'tree-layers'
  })
  return {
    defaultPermissionCounts: userTree ? ['direct', 'total'] : ['effective', 'total'],
    initialAmountFilters: { is_valid: 'true' },
    amountBatchSize: 200,
    permissionCountOptions: options.map((option) => ({
      ...option,
      key: `permission_${option.value}`
    }))
  }
}

export function leafPermissionCounts(counts) {
  // Asset rows have no descendants, so their total is their effective count.
  if (counts.length > 1) return ['direct', 'effective']
  return counts[0] === 'total' ? ['effective'] : counts
}

function orderedCounts(setting, values) {
  if (!Array.isArray(values)) return []
  return (setting.permissionCountOptions || [])
    .map(({ value }) => value)
    .filter((value) => values.includes(value))
}

export function initialPermissionCounts(setting, cached) {
  // Only saved checkbox choices override the defaults, not the legacy filter scope.
  const saved = orderedCounts(setting, cached.permissionCounts)
  return {
    permissionCounts: saved.length ? saved : setting.defaultPermissionCounts,
    selectedPermissionScope: null
  }
}

// Both permission trees persist their own settings. Numeric selection is local
// to the active row and must not change which columns the user chose to show.
export const permissionCountMixin = {
  computed: {
    permissionColumns() {
      return this.treeSetting.permissionCountOptions?.filter(({ value }) =>
        this.permissionCounts.includes(value)
      )
    },
    leafPermissionColumns() {
      if (!this.permissionColumns) return
      const counts = leafPermissionCounts(this.permissionCounts)
      return this.treeSetting.permissionCountOptions.filter(({ value }) => counts.includes(value))
    },
    currentPermissionScope() {
      if (!this.permissionColumns) return this.permissionScope
      if (!this.showRuleCounts) return 'effective'
      return this.selectedPermissionScope || this.permissionColumns[0].value
    },
    listTreeScope() {
      if (!this.permissionColumns) {
        return this.effectiveMetricMode.endsWith('_direct') ? 'direct' : 'all'
      }
      // Keep inherited matches visible when any displayed count includes them.
      const onlyDirect = this.permissionCounts.length === 1 && this.permissionCounts[0] === 'direct'
      return this.showRuleCounts && onlyDirect ? 'direct' : 'all'
    }
  },
  watch: {
    permissionCounts: 'persistSettings'
  },
  methods: {
    getListSelection() {
      const selection = this.$refs.tree?.getListSelection()
      return selection && { ...selection, permissionScope: this.currentPermissionScope }
    },
    permissionMetricKeys(nodes) {
      if (!this.permissionColumns) return
      // Request the union once per batch, in the same order regardless of row order.
      const keys = new Set(nodes.flatMap(this.getPermissionColumns).map(({ key }) => key))
      return this.treeSetting.permissionCountOptions
        .filter(({ key }) => keys.has(key))
        .map(({ key }) => key)
    },
    selectPermissionCount(event, data, amountKey) {
      const columns = this.getPermissionColumns(data)
      if (!columns) return
      // An explicit count click keeps its scope even when that count is zero.
      if (
        event &&
        !amountKey &&
        this.showRuleCounts &&
        columns.length > 1 &&
        ['node', 'asset', 'user', 'user_group'].includes(data.meta?.type)
      ) {
        amountKey = columns.find(({ key }) => this.$refs.tree?.getNodeAmount(data, key) > 0)?.key
      }
      this.selectedPermissionScope =
        columns.find(({ key }) => key === amountKey)?.value ?? columns[0].value
    },
    setPermissionCounts(values) {
      const counts = orderedCounts(this.treeSetting, values)
      // Keep a valid column configuration for existing settings even when counts are hidden.
      if (counts.length) this.permissionCounts = counts
      this.showRuleCounts = counts.length > 0
      this.selectedPermissionScope = null
      const current = this.getSelectedNodes()[0]
      if (current) this.handleSelected(null, current)
    }
  }
}
