# 系统设置组件

登录保护与 MFA、登录限制、密码安全、登录会话与锁屏、资产会话与水印页已接入 `SettingsForm`。后续配置页逐页接入，共用卡片、字段布局、保存条和草稿保存流程。不要复制已接入页面的样式，也不要改全局 `DataForm` 或普通创建／更新抽屉来实现设置页的视觉调整。

新风格按页面逐步启用，未改造页面保留原有样式及内容宽度，避免发布部分改造时提前改变其他页面。居中限宽不是系统设置的全局规则。

## 修改入口

| 要调整的内容 | 文件 |
| --- | --- |
| 页面内容居中限宽的开关及 1360px 上限 | `Page/index.vue`、`TabPage/index.vue` 的 `contentCentered` |
| 卡片标题、描述、分割线、内边距、圆角和内容间距 | `SettingsCard.vue` |
| 底部浮条、按钮、阴影、窄屏省略和临时警示动效 | `SettingsSaveBar.vue` |
| 字段 label／控件／描述排列、换行、开关标签点击范围 | `SettingsDataForm.vue` 的 scoped 样式 |
| 独立卡片列和响应式断点 | `SettingsFormRenderer.vue` |
| 变更提交、成功反馈和保存基线 | `SettingsForm.vue`、`SettingsDataForm.vue` |
| 开放式纵向单选列表 | `SettingsRadioGroup.vue` |
| 数字输入与单位区域的统一外框及悬停、聚焦、错误状态 | `SettingsNumberInput.vue` |
| 数字字段元数据、必填整数与范围校验 | `fields.js` 的 `createSettingsNumberField` |
| 普通文本输入、完整值悬停提示和软字数限制 | `SettingsInput.vue` |
| 带变量说明的多行文本、可复制变量表格 | `SettingsVariableInput.vue` |
| 文本字段的管理按钮、弹窗编辑与确认／取消草稿 | `SettingsTextEditor.vue` |
| 颜色选择与透明度、所属浮层的草稿保护和焦点处理 | `SettingsColorPicker.vue` |
| 名单管理、即时增删和单字段刷新 | `SettingsListEditor.vue` |
| 设置弹窗的统一圆角、轻阴影、标题、宽度、视口高度限制及固定头尾 | `SettingsDialog.vue` |
| 通用动态列表、选择、搜索、行操作和批量操作 | `SettingsList.vue` |
| 列表弹窗统一入口：标题、总数、提示、工具栏、表格与响应式外观 | `SettingsListDialog.vue` |
| 说明文案中的可点击数量与本地化插槽 | `SettingsCountLink.vue` |

这些修改会影响所有已接入的配置页；未接入的设置页、控制台、工作台、审计台和创建／更新抽屉不使用这些局部样式。

## 页面接入

完成页面改造后显式开启 `contentCentered`，默认值为 `false`：普通页面使用 `<Page content-centered>`；TabPage 可使用 `<TabPage content-centered>` 设置所有 Tab 的默认值，也可在 `submenu` 对应项配置 `{ name: 'Example', title: '...', contentCentered: true }` 逐个启用。单个 Tab 的配置优先于 TabPage 默认值，显式 `false` 可保留旧布局。当前安全设置的 5 个 Tab 分别开启此配置，后续新增 Tab 未配置时仍使用旧布局。

开启后只将最外层内容区域居中并限制到 1360px，窄屏沿用原有页面边距；标题、Tab 导航、嵌套页面和创建／更新抽屉不变。`SettingsForm` 负责卡片、字段及保存条，不会自行修改父页面宽度。不要通过系统设置路由前缀或全局样式自动开启。

列表型 Tab 使用铺满布局并保留正常页面边距，不开启居中限宽。角色列表中的系统角色、组织角色均沿用默认布局。一个页面同时包含表单和列表 Tab 时，按 `submenu` 分别配置；若页面默认开启居中，列表项显式设置 `contentCentered: false`。列表组件及创建／更新抽屉保持原样。

继续使用现有 `fields` 和 `fieldsMeta`，无需重写字段、校验或后端 OPTIONS 元数据。下面的字段名、i18n key 和接口分类仅为示例，接入时替换为页面实际配置，并为所有支持的语言提供译文。

```vue
<template>
  <SettingsForm v-bind="config" />
</template>

<script>
import { SettingsForm, SettingsInput, createSettingsNumberField } from '@/components/Settings'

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
          RETENTION_DAYS: createSettingsNumberField(
            { min: 1, max: 365, unit: this.$t('Days') },
            this.$t('SettingsForm.IntegerRange', { min: 1, max: 365 })
          ),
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

- `createSettingsNumberField({ min?, max?, unit?, width? }, message)` 同时生成 `SettingsNumberInput`、控件参数和必填整数范围校验，统一空值、小数及越界处理。已迁移的安全配置页均使用它；页面继续提供实际范围、翻译后的单位／错误文案，以及自己的 label 和 helpText，不把配置项名称写进共享层。
- `columnCount`：`1`（默认）或 `2`。每列独立堆叠，卡片不拉伸等高。容器宽度不超过 960px 时按左列后右列顺序单列排列。
- `fields` 顶层分组采用 `[标题 i18n key, 字段数组, 选项]`，标题 key 应唯一。`subgroup: true` 将分组渲染为卡片；`description` 为可选说明 i18n key；`column` 为 `0`（默认）或 `1`；`compact: true` 使用较紧凑的字段间距。
- 卡片标题下方为一句说明，末尾不加标点，再接分割线；不在公共组件里自动删除标点。
- 默认字段左 label、右控件，顶边对齐，描述占下一整行，使用 `word-break: normal` 和 `overflow-wrap: anywhere`，让中英文自然换行，避免全局 `keep-all` 导致中文提前断行。放不下时控件换到 label 下方并左对齐，描述随后显示。文本默认使用 `--settings-control-width`（230px）；`SettingsNumberInput` 保留原有数字输入默认宽度 144px（`--settings-number-control-width`，包含单位）。个别数字字段通过 `el.width` 参数指定尺寸，例如认证安全的 OTP 延迟有效窗口字段传入 `230` 与名称等宽，不改变其他数字字段的默认规格。`width` 接受像素数字或 CSS 长度字符串，最大宽度仍不超过可用空间；避免按具体字段名添加公共 CSS。
- 文本字段始终显示输入框，保留既有长度限制和页面底部统一保存流程，不引入文字展示态或编辑图标切换。
- `SettingsInput` 和 `SettingsNumberInput` 悬停时提供完整值的原生 title，密码类型不显示明文 title。`SettingsInput` 的 `maxlength` 是软限制：不截断输入或粘贴，框内显示当前数量/上限，超限只将当前数量标红。字段配置同时提供对应的 `rules` 校验，例如 `max: 16` 和本地化的 `SettingsForm.MaxLength` 消息，提交前拦截超限值；组件使用 Unicode 码点计数，与后端字符长度校验一致。校验错误框只显示 1px 红边，不叠加边框阴影。
- `attrs.class: 'settings-row--switch'`：开关标签左侧约 50% 区域可点击，其他标签不触发控件或聚焦。
- `attrs.class: 'settings-row--radio'` 配合 `SettingsRadioGroup`：纵向单选选项在 label 下方；每个 option 支持 `value`、已翻译的 `label`、可选已翻译的 `description`、`disabled`。整项可点击。
- `attrs.class: 'settings-row--wide'`：自定义复杂控件在 label 下方占独立整行。
- 列表字段继续使用元数据生成的 `TagInput`，可配合 `settings-row--wide` 在标签下方编辑。边框状态及长标签的窄屏适配由公共样式处理，输入内容仍在回车或失焦时加入本地草稿。
- 名单字段指定 `component: SettingsListEditor` 和 `type: settings-list-editor`，传入 `el.title`、`el.description`、`el.placeholder`（用作列名及输入占位）。页面显示管理按钮，弹窗复用 SettingsListDialog/SettingsList：顶部为批量移除、搜索、刷新，表头为复选框、值、操作，每行提供移除。description 使用客户端安全页同款 info alert，并统一圆角。没有底部取消／确认栏；这取代此前逐行输入框和末行加减按钮的方案。
- `SettingsListEditor` 第一数据行的复选框列留空，值列显示无边框的 Plus 图标＋快速添加，和表头及数据左缘对齐。整行 hover 浅灰并可点击进入输入，输入自身的文本选中和光标操作不触发重复进入。失焦或 Enter 校验并提交，成功后新条目排在第一条已保存数据；空白不提交，非法值或重复值在原输入框提示，失败保留输入，Escape 取消输入。`unique`/`itemKey` 对整份名单判重，包括等价 IPv6/CIDR，但不拒绝仅重叠的规则、不改写用户拼写。
- `SettingsDialog` 包装现有 `Dialog`，默认宽度 520px（可通过 `width` 覆盖），窄屏保留两侧边距。高度随内容增长，默认上限 640px（可通过 `maxHeight` 覆盖），同时不超过动态视口高度减去 32px；仅内容区滚动，标题与底部操作始终可见。`SettingsListEditor` 已使用它。新增设置弹窗沿用此组件，避免另设固定高度或叠加行列表滚动区；样式由专用 class 限定，不影响普通弹窗或创建／更新抽屉。
- 管理入口统一标记 `settings-manage-button`，由 `SettingsDataForm` 将圆角设为 `--list-corner-radius`（默认 4px），不改全局小按钮或弹窗按钮。
- `SettingsDialog` 内按钮统一使用 `--list-corner-radius`（默认 4px）圆角，包括取消、确认。内容区与底部使用同一个响应式左右边距变量；普通滚动弹窗的 body/footer 均保留相同 scrollbar-gutter，让确认按钮右边缘与 IP 行加号右边缘对齐。内部独立滚动的 contained 弹窗不叠加外层滚动条留白。
- 新名单弹窗复用已锁定用户／IP的排版：SettingsListDialog 标题 17px，SettingsList 数据 13px、表头及按钮 12px。SettingsDialog 内提示框统一圆角、12px 说明文字和 20px 行高，覆盖 Element Plus 较大的默认 alert title；后续弹窗直接沿用这些共用组件。
- `SettingsDataForm` 和 `SettingsDialog` 通过共享 `inputModality` 跟踪输入方式，包括传送到 body 的嵌套弹窗。鼠标或触屏操作后，范围内的按钮、链接和可点击文案不保留焦点外框；Escape 及搜索框等文本输入不切换为键盘导航。Tab 或文本区域外的键盘导航恢复原生 focus-visible 提示。保留实际焦点、正常边框和 hover，不调用 blur，不修改弹窗焦点恢复。后续设置页面及弹窗沿用通用组件即可继承此行为，不在业务按钮复制焦点补丁。
- 数量链接的下划线在 hover 前后保持相同细线，不额外叠加或加粗。
- 标题总数为全部已保存条目，不受搜索影响。搜索只筛选显示，`emptySearchText` 可传业务无匹配文案；单项／批量移除按稳定 ID 构造完整名单，保留被筛选隐藏的其他项。移除按钮 hover 使用主题淡红背景、红色文字及边框。`saveImmediately: true` 时每次新增／移除调用 context.saveFields，仅保存对应 field，成功才更新名单；失败保留原行及选择。默认非即时模式仍只发出 change，供其他消费者进入页面草稿。保存、刷新互斥，防止 blur 与紧随其后的点击生成相互覆盖的数组请求。
- 说明中的数量用 `SettingsCountLink`：传入 `messageKey`、数值 `count`、`actionLabel`、`disabled`，监听 `open`。通过 `I18nT` 的 count 插槽保持各语言词序，译文不再在 `{count}` 两侧加空格；组件提供左右各 1ch 点击留白及 3ch 最小宽度，多位数字自然增长。使用蓝色下划线原生 button，因此支持键盘且不会导航或提交表单。未知数量用普通占位符，0 仍可点击。
- 登录限制的用户/IP/白名单/黑名单通过 `helpTextFormatter` 渲染数量链接，`helpText: ''` 避免重复；`fieldsMeta.el.ref` 获取已有管理控件实例，链接调用与管理按钮相同的 `onOpenDialog` 或 `openEditor`，不创建额外弹窗或请求。链接权限和禁用态与管理按钮一致；锁定管理仍受未保存变更保护，白/黑名单编辑器沿用可编辑自身草稿及确认即时保存的行为。数量只在已确认解锁或保存后更新，弹窗未保存修改不计入摘要。
- `attrs.class: 'settings-row--action'`：查看弹窗、即时操作等非草稿编辑入口。存在未保存变更时，公共保护会在打开前拦截并提示底部保存条，避免打开独立弹窗后又拦住其关闭按钮。普通表单内编辑按钮不使用此标记。
- `fieldsMeta.FIELD.persist: false`：辅助操作字段不参与变更比较，也不进入设置 PATCH。查看类组件还应隔离表单模型与 input/change 监听，避免将弹窗开关、搜索或表格选择等事件写入配置。不要只在 `cleanFormValue` 删除辅助字段，否则仍可能产生无法保存清除的伪草稿；真实配置字段即使只读或禁用也不能自动排除。
- “已锁定的 IP”使用 `BlockedIPList` 的轻量搜索、复选行和单项／批量解锁操作，弹窗复用 `SettingsListDialog`。渲染全部筛选结果，在 640px 及动态视口高度上限约束下由弹窗内容区连续滚动；不使用分页、每页条数选择或条数记忆。“全选筛选结果”仅作用于当前筛选结果，搜索变化仍保留已选项；选择键使用原始 IP，刷新后清除已不存在项；状态与页面配置模型隔离。
- `dividers: ['FIELD_NAME']`：在指定字段前放置公共 `SettingsDivider`。普通字段间默认没有分割线；不要指定分组首字段，它的前置插槽用于卡片标题。
- `dividers` 也支持 `{ field: 'FIELD_NAME', title: 'TitleKey', description: 'OptionalHelpKey' }`，用公共 `SettingsDivider` 在同一卡片内显示分组标题及可选说明。title／description 为 i18n key；标题采用低于卡片标题的 h4 层级，和下一字段保持紧凑间距。字段隐藏时其分组标题也隐藏；普通字符串分割线保持原有样式。单独使用 `SettingsDivider` 时 title／description 接收最终文本。
- 显式设置 `fieldsMeta.FIELD.helpText: ''` 可隐藏后端字段说明，供自行展示说明的业务控件使用。其他字段继续使用原元数据。
- `fieldsMeta.FIELD.helpText` 也接受同步函数 `(fieldValue, formValues) => string`，用于显示随页面值变化的摘要，例如名单用途和配置项数；弹窗内尚未确认的编辑不影响摘要。登录限制的 IP 名单页面在确认保存成功后更新用途和数量摘要，具体填写格式保留在弹窗内。
- 可透传现有 `id:<字段>`（前）、`$id:<字段>`（后）、`section:<分组首字段>` 插槽。分组首字段的 `id:` 插槽覆盖整张卡片标题区，使用时自行保留必要标题语义；其他卡片继续使用默认标题区。

### 保存和副作用

- 列表弹窗统一使用 `SettingsListDialog`，独立列表可用 `SettingsList`。数据、列和操作均由调用方提供；完整 API 见下方“通用列表弹窗”。`pendingIds` 只影响目标行，搜索和其他行的选择保持稳定。异步请求、权限查询、分页汇总、成功提示及确认后增删由业务层负责；失败保留原行和选择。
- 锁定管理采用“常驻操作 · 紧凑表格”：`SettingsListDialog` 包装 `SettingsDialog`，统一 560px 宽度、8px 圆角、轻阴影和带总数的标题，保留 640px／视口高度上限。有数据时按内容自然增高，不再使用 480px 最小高度；滚动区域外固定保留 44px 底部留白，约一行高度。大量数据仅在名单内滚动，留白始终可见。实际空态以 260px 为最小高度，随操作栏、表头和列表内容区的居中文案自然增高，底部同样保留 44px，整体不超过视口可用高度。传入 `title`、`total`、`empty`，其中 `empty` 只在加载完成、无错误且名单为空时设置；总数为完整名单数量，不随搜索缩减，实际为空时隐藏总数。该组件固定 `bodyScroll: false` 且无底部按钮，由 `SettingsList` 内部视口连续滚动，整个 thead 作为独立层叠上下文吸顶并保持不透明，行复选框不可覆盖或命中表头全选；普通设置弹窗保持原有行为。实际记录为空时仍保留批量解锁、搜索、刷新、分割线和表头，列表内容区域居中显示“暂无已锁定用户／IP”；无可选项时禁用批量解锁和全选，刷新继续可用。此规则替代此前仅显示空态文字的方案。搜索未匹配显示对应无匹配提示，加载和失败分别显示状态，失败时可刷新重试。
- 顶部左侧常驻主题色“批量解锁”，没有选择时禁用，禁用态复用列表“创建”按钮在全局组织下的原生 primary disabled 样式，不单独覆盖为灰底；选中后按钮内显示数量；不另放选择摘要或清空选择 ×。右侧是约 190px 的搜索框和 28px 无边框刷新图标按钮；内容宽度不超过 420px 时固定两行，第一行批量操作，第二行搜索与刷新，搜索框撑满剩余宽度。全选放在表头第一列，与每行复选框垂直对齐。用户表格按“姓名 → 用户名 → 解锁”排列，IP 表格按“IP → 解锁”排列；用户名保留完整真实值，姓名为空时回退用户名。逐行解锁按钮在末列，单项解锁和勾选互不触发。顶部按钮与搜索框共用 28px 高度变量，按钮左右内边距 10px；刷新图标采用列表工具栏的透明背景、无边框样式，hover／active 显示浅灰底色；逐行解锁按钮缩为 26px 高、左右内边距 8px；均为 4px 圆角，粗指针设备保留 44px 触控高度。操作列表头水平居中。功能按钮下方、表格表头上方增加同表格宽度的分割线，包含原生滚动条预留宽度；工具栏也使用相同 gutter，让刷新按钮右侧与分割线及表格右端对齐。最后一行下方也有底线。表头和数据单元格上下内边距为 6px、左右 8px，普通单行更紧凑，长文本及移动端堆叠用户信息仍自然增高；行使用细分隔线和浅灰悬停／选中效果，窄屏姓名与用户名内部不加分割线。内容宽度不超过 420px 时，姓名和用户名在同一数据区上下排列，复选框及右侧操作与第一行文字对齐，长标识符可换行，避免横向滚动。搜索占位文字保持简短，完整范围保留在 title 和 aria-label。
- 登录限制的“已锁定的用户”放在用户锁定时长后，采用与已锁定 IP 相同的 `persist: false`、`settings-row--action` 和独立数量事件。`BlockedUsers` 通过 `oid=root` 查询现有用户的登录锁定（不包括仅 MFA 锁定或不存在的用户名），权限分别为 `users.view_user` 和 `users.change_user`；初始只取数量，打开弹窗后逐页取完整列表。解锁复用现有用户解锁 API，按其原有语义同时清除该用户的登录和 MFA 锁定；批量操作保留失败项，成功后就地更新数量，不进入设置 PATCH。

- 默认 `PATCH`，接口必须支持部分更新，并正确处理被省略的联动字段。页面只发送与最近成功保存值有差异的字段，失败保留草稿。
- `numericFields` 指定数值比较字段（例如 `30` 和 `'30'` 等价）；`unorderedFields` 指定顺序不影响含义的标量选项数组。不要将有序列表加入 `unorderedFields`。
- `cleanFormValue` 仍接收完整草稿的副本；组件随后提取差异，再调用 `performSubmit`。保留原有后端校验、字段校验和必要的清理逻辑。`performSubmit(payload)` 可适配请求，返回 Promise 和已确认的字段值对象。
- `saveFields(values)` 提供弹窗独立保存：只比较和提交传入字段；`cleanFormValue` 收到已保存配置加弹窗修改的完整副本，其他页面草稿不参与本次请求。它与底部保存共用 `persistChanges`、权限／并发状态、成功提示和基线更新，失败向调用方抛出以在弹窗显示，不能调用全页验证或把未成功的弹窗内容先写入页面草稿。通过 `SETTINGS_EDITOR_CONTEXT` 的 `saveFields`、`isSubmitting()`、`canSubmit()` 接入。
- 每次保存持有独立快照；响应只确认该次提交的字段，保存期间的新编辑不会被覆盖。同一字段继续编辑也保留。重置恢复最近成功保存的值。
- 页面的成功后副作用使用 `afterSave(response, changes, vm)` 或 `@submit-success`。它们在公共基线更新之后执行。不要沿用 Generic 的 `onSubmit`／`onPerformSuccess` 覆写保存链；`SettingsForm` 自己管理这条链以避免丢失草稿保护。
- 普通底部保存继续通过 `onPerformError` 处理后端错误，默认显示字段错误；弹窗独立保存则将错误交给编辑器展示并保留输入。成功使用本地化的更新成功提示；保存时不重新请求整表、不重建表单或跳转路由。
- 保存／重置由共享浮条统一提供。浮条只在有变更时可见，隐藏时保留占位；未保存时外部按钮与切页被拦截，仅浮条警示，当前字段和保存／重置仍可操作。
- 浮条根据实际吸附状态自动调整宽度：吸附在视口底部、悬浮于卡片上方时，左右各内缩 16px（窄容器各 8px）；回到卡片下方的正常文档流位置时，与卡片整体等宽，无需滚动的短页也等宽。通过正常流锚点与保存条的实际位置差判定，不以页面是否滚动到底部作为条件。仅宽度平滑过渡，高度和占位保持稳定，窄屏提示省略、两按钮始终同行；尊重减少动态效果偏好。共享组件监听滚动及内容／视口尺寸变化，并在停用或卸载时清理监听。
- 正常卸载及 `KeepAlive` 的失活会解除保护。若页面只通过 `v-show` 或类似方式隐藏，传入 `:active="当前页面可见"`，避免隐藏页面拦截其他操作。
- 弹窗型字段编辑器通过 context.js 的 SETTINGS_EDITOR_CONTEXT 注册所属弹窗判断函数，卸载时解除；只豁免当前表单拥有的编辑器。SettingsListEditor 已处理注册、失活关闭和模型事件隔离，其他字段有草稿时仍可操作名单且只提交该字段。独立查看／解锁继续遵守 settings-row--action。快速添加尚有内容或请求未完成时禁止遮罩／Escape 直接关闭；右上角关闭可放弃尚未提交的输入，请求进行中则所有关闭路径都阻止。

`SettingsCard` 和 `SettingsSaveBar` 也可单独使用。Card 的 `title`／`description` 接收最终文本；SaveBar 接收 `dirty`／`pending`／`canSubmit`，发出 `save`／`reset`，暴露 `highlight()`／`clearFeedback()`。单独使用 SaveBar 时，由调用方管理草稿保护，并提供 `container: settings-form / inline-size` 的祖先及合适的滚动容器；完整页面优先使用 `SettingsForm`。

### 会话安全接入

会话安全左侧为会话时长和会话协作卡片，右侧为一张水印设置卡片。水印总开关在上方，其下直接接内容字段，不加分割线；仅在内容与外观配置之间保留一条普通分割线，不显示二级标题。保留卡片总标题及说明。保留原有许可证控制，仅有有效许可证时显示自定义水印内容及外观；Web 和客户端登录策略仍由各自页面管理。

- `createSettingsNumberField` 支持省略 min 或 max，用于后端没有相应范围限制的整数字段；仍校验非空整数，页面传入 `SettingsForm.Integer` 文案。不要自行给水印尺寸或角度增加后端没有的限制。
- `SettingsTextEditor` 接受 value、disabled、已翻译 title／description 及可选 variables，显示通用“管理”按钮，通过 SettingsDialog 编辑文本。每次打开读取当前页面草稿，确认有修改时才发出 input，取消或关闭不写回；不直接调用保存接口。弹窗有修改时禁止遮罩和 Escape 关闭，仍可通过取消或 × 放弃。页面有其他草稿时编辑器及其内联变量列表仍可正常操作，保留页面统一校验、重置及保存流程。没有变量时隐藏查看变量入口。
- `SettingsVariableInput` 使用多行 `SettingsInput`，接受 value、disabled、label、variables（name／label／default）、已翻译 description 及 autosize（默认 2～5 行），发出 input。“查看变量／收起变量”放在内容输入框下面，与顶部说明分开，控制下方的只读 `SettingsList`，不再打开嵌套弹窗。列顺序为名称、示例值、变量，变量单元格整块区域（包括空白处）均可点击，复制完整的 `${变量名}` 占位符；保留原生按钮的键盘操作，避免重复触发。列表保留左右细边框，窄屏按相同顺序堆叠；通过 `maxVisibleRows: 4` 最多显示四条数据，超出后仅列表内部滚动。编辑弹窗最大高度 560px，且不超出可用视口，底部按钮固定。每次重新打开编辑器默认收起，展开、收起与复制不改变草稿。
- `SettingsColorPicker` 以 value/change 接入，支持 predefine 及透明度，确认颜色只更新草稿。使用实例独立的浮层 class 注册所属关系，避免未保存保护拦截浮层按钮；失活时关闭，卸载时解除注册。指针与键盘焦点沿用 inputModality，仅影响该组件。
- 多行文本框沿用 SettingsInput 的圆角及单层 1px 错误边框。水印变量内容和示例由页面提供，共享组件不包含水印配置名或 API。
- 水印开关的 Vuex 更新放在 afterSave 中，仅确认该开关保存成功后执行；保存其他字段不会将缺省响应当作关闭水印。

- `SettingsList.maxVisibleRows` 为可选的非负整数，默认 0 不限制行数。启用后按表头和前 N 条记录的实际高度计算滚动区上限，兼容多行内容、语言切换与窄屏堆叠，同时遵守原有视口高度上限；不分页、不隐藏数据。已有名单和弱密码列表默认行为不变。

## 后续扩展

新页面出现不同控件或更复杂联动时，先补充该页面的配置或业务组件。涉及共同布局、反馈或保存交互的需求，调整本目录并回归所有已接入页面；不要再为每个页面复制一份卡片和保存条。

保留一个平面表单模型。`SettingsDataForm` 克隆原 `DataForm` 时保留 SFC 的 scope id，`SettingsFormRenderer` 显式继承原 renderer 的 `setup`；修改这两处时需验证字段注入、错误定位、reset 基线和 scoped 样式。

- `refreshFields(names)` 通过 GET 设置接口只同步指定持久字段和保存／重置基线，返回已确认值字典；保留其他字段草稿及请求期间的新编辑，不重建表单或触发保存成功副作用。通过 SETTINGS_EDITOR_CONTEXT 透传，刷新与所有保存入口互斥，失败／缺失字段不修改原基线。
- SettingsList 可传 actionLabel、batchActionLabel、actionTone=danger；默认不展示行操作或批量操作，解锁等文案由业务提供；quickAdd/quickAddLabel 和 #quick-add 插槽启用首行添加入口，@add 通知进入输入。快速添加不参与全选或搜索结果；clearSearch() 只清搜索、不清选择。SettingsListDialog 的 showZeroTotal 可显示零总数，description 为可选纯文本说明。
- 新增成功后，SettingsListEditor 将条目放到首位，再调用 `SettingsList.highlightItem(id)`：仅该条目的主文案使用主题高亮色，保持 1 秒后用 600ms 渐渐恢复正常文字色。已有行、刷新和失败请求不触发高亮。连续新增按 ID 独立计时，删除条目、关闭或卸载时清理；尊重 reduced-motion 设置，不使文字本身消失。

- 所有 IP 主文本使用与已锁定用户“姓名”列完全相同的默认字体、常规字重和颜色，取消 IP 专用等宽字体；新增高亮结束后回到这一共用样式。
- SettingsListDialog 接收 visible/loading：初次读取完成后再显示弹窗，避免复选框从禁用闪成可用；已锁定用户／IP及黑白名单入口在等待时仅标记 aria-busy，不通过临时禁用或短暂插入 loading 图标改变入口外观；首次空态／错误态照常展开。已经打开后的刷新保留弹窗和列表 DOM，关闭后重置首开状态，失活时不允许延迟响应弹出窗口。
- 列表 viewport 最大高度 404px，窄屏为 min(404px, 38dvh + 84px)，比此前缩短方案增加约两行；短名单仍按内容自然收缩，底部始终保留原有 44px 空白。

- 将长期权限禁用和临时请求防重分开：`SettingsListEditor.isDisabled` 只表示权限；`pending` 继续负责请求串行化、阻止重复打开／读写。不要因一份名单请求而改变本入口及另一名单数量链接／管理按钮的禁用颜色或尺寸。`SettingsList.actionsPending` 只阻止新增、移除及刷新等冲突操作；单行请求只标记目标 pendingIds，其余复选框与快速添加保留原样，搜索、选择、滚动及 DOM 保持稳定，失败不清除行或选择。后续功能沿用这一规范。
- 快速添加的图标和文案使用 12px，低于普通数据行的 13px；Plus 图标加粗描边，文案保持常规字重。

- 快速添加：回车验证并保存成功后，将新项置顶，清空原输入框并保留输入框／焦点以便连续录入；失焦提交成功后才收起。空白回车不提交且保留输入，空白失焦收起；校验／保存失败保留草稿和错误。创建期间只读，不禁用输入框，避免产生额外 blur；回车请求中用户主动失焦时，完成该单次请求后收起，不重新抢焦点。


## 通用列表弹窗

后续设置页优先直接使用 **`SettingsListDialog`**，不用再手动拼弹窗和表格。它组合 `SettingsDialog`（基础弹窗）与 `SettingsList`（可独立使用的列表）。已锁定用户、已锁定 IP、白名单及黑名单都已接入。旧 `SettingsLockDialog` / `SettingsLockList` 只保留兼容转接，不维护自己的样式。

普通设置弹窗（例如弱密码导入、导出）使用 `SettingsDialog`，共用 8px 圆角、轻阴影、17px 标题和响应式头部。SettingsDialog 与 SettingsDataForm 复用 inputModality，鼠标激活后关闭弹窗（包括 Escape）不会留下按钮／链接焦点描边，Tab 和键盘导航仍显示焦点；不要再为单个入口调用 blur 或单独追踪输入方式。列表特有的总数、内部滚动、底部留白继续由 `SettingsListDialog` 管理，避免为业务弹窗复制整套外观。

### 数据与行为接口

| 配置 | 含义 |
| --- | --- |
| `v-model:visible`、`title` | 弹窗开关和已翻译标题 |
| `items` | 默认传完整的业务数据数组；远程分页时传当前页数据；共享层不修改数组、不请求接口 |
| `rowKey` | 唯一且稳定的字段名（默认 `id`）或 `(item) => key`；不要用行下标 |
| `columns` | `[{ key, label, width?, align?, muted?, mobileLabel? }]`；支持任意列，label 为已翻译文本 |
| `searchFields` | 要搜索的字段名数组；默认搜索可见列，仍可搜索不显示的字段 |
| `filterMethod(item, query)` | 可选的自定义本地筛选；query 已去两侧空白并转小写 |
| `rowLabel(item)`、`rowDisabled(item)` | 可选的无障碍名称和永久不可操作判断；后者默认读取 `item.disabled` |
| `total`、`showZeroTotal` | 总数默认 `items.length`，可显式提供；搜索不改变它，零默认不显示 |
| `selectable` | 默认 false；开启后显示全选和行复选框，跨搜索保留选择 |
| `reserveSelection` | 默认 false；显式开启后跨页保留已选 ID 和条目，缓存仅保存已选项目。表头全选／半选仍只针对当前页，批量操作及其数量包含全部跨页选择 |
| `selectionPending` | 默认 false；后台切页／搜索期间阻止全选、行选和行点击切换，同时保留复选框原有颜色、尺寸和 Tab 焦点；不替代权限禁用 |
| `selectionTone` | 默认 default；显式 danger 时表头全选、半选和行选中的复选框及未选中时的悬停边框为危险色，权限禁用样式保持不变；与行操作 actionTone 独立 |
| `showSearch`、`showRefresh` | 默认 true，可分别关闭 |
| `remoteSearch`、`searchDisabled` | 默认 false；远程模式只发出查询事件，不再对已加载项目做本地过滤；编辑草稿期间可单独禁用搜索 |
| `hasMore`、`loadingMore` | 默认 false；未开启 pagination 时，滚动接近底部或点击“加载更多”发出加载意图，追加期间保留现有项目 |
| `pagination` | 默认 false；显式开启才渲染标准分页页脚，不影响现有锁定用户/IP及黑白名单的连续滚动 |
| `currentPage`、`pageSize`、`pageSizes` | 受控页码、每页数量及可选数量，默认 1 / 100 / [20, 50, 100]；共享层不切分数据 |
| `paginationTotal` | 当前筛选条件下的匹配总数，默认 0；与标题使用的完整名单 total 独立 |
| `paginationDisabled` | 草稿等业务状态需要阻止切页时传 true；列表读取、操作请求期间自动阻止分页 |
| `actionLabel`、`batchActionLabel` | 默认空，不渲染对应按钮；批量操作还需要 selectable |
| `actionTone` | `default` 或 `danger`，控制行操作的悬停样式 |
| `disabled` | 永久权限／不可用状态，不要绑定整页请求状态 |
| `loading` | 读取列表；首开等待完成，已打开后的刷新保留原 DOM |
| `actionLoading` | 批量操作按钮的处理中状态 |
| `actionsPending` | 串行操作的逻辑锁，不让其他复选框或添加入口变灰 |
| `pendingIds` | 当前处理的行 ID，只有对应行显示处理中状态 |
| `error` | 当前请求错误文本，原列表仍保留，可刷新重试 |
| `quickAdd`、`quickAddLabel` | 可选的首行添加入口；复杂输入由 quick-add 插槽持有 |
| `messages` | 可选的 `{ search, searchPlaceholder, selectAll, empty, noMatch, selected(count) }`，均由页面翻译 |
| `width`、`maxHeight` | 默认 560px / 640px；仍受视口约束，内部滚动、底部留白保持一致 |

列的 `width` 接受像素数字或 CSS 长度，`align` 为 left/center/right。窄屏保留第一列，后续列在同一数据区向下排列；`muted: true` 使用次要信息颜色与字号，`mobileLabel: false` 可省略该列的移动端字段名（如用户名）。多列仍不应放入超多配置，复杂编辑继续使用合适的业务组件。

所有事件都只是意图，不直接写数据：

- `action({ ids, items, source })`：单项 source 为 row，批量为 batch；业务验证权限并发请求，成功后局部更新传入 items，失败保持原值
- `refresh`：由业务刷新已有数据，避免先清空数组或卸载列表
- `add`：进入添加流程；`selection-change({ ids, items })`：通知选择变化
- `search-change(query)`、`load-more`：可选的远程搜索和增量加载意图；防抖、接口调用、分页游标、竞态控制由业务层负责
- `page-change(page)`、`page-size-change(size)`：仅在开启分页后发出，业务查询目标页；请求过程中保留最近确认的页码、数据和选择，不通过临时禁用样式造成闪烁，并用 selectionPending 阻止勾选变化。搜索或每页数量变化以第一页为目标；仅在 GET 成功后原子更新受控参数和数据，失败时保留原页码、数据和选择以便重试。开启 reserveSelection 时切页及调整每页数量不得清空选择；查询条件变化由业务显式调用 clearSelection。分页参数更新后共享层将列表滚动位置回到顶部；页脚保留在滚动视口之外，控件使用与工具栏和表格相同的滚动条 gutter
- 通过 ref 调用 `clearSearch()`、`clearSelection()`、`removeSelection(ids)`、`highlightItem(id)`；clearSelection 清空全部已选 ID 及缓存，removeSelection 只移除已确认删除的 ID，保留其他页的选择，highlightItem 保持一秒文字高亮再渐隐

### 扩展插槽

| 插槽 | 参数／用途 |
| --- | --- |
| `notice` | 表格上方说明或 rounded info alert |
| `cell-字段名` | `{ item, value, column, id, highlighted }`，渲染状态、链接、标签等自定义单元格；高亮仍由共享 `highlightItem(id)` 计时 |
| `row-actions` | `{ item, id, disabled, pending, runAction }`，扩展单行按钮；runAction 走统一事件及防重 |
| `toolbar-actions` | `{ selectedIds, selectedItems, disabled, pending, runAction }`，替换左侧批量按钮 |
| `toolbar-extra` | `{ query, pending }`，在右侧工具栏的搜索框之前扩展 |
| `search-actions` | `{ query, disabled, pending, loading, actionLoading, actionsPending }`，在搜索框之后、最右侧刷新按钮之前添加操作；使用 settings-list__icon-button 复用无边框圆角图标样式 |
| `quick-add` | `{ disabled, add }`，提供输入和校验；输入状态由业务持有，避免请求中重建 |
| `empty` | `{ query, loading, filtered }`，自定义无数据／无匹配内容 |
| `body` | 兼容复杂自定义内容；覆盖整个默认列表，仅在不适合标准列表时使用 |

自定义操作必须处理 slot 给出的 disabled/pending；优先调用 runAction 保留防重。单元格中的链接、按钮和输入不会同时触发行选择。不要把 API、IP 规则或特定权限名写进共享组件。

### 接入示例

以下是调用位置示例，`entries`、`loading`、`pendingIds` 及两个请求方法由业务组件维护；标签需要使用页面已有或新增的翻译键。

```vue
<SettingsListDialog
  v-model:visible="visible"
  :title="$t('SettingsEntries')"
  :items="entries"
  row-key="uuid"
  :columns="[
    { key: 'name', label: $t('Name') },
    { key: 'source', label: $t('Source') },
    { key: 'status', label: $t('Status') }
  ]"
  :search-fields="['name', 'source']"
  selectable
  :disabled="!canEdit"
  :loading="loading"
  :actions-pending="saving"
  :pending-ids="pendingIds"
  :action-label="$t('Remove')"
  :batch-action-label="$t('SettingsForm.BatchRemove')"
  action-tone="danger"
  @refresh="reloadEntries"
  @action="handleAction"
>
  <template #cell-status="{ value }">
    <el-tag>{{ value }}</el-tag>
  </template>
</SettingsListDialog>
```

用 `import { SettingsListDialog } from '@/components/Settings'` 导入。只读列表不传 selectable 和操作文案即可；没有数据仍显示搜索、刷新和表头。共享层默认处理完整的本地数据，也允许调用方通过 `remoteSearch` 和增量加载事件提供服务端结果；不内置具体 API、分页协议、排序或虚拟列表。

密码安全的弱密码库使用远程搜索和显式分页，默认每页 100 项，避免将大型字典一次性读入和渲染。通过 reserveSelection 跨页保留选择，切页或每页数量变化时保留已确认页和选择，GET 成功后再一起更新页码和数据；失败保留原页和选择。表头全选／半选只作用于当前页，批量数量和操作包含全部跨页已选项；查询条件变化时可显式清空选择，确认删除后仅 removeSelection 删除成功的 ID。标题保留完整字典总数，分页使用筛选后的匹配总数。现有锁定用户、锁定 IP 和黑白名单不启用分页，保持原有连续滚动。业务组件负责请求序号、即时新增／修改／移除、仅按选中 ID 批量移除以及独立数量更新。进入快速添加前清除远程筛选并返回第一页，确保新增项置顶且分页偏移正确。行内编辑期间保护输入，失败保留草稿；操作不进入页面设置 PATCH。

导入／导出使用 `SettingsDialog`，保留 CSV／XLSX 接口、模板、权限和服务端导出限制。导入每个 HTTP 请求最多发送 5000 项，后端按 500 项分段写入 SQLite，同一请求仍为一个事务；带索引错误的 HTTP 400 表示整批均未提交，保留错误项并仅重新提交其中合规的子集，不能提前把这些项计为成功。导入显示进度，点击停止后完成当前批次再暂停，继续时只处理失败及尚未执行的项目，成功项不重复导入。

重复项按后端逐项响应的 `code: unique` 识别，不匹配本地化错误文案。文件内重复及字典已有项目单独计入“重复 N 项”，不计为导入成功或失败，不进入重试队列及失败报告。停止／继续及重试时累计重复数量，重新选择文件或重新打开导入弹窗时清零；其他校验及请求失败仍保留原因供重试和下载。全部处理完且无失败项时提示“导入完成”，包括全部为重复项的情况；存在待处理或失败项时不提示完成。失败文件修改密码后可直接重新导入，保留序号和原因列；render-to-json 仅返回密码列用于后续校验和保存。

完整 failedRows 保留为重试和 CSV／XLSX 报告数据，不在弹窗中展开长失败列表；结果摘要内的“导出失败项”链接直接下载，自动沿用上传文件的格式：CSV 上传生成 CSV 报告，XLSX 上传生成 XLSX 报告，识别扩展名时忽略大小写，不再弹窗选择格式。普通字典导出的格式和范围选择仍独立保留。点击后向 import-errors 发送全部失败项 `{ format, rows: [{ row, password, reason }] }`，下载对应扩展名的文件；row 为解析后条目的序号。CSV 延续现有 UTF-8 BOM 与公式／前导零文本的单引号保护，XLSX 使用文本类型保留原值。选择的导入文件名放在“选择文件”和模板链接这一行的下方，最多显示两行，title 提供完整名称。下载导入模版采用紧凑文字组“下载导入模版 (CSV / XLSX)”，格式链接与括号、分隔斜杠保持为一组，与左侧文案留小间距，整体左对齐，点击对应格式直接下载，不弹窗，格式独立于当前上传文件及普通字典导出选择。报告链接与模板链接统一使用 12px 的 `settings-dialog-link`，默认细下划线，hover 不出现背景框；失败项导出增加 `settings-dialog-link--danger` 使用红色，模板链接保持蓝色。

### 统一维护与回归

快速添加的默认 Plus 图标、文字、整行激活和键盘入口由 `SettingsList` 统一维护。调用方传入 `quickAddLabel`，仅在编辑状态下提供 `#quick-add` 插槽，不再复制默认入口。快速添加及行内编辑的输入容器使用 `settings-list__entry`，复用满行宽度、紧凑高度、圆角和单层错误边框；输入值、校验、Enter／blur 保存和请求防重仍由编辑器或业务组件负责。

外框、标题、总数、宽高、底部留白改 `SettingsListDialog.vue`；工具栏、动态列、行高、图标、选择及移动端排列改 `SettingsList.vue`；普通标量列表的连续录入、重复校验、即时单字段保存改 `SettingsListEditor.vue`。搜索框不带前置放大镜，刷新使用与通用列表相同的 `Widgets/Icon` refresh SVG。`search-actions` 中的导入、导出等图标放在搜索和刷新之间，最右侧始终是刷新；窄屏与搜索框一起换到第二行，搜索框自适应剩余宽度。分页页脚按需出现，在分页控件上、下各放一条分割线；两条线及分页控件均使用与表格单元格相同的内容宽度和滚动条 gutter，不贯穿弹窗内边距。分页上方分割线与最后一行之间保留间距，分页下方仍保留弹窗底部留白；窄屏将总数／每页数量和翻页按钮分组换行。通用请求错误置于 notice 提示之后、工具栏之前，位于表格滚动区域外，不插在表头上方。

修改共享层后检查四个现有弹窗，以及一个不含用户/IP语义的多列示例。保留：局部 pending、不闪动的入口与复选框、稳定行 ID、筛选保留选择、失败不丢草稿、Enter 连续添加／blur 收起、键盘焦点、首开门控和失活取消，以及窄屏无横向溢出。

- `SettingsListEditor.examples` 接受通用 `{ label, value }[]`，由页面提供已翻译分类和示例值。说明支持换行；默认仅显示说明和紧接说明末尾句号的行内“查看示例”（常驻细下划线），空间不足时自然换行，展开后显示分类示例列表，重新打开弹窗恢复折叠。窄屏示例上下排列，展开说明限定高度并可滚动，保留数据列表空间。IP 黑白名单由 AuthLimit 提供 IPv4/IPv6 地址、CIDR 网段、地址范围和 `*` 示例；简短说明使用不带手动换行的一段连续文案，同时告知每次添加一项、按回车保存后继续添加，窄屏按可用宽度自然换行。不要将 IP 语义写入通用编辑器。
