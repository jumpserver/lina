# 系统设置组件

登录保护与 MFA、登录限制、密码安全、登录会话与锁屏、资产会话与水印及邮箱页已接入 `SettingsForm`。后续配置页逐页接入，共用卡片、字段布局及保存策略：普通卡片自动保存，FormCard 按卡片确认保存，表单弹窗保留确认提交。不要复制已接入页面的样式，也不要改全局 `DataForm` 或普通创建／更新抽屉来实现设置页的视觉调整。

系统设置的纯表单页默认铺满白色圆角背景。标准表单列默认宽 760px，分区标题、字段与操作栏左对齐。表单和可见的右侧大纲一起在面板内居中。字段名称在控件上方，说明与错误信息在控件下方。普通文本框、密码框和多行输入框最大宽度为 580px，数字框与短选项保持紧凑。窄屏时内容随可用空间收缩。卡片、列表和混合布局使用各自的排版。

## 修改入口

| 要调整的内容 | 文件 |
| --- | --- |
| 设置页全宽内容区及普通配置表单的默认布局 | `settings/index.vue`、`SettingsForm.vue`、`context.js`；`Page`／`TabPage` 沿用页面内容区规则 |
| 卡片标题、描述、分割线、内边距、圆角和内容间距 | `SettingsCard.vue` |
| 分类筛选、搜索及紧凑卡片目录 | `SettingsCatalog.vue`、`SettingsCatalogSearch.vue`、`SettingsCatalogCard.vue` |
| 纯表单配置页的全宽圆角白底、内部表单对齐／限宽、标题字号和默认输入宽度 | `SettingsFormPanel.vue` |
| 手动表单卡片、固定三行字段及常驻卡片级提交／取消 | `SettingsFormCard.vue`、`SettingsDataForm.vue`、`saveStrategy.js` |
| 同一 FormCard 内的说明侧栏、字段分区与响应式排列 | `SettingsFormSection.vue`、`SettingsFormRenderer.vue` 的 `formSections` |
| 显式保留的旧版底部浮条及其按钮、阴影、窄屏和警示动效 | `SettingsSaveBar.vue` |
| 字段 label／控件／描述排列、换行、开关标签点击范围 | `SettingsDataForm.vue` 的 scoped 样式 |
| 表单和卡片的字段名称字体、字号、字重与颜色 | `controlStyles.scss` 文件开头统一维护。`SettingsForm` 自动应用，手写字段名称使用 `settings-field-label`，设置页内的旧版表单使用 `settings-field-labels`。认证集成和通知模板的 `SettingsCatalogCard` 通过 `field-label-title` 复用字段名称的字体、字号和颜色，标题统一使用半粗体 |
| 已改版配置按钮背景反馈、普通输入框悬停不变及作用域 | `controlStyles.scss` |
| 独立卡片列和响应式断点 | `SettingsFormRenderer.vue` |
| 自动提交、按卡片保存／取消、失败重试与保存基线 | `saveStrategy.js`、`SettingsForm.vue`、`SettingsDataForm.vue` |
| FormCard 字段 label 后的未保存圆点及悬停／键盘说明 | `SettingsFieldDirtyIndicator.vue`、`SettingsDataForm.vue` 的 `dirtyFieldNames` |
| 同一卡片内的可折叠字段分区 | `SettingsDisclosure.vue`、`SettingsFormRenderer.vue` |
| 设置页展开入口的右／下方向图标 | `SettingsExpandIcon.vue` |
| 开放式纵向单选列表 | `SettingsRadioGroup.vue` |
| 带整体说明和逐项说明的纵向多选列表 | `SettingsCheckboxGroup.vue` |
| 数字输入、右侧独立单位文案及输入框的悬停、聚焦、错误状态 | `SettingsNumberInput.vue` |
| 数字字段元数据、必填整数与范围校验 | `fields.js` 的 `createSettingsNumberField` |
| 普通文本输入、低强调灰底、完整值悬停提示和软字数限制 | `SettingsInput.vue` |
| 常驻密码输入、FormCard 草稿及独立清除 | `SettingsPasswordInput.vue` |
| 密码字段和个人安全卡片共用的清除按钮。确认及身份验证由调用方处理 | `SettingsPasswordClearButton.vue` |
| 可复用的状态图标与悬停／无障碍说明 | `SettingsStatusIcon.vue` |
| 下拉选项与页面草稿保护的浮层归属 | `SettingsSelect.vue` |
| 可粘贴或从文件读取的多行文本 | `SettingsFileInput.vue` |
| 互斥上传／粘贴证书、异步预览及保存后的只读摘要 | `SettingsCertificateInput.vue`、`SettingsCertificateSummary.vue` |
| 独立保存的配置表单弹窗 | `SettingsFormDialog.vue` |
| 带变量说明的多行文本、可复制变量表格 | `SettingsVariableInput.vue` |
| 文本字段的管理按钮、弹窗编辑与确认／取消草稿 | `SettingsTextEditor.vue` |
| 颜色选择与透明度、所属浮层的草稿保护和焦点处理 | `SettingsColorPicker.vue` |
| 名单管理、即时增删和单字段刷新 | `SettingsListEditor.vue` |
| 设置弹窗的轻阴影、标题、宽度、视口高度限制及固定头尾 | `SettingsDialog.vue` |
| 设置页右侧抽屉、响应式宽度、共享按钮与焦点行为 | `SettingsDrawer.vue` |
| 抽屉内操作栏：内容末尾的按钮与未提交高亮／抖动 | `SettingsDrawerActions.vue` |
| 公告与通知模板共用的正文编辑器、视图切换和可调高度预览 | `SettingsBodyEditor.vue`、`SettingsEditorViewMode.vue`、`SettingsResizablePreview.vue` |
| 通知模板 HTML／Markdown 编辑、模式切换、预览与变量说明 | `views/settings/Msg/MsgTemplate/TemplateEditorDrawer.vue`、`TemplateBodyEditor.vue`、`TemplatePreview.vue`、`TemplateVariables.vue` |
| 通用动态列表、选择、搜索、行操作和批量操作 | `SettingsList.vue` |
| 列表弹窗统一入口：标题、底部总数、提示、工具栏、表格与响应式外观 | `SettingsListDialog.vue` |
| 说明文案中的可点击数量与本地化插槽 | `SettingsCountLink.vue` |
| 说明中的占位符／操作名行内强调 | `SettingsDescription.vue` |
| 长字段／卡片说明的摘要、展开与收起 | `SettingsFieldHelp.vue`、`fieldHelp.js`、字段的 `help-text` 插槽及 `SettingsCard.vue` |

系统设置根组件提供 `SETTINGS_FORM_LAYOUT_DEFAULT`，默认值为 `standard`。普通 `SettingsForm` 自动使用 `SettingsFormPanel`，已有外层 Panel 时直接复用。Panel 集中配置白底、内容宽度和对齐方式。布局不影响保存策略、接口、权限、校验、草稿或插槽。个人设置默认使用 `custom`，创建和更新抽屉保留原有布局。

有专门布局的页面显式使用 `<SettingsForm layout="custom">`，或在整个页面提供 `SETTINGS_FORM_LAYOUT_DEFAULT: 'custom'`。Agent/MCP、虚拟应用、认证基本设置与安全设置、界面设置、工单、作业中心、组件基本设置、Web 终端、定期清理和系统工具使用独立卡片布局。系统工具页先显示网络工具，再显示基本设置。宽屏并排，窄屏依次堆叠，工作台只显示网络工具。SSH CA 保留左侧表单和右侧卡片的专用布局。账号存储、AI 助手配置、AD/LDAP／LDAP HA 及认证服务表单、系统基本设置和通知设置中的邮件／短信／公告使用 standard。通知模板目录、消息订阅列表与模板编辑抽屉保留各自展示，SettingsFormDialog 仍使用 custom。新增普通系统配置页直接使用 SettingsForm 即可；只有新增明确的专门设计时才声明 custom。

## 系统设置全局搜索

顶部搜索由 `src/layout/components/NavHeader/Search.vue` 管理。顶栏入口沿用组织切换框的底色和悬停效果。Ctrl/⌘ + K 打开或收起搜索。Ctrl/⌘ + / 优先打开前台列表的「更多搜索」，没有可见列表搜索框时打开优先展示系统设置的搜索弹窗。

弹窗采用 12px 圆角，水平居中，整体高度不超过 480px。按弹窗展开到最大高度时的居中位置固定搜索栏，结果区向下展开、从底部收起。iPad 上宽度为 652px。软键盘弹出或窗口尺寸变化时，按新的可见区域调整高度上限和搜索栏位置。所有视图共用无边框、无固定前缀的输入框，左侧显示放大镜，打开后自动聚焦。空框时在搜索区分隔线下方用小号灰字提示「Tip: 输入 / 搜索资源　输入 ? 查看帮助和提示」。两条提示可分别点击，符号使用小键帽样式，触屏上也可见。尚未选择时，按 ↓ 选中首项，按 ↑ 直接滚动到最后一个可选项并选中，包含未展开的页面。选中后按 ↑↓ 在可选结果间循环移动。首项按 ↑ 跳到末项，末项按 ↓ 回到首项。按 Enter 打开选中项。输入页面名称开头时，光标后的灰色补全提示跟随鼠标悬停或键盘选中的页面。按 Tab 或 → 补全，焦点保留在输入框。补全保留原有前缀和空格，如 `#用` 可以补全为 `#用户组`。移动光标、选中文字和使用输入法组词时保留原生行为。

有输入时，搜索框右侧显示与列表搜索相同的实心圆形叉号。悬停时提示「清除」和当前平台快捷键（Mac 和 iPad 为 ⌘ + ⌫，其它平台为 Ctrl + Backspace），快捷键不常驻。点击图标或使用快捷键清空输入后，焦点留在输入框。Esc 直接关闭弹窗。桌面端在输入框末尾显示 Esc，底部提示键盘操作。窄屏和触屏保留键盘操作，隐藏弹窗内的快捷键提示。iPad 顶栏搜索入口在空间允许时显示 ⌘ K。

浏览器按用户和组织保存最多 10 个最近访问的目标，再次访问会移到首位。默认「最近访问」合并页面与通过搜索成功打开的具体资源，按最后一次访问时间倒序去重。资源仅保存类型和 ID，打开弹窗时重新校验权限并获取最新名称和摘要，失效或无权访问的资源不显示。最近访问满 8 项后隐藏常用菜单，否则补充至最多 16 项。常用菜单和菜单搜索结果的分栏标题在简体中文中为「菜单页面」，繁体中文为「選單頁面」，英文为 Pages，其他语言沿用 Pages 的本地化译名。首次登录仅有当前页面时，在「菜单页面」下优先显示用户列表、资产列表等常用菜单。「最近访问」和「菜单页面」中的页面均分两行显示，首行是页面名称，第二行是从工作台、控制台等所属视图开始的导航路径。系统设置视图的最近访问和常用菜单仅展示有权限的设置页面和设置项。清除最近访问只影响当前范围。仅结果区上下滚动。

单独输入 `?` 或 `？` 打开搜索技巧。点击或用方向键和 Enter 选择范围或示例。下列符号只在开头生效，支持全角和半角，符号与关键词之间的空格可省略。删除符号后恢复默认搜索。

| 输入示例 | 效果 |
| --- | --- |
| `终端` | 直接搜索可见页面、所有有权查看的资源、系统设置和快捷命令。 |
| `8ed749e1d35b4f5d9d409f7b08944115` | 按 UUID 精确查找所有可查资源，等同于 `8ed749e1-d35b-4f5d-9d40-9f7b08944115`。 |
| `#用户` 或 `# 用户` | 仅查可访问的菜单页面和页签。与资源类型同名时也不会查询资源。 |
| `/` | 列出可访问的资源类型及最近访问的资源。可点击或用方向键选中类型后按 Enter 或 Tab。 |
| `/dom`、`/domain` 或 `/zone` | 按资源类型名称、模型标识或别名筛选「网域」，忽略大小写。输入部分名称时，类型候选下方仍显示跨资源的关键词搜索结果。 |
| `/ admin` | 查询全部有权限的资源，接口收到的关键词为 `admin`。 |
| `/ 用户 admin` | 只搜索用户。类型可用本地化名称、模型名或别名，无关键词时按退格键回到类型列表。 |
| `/ 用户 用户名:admin` | 查找用户名包含 admin 的用户。只有 `/` 可以指定资源类型。 |
| `/ 资产 名称:订单 AND 备注:夜间` | 在本人获授权的资产中查找原名或自定义名称包含「订单」、个人备注包含「夜间」的资产。 |
| `/ 资产 平台=Linux AND name:研发` | 查找平台名称为 Linux、名称包含「研发」的资产。属性可用界面名称或 API 字段名。 |
| `/ 用户 ID=<UUID>` | 用完整 UUID 精确查询用户。 |
| `/ 账号模板 用户名:deploy AND 备注:研发` | 查找用户名和备注都匹配的账号模板。 |
| `@ LDAP` | 只查询系统设置。 |
| `> 主题模式` | 筛选界面命令，可切换主题、导航布局或侧栏展开状态。仅输入 `>` 时需要先选中命令再按 Enter。 |
| `> 视图`、`> 工作台` | 展示其他可切换的视图。工作台、控制台、审计台和 PAM 等沿用左侧视图菜单的权限及跳转流程。 |
| `> 组织`、`> 组织: 杭州` | 企业版许可有效、当前页面允许切换且有其他可用组织时，可以按名称筛选并切换组织。按退格可从空的组织筛选返回命令列表。 |
| `> 终端`、`> 文件` | 打开 Web 终端或工作台文件管理器，分别沿用顶栏权限和工作台可见菜单。 |
| `> 复制` | 复制当前组织 ID，第二行显示组织名。仅在已启用组织入口且当前组织在可用列表中时提供，排除系统和全局组织。 |
| `> 下载`、`> 文档` | 在新标签页打开下载中心或有效的帮助文档地址。 |

命令由 `src/layout/components/NavHeader/searchCommands.js` 根据当前权限、组织和界面状态生成。用本地化标题、副标题和英文别名匹配。命令不向资产发送指令，命令本身不写入最近访问。切换组织和视图时，在弹窗关闭后重新核对目标，分别复用顶栏的 `orgUtil.changeOrg` 和左侧的 `switchView`。仅有可切换视图或组织的用户也能使用搜索入口，不会因此获得资源或设置查询权限。

无前缀搜索按「菜单页面」、资源类型、系统设置、命令的顺序分组。可直接输入「切换组织」「工作台」或「深色模式」。`>` 只查命令。系统设置视图或精确匹配配置变量时，系统设置分组优先显示，其余结果保留。仅当某个资源分组的匹配总数超过该组已展示的条数时，才在分组标题右侧显示蓝色「更多 (匹配总数)」和新窗口图标。悬停时只有文字和数量加下划线，图标保持原样。页面结果每批 5 条，按 ↓ 越过当前批次末尾时再显示 5 条并选中下一项。向下滚动或触屏滑动时可浏览全部页面。系统设置和命令直接显示全部匹配项。指定资源类型时最多显示 10 条，未指定时每种资源最多显示 5 条。搜索时左侧图标与首行标题水平对齐，第二行显示路径或摘要。双行结果高 54px，上下内边距各 8px，单行结果最小高度为 44px。名称、路径和摘要中的匹配词仅将文字颜色改为主题色，不改变字重、背景或下划线。属性搜索按实际查询值高亮。「最近访问」右侧常显灰色垃圾桶图标，悬停时图标变红并提示「清除最近访问」，背景保持透明。方向键选中与鼠标悬停共用中性灰底，文字颜色保持不变，左侧不显示指示条。仅当前行右侧显示向右箭头，图标颜色不变。

从 `/` 的资源类型列表选择一项后，自动在类型名后补一个空格并展开属性，保留输入焦点，可直接输入关键词。选定资源类型后，在输入框已有文字后用浅灰色提示直接输入关键词可匹配的属性。只列出支持包含匹配的字段，省略 ID、平台等精确匹配字段，开始输入后隐藏。手动输入完整类型名后，按空格展开属性。文本属性用 `:` 模糊匹配，ID 和资产平台用 `=` 精确匹配。多个条件只用 `AND` 连接，输入一个条件后按空格选下一个属性，自动补入 `AND`。输入框沿用通用列表搜索的语法配色。IPv6、带端口的主机名和 URL 可以直接作为关键词，例如 `/ 资产 2001:db8::1`。要查带有逻辑词或逗号的名称，用英文双引号括起值，如 `名称:"研发 OR 测试"`。

属性查询须指定单一 `model`，每个条件使用一个 `filter` 参数，最多 8 个。例如 `GET /api/v1/search/?model=Asset&filter=platform=Linux&filter=name:研发`。可同时传入关键词 `q`，只返回满足全部条件且有权访问的资源。

Core 在 `apps/jumpserver/search.py` 的 `SEARCH_RESOURCES` 中声明资源模型、可查询字段和摘要顺序，支持用户、用户组、资产、账号、资产授权、网域、账号模板、命令过滤和命令组。权限接口 `GET /api/v1/users/profile/permissions/` 的 `search_resources` 按模型名给出有权访问的字段和操作符。Lina 在 `src/layout/components/NavHeader/resourceSearch.js` 匹配可用的 `模型名Detail` 路由，在 `src/components/Table/globalSearch.js` 中定义名称、图标、列表路由、页签及对应的 API 路径。旧版 Core 未提供该字段时，回退到原有五类资源。空对象表示没有可查询的类型。

当整个关键词 `q` 是标准 UUID 或 32 位十六进制字符串时，Core 直接按主键查询，忽略字母大小写，跳过文本匹配与相关度排序。无前缀或 `/` 搜索所有可查类型，指定类型后只查该类型，可继续叠加 `AND` 属性条件。组织与权限校验沿用对应资源的查询规则。

资源结果首行显示名称，第二行显示 Core 的 `content`。按 UUID 或 `ID=` 查询时，摘要前显示接口 `id` 返回的标准 UUID。「最近访问」在摘要前补上类型名。资产显示地址和平台，用户显示用户名与有权查看的角色，用户组显示人数和备注，账号显示用户名和所属资产信息。网域优先显示网段，账号模板显示用户名和密文类型，命令过滤显示动作、优先级和启用状态，命令组显示匹配类型，资产授权显示启用状态。备注放最后。摘要省略空值和重复信息，最长 120 个字符，查询时不读取凭据或命令正文。

工作台「连接资产」与资产管理共用 `Asset`。在有工作台和连接资产权限的组织中，`WorkbenchAssetSearch` 用当前用户的实时授权和 `MyAsset` 匹配个人字段。名称条件同时匹配原名和自定义名称，备注条件只查本人填写的备注。有别名时首行显示别名，摘要在地址和平台后补充原名、个人备注。个人字段和授权状态按本次预览批量查询。仅有工作台权限时，只能查本人获授权的资产，点击结果行按 ID 定位到「连接资产」，「更多」同样进入工作台。具有资产管理权限的用户仍可进入资产详情和管理列表。

当 Core 返回 `can_connect` 时，搜索结果与最近访问在资产行右侧显示独立的 `action-connect` 按钮，与向右箭头水平对齐，沿用搜索图标的尺寸和次要文字色。点击图标发起连接并收起弹窗，点击行或按 Enter 沿用原来的导航。连接行为统一维护在 `src/components/Apps/GrantedAssets/useAssetConnection.js`，列表和搜索共用部署路径、组织参数及 Luna 打开偏好。只有当前组织内本人获授权且启用的资产才显示连接入口，实际连接仍由 Luna 校验权限。

接入同类资源时，在 Core 复用按组织过滤的默认查询集，或用 `scope` 传入专用列表查询集。用 `text`、`exact` 定义查询字段，用 `summary` 指定展示顺序，`formats` 负责格式化，`batch` 在截取结果后批量读取有权限查看的关联信息。先确认组织范围、查看权限和 UUID 详情路由，再在 Lina 配置名称和图标。搜索和最近访问共用同一份定义。

资源查询使用 `GET /api/v1/search/?q=admin&with_counts=1`，接口返回 `results` 和按模型名索引的 `counts`。旧接口只返回数组时不展示总数。最近资源使用 `GET /api/v1/search/?recent=Asset:<uuid>&recent=User:<uuid>` 复核权限并读取最新信息。两种请求都支持 `model` 参数，例如 `model=User`。关键词搜索时，后端在权限过滤和排序后按类型限制返回数量。前端同样按资源类型限制显示数量，保留原有排序。从系统设置视图查询资源时沿用返回目标组织的权限。

点击「更多」在新窗口打开对应组织的资源列表，首个请求只应用带来的搜索条件，暂时隐藏原钉住条件和列表默认条件。未钉住新条件时，清空临时筛选先恢复原钉住条件，没有图钉时恢复列表默认条件。主动钉住新条件后覆盖原图钉。列表的 `usePageSearch` 按路由、页签和 API 路径接收 `_globalSearch`，应用成功后清掉这个临时参数。`TableAction` 将该组条件保存为 `globalSearch`，用 `global_search` 参数传给对应的管理列表或本人授权资产列表。Core 复用全局搜索的字段和匹配规则，其他列表筛选可在此基础上继续叠加。

`src/views/settings/search/useSettingsSearch.js` 在需要展示最近设置项或输入相关关键词时加载设置索引，同一弹窗内复用。读取和跳转前复核都通过 `GET /api/v1/settings/setting/search/` 获取当前用户可访问的定义，仅该请求指定系统组织。跨视图查询使用已授权的系统设置路由，实际跳转后才切换组织。输入和排序由 `match.js` 在本地处理。索引只用变量名、翻译后的标签、说明、别名和路径，不读取表单值、草稿、密钥状态或模板正文。

- 新增页面级页签时，页面、左侧菜单和顶部页签共用同一份定义，在 `src/layout/components/NavLeft/menuTabs.js` 注册对应路由，并在搜索索引的 `pageTabs` 中对齐页签名、权限及后端分类。「认证设置」和「组件设置」下的首项均显示「基本设置」，路由值为 `Basic`。首个可见子项与父菜单同名时，侧栏和顶部标题复用父菜单的图标。平台分类在导航和标题中使用单色线框图标，正文与下拉选项保留彩色图标。管理列表只索引入口。
- 侧栏导航按列表路由的 `meta.sidebarTabs` 配置页签位置。默认 `nested` 生成子菜单，`top` 保留页面上的页签（如命令过滤、账号列表），`flat` 用页签替代父菜单并提升一级。顶部布局始终将页签显示在页面上。「角色列表」「AI 助手」「远程应用」「虚拟应用」「系统任务」「任务监控」「认证设置」在侧栏布局下也使用 `top`。全局搜索和最近访问的路径随布局变化，平铺时省略父菜单名称。
- 「虚拟应用」独立于「功能设置」和「远程应用」，位于「远程应用」下方。开关位于 `/settings/virtual-apps?tab=Basic`，需要 `settings.change_virtualapp`。开关成功保存后同步 `VIRTUAL_APP_ENABLED`，页面、菜单和设置搜索共用 `virtualAppTabs`。启用时按 `terminal.view_virtualapp`、`terminal.view_appprovider` 分别开放两个列表。只有查看权限时默认进入首个有权访问的列表。保留原有页签链接、详情和发布链接的兼容跳转。
- 搜索定位到页面或页签时，有横排页签就聚焦选中的页签或「更多」按钮，否则聚焦当前页面标题。切换布局保留当前表单和草稿，切换实际页面时仍由路由守卫处理未保存的修改。
- 在 `definitions.js` 按页面顺序列出分区和对应的表单字段。字段默认沿用后端 label 和 help_text，界面覆盖的翻译和别名可补充到字段定义中。只有界面独有的控件或合并多个变量的控件使用 `local()`，仍受页面和分类权限限制。
- `SettingsForm` 自动提供 `data-setting-field`。由弹窗管理的配置在管理按钮上添加该属性，把内部变量作为别名。目录通过 `itemKey` 定位，`unfilteredGroups` 传入经过授权、尚未按本地搜索词或分类筛选的分组。搜索只展开、滚动和高亮，保留现有保存与草稿保护逻辑。全局搜索、设置搜索和表单右侧导航共用 `highlightSetting`。用 `data-settings-highlight` 标记目标文字，文字及其下划线立即显示主题色，无背景和边框。等待 0.5 秒后，柔光以 140px/s 自左向右扫过文字一次。时长按可见文字宽度计算，70px 对应 0.5 秒。下划线保持稳定，仅作用于文字。全局搜索跳转时，页面、页签、资源详情和设置卡片标题的前置图标同步高亮，随文字扫光闪亮一次，和文字一起恢复。多级页面标题的父级菜单、分隔符和当前标题共用一次从左到右的扫光，分隔符不加下划线。头像、品牌图片、必填星号、徽标、下拉箭头和帮助按钮保持原样。开启减少动态效果或强制颜色时跳过扫光。按 Esc、点击其他位置、切换目标或离开页面时清除。键盘跳转会聚焦目标，鼠标跳转保留原有焦点行为。

## 可折叠的分栏标题

表单、卡片目录和消息订阅共用 `SettingsSectionToggle`。将标题与内容放在同一个分栏容器内，给标题行设置 `settings-section-heading`，通过 `expanded` 和 `toggle` 管理展开状态。用 `aria-controls` 关联内容区，带主题色竖线的标题传入 `marked`。

整行都可以点击。滚动时标题停在页面内容区顶部，直到当前分栏离开可视区域。收起吸顶的分栏后，按钮仍保留在视野内。分栏与页面滚动容器之间应避免额外的滚动层，仅需裁剪时可使用 `overflow: clip`。

## 紧凑卡片目录

`SettingsCatalog` 用于配置入口目录，`SettingsCatalogCard` 用于条目标题、用途说明及管理入口。分类标题独占一行，前置与消息订阅一致的主题色竖线。下方卡片与竖线左对齐，行间距 20px，列间距 16px。列数根据可用宽度自动计算，不再限制最多四列：内容宽度至少 1112px 时按每张 360px 排列，较窄时按 330px 最小宽度减少列数，单张宽度默认上限为 360px；只有极窄单列才允许小于 330px，避免横向滚动。卡片最小高度 140px，描述完整显示，必要时自然增高。`equalHeight` 默认关闭；通知模板页开启后，同目录所有卡片统一高度，不影响普通配置卡片的自然高度。

通知模版页使用透明、无额外水平内距的满宽 Panel，分类标题和首卡与顶部提示左缘对齐。Panel 顶部额外增加 12px，与 TabPage 原有间隔一起拉开提示和工具栏。工具栏及其下方实线铺满页面内容宽度：邮件通用设置左对齐，搜索框右对齐；卡片网格仍按实际列数保持自身宽度。按钮默认白底、400 常规字重，保留通用悬停／按下反馈。窄屏自然换行，按钮在前、搜索在后，搜索输入和卡片实例保持稳定。共享层默认工具栏宽度仍与卡片区域一致，页面通过 `toolbarFullWidth` 显式开启贯穿；`actionsPosition` 控制操作与搜索的左右顺序。

| `SettingsCatalog` 配置 | 含义 |
| --- | --- |
| `title`、`total` | 已翻译的目录标题及总数；`total` 可为数字或已格式化文本，默认 null 时隐藏 |
| `categories` | `[{ id, label, count? }]`；稳定 id 为字符串或数字，label 已翻译，“全部”由页面显式提供 |
| `grouped`、`groups` | 默认不分组；开启后传 `[{ id, label, count?, items }]`，按照数组顺序展示分类与卡片，空组自动隐藏；默认展开，标题可独立折叠 |
| `hideGroupHeadings` | 将各组匹配项合并到同一网格，隐藏分类标题。重新显示标题时保留原有折叠状态。 |
| `itemKey` | 分组条目的稳定唯一键字段名或 `(item) => key`，默认 `id`，不要传行下标 |
| `category`、`query` | 受控选中分类和搜索文本，通过 `v-model:category`、`v-model:query` 接入 |
| `searchable`、`searchPlaceholder`、`searchFields` | 默认开启搜索，无前置放大镜。空框显示「搜索」。聚焦时优先显示 `searchFields` 中前两个已翻译的字段名称，超过两个追加 `...`。未提供时使用 `searchPlaceholder`，该文案也作为可访问名称。关闭搜索且分类为空时隐藏工具条。 |
| `actionsPosition` | 默认 `end`：搜索在前、操作在后；`start`：操作在左、搜索在右，窄屏和键盘顺序与 DOM 顺序一致 |
| `cardMaxWidth` | 单张卡片的最大宽度，默认 360px。组件监控传入 400，让卡片利用每行的剩余宽度，列数计算规则不变 |
| `searchWidth` | 默认 320，可传数字像素或 CSS 长度，始终受容器宽度限制。通知模板和认证集成均使用 280 |
| `showSearchIcon`、`searchShortcut` | 默认关闭；分别启用放大镜和 `/` 聚焦快捷键，避免拦截文本输入、输入法、组合键与可见弹窗 |
| `collapsibleSearch` | 目录宽度不足 560px 时显示放大镜。点击或按 `/`（已启用快捷键时）向左展开搜索框，占用当前工具栏整行并暂时隐藏筛选。失焦或按 Esc 收起，保留查询和筛选状态。 |
| `showShortcutHint` | 配合 `searchShortcut` 使用，搜索框为空且未聚焦时显示 `/` 快捷键提示 |
| `toolbarDivider` | 默认关闭；启用后工具栏下方显示浅色实线，跟随工具栏宽度 |
| `toolbarFullWidth` | 默认关闭，工具栏随卡片区域限宽；开启后工具栏及其分割线铺满目录可用宽度 |
| `empty`、`emptyText` | 页面根据已筛选结果传入空状态及对应文案 |
| `equalHeight` | 默认 false；开启后整个目录的卡片统一高度，支持中英文换行和窄屏布局 |
| `loading`、`loadingText` | 读取状态；已有卡片保留 DOM，不因刷新卸载 |
| `error`、`retryLabel` | 请求错误及重试文案；提供后发出 `retry`，由页面执行请求 |

非分组模式通过默认插槽放入已经筛选好的卡片；分组模式通过 `item` 插槽接收 `{ item, group }` 并渲染卡片。`heading-actions` 放置公共配置入口，位置由 `actionsPosition` 控制，窄屏自然换行。可通过 `loading`、`empty` 插槽替换提示，`error` 插槽接收 `{ error, retry }`；没有空状态文案或插槽时不预留空白区域。共享层不修改分类或搜索状态、不进行条目筛选、不发送请求，筛选、加载竞态、权限和编辑弹窗均由页面负责。

通知模板和认证集成均显示放大镜和 `/` 快捷键提示。通知模板使用 `NotificationTemplates.SearchPlaceholder` 提示可按模板名称或发送场景搜索。快捷键只在目录激活且可见时响应，不拦截编辑控件、输入法、组合键或可见弹窗，失活／卸载时解除监听。搜索始终受可用宽度约束；搜索与 `heading-actions` 中的按钮统一使用 32px 高度，由 `--settings-catalog-control-height` 管理。工具组内部间隔 12px，极窄时按照 `actionsPosition` 指定的顺序自然换行；调用方不要再为公共操作按钮单独设置不一致的高度。

分组目录将分类标题和条目放入同一个 grid：标题始终使用独立的 auto 行，不加下方分割线；后续卡片行按可用宽度排列，不设列数上限。卡片行使用统一的弹性行轨道；`equalHeight` 因而跨所有分组生效，而非仅同一组或同一行等高。组件通过 ResizeObserver 观察容器宽度，并在下一动画帧更新列数；同一列数同时控制网格列与各组行轨道，不测量卡片高度、不重建卡片。容器隐藏时保留最后有效列数，失活／卸载取消监听及待执行帧，忽略旧回调。分类标题采用与表单分区一致的 15px、600 字重和右／下箭头；标题、数量、箭头以 8px 间隔紧邻，标题文本不使用 flex-grow 撑开，标题不再受固定窄列限制；默认展开，使用原生按钮独立折叠并提供 aria-expanded、aria-controls。折叠只收起卡片，保留实例与按 group.id 记录的状态，当前组只占标题自然高度，不留下卡片行空白。分组只有标题与数量，不额外增加整组边框或大卡片。

| `SettingsCatalogCard` 配置 | 含义 |
| --- | --- |
| `title`、`description` | 已翻译的标题及真实用途说明，描述完整自然换行 |
| `categoryLabel` | 可选的分类说明，默认显示在左下角，与状态标签独立 |
| `statusLabel`、`statusTone` | 可整卡点击时状态标签放在右下角，其他卡片放在标题右侧。tone 默认为 neutral 浅灰，可选 primary 浅主题色 |
| `actionLabel`、`showActionArrow` | 普通卡片显示右下管理按钮。整卡可点击时，左下角的文字入口在鼠标悬停或键盘聚焦时显示，触屏常显。默认带右箭头，直接启用等原地操作可隐藏箭头。 |
| `liftOnHover` | 默认开启。认证集成和通知模板均在悬停时轻微上移并显示配置入口。 |
| `clickable` | 默认 false；开启后点击整卡或根焦点下按 Enter／Space 发出 manage，标题纯文本且不显示管理按钮 |
| `#footer-action` | 右下角的独立操作（例如启用开关），点击不会触发整卡的 `manage`。此时标题按钮提供进入配置的键盘入口，`disabled` 只禁用主操作，插槽内的控件由调用方管理。 |
| `headingLevel` | 默认 4，可选 4／5／6；分组标题使用 h4，因此分组卡片传 5 保持标题层级 |
| `disabled` | 永久权限限制，保护标题、管理按钮及整卡激活，不绑定临时请求状态 |

卡片 `icon` 插槽只放置装饰图标，独占左侧一列；通知模版页在插槽内按分类着色：用户为蓝色、安全为琥珀色、会话为紫色，其他保留中性灰色；图标使用同色细描边加粗，保持尺寸不变。分类配色由业务页面维护，不放入公共组件；右侧的标题和描述共用同一左对齐线，描述换行不延伸到图标下方。默认标题和右下按钮各自发出 `manage`；开启 `clickable` 后根卡片提供 button 角色、可访问名称和键盘入口，内部不再嵌套操作按钮。默认白底、浅边框、无阴影；鼠标悬停通知模版卡片时轻微上移，边框和阴影突出，左下角显示带右箭头的「配置」文案，右下角保留状态标签。卡片行间留有上移空间。键盘聚焦时也可见「配置」，触屏常显，偏好减少动效时卡片保持原位。调用方通过 `selected` 标识最近打开的卡片，关闭抽屉后保留主题色边框，点击卡片外部可取消高亮，打开另一张卡片时高亮随之切换；用 `aria-current` 表达当前项，不依赖焦点残留。Enter／Space 单次触发，忽略键盘重复按下，禁用状态不触发操作。可整卡点击的模板将状态标签常驻右下角，标题在左上方自然换行。其他目录卡片的状态与标题共享首行。极窄时状态文字可自然换行。没有类别和可见操作时不生成空 footer，仍保留目录等高布局。

卡片复用 `SettingsCard` 外观及 `inputModality`，独立操作按钮仍沿用 `controlStyles` 的默认／悬停／按下反馈。鼠标打开后 Escape 关闭弹窗不会留下焦点边框，键盘导航仍保留焦点提示。所有文案由调用方翻译后传入，共享层不包含模板类型、业务状态含义或 API。

```vue
<SettingsCatalog
  v-model:query="query"
  :title="catalogTitle"
  :total="entries.length"
  :groups="filteredGroups"
  :search-placeholder="searchPlaceholder"
  :empty="filteredEntries.length === 0"
  :empty-text="emptyText"
  grouped
  equal-height
>
  <template #item="{ item, group }">
    <SettingsCatalogCard
      :title="item.label"
      :description="item.description"
      :category-label="group.label"
      :status-label="item.statusLabel"
      :action-label="manageLabel"
      :heading-level="5"
      :disabled="!canEdit"
      @manage="openEntry(item)"
    />
  </template>
</SettingsCatalog>
```

认证设置与组件设置的首个页签均显示「基本设置」，保留 `Basic` 路由值。设置搜索与实际页签共用翻译键。认证方式在侧栏、标题、顶部页签及其「更多」菜单中复用同一套单色线框图标。在 `tabIcons.js` 中按认证方式名称映射到 `nav-auth-*`，绘制时对照彩色原图保留品牌特征，如 Slack 的四向圆条和水滴、钉钉的翅膀和 RADIUS 的斜切圆环。集成卡片、标题下拉菜单和表单下拉选项保留 `getAuthItems()` 中的彩色 `logo`。

认证集成中，当每个可见分类都只有一张卡片时，目录通过 `hideGroupHeadings` 合并排列，随可用宽度自动换行。点击未启用的卡片或其开关时，临时显示对应配置标签页。`AuthFormLoader` 将启用项作为 `initialDraft` 传入手动提交的 `SettingsForm`，在记录服务端原值后预选。取消会恢复原值，提交成功后才更新目录和常驻标签页。已启用的卡片保留独立的关闭开关。

## 通知模板编辑抽屉

通知模板卡片通过 `TemplateEditorDrawer` 打开右侧 `SettingsDrawer`，取代此前左编辑、右预览的居中弹窗。共享 Drawer 默认宽度为 `min(920px, 100vw)`，支持水平拖拽，宽度边界复用普通创建抽屉的 20vw／100px 最小值和 80vw／2000px 最大值，复用 `controlStyles.scss`、圆角按钮和 `inputModality`；只有已接入的设置抽屉采用这些样式，不修改普通创建／更新抽屉。

外观对齐创建角色等已有创建抽屉：抽屉主体使用 `rgb(243,243,243)` 灰底，默认内容插槽由通用 `IBox` 包裹成白色内容区域，不重复实现一套白卡片。标题为 16px，头部最小高度 56px，上下 15px、左右 20px 留白；主体和白色内容使用共享 20px 间距，窄屏左右及内容内距缩为 12px。保留抽屉主体滚动和自适应宽度。

通知模板抽屉与公告表单使用 `SettingsEditorViewMode` 切换视图，`v-model` 取值为 `both`、`edit` 或 `preview`。两处默认同时展示编辑与预览，各种屏宽都按编辑在上、预览在下排列。切换时用 `v-show` 保留编辑器实例，再调用 `refresh()` 更新尺寸，保留草稿、选区、撤销历史和用户调整的高度。

公告使用 `SettingsBodyEditor` 的 Markdown 模式，通过 `input` 获取源码。公告预览与用户看到的公告共用展示组件，预览读取草稿中的主题、正文和更多信息链接。公告正文启用 `breaks`，单次回车显示为换行，空行分段。通知模板通过 `TemplateBodyEditor` 接入同一个编辑器，并提供模板专用的格式化规则。

正文校验提示紧挨当前视图中的文本框。编辑器可见时，通过 `validationError` 在编辑框下方展示；仅预览时在预览框下方展示同一条提示，切换模式会同步更新提示位置。

正文使用 `TemplateBodyEditor`，接入稳定的 CodeMirror 6 HTML／Markdown 语言扩展。HTML 支持语法高亮、标签与属性补全、自动闭标签；两种模式共用紧凑的圆角格式工具栏，针对当前选区写入各自格式的标题、强调、列表、链接和代码；HTML 还提供段落 P 操作，避免重复嵌套段落。两种模式的文字选区均使用清晰的半透明主题色。`value`／`input` 始终为原始源码，`htmlChange` 为该格式对应的 HTML；扩展与 EditorView 使用 `markRaw`，声明事件防止原生 input 冒泡污染草稿。

`templateFormat` 负责前端格式转换，保留 Django 变量、控制标签、注释与 verbatim 内容；无属性的 div/span 包裹层和普通段落、标题正常转换；仅将复杂邮件表格、样式及不能表示为 Markdown 的局部子树按原文保留，不因一个复杂块而阻止整篇转换。完整 HTML 文档和 Outlook 条件布局保留原样。抽屉缓存两种格式的源码；未编辑中间内容时优先复用缓存，以保留 HTML 特有细节；有编辑才重新转换。每次格式切换后先对目标源码自动格式化，再一次更新格式、编辑内容和预览。转换过程中阻止冲突的编辑/提交，关闭重开时隔离旧结果，失败保留原来的源码与格式。加载、重置、恢复默认及关闭时清空缓存。源码层不清洗，只有隔离预览做安全清洗。一键格式化由用户主动触发，成功为一个可撤销编辑事务，失败保留原文；异步结果不能覆盖后续输入。提交前检查修改后的源码格式，标签缺失或嵌套错误在编辑区提示位置，Django 占位符及合法的 HTML 空元素、可省略闭标签独立处理。

正文使用原生纵向调整高度；预览底部使用 pointer capture 拖动条和 requestAnimationFrame 更新高度，拖动时临时禁止 iframe 接收指针，取消或卸载时清理。快速缩小时仍持续跟随鼠标，拖动不重建 iframe、不触发预览请求，也支持键盘上下调整。两者最小 180px、最大 `max(180px, 80dvh)`，内部独立滚动；预览默认高度由 `--template-preview-height` 控制，切换显示模式不覆盖手动高度。

“查看变量”放在编辑区下方右侧，展开后位于正文与预览之间；展开列表不单独限高，由抽屉内容区统一滚动。变量列按名称、示例值、变量排列，示例为固定模拟数据，变量显示和复制均使用 `{{ name }}`。数组／对象示例以可换行、缩进 JSON 展示，并给示例列更大的宽度；标量沿用普通文字。凭据活动摘要的 `items` 元信息和预览共用两条固定示例，包含类型、标识和日期，不读取真实凭据。表格仅保留一条外边框，末行底边不与外框叠加。收起时箭头向下，展开时向上；这项通知模板规则不改变水印变量列表原有的高度和占位符格式。

全部内容之后依次显示提交、取消、重置、恢复默认，整体左对齐，小屏自然换行；抽屉和配置表单通过 `settings-form-actions` 共享基础样式，抽屉按钮保持 30px 高。邮件主题输入框复用 `jms-form-controls` 的单行控件尺寸。重置使用 `SettingsForm.Reset`，只恢复抽屉的本地已确认基线并更新预览，不请求保存或后端 reset。恢复默认继续弹窗确认并调用后端 reset。提交按钮只在草稿有变化且可提交时启用；保存或重置请求失败保留相应草稿和错误状态，未完成请求阻止关闭。

实时预览防抖、取消旧请求并隔离过期响应，不因预览加载而禁止正文输入；加载或失败时保留上一份预览。`TemplatePreview` 在隔离 iframe 中清洗并展示渲染结果，预览不保存、不发送真实通知、不生成真实重置令牌。

Core 列表通过 `editor_content`／`editor_format` 返回编辑源码与格式，`effective_content` 返回实际投递的 HTML，旧 `content` 字段保留兼容。打开时不写入或迁移文件；预览始终发送当前编辑框草稿转换出的 `template_content`，未修改时也一样；预览和保存的 `render_html` 使用相同转换。默认模板源码只解析本地化语句，保留运行时变量、过滤器、循环及条件，不把集合变量变成字符串后提前执行循环。提交正文时发送 `template_content + render_html + format`：原文件存有效 HTML，`.edit` 存源码，`.edit.format` 存格式。旧文件没有格式标记时按源码和有效 HTML 推断。

只有“创建用户成功”模板支持 `editable_subject`，编辑框位于模式栏与正文之间，白底、统一圆角，宽度 440px 并限制在可用空间内。仅改主题时只提交 `subject`，不改正文文件；目录名称保持固定，不随主题变化。主题预览显示后端渲染的完整主题，前缀和主题之间的空格与实际邮件一致。「预览邮件主题」与「预览正文」使用同级标题，渲染后的完整主题另起一行，展示区与主题输入框等宽，使用浅色背景与相同的圆角。邮件主题的校验提示显示在输入框下方。展示区下的字段说明指向模板列表顶部的「邮件通用设置」，管理员可在那里修改主题前缀。双区模式先显示主题预览，再显示正文编辑器。「创建用户成功」的主题输入框位于主题预览上方。仅预览模式先显示主题，再显示正文。仅编辑模式隐藏两项预览。默认模板和变量列表不再暴露旧 `honorific`／`content`；历史模板仍引用时按需内联保存值，复杂表达式继续通过运行时兼容上下文处理，保留原始转义规则。不引用旧值就不处理，也不再提供其单独配置入口。确认恢复默认后，「创建用户成功」同时恢复内置邮件主题、正文模板及格式。其他模板恢复正文模板及格式。旧版本单独配置的称呼和正文仍按兼容规则渲染。所有写入继续使用完整消息模板的较高权限。

## 纯表单配置页

普通系统设置页直接使用 `SettingsForm`，无需在页面重复包裹 Panel 或指定宽度。

```vue
<template>
  <SettingsForm ref="settingsForm" v-bind="config" :can-submit="canSubmit" />
</template>

<script setup>
import { SettingsForm } from '@/components/Settings'
// config 和 canSubmit 由页面提供。
</script>
```

手动提交的分组使用 `{ subgroup: true, formCard: true, compact: true }`。页面外层沿用系统设置的全宽布局，内部容器由 `SettingsFormPanel` 统一控制。

| 配置 | 默认值 | 用途 |
| --- | --- | --- |
| `maxWidth` | `1000` | 内部内容的最大宽度，支持像素数字或 CSS 长度字符串 |
| `constrainSurface` | `false` | 开启后将宽度限制应用于整个背景，内部表单铺满容器 |
| `controlWidth` | `580` | 普通文本及密码输入框的默认宽度上限，支持像素数字或 CSS 长度字符串 |
| `surface` | `true` | 外层满宽圆角白色底板；设为 false 时取消背景、圆角及内距，保留内部限宽和指定的对齐方式 |
| `insetContent` | `false` | 为内部内容补充与表单正文相近的内边距，桌面为 22px 26px 25px，小屏缩至 20px／16px；卡片目录启用，已有 FormCard 的页面保持关闭，避免双重内距 |
| `alignment` | `center` | 标准表单内容居中。消息模板与认证集成目录使用 `start` 靠左排列 |
| `bordered` | `false` | 可选地显示内部 FormCard 的浅色边框；邮件服务保留 false，避免在白色底板内再增加独立卡片外框 |

普通文本、密码及附加操作输入框沿用通用控件宽度。数字框和自适应单选保留自己的尺寸，控件宽度不超过可用空间。

标准表单有两个及以上可见分区、窗口宽度至少为 1024px 且面板内宽超过 900px 时，在右侧显示 `SettingsFormOutline`。标准表单列的宽度取 `controlWidth + 180px`（默认 760px，容纳输入框、行尾操作和卡片内边距），不超过 `maxWidth`。大纲宽 240px，紧贴表单列右侧，两者作为整体在面板内居中，左右留白相等，文案距大纲左缘 30px。面板可用宽度缩到 900px 时隐藏大纲，表单按整个面板的可用宽度居中。大纲复用分区的翻译和展开状态。当前项的文字和指示条与左侧菜单选中文字同色，背景保持透明。其他项悬停时显示中性灰底。点击或用键盘选择大纲项时，先展开对应分区，左侧标题文字和下划线按上文的搜索定位规则高亮。再次选择已高亮的同一项时立即重播扫光，保留高亮和滚动位置，切换分区时清除上一次高亮。整张白色面板（含底部操作栏）已完整可见时，点击大纲只切换高亮。长表单会将目标分区定位到内容区顶部，预留 16px 间距。接近末尾时滚至自然页底，保留操作按钮与面板底部留白。手动滚动时同步更新大纲高亮。条件隐藏的分区自动从大纲中移除，折叠的分区保留入口。

标准表单的分区标题、字段 label、控件、描述和提交按钮共用卡片内容区的同一左边缘，不再按 580px 输入框居中，也不让标题向左伸出。`SettingsDataForm` 把 `--settings-standard-field-indent` 设为 0，分区、普通字段行和操作栏共用这个规则。分区标题下的浅色细线与普通输入框等宽，随可用空间收缩，不延伸到行尾操作区。标题仍可整行点击，标题前不加竖线。行尾操作（如「填入当前站点」「发送测试邮件」）紧跟输入框右侧。必填星号跟在 label 文字之后，不改变 label 起点。底部按钮始终排成一行。宽度不足时，末尾的操作按原顺序收进「···」菜单，点击向上展开。分组可通过 `inlineLabels: true` 启用左右排列，标签列最少 160px，按翻译后的最长标签扩展并右对齐，空间不足时整卡切换为上下排列。

Panel 统一白色背景、与页面提示共用的 4px 圆角、20px 内边距（窄屏 12px）、无边框 FormCard 和 18px 标题。字段名称的排版由 `controlStyles.scss` 统一管理，描述为 12px；标题下是浅灰实线，内部字段分组使用虚线。`SettingsFormCard` 统一卡片内常驻的提交／取消操作区及离页提醒；短表单和无变更表单静态显示，仅有真实变更且表单超过可视窗口／滚动区高度、底栏尚未到达自然位置时 sticky 吸附底部；滚动到自然位置后恢复普通布局。静态和悬浮操作区的提交按钮左缘均对齐 label 列，框体向左延伸 12px 保留内距，右缘保持在内容区右侧，宽度与水平位置不变，上方不加分割线；`SettingsForm` 继续负责加载、权限、部分提交和草稿基线。Panel 只渲染布局插槽，不代理表单方法、不创建新的滚动容器，也不引入另一套保存逻辑。

### 同一 FormCard 的内容分区

表单有控制整个服务的启用开关时，首个分区使用 `SettingsForm.BasicSection`（基本配置），仅放主开关。连接参数和凭据放在后续分区，子功能开关与对应的配置项放在一起。账号存储关闭时仅显示启用状态，省略分区标题。

较长的纯表单可在原有字段分组选项内提供 `formSections`，将字段组织成多个视觉区，而不拆分草稿、校验或提交边界。邮件服务使用一个 FormCard：tab 的“邮件服务”标题保留，内部 FormCard 不重复显示同名标题及整体描述；分组标题设为空字符串并不传 description，由 SettingsCard 自动省略 header 及其分割线。基本配置、安全配置、邮件测试的分区标题保留，不显示分区描述或序号。该省略仅限邮件服务，其他卡片的标题说明及以下通用示例仍按各自配置显示。

```js
fields: [
  [
    'ServiceSettings.Title',
    ['HOST', 'USERNAME', 'ENCRYPTION', 'CERTIFICATE', 'TEST_RECIPIENT'],
    {
      subgroup: true,
      formCard: true,
      compact: true,
      formSections: [
        { id: 'basic', title: 'ServiceSettings.Basic', description: 'ServiceSettings.BasicHelp', fields: ['HOST', 'USERNAME'] },
        { id: 'security', title: 'ServiceSettings.Security', description: 'ServiceSettings.SecurityHelp', fields: ['ENCRYPTION', 'CERTIFICATE'] },
        { id: 'test', title: 'ServiceSettings.Test', description: 'ServiceSettings.TestHelp', fields: ['TEST_RECIPIENT'] }
      ]
    }
  ]
]
```

`formSections` 只在 `formCard: true` 时启用，条目包含稳定 `id`、标题翻译键、可选的一句说明翻译键，以及属于该区的平面字段名。按原始字段顺序渲染；同一区字段应连续，不要与 `disclosures` 重叠声明，若重叠则优先显示完整表单分区。未分配的字段保持原布局，不会遗漏或复制。分区不新增 el-form、不发送请求，也不修改字段的值、隐藏条件、必填规则或保存范围。

共享 `SettingsFormSection` 的标题始终单独占满一行，字段排列在标题下方；保留标题点击折叠与紧邻的箭头。标题不再受固定左列宽度限制，极窄屏或超长翻译自然换行。字段间的虚线从字段标签的左边缘起。首个分区沿用表单顶部内边距，后续带标题的分区上方额外留 8px。标题为 16px 粗体，下方的浅色细线随标题吸顶，标题行与首个字段之间留 16px。FormCard 的相邻字段间距为 20px，紧凑表单为 16px。字段继续采用 label、value、描述三行，非标准布局通过 `--settings-section-field-indent` 相对标题向右缩进 150px，卡片宽度不超过 740px 时缩为 24px，不超过 560px 时取消缩进；标准布局（上下排列 label）不缩进，与标题左对齐；控件原有宽度保留并受可用空间约束。提交按钮使用同一缩进，在所有宽度下与字段 label 左对齐，不再保留旧标题栏的水平偏移；框体向左延伸 12px，保留按钮与边框之间的内距。

分区的所有字段都隐藏时，分区标题和说明也随之隐藏。分区容器保持挂载，状态变化和响应式切换不会为布局重建字段或丢失草稿。邮件服务器切到 Exchange 时不显示无可见字段的加密分区；若已有证书按原规则保持可见，仍可管理并显示原有未启用状态。底部始终保留一个共享提交／取消操作区，提交在前、取消在后，按钮上方不加分割线；短表单和无变更表单静态显示，仅有真实变更且超过可视高度、底栏尚未到达自然位置时吸附底部，滚动到自然位置后恢复普通布局。未改动时按钮禁用，不隐藏操作区。

## 普通卡片配置页接入

系统设置的配置页和列表页默认使用整个内容区，只保留标准页面内边距。`settings/index.vue` 将 `PAGE_CONTENT_CENTERED_DEFAULT` 设为 `false`，普通 `Page`、`TabPage` 和新增页签都继承这个默认值。

卡片按可用空间排列，纯表单的字段宽度和对齐由 `SettingsFormPanel` 管理。顶部提示使用页面内容区的宽度。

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
        fields: [
          [
            'SettingsExample.General',
            ['FEATURE_ENABLED', 'RETENTION_DAYS'],
            { subgroup: true, description: 'SettingsExample.GeneralHelp' }
          ],
          [
            'SettingsExample.Delivery',
            ['ENDPOINT'],
            { subgroup: true, description: 'SettingsExample.DeliveryHelp', compact: true }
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

- 表单分区默认全部展开，点击分区标题可独立折叠／展开；收起时箭头向右，展开时向下，使用原生按钮及 aria-expanded／aria-controls 支持键盘操作。字段通过 v-show 保留组件和草稿，折叠不改变同一 FormCard 的校验／提交范围。校验出错时 Renderer 会展开对应分区。分区折叠时保留标题下的分隔线。公共 SettingsCard 忽略空的透传 header 插槽，避免无标题时仍生成空标题分割线。

- 在顶层 `fields` 分组的第三项设置 `{ formCard: true }`，由 `SettingsFormRenderer` 使用 `SettingsFormCard`；未设置时仍为普通 `SettingsCard`。FormCard 字段固定为 label、value、描述三行并左对齐。页脚通过 `SettingsCard` 的 `#footer` 放在 body 外、卡片内部，始终常驻，不按变更显隐。短表单和无变更表单处于正常文档流；仅 `dirty` 且表单高度超过实际可视窗口／滚动区、底栏尚未到达自然位置时 sticky 吸附底部，保留同一 footer DOM 及占位；滚动到自然位置后保持相同宽度及水平位置，只移除悬浮边框和阴影，恢复正常文档流。使用稳定的正常流 card 底边与实际 scrollport 底边及 12px 吸附间距判断，保留小幅舍入容差，不使用已经被 sticky 移动的 footer 坐标反推状态；实际滚动容器到底时强制恢复普通布局，即使末张卡片下方留白不足 12px；无独立滚动容器时使用 document.scrollingElement，滚动末尾判断保留 1px 容差。无变更时仍持续测量，使首次真实修改后能立即按高度切换；在内容、视口和激活状态变化时更新，失活／卸载清理监听。操作区内层上内距 12px、外层下内距 12px，按钮高 30px、字号 13px，宽度随译文自适应，左右内边距各 16px。按钮间距为 16px（卡片宽度不超过 350px 时为 12px），操作区常规总高度约 54px。按钮上方不增加分割线；仅 sticky 模式增加圆角边框、不透明背景与轻阴影，静态和悬浮操作区的提交按钮均对齐实际字段 label 左边缘，框体向左延伸 12px、右缘保持在表单内容区右侧。设内容内距为 I、字段缩进 S（普通卡片为 0，表单分区为 150px／24px／0）、框内距 P=12px，则左 margin 为 I + S - P、border-box 宽度为 calc(100% - 2 * I - S + P)；保留 P 左右框内距，因此两种状态下的按钮左缘都与 label 对齐。I 沿用 26px／20px／16px 响应式取值，S 仅跟随紧凑字段缩进，不恢复旧标题列宽。静态操作区维持同一宽度。左侧依次为提交、取消，两种状态下都位于上述操作区的内距之后；有无 `formSections` 时都对齐正文的字段 label，分区标题独占一行，操作栏仅跟随 150px／24px／0 字段缩进。静态及悬浮 footer 共享同一响应式几何范围，操作区外框与字段列对齐，按钮保留 12px 留白；选择继续编辑时滚动到有修改的操作区并短暂高亮。取消使用普通带边框按钮，保持常规字重并复用 hover／按压时的背景反馈；提交沿用共享主题按钮；无真实变更、请求中或无权限时二者禁用，动作守卫同样检查权限。不再显示“已有变更，尚未提交”这类常规变更提示；普通 dirty 状态仅启用按钮，保留字段变更标记及离页保护。提交校验发现缺少必填值时，提示紧跟按钮，并可在窄屏换行。动作只作用于该卡片；提交成功或取消后恢复禁用状态，无需“隐藏底栏后增加留白”的分支。离页保护继续对操作区进行警示，普通自动保存卡片不受影响。
- 通知设置的邮件服务页通过 `SettingsFormPanel` 接入纯表单规范，外层白色圆角背景铺满页面可用区域，分区和字段左对齐，内容宽度上限为 1000px。正常流操作区与悬浮时保持同一字段列范围；顶部可关闭提示同样铺满。tab 标题保留，内部 FormCard 不再重复显示“邮件服务”标题、整体描述及 header 分割线，仅保留基本配置、安全配置、邮件测试分区标题；其他卡片不受影响。输入控件宽度单独控制。字段采用 label、控件、描述上下排列；基本配置、安全配置、邮件测试通过同一 FormCard 的 formSections 组织。连接加密、证书验证、CA 证书依次直接显示，不再折叠到高级设置；各分区标题下方显示浅色细线，标题前不加竖线。统一提交、取消和离页保护；操作按钮始终留在卡片底部，提交成功或取消后仅恢复禁用并按状态移除提示。服务器地址、认证用户名、密码／授权码、发件人地址和测试收件人的输入框共用 580px 的宽度上限，CA 证书沿用共享证书组件的宽度；端口和单选保持自己的尺寸。发送测试邮件按钮紧接收件人右侧并保留 10px 间距，放不下时换到下一行；测试使用当前草稿，不提交配置。Exchange 隐藏连接加密与证书验证；若已有证书或证书草稿，仍保留证书管理区并标注未启用。邮件通用设置位于消息模板页。
- 设置页的下拉框使用 `SettingsSelect`，保留 Element Plus 的外置浮层避免被卡片裁切，通过 editor context 注册浮层归属，使未保存变更时仍能继续选择选项。字段配置保留 `type: 'select'` 和 `options`，组件不包含业务选项或 API。将同一组选项同时传入 `el.options`，每项支持 `value`、已翻译的 `label`、可选已翻译的 `description` 和 `disabled`；菜单选项 hover 仅显示背景反馈，不再显示说明 Tooltip。未传入 `el.options` 时保留原有选项插槽。选中项下方的动态 `helpText` 应直接复用这组 `description`，避免维护两份文案。
- `SettingsSelect` 的选项可用 `logo` 指定 16px 彩色图标，同时显示在选项与单选框当前值前。登录跳转中的第三方认证方式复用认证集成的品牌图标。
- `SettingsSelect` 的单选下拉选项不显示单选圆圈，仅已选项前显示加粗描边的 `Check` 图标；图标和选项文字沿用字段 label 的 `--el-text-color-primary` 黑色，选项保持 `font-weight: 400`，不用主题色高亮；hover 仅增加左右各 6px 留白、8px 圆角的浅灰背景，圆角比输入框更大，不贯穿菜单边缘。鼠标展开时不自动给已选项添加背景，保留选中对勾，仅实际 hover 时显示浅灰底；键盘上下导航仍保留当前项视觉反馈。图标与文字垂直居中，整行均可选择；沿用原生 option 的点击、键盘导航、aria-selected、禁用状态，带描述的选项和原有插槽选项使用同一规则。多选下拉及普通 `SettingsRadioGroup` 保持原样。
- `SettingsSelect` 触发框中的当前值使用 `--el-text-color-regular`（当前默认 `#606266`），比字段 label 黑色浅一档，保持 `font-weight: 600`；菜单选项仍为 label 同款黑色和常规字重。收起时按该字重下的实际文本宽度计算，并预留箭头、内边距及约一个字符空白；展开菜单独立按最长选项定宽，过长选项在视口内换行。面板外框采用 8px 圆角，不显示 popper 指向三角，与输入框间距 6px，单选触发框默认使用 12px 灰色 `DCaret` 上下实心小三角，展开／收起不旋转；显式自定义 suffix、多选、清空及加载图标保持原样；value 左对齐时面板左边缘对齐输入框，右对齐时右边缘对齐。普通卡片窄屏堆叠及 FormCard 使用左对齐；视口空间不足时可向上展开，仍保持对应边缘对齐。字段 `options` 和 `el.options` 复用同一数组，选择、翻译和字体改变时重新测量；保留卡片统一换行。初始 `v-show` 隐藏及后续显隐／尺寸变化也须通过独立 ResizeObserver 重新测量，保持当前选中文本宽度和 `max-width: 100%`；宽度未变不重复更新，activated 恢复监听，deactivated／卸载清理。多选、旧插槽及 `fitContent: false` 保持原有策略，普通文本框不受影响。
- 在上述选项测量宽度之外，再留约一个字符宽的空白，使下拉框略宽松。所有已接入设置页的文本框、数字框、多行文本框及下拉框统一使用 `--list-corner-radius`（默认 4px）。数字框四角保留圆角，单位在框外独立显示；其他真正的前缀／附加输入组只保留外侧圆角，内部拼接处不加圆角，不修改其他页面的全局控件。
- `SettingsFormDialog` 组合 `SettingsDialog` 与 `SettingsForm`，通过 `formConfig` 传入字段、校验和 API，并明确传入 `saveMode: manual`，不继承普通页面的自动保存。复用局部 PATCH、错误定位及保存基线，弹窗底部统一使用全局 `Cancel`／`Confirm` 文案（取消／确认），包括邮件模板；不使用 FormCard 的提交文案，内部不显示浮条、不安装页面导航拦截。有草稿时禁止遮罩或 Escape 关闭，取消及关闭图标仍可放弃；提交期间阻止关闭。不要给普通创建／更新抽屉开启这些选项。
- `SettingsForm.submit()` 保留显式表单校验与提交接口，供确认式表单弹窗或显式手动页面使用。`SettingsDataForm.showSaveBar` 默认 false；`SettingsFormDialog` 同时设置 `active: false`，不安装页面级草稿保护。需要旧版全页统一保存时显式设置 `saveMode: manual` 与 `showSaveBar: true`，新页面不要默认恢复底部浮条。
- `SettingsFileInput` 接收 `value/disabled/label/placeholder/accept/maxBytes`，从本地文本文件读取或直接粘贴，发出 `input` 进入页面草稿，不自行上传或保存。默认文件上限 1 MiB，读取失败或超限展示局部错误；读取期间发生编辑、失活或卸载时不覆盖新值。
- 证书字段使用 `SettingsCertificateInput`，`value` 为 `{ content, filename, summary }` 草稿；调用方传入 `preview(content, filename)`，组件不包含业务 URL。整体使用一个圆角外框，顶部互斥上传／粘贴页签，激活和未激活文案均使用 `--el-text-color-regular`，通过页签形状与背景区分、不使用主题色文字；已激活上传／粘贴页签不可重复点击，普通箭头光标，hover／按住均保持原本白色主题背景和正常文字色，不呈灰色禁用文案；以 selected 对应的原生 disabled 防止重复激活，并局部保留正常选中视觉，业务禁用仍使用原禁用外观。仅未激活页签可切换并保留灰色 hover／按压反馈；主体输入及 `embedded` 摘要，底部说明；不嵌套第二个摘要边框。粘贴文本的 textarea 内边框始终可见，hover 不改变边框或背景，focus 保留原有主题边框反馈，不按交互状态显示／隐藏。保留禁用、键盘焦点和 `aria-pressed`。文本输入防抖后预览；摘要包含来源／文件名、颁发给、颁发者、有效期、SHA-256 指纹，可展开算法、序列号和完整指纹。证书包逐张显示，有效期状态不表示已通过连接或信任验证。摘要文件 header 第一行显示 icon 和单行文件名，超长时省略并通过 title 展示完整文件名；第二行显示来源、大小和证书数量，其左侧与下方定义列表的字段名（dt）对齐。状态及操作保持右侧，窄屏时独立换行，不增加边框或分割线。失败／超限时保留局部错误并通过字段 validator 阻止保存；`invalid` 标记无法读取的文件草稿。替换、重置、模式切换、失活、卸载使旧读取／预览请求失效。保存成功回填 `{ content: '', filename: '', summary: confirmedSummary }`，收起编辑器，只留摘要和更换／清除入口；提交失败保持草稿。取消更换仅恢复该字段的已保存摘要。`field` 配合共享 context 读取已保存摘要，避免把当前预览当作保存基线。
- 证书上传读取／解析期间，进度提示在选择区域正中央显示并保持区域高度；粘贴模式保留输入框、居中显示进度。异步准备草稿不显示临时红色校验提示，真实读取／解析错误仍保留。字段可设置 `validateOnChange: false`，关闭 renderer 自动变更校验并清除旧字段错误，配合 `trigger: 'submit'` 在显式保存时验证，防止未完成解析的值提交。取消更换放在证书区域顶部右侧，仅恢复该字段的已保存摘要。
- 邮箱适配层将证书对象拆为加密的 `EMAIL_CACERT_CONTENT` 与 `EMAIL_CACERT_FILENAME`，不提交预览摘要；预览接口只解析不保存，PATCH 再次校验。后端的只读 `EMAIL_CACERT_SUMMARY` 支持刷新恢复，原文保持 write-only，粘贴替换会同步清空旧文件名。无需迁移数据库，文件名沿用动态设置存储。仅中文和英文随开发同步，推送前再补齐其他语言。
- `SETTINGS_EDITOR_CONTEXT` 提供 `hasUnsavedChanges()` 与 `getSavedValues()`，供独立动作读取手动未保存状态和已确认配置副本。邮箱测试收件人 `EMAIL_RECIPIENT` 是持久配置，保留邮箱格式及 128 字符上限校验，随邮件服务器 FormCard 保存；不设置 `persist: false`，也不从 PATCH 过滤。已保存地址仅用于测试邮件，不影响系统通知收件人。发送测试使用当前页面尚未提交的服务器和连接加密配置，不要求先保存：校验前截取服务相关字段白名单快照，通过 context.validateFields(names) 校验，校验完成后若页面值已变化则提示重新测试，不混用前后草稿。SMTP 使用当前主机、端口、用户名、密码、发件人、收件人及 TLS／验证模式／CA；Exchange 使用当前协议、主机（映射 service_endpoint）、用户名、密码、发件人、收件人，忽略隐藏 SMTP 选项。未输入新密码或未替换 CA 时省略相应字段，后端复用已保存材料；新密码／CA 沿用既有加密传输。后端以一次已提交配置快照叠加请求值，只创建请求局部连接，不修改全局设置、数据库配置或证书文件，失败返回安全的固定文案。保留权限、设置保存中和发送中的保护；测试 POST 不隐式 PATCH，成功也不推进基线、不清除草稿，用户仍可随后保存或重置卡片。
- 邮箱加密选择在页面 API 适配层转换为 `EMAIL_USE_SSL/EMAIL_USE_TLS`，仅当选择改变时提交这两个字段。邮件服务器 FormCard 统一比较、重置同一个前端加密选择值及其他服务器配置。密码留空保留原设置，非空替换草稿随邮件服务器 FormCard 提交；证书留空也保留原设置，替换证书随所在 FormCard 保存，清除则使用独立命令。提交成功后清空相应草稿，其他字段已有及请求期间的新草稿按共享流程保留。

- `createSettingsNumberField({ min?, max?, unit?, width?, unitWidth?, presets?, defaultOption? }, message)` 同时生成 `SettingsNumberInput`、控件参数和必填整数范围校验，统一空值、小数及越界处理。传入数字数组 `presets` 后，用户可从下拉列表选择常用值，也可输入范围内的其他整数。单位始终显示在输入框右侧。
- 可换算成更大单位的时长字段使用 `createSettingsDurationField(t, { baseUnit, label?, policyLimit? })`，生成 `SettingsDurationInput`：输入框加单位下拉，按后端 `min_value`／`max_value` 只列出范围内可用的秒、分钟、小时、天；加载时显示能整除的最大单位，保存的仍是 API 单位的整数。换成无法整除的单位时，弹窗确认取整后的值。登录会话与锁屏、登录限制、会话时长、MFA 校验有效期、组件设置的离线提醒间隔和 LDAP 的 DN 缓存时长使用它；LDAP 同步设置弹窗的同步间隔直接用 `SettingsDurationInput`（`baseUnit: 'hour'`）。只有一个合理单位的字段（如以天计的保留期、几秒到几分钟的连接超时）继续用 `createSettingsNumberField`。设置页之外的普通表单使用 `@/components/Form/FormFields/DurationInput.vue`，通过 `baseUnit` 指定 API 单位。
- `SettingsNumberInput` 和 `SettingsSelect` 可通过 `defaultOption` 指定内置默认值。仅在菜单中显示「默认」标记，当前值和提交值都不包含标记。
- 使用 `SettingsCheckboxGroup` 时给字段设置 `type: 'checkbox-group'` 和 `attrs.class: 'settings-row--wide'`。`el.description` 显示在整组选项下方，`el.options` 中每项的 `description` 显示在选项名称下方。点击名称或说明均可切换选中状态。
- 普通卡片组靠左排列。内容区宽度不超过 960px 时，卡片按声明顺序单列铺满。宽屏下普通列最大宽度为 600px，三列和四列布局的末列最多 672px。三列从 1480px 开始，五张及以上卡片在 2000px 起可自动排成四列。需要指定卡片顺序时，分组选项 `column` 可指定逻辑列，`wideColumn` 将卡片追加到最大列数布局的指定列底部，列号从 0 开始。宽屏按行排列的页面可设置 `wideCardRows: true`，内容区从 1480px 起按字段组声明顺序从左到右排列，同一行的卡片底边对齐。纯 FormCard 的内容宽度仍由 `SettingsFormPanel` 控制。
- 四张卡片采用四列布局且每列一张时，缩为三列会将最后两张卡片叠放在右侧，缩为两列则按从左到右、从上到下的顺序排列。
- 普通配置卡片在多列时每列至少 460px，可用空间变窄时逐步减少列数。主菜单跟随全局布局。手机窄屏从顶部打开菜单，竖屏平板默认显示左侧图标栏，通过底部按钮展开或收起，宽屏保留用户的展开或收起选择。切换卡片、列表和表单不会改变菜单状态。
- 对齐高度只在卡片初次排版、列宽或卡片排列变化时计算。展开预览、查看详情或增减字段时优先使用原有空白，只让当前卡片按需增长或收缩，同列后续卡片随之移动。
- 多列时按每列所有可见卡片的自然高度与卡片间距计算总高度。最高列与最矮列相差不超过 100px 时，所有列底边对齐。超过 100px 时，在高度差不超过 100px 的列之间分组对齐。较短列所需的额外高度由该列各张卡片平均分担。如果所有列的总高度都相差超过 100px，则从上往下检查相邻列中垂直范围重叠的卡片。底边相差不超过 100px 时，只补齐同排卡片，后面的卡片按原间距下移。对齐以说明和预览收起时的自然高度为准，单列时恢复自然高度。登录保护与 MFA 使用 `equalizeTwoColumns: true`，双列布局的初始底边始终对齐。
- `fields` 顶层分组采用 `[标题 i18n key, 字段数组, 选项]`，标题 key 应唯一。`subgroup: true` 将分组渲染为卡片。`description` 为可选说明 i18n key，`descriptionSummary` 为可选摘要 i18n key。`compact: true` 使用较紧凑的字段间距。
- 分组第三项可配置 `disclosures`，用 `SettingsDisclosure` 将连续字段折叠在同一卡片中，字段仍须存在于该组原字段数组、顺序不变。`id` 在组内唯一，`title` 为 i18n key，`defaultExpanded` 可选、默认 `false`；以下为通用示例，邮件服务器已取消此折叠区：

```js
{
  formCard: true,
  disclosures: [{
    id: 'advanced',
    title: 'SettingsExample.AdvancedSettings',
    fields: ['CONNECTION_SECURITY', 'VERIFY_CERTIFICATE', 'CA_CERTIFICATE']
  }]
}
```

通用 `SettingsDisclosure` 入口使用页面提供的标题，文字为 400、不加粗，文字深于字段 label、浅于卡片标题；卡片标题最深，字段 label 保持原色，不使用主题高亮，不带下划线，仅右侧箭头加粗（12px／stroke 48），单箭头收起向右、展开向下；仅展开时，在标题下方、首个字段前显示分割线，收起时隐藏。`SettingsFormRenderer` 保存本地展开状态，`v-show` 保留控件挂载；根据分区字段是否属于 `dirtyFieldIds` 聚合 `SettingsDisclosure.dirty`，任一字段有未提交变更时，仅折叠状态在分区标题后显示同款汇总圆点；展开时隐藏标题圆点，内部字段自己的圆点保留。恢复原值、重置或提交成功后没有剩余草稿则消失。展开／收起本身不产生 dirty 或保存请求，折叠不跳过校验，也不拆分卡片的提交／重置范围；提交、测试校验、必填离页保护或后端字段错误会自动展开对应分区。保留字段本身的隐藏条件及权限约束。高级设置、字段“更多”、查看变量及查看示例统一复用 `SettingsExpandIcon`（`expanded`）：统一使用单个 ArrowRight，展开旋转 90 度向下。高级设置沿用上述常规字重文字、加粗箭头，以及介于卡片标题和字段 label 之间的深色，无下划线、仅展开显示内容顶部分割线；其他三个入口保持各自原有颜色、下划线。证书摘要的原生 details 标记已为右／下方向，无需替换；该规则仅作用于已改版设置组件。

- 卡片标题下方为一句说明，末尾不加标点，再接分割线；不在公共组件里自动删除标点。描述复用 `SettingsFieldHelp`：短说明直接显示，长说明默认一句摘要，“更多／收起”沿用字段说明的样式与交互；`descriptionSummary` 可提供显式摘要，普通卡片和 FormCard 共用此规则；密码规则与弱密码卡片已提供显式摘要及“更多”，保留原说明灰色。
- 普通 SettingsCard 的响应式换行以卡片为单位：任意普通字段的 label 和 value 放不下时，同卡片所有普通控件统一移到 label 下方左对齐，描述随后显示；空间恢复后一起回到左右布局。`SettingsCard` 通过 `cardFieldLayout.js` 测量自然布局，响应卡片宽度、翻译、条件字段和字体变化，不使用统一屏幕断点。`settings-row--wide`／`settings-row--radio` 本来就独占一行，不触发其他字段换行；相邻卡片独立判断。FormCard 则始终采用 label 独行、value 下一行、描述再下一行，不回到左右布局。保留控件宽度、DOM、焦点、选择区和草稿，观察器在失活及卸载时释放。
- 普通卡片中，聚焦可编辑的输入框、数字框、文本域或选择框，或展开下拉选项时，左侧名称保持原色并加下划线，偏移 3px。悬停可操作的开关行、管理行、单选组、多选组，或用键盘聚焦对应控件时沿用相同反馈。说明文字、禁用项和只读输入框不触发。保留控件本身的焦点样式和表单校验提示。
- 普通卡片默认字段左 label、右控件，顶边对齐，描述占下一整行，使用 `word-break: normal` 和 `overflow-wrap: anywhere`，让中英文自然换行，避免全局 `keep-all` 导致中文提前断行。放不下时控件换到 label 下方并左对齐，描述随后显示。文本默认使用 `--settings-control-width`（230px）；`SettingsNumberInput` 保留整体默认宽度 144px（`--settings-number-control-width`，包含框外单位和间距）。数字仅显示在输入框内，单位在右侧以灰色纯文案显示，与输入框间隔 8px；单位没有边框或背景，不随输入框的悬停、聚焦及错误状态高亮。个别数字字段可通过 `el.width` 指定尺寸；认证安全的 `OTP_VALID_WINDOW` 已撤回 230px 特例，使用默认 144px 总宽，单位为中文“个”／英文“windows”，OTP 名称仍为 230px。`width` 接受像素数字或 CSS 长度字符串，最大宽度仍不超过可用空间；可选 `unitWidth` 同样接受这两种值，只预留单位宽度，不改变整体宽度。水印字体大小、宽度、高度和旋转角度统一传入 `unitWidth: '2ch'`，让 px 与 ° 对应的输入框等宽；其他字段保持原有规格，避免按字段名添加公共 CSS。
- `SettingsInput` 默认仍显示普通输入框；邮箱服务器地址、用户名、发件人和测试收件人通过 `inlineEdit: true` 使用低强调输入样式：默认细边框、浅灰背景，hover 时边框／背景不变，仅显示文本光标；focus 保留白底和主题色边框。各状态文字始终左对齐，空值使用原字段 placeholder；保持同一原生节点和尺寸。Enter／失焦结束编辑，并遵循所在卡片的保存策略：普通卡片自动提交，FormCard 留待该卡片提交；Escape 撤销本轮编辑，输入法组字时不截获按键；错误始终显示细红边。该方案替代此前右对齐纯文本／hover 才有边框的试用设计。
- `SettingsDataForm` 的 `mutedControls` 默认开启，经 `SettingsForm` 透传，允许显式传 `false` 退出。邮箱与已改版的五个安全设置页等共享表单统一沿用 MFA 单选／多选项选中时的浅灰：默认 `--el-fill-color-light`，下拉选择和带框次要按钮 hover 使用 `--el-fill-color`，普通文本／密码／数字／textarea 悬停保持原边框和背景；不再固定 `#F4F6F9` 或采用 Tab 页背景。单选下拉、文本／数字输入框、管理等带框次要按钮使用集中样式，数字框外的单位保持纯文案；密码清除是无边框、无背景的文本例外，其他次要按钮的边框、灰底、尺寸和圆角一致，文本／数字输入聚焦时变为白底。根节点提供 `--settings-control-background` 及对应 hover token，`SettingsInput` 读取这些变量并保留共享表单之外的原有 fallback。证书仅 header 使用灰底，正文及已保存摘要保持白底。保留禁用、错误和主题色／危险操作反馈，不影响未改版普通表单及创建／更新抽屉。
- `SettingsFormRenderer` 支持字段元数据 `labelTag`：可传 `{ text, type }`，或通过 `(value, form) => ({ text, type })` 动态生成，`type` 可选、默认 `info`。标签由底层字段的可选 `label-append` 插槽渲染，紧随字段名，不占用 value 区域；未配置标签的字段保持原样。标签参与原有卡片宽度测量，窄屏继续按卡片统一换行。
- `fieldsMeta.labelStatus` 支持 `{ state, label }` 对象，或 `(value, form) => ({ state, label })` 回调；通过相同 label-append 扩展区渲染 SettingsStatusIcon，紧随字段名。label 必须已本地化，并供 tooltip／无障碍说明使用。此通用接口与文本标签 labelTag 及未保存圆点分别保留语义；邮箱密码已取消所有配置状态图标，不使用 labelStatus，也不通过密码值推断是否已配置。
- 未保存圆点只用于 FormCard 字段，不再给所有普通自动保存字段或所有手动弹窗字段显示。共用 `SettingsFieldDirtyIndicator`：6px 主题色圆点，始终预留 14px 槽位及左侧 2px 间距，避免布局跳动；clean 时隐藏、不可聚焦且从无障碍树排除，dirty 时可通过鼠标或键盘查看“此项有未保存的更改”／“This field has unsaved changes”，点击不触发字段；hover 使用 `cursor: default` 的正常箭头，不使用问号鼠标。`changedFieldNames` 沿用 `getChangedValues` 的保存基线、数字归一化、无序集合及 `persist: false` 排除规则，`dirtyFieldNames` 最终限定为 FormCard 字段。恢复原值、重置或确认保存后按剩余草稿更新，失败及请求期间的新草稿保留。仅覆盖当前平面模型与视觉分组，尚未实现嵌套字段；未改版表单和普通创建／更新抽屉不受影响。
- 独立编辑器可通过 `SETTINGS_EDITOR_CONTEXT.registerFieldDraft(field, isDirty)` 报告只读的本地草稿布尔状态，返回注销函数供卸载时调用；只有属于 FormCard 的字段显示圆点。注册不得传值或秘密，不将独立草稿加入 `changedFieldNames`、卡片保存或页面 PATCH。该通用能力仍保留，但密码输入已改为普通表单草稿，不再使用它；密码圆点由真实字段变更产生，并随所在 FormCard 提交。`persist: false` 独立操作字段不显示圆点。
- `SettingsStatusIcon` 统一状态图标，接收 `state: success | error | inactive | unknown` 与已本地化的 `label`，后者同时用于 tooltip 和 aria 说明。`success` 使用主题色 `CircleCheckFilled`，`error` 使用危险色 `CircleCloseFilled`，其余状态使用灰色图标。证书有效期复用此组件，密码输入不再显示配置状态图标；证书有效时使用 success，已过期或尚未生效时使用 error，不显示额外状态文案，悬停查看说明。有效期状态仍不代表证书信任校验或连接测试通过。
- `SettingsPasswordInput` 始终显示掩码输入框，接收 value 及 disabled／label／maxlength／width／configured，configured 可为布尔值或回调。邮箱密码与测试收件人地址框共用 580px 的宽度上限，最大不超过可用宽度；不再有折叠态、编辑按钮或独立保存／取消。输入通过 input 进入父表单草稿，参与普通 FormCard 比较、未保存圆点及邮件服务器卡片的提交／重置。调用方沿用加密请求处理变更密码；留空保留已保存密码，重置恢复空草稿，提交成功后清空已提交草稿并更新已配置状态，保留请求期间较新的输入。密码无明文 title，后端不返回已保存秘密，不使用伪造星号表示已保存值。邮箱读取 EMAIL_HOST_PASSWORD_CONFIGURED 并排除于编辑模型及 PATCH。配置状态不再显示任何对勾、减号或未知图标；只有明确已配置且提供清除回调时显示右侧清除按钮，false／unknown 均不显示，通过清除按钮是否出现体现是否已配置。此设计替代此前的独立密码编辑器。
- 密码组件支持可选 `clearPassword(context)`：仅已配置且提供回调时，在输入框右侧显示灰色 Close（X）图标＋普通灰色“清除”文案，无背景、无边框。图标线条略加粗（SVG `stroke-width: 32`），图文间距 2px，hover 仅文字加下划线；仍保留原生 button 语义和键盘操作。管理及证书按钮继续使用带框样式，并遵循共享背景悬停反馈。共享 SettingsDialog 使用取消／确认，确认后立即清除，不等待 FormCard 提交；失败保留状态与错误，成功更新已确认状态，保留其他及并发产生的草稿。沿用权限和并发保护。邮箱通过 runFieldAction 调用 POST /api/v1/settings/mail/password/clear/，请求体 {}，接受 { EMAIL_HOST_PASSWORD_CONFIGURED: false }；普通密码输入空值仍表示保留，不能代替清除。业务 URL 留在调用方。
- `SettingsInput` 和 `SettingsNumberInput` 悬停时提供完整值的原生 title，密码类型不显示明文 title。`SettingsInput` 的 `maxlength` 是软限制：不截断输入或粘贴，仅聚焦时在框内显示当前数量/上限，失焦后隐藏且不占位，超限只将当前数量标红。鼠标和键盘聚焦遵循同一规则。字段配置同时提供对应的 `rules` 校验，例如 OTP 扫描后名称前后端一致的 `max: 32` 和本地化的 `SettingsForm.MaxLength` 消息，提交前拦截超限值；组件使用 Unicode 码点计数，与后端字符长度校验一致。校验错误框只显示 1px 红边，不叠加边框阴影。
- `attrs.class: 'settings-row--switch'`：开关标签左侧约 50% 区域可点击，保留原生开关切换；其他标签不触发控件或转发聚焦。输入框已聚焦时，点击外部（包括普通字段 label）仍须正常失焦并执行既有 blur／保存流程，不能为了阻止标签激活而锁住输入焦点。
- `attrs.class: 'settings-row--radio'` 配合 `SettingsRadioGroup`：纵向单选选项在 label 下方；每个 option 支持 `value`、已翻译的 `label`、可选已翻译的 `description`、`disabled`。整项可点击。
- 后续迁移的配置页有单选项时，优先采用上述开放式纵向列表，沿用全局 MFA 的样式：圆圈左侧，名称及说明右侧，无独立边框，浅灰 hover／选中反馈。具体字段按用户指定设计：邮箱连接加密和证书验证使用 `SettingsRadioGroup` 的 `inline: true` 平铺模式，当前选项的说明通过动态 `helpText` 放在选项下方。平铺选项无边框，保留浅灰 hover／选中反馈；任意选项不能完整放入同一行时整组改为一列，空间恢复后重新横排。`radioGroupLayout.js` 基于实际文字、控件及间距测量，支持翻译、字体、条件显示和容器宽度变化，不重建输入节点。不自动替换尚未迁移页面的控件。
- `attrs.class: 'settings-row--wide'`：自定义复杂控件在 label 下方独占一行，默认铺满字段区。追加 `settings-row--bounded` 可使用与证书组件相同的宽度上限，窄屏随字段区收缩。
- 列表字段继续使用元数据生成的 `TagInput`，可配合 `settings-row--wide` 在标签下方编辑。边框状态及长标签的窄屏适配由公共样式处理，输入内容仍在回车或失焦时加入本地草稿。
- 名单字段指定 `component: SettingsListEditor` 和 `type: settings-list-editor`，传入 `el.title`、`el.description`、`el.placeholder`（用作列名及输入占位）。页面显示管理按钮，弹窗复用 SettingsListDialog/SettingsList：顶部为批量移除、搜索、刷新，表头为复选框、值、操作，每行提供移除。description 和示例通过标题旁的信息图标帮助展示，不再在正文顶部放 info alert。IP 黑／白名单传入 `batchActionType: danger` 与 `selectionTone: danger`，批量移除按钮及复选框选中／hover 使用危险色；锁定用户／IP 的解锁列表保持原主题色。没有底部取消／确认栏；这取代此前逐行输入框和末行加减按钮的方案。
- `SettingsListEditor` 第一数据行的复选框列留空，值列显示无边框的 Plus 图标＋快速添加，和表头及数据左缘对齐。整行 hover 浅灰并可点击进入输入，输入自身的文本选中和光标操作不触发重复进入。失焦或 Enter 校验并提交，成功后新条目排在第一条已保存数据；空白不提交，非法值或重复值在原输入框提示，失败保留输入，Escape 取消输入。`unique`/`itemKey` 对整份名单判重，包括等价 IPv6/CIDR，但不拒绝仅重叠的规则、不改写用户拼写。
- `SettingsDialog` 包装现有 `Dialog`，默认宽度 520px（可通过 `width` 覆盖），窄屏保留两侧边距。高度随内容增长，默认上限 640px（可通过 `maxHeight` 覆盖），同时不超过动态视口高度减去 32px；仅内容区滚动，标题与底部操作始终可见。`SettingsListEditor` 已使用它。新增设置弹窗沿用此组件，避免另设固定高度或叠加行列表滚动区；样式由专用 class 限定，不影响普通弹窗或创建／更新抽屉。
- 输入框旁的「发送测试邮件」「发送测试短信」「获取模型」「填入当前站点」等辅助操作使用 `<el-button link class="settings-field-action">`。图标与 `span.settings-field-action__label` 并列，整组可点击。默认与密码「清除」操作使用相同的次要文字色。悬停时图标与文字一起显示主题色，仅文字带下划线。按下时保持透明，禁用和加载时不显示下划线。
- 管理入口统一标记 `settings-manage-button`，由 `SettingsDataForm` 将圆角设为 `--list-corner-radius`（默认 4px），不改全局小按钮或弹窗按钮。 共享 `controlStyles.scss` 仅作用于已改版 SettingsForm、SettingsDialog 及 SettingsColorPicker 弹层：普通按钮文案使用 `font-weight: 600` 与 `--el-text-color-regular`，比字段 label 黑色浅一档，卡片管理和字段辅助操作保持 600；证书区域的更换证书、清除、重新选择、选择证书等内部次级操作和密码清除使用 400，不加粗。实现复用 `controlStyles.scss` 的 `font-weight: var(--settings-action-font-weight, 600)`，由证书编辑器容器及密码清除按钮设置 `--settings-action-font-weight: 400`，让内部次级操作继承。FormCard 的重置使用类似弹窗取消的普通带边框按钮，保持 `font-weight: 400`，允许共享按钮的 hover／按压背景反馈；其他明确的纯文本重置／恢复操作保留自身样式。默认／hover 保留现有配色，hover 保留原文字和边框色，仅让背景略加深，不突然高亮主题色；按钮和下拉选择仅在鼠标持续按下（`:active`）时使用比 hover 更深的背景，松开立即按鼠标位置恢复 hover／默认背景，不因 focus 或下拉展开维持按压背景，键盘焦点仍可见。实心 primary／danger 保留语义色背景与白字，hover／按压加深相应背景，禁用态不变。密码清除仍为仅文字下划线、不加 hover／按压背景的例外，危险行移除原反馈及真正的链接样式不改，不影响其他页面。同文件统一普通文本／密码／数字输入和 textarea 的 hover：边框、背景均不变，仅保留文本光标；focus 的主题边框／白底及 invalid、disabled 状态仍按原规则。单选下拉等 select 悬停仅加深背景，边框不变；点击、聚焦或展开也不显示主题色高亮边框，复用 `inputModality`，仅键盘操作显示独立 focus-visible 外轮廓，鼠标操作不高亮边框。
- `SettingsDialog` 内按钮统一使用 `--list-corner-radius`（默认 4px）圆角，包括取消、确认。内容区与底部使用同一个响应式左右边距变量；普通滚动弹窗的 body/footer 均保留相同 scrollbar-gutter，让确认按钮右边缘与 IP 行加号右边缘对齐。内部独立滚动的 contained 弹窗不叠加外层滚动条留白。
- 新名单弹窗复用已锁定用户／IP的排版：SettingsListDialog 标题 17px，SettingsList 数据 13px、表头及按钮 12px。SettingsDialog 的 `description` 与富内容 `#help` 统一放入标题右侧 i 图标的帮助浮层，支持 hover、键盘与触屏访问；帮助浮层以所属弹窗宽度为上限，左右边界约束在弹窗内并保留约 16px 内距，窄屏随弹窗缩窄、内容自然换行，不从弹窗边缘溢出。水印、IP 黑白名单、弱密码及导入导出等解释性说明不再占正文顶部。校验错误、导入结果及风险确认正文仍在原位置，Tab 页提示不受影响；后续弹窗复用此约定。说明中的占位符或操作名用 `SettingsDescription`（`text`、`highlights: string[]`）安全地按字面量分段，匹配项使用浅灰背景、4px 圆角并继承文字字体，不把整段说明变成提示框；标记已提供强调，不再给文案额外包引号。`SettingsDialog.descriptionHighlights` 透传到帮助内容，富内容仍可使用 `#help`。
- 应用入口统一安装 `inputModality`，`SettingsDataForm` 和 `SettingsDialog` 共用同一份输入状态，包括传送到 body 的嵌套弹窗。鼠标或触屏操作后，范围内的按钮、链接和可点击文案不保留焦点外框；Escape 及搜索框等文本输入不切换为键盘导航。Tab 或文本区域外的键盘导航恢复原生 focus-visible 提示。保留实际焦点、正常边框和 hover，不调用 blur，不修改弹窗焦点恢复。后续设置页面及弹窗沿用通用组件即可继承此行为，不在业务按钮复制焦点补丁。
- 数量链接的下划线在 hover 前后保持相同细线，不额外叠加或加粗。
- 非分页弹窗左下角总数为全部已保存条目，不受搜索影响，不再放在标题后。搜索只筛选显示，`emptySearchText` 可传业务无匹配文案；单项／批量移除按稳定 ID 构造完整名单，保留被筛选隐藏的其他项。移除按钮 hover 使用主题淡红背景、红色文字及边框。`saveImmediately: true` 时每次新增／移除调用 context.saveFields，仅保存对应 field，成功才更新名单；失败保留原行及选择。默认非即时模式仍只发出 change，供其他消费者进入页面草稿。保存、刷新互斥，防止 blur 与紧随其后的点击生成相互覆盖的数组请求。
- 说明中的数量用 `SettingsCountLink`：传入 `messageKey`、数值 `count`、`actionLabel`、`disabled`，监听 `open`。通过 `I18nT` 的 count 插槽保持各语言词序，译文不再在 `{count}` 两侧加空格；组件提供左右各 1ch 点击留白及 3ch 最小宽度，多位数字自然增长。使用蓝色下划线原生 button，因此支持键盘且不会导航或提交表单。未知数量用普通占位符，0 仍可点击。
- 登录限制的用户/IP/白名单/黑名单通过 `helpTextFormatter` 渲染数量链接，`helpText: ''` 避免重复；`fieldsMeta.el.ref` 获取已有管理控件实例，链接调用与管理按钮相同的 `onOpenDialog` 或 `openEditor`，不创建额外弹窗或请求。链接权限和禁用态与管理按钮一致；锁定管理仍受未保存变更保护，白/黑名单编辑器沿用可编辑自身草稿及确认即时保存的行为。数量只在已确认解锁或保存后更新，弹窗未保存修改不计入摘要。
- 系统设置通过 `leaveGuard.js` 统一确认离页。页面页签等待路由确认后再切换，避免先销毁表单。当前 tab 内的独立弹窗可正常打开、取消、通过 X／Escape 关闭或提交，不受旁边 FormCard 草稿影响；仍遵守弹窗自身的未提交输入、校验及 pending 关闭保护。普通按钮及 `settings-row--action` 不作为离页边界。
- `fieldsMeta.FIELD.persist: false`：辅助操作字段不参与变更比较，也不进入设置 PATCH。查看类组件还应隔离表单模型与 input/change 监听，避免将弹窗开关、搜索或表格选择等事件写入配置。不要只在 `cleanFormValue` 删除辅助字段，否则仍可能产生无法保存清除的伪草稿；真实配置字段即使只读或禁用也不能自动排除。
- “已锁定的 IP”使用 `BlockedIPList` 的轻量搜索、复选行和单项／批量解锁操作，弹窗复用 `SettingsListDialog`。渲染全部筛选结果，在 640px 及动态视口高度上限约束下由弹窗内容区连续滚动；不使用分页、每页条数选择或条数记忆。“全选筛选结果”仅作用于当前筛选结果，搜索变化仍保留已选项；选择键使用原始 IP，刷新后清除已不存在项；状态与页面配置模型隔离。
- `dividers: ['FIELD_NAME']`：在指定字段前放置公共 `SettingsDivider`。卡片标题下保留实线，卡片内部的字段分组和展开区使用虚线区隔。普通字段间默认没有分割线；不要指定分组首字段，它的前置插槽用于卡片标题。
- 分割线及字段前后插槽跟随字段的 `hidden`、`enableWhen` 和折叠状态显隐，避免条件字段隐藏后留下孤立分隔线；卡片内所有字段隐藏时，整张卡片同步隐藏。
- `dividers` 也支持 `{ field: 'FIELD_NAME', title: 'TitleKey', description: 'OptionalHelpKey' }`，用公共 `SettingsDivider` 在同一卡片内显示分组标题及可选说明。title／description 为 i18n key；标题采用低于卡片标题的 h4 层级，和下一字段保持紧凑间距。字段隐藏时其分组标题也隐藏；普通字符串分割线保持原有样式。单独使用 `SettingsDivider` 时 title／description 接收最终文本。
- 显式设置 `fieldsMeta.FIELD.helpText: ''` 可隐藏后端字段说明，供自行展示说明的业务控件使用。其他字段继续使用原元数据。
- `fieldsMeta.FIELD.helpText` 也接受同步函数 `(fieldValue, formValues) => string`，用于显示随页面值变化的摘要，例如名单用途和配置项数；弹窗内尚未确认的编辑不影响摘要。登录限制的 IP 名单页面在确认保存成功后更新用途和数量摘要，具体填写格式保留在弹窗内。
- 已迁移 `SettingsForm` 的字段说明由 `SettingsFormRenderer` 的 `help-text` 插槽统一组合，复用已导出的 `SettingsFieldHelp` 与 `fieldHelp.js`，自定义字段也可复用。后端 serializer 的 `help_text` 仅保留简短说明；前端 `fieldsMeta.FIELD.helpText` 是常显摘要，`helpDetails` 存放完整详情，两者均支持最终文本或 `(value, form) => string`。摘要可来自后端元数据，当前迁移字段也提供中英文摘要以兼容旧后端；只有详情而无摘要时仍显示内容。`helpSummary` 仅保留为显式摘要／旧长 helpText 的兼容覆盖，新配置优先使用 helpText＋helpDetails。展开后保留摘要与“收起”这一行，下方间隔 6px 显示经 `v-sanitize` 处理的完整详情；“更多／收起”继承说明灰色，带细下划线和共享展开图标（收起向右、展开向下），不使用蓝色链接。“允许的 MFA 方式”选项下方的主说明与保留失效选择提示合为同一段自然换行，仅存在失效选项时附加条件提示，不强制分段。
- 没有可用显式摘要时保留旧长说明的自动折叠 fallback（仅有详情时也可复用）：CJK 每字权重 2、其他字符 1，总权重大于 220 才尝试完整句子、其次分句，无安全摘要则显示全文。允许 br／p 等结构性 HTML；含 a／button／input 等交互内容时不自动折叠，显式 summary 可指定折叠。`collapsibleHelp: false` 禁用折叠；`!` helpText 警示及 formatter 输出不进入折叠，旧页面不受影响。
- 可透传现有 `id:<字段>`（前）、`$id:<字段>`（后）、`section:<分组首字段>` 插槽。分组首字段的 `id:` 插槽覆盖整张卡片标题区，使用时自行保留必要标题语义；其他卡片继续使用默认标题区。

### 保存和副作用

- `SettingsForm` 默认 `saveMode: auto`：普通卡片开关／选择项完成变更后立即提交，数字和普通文本在失焦或 Enter 后提交，IME 组合输入不触发 Enter 保存。`saveStrategy.js` 复用验证和局部保存，invalid／未变更不提交，失败保留草稿并提供局部重试。分组 `formCard: true` 改为该卡片手动保存／重置；`SettingsFormDialog` 显式 `saveMode: manual` 仍由弹窗确认。此规则替代“全部字段由底部保存条统一提交”，不自动改造未接入页面。
- 列表弹窗统一使用 `SettingsListDialog`，独立列表可用 `SettingsList`。数据、列和操作均由调用方提供；完整 API 见下方“通用列表弹窗”。`pendingIds` 只影响目标行，搜索和其他行的选择保持稳定。异步请求、权限查询、分页汇总、成功提示及确认后增删由业务层负责；失败保留原行和选择。
- 锁定管理采用“常驻操作 · 紧凑表格”：`SettingsListDialog` 包装 `SettingsDialog`，统一 560px 宽度、4px 圆角、轻阴影、无计数的标题和底部左侧总数，保留 640px／视口高度上限。有数据时按内容自然增高，不再使用 480px 最小高度；滚动区域外固定保留 44px 底部留白，约一行高度。大量数据仅在名单内滚动，留白始终可见。实际空态以 260px 为最小高度，随操作栏、表头和列表内容区的居中文案自然增高，底部同样保留 44px，整体不超过视口可用高度。传入 `title`、`total`、`empty`，其中 `empty` 只在加载完成、无错误且名单为空时设置；总数为完整名单数量，不随搜索缩减，实际为空时隐藏总数。该组件固定 `bodyScroll: false` 且无底部按钮，由 `SettingsList` 内部视口连续滚动，整个 thead 作为独立层叠上下文吸顶并保持不透明，行复选框不可覆盖或命中表头全选；普通设置弹窗保持原有行为。实际记录为空时仍保留批量解锁、搜索、刷新、分割线和表头，列表内容区域居中显示“暂无已锁定用户／IP”；无可选项时禁用批量解锁和全选，刷新继续可用。此规则替代此前仅显示空态文字的方案。搜索未匹配显示对应无匹配提示，加载和失败分别显示状态，失败时可刷新重试。
- 顶部左侧常驻主题色“批量解锁”，没有选择时禁用，禁用态复用列表“创建”按钮在全局组织下的原生 primary disabled 样式，不单独覆盖为灰底；选中后按钮内显示数量；不另放选择摘要或清空选择 ×。右侧是约 190px 的搜索框和 28px 无边框刷新图标按钮；内容宽度不超过 420px 时固定两行，第一行批量操作，第二行搜索与刷新，搜索框撑满剩余宽度。全选放在表头第一列，与每行复选框垂直对齐。用户表格按“姓名 → 用户名 → 解锁”排列，IP 表格按“IP → 解锁”排列；用户名保留完整真实值，姓名为空时回退用户名。逐行解锁按钮在末列，单项解锁和勾选互不触发。顶部按钮与搜索框共用 28px 高度变量，按钮左右内边距 10px；刷新图标采用列表工具栏的透明背景、无边框样式，hover／active 显示浅灰底色；逐行解锁按钮缩为 26px 高、左右内边距 8px；均为 4px 圆角，粗指针设备保留 44px 触控高度。操作列表头水平居中。功能按钮下方、表格表头上方增加同表格宽度的分割线，包含原生滚动条预留宽度；工具栏也使用相同 gutter，让刷新按钮右侧与分割线及表格右端对齐。最后一行下方也有底线。表头和数据单元格上下内边距为 6px、左右 8px，普通单行更紧凑，长文本及移动端堆叠用户信息仍自然增高；行使用细分隔线和浅灰悬停／选中效果，窄屏姓名与用户名内部不加分割线。内容宽度不超过 420px 时，姓名和用户名在同一数据区上下排列，复选框及右侧操作与第一行文字对齐，长标识符可换行，避免横向滚动。搜索占位文字保持简短，完整范围保留在 title 和 aria-label。
- 登录限制的“已锁定的用户”放在用户锁定时长后，采用与已锁定 IP 相同的 `persist: false` 和独立数量事件，入口不因其他 FormCard 草稿而受阻。`BlockedUsers` 使用 `oid=root` 和 `is_login_blocked=true` 查询因登录或 MFA 验证失败而锁定的现有用户。两种锁定同时生效时，同一用户只计一次。查看和解锁分别需要 `users.view_user` 和 `users.change_user` 权限。初始只取数量，打开弹窗后逐页取完整列表。用户解锁 API 同时清除登录和 MFA 锁定。批量操作保留失败项，成功后就地更新数量，不进入设置 PATCH。

- 默认 `PATCH`，接口必须支持部分更新，并正确处理被省略的联动字段。页面只发送与最近成功保存值有差异的字段，失败保留草稿。
- `numericFields` 指定数值比较字段（例如 `30` 和 `'30'` 等价）；`unorderedFields` 指定顺序不影响含义的标量选项数组。不要将有序列表加入 `unorderedFields`。
- `cleanFormValue` 仍接收完整草稿的副本；组件随后提取差异，再调用 `performSubmit`。保留原有后端校验、字段校验和必要的清理逻辑。`performSubmit(payload)` 可适配请求，返回 Promise 和已确认的字段值对象。
- `saveFields(values)` 是自动保存、FormCard 保存及弹窗独立保存共用的局部提交入口：只比较和提交传入字段，`cleanFormValue` 收到已保存配置加本次修改的完整副本，其他草稿不参与请求。共用 `persistChanges`、权限／并发状态、成功提示和基线更新；失败交给调用方保留输入并显示错误，不能先把失败的弹窗内容写入页面草稿。通过 `SETTINGS_EDITOR_CONTEXT` 的 `saveFields`、`isSubmitting()`、`canSubmit()` 接入。
- 每次保存持有独立快照；响应只确认该次提交的字段，保存期间的新编辑不会被覆盖。同一字段继续编辑也保留。取消恢复最近成功保存的值。
- 页面的成功后副作用使用 `afterSave(response, changes, vm)` 或 `@submit-success`。它们在公共基线更新之后执行。不要沿用 Generic 的 `onSubmit`／`onPerformSuccess` 覆写保存链；`SettingsForm` 自己管理这条链以避免丢失草稿保护。
- 自动保存失败保留字段草稿和局部错误／重试入口，FormCard 保存失败保留卡片草稿及字段错误，独立编辑器自行展示错误并保留输入。显式全页手动提交继续使用 `onPerformError`。成功提示本地化的更新成功，不重新请求整表、不重建表单或跳转路由。
- 系统设置中手动提交的表单有修改时，每次切换页签、菜单、搜索跳转或浏览器前进／返回都要确认离页，同一次跳转的默认页签重定向只确认一次。设置侧栏通过 RouterLink 发起导航，确认前不改写地址。「继续编辑」、关闭弹窗或 Escape 均保留当前修改，定位到有修改的操作区。即使没有继续改动，再点同一菜单也要重新确认。「放弃并离开」只在跳转成功后撤销未提交的修改，返回缓存页也不会恢复这些输入。刷新或关闭浏览器沿用原生提示。底部「取消」撤销本次修改并留在当前页面，「恢复默认」仍是单独的操作。字段失焦时按各自规则校验，提交时校验当前卡片；必填项缺失时，提示紧跟操作按钮。取消或手动改回原值后可直接切页。弹窗的确认及普通卡片的自动保存沿用各自的校验。
- 仅显式启用的旧版浮条按实际吸附状态调整宽度：吸附在视口底部、悬浮于卡片上方时左右内缩 16px（窄容器 8px），回到正常文档流时与卡片整体等宽，短页也等宽。以正常流锚点与实际位置差判断，不按滚动末尾判断。宽度平滑过渡，高度和占位稳定，窄屏提示省略、按钮同行，尊重减少动态效果并清理监听。
- 正常卸载及 `KeepAlive` 的失活会解除保护。若页面只通过 `v-show` 或类似方式隐藏，传入 `:active="当前页面可见"`，避免隐藏页面拦截其他操作。
- 弹窗型字段编辑器通过 context.js 的 SETTINGS_EDITOR_CONTEXT 接入，保留注册清理、失活关闭和模型事件隔离。当前 tab 内所有独立弹窗（包括查看／解锁和名单编辑）均不受其他 FormCard 草稿影响；名单操作仍只提交所属字段。快速添加尚有内容或请求未完成时禁止遮罩／Escape 直接关闭；右上角关闭可放弃尚未提交的输入，请求进行中则所有关闭路径都阻止。

`SettingsCard` 和 `SettingsSaveBar` 也可单独使用。Card 的 `title`／`description` 接收最终文本；SaveBar 接收 `dirty`／`pending`／`canSubmit`，发出 `save`／`reset`，暴露 `highlight()`／`clearFeedback()`。单独使用 SaveBar 时，由调用方管理草稿保护，并提供 `container: settings-form / inline-size` 的祖先及合适的滚动容器；完整页面优先使用 `SettingsForm`。

### 会话安全接入

会话安全左侧为会话时长和会话协作卡片，右侧为一张水印设置卡片。水印总开关在上方，其下直接接内容字段，不加分割线；仅在内容与外观配置之间保留一条普通分割线，不显示二级标题。保留卡片总标题及说明。保留原有许可证控制，仅有有效许可证时显示自定义水印内容及外观；Web 和客户端登录策略仍由各自页面管理。

- `createSettingsNumberField` 支持省略 min 或 max，用于后端没有相应范围限制的整数字段；仍校验非空整数，页面传入 `SettingsForm.Integer` 文案。不要自行给水印尺寸或角度增加后端没有的限制。
- `SettingsTextEditor` 接受 value、field、disabled、已翻译 title／description、可选 descriptionHighlights 及 variables；水印传入 `['${key}', $t('SettingsForm.ViewVariables')]`，使中英文按对应译文匹配强调，显示通用管理按钮，通过 SettingsDialog 编辑文本。确认修改后 await editor context 的 `saveFields({ [field]: draft })`，成功才关闭；失败保留弹窗、输入和错误。不向页面 emit 未确认草稿，也不要求再次保存页面。取消／关闭不写回，有修改时禁止遮罩或 Escape 关闭，请求期间禁止关闭。其他字段草稿保持不变；没有变量时隐藏查看变量入口。
- `SettingsVariableInput` 使用多行 `SettingsInput`，接受 value、disabled、label、variables（name／label／default）、已翻译 description 及 autosize（默认 2～5 行），发出 input。“查看变量／收起变量”复用 `color-link` 链接蓝色，保留 1px 细下划线；变量单元格复制链接原样保留。入口放在内容输入框下方右侧，与输入框右边缘对齐，不覆盖输入区内文字；解释性 description 由所属弹窗的标题帮助展示。入口控制下方的只读 `SettingsList`，不再打开嵌套弹窗。列顺序为名称、示例值、变量；变量列直接显示完整的 `${变量名}` 占位符，显示值、复制结果和 aria-label 一致，共用 `formatVariable(name)`，不修改变量原始 name。变量单元格整块区域（包括空白处）均可点击复制该占位符；保留原生按钮的键盘操作，避免重复触发。列表保留左右细边框，窄屏按相同顺序堆叠；通过 `maxVisibleRows: 4` 最多显示四条数据，超出后仅列表内部滚动。编辑弹窗最大高度 560px，且不超出可用视口，底部按钮固定。每次重新打开编辑器默认收起，展开、收起与复制不改变草稿。
- `SettingsColorPicker` 以 value/change 接入，支持 predefine 及透明度；颜色确认后交给所在表单策略处理，普通卡片自动保存，FormCard 保留待该卡片提交。实例独立浮层 class 注册所属关系，失活关闭、卸载解除注册；指针和键盘焦点沿用 inputModality，仅影响本组件。
- 多行文本框沿用 SettingsInput 的圆角及单层 1px 错误边框。水印变量内容和示例由页面提供，共享组件不包含水印配置名或 API。
- 水印配置在 `afterSave` 中只同步本次保存成功的水印字段到 Vuex，优先使用响应值。控制台水印随开关、控制台内容和样式更新，单独保存资产会话内容不重绘控制台水印。

- `SettingsList.maxVisibleRows` 为可选的非负整数，默认 0 不限制行数。启用后按表头和前 N 条记录的实际高度计算滚动区上限，兼容多行内容、语言切换与窄屏堆叠，同时遵守原有视口高度上限；不分页、不隐藏数据。已有名单和弱密码列表默认行为不变。

## 后续扩展

新页面出现不同控件或更复杂联动时，先补充该页面的配置或业务组件。涉及共同布局、反馈或保存交互的需求，调整本目录并回归所有已接入页面；不要再为每个页面复制一份卡片和保存条。

保留一个平面表单模型。`SettingsDataForm` 克隆原 `DataForm` 时保留 SFC 的 scope id，`SettingsFormRenderer` 显式继承原 renderer 的 `setup`；修改这两处时需验证字段注入、错误定位、reset 基线和 scoped 样式。

- `refreshFields(names)` 通过 GET 设置接口只同步指定持久字段和保存／重置基线，返回已确认值字典；保留其他字段草稿及请求期间的新编辑，不重建表单或触发保存成功副作用。通过 SETTINGS_EDITOR_CONTEXT 透传，刷新与所有保存入口互斥，失败／缺失字段不修改原基线。
- SettingsList 可传 actionLabel、batchActionLabel、actionTone=danger；默认不展示行操作或批量操作，解锁等文案由业务提供；quickAdd/quickAddLabel 和 #quick-add 插槽启用首行添加入口，@add 通知进入输入。快速添加不参与全选或搜索结果；clearSearch() 只清搜索、不清选择。SettingsListDialog 在非分页时于底部左侧显示完整总数，showZeroTotal 可显示零总数；分页时仅保留现有分页总数，不额外重复。description 为标题信息图标内的可选纯文本说明，`#help` 提供富帮助内容。
- 新增成功后，SettingsListEditor 将条目放到首位，再调用 `SettingsList.highlightItem(id)`：仅该条目的主文案使用主题高亮色，保持 1 秒后用 600ms 渐渐恢复正常文字色。已有行、刷新和失败请求不触发高亮。连续新增按 ID 独立计时，删除条目、关闭或卸载时清理；尊重 reduced-motion 设置，不使文字本身消失。

- 所有 IP 主文本使用与已锁定用户“姓名”列完全相同的默认字体、常规字重和颜色，取消 IP 专用等宽字体；新增高亮结束后回到这一共用样式。
- SettingsListDialog 接收 visible/loading：初次读取完成后再显示弹窗，避免复选框从禁用闪成可用；已锁定用户／IP及黑白名单入口在等待时仅标记 aria-busy，不通过临时禁用或短暂插入 loading 图标改变入口外观；首次空态／错误态照常展开。已经打开后的刷新保留弹窗和列表 DOM，关闭后重置首开状态，失活时不允许延迟响应弹出窗口。
- 列表 viewport 最大高度 404px，窄屏为 min(404px, 38dvh + 84px)，比此前缩短方案增加约两行；短名单仍按内容自然收缩，底部始终保留原有 44px 空白。

- 将长期权限禁用和临时请求防重分开：`SettingsListEditor.isDisabled` 只表示权限；`pending` 继续负责请求串行化、阻止重复打开／读写。不要因一份名单请求而改变本入口及另一名单数量链接／管理按钮的禁用颜色或尺寸。`SettingsList.actionsPending` 只阻止新增、移除及刷新等冲突操作；单行请求只标记目标 pendingIds，其余复选框与快速添加保留原样，搜索、选择、滚动及 DOM 保持稳定，失败不清除行或选择。后续功能沿用这一规范。
- 快速添加的图标和文案使用 12px，低于普通数据行的 13px；Plus 图标加粗描边，文案保持常规字重。

- 快速添加：回车验证并保存成功后，将新项置顶，清空原输入框并保留输入框／焦点以便连续录入；失焦提交成功后才收起。空白回车不提交且保留输入，空白失焦收起；校验／保存失败保留草稿和错误。创建期间只读，不禁用输入框，避免产生额外 blur；回车请求中用户主动失焦时，完成该单次请求后收起，不重新抢焦点。


## 通用列表弹窗

后续设置页优先直接使用 **`SettingsListDialog`**，不用再手动拼弹窗和表格。它组合 `SettingsDialog`（基础弹窗）与 `SettingsList`（可独立使用的列表）。已锁定用户、已锁定 IP、白名单及黑名单都已接入。旧 `SettingsLockDialog` / `SettingsLockList` 只保留兼容转接，不维护自己的样式。

普通设置弹窗（例如弱密码导入、导出）使用 `SettingsDialog`，沿用全局 4px 弹窗圆角，使用轻阴影、17px 标题和响应式头部。SettingsDialog 与 SettingsDataForm 复用 inputModality，鼠标激活后关闭弹窗（包括 Escape）不会留下按钮／链接焦点描边，Tab 和键盘导航仍显示焦点；不要再为单个入口调用 blur 或单独追踪输入方式。列表特有的总数、内部滚动、底部留白继续由 `SettingsListDialog` 管理，避免为业务弹窗复制整套外观。

### 数据与行为接口

| 配置 | 含义 |
| --- | --- |
| `v-model:visible`、`title` | 弹窗开关和已翻译标题 |
| `items` | 默认传完整的业务数据数组；远程分页时传当前页数据；共享层不修改数组、不请求接口 |
| `rowKey` | 唯一且稳定的字段名（默认 `id`）或 `(item) => key`；不要用行下标 |
| `columns` | `[{ key, label, width?, align?, muted?, mobileLabel? }]`；支持任意列，label 为已翻译文本 |
| `searchFields` | 要搜索的字段名数组，默认搜索可见列，仍可搜索不显示的字段。普通本地搜索聚焦时按此顺序提示最多两个列名，超过两个追加 `...`。远程搜索和自定义筛选沿用业务传入的提示。 |
| `filterMethod(item, query)` | 可选的自定义本地筛选；query 已去两侧空白并转小写 |
| `rowLabel(item)`、`rowDisabled(item)` | 可选的无障碍名称和永久不可操作判断；后者默认读取 `item.disabled` |
| `total`、`showZeroTotal` | 非分页弹窗底部左侧的完整总数，默认 `items.length`，可显式提供；搜索不改变它，零默认不显示 |
| `selectable` | 默认 false；开启后显示全选和行复选框，跨搜索保留选择 |
| `reserveSelection` | 默认 false；显式开启后跨页保留已选 ID 和条目，缓存仅保存已选项目。表头全选／半选仍只针对当前页，批量操作及其数量包含全部跨页选择 |
| `selectionPending` | 默认 false；后台切页／搜索期间阻止全选、行选和行点击切换，同时保留复选框原有颜色、尺寸和 Tab 焦点；不替代权限禁用 |
| `selectionTone` | 默认 default；显式 danger 时表头全选、半选和行选中的复选框及未选中时的悬停边框为危险色，权限禁用样式保持不变；与行操作 actionTone 独立 |
| `showSearch`、`showRefresh` | 默认 true，可分别关闭 |
| `remoteSearch`、`searchDisabled` | 默认 false；远程模式只发出查询事件，不再对已加载项目做本地过滤；编辑草稿期间可单独禁用搜索 |
| `hasMore`、`loadingMore` | 默认 false；未开启 pagination 时，滚动接近底部或点击“加载更多”发出加载意图，追加期间保留现有项目 |
| `pagination` | 默认 false；显式开启才渲染标准分页页脚，不影响现有锁定用户/IP及黑白名单的连续滚动 |
| `currentPage`、`pageSize`、`pageSizes` | 受控页码、每页数量及可选数量，默认 1 / 100 / [20, 50, 100]；共享层不切分数据 |
| `paginationTotal` | 当前筛选条件下的匹配总数，默认 0；分页沿用此总数，不额外显示完整名单 total |
| `paginationDisabled` | 草稿等业务状态需要阻止切页时传 true；列表读取、操作请求期间自动阻止分页 |
| `actionLabel`、`batchActionLabel` | 默认空，不渲染对应按钮；批量操作还需要 selectable |
| `actionTone` | `default` 或 `danger`，控制行操作的悬停样式 |
| `batchActionType` | 默认 `primary`，可传 `danger`；独立控制批量按钮类型，`SettingsListDialog`／`SettingsListEditor` 透传 |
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
| `notice` | 表格上方状态／校验错误／操作结果；解释性说明使用标题 `description` 或 `#help` |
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

密码安全的弱密码库使用远程搜索和显式分页，默认每页 100 项，避免将大型字典一次性读入和渲染。通过 reserveSelection 跨页保留选择，切页或每页数量变化时保留已确认页和选择，GET 成功后再一起更新页码和数据；失败保留原页和选择。表头全选／半选只作用于当前页，批量数量和操作包含全部跨页已选项；查询条件变化时可显式清空选择，确认删除后仅 removeSelection 删除成功的 ID。标题不再显示总数，底部仅保留分页的筛选匹配总数，不额外显示完整字典计数；分页数学含义不变。现有锁定用户、锁定 IP 和黑白名单不启用分页，保持原有连续滚动。业务组件负责请求序号、即时新增／修改／移除、仅按选中 ID 批量移除以及独立数量更新。进入快速添加前清除远程筛选并返回第一页，确保新增项置顶且分页偏移正确。行内编辑期间保护输入，失败保留草稿；操作不进入页面设置 PATCH。

导入／导出使用 `SettingsDialog`，保留 CSV／XLSX 接口、模板、权限和服务端导出限制。导入每个 HTTP 请求最多发送 5000 项，后端按 500 项分段写入 SQLite，同一请求仍为一个事务；带索引错误的 HTTP 400 表示整批均未提交，保留错误项并仅重新提交其中合规的子集，不能提前把这些项计为成功。导入显示进度，点击停止后完成当前批次再暂停，继续时只处理失败及尚未执行的项目，成功项不重复导入。

重复项按后端逐项响应的 `code: unique` 识别，不匹配本地化错误文案。文件内重复及字典已有项目单独计入“重复 N 项”，不计为导入成功或失败，不进入重试队列及失败报告。停止／继续及重试时累计重复数量，重新选择文件或重新打开导入弹窗时清零；其他校验及请求失败仍保留原因供重试和下载。全部处理完且无失败项时提示“导入完成”，包括全部为重复项的情况；存在待处理或失败项时不提示完成。失败文件修改密码后可直接重新导入，保留序号和原因列；render-to-json 仅返回密码列用于后续校验和保存。

完整 failedRows 保留为重试和 CSV／XLSX 报告数据，不在弹窗中展开长失败列表；结果摘要内的“导出失败项”链接直接下载，自动沿用上传文件的格式：CSV 上传生成 CSV 报告，XLSX 上传生成 XLSX 报告，识别扩展名时忽略大小写，不再弹窗选择格式。普通字典导出的格式和范围选择仍独立保留。点击后向 import-errors 发送全部失败项 `{ format, rows: [{ row, password, reason }] }`，下载对应扩展名的文件；row 为解析后条目的序号。CSV 延续现有 UTF-8 BOM 与公式／前导零文本的单引号保护，XLSX 使用文本类型保留原值。选择的导入文件名放在“选择文件”和模板链接这一行的下方，最多显示两行，title 提供完整名称。下载导入模版采用紧凑文字组“下载导入模版 (CSV / XLSX)”，格式链接与括号、分隔斜杠保持为一组，与左侧文案留小间距，整体左对齐，点击对应格式直接下载，不弹窗，格式独立于当前上传文件及普通字典导出选择。报告链接与模板链接统一使用 12px 的 `settings-dialog-link`，默认细下划线，hover 不出现背景框；失败项导出增加 `settings-dialog-link--danger` 使用红色，模板链接保持蓝色。

### 统一维护与回归

快速添加的默认 Plus 图标、文字、整行激活和键盘入口由 `SettingsList` 统一维护。调用方传入 `quickAddLabel`，仅在编辑状态下提供 `#quick-add` 插槽，不再复制默认入口。快速添加及行内编辑的输入容器使用 `settings-list__entry`，复用满行宽度、紧凑高度、圆角和单层错误边框；输入值、校验、Enter／blur 保存和请求防重仍由编辑器或业务组件负责。

外框、标题、总数、宽高、底部留白改 `SettingsListDialog.vue`；工具栏、动态列、行高、图标、选择及移动端排列改 `SettingsList.vue`；普通标量列表的连续录入、重复校验、即时单字段保存改 `SettingsListEditor.vue`。搜索框不带前置放大镜，刷新使用与通用列表相同的 `Widgets/Icon` refresh SVG。`search-actions` 中的导入、导出等图标放在搜索和刷新之间，最右侧始终是刷新；窄屏与搜索框一起换到第二行，搜索框自适应剩余宽度。分页页脚按需出现，在分页控件上、下各放一条分割线；两条线及分页控件均使用与表格单元格相同的内容宽度和滚动条 gutter，不贯穿弹窗内边距。分页上方分割线与最后一行之间保留间距，分页下方仍保留弹窗底部留白；窄屏将总数／每页数量和翻页按钮分组换行。通用请求错误置于 notice 提示之后、工具栏之前，位于表格滚动区域外，不插在表头上方。

修改共享层后检查四个现有弹窗，以及一个不含用户/IP语义的多列示例。保留：局部 pending、不闪动的入口与复选框、稳定行 ID、筛选保留选择、失败不丢草稿、Enter 连续添加／blur 收起、键盘焦点、首开门控和失活取消，以及窄屏无横向溢出。

- `SettingsListEditor.examples` 接受通用 `{ label, value }[]`，由页面提供已翻译分类和示例值。说明与示例放入弹窗标题的 `#help`，支持换行；默认仅显示说明和紧接说明末尾句号的行内“查看示例”（常驻细下划线），空间不足时自然换行，展开后显示分类示例列表，重新打开弹窗恢复折叠。窄屏示例上下排列，展开说明限定高度并可滚动，保留数据列表空间。IP 黑白名单由 AuthLimit 提供 IPv4/IPv6 地址、CIDR 网段、地址范围和 `*` 示例；简短说明使用不带手动换行的一段连续文案，同时告知每次添加一项、按回车保存后继续添加，窄屏按可用宽度自然换行。不要将 IP 语义写入通用编辑器。

- 证书组件通过可选的 `clearCertificate(context)`、`clearDescription(context)`、`clearConfirmText(context)`、`inactive(context)` 接入业务，`description/savedDescription/accept/maxBytes` 控制展示与文件约束。确认清除使用 `SettingsDialog`，确认后立即执行清除回调，失败保留摘要与弹窗，成功不再生成空文本草稿。组件不包含邮箱 URL 或验证策略。可选 `required` 接受布尔值或 `(context) => boolean`，缺少证书时在提交或发送测试时显示必填错误。业务字段通过 required／isEmpty 声明必填条件与空值判断。真实解析失败仍正常显示，不作为延迟必填提示隐藏。
- `SettingsForm.runFieldAction({ fields, perform })`（也通过 editor context 暴露）处理独立提交命令。`perform(savedValues)` 返回指定字段的已确认值；与页面保存／刷新互斥，失败不推进基线，成功只更新列出的字段，以原已保存基线比较当前值，保留已有与请求中草稿。统一显示更新成功，并更新重置基线。`SettingsForm.getValues()` 是读取当前表单值的公开方法；editor context 同样提供 `getValues()` 供控件读取草稿副本，并通过 `validateFields(names)` 复用 `validateSettingsFields` 进行局部校验而不提交或推进基线，调用方无需穿透内部 ref。`refreshFields(names, { preserveDrafts: true })` 经页面 `afterGetFormValue` 规范化后刷新指定基线，保留已有草稿；默认刷新行为不变。
- 邮箱清除调用 `POST /api/v1/settings/mail/certificate/clear/`；确认后只删除已保存证书及文件名，保留当前证书验证模式，包括 `custom_ca`，不自动切换到系统信任库。清除成功只同步证书及文件名的已确认值，保留其他已有和请求期间产生的草稿；失败不推进基线。清除后的字段显示仍按现有隐藏条件判断，不额外强制展开编辑区。已有证书和未完成草稿即使暂未启用，也保留管理入口。SMTP 启用连接加密且选择自定义 CA 时必须有已保存证书或成功解析的有效替换草稿；缺少时在提交或发送测试时提醒；不在刚切换自定义 CA 或初显时立即报错，清除仍不切换加密／验证选项。后端只在涉及连接配置的部分提交中要求补全证书，无关服务器／密码字段的部分保存仍允许。
- 邮箱端口传入 `width: 'calc(10ch + 24px)'`（当前字体下约 98px），仅调整该字段的显示宽度；`showControls: false` 仅隐藏本字段的原生加减按钮。使用必填整数范围 1–65535，并校验 1–5 位十进制数字；不接受小数、科学计数法或超长数字。通用数字组件默认尺寸与加减按钮保持不变。

邮件服务与短信、公告共用 SettingsForm 的默认布局：全宽白色背景内的表单居中，最大宽度 1000px，标签置于控件上方，小屏随可用空间收缩，正常流操作区与悬浮时保持同一字段列范围。tab 的邮件服务标题保留，内部 FormCard 省略重复标题及整体描述，基本配置、安全配置、邮件测试分区标题仍显示。邮件服务的文本框、密码框和测试收件人输入框最多占 580px，CA 证书使用共享证书组件的宽度，端口等数字保留紧凑尺寸。通知模版目录使用 `surface: false`、`insetContent: false`、`alignment: start` 和 `maxWidth: 100%`；移除外层白色底板，内容靠左限宽、不加额外内边距，与顶部提示左边缘对齐，仅各张卡片保留白底和浅边框。分类标题独占一行且不加分割线，卡片不缩进并按容器宽度自动排列，列数不设上限，大屏单张宽 360px、最小高度 140px，保留长方形。两页的 Tab 都使用 `contentCentered: false`，顶部可关闭提示铺满可用内容区，不再与内部表单／目录共用宽度限制。Msg 不再保留目录的独立 contentWidth 映射，邮件表单沿用标准 Panel 的 1000px 上限。三个表单分区标题的英文为 Basic、Security、Test，按语境简洁翻译。

说明拆分为 `helpText` 与 `helpDetails` 时，展开后仍会保留简述，因此详情只放补充示例、格式限制或例外规则，不重复简述。密码留空保留原值等关键操作语义应始终保留在简述中。

证书和私钥在 `SettingsDataForm` 中的宽度上限为 580px，上传、粘贴和展示摘要时宽度一致。基本设置的三个 URL、助手配置的输入框和模型选择框、邮件服务和短信服务的文本框、公告的主题与链接、账号存储的连接信息和认证服务的长输入框均通过 `settings-row--bounded` 共用这个上限，窄屏随字段区收缩。登录后加入的组织、认证服务的 XML 和 JSON 编辑框、短信的自定义参数和含区号的测试手机号也遵循相同规则。「填入当前站点」「清除」「获取模型」等按钮不计入输入框宽度，空间不足时按钮换行。端口、时长、日期、下拉选项、公告正文与预览及 SSH 证书签发的双栏表单沿用原有尺寸。

表单分区与目录分类的箭头显隐保持一致：有鼠标悬停能力时，展开状态的向下箭头只在悬停标题或键盘聚焦时显示；已收起状态的向右箭头始终可见。通过 opacity 隐藏而不移除占位，避免标题跳动；无 hover 的触屏设备保留箭头。

默认目录工具栏、网格与空态共用按当前列数计算的宽度上限；通知模版页通过 `toolbarFullWidth: true` 仅让工具栏及其分割线贯穿，网格与空态仍随卡片列限宽。列数始终测量完整可用 root，不观察被当前列数限宽的内部网格，避免首次单列后无法扩展。

设置弹窗中的取消操作统一标记 `dialog-cancel-action`，通用 Dialog 的默认取消和自定义 footer 共用这个标记。弹窗内的取消使用 400 常规字重，去掉边框和背景，悬停时文字加深并显示下划线。实色确认按钮悬停时背景加深，按住时再加深一档，自动聚焦时保持常态底色。表单卡片和抽屉使用各自的操作区样式。

通知模板显示模式按“编辑与预览、仅编辑、仅预览”排列，每次打开默认选择第一项；切换模式只控制显示区域，不自动增加初始高度。

通知模板抽屉复用 `SettingsDrawerActions`：按钮放在全部表单内容的最后，左对齐并随内容滚动，不固定、不悬浮，默认没有操作栏外框和阴影。按钮间距与临时反馈参考邮件服务。有未提交修改时，遮罩、关闭图标或 Escape 保留草稿，仅调用操作栏 `highlight()` 短暂红色高亮并轻微抖动，约一秒后渐渐恢复，不显示未提交提示文案或额外弹窗。重置、保存或关闭通过 `clearFeedback()` 清理反馈，减少动态效果时不抖动。操作栏只处理布局与反馈，草稿、校验和关闭保护由调用方负责；明确取消放弃草稿关闭，未修改直接关闭，请求中禁止关闭。更改字段的 label 右侧复用 `SettingsFieldDirtyIndicator`，还原、重置或保存后清除圆点。编辑器工具栏第一个按钮左缘对齐行号列右缘，不占用行号列。

凭据活动摘要的默认邮件和预览保留表格，按凭据类型、标识、创建时间、最后使用时间分列，用 `for item in items` 生成真实数据行，缺失值留空，不生成固定占位行。原有非 HTML 通知渠道的紧凑列表分支继续保留。Markdown 编辑时局部保留表格 HTML，使表格样式、动态循环及预览与邮件一致。转换器保护独立控制标签的块边界，使 HTML／Markdown 来回转换及格式化后循环范围保持；`li` 内有条件或循环时局部保留原始列表 HTML，不强行转换而改变条件作用域。
