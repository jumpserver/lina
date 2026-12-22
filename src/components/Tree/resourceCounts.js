// Keep the existing list scope values: 1 = direct membership, 0 = include descendants.
export function resourceScopeOptions(t, { showAccountScope: account, countHelp }) {
  return [
    {
      key: '1',
      value: '1',
      icon: 'nav-folder',
      label: t('AssetScopeDirect'),
      help: countHelp?.direct || (account ? t('AccountScopeDirectHelp') : t('AssetScopeDirectHelp'))
    },
    {
      key: '0',
      value: '0',
      icon: 'nav-network',
      label: t('AssetScopeWithDescendants'),
      help:
        countHelp?.all ||
        (account ? t('AccountScopeWithDescendantsHelp') : t('AssetScopeWithDescendantsHelp'))
    }
  ]
}

export function resourceCountMenu(vm, scope) {
  const { $t: t, treeSetting: setting, countsVisible, bothCounts } = vm
  const account = setting.showAccountScope || setting.countResource === 'account'
  const title =
    setting.countTitle || (account ? t('TreeAccountScope') : t('NodeAssetTreeMetricAsset'))
  const node = { icon: 'nav-folder', label: t('Node') }
  if (scope == null) {
    const typeTree = setting.listTreeView === 'types' || setting.assetIconMode === 'type'
    const example =
      setting.countPreview ||
      (setting.listTreeView === 'favorites'
        ? { icon: 'action-star', label: t('FavoriteTreeRoot') }
        : setting.listTreeView === 'labels'
          ? { icon: 'nav-tag', label: t('Label') }
          : typeTree
            ? { icon: 'nav-shapes', label: t('Type') }
            : node)
    return {
      title,
      options: [
        {
          value: 'total',
          label: title,
          icon: setting.countIcon || (account ? 'nav-key' : example.icon)
        }
      ],
      modelValue: countsVisible ? ['total'] : [],
      examples: [{ ...example, count: 12 }]
    }
  }

  const examples = [{ ...node, count: bothCounts ? '2/12' : scope === '1' ? 2 : 12 }]
  if (account) examples.push({ icon: 'nav-monitor', label: t('Asset'), count: 1 })
  return {
    title,
    ariaLabel: setting.countTitle || (account ? t('AccountScope') : t('AssetScope')),
    options: resourceScopeOptions(t, setting),
    modelValue: countsVisible ? (bothCounts ? ['1', '0'] : [scope]) : [],
    listHint: account
      ? t('TreeScopeCountListHelp')
      : setting.showAssetScopeListHint
        ? t('AssetScopeListHelp')
        : '',
    examples
  }
}
