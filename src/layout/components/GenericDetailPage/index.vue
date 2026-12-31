<template>
  <TabPage
    :content-centered="false"
    v-model:active-menu="iActiveMenu"
    :submenu="iSubmenu"
    :title="detailTitle"
    :keep-title-case="!title"
    :hide-heading="drawer"
    :class="['generic-detail-page', { 'has-object-heading': !drawer }]"
    @tab-click="handleTabClick"
  >
    <template v-if="!drawer" #heading>
      <DetailHeading :title="headingTitle" v-bind="loadedHeading" />
    </template>
    <template
      v-if="!loading && !loadError && ($slots.headingRightSide || (hasRightSide && hasPageActions))"
      #[actionsSlot]
    >
      <slot name="headingRightSide">
        <ActionsGroup
          v-if="hasRightSide"
          :actions="primaryActions"
          :more-actions="secondaryActions"
          :more-action-btn="moreActionBtn"
          size="small"
          class="header-buttons"
        />
      </slot>
    </template>
    <template v-if="drawer && !inDrawerHeader && hasHeadingDetails" #summary>
      <DetailHeading compact v-bind="loadedHeading" />
    </template>
    <template #default="{ showTabNavigation }">
      <!-- Without a tab bar, keep drawer actions next to the object name. -->
      <Teleport v-if="inDrawerHeader" defer :to="`#${drawerHeader.targetId}`">
        <div class="detail-drawer-heading">
          <DetailHeading :title="drawerHeadingTitle" v-bind="loadedHeading" />
          <div
            v-if="
              !showTabNavigation && ($slots.headingRightSide || (hasRightSide && hasPageActions))
            "
            class="detail-drawer-heading__actions"
          >
            <slot name="headingRightSide">
              <ActionsGroup
                v-if="hasRightSide"
                :actions="primaryActions"
                :more-actions="secondaryActions"
                :more-action-btn="moreActionBtn"
                size="small"
                class="header-buttons"
              />
            </slot>
          </div>
        </div>
      </Teleport>
      <!-- Keep slot roots directly under TabPage so its section spacing reaches tab content. -->
      <template v-if="!loading">
        <el-result v-if="loadError" icon="warning" :title="loadError" />
        <slot v-else />
      </template>
      <!-- Cover only the content area; the page or drawer around it stays usable. -->
      <div
        v-else
        v-loading="true"
        class="generic-detail-page__loading"
        element-loading-background="transparent"
      />
    </template>
  </TabPage>
</template>

<script>
import TabPage from '../TabPage'
import { flashErrorMsg } from '@/utils/request'
import { getApiPath } from '@/utils/common/index'
import ActionsGroup from '@/components/Common/ActionsGroup'
import { orderRowActions } from '@/components/Table/actionMenu'
import DetailHeading from './DetailHeading.vue'
import { detailMenuIcon } from './menuIcon'
import { toSentenceCase } from '@/utils/common/index'
import { getRuntimeActionMeta, getRuntimeRoute } from '@/libs/context/runtime'
import { DRAWER_HEADER_CONTEXT } from '@/components/Drawer/context'
import { unref } from 'vue'
import { mapGetters } from 'vuex'
import pagePresentation from '../pagePresentation'
import * as _ from 'lodash-es'

export default {
  name: 'GenericDetailPage',
  components: {
    TabPage,
    ActionsGroup,
    DetailHeading
  },
  mixins: [pagePresentation],
  inject: {
    drawerHeader: {
      from: DRAWER_HEADER_CONTEXT,
      default: null
    }
  },
  props: {
    url: {
      type: String,
      default: ''
    },
    object: {
      type: Object,
      required: true
    },
    titlePrefix: {
      type: String,
      required: false,
      default: ''
    },
    title: {
      type: String,
      default: ''
    },
    // Optional object heading details: { icon, badges, meta }. See ./heading.js.
    heading: {
      type: Object,
      default: null
    },
    notFoundMessage: {
      type: String,
      default: ''
    },
    submenu: {
      type: Array,
      default: () => []
    },
    activeMenu: {
      type: String,
      default: () => ''
    },
    hasActivity: {
      type: Boolean,
      default: () => true
    },
    hasRightSide: {
      type: Boolean,
      default: true
    },
    extraActions: {
      type: Array,
      default: () => []
    },
    actions: {
      type: Object, // 查看defaultActions设置
      default: () => ({})
    },
    getObjectName: {
      type: Function,
      default: function (obj) {
        return obj.name
      }
    },
    getTitle: {
      type: Function,
      default: function (obj) {
        const objectName = obj?.name || ''
        return objectName
      }
    }
  },
  emits: [
    'update:activeMenu',
    'tab-click',
    'update:object',
    'getObjectDone',
    'close-drawer',
    'detail-delete-success',
    'open-update-drawer',
    'reload-table'
  ],
  data() {
    const vm = this
    const routeName = unref(this.drawerRuntime)?.detailRouteName || getRuntimeRoute(this).name || ''
    const defaultActions = {
      // Delete button
      canDelete: vm.$hasCurrentResAction('delete'),
      hasDelete: true,
      deleteCallback: function (item) {
        vm.defaultDelete(item)
      },
      deleteSuccessRoute: String(routeName).replace(/Detail$/, 'List'),
      // Update button
      canUpdate: () => {
        return !vm.currentOrgIsRoot && vm.$hasCurrentResAction('change')
      },
      hasUpdate: true,
      updateCallback: function (item) {
        this.defaultUpdate(item)
      },
      updateRoute: String(routeName).replace(/(Detail|List)$/, 'Update')
    }
    return {
      defaultActions,
      loading: true,
      loadError: '',
      detailDisposed: false,
      action: '',
      actionId: '',
      validActions: Object.assign(defaultActions, this.actions)
    }
  },

  computed: {
    ...mapGetters(['currentOrgIsRoot']),
    hasLoadedObject() {
      return !!(this.object && Object.keys(this.object).length > 0)
    },
    pageActions() {
      return [
        {
          name: 'update',
          title: this.$t('Edit'),
          icon: 'action-edit',
          can: this.validActions.canUpdate,
          has: this.validActions.hasUpdate,
          callback: this.validActions.updateCallback.bind(this)
        },
        {
          name: 'delete',
          title: this.$t('Delete'),
          icon: 'action-delete',
          type: 'danger',
          can: this.validActions.canDelete,
          has: this.validActions.hasDelete,
          callback: this.validActions.deleteCallback.bind(this)
        },
        ...this.extraActions
      ]
    },
    // Claim the drawer's header once the object is loaded; until then it shows the drawer title.
    inDrawerHeader() {
      return Boolean(
        this.drawer && this.drawerHeader && !this.loading && !this.loadError && this.hasLoadedObject
      )
    },
    // A record without a name can still have a useful title from its drawer.
    drawerHeadingTitle() {
      if (this.detailTitle) return this.headingTitle
      return unref(this.drawerHeader?.title) || this.headingTitle
    },
    // Without a drawer header to claim, actions stay beside the tabs.
    actionsSlot() {
      return this.drawer && !this.inDrawerHeader ? 'headingRightSide' : 'headingActions'
    },
    visiblePageActions() {
      const actions = this.pageActions.filter((action) =>
        typeof action.has === 'function' ? action.has(action) : (action.has ?? true)
      )
      const source = unref(this.drawerRuntime)
      if (!this.drawer || !source?.getRowActions || source.id !== this.object?.id) return actions

      const rowActions = source.getRowActions(this.object)
      if (!rowActions) return actions
      const key = (action) => {
        const name = String(action.name || '').toLowerCase()
        return name === 'edit' ? 'update' : name
      }
      // The detail page owns edit/delete callbacks and confirmation. Respect the row's restrictions.
      const byName = new Map(rowActions.map((item) => [key(item), item]))
      const merged = actions
        .filter((item) => !['update', 'delete'].includes(item.name) || byName.has(item.name))
        .map((item) => {
          const rowAction = byName.get(key(item))
          // A local drawer still has the parent page's route. Its inferred
          // permissions may describe a different tab or resource.
          const permission = { update: 'canUpdate', delete: 'canDelete' }[item.name]
          const useRowPermission = rowAction && permission && this.actions[permission] === undefined
          const can = useRowPermission
            ? !rowAction.disabled
            : typeof item.can === 'function'
              ? item.can(item)
              : (item.can ?? true)
          return {
            ...item,
            primary: item.primary || rowAction?.primary,
            can: rowAction?.disabled ? false : (can ?? false),
            disabled: rowAction?.disabled || typeof can === 'string' || !can,
            tip: rowAction?.tip || item.tip
          }
        })
      const seen = new Set([...this.pageActions.map(key), 'detail', 'details'])
      for (const rowAction of rowActions) {
        const name = key(rowAction)
        if (seen.has(name) || !rowAction.callback) continue
        merged.push({ ...rowAction, can: !rowAction.disabled, divided: false })
        seen.add(name)
      }
      return orderRowActions(merged)
    },
    // Show up to two controls. For three or more actions, keep the first and group the rest.
    primaryActions() {
      const actions = this.visiblePageActions
      return (actions.length <= 2 ? actions : actions.slice(0, 1)).map((action, index) =>
        action.icon
          ? {
              ...action,
              type: action.type === 'danger' ? 'danger' : '',
              iconOnly: true,
              buttonClass: index === 0 ? 'table-action-btn is-lead-action' : 'table-action-btn'
            }
          : action
      )
    },
    secondaryActions() {
      const actions = this.visiblePageActions
      if (actions.length <= 2) return []
      return actions.slice(1)
    },
    moreActionBtn() {
      return {
        type: '',
        plain: false,
        title: '',
        name: 'detailMoreActions',
        icon: 'action-more',
        buttonClass: 'table-action-btn',
        popperClass: 'table-row-action-dropdown',
        placement: 'bottom-end',
        showArrow: false,
        ariaLabel: this.$t('MoreActions')
      }
    },
    headingTitle() {
      if (this.title) return toSentenceCase(this.title)
      return this.detailTitle || toSentenceCase(this.$route.meta?.title || '')
    },
    menuIcon() {
      return detailMenuIcon(
        this.$router,
        getRuntimeRoute(this),
        this.object?.id || this.$context?.get('id')
      )
    },
    loadedHeading() {
      if (this.loading || this.loadError || !this.hasLoadedObject) return {}
      const heading = this.heading || {}
      if (!this.menuIcon) return heading
      return { ...heading, icon: { name: this.menuIcon, ...heading.icon } }
    },
    hasHeadingDetails() {
      const heading = this.loadedHeading
      return Boolean(heading.icon || heading.badges?.length || heading.meta?.length)
    },
    hasPageActions() {
      return this.visiblePageActions.length > 0
    },
    detailTitle() {
      return this.title || this.getTitle(this.object)
    },
    iActiveMenu: {
      get() {
        return this.activeMenu
      },
      set(item) {
        this.$emit('update:activeMenu', item)
      }
    },
    iSubmenu() {
      if (!this.hasActivity) {
        return this.submenu
      }
      const activity = {
        title: this.$t('Activity'),
        name: 'ResourceActivity',
        hidden: () => !this.$hasPerm('audits.view_activitylog')
      }
      return [...this.submenu, activity]
    }
  },
  watch: {
    'drawerRuntime.refreshVersion'(version) {
      if (version && this.drawer && this.hasLoadedObject && !this.detailDisposed) this.getObject()
    },
    inDrawerHeader: {
      immediate: true,
      handler(value) {
        if (!this.drawerHeader) return
        if (value) this.drawerHeader.claim(this.$.uid)
        else this.drawerHeader.release(this.$.uid)
      }
    }
  },
  beforeUnmount() {
    this.detailDisposed = true
    this.drawerHeader?.release(this.$.uid)
  },
  async created() {
    await this.loadObject()
  },
  async activated() {
    if (this.loading || this.hasLoadedObject) return
    await this.loadObject()
  },
  methods: {
    async loadObject() {
      try {
        this.loading = true
        if (this.drawer) await this.checkDrawer()
        if (!this.detailDisposed) await this.getObject()
      } finally {
        this.loading = false
      }
    },
    async getDrawerMeta() {
      return getRuntimeActionMeta(this)
    },
    async checkDrawer() {
      const drawActionMeta = await this.getDrawerMeta()
      if (drawActionMeta && drawActionMeta.action) {
        this.row = drawActionMeta.row
        this.actionId = drawActionMeta.id
      }
    },
    getDetailUrl() {
      const vm = this
      const objectId = this.actionId || this.$context.get('id')
      // 兼容之前的 detailApiUrl
      if (vm.validActions.detailApiUrl || vm.detailApiUrl) {
        return vm.validActions.detailApiUrl || vm.detailApiUrl
      }
      const url = _.trimEnd(vm.url, '/')
      return url ? `${url}/${objectId}/` : getApiPath(vm, objectId)
    },
    afterDelete() {
      if (this.drawer) {
        this.emitDrawerAction('close', 'close-drawer')
        this.$emit('detail-delete-success')
        this.emitDrawerAction('reload', 'reload-table')
      } else {
        this.$message.success(this.$tc('DeleteSuccessMsg'))
        const route = this.validActions.deleteSuccessRoute
        this.$router.push(typeof route === 'string' ? { name: route } : route)
      }
    },
    defaultDelete() {
      const msg = this.$t('DeleteWarningMsg') + ' ' + this.detailTitle + ' ?'
      const title = this.$t('Info')
      const performDelete = () => {
        const url = this.getDetailUrl()
        this.$log.debug('Start perform delete: ', url)
        return this.$axios.delete(url)
      }

      this.$alert(msg, title, {
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
        closeOnPressEscape: true,
        showCancelButton: true,
        beforeClose: async (action, instance, done) => {
          if (action !== 'confirm') return done()
          instance.confirmButtonLoading = true
          try {
            await performDelete.bind(this)()
            done()
            this.afterDelete()
          } catch (error) {
            const errorDetail = error?.response?.data?.detail || ''
            if (errorDetail) {
              this.$message.error(errorDetail)
            } else {
              this.$message.error(this.$tc('DeleteErrorMsg') + ' ' + error)
            }
            done()
          } finally {
            instance.confirmButtonLoading = false
          }
        }
      }).catch(() => {
        /* 取消*/
      })
    },
    defaultUpdate() {
      const id = this.actionId || this.$context.get('id')
      let route = this.validActions.updateRoute
      if (typeof route === 'function') {
        route = route({
          object: this.object,
          row: this.row,
          id
        })
      }
      if (this.drawer) {
        const row = this.object?.id ? this.object : { ...(this.row || {}), id }
        const location = typeof route === 'string' ? { name: route } : route
        this.emitDrawerAction('update', 'open-update-drawer', {
          row,
          route: { ...location, params: { ...location?.params, id } },
          query: location?.query || {}
        })
        return
      }
      if (typeof route === 'string') {
        route = { name: route, params: {} }
      }
      route = {
        ...route,
        query: {
          ...(this.$route.query || {}),
          ...(route?.query || {})
        }
      }
      route.params = {
        ...(route.params || {}),
        id
      }
      this.$router.push(route)
    },
    emitDrawerAction(action, event, payload) {
      const handler = this.$context.get('handlers', { scope: 'overlay' })?.[action]
      if (handler) handler(payload)
      else this.$emit(event, payload)
    },
    getObject() {
      // 兼容之前的 detailApiUrl
      const url = this.getDetailUrl()
      this.loadError = ''
      const onLoaded = this.$context.get('handlers', { scope: 'overlay' })?.loaded
      return this.$axios
        .get(url, { disableFlashErrorMsg: true })
        .then((data) => {
          if (this.detailDisposed) return
          onLoaded?.(data)
          this.$emit('update:object', data)
          this.$emit('getObjectDone', data)
        })
        .catch((error) => {
          if (this.detailDisposed) return
          this.loadError =
            error.response?.status === 404
              ? this.notFoundMessage || this.$t('ObjectNotFoundOrDeletedMsg')
              : this.$t(error.response?.status === 403 ? 'NoPermissionVew' : 'PageLoadErrorMsg')
          if (error.response && error.response.status === 404) {
            this.$message.error(this.loadError)
          } else if (error.response) {
            flashErrorMsg({ error, response: error.response })
          } else {
            this.$message.error(this.loadError)
          }
        })
    },
    handleTabClick(tab) {
      this.$emit('tab-click', tab, this.iActiveMenu)
      this.$emit('update:activeMenu', tab.name)
      this.$log.debug('Current tab is: ', this.activeMenu)
    }
  }
}
</script>

<style lang="scss" scoped>
.generic-detail-page__loading {
  flex: 1 1 auto;
  min-height: 240px;
}

// Standalone detail pages show actions beside the name when there are no tabs.
.generic-detail-page.tab-page.has-object-heading > :deep(.page-head .page-heading) {
  height: auto;
  min-height: 56px;
  padding: 8px 0;
  box-sizing: border-box;

  .el-row {
    align-items: center;
    flex-wrap: nowrap;
  }

  .page-heading-left {
    flex: 1 1 auto;
    max-width: none;
    min-width: 0;
  }

  .page-heading-right {
    flex: none;
    max-width: none;
    align-items: center;
    margin-left: 16px;
  }
}

// With no tabs, center the actions and close button alongside the full heading.
.detail-drawer-heading {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
  margin-right: 12px;

  > .detail-heading {
    flex: 1 1 auto;
  }
}

.detail-drawer-heading__actions {
  display: flex;
  flex: none;
  align-items: center;

  &:empty {
    display: none;
  }

  &::after {
    content: '';
    height: 16px;
    margin-left: 12px;
    border-right: 1px solid var(--el-border-color);
  }
}

.header-buttons {
  --data-actions-gap: 4px;

  :deep(.el-button.action-item:not(.is-icon-only)) {
    min-width: 64px;
    height: 24px;
    padding: 0 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 400;
  }

  :deep(.action-content) {
    gap: 5px;
  }

  :deep(.action-content .pre-icon) {
    font-size: 12px;
  }

  :deep(.action-content .pre-icon + span) {
    margin-left: 0;
  }
}
</style>
