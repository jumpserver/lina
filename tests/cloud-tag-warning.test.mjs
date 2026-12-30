import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createI18n } from 'vue-i18n'
import zh from '../src/i18n/langs/zh.json' with { type: 'json' }
import {
  formatCloudSyncException,
  formatCloudTagWarning
} from '../src/views/assets/Cloud/syncStatus.js'

const { t } = createI18n({ legacy: false, locale: 'zh', messages: { zh } }).global
const summary = {
  skipped_tags: 5,
  tag_skip_reasons: { too_long: 2, invalid_characters: 2, empty: 1 }
}

test('cloud tag warnings show the total and only applicable reasons', () => {
  assert.deepEqual(formatCloudSyncException(null, t, summary), {
    message: '已跳过 5 个云标签',
    detail:
      '已跳过 5 个云标签 · 含冒号或逗号 2 个 · 名称或值为空 1 个 · 名称或值超过 64 个字符 2 个'
  })
  assert.equal(formatCloudTagWarning({ skip: 2, tag_read_failures: 1 }, t).detail, '')
  assert.equal(formatCloudTagWarning({ skipped_tags: 0 }, t).detail, '')
})

test('a cloud sync error takes priority over skipped tags on the account card', () => {
  const error = { code: 'cloud_tag_read_failed', message: 'Could not read cloud tags' }
  assert.equal(formatCloudSyncException(error, t, summary).message, error.message)
})
