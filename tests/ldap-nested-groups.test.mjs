import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLdapConfig } from '../src/views/settings/Auth/Ldap/config.js'

for (const category of ['ldap', 'ldap_ha']) {
  const config = createLdapConfig(category)
  const prefix = category === 'ldap' ? 'AUTH_LDAP' : 'AUTH_LDAP_HA'
  const mapping = prefix + '_USER_ATTR_MAP'
  const expand = prefix + '_EXPAND_NESTED_GROUPS'

  test(`${category} shows nested groups only with a supported memberOf mapping`, () => {
    const draft = config.readDraft({ [mapping]: { groups: 'memberOf' }, [expand]: false })
    assert.ok(config.canExpandNestedGroups(draft))
    assert.ok(
      !config.canExpandNestedGroups(config.readDraft({ [mapping]: { groups: 'memberOf' } }))
    )
    for (const json of ['{', '{}', 'null', '{"groups":42}', '{"groups":"distinguishedName"}']) {
      draft[mapping] = json
      assert.equal(config.canExpandNestedGroups(draft), false)
    }
    draft[mapping] = '{"groups":" MEMBEROF "}'
    assert.ok(config.canExpandNestedGroups(draft))
  })

  test(`${category} persists both nested group choices independently of connection tests`, () => {
    const sync = config.sections.find((section) => section.id === 'ldap-sync')
    assert.ok(sync.fields.includes(expand))
    for (const enabled of [true, false]) {
      const draft = config.readDraft({ [mapping]: { groups: 'memberOf' }, [expand]: enabled })
      assert.equal(draft[expand], enabled)
      assert.deepEqual(config.toPayload({ [expand]: enabled }), { [expand]: enabled })
      assert.ok(!config.connectionFields(draft).includes(expand))
    }
  })
}
