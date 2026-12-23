// Fixed event definitions only. Subscription records contain recipients and
// delivery preferences and must never be used to build search results.
export function subscriptionEvents(t, licensed) {
  const events = {
    CommandAlertMessage: {
      category: 'terminal',
      name: t('SubscriptionSettings.SessionCommandRejected'),
      description: t('SubscriptionSettings.SessionCommandRejectedHelp')
    },
    CommandExecutionAlert: {
      category: 'Workbench',
      name: t('SubscriptionSettings.JobCommandBlocked'),
      description: t('SubscriptionSettings.JobCommandBlockedHelp')
    },
    StorageConnectivityMessage: {
      category: 'storage',
      name: t('SubscriptionSettings.StorageCheckFailed'),
      description: t('SubscriptionSettings.StorageCheckFailedHelp')
    },
    LoginBlockedMessage: {
      category: 'Authentication',
      name: t('SubscriptionSettings.LoginLockout'),
      description: t('SubscriptionSettings.LoginLockoutHelp')
    },
    ServerPerformanceMessage: {
      category: 'Components',
      name: t('SubscriptionSettings.ComponentHealthAlert'),
      description: t('SubscriptionSettings.ComponentHealthAlertHelp')
    }
  }
  if (licensed) {
    events.WebhookDisabledMessage = {
      category: 'Webhook',
      name: t('SubscriptionSettings.WebhookAutoDisabled'),
      description: t('SubscriptionSettings.WebhookAutoDisabledHelp')
    }
  }
  return events
}

export function subscriptionCategories(t) {
  return {
    terminal: t('SubscriptionSettings.AssetSessions'),
    Workbench: t('JobCenter'),
    storage: t('SubscriptionSettings.CommandReplayStorage'),
    Authentication: t('SubscriptionSettings.LoginSecurity'),
    Components: t('SubscriptionSettings.ComponentMonitoring'),
    Webhook: t('Webhooks.Webhook')
  }
}
