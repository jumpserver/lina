import assert from 'node:assert/strict'
import test from 'node:test'
import { lunaDestination, isLunaSurface } from '../src/utils/lunaWorkbench.js'

const destination = (path, search = '') =>
  lunaDestination({ path, fullPath: path, query: {} }, '/site', search)

test('old task links preserve the full address, drawer and organization', () => {
  const path = '/jobs/scripts'
  const fullPath = path + '?workspace=personal&drawer=AdhocDetail&drawerId=s1&drawerTab=code&oid=o1'
  const url = new URL(
    lunaDestination({ path, fullPath, query: { oid: 'o1' } }, '/site/', ''),
    'https://example.org'
  )
  assert.equal(url.pathname, '/site/luna/')
  assert.equal(url.searchParams.get('workbench'), fullPath)
  assert.equal(url.searchParams.get('oid'), 'o1')
  assert.equal(destination('/workbench/assets'), '/site/luna/?workbench=assetList')
  assert.equal(destination('/workbench/home'), '/site/luna/?workbench=home')
})

test('Luna editors stay in place and administrators keep the normal shell', () => {
  for (const path of [
    '/jobs/job-templates/create',
    '/jobs/executions/123',
    '/tickets/assigned-tickets',
    '/tickets/tickets/login-confirm/123'
  ]) {
    assert.ok(destination(path))
    assert.equal(destination(path, '?surface=luna'), null)
    assert.equal(isLunaSurface(path, '?surface=luna'), true)
  }
  for (const path of [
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
