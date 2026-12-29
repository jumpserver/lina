<template>
  <slot :more-creates="createAction" :extra-actions="extraActions">
    <DataActions
      v-if="createAction"
      class="header-action"
      size="default"
      :actions="[{ ...createAction, placement: 'bottom-end' }]"
    />
  </slot>
  <Dialog
    v-if="choosing"
    v-model:visible="choosing"
    :title="$t('JobTemplateCreate')"
    width="440px"
    @confirm="create"
  >
    <el-form label-position="top">
      <el-form-item :label="$t('OpsLibrary.TargetWorkspace')" required>
        <el-select v-model="target" filterable>
          <el-option
            v-for="space in targets"
            :key="space.id"
            :label="label(space)"
            :value="space.id"
          />
        </el-select>
      </el-form-item>
    </el-form>
  </Dialog>
</template>
<script>
import DataActions from '@/components/Common/DataActions/index.vue'
import Dialog from '@/components/Dialog'
import { mapGetters } from 'vuex'
import { copyTargets } from '@/views/ops/Library/library'
import {
  canOpenQuickRun,
  workspaceRef,
  isTeamWorkspace,
  workspacePageLocation
} from '@/utils/jms/opsWorkspace'
export default {
  components: { Dialog, DataActions },
  props: { joined: Boolean, scheduled: Boolean },
  emits: ['create'],
  data() {
    return { choosing: false, type: '', target: '' }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'workspaces', 'perms']),
    quickAction() {
      if (this.joined || !this.perms.quickRun || !canOpenQuickRun(this)) return null
      return {
        name: 'quickRun',
        title: this.$t('OpsJobConsole.QuickRun'),
        icon: 'nav-bolt',
        callback: () => this.$router.push(workspacePageLocation(this, 'QuickAdhoc'))
      }
    },
    extraActions() {
      // Operators may run commands without being able to create saved jobs.
      return !this.createAction && this.quickAction ? [this.quickAction] : []
    },
    createAction() {
      if (
        !this.targets.length ||
        !this.$router.hasRoute('JobCreate') ||
        this.$store.getters.currentOrgIsRoot
      ) {
        return null
      }
      const dropdown = [
        {
          name: 'project',
          icon: 'nav-template',
          title: this.$t('OpsJobConsole.UseProject'),
          has: this.$hasPerm('ops.view_project') || this.$hasPerm('ops.view_script')
        },
        {
          name: 'library',
          icon: 'nav-shapes',
          title: this.$t('OpsJobConsole.FromTemplate'),
          has: this.$router.hasRoute('OpsLibrary')
        }
      ].filter((item) => item.has)
      if (this.quickAction) dropdown.push({ ...this.quickAction, divided: dropdown.length > 0 })
      return {
        name: 'actionMoreCreate',
        title: this.$t('JobTemplateCreate'),
        type: 'primary',
        size: 'default',
        icon: 'plus',
        popperClass: 'job-create-menu',
        split: !!dropdown.length,
        dropdown: dropdown.length ? dropdown : null,
        callback: ({ name }) => this.choose(!name || name === 'actionMoreCreate' ? 'adhoc' : name)
      }
    },
    targets() {
      return copyTargets(this.joined ? this.workspaces : [this.current].filter(Boolean))
    }
  },
  methods: {
    label(space) {
      return isTeamWorkspace(space) ? space.name : this.$t('OpsWorkspace.Personal')
    },
    choose(type) {
      if (type === 'library') return this.$router.push({ name: 'OpsLibrary' })
      this.type = type
      this.target = this.targets[0]?.id
      if (this.targets.length === 1) return this.create()
      this.choosing = true
    },
    create() {
      const space = this.targets.find((space) => space.id === this.target)
      if (!space) return
      this.choosing = false
      if (!this.joined) return this.$emit('create', this.type)
      // Joined lists have no workspace header. Open the drawer on the destination
      // list so lookups and the eventual POST use the same workspace.
      return this.$router.push({
        name: this.scheduled ? 'WorkspaceSchedules' : 'JobManagement',
        query: { workspace: workspaceRef(space), oid: this.$route.query.oid },
        state: { createJobType: this.type }
      })
    }
  }
}
</script>

<style scoped>
:global(.job-create-menu.el-dropdown__popper .el-dropdown-menu) {
  min-width: 168px;
}
</style>
