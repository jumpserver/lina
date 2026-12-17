<template>
  <div>
    <BaseRoleList activation-refresh="always" scope="org" />
  </div>
</template>

<script>
import BaseRoleList from './BaseRoleList'

export default {
  name: 'OrgRoleList',
  components: {
    BaseRoleList
  }
}
</script>
