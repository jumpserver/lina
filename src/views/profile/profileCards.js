import { h, watch } from 'vue'
import { useRoute } from 'vue-router'
import SettingsCardRestore from '@/components/Settings/SettingsCardRestore.vue'

export function useProfileCards(form, defaults) {
  const route = useRoute()
  const targets = new Map()

  function card(tab, title, names, { restore, ...options } = {}) {
    for (const key of [tab].flat()) targets.set(key, names[0])
    const headerExtra = restore
      ? () =>
          h(SettingsCardRestore, {
            title,
            names,
            defaults: defaults.value,
            onRestore: () => restore(names)
          })
      : undefined
    return [title, names, { subgroup: true, headerExtra, ...options }]
  }

  // Older bookmarks and client links still point to the former tab names.
  function revealLinkedCard() {
    const target = targets.get(route.query.tab)
    if (!target) return
    requestAnimationFrame(() => {
      form.value?.$el
        .querySelector(`[data-card-id="${target}"]`)
        ?.scrollIntoView({ block: 'nearest' })
    })
  }
  watch(() => route.query.tab, revealLinkedCard)
  return { card, revealLinkedCard }
}
