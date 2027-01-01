import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import {
  createCompatTc,
  frenchPluralRule,
  pluralRules,
  russianPluralRule
} from '../src/i18n/plural.js'
import {
  formatResourceSelectedCount
} from '../src/components/Form/FormFields/resourceSelectPlural.js'

const LOCALES = ['en', 'zh', 'zh_hant', 'fr', 'es', 'pt_br', 'ru', 'ja', 'ko', 'vi']

async function loadAllLocales() {
  const entries = await Promise.all(
    LOCALES.map(async (locale) => [
      locale,
      JSON.parse(
        await readFile(new URL(`../src/i18n/langs/${locale}.json`, import.meta.url), 'utf8')
      )
    ])
  )
  return Object.fromEntries(entries)
}

function getByPath(obj, key) {
  return key.split('.').reduce((acc, part) => acc?.[part], obj)
}

function extractPlaceholders(str) {
  return [...new Set([...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]))].sort()
}

test('frenchPluralRule treats 0 and 1 as singular and >= 2 as plural', () => {
  assert.equal(frenchPluralRule(0, 2), 0)
  assert.equal(frenchPluralRule(1, 2), 0)
  assert.equal(frenchPluralRule(2, 2), 1)
  assert.equal(frenchPluralRule(10, 2), 1)
  assert.equal(frenchPluralRule(0, 3), 0)
  assert.equal(frenchPluralRule(1, 3), 1)
  assert.equal(frenchPluralRule(2, 3), 2)
})

test('russianPluralRule handles 2-form, 3-form, and 4-form CLDR Slavic rules', () => {
  assert.equal(russianPluralRule(1, 2), 0)
  assert.equal(russianPluralRule(2, 2), 1)
  assert.equal(russianPluralRule(0, 2), 1)

  for (const n of [1, 21, 31, 101]) {
    assert.equal(russianPluralRule(n, 3), 0, `expected one for ${n}`)
    assert.equal(russianPluralRule(n, 4), 0, `expected one for ${n}`)
  }
  for (const n of [2, 3, 4, 22, 24, 102]) {
    assert.equal(russianPluralRule(n, 3), 1, `expected few for ${n}`)
    assert.equal(russianPluralRule(n, 4), 1, `expected few for ${n}`)
  }
  for (const n of [0, 5, 11, 12, 13, 14, 20, 25, 111, 114]) {
    assert.equal(russianPluralRule(n, 3), 2, `expected many for ${n}`)
    assert.equal(russianPluralRule(n, 4), 2, `expected many for ${n}`)
  }
  assert.equal(russianPluralRule(1.5, 4), 3)
  assert.equal(russianPluralRule(1.5, 3), 2)
})

test('compatTc does not double-pluralize pipe messages or words ending in s', async () => {
  const messages = await loadAllLocales()
  const mockGlobal = {
    getLocaleMessage: (locale) => messages[locale],
    t: (key, choice) => {
      const raw = getByPath(messages.en, key)
      if (typeof raw !== 'string') return key
      const parts = raw.split('|').map((s) => s.trim())
      if (parts.length === 1) return parts[0]
      return choice === 1 ? parts[0] : parts[1]
    }
  }
  const compatTc = createCompatTc(mockGlobal, () => 'en')

  assert.equal(compatTc('AccountBackupTask', 1), 'Account backup task')
  assert.equal(compatTc('AccountBackupTask', 2), 'Account backup tasks')
  assert.equal(compatTc('DiscoverAccountTask', 2), 'Account discovery tasks')
  assert.equal(compatTc('ChangeSecretTask', 2), 'Change secret tasks')
  assert.equal(compatTc('AccountPushTask', 2), 'Account push tasks')
  assert.equal(compatTc('AssetPermission', 2), 'Authorizations')
  assert.equal(compatTc('CommandGroup', 1), 'Command group')
  assert.equal(compatTc('CommandGroup', 2), 'Command groups')
  assert.equal(compatTc('Component', 2), 'Components')
  assert.equal(compatTc('CommandFilterACL', 2), 'Command filter ACLs')
})

test('formatResourceSelectedCount resolves singular and plural resource names', async () => {
  const messages = await loadAllLocales()
  const createTranslator = (locale) => {
    const t = (key, named, plural) => {
      const raw = getByPath(messages[locale], key)
      const parts = raw.split('|').map((s) => s.trim())
      let template = parts[0]
      if (parts.length > 1) {
        const rule = pluralRules[locale]
        const choice = typeof plural === 'number' ? plural : (named?.count ?? 2)
        const idx = rule ? rule(choice, parts.length) : choice === 1 ? 0 : 1
        template = parts[Math.min(idx, parts.length - 1)]
      }
      if (named && typeof named === 'object') {
        return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(named[name] ?? ''))
      }
      return template
    }
    const tc = createCompatTc(
      { getLocaleMessage: (l) => messages[l], t },
      () => locale
    )
    return { t, tc }
  }

  const en = createTranslator('en')
  assert.equal(
    formatResourceSelectedCount(en.t, en.tc, 'en', 1, en.t('Assets')),
    '1 Asset selected'
  )
  assert.equal(
    formatResourceSelectedCount(en.t, en.tc, 'en', 3, en.t('Assets')),
    '3 Assets selected'
  )
  assert.equal(formatResourceSelectedCount(en.t, en.tc, 'en', 1, en.t('Users')), '1 User selected')
  assert.equal(formatResourceSelectedCount(en.t, en.tc, 'en', 2, en.t('Users')), '2 Users selected')
  assert.equal(formatResourceSelectedCount(en.t, en.tc, 'en', 1, en.t('Nodes')), '1 Node selected')
  assert.equal(formatResourceSelectedCount(en.t, en.tc, 'en', 4, en.t('Nodes')), '4 Nodes selected')
  assert.equal(
    formatResourceSelectedCount(en.t, en.tc, 'en', 1, en.tc('CommandGroup', 2)),
    '1 Command group selected'
  )
  assert.equal(
    formatResourceSelectedCount(en.t, en.tc, 'en', 2, en.tc('CommandGroup', 2)),
    '2 Command groups selected'
  )
  assert.equal(
    formatResourceSelectedCount(en.t, en.tc, 'en', 1, en.t('AssetPermission')),
    '1 Authorization selected'
  )
  assert.equal(
    formatResourceSelectedCount(en.t, en.tc, 'en', 2, en.t('RecipientServer')),
    '2 Receiving servers selected'
  )
  assert.equal(formatResourceSelectedCount(en.t, en.tc, 'en', 1, ''), '1 item selected')
  assert.equal(formatResourceSelectedCount(en.t, en.tc, 'en', 2, ''), '2 items selected')

  const fr = createTranslator('fr')
  assert.equal(
    formatResourceSelectedCount(fr.t, fr.tc, 'fr', 0, fr.t('Assets')),
    '0 Actif sélectionné'
  )
  assert.equal(
    formatResourceSelectedCount(fr.t, fr.tc, 'fr', 1, fr.t('Assets')),
    '1 Actif sélectionné'
  )
  assert.equal(
    formatResourceSelectedCount(fr.t, fr.tc, 'fr', 2, fr.t('Assets')),
    '2 Actifs sélectionnés'
  )
})

test('all updated keys exist with matching placeholders across all locales', async () => {
  const messages = await loadAllLocales()
  const keys = [
    'BatchProcessing',
    'AssetSelectSelectedCount',
    'ResourceSelectSelectedCount',
    'BulkDeleteConfirmMsg',
    'BulkRemoveConfirmMsg',
    'ResourceSelectCheckedItems',
    'ResourceSelectPendingAddConfirm',
    'ResourceSelectPendingRemoveConfirm',
    'ResourceSelectPendingChangesConfirm',
    'TerminateSessionConfirmMsg',
    'TerminateTaskSendPartialMsg',
    'DownloadReplayPartialConfirm',
    'DeleteSelectedCloudAssetsConfirm',
    'TicketBatchProgress',
    'TicketBatchApproved',
    'TicketBatchRejected',
    'TicketBatchApproveSummary',
    'TicketBatchRejectSummary',
    'SecurityLoginLimitLayout.SelectedUsers',
    'SecurityLoginLimitLayout.SelectedIPs',
    'SecurityLoginLimitLayout.IPBlacklistSummary',
    'SecurityLoginLimitLayout.BlockedIPSummary',
    'SecurityPasswordLayout.WeakPasswordSummary',
    'ScreenLock.IdleWarningCountdown',
    'ScreenLock.AttemptsRemaining'
  ]

  for (const key of keys) {
    const enValue = getByPath(messages.en, key)
    assert.equal(typeof enValue, 'string', `en missing ${key}`)
    const expectedPlaceholders = extractPlaceholders(enValue)

    for (const locale of LOCALES) {
      const value = getByPath(messages[locale], key)
      assert.equal(typeof value, 'string', `${locale} missing ${key}`)
      assert.deepEqual(
        extractPlaceholders(value),
        expectedPlaceholders,
        `${locale}.${key} placeholders mismatch`
      )
    }
  }

  for (const locale of LOCALES) {
    assert.equal(
      messages[locale].AssetsSelected,
      undefined,
      `${locale} should remove AssetsSelected`
    )
    assert.equal(messages[locale].Rows, undefined, `${locale} should remove Rows`)
  }
})

test('pluralized messages render grammatically across inflected locales', async () => {
  const messages = await loadAllLocales()
  const render = (locale, key, named, plural) => {
    const raw = getByPath(messages[locale], key)
    const parts = raw.split('|').map((s) => s.trim())
    let template = parts[0]
    if (parts.length > 1) {
      const rule = pluralRules[locale]
      const choice = typeof plural === 'number' ? plural : (named?.count ?? 2)
      const idx = rule ? rule(choice, parts.length) : choice === 1 ? 0 : 1
      template = parts[Math.min(idx, parts.length - 1)]
    }
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(named?.[name] ?? ''))
  }

  assert.equal(render('en', 'BatchProcessing', { number: 1 }, 1), '1 item selected')
  assert.equal(render('en', 'BatchProcessing', { number: 3 }, 3), '3 items selected')
  assert.equal(render('en', 'AssetSelectSelectedCount', { count: 1 }, 1), '1 asset selected')
  assert.equal(render('en', 'AssetSelectSelectedCount', { count: 2 }, 2), '2 assets selected')
  assert.equal(
    render('en', 'BulkDeleteConfirmMsg', { count: 1 }, 1),
    'Are you sure you want to delete 1 selected item?'
  )
  assert.equal(
    render('en', 'BulkDeleteConfirmMsg', { count: 5 }, 5),
    'Are you sure you want to delete 5 selected items?'
  )
  assert.equal(
    render('en', 'SecurityLoginLimitLayout.SelectedUsers', { count: 1 }, 1),
    '1 user selected'
  )
  assert.equal(
    render('en', 'SecurityLoginLimitLayout.SelectedIPs', { count: 1 }, 1),
    '1 IP selected'
  )
  assert.equal(
    render('en', 'ScreenLock.AttemptsRemaining', { count: 1 }, 1),
    'Incorrect screen lock password. 1 attempt remaining.'
  )
  assert.equal(
    render('en', 'ScreenLock.IdleWarningCountdown', { seconds: 1 }, 1),
    'The screen will lock in 1 second; move the mouse or press a key to continue'
  )
  assert.equal(
    render('en', 'TicketBatchApproveSummary', { count: 2, remaining: 1 }, 1),
    'Approved 2; 1 needs attention'
  )
  assert.equal(
    render('en', 'TicketBatchApproveSummary', { count: 2, remaining: 3 }, 3),
    'Approved 2; 3 need attention'
  )
  assert.equal(
    render('fr', 'BatchProcessing', { number: 0 }, 0),
    '0 élément sélectionné'
  )
  assert.equal(
    render('fr', 'BatchProcessing', { number: 2 }, 2),
    '2 éléments sélectionnés'
  )
  assert.equal(
    render('ru', 'BulkDeleteConfirmMsg', { count: 1 }, 1),
    'Вы уверены, что хотите удалить 1 выбранный элемент?'
  )
  assert.equal(
    render('ru', 'BulkDeleteConfirmMsg', { count: 3 }, 3),
    'Вы уверены, что хотите удалить 3 выбранных элемента?'
  )
  assert.equal(
    render('ru', 'BulkDeleteConfirmMsg', { count: 5 }, 5),
    'Вы уверены, что хотите удалить 5 выбранных элементов?'
  )
})
