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
    url: '/api/v1/ops/projects/',
    data: {
      name: 'disk',
      comment: 'c',
      kind: 'script',
      default_entry: 'main.sh',
      initial_content: 'df -h {{ jms_path }}',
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

test('quick script projects save the original file, but never edit Git or reinterpret it', () => {
  const source = scriptSource({ id: 'p1', workspace_id: 'e', projectEntry: 'bin/check.py', module: 'python' })
  assert.equal(canUpdateSource(source, [editorTeam], 'python'), true)
  assert.equal(canUpdateSource(source, [editorTeam], 'shell'), false)
  assert.equal(canUpdateSource({ ...source, git: true }, [editorTeam], 'python'), false)
  const saved = buildSaveScriptRequest({ mode: UPDATE_SOURCE, source, module: 'python', args: 'print(1)' })
  assert.equal(saved.url, '/api/v1/ops/project/p1/file/')
  assert.deepEqual(saved.data, { key: 'bin/check.py', content: 'print(1)' })
  for (const [module, entry] of [['python', 'main.py'], ['win_shell', 'main.ps1']]) {
    const created = buildSaveScriptRequest({ mode: SAVE_AS_NEW, module, args: 'x' })
    assert.equal(created.data.default_entry, entry)
  }
  for (const options of [{ module: 'raw' }, { module: 'shell', project: false }]) {
    const legacy = buildSaveScriptRequest({ mode: SAVE_AS_NEW, ...options, args: 'x' })
    assert.equal(legacy.url, '/api/v1/ops/scripts/')
    assert.equal(legacy.data.args, 'x')
  }
})

test('opening script projects loads a single file directly and prompts for a choice when needed', async () => {
  const { readFile } = await import('node:fs/promises')
  const { projectFileUrl, SCRIPTS_URL } = await import('../src/utils/jms/quickScript.js')
  const { playbookLayoutUrl } = await import('../src/utils/jms/playbookEntry.js')
  const source = await readFile(new URL('../src/views/ops/Adhoc/AdhocOpenDialog.vue', import.meta.url), 'utf8')
  const code = source.split('<script>')[1].split('</script>')[0].replace(/^import .*$/gm, '').replace('export default', 'return')
  const component = new Function('Dialog', 'GenericListTableDialog', 'ActionsFormatter', 'projectFileUrl', 'SCRIPTS_URL', 'playbookLayoutUrl', code)(
    {}, {}, {}, projectFileUrl, SCRIPTS_URL, playbookLayoutUrl
  )
  const entries = [{ name: 'main.sh', module: 'shell' }]
  const selected = []
  const vm = {
    ...component.methods,
    $emit(event, value) { if (event === 'select') selected.push(value) },
    $axios: {
      get(url, options) {
        if (url === '/api/v1/ops/projects/p1/') return { id: 'p1', variable: [{ name: 'test' }] }
        if (url === '/api/v1/ops/projects/p1/layout/') return { default: 'main.sh', entries }
        if (url === '/api/v1/ops/project/p1/file/') return { content: 'contents of ' + options.params.key }
        if (url === '/api/v1/ops/scripts/s1/') return { id: 's1', args: 'id' }
        assert.fail(url)
      }
    }
  }
  await vm.select({ id: 'p1', model: 'project' })
  assert.deepEqual(selected.pop(), {
    id: 'p1', variable: [{ name: 'test' }], projectEntry: 'main.sh', module: 'shell', args: 'contents of main.sh'
  })
  entries.push({ name: 'bin/test.py', module: 'python' })
  await vm.select({ id: 'p1', model: 'project' })
  assert.equal(vm.choosing, true)
  assert.equal(vm.entry, 'main.sh')
  assert.equal(selected.length, 0)
  vm.entry = 'bin/test.py'
  await vm.loadFile()
  assert.equal(selected.pop().args, 'contents of bin/test.py')
  await vm.select({ id: 's1', model: 'script' })
  assert.deepEqual(selected.pop(), { id: 's1', args: 'id' })
})
