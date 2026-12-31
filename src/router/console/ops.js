import { legacyConsoleOpsLocation } from '@/utils/jms/opsWorkspace'

// Team workspaces, asset requests and automatic approval rules are administered in the job
// console now (design decision #12). Links to the former console pages redirect there.
export default [
  {
    path: '/console/ops/:rest(.*)*',
    hidden: true,
    redirect: legacyConsoleOpsLocation,
    meta: { permissions: [] }
  }
]
