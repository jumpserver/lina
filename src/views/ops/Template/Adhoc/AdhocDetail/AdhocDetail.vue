<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <template #right>
      <ActionPanel icon="nav-sliders" :title="$tc('OpsJobParameters.Parameters')">
        <Variable v-model="object.variable" :disable-edit="disableEdit" @input="updateVariable" />
      </ActionPanel>
      <QuickActions :actions="libraryActions" :title="$t('OpsLibrary.Title')" icon="nav-shapes" />
    </template>
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="script"
      :resource="object"
      @close="publishing = false"
      @done="publishing = false"
    />
  </TwoCol>
</template>

<script>
import { QuickActions } from '@/components'
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import Variable from '@/views/ops/Template/components/Variable'
import { libraryActions } from '@/views/ops/Template/libraryActions'

export default {
  components: {
    ActionPanel,
    LibraryItemDialog,
    QuickActions,
    Variable,
    TwoCol,
    AutoDetailCard
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  emits: ['changed'],
  data() {
    return {
      url: `/api/v1/ops/scripts/${this.object.id}/`,
      excludes: ['variable', 'latest_revision', 'has_unpublished_changes'],
      disableEdit: !this.$store.getters['opsWorkspace/perms'].edit,
      publishing: false
    }
  },
  computed: {
    libraryActions() {
      return libraryActions(this, () => {
        this.publishing = true
      })
    },
    cardTitle() {
      return this.object.name
    }
  },
  methods: {
    updateVariable() {
      const url = `/api/v1/ops/scripts/${this.object.id}/`
      this.$axios.patch(url, { variable: this.object.variable }).then((data) => {
        this.$message.success(this.$tc('UpdateSuccessMsg'))
        // The draft changed: the page shows it has unpublished changes.
        this.$emit('changed', data)
      })
    }
  }
}
</script>

<style lang="scss" scoped></style>
