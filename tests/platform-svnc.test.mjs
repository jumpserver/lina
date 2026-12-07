import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  getAssetProtocolChoices,
  getVisiblePlatformProtocols
} from '../src/views/assets/assetProtocols.js'

test('only explicitly configured platforms and existing SVNC assets offer JumpVNC', () => {
  const ssh = { name: 'ssh', port: 22 }
  const svnc = { name: 'svnc', port: 5922 }
  const protocols = [ssh, svnc]
  assert.deepEqual(getVisiblePlatformProtocols(protocols, true), [ssh])
  assert.deepEqual(getAssetProtocolChoices({ internal: true, protocols }), [ssh])
  assert.deepEqual(getAssetProtocolChoices({ internal: true, protocols }, true), [ssh, svnc])
  assert.deepEqual(getAssetProtocolChoices({ internal: false, protocols }), [ssh, svnc])
  assert.deepEqual(getAssetProtocolChoices({ internal: false, protocols: [ssh] }, true), [ssh])
  assert.deepEqual(getVisiblePlatformProtocols(protocols, false), [ssh, svnc])
  for (const flag of ['default', 'primary', 'required']) {
    const selected = [{ ...svnc, [flag]: true }]
    assert.deepEqual(getVisiblePlatformProtocols(selected, true), selected)
    assert.deepEqual(getAssetProtocolChoices({ internal: true, protocols: selected }), selected)
  }
})
