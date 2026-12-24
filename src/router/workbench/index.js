import Layout from '@/layout'
import i18n from '@/i18n/i18n'
import { BASE_URL } from '@/utils/common/index'
import empty from '@/layout/empty'
import store from '@/store'
import { legacyJobCenterLocation } from '@/utils/jms/opsWorkspace'

export default {
  path: '/workbench/',
  component: Layout,
  name: 'workbench',
  redirect: '/workbench/home',
  meta: {
    title: i18n.t('Workbench'),
    type: 'view',
    view: 'workbench',
    icon: 'nav-monitor',
    showNavSwitcher: () => {
      return store.getters.workbenchOrgs.length > 0
    },
    showOrganization: true,
    permissions: ['rbac.view_workbench']
  },
  children: [
    // 404 page must be placed at the end !!!
    {
      path: '/workbench/home',
      name: 'MyHome',
      component: () => import('@/views/workbench/overview/index.vue'),
      meta: {
        icon: 'nav-home',
        title: i18n.t('Overview'),
        disableGoBack: true,
        permissions: []
      }
    },
    {
      path: '/workbench/assets',
      name: 'MyAssets',
      component: empty,
      redirect: {
        name: 'ConnectAssets'
      },
      meta: {
        title: i18n.t('MyAssets'),
        permissions: ['perms.view_myassets']
      },
      children: [
        {
          path: '',
          name: 'ConnectAssets',
          component: () => import('@/views/workbench/myassets'),
          meta: {
            icon: 'nav-monitors',
            title: i18n.t('ConnectAssets'),
            permissions: ['perms.view_myassets']
          }
        },
        {
          path: 'file-transfer',
          name: 'FileTransfer',
          component: () => import('@/views/ops/QuickRun/index.vue'),
          props: { fileOnly: true },
          meta: {
            title: i18n.t('FileTransfer'),
            icon: 'nav-transfer',
            permissions: ['rbac.view_filemanager']
          }
        },
        {
          path: 'personal-credentials',
          name: 'PersonalCredentialList',
          component: () => import('@/views/workbench/PersonalCredential'),
          meta: {
            title: i18n.t('PersonalCredentials'),
            icon: 'nav-key',
            permissions: []
          }
        },
        {
          path: `${BASE_URL}/luna/files`,
          name: '',
          meta: {
            title: i18n.t('FileExplorer'),
            activeMenu: '/assets',
            icon: 'nav-folder',
            external: true,
            permissions: ['rbac.view_filemanager']
          }
        }
      ]
    },
    {
      // The job center moved to the job console (/jobs/); former links still open there.
      path: '/workbench/ops/:rest(.*)*',
      hidden: true,
      redirect: legacyJobCenterLocation,
      meta: { permissions: [] }
    },
    {
      path: '/workbench/system-tools',
      component: empty,
      name: 'WorkbenchMore',
      alwaysShow: true,
      meta: {
        title: i18n.t('MenuMore'),
        icon: 'nav-grid',
        permissions: [],
        hidden: () => {
          return !store.getters.publicSettings['TOOL_USER_ENABLED']
        }
      },
      children: [
        {
          path: '',
          name: 'SystemTools',
          component: () => import('@/views/settings/Tool'),
          meta: {
            title: i18n.t('SystemTools'),
            icon: 'nav-tools',
            permissions: ['rbac.view_systemtools']
          }
        }
      ]
    }
  ]
}
