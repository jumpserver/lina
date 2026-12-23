<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <PlaybookLayoutCard :playbook-id="object.id" />
    <template v-if="libraryActions.some((action) => action.has)" #right>
      <QuickActions :actions="libraryActions" :title="$t('OpsLibrary.Title')" icon="nav-shapes" />
    </template>
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="playbook"
      :resource="object"
      @close="publishing = false"
      @done="publishing = false"
    />
  </TwoCol>
</template>

<script>
import { QuickActions } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import PlaybookLayoutCard from './PlaybookLayoutCard.vue'
import { libraryActions } from '@/views/ops/Template/libraryActions'

export default {
  components: {
    TwoCol,
    AutoDetailCard,
    LibraryItemDialog,
    PlaybookLayoutCard,
    QuickActions
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      url: `/api/v1/ops/projects/${this.object.id}/`,
      excludes: [
        'variable',
        'path',
        'create_method',
        'vcs_url',
        'latest_revision',
        'has_unpublished_changes'
      ],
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
  methods: {}
}
</script>

<style lang="scss" scoped></style>
