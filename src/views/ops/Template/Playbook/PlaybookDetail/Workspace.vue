<template>
  <div>
    <div v-if="isGit" class="workspace-readonly">
      <el-alert :closable="false" :title="$t('OpsGitProject.ReadOnlyTitle')" show-icon type="info">
        <template #default>{{ $t('OpsGitProject.ReadOnlyHelp') }}</template>
      </el-alert>
    </div>
    <NewNodeDialog
      v-if="createDialogVisible"
      v-model:visible="createDialogVisible"
      @confirm="doCreate"
    />
    <TreeTable ref="TreeTable" :tree-setting="treeSetting" :table-config="{}">
      <template v-if="!filesReadOnly" #rMenu>
        <li
          id="m_create_file"
          class="rmenu el-dropdown-menu__item"
          role="menuitem"
          tabindex="0"
          @click="onCreate('file')"
        >
          <el-icon class="x-tree-tools__icon"><DocumentAdd /></el-icon>
          {{ $tc('NewFile') }}
        </li>
        <li
          id="m_create_directory"
          class="rmenu el-dropdown-menu__item"
          role="menuitem"
          tabindex="0"
          @click="onCreate('directory')"
        >
          <el-icon class="x-tree-tools__icon"><FolderAdd /></el-icon>
          {{ $tc('NewDirectory') }}
        </li>
        <li
          id="m_rename"
          class="rmenu el-dropdown-menu__item"
          role="menuitem"
          tabindex="0"
          @click="onRename"
        >
          <el-icon class="x-tree-tools__icon"><EditPen /></el-icon>
          {{ $tc('Rename') }}
        </li>
        <li class="x-tree-tools__divider" role="separator" />
        <li
          id="m_delete"
          class="rmenu el-dropdown-menu__item"
          role="menuitem"
          tabindex="0"
          @click="onDelete"
        >
          <el-icon class="x-tree-tools__icon"><Delete /></el-icon>
          {{ $tc('Delete') }}
        </li>
      </template>
      <template #table>
        <div class="transition-box" style="width: calc(100% - 17px)">
          <el-tabs
            v-model="activeEditorId"
            :closable="true"
            class="workspace-tab"
            @tab-remove="onCloseEditor"
          >
            <el-tab-pane
              v-for="(editor, key) in openedEditor"
              :key="editor.id"
              :label="tabLabel(editor)"
              :name="key"
            >
              <CodeEditor
                v-model="editor.value"
                :options="{ ...cmOptions, mode: entryMode(editor.key) }"
                :toolbar="toolbar"
                style="margin-bottom: 20px"
              />
            </el-tab-pane>
          </el-tabs>
          <el-form ref="form" label-position="left" label-width="0">
            <h4>{{ $t('OpsJobParameters.Parameters') }}</h4>
            <div v-if="object.manifest" class="workspace-variables-hint">
              {{ $t('OpsGitProject.Managed') }}
            </div>
            <div v-else-if="isGit && !disableEdit" class="workspace-variables-hint">
              {{ $t('OpsGitProject.ParametersAfterSync') }}
            </div>
            <div class="form-content">
              <el-form-item label="" prop="variable">
                <Variable
                  v-model="variables"
                  :disable-edit="disableEdit || !!object.manifest"
                  @input="setVariable"
                />
              </el-form-item>
            </div>
          </el-form>
        </div>
      </template>
    </TreeTable>
  </div>
</template>

<script>
import { TreeTable } from '@/components'
import CodeEditor from '@/components/Form/FormFields/CodeEditor'
import item from '@/layout/components/NavLeft/Item'
import NewNodeDialog from '@/views/ops/Template/Playbook/PlaybookDetail/Editor/NewNodeDialog.vue'
import { renameFile } from '@/api/ops'
import Variable from '@/views/ops/Template/components/Variable'
import { entryMode, playbookLayoutUrl } from '@/utils/jms/playbookEntry'
import { isGitProject } from '@/utils/jms/gitProjects'

export default {
  name: 'CommandExecution',
  components: {
    NewNodeDialog,
    TreeTable,
    CodeEditor,
    Variable
  },
  props: {
    object: {
      type: Object,
      default: () => {}
    }
  },
  emits: ['changed'],
  data() {
    const disableEdit = !this.$store.getters['opsWorkspace/perms'].edit
    // Git files are read-only. Repositories without a manifest use local parameters.
    const isGit = isGitProject(this.object)
    const filesReadOnly = disableEdit || isGit
    return {
      disableEdit: disableEdit,
      isGit,
      filesReadOnly,
      newNode: {},
      createDialogVisible: false,
      createType: 'directory',
      parentId: '',
      closing: false,
      DataZTree: 0,
      cmOptions: {
        readOnly: filesReadOnly
      },
      toolbar: {
        left: {
          save: {
            type: 'button',
            align: 'left',
            icon: 'fa fa-save',
            tip: this.$tc('Save'),
            el: {
              type: 'primary'
            },
            isVisible: filesReadOnly,
            callback: () => {
              this.onSave()
            }
          },
          reset: {
            type: 'button',
            align: 'left',
            icon: 'fa fa-undo',
            tip: this.$tc('Reset'),
            el: {
              type: 'primary'
            },
            isVisible: filesReadOnly,
            callback: () => {
              this.onReset()
            }
          }
        }
      },
      treeSetting: {
        customTreeHeaderName: this.$t('OpsRevision.Fields.project'),
        treeIcon: 'FolderOpened',
        showCollapse: true,
        async: false,
        treeUrl: `/api/v1/ops/project/${this.object.id}/file/`,
        showRefresh: true,
        showMenu: !filesReadOnly,
        showDelete: false,
        showCreate: false,
        showUpdate: false,
        showSearch: false,
        callback: {
          onSelected: function (event, treeNode) {
            if (!treeNode.isParent) {
              this.onOpenEditor(treeNode)
            }
          }.bind(this),
          refresh: function (event, treeNode) {},
          onRename: function (event, treeId, treeNode, isCancel) {
            if (isCancel) {
              return
            }
            const { id, name, isParent } = treeNode
            return renameFile(this.object.id, {
              key: id,
              new_name: name,
              is_directory: isParent
            })
              .then(() => {
                this.renameEditors(id, name, isParent)
                this.$emit('changed')
              })
              .finally(() => {
                this.refreshTree()
              })
          }.bind(this)
        },
        check: {
          enable: false
        }
      },
      iShowTree: true,
      activeEditorId: '',
      openedEditor: {},
      variables: []
    }
  },
  computed: {
    item() {
      return item
    },
    zTree() {
      return this.$refs.TreeTable.$refs.AutoDataZTree.$refs.dataztree.zTree
    },
    dataztree() {
      return this.$refs.TreeTable.$refs.AutoDataZTree
    },
    activeEditor() {
      return this.openedEditor[this.activeEditorId]
    },
    refreshTree() {
      return this.$refs.TreeTable.$refs.AutoDataZTree.$refs.dataztree.refresh
    }
  },
  async mounted() {
    this.variables = this.object?.variable
    const layout = await this.$axios.get(playbookLayoutUrl(this.object.id))
    const file = layout.entries.find((entry) => entry.is_default) || layout.entries[0]
    if (file && !this.activeEditorId) {
      this.onOpenEditor({ id: file.name, name: file.name.split('/').pop() })
    }
  },
  methods: {
    entryMode,
    renameEditors(oldPath, newName, isDirectory) {
      const newPath = oldPath.slice(0, oldPath.lastIndexOf('/') + 1) + newName
      this.openedEditor = Object.fromEntries(
        Object.entries(this.openedEditor).map(([key, editor]) => {
          if (key === oldPath || (isDirectory && key.startsWith(oldPath + '/'))) {
            const newKey = newPath + key.slice(oldPath.length)
            editor.key = newKey
            editor.name = newKey.slice(newKey.lastIndexOf('/') + 1)
            if (this.activeEditorId === key) {
              this.activeEditorId = newKey
            }
            return [newKey, editor]
          }
          return [key, editor]
        })
      )
    },
    onReset() {
      const editor = this.activeEditor
      editor.value = editor.originValue
    },
    onSave() {
      const editor = this.activeEditor
      this.$axios
        .patch(`/api/v1/ops/project/${this.object.id}/file/`, {
          key: this.activeEditorId,
          content: editor.value
        })
        .then((data) => {
          editor.originValue = editor.value
          if (this.closing) {
            this.remoteTab(editor.key)
          }
          this.$message.success(this.$tc('SaveSuccess'))
          this.$emit('changed')
        })
    },
    onCreate(type) {
      this.dataztree.hideRMenu()
      this.createDialogVisible = true
      this.createType = type
    },
    doCreate(name) {
      const parentNode = this.zTree.getSelectedNodes()[0]
      if (!parentNode) {
        return
      }
      const parentId = parentNode.isParent ? parentNode.id : parentNode.pId
      const req = {
        key: parentId,
        is_directory: this.createType === 'directory',
        name: name
      }
      this.$axios.post(`/api/v1/ops/project/${this.object.id}/file/`, req).then((data) => {
        this.refreshTree()
        this.$emit('changed')
      })
    },
    onDelete() {
      this.dataztree.hideRMenu()
      const node = this.zTree.getSelectedNodes()[0]
      if (!node) {
        return
      }
      this.$confirm(this.$tc('DeleteConfirmMessage'), this.$tc('Delete'), {
        confirmButtonText: this.$tc('Confirm'),
        cancelButtonText: this.$tc('Cancel'),
        type: 'warning'
      }).then(() => {
        this.$axios
          .delete(`/api/v1/ops/project/${this.object.id}/file/?key=${node.id}`)
          .then(() => {
            if (!node.isParent) {
              this.remoteTab(node.id)
            }
            this.refreshTree()
            this.$emit('changed')
            this.$message({
              type: 'success',
              message: this.$tc('DeleteSuccess')
            })
          })
      })
    },
    onRename() {
      this.dataztree.hideRMenu()
      const node = this.zTree.getSelectedNodes()[0]
      if (!node) {
        return
      }
      this.zTree.editName(node)
    },
    onOpenEditor(node) {
      this.activeEditorId = node.id
      if (Object.hasOwn(this.openedEditor, node.id)) {
        return
      }
      this.openedEditor[node.id] = {
        id: Symbol(node.id),
        key: node.id,
        name: node.name,
        originValue: '',
        value: ''
      }
      this.getFileContent(node.id)
    },
    onCloseEditor(key) {
      const editor = this.openedEditor[key]
      let text = ''
      if (this.hasChange(editor)) {
        text = this.$tc('CloseConfirmMessage')
      } else {
        this.remoteTab(key)
        return
      }
      this.$confirm(text, this.$tc('CloseConfirm'), {
        confirmButtonText: this.$tc('Confirm'),
        cancelButtonText: this.$tc('Cancel'),
        type: 'warning'
      })
        .then(() => {
          this.closing = true
          this.onSave()
        })
        .catch(() => {
          this.remoteTab(key)
        })
    },
    remoteTab(key) {
      delete this.openedEditor[key]
      const keys = Object.keys(this.openedEditor)
      if (keys.length !== 0) {
        this.activeEditorId = keys[keys.length - 1]
      }
    },
    getFileContent(key) {
      const editor = this.openedEditor[key]
      this.$axios.get(`/api/v1/ops/project/${this.object.id}/file/?key=${key}`).then((res) => {
        if (this.openedEditor[editor.key] !== editor) {
          return
        }
        if (!this.hasChange(editor)) {
          editor.value = res.content
        }
        editor.originValue = res.content
      })
    },
    tabLabel(editor) {
      if (this.hasChange(editor)) {
        return (editor.key + ' M').replace('root/', '')
      }
      return editor.key.replace('root/', '')
    },
    hasChange(editor) {
      return editor.value !== editor.originValue
    },
    setVariable(variables) {
      if (this.disableEdit || this.object.manifest) {
        return
      }
      this.$axios
        .patch(`/api/v1/ops/projects/${this.object.id}/`, { variable: variables })
        .then((data) => this.$emit('changed', data))
        .catch((err) => {
          this.$message.error(this.$tc('UpdateErrorMsg') + ' ' + err)
        })
    }
  }
}
</script>

<style lang="scss" scoped>
.workspace-readonly {
  margin-bottom: 12px;
}

.workspace-variables-hint {
  margin-bottom: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.mini-button {
  width: 12px;
  float: right;
  text-align: center;
  padding: 5px 0;
  background-color: var(--color-primary);
  border-color: var(--color-primary);
  color: #ffffff;
  border-radius: 2px;
}

.workspace-tab {
  // 标签页头与下方编辑器/变量表左对齐(原先 margin-left:30px 让 main.yml 标签比编辑器右移错位)
  :deep(.el-tabs__header) {
    margin: 0 0 15px 0 !important;
  }
}

.el-tree {
  background-color: inherit !important;
}

.mini {
  margin-right: 5px;
  width: 12px !important;
}

.vue-codemirror-wrap :deep(.CodeMirror) {
  width: 600px;
  height: 100px;
  border: 1px solid #eee;
}

.tree-box {
  margin-right: 2px;
  border: 1px solid #e0e0e0;
}

.output {
  padding-left: 30px;
  background-color: rgb(247 247 247);
  border: solid 1px #f3f3f3;
}

.status_success {
  color: var(--color-success);
}

.status_warning {
  color: var(--color-warning);
}

.status_danger {
  color: var(--color-danger);
}
</style>
