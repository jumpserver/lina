import assert from 'node:assert/strict'
import test from 'node:test'
import { lunaDestination, isLunaSurface } from '../src/utils/lunaWorkbench.js'

const destination = (path, search = '') =>
  lunaDestination({ path, fullPath: path, query: {} }, '/site', search)

test('ticket links preserve the full address, drawer and organization', () => {
  const path = '/tickets/my-tickets'
  const fullPath = path + '?tab=mine&drawer=TicketDetail&drawerId=s1&oid=o1'
  const url = new URL(
    lunaDestination({ path, fullPath, query: { oid: 'o1' } }, '/site/', ''),
    'https://example.org'
  )
  assert.equal(url.pathname, '/site/luna/')
  assert.equal(url.searchParams.get('workbench'), fullPath)
  assert.equal(url.searchParams.get('oid'), 'o1')
})

test('personal pages still open in Luna', () => {
  assert.equal(destination('/workbench/assets'), '/site/luna/?workbench=assetList')
  assert.equal(
    destination('/workbench/assets/personal-credentials'),
    '/site/luna/?workbench=credentials'
  )
  assert.equal(destination('/workbench/home'), '/site/luna/?workbench=home')
})

test('ticket editors can run inside Luna', () => {
  for (const path of ['/tickets/assigned-tickets', '/tickets/tickets/login-confirm/123']) {
    assert.ok(destination(path))
    assert.equal(destination(path, '?surface=luna'), null)
    assert.equal(isLunaSurface(path, '?surface=luna'), true)
  }
})

test('job console links always retain the Lina layout and workspace handling', () => {
  const path = '/jobs/executions/123'
  const query = { workspace: 'personal', oid: 'o1' }
  const fullPath = path + '?workspace=personal&oid=o1'
  assert.equal(lunaDestination({ path, query, fullPath }, '/site', ''), null)
  for (const path of [
    '/workbench/assets/file-transfer',
    '/jobs/overview',
    '/jobs/quick-job',
    '/jobs/job-templates/create',
    '/jobs/executions/123',
    '/jobs/scripts',
    '/jobs/library',
    '/jobs/settings',
    '/jobs/workspaces',
    '/jobs/team-workspaces/123',
    '/tickets/workflows',
    '/console',
    '/audit',
    '/profile/improvement'
  ]) {
    assert.equal(destination(path), null)
    assert.equal(isLunaSurface(path, '?surface=luna'), false)
  }
})
