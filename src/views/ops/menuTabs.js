export function jobTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('ScriptJob'),
      name: 'Adhoc',
      hidden: () => !$hasPerm('ops.view_adhoc')
    },
    {
      title: $t('PlaybookJob'),
      name: 'Playbook',
      hidden: () => !$hasPerm('ops.view_playbook')
    }
  ]
}

export function templateTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('ScriptTemplate'),
      name: 'Adhoc',
      hidden: () => !$hasPerm('ops.view_adhoc')
    },
    {
      title: $t('PlaybookTemplate'),
      name: 'Playbook',
      hidden: () => !$hasPerm('ops.view_playbook')
    }
  ]
}
