const componentGroups = [
  { id: 'Core', types: { core: 'Core', celery: 'Celery', web: 'Web' } },
  {
    id: 'Connections',
    types: {
      koko: 'KoKo',
      lion: 'Lion',
      magnus: 'Magnus',
      chen: 'Chen',
      razor: 'Razor',
      nec: 'Nec',
      kael: 'Kael',
      guacamole: 'Guacamole',
      omnidb: 'OmniDB',
      xrdp: 'Xrdp'
    }
  },
  { id: 'Launchers', types: { panda: 'Panda', tinker: 'Tinker' } },
  { id: 'Other', types: { video_worker: 'Video Worker', facelive: 'Facelive' } }
]

export function groupComponents(cards, translate) {
  const remaining = new Map(cards.map((card) => [card.type, card]))
  return componentGroups.map(({ id, types }) => {
    const items = []
    for (const [type, name] of Object.entries(types)) {
      if (!remaining.has(type)) continue
      items.push({ ...remaining.get(type), name })
      remaining.delete(type)
    }
    // Show newly registered component types even before the UI knows their names.
    if (id === 'Other') {
      for (const card of remaining.values()) items.push({ ...card, name: card.type })
    }
    return { id, label: translate(`TerminalMonitor.${id}`), count: items.length, items }
  })
}
