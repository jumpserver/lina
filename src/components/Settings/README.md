# 系统设置组件

认证安全页是首个接入页面。后续配置页逐页接入 `SettingsForm`，共用卡片、字段布局、保存条和草稿保存流程。不要复制认证安全页的样式，也不要改全局 `DataForm` 或普通创建／更新抽屉来实现设置页的视觉调整。

## 修改入口

| 要调整的内容 | 文件 |
| --- | --- |
| 卡片标题、描述、分割线、内边距、圆角和内容间距 | `SettingsCard.vue` |
| 底部浮条、按钮、阴影、窄屏省略和临时警示动效 | `SettingsSaveBar.vue` |
| 字段 label／控件／描述排列、换行、开关标签点击范围 | `SettingsDataForm.vue` 的 scoped 样式 |
| 独立卡片列和响应式断点 | `SettingsFormRenderer.vue` |
| 变更提交、成功反馈和保存基线 | `SettingsForm.vue`、`SettingsDataForm.vue` |
| 开放式纵向单选列表 | `SettingsRadioGroup.vue` |
| 数字输入与单位区域的统一外框及悬停、聚焦、错误状态 | `SettingsNumberInput.vue` |
| 普通文本输入、完整值悬停提示和软字数限制 | `SettingsInput.vue` |

这些修改会影响所有已接入的配置页；未接入的设置页、控制台、工作台、审计台和创建／更新抽屉不使用这些局部样式。

## 页面接入

继续使用现有 `fields` 和 `fieldsMeta`，无需重写字段、校验或后端 OPTIONS 元数据。下面的字段名、i18n key 和接口分类仅为示例，接入时替换为页面实际配置，并为所有支持的语言提供译文。

```vue
<template>
  <SettingsForm v-bind="config" />
</template>

<script>
import { SettingsForm, SettingsInput, SettingsNumberInput } from '@/components/Settings'

export default {
  components: { SettingsForm },
  data() {
    return {
      config: {
        url: '/api/v1/settings/setting/?category=example',
        columnCount: 2,
        fields: [
          [
            'SettingsExample.General',
            ['FEATURE_ENABLED', 'RETENTION_DAYS'],
            { subgroup: true, description: 'SettingsExample.GeneralHelp' }
          ],
          [
            'SettingsExample.Delivery',
            ['ENDPOINT'],
            { subgroup: true, description: 'SettingsExample.DeliveryHelp', column: 1, compact: true }
          ]
        ],
        numericFields: ['RETENTION_DAYS'],
        fieldsMeta: {
          FEATURE_ENABLED: {
            type: 'switch',
            attrs: { class: 'settings-row--switch' },
            helpTextAsTip: false,
            helpTextAsPlaceholder: false
          },
          RETENTION_DAYS: {
            component: SettingsNumberInput,
            el: { min: 1, max: 365, unit: this.$t('Days') }
            // 保留页面实际的整数范围 rules；min/max 不替代校验
          },
          ENDPOINT: {
            component: SettingsInput,
            helpTextAsTip: false,
            helpTextAsPlaceholder: false
          }
        }
      }
    }
  }
}
</script>
```

### 布局配置

- `columnCount`：`1`（默认）或 `2`。每列独立堆叠，卡片不拉伸等高。容器宽度不超过 960px 时按左列后右列顺序单列排列。
- `fields` 顶层分组采用 `[标题 i18n key, 字段数组, 选项]`，标题 key 应唯一。`subgroup: true` 将分组渲染为卡片；`description` 为可选说明 i18n key；`column` 为 `0`（默认）或 `1`；`compact: true` 使用较紧凑的字段间距。
- 卡片标题下方为一句说明，末尾不加标点，再接分割线；不在公共组件里自动删除标点。
- 默认字段左 label、右控件，顶边对齐，描述占下一整行。放不下时控件换到 label 下方并左对齐，描述随后显示。文本默认使用 `--settings-control-width`（230px）；`SettingsNumberInput` 保留原有数字输入默认宽度 144px（`--settings-number-control-width`，包含单位）。个别数字字段通过 `el.width` 参数指定尺寸，例如认证安全的 OTP 次数传入 `230` 与名称等宽，不改变其他数字字段的默认规格。`width` 接受像素数字或 CSS 长度字符串，最大宽度仍不超过可用空间；避免按具体字段名添加公共 CSS。
- 文本字段始终显示输入框，保留既有长度限制和页面底部统一保存流程，不引入文字展示态或编辑图标切换。
- `SettingsInput` 和 `SettingsNumberInput` 悬停时提供完整值的原生 title，密码类型不显示明文 title。`SettingsInput` 的 `maxlength` 是软限制：不截断输入或粘贴，框内显示当前数量/上限，超限只将当前数量标红。字段配置同时提供对应的 `rules` 校验，例如 `max: 16` 和本地化的 `SettingsForm.MaxLength` 消息，提交前拦截超限值；组件使用 Unicode 码点计数，与后端字符长度校验一致。校验错误框只显示 1px 红边，不叠加边框阴影。
- `attrs.class: 'settings-row--switch'`：开关标签左侧约 50% 区域可点击，其他标签不触发控件或聚焦。
- `attrs.class: 'settings-row--radio'` 配合 `SettingsRadioGroup`：纵向单选选项在 label 下方；每个 option 支持 `value`、已翻译的 `label`、可选已翻译的 `description`、`disabled`。整项可点击。
- `attrs.class: 'settings-row--wide'`：自定义复杂控件在 label 下方占独立整行。
- `dividers: ['FIELD_NAME']`：在指定字段前放置公共 `SettingsDivider`。普通字段间默认没有分割线；不要指定分组首字段，它的前置插槽用于卡片标题。
- 显式设置 `fieldsMeta.FIELD.helpText: ''` 可隐藏后端字段说明，供自行展示说明的业务控件使用。其他字段继续使用原元数据。
- 可透传现有 `id:<字段>`（前）、`$id:<字段>`（后）、`section:<分组首字段>` 插槽。分组首字段的 `id:` 插槽覆盖整张卡片标题区，使用时自行保留必要标题语义；其他卡片继续使用默认标题区。

### 保存和副作用

- 默认 `PATCH`，接口必须支持部分更新，并正确处理被省略的联动字段。页面只发送与最近成功保存值有差异的字段，失败保留草稿。
- `numericFields` 指定数值比较字段（例如 `30` 和 `'30'` 等价）；`unorderedFields` 指定顺序不影响含义的标量选项数组。不要将有序列表加入 `unorderedFields`。
- `cleanFormValue` 仍接收完整草稿的副本；组件随后提取差异，再调用 `performSubmit`。保留原有后端校验、字段校验和必要的清理逻辑。`performSubmit(payload)` 可适配请求，返回 Promise 和已确认的字段值对象。
- 每次保存持有独立快照；响应只确认该次提交的字段，保存期间的新编辑不会被覆盖。同一字段继续编辑也保留。重置恢复最近成功保存的值。
- 页面的成功后副作用使用 `afterSave(response, changes, vm)` 或 `@submit-success`。它们在公共基线更新之后执行。不要沿用 Generic 的 `onSubmit`／`onPerformSuccess` 覆写保存链；`SettingsForm` 自己管理这条链以避免丢失草稿保护。
- 已有的 `onPerformError` 继续处理后端错误；默认会显示字段错误。成功使用本地化的更新成功提示；保存时不重新请求整表、不重建表单或跳转路由。
- 保存／重置由共享浮条统一提供。浮条只在有变更时可见，隐藏时保留占位；未保存时外部按钮与切页被拦截，仅浮条警示，当前字段和保存／重置仍可操作。
- 正常卸载及 `KeepAlive` 的失活会解除保护。若页面只通过 `v-show` 或类似方式隐藏，传入 `:active="当前页面可见"`，避免隐藏页面拦截其他操作。

`SettingsCard` 和 `SettingsSaveBar` 也可单独使用。Card 的 `title`／`description` 接收最终文本；SaveBar 接收 `dirty`／`pending`／`canSubmit`，发出 `save`／`reset`，暴露 `highlight()`／`clearFeedback()`。单独使用 SaveBar 时，由调用方管理草稿保护，并提供 `container: settings-form / inline-size` 的祖先及合适的滚动容器；完整页面优先使用 `SettingsForm`。

## 后续扩展

新页面出现不同控件或更复杂联动时，先补充该页面的配置或业务组件。涉及共同布局、反馈或保存交互的需求，调整本目录并回归所有已接入页面；不要再为每个页面复制一份卡片和保存条。

保留一个平面表单模型。`SettingsDataForm` 克隆原 `DataForm` 时保留 SFC 的 scope id，`SettingsFormRenderer` 显式继承原 renderer 的 `setup`；修改这两处时需验证字段注入、错误定位、reset 基线和 scoped 样式。
