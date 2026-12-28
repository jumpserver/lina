<template>
  <Dialog
    :visible="true"
    :title="$t('OpsQuickScript.Title')"
    :disabled-status="submitting"
    confirm-title="Save"
    width="560px"
    @cancel="$emit('close')"
    @confirm="submit"
    @update:visible="!$event && $emit('close')"
  >
    <el-form ref="form" :model="form" :rules="rules" label-position="top" @submit.prevent>
      <el-form-item v-if="canUpdate" :label="$t('OpsQuickScript.SaveMode')">
        <el-radio-group v-model="form.mode">
          <el-radio v-if="targets.length" :value="SAVE_AS_NEW">{{
            $t('OpsQuickScript.SaveAsNew')
          }}</el-radio>
          <el-radio :value="UPDATE_SOURCE">
            {{ $t('OpsQuickScript.UpdateSource', { name: source.name }) }}
          </el-radio>
        </el-radio-group>
      </el-form-item>
      <template v-if="form.mode === SAVE_AS_NEW">
        <el-form-item :label="$t('OpsLibrary.TargetWorkspace')" prop="workspaceId">
          <el-select v-model="form.workspaceId" class="ops-quick-script__wide">
            <el-option
              v-for="workspace in targets"
              :key="workspace.id"
              :label="workspaceName(workspace)"
              :value="workspace.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('Name')" prop="name" :error="errors.name">
          <el-input v-model="form.name" maxlength="128" />
        </el-form-item>
        <el-form-item v-if="project" :label="$t('OpsJobConsole.DefaultEntry')">
          <code>{{ scriptEntry(module) }}</code>
        </el-form-item>
        <el-form-item :label="$t('Comment')" prop="comment">
          <el-input v-model="form.comment" type="textarea" :rows="2" maxlength="1024" />
        </el-form-item>
        <el-alert
          v-if="variables.length"
          type="info"
          :closable="false"
          :title="parametersText"
          class="ops-quick-script__note"
        />
      </template>
      <el-alert
        v-else
        type="info"
        :closable="false"
        :title="
          source?.projectEntry
            ? $t('OpsQuickScript.UpdateFile', { file: source.projectEntry })
            : $t('OpsQuickScript.UpdateHelp')
        "
        class="ops-quick-script__note"
      />
    </el-form>
  </Dialog>
</template>

<script>
import { h } from 'vue'
import { ElButton, ElNotification } from 'element-plus'
import Dialog from '@/components/Dialog/index.vue'
import { isTeamWorkspace, WORKSPACE_QUERY, workspaceRef } from '@/utils/jms/opsWorkspace'
import {
  buildSaveScriptRequest,
  scriptEntry,
  scriptSaveOptions,
  hasSecretParameters,
  SAVE_AS_NEW,
  UPDATE_SOURCE
} from '@/utils/jms/quickScript'
import { copyTargets, defaultCopyTarget } from '@/views/ops/Library/library'

/**
 * Saves the quick command as a script: a new one in a workspace where the user edits
 * (with the parameters the command uses), or the draft of the script it was loaded from.
 */
export default {
  name: 'ScriptSaveDialog',
  components: { Dialog },
  props: {
    module: { type: String, default: 'shell' },
    args: { type: String, default: '' },
    // Parameter definitions of the command (copied from the script it was loaded from).
    variables: { type: Array, default: () => [] },
    // The script the command was loaded from ({ id, name, comment, workspaceId }), if any.
    source: { type: Object, default: null }
  },
  emits: ['close', 'saved'],
  data() {
    const workspaces = this.$store.getters['opsWorkspace/workspaces']
    const { project, canCreate, canUpdate } = scriptSaveOptions(
      this,
      this.source,
      this.module,
      workspaces
    )
    const targets = canCreate ? copyTargets(workspaces) : []
    const currentRef = this.$store.getters['opsWorkspace/currentRef']
    const required = { required: true, message: this.$t('FieldRequiredError'), trigger: 'blur' }
    return {
      SAVE_AS_NEW,
      UPDATE_SOURCE,
      submitting: false,
      targets,
      project,
      canUpdate,
      errors: {},
      form: {
        mode: canUpdate ? UPDATE_SOURCE : SAVE_AS_NEW,
        workspaceId: defaultCopyTarget(targets, currentRef)?.id || '',
        name: this.source?.name || '',
        comment: this.source?.comment || ''
      },
      rules: {
        name: [required],
        workspaceId: [{ ...required, trigger: 'change' }]
      }
    }
  },
  computed: {
    parametersText() {
      const count = this.variables.length
      return hasSecretParameters(this.variables)
        ? this.$t('OpsQuickScript.ParametersWithSecrets', { count })
        : this.$t('OpsQuickScript.Parameters', { count })
    }
  },
  methods: {
    scriptEntry,
    workspaceName(workspace) {
      return isTeamWorkspace(workspace) ? workspace.name : this.$t('OpsWorkspace.Personal')
    },
    target() {
      return this.targets.find((workspace) => workspace.id === this.form.workspaceId) || null
    },
    async submit() {
      this.errors = {}
      try {
        await this.$refs.form.validate()
      } catch {
        return
      }
      const target = this.form.mode === SAVE_AS_NEW ? this.target() : null
      const { method, url, data, config } = buildSaveScriptRequest({
        project: this.project,
        mode: this.form.mode,
        source: this.source,
        target,
        form: this.form,
        module: this.module,
        args: this.args,
        variables: this.variables
      })
      this.submitting = true
      try {
        const result = await this.$axios[method](url, data, config)
        let script = result
        if (data.default_entry) {
          script = { ...result, projectEntry: data.default_entry, module: this.module }
        } else if (this.form.mode === UPDATE_SOURCE && this.source.projectEntry) {
          script = { ...this.source, workspace_id: this.source.workspaceId }
        }
        this.notify(script, target)
        this.$emit('saved', script)
      } catch (error) {
        // Name conflicts in the workspace come back on the name field.
        const name = error?.response?.data?.name
        if (name) this.errors = { name: Array.isArray(name) ? name.join(' ') : String(name) }
      } finally {
        this.submitting = false
      }
    },
    // A notification with a link to the script, in its workspace.
    notify(script, target) {
      const workspace =
        target ||
        this.$store.getters['opsWorkspace/workspaces'].find(
          (item) => item.id === script?.workspace_id
        )
      const title =
        this.form.mode === UPDATE_SOURCE
          ? this.$t('OpsQuickScript.Updated')
          : this.$t('OpsQuickScript.Saved', {
              name: workspace ? this.workspaceName(workspace) : ''
            })
      const route = script?.id && {
        name: script.projectEntry ? 'PlaybookDetail' : 'AdhocDetail',
        params: { id: script.id },
        query: workspace ? { [WORKSPACE_QUERY]: workspaceRef(workspace) } : {}
      }
      const notification = ElNotification({
        type: 'success',
        title,
        duration: 6000,
        message: route
          ? h(
              ElButton,
              {
                link: true,
                type: 'primary',
                onClick: () => {
                  notification.close()
                  this.$router.push(route)
                }
              },
              () => this.$t('OpsQuickScript.Open')
            )
          : ''
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-quick-script__wide {
  width: 100%;
}

.ops-quick-script__note {
  margin-top: 4px;
}
</style>
