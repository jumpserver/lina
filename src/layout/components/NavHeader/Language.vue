<template>
  <HeaderDropdown :label="$t('Language')">
    <svg-icon icon-class="language-globe" />
    <template #dropdown>
      <el-dropdown-menu class="language-menu">
        <el-dropdown-item
          v-for="item of supportLanguages"
          :key="item.code"
          class="language-option"
          :aria-current="item.code === currentLang.code ? 'true' : undefined"
          @click="changeLangTo(item)"
        >
          <el-icon class="language-check" aria-hidden="true">
            <Check v-if="item.code === currentLang.code" />
          </el-icon>
          {{ item.title }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </HeaderDropdown>
</template>

<script>
import { getI18nLocale, getLangCode } from '@/i18n/utils'
import { getMomentLocale } from '@/i18n/moment'
import store from '@/store'
import HeaderDropdown from './HeaderDropdown.vue'

export default {
  name: 'Language',
  components: { HeaderDropdown },
  data() {
    return {
      langCookeName: 'django_language', // 后端Django需要的COOKIE KEY
      supportLanguages: [],
      defaultLang: {
        title: 'English',
        code: 'en',
        cookieCode: 'en'
      }
    }
  },
  computed: {
    supportedLangMapper() {
      return this.supportLanguages.reduce((map, obj) => {
        map[obj.code] = obj
        return map
      }, {})
    },
    currentLang() {
      const lang = getLangCode(true)
      return (
        this.supportedLangMapper[lang] ||
        this.supportedLangMapper[getI18nLocale()] ||
        this.defaultLang
      )
    }
  },
  mounted() {
    this.supportLanguages = store.getters.publicSettings['LANGUAGES'].map((item) => {
      return {
        title: item.name,
        code: item.code,
        cookieCode: item.code
      }
    })
    this.changeMomentLang()
  },
  methods: {
    changeMomentLang() {
      const lang = getLangCode()
      this.$moment.locale(getMomentLocale(lang))
      document.documentElement.lang = lang
    },
    changeLangTo(item) {
      this.$axios.get(`/core/i18n/${item.cookieCode}/`).finally(() => {
        window.location.reload()
      })
    }
  }
}
</script>

<style scoped>
.language-menu :deep(.language-option) {
  gap: 8px;
}

.language-menu :deep(.language-option[aria-current='true']) {
  background-color: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.language-menu :deep(.language-option .language-check) {
  margin: 0;
  font-size: 14px;
}

.language-menu :deep(.language-check svg) {
  stroke: currentColor;
  stroke-width: 32;
  stroke-linejoin: round;
}
</style>
