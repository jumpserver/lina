export function commandFilterTabs({ $t, $tc, $hasPerm }) {
  return [
    {
      title: $t('FilterACLs'),
      name: 'CommandFilterACL',
      icon: 'nav-command-rules',
      hidden: !$hasPerm('acls.view_commandfilteracl'),
      component: () =>
        import('@/views/acls/CommandFilterACL/CommandFilterAcl/CommandFilterAclList.vue'),
      helpTip: $t('CommandFilterACLHelpMsg')
    },
    {
      title: $tc('CommandGroup', 2),
      name: 'CommandGroup',
      icon: 'nav-command-group',
      hidden: !$hasPerm('acls.view_commandgroup'),
      component: () => import('@/views/acls/CommandFilterACL/CommandGroup/CommandGroupList.vue')
    }
  ]
}
