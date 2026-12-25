<template>
  <div class="organization workspace-switcher">
    <el-select
      ref="select"
      :aria-label="$t('OpsWorkspace.Switch')"
      :model-value="currentRef"
      :placeholder="$tc('Select')"
      :suffix-icon="TreeChevron"
      class="workspace-select"
      popper-class="switch-workspace"
      @change="onChange"
    >
      <template #prefix>
        <svg-icon :icon-class="isTeam ? 'nav-user-group' : 'nav-user'" />
      </template>
      <template #label>
        <span>{{ currentName }}</span>
      </template>
      <el-option-group :label="$t('OpsWorkspace.Switch')" class="option-group">
        <el-option
          v-for="item in options"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        >
          <svg-icon class="workspace-option-icon" :icon-class="item.icon" />
          <span class="text-overflow">{{ item.label }}</span>
          <span v-if="item.role" class="workspace-option-role">{{ item.role }}</span>
          <svg-icon
            v-if="item.value === currentRef"
            class="workspace-option-check"
            icon-class="tree-check"
          />
        </el-option>
      </el-option-group>
      <el-option-group label="" class="option-group">
        <el-option
          v-for="item in actions"
          :key="item.value"
          :disabled="item.disabled"
          :label="item.label"
          :value="item.value"
        >
          <svg-icon class="workspace-option-icon" :icon-class="item.icon" />
          <span class="text-overflow">{{ item.label }}</span>
          <svg-icon
            class="workspace-action-arrow"
            icon-class="nav-arrow-up-right"
            aria-hidden="true"
          />
        </el-option>
      </el-option-group>
    </el-select>
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import { isTeamWorkspace, JOB_CONSOLE_HOME, workspaceRef } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'

const SETTINGS = '__settings__'
const LIST = '__list__'
const CREATE = '__create__'

/**
 * The workspace of the job console, at the top of its sidebar like the organization.
 * Switching reloads the page in the other workspace, without the records it showed.
 */
export default {
  name: 'WorkspaceSwitcher',
  components: { WorkspaceFormDialog },
  props: {
    isCollapse: Boolean
  },
  setup() {
    return { TreeChevron }
  },
  data() {
    return { showCreateDialog: false }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['workspaces', 'current', 'currentRef', 'loaded']),
    isTeam() {
      return isTeamWorkspace(this.current)
    },
    currentName() {
      if (this.current) return this.workspaceName(this.current)
      return this.loaded ? this.$t('OpsWorkspace.Unavailable') : ''
    },
    options() {
      const list = [...this.workspaces]
      // A team workspace an administrator opened without joining it is listed while open.
      if (this.current && !list.some((item) => item.id === this.current.id)) list.push(this.current)
      return list.map((workspace) => ({
        value: workspaceRef(workspace),
        label: this.workspaceName(workspace),
        icon: isTeamWorkspace(workspace) ? 'nav-user-group' : 'nav-user',
        role: isTeamWorkspace(workspace) ? workspace.my_role?.label || '' : ''
      }))
    },
    canCreate() {
      return this.$hasPerm('workspaces.add_workspace') && !this.$store.getters.currentOrgIsRoot
    },
    actions() {
      return [
        {
          value: SETTINGS,
          icon: 'nav-setting',
          label: this.$t('OpsWorkspace.Settings'),
          disabled: !this.$router.hasRoute('OpsWorkspaceSettings')
        },
        {
          value: LIST,
          icon: 'nav-grid',
          label: this.$t('OpsWorkspace.AllWorkspaces'),
          disabled: !this.$router.hasRoute('OpsWorkspaceList')
        },
        {
          value: CREATE,
          icon: 'nav-building-plus',
          label: this.$t('OpsWorkspace.CreateTeam'),
          disabled: !this.canCreate
        }
      ]
    }
  },
  created() {
    this.$store.dispatch('opsWorkspace/load')
    this.$store.dispatch('opsWorkspace/loadApprovalCount')
  },
  methods: {
    workspaceName(workspace) {
      if (!isTeamWorkspace(workspace)) return this.$t('OpsWorkspace.Personal')
      // The global organization lists team workspaces of every organization.
      if (this.$store.getters.currentOrgIsRoot && workspace.org_name) {
        return `${workspace.name} (${workspace.org_name})`
      }
      return workspace.name
    },
    onChange(value) {
      if (value === SETTINGS) {
        this.$router.push({ name: 'OpsWorkspaceSettings', query: { oid: this.$route.query.oid } })
      } else if (value === LIST) {
        this.$router.push({ name: 'OpsWorkspaceList' })
      } else if (value === CREATE) {
        this.showCreateDialog = true
      } else if (value !== this.currentRef) {
        this.$store.dispatch('opsWorkspace/switchTo', { ref: value })
      }
    },
    onCreated(workspace) {
      // New workspaces are team workspaces: open the overview of the new one.
      this.$store.dispatch('opsWorkspace/switchTo', { ref: workspace.id, path: JOB_CONSOLE_HOME })
    }
  }
}
</script>

<style lang="scss" scoped>
$height: 28px;

.workspace-switcher {
  display: flex;
  align-items: center;
}

.workspace-select {
  width: 100%;
  line-height: $height;

  :deep(.el-select__wrapper) {
    height: $height;
    padding: 0 12px;
    border: none;
    border-radius: var(--nav-control-radius, 4px);
    box-shadow: none;
    cursor: pointer;
  }

  :deep(.el-select__selected-item) {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--menu-text);
  }

  :deep(.el-select__caret > svg) {
    width: 8px;
    height: 8px;
    transform: rotate(90deg);
  }
}
</style>

<style lang="scss">
@use '@/styles/mixin';

// Teleported to <body>: the organization switcher look, with the role on the right.
.el-select-dropdown.switch-workspace {
  max-width: 360px;

  .el-select-group__title {
    padding: 8px 18px 4px;
    color: var(--el-text-color-primary) !important;
    opacity: 0.73;
    font-size: 11px;
    font-weight: 600;
    line-height: 18px;

    &:empty {
      display: none;
    }
  }

  .option-group:not([style*='display: none']) + .option-group::before {
    content: '';
    display: block;
    height: 1px;
    margin: 6px 12px 0;
    background: var(--panel-border-color);
  }

  .el-select-dropdown__item {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 36px;
    padding: 0 18px;
    font-size: 12px;

    &.is-hovering:not(.is-disabled, .is-selected) {
      @include mixin.sidebar-row-background;
    }

    &.is-selected {
      @include mixin.sidebar-row-active;
      font-weight: 400;
    }
  }

  .workspace-option-icon,
  .workspace-option-check,
  .workspace-action-arrow {
    flex: none;
    font-size: 16px;
  }

  .text-overflow {
    flex: 1;
    min-width: 0;
  }

  .workspace-option-role {
    flex: none;
    color: var(--el-text-color-secondary);
    font-size: 11px;
  }

  .workspace-action-arrow {
    visibility: hidden;
    opacity: 0.65;
  }

  .el-select-dropdown__item:hover .workspace-action-arrow {
    visibility: visible;
  }
}
</style>
