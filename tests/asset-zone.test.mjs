import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { computed, nextTick, reactive, watch } from 'vue'

async function loadComponent(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}.vue`, import.meta.url), 'utf8')
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
}

const assetFieldsMeta = () => ({ zone: {} })
const i18n = { $t: (key) => key, $tc: (key) => key }

test('zone visibility and submission follow the current asset platform', async () => {
  const base = await loadComponent('views/assets/Asset/AssetCreateUpdate/BaseAssetCreateUpdate', {
    GenericCreateUpdatePage: {},
    assetFieldsMeta,
    _: { merge: Object.assign }
  })
  const vm = {
    ...i18n,
    addFields: [],
    addFieldsMeta: {},
    $context: { get: (key) => (key === 'id' ? 'asset' : undefined) }
  }
  Object.assign(vm, base.data.call(vm))
  Object.defineProperty(vm, 'supportsZone', { get: base.computed.supportsZone })
  await base.methods.genConfig.call(vm)
  const { fieldsMeta, cleanFormValue } = vm.iConfig
  for (const platform of [{ category: { value: 'web' } }, { gateway_enabled: false }]) {
    vm.platform = platform
    assert.equal(fieldsMeta.zone.hidden(), true)
    assert.deepEqual(cleanFormValue({ zone: 'old', comment: 'keep' }), { comment: 'keep' })
  }
  vm.platform = { category: { value: 'host' }, gateway_enabled: true }
  assert.equal(fieldsMeta.zone.hidden(), false)
  assert.deepEqual(cleanFormValue({ zone: null }), { zone: null })
})

test('bulk edit drops the checked zone whenever a Web asset joins the selection', async () => {
  const asset = await loadComponent(
    'views/assets/Asset/AssetList/components/AssetBulkUpdateDialog',
    {
      GenericUpdateFormDialog: {},
      assetFieldsMeta
    }
  )
  const dialog = await loadComponent('layout/components/GenericUpdateFormDialog/index', {
    Drawer: {},
    IBox: {},
    ResourceSelect: {},
    GenericCreateUpdateForm: {},
    Page: {},
    normalizeResourceValue: (rows) => rows.map((row) => row.id ?? row)
  })
  const host = { id: 'linux', category: { value: 'host' } }
  const web = { id: 'web', category: { value: 'web' } }
  const vm = reactive({ ...i18n, category: 'all', selectedRows: [host, web], ...dialog.methods })
  Object.assign(vm, asset.data.call(vm), dialog.data.call(vm))
  for (const [name, get] of Object.entries(dialog.computed)) {
    vm[name] = computed(() => get.call(vm))
  }
  vm.initializeFormSetting()
  const stop = watch(() => vm.selectableFieldNames, dialog.watch.selectableFieldNames.bind(vm))
  assert.equal(vm.selectableFieldNames.includes('zone'), false)
  assert.equal(vm.checkedFields.includes('zone'), false)

  vm.targetResourceValue = [host.id]
  await nextTick()
  assert.ok(vm.selectableFieldNames.includes('zone'))
  assert.equal(vm.checkedFields.includes('zone'), false)
  vm.handleSelectAllFields(true)
  assert.equal(vm.iFormSetting.fieldsMeta.zone.disabled, false)
  assert.equal(vm.iFormSetting.fieldsMeta.zone.hidden(), false)
  const values = { zone: 'test', comment: 'keep' }
  assert.deepEqual(vm.iFormSetting.cleanFormValue(values), [{ id: host.id, ...values }])

  vm.targetResourceSetting.dialogProps.onAddResource({ ...web, id: 'other' })
  vm.targetResourceValue = [host.id, 'other']
  await nextTick()
  assert.equal(vm.checkedFields.includes('zone'), false)
  assert.equal(vm.iFormSetting.fieldsMeta.zone.hidden(), true)
  assert.deepEqual(vm.iFormSetting.cleanFormValue(values), [
    { id: host.id, comment: 'keep' },
    { id: 'other', comment: 'keep' }
  ])
  stop()
})
