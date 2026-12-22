import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const srcDirectory = new URL('../src/', import.meta.url)

async function loadScript(path) {
  const source = await readFile(new URL(path, srcDirectory), 'utf8')
  const { descriptor, errors } = parse(source)
  assert.deepEqual(errors, [], `${path} must parse without errors`)
  return { template: descriptor.template?.content || '', script: descriptor.script.content }
}

// DataForm binds input/change/update:modelValue listeners on custom fields. When a
// field neither declares those events nor disables attribute fallthrough, Vue 3 puts
// the listeners on the field's root element, and native events bubbling from inner
// inputs overwrite the form value with event.target.value.
const DATA_FORM_FIELDS = [
  'components/Form/FormFields/DynamicInput.vue',
  'components/Form/FormFields/UpdateToken.vue',
  'components/Form/FormFields/UploadKey.vue',
  'components/Form/FormFields/UploadSecret.vue',
  'views/assets/Cloud/Strategy/components/RuleInput.vue',
  'views/assets/Cloud/Strategy/components/ActionInput.vue',
  'views/perms/AssetPermission/components/ExpireSoonNoticeMinutes.vue'
]

for (const path of DATA_FORM_FIELDS) {
  test(`${path} keeps DataForm listeners off its root element`, async () => {
    const { script } = await loadScript(path)
    assert.match(script, /inheritAttrs:\s*false/)
    assert.match(script, /emits:\s*\[/)
  })
}

test('DynamicInput syncs row additions and removals to the form', async () => {
  const { template, script } = await loadScript('components/Form/FormFields/DynamicInput.vue')
  assert.match(script, /iValue:\s*\{[\s\S]*?deep:\s*true/)
  // Delete by index so rows with identical text remove the clicked row.
  assert.match(template, /handleDelete\(index\)/)
})

test('UploadSecret forwards config attrs to el-upload without DataForm listeners', async () => {
  const { template, script } = await loadScript('components/Form/FormFields/UploadSecret.vue')
  assert.match(template, /v-bind="uploadAttrs"/)
  assert.doesNotMatch(template, /v-bind="\$attrs"/)
  assert.match(script, /\^on\[A-Z\]/)
})

test('UpdateToken emits typed values without waiting for blur', async () => {
  const { script } = await loadScript('components/Form/FormFields/UpdateToken.vue')
  assert.match(script, /watch:\s*\{[\s\S]*?curValue\(val\)\s*\{\s*this\.\$emit\('input', val\)/)
})

test('AttrInput declares submit so its listener does not catch native form submits', async () => {
  const { script } = await loadScript('components/Form/FormFields/AttrInput.vue')
  assert.match(script, /emits:\s*\['submit'\]/)
})

test('table import/export dialogs open only for the owning table', async () => {
  const rightSide = await loadScript('components/Table/ListTable/TableAction/RightSide.vue')
  const imExport = await loadScript('components/Table/ListTable/TableAction/ImExportDialog.vue')
  const importDialog = await loadScript('components/Table/ListTable/TableAction/ImportDialog.vue')
  const exportDialog = await loadScript('components/Table/ListTable/TableAction/ExportDialog.vue')

  // keep-alive keeps other pages' dialogs mounted, so a global broadcast opens them too.
  for (const { script } of [rightSide, importDialog, exportDialog]) {
    assert.doesNotMatch(script, /showImportDialog'|showExportDialog'/)
  }
  assert.match(rightSide.template, /ref="imExportDialog"/)
  assert.match(rightSide.script, /\$refs\.imExportDialog\?\.openImport\(\)/)
  assert.match(rightSide.script, /\$refs\.imExportDialog\?\.openExport\(selectedRows\)/)
  assert.match(imExport.template, /ref="importDialog"/)
  assert.match(imExport.template, /ref="exportDialog"/)
  assert.match(importDialog.script, /open\(\)\s*\{\s*this\.showImportDialog = true/)
})

test('QuickJob closes its log socket and timer on unmount', async () => {
  const { script } = await loadScript('views/ops/Adhoc/QuickJob.vue')
  const hook = script.match(/beforeUnmount\(\)\s*\{([\s\S]*?)\n {2}\},/)
  assert.ok(hook, 'QuickJob must define beforeUnmount')
  assert.match(hook[1], /clearInterval\(this\.executionInfo\.cancel\)/)
  assert.match(hook[1], /this\.ws\.close\(\)/)
})

test('CeleryTaskLog closes its socket and removes its resize listener on unmount', async () => {
  const { script } = await loadScript('views/settings/Task/CeleryTaskLog.vue')
  assert.doesNotMatch(script, /window\.onresize\s*=/)
  const hook = script.match(/beforeUnmount\(\)\s*\{([\s\S]*?)\n {2}\},/)
  assert.ok(hook, 'CeleryTaskLog must define beforeUnmount')
  assert.match(hook[1], /removeEventListener\('resize', this\.handleResize\)/)
  assert.match(hook[1], /this\.ws\.close\(\)/)
})
