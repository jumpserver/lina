<template>
  <el-dropdown
    v-if="targets.length && $router.hasRoute('JobCreate') && !$store.getters.currentOrgIsRoot"
    trigger="click"
    @command="choose"
  >
    <el-button type="primary">
      <el-icon><Plus /></el-icon>{{ $t('JobTemplateCreate')
      }}<el-icon class="el-icon--right"><ArrowDown /></el-icon>
    </el-button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item command="adhoc"
          ><svg-icon icon-class="nav-terminal" />{{ $t('ScriptJob') }}</el-dropdown-item
        >
        <el-dropdown-item v-if="$hasPerm('ops.view_project')" command="playbook"
          ><svg-icon icon-class="nav-template" />{{ $t('PlaybookJob') }}</el-dropdown-item
        >
        <el-dropdown-item v-if="$router.hasRoute('OpsLibrary')" divided command="library"
          ><svg-icon icon-class="nav-shapes" />{{
            $t('OpsJobConsole.FromTemplate')
          }}</el-dropdown-item
        >
      </el-dropdown-menu>
    </template>
  </el-dropdown>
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
import Dialog from '@/components/Dialog'
import { mapGetters } from 'vuex'
import { copyTargets } from '@/views/ops/Library/library'
import { workspaceRef, isTeamWorkspace } from '@/utils/jms/opsWorkspace'
export default {
  components: { Dialog },
  props: { joined: Boolean, scheduled: Boolean },
  data() {
    return { choosing: false, type: '', target: '' }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'workspaces']),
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
      this.$router.push({
        name: 'JobCreate',
        query: {
          type: this.type,
          workspace: workspaceRef(space),
          ...(this.scheduled && { scheduled: '1' })
        }
      })
    }
  }
}
</script>
