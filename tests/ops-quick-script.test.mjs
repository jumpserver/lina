import assert from 'node:assert/strict'
import test from 'node:test'
import { WORKSPACE_HEADER } from '../src/utils/jms/opsWorkspace.js'
import {
  buildSaveScriptRequest,
  canUpdateSource,
  hasSecretParameters,
  SAVE_AS_NEW,
  scriptSource,
  UPDATE_SOURCE
} from '../src/utils/jms/quickScript.js'

const personal = { id: 'p', type: { value: 'personal' }, my_actions: ['view', 'run', 'edit'] }
const viewerTeam = { id: 'v', type: { value: 'team' }, my_actions: ['view'] }
const editorTeam = { id: 'e', type: { value: 'team' }, my_actions: ['view', 'run', 'edit'] }

test('the source of a quick command is the script it was loaded from', () => {
  assert.equal(scriptSource(null), null)
  assert.deepEqual(scriptSource({ id: 's1', name: 'disk', workspace_id: 'e' }), {
    id: 's1',
    name: 'disk',
    comment: '',
    workspaceId: 'e'
  })
  // Only editors of its workspace update it.
  assert.equal(canUpdateSource(scriptSource({ id: 's1', workspace_id: 'e' }), [editorTeam]), true)
  assert.equal(canUpdateSource(scriptSource({ id: 's1', workspace_id: 'v' }), [viewerTeam]), false)
  assert.equal(canUpdateSource(scriptSource({ id: 's1', workspace_id: 'x' }), [editorTeam]), false)
  assert.equal(canUpdateSource(null, [editorTeam]), false)
})

test('new scripts go to the chosen workspace with the parameters', () => {
  const variables = [
    { id: 'v1', script: 's1', name: 'Path', var_name: 'path', type: 'text', secret_default: 'x' },
    { name: 'Token', var_name: 'token', type: { value: 'secret' } }
  ]
  const request = buildSaveScriptRequest({
    mode: SAVE_AS_NEW,
    target: editorTeam,
    form: { name: ' disk ', comment: 'c' },
    module: 'shell',
    args: 'df -h {{ jms_path }}',
    variables
  })
  assert.deepEqual(request, {
    method: 'post',
    url: '/api/v1/ops/scripts/',
    data: {
      name: 'disk',
      comment: 'c',
      module: 'shell',
      args: 'df -h {{ jms_path }}',
      variable: [
        { name: 'Path', var_name: 'path', type: 'text' },
        { name: 'Token', var_name: 'token', type: { value: 'secret' } }
      ]
    },
    config: { headers: { [WORKSPACE_HEADER]: 'e' } }
  })
  assert.equal(hasSecretParameters(variables), true)
  assert.equal(hasSecretParameters(variables.slice(0, 1)), false)
  const plain = buildSaveScriptRequest({
    mode: SAVE_AS_NEW,
    target: personal,
    form: { name: 'x' },
    args: 'id'
  })
  assert.equal('variable' in plain.data, false)
  assert.deepEqual(plain.config, { headers: { [WORKSPACE_HEADER]: 'p' } })
})

test('updating changes the draft module and command only', () => {
  const source = scriptSource({ id: 's1', name: 'disk', workspace_id: 'e' })
  assert.deepEqual(
    buildSaveScriptRequest({
      mode: UPDATE_SOURCE,
      source,
      module: 'raw',
      args: 'uptime',
      variables: [{}]
    }),
    {
      method: 'patch',
      url: '/api/v1/ops/scripts/s1/',
      data: { module: 'raw', args: 'uptime' },
      config: { headers: { [WORKSPACE_HEADER]: 'e' } }
    }
  )
  assert.throws(() => buildSaveScriptRequest({ mode: UPDATE_SOURCE, source: null }))
})
