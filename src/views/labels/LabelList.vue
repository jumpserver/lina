<template>
  <div>
    <GenericListPage
      ref="GenericListPage"
      :header-actions="headerActions"
      :table-config="tableConfig"
      @loaded="onLabelsLoaded"
    />
    <LabelResourcesDialog
      v-if="resourceDialog"
      v-bind="resourceDialog"
      :editable="canBind"
      @close="resourceDialog = null"
      @updated="$refs.GenericListPage.reloadTable()"
    />
  </div>
</template>

<script lang="jsx">
import { GenericListPage } from '@/layout/components'
import { clearLabelPage, LABEL_API } from '@/components/Table/labelSelector'
import { searchScope } from '@/components/Table/searchScope'
import LabelColorCell from './LabelColorCell.vue'
import LabelResourcesDialog from '@/views/labels/LabelResourcesDialog.vue'
import { mapGetters } from 'vuex'
export default {
  components: {
    LabelResourcesDialog,
    GenericListPage
  },
  data() {
    const vm = this
    return {
      resourceDialog: null,
      tableConfig: {
        url: LABEL_API,
        primaryColumnNames: ['id', 'color', 'name', 'value'],
        columnsShow: {
          default: ['color', 'name', 'value', 'res_count', 'date_created', 'actions'],
          min: ['name', 'actions']
        },
        columnsMeta: {
          name: {
            formatter: (row) => row.name
          },
          res_count: {
            formatter: (row) => {
              if (!vm.canInspect) return row.res_count
              return (
                <el-link
                  type="success"
                  class="label-resources-count"
                  underline="hover"
                  onClick={() => {
                    vm.resourceDialog = { label: row, openTypeMenu: true }
                  }}
                >
                  {row['res_count']}
                </el-link>
              )
            }
          },
          color: {
            formatter: (row) => (
              <LabelColorCell
                key={row.id}
                label={row}
                editable={vm.canChangeColor}
                onSaved={(color) => (row.color = color)}
              />
            )
          },
          actions: {
            formatterArgs: {
              extraActions: [
                {
                  title: this.$t('BindResource'),
                  name: 'bind',
                  primary: true,
                  callback: ({ row }) => {
                    this.resourceDialog = { label: row }
                  },
                  can: () => {
                    return this.canBind
                  }
                }
              ]
            }
          }
        }
      },
      headerActions: {
        createRoute: 'LabelCreate'
      }
    }
  },
  computed: {
    ...mapGetters(['currentOrgIsRoot']),
    canChangeColor() {
      return !this.currentOrgIsRoot && this.$hasPerm('labels.change_label')
    },
    canBind() {
      return (
        !this.currentOrgIsRoot &&
        this.$hasPerm(['labels.change_labeledresource', 'rbac.view_contenttype'])
      )
    },
    canInspect() {
      return this.$hasPerm('labels.view_labeledresource') || this.canBind
    }
  },
  methods: {
    onLabelsLoaded() {
      // Single deletes, bulk actions and imports all reload this list.
      clearLabelPage(searchScope(this.$route, this.$store.getters))
    }
  }
}
</script>
