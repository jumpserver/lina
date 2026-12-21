<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <template #right>
      <ActionPanel icon="nav-sliders" :title="$tc('Variable')">
        <Variable v-model="object.variable" :disable-edit="disableEdit" @input="updateVariable" />
      </ActionPanel>
    </template>
  </TwoCol>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import Variable from '@/views/ops/Template/components/Variable'

export default {
  components: {
    ActionPanel,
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
  data() {
    return {
      url: `/api/v1/ops/adhocs/${this.object.id}/`,
      excludes: ['variable'],
      disableEdit: this.object.creator !== this.$store.state.users.profile.id
    }
  },
  computed: {
    cardTitle() {
      return this.object.name
    }
  },
  methods: {
    updateVariable() {
      const url = `/api/v1/ops/adhocs/${this.object.id}/`
      this.$axios.patch(url, { variable: this.object.variable }).then(() => {
        this.$message.success(this.$tc('UpdateSuccessMsg'))
      })
    }
  }
}
</script>

<style lang="scss" scoped></style>
