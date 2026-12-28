<template>
  <Dialog
    :visible="visible"
    :title="workspace ? $t('OpsWorkspace.Edit') : $t('OpsWorkspace.CreateTeam')"
    :show-cancel="false"
    :show-confirm="false"
    width="560px"
    @update:visible="$emit('update:visible', $event)"
  >
    <el-alert v-if="!workspace" type="info" :closable="false" class="ops-workspace-form__intro">
      {{ $t('OpsWorkspace.CreateTeamHelp') }}
    </el-alert>
    <GenericCreateUpdateForm v-bind="form" :on-perform-success="onSuccess" />
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import { GenericCreateUpdateForm } from '@/layout/components'
import { MY_WORKSPACES_URL } from '@/store/modules/opsWorkspace'

// Creates a team workspace in the current organization, or edits the name and description of one.
// The caller decides where to go after creating one (usually into it).
export default {
  name: 'WorkspaceFormDialog',
  components: { Dialog, GenericCreateUpdateForm },
  props: {
    visible: { type: Boolean, default: false },
    workspace: { type: Object, default: null }
  },
  emits: ['update:visible', 'saved'],
  data() {
    const url = this.workspace ? `${MY_WORKSPACES_URL}${this.workspace.id}/` : MY_WORKSPACES_URL
    return {
      form: {
        url,
        // Opened from any job center page: never pick an id from the current route.
        submitMethod: this.workspace ? 'patch' : 'post',
        getUrl: () => url,
        needGetObjectDetail: Boolean(this.workspace),
        hasSaveContinue: false,
        hasReset: false,
        fields: [['', this.workspace ? ['name', 'comment'] : ['name', 'slug', 'comment']]],
        fieldsMeta: {
          slug: {
            label: this.$t('OpsWorkspace.Slug'),
            helpText: this.$t('OpsWorkspace.SlugHelp'),
            el: { placeholder: 'prod-ops', maxlength: 64 }
          }
        },
        cleanFormValue: (value) => ({
          name: value.name,
          ...(!this.workspace && value.slug?.trim() ? { slug: value.slug.trim() } : {}),
          comment: value.comment
        })
      }
    }
  },
  methods: {
    async onSuccess(workspace) {
      this.$message.success(this.$t(this.workspace ? 'UpdateSuccessMsg' : 'CreateSuccessMsg'))
      await this.$store.dispatch('opsWorkspace/load', { force: true })
      // Emit before closing: callers unmount the dialog on close, and an unmounted
      // component's events are dropped.
      this.$emit('saved', workspace)
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-form__intro {
  margin-bottom: 16px;
}
</style>
