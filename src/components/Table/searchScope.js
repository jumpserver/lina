import { getRequestOrgId } from '../../utils/requestOrg.js'

// A link carrying oid can target a different organization from the last
// one selected in the header. Use the same choice as the request layer.
export function searchScope(route, { currentUser, currentOrg }) {
  return [currentUser?.id, getRequestOrgId(route, currentOrg?.id)].join(':')
}
