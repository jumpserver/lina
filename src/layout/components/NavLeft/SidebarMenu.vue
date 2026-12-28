<template>
  <el-menu
    ref="menu"
    active-text-color="var(--menu-text-active)"
    background-color="var(--menu-bg)"
    :collapse="collapse"
    :collapse-transition="false"
    :default-active="active"
    text-color="var(--menu-text)"
    :unique-opened="false"
    class="left-menu"
    mode="vertical"
  >
    <slot />
  </el-menu>
</template>

<script>
export default {
  name: 'SidebarMenu',
  props: {
    collapse: Boolean,
    active: { type: String, required: true }
  },
  provide() {
    return { getSidebarMenu: () => this.$refs.menu }
  },
  mounted() {
    // The menu selects the clicked item before a route guard can cancel it.
    this.removeMenuGuard = this.$router.afterEach((_to, _from, failure) => {
      if (failure) this.$refs.menu?.updateActiveIndex(this.active)
    })
  },
  beforeUnmount() {
    this.removeMenuGuard?.()
  }
}
</script>
