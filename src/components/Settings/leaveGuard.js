// One confirmation per navigation, even if several form cards are dirty.
export function createSettingsLeaveGuard(confirmLeave) {
  const forms = new Set()
  let confirming = false
  let approved

  function register(form) {
    forms.add(form)
    return () => forms.delete(form)
  }

  function changesTab(query, previous) {
    return query.tab !== previous.tab && [...forms].some((form) => form.changesTab(query))
  }

  async function canLeave(to) {
    if (!forms.size) return true
    if (confirming) return false
    // A destination may redirect to its default tab. Only that same
    // navigation can reuse an explicit discard decision.
    const navigation = to.redirectedFrom || to
    if (approved?.navigation === navigation) return true
    confirming = true
    try {
      if (!(await confirmLeave())) {
        forms.values().next().value?.locate()
        return false
      }
      approved = { navigation, forms: [...forms] }
      return true
    } finally {
      confirming = false
    }
  }

  function afterNavigation(to, _from, failure) {
    if (approved?.navigation !== (to.redirectedFrom || to)) return
    const leaving = approved.forms
    approved = undefined
    // A later guard may have rejected the transition. Cached forms must only
    // be reset once the user actually leaves the page or tab.
    if (!failure) {
      for (const form of leaving) {
        if (forms.has(form)) form.discard()
      }
    }
  }

  return { register, hasChanges: () => forms.size > 0, changesTab, canLeave, afterNavigation }
}
