# AGENTS.md

Guidance for AI coding agents working in **Lina**, the Vue 3 + Element Plus web frontend for **JumpServer** (bastion/PAM platform).

## Overview & Toolchain

- SPA talking to a live JumpServer API backend (`VITE_CORE_HOST` in `.env.development`); cannot run standalone.
- Runtime: Node `>=24 <25`, Yarn 4 (`yarn@4.19.0` Berry, `nodeLinker: node-modules`; enable via `corepack enable`).
- Build/lint: **Vite** (rolldown-based), **oxlint** and **oxfmt** (not eslint/prettier).
- Path alias: `@` → `src/`. Client env vars must be prefixed `VITE_`. Dev proxy rules live in `vite.config.js` (`/api/`, `/core/`, `/ws/`, `/static/`, `/media/`, `/private-media/`, `/facelive/` → `VITE_CORE_HOST`; `/koko/`, `/luna/`, `/kael/`, `/guacamole/`, `/chen/` → companion services; `base` defaults to `/ui/`).

## Commands

```bash
yarn serve            # dev server on :9528 (alias: yarn dev)
yarn build:prod       # production build — use this to verify builds, not bare `yarn build`
yarn preview          # preview built output on :9526
yarn test             # Node built-in test runner (`node --test tests/*.test.mjs`)
yarn lint             # oxlint over src + vite.config.js
yarn fix              # lint:fix + oxfmt --write (run before committing)
yarn fmt:check        # formatting check only
yarn i18n:check       # x18n check (required by CI on every PR)
```

Verify code changes with `yarn test`, `yarn lint`, `yarn i18n:check` (when touching copy), and `yarn build:prod`.

## Architecture

- **Bootstrap (`src/main.js`)**: Registers Vuex `store`, `router`, `vue-i18n`, Element Plus (`size: 'small'`), global directives (`v-sanitize` backed by DOMPurify), SVG + Element Plus icons, `$axios` (`src/utils/request.js`), `$t`/`$tc`, and permission helpers. `vite.config.js` wraps `v-html` with `window.$xss.process`.
- **Multi-org request layer (`src/utils/request.js`)**: Single axios instance injecting `X-CSRFToken`, `X-JMS-ORG` (current org id from route/store), and `X-TZ`. Most API calls are org-scoped.
- **Permission-driven routing (`src/router/`, `src/guards.js`)**: `constantRoutes` are always present; `viewRoutes` (`console`, `pam`, `audit`, `workbench`, `tickets`, `settings`, `profile`, `reports`) are lazily generated in `guards.js` via `store.dispatch('permission/generateViewRoutes')`. Check permissions at render time with `this.$hasPerm(...)` or helpers from `@/composables/usePermission` (`$hasApiActionPerm`, `$hasCurrentResAction`, `$hasLicense`, `$isRootOrg`).
- **Layout shell (`src/layout/index.vue`)**: `.app-wrapper` is a full-viewport flex column (`height: 100dvh; overflow: hidden`) where `.fixed-header` reserves `$headerHeight` via `flex: 0 0 $headerHeight`. Keep `.main-container` free of extra `margin-top`/`top` offsets to avoid layout gaps. `src/views/settings/index.vue` composes `<Layout />` and provides settings-scoped layout defaults (`PAGE_CONTENT_CENTERED_DEFAULT`, `SETTINGS_FORM_LAYOUT_DEFAULT`).
- **`Generic*` page orchestrators (`src/layout/components/Generic*`)**: Assemble CRUD views from `GenericListPage`, `GenericCreateUpdateForm`, `GenericDetailPage`, `GenericTreeListPage`, `GenericListDrawerPage`, etc., rather than hand-building page chrome. `Page` → `PageContent` (`.wrapper-content`) and `TabPage` (`.tab-page-content`) are the scroll containers.
- **Config-driven forms & tables**:
  - `src/components/Form/DataForm` + `AutoDataForm` render forms from JS config (`fields`, `fieldsMeta`, `el` props) and backend `OPTIONS` metadata; nested objects use `NestedField`; custom widgets live in `src/components/Form/FormFields`.
  - `src/components/Table/ListTable` (+ `AutoDataTable`, `DataTable`) render tables from config; cell renderers live in `src/components/Table/TableFormatters`.
- **Styling**:
  - Apply the [JumpServer UI guidelines](#jumpserver-产品-ui-风格) below to new features and components.
  - Cards use `IBox` (`src/components/Common/IBox`, wraps `el-card`) with padding inside `el-card__body`/`__header`.
  - Reach Element Plus internals in scoped styles with `:deep()`. Components that teleport to `<body>` (`el-drawer`, popovers, dropdowns) require non-scoped styles or `*-class` props (e.g. `header-class`/`body-class`/`modal-class`).
  - Element Plus icons are registered globally as PascalCase (`src/icons/element-plus-icons.js`) — use `<el-icon><Close /></el-icon>` directly without per-file imports.
  - Use `v-button-tooltip` for action hints. It suppresses hover hints on mobile and touch input. Keep accessible labels, intentional help, menus and confirmation dialogs available. Verify that tapping a button leaves no delayed tooltip after the action, including when its panel closes.
- **State (`src/store/modules`)**: `users`, `app`, `permission`, `settings`, `table`, `tagsView`, `common`, `assets`.

## JumpServer 产品 UI 风格

新增功能、组件和调整现有界面时，先按本节选择同类组件、样式变量和交互方式。每次确认新的设计细节，同步更新对应规则。设计调整后直接替换旧规则，局部例外注明适用场景。通用样式集中维护在共享组件和 `src/styles/`，页面按需复用。

### 布局和窄屏操作

- 按可用宽度安排侧栏、树和列表。切换页签时保留主菜单状态。平板横屏默认同时显示主菜单、树和列表，竖屏将主菜单收成可直接切换页面的图标栏，展开入口放在侧栏底部。手机上资产树从左侧覆盖列表，右侧露出一小段列表，选中节点后收起树并加载列表。
- 组织切换优先放在顶部，独立于侧栏展开状态。全局搜索留在右侧工具区，空间不足先缩成图标，再将组织切换移到侧栏。折叠侧栏内只显示居中的组织图标。组织搜索放在下拉菜单首行，当前普通组织紧跟 DEFAULT。
- 页签优先使用与功能相符的线框图标。说明放在当前页签列表上方，省去名称后的说明图标。顶部导航未选中的页签文字接近主文字颜色。资产分类页签悬停时，图标和名称共用圆角背景，选中时沿用悬停的图文颜色。
- 列表搜索框尽量与创建、更多操作同排，空间不足时从右向左将工具按钮收入更多菜单，保留刷新按钮。窄屏分页第一行显示总条数，第二行左侧选择每页条数，右侧紧凑排列上一页、连续页码和下一页。页码保持原宽，按可用空间尽量多显示。
- 平板上的创建、更新和详情抽屉支持触摸拖动调宽。浅色主题下，创建和更新抽屉内的输入框在编辑前、编辑中和修改后均保持白底。系统设置页沿用其表单样式。
- 触屏选中可移动的资产树节点时，同时显示已启用的拖拽手柄和更多按钮。仅在名称被截断时向左滚动文字。

### 主题、边框和圆角

- 浅色、深色和跟随系统共用语义变量。跟随系统按实际主题渲染，确需区分深色时用 `html.dark`。页面用 `--page-background-color`，面板用 `--panel-background-color` 和 `--panel-border-color`，浮层用 `--el-bg-color-overlay` 和 1px `--el-border-color-light`。普通文字用 `--el-text-color-regular`，次要信息用 `--el-text-color-secondary`。主题映射见 `src/utils/theme/`。
- 带边框或背景的输入框、按钮、图标交互区域、卡片、面板、弹窗和下拉菜单默认使用 `var(--list-corner-radius, 4px)`。组合按钮只圆外侧角，内侧共用分隔线。特殊工具栏、按钮和展示区可按具体设计局部调整。
- 表单控件复用 `src/styles/element-form-controls.scss` 的单层边框。列表控件用 `--table-control-border-color`，浅色取 `--el-border-color-light`，深色取 `--el-border-color`。

### 按钮和交互反馈

| 场景 | 默认尺寸 | 复用入口 |
| --- | --- | --- |
| 普通小按钮 | 高 24px，字号 12px，水平内边距 12px | Element Plus `small` 和 `src/styles/index.scss` |
| 表单操作、弹窗底部操作 | 表单高 30px、字号 12px，弹窗最小高度 30px、字号 13px | `src/styles/element-form-controls.scss` |
| 列表工具栏 | 左侧操作和树开关高 30px，右侧工具按钮 28px，图标 14px | `TableAction` 的 `--table-tool-size` 和 `--table-tool-icon-size` |
| 列表行操作 | 常规高 24px，紧凑高 20px，图标 14px | `ActionsFormatter.vue` |
| 树节点行尾操作 | 点击区域 22 × 22px，悬停背景 18 × 18px，圆角 4px | `TreeRootActions.vue` |
| 资产树节点拖拽手柄 | 拖拽区域宽 18px、高度与行高一致，悬停背景 18 × 18px，圆角 4px | `XTree/index.vue` |

- 悬停时显示背景反馈，按住时立即加深一档，松开后按指针位置恢复悬停或常态。按下用 `:active`，选中和展开由组件状态单独控制。保持尺寸和位置稳定，禁用或加载中的操作不显示按压反馈。
- 普通和实心按钮按下时复用 `--button-pressed-overlay`，默认在当前背景上叠加 6% 黑色，保持原有主题色、文字和边框。自定义悬停色用 `background-color`，避免 `background` 简写清除按压层。纯文字链接按各自交互保留透明背景。危险操作使用当前主题的 `--el-color-danger`。
- 列表普通操作按钮复用 `src/styles/mixin.scss` 的 `table-action-button`。悬停用 `--page-heading-hover-bg`，浅色为 `#f4f4f4`，深色为 `--el-fill-color-light`。首个带语义色的行操作按钮按下时叠加 12% 的当前文字色。
- 浅色主题下，列表筛选数量用浅灰胶囊，仅数字用 `--el-text-color-primary` 和 600 字重强调。常规布局胶囊高 16px、最小宽 20px、左右各 6px 内边距，底色为 8% 主文字色。紧凑布局使用 14px 高的不透明中性灰角标。按钮默认透明，悬停或展开用 `--table-tool-hover-bg`，按住时叠加 `--button-pressed-overlay`。松开后按悬停和展开状态恢复，深色主题保留原有配色。
- 「快速过滤」未选中项悬停时，文案使用 `--el-text-color-primary` 并显示同色下划线，移出后恢复。选中项始终保留主题色文案和下划线。两种状态的下划线均为 1px，偏移 4px。
- 左侧树收起后，创建按钮左边的展开图标与右侧列表设置等工具图标使用相同的反馈。默认透明，悬停用 `--table-tool-hover-bg`，按住时立即叠加 `--button-pressed-overlay`，保留原尺寸和键盘焦点轮廓。
- 列表左侧的资产树每深入一级缩进文件夹图标宽度的 80%（14px × 0.8 = 11.2px），拖拽预览的缩进随图标等比缩放。悬停行左侧缩进空白或展开、折叠箭头时，箭头显示 18 × 18px 的中性灰色背景（`--tree-hover-bg`），圆角 4px。展开和折叠时仅旋转箭头。移到文件夹、名称或行尾按钮时收起箭头背景。叶子节点、加载中和拖拽中不显示该背景。
- 展开或折叠节点与选中节点相互独立。点击箭头、左侧缩进空白或使用左右方向键时，只改变展开状态，保留原有选中项和列表筛选。保留即时悬停和键盘焦点反馈，展开状态本身不加常驻背景或主题色。
- 手动刷新列表时，按当前树的实际选中项和右侧筛选重新查询。树已无选中项时，清除旧的树筛选，保留列表自身的搜索、快速过滤和列筛选。刷新树时保留树内搜索词，清空节点选中状态，右侧列表保持原样。开启「树表联动」时，树结构和数量跟随右侧当前筛选，排除点击树产生的条件。
- 资产授权的树选中范围和列表节点字段分别生效，结果取交集。组织根节点的「授权总数」统计当前范围内所有匹配的规则，包括未绑定资源的规则。每条规则只计一次，点击数字沿用同一范围。
- 资产树选中行与悬停行共用 `--tree-hover-bg`。相邻行的背景之间留 1px 空隙，行高和鼠标点击范围不变。选中时名称、数量、括号和分隔符一起使用主题色 `--el-color-primary`，箭头和行尾操作图标保持常规颜色。
- 拖拽预览按行高减少 2px 的比例整体缩放，默认从 28px 到 26px，文字、图标、背景、宽度和缩进一起缩放。按缩放后的尺寸计算抓取位置和视口边界，树内原行和目标行尺寸保持不变。树中原位的源行沿用 `--tree-hover-bg`，文字和图标使用 `--tree-muted-color`。三种状态的背景对比度从低到高依次为树中原行、跟随鼠标的预览首行、可放置的目标行。预览首行在面板底色上叠加 12% 的 `--el-text-color-primary`，在浅色和深色主题下都保持中间灰度。预览子节点保留面板底色。
- 可接收拖放的目标行使用列表工具按钮按下时的灰底，在 `--table-tool-hover-bg`（默认 `--el-fill-color-darker`）上叠加 `--button-pressed-overlay`。保留原有展开箭头，行首不加图标，名称、数量和图标保持原位和原色。提示为「移动到 研发中心 (292) 下」，节点名不加引号。数量按树中可见的顺序显示，包括零值，关闭数量时省略。长名称优先省略，保留数量和结尾。移出或取消时恢复原背景。
- 树节点的「更多操作」与根节点的刷新按钮右对齐。悬停背景保持正方形，默认距行背景右边缘 7px。行宽已为滚动条预留空间，按钮不再扣减滚动条宽度。长名称和数量不能挤压按钮。
- 树设置的「包含子节点」和「移动确认」共用上下排列、左侧连线的 `tree-nodes` 图标。
- 资产树拖拽手柄放在节点行右侧，紧靠「更多操作」左边。悬停拖拽图标时用手掌（`grab`），按住变为握紧的手（`grabbing`）。「更多操作」悬停时用手指（`pointer`）。两个图标的悬停背景均为 18 × 18px，间隔 4px。长名称与数量不能遮挡手柄。触屏选中行保持相同顺序。从手柄或名称拖动时保留抓取位置，跟随鼠标的预览中隐藏手柄和「更多操作」，树中原行的按钮保持原样。
- 鼠标点击打开浮层后，直接按 Esc 或操作后关闭，原触发器都应避免闪现或残留高亮边框。键盘 Tab 导航保留清晰的 `:focus-visible` 反馈。复制成功时原位切换为 `tree-check`，2 秒后恢复复制图标。
- 移动端顶栏适当加大消息、Web 终端、工单、设置等图标之间的间距，方便单独点按。
- 左侧菜单栏底部的折叠和展开按钮共用 4px 圆角。悬停用 `--sidebar-hover-bg`（中性灰 12%），按住时立即加深至 `--dropdown-pressed-bg`（同色 22%）。松开后按指针位置恢复背景，浅深色主题均保留键盘焦点轮廓。

### 悬浮提示

- 按钮和图标操作统一使用 `v-button-tooltip="$t('Refresh')"`，由 `src/directive/buttonTooltip.js` 管理定位、显示和关闭，样式见 `src/styles/index.scss` 的 `.button-tooltip`。同一操作只保留一个提示，清除透传的原生 `title`。图标按钮仍需 `aria-label`，禁用原因可挂在可聚焦的外层元素上。表格内容省略、字段说明和可交互的帮助面板继续使用各自的组件。
- 浅色主题用深灰底 `#252a30` 和白字。深色主题用 `--el-text-color-primary` 作底色、`--el-bg-color` 作文字色。无气泡箭头，统一使用 `var(--list-corner-radius, 4px)` 圆角，字号 12px，行高 18px，内边距上下 5px、左右 8px。宽度随文字变化，最大 360px。保留显式换行，长单词可折行。
- 除下述小面板外，悬浮提示优先在触发项下方显示，包括表格截断文字、树节点数量、字段说明、按钮和菜单项。下方空间不足再自动换向。普通 `el-tooltip` 默认向下，列表自定义 `tooltipOptions` 时保留 `placement: 'bottom'`。
- 按钮提示默认居中，间隔 4px。可用 `v-button-tooltip:bottom-start="hint"` 调整对齐。在常规弹窗、抽屉和下拉菜单内，以最近的面板与视口的可见交集为界，四周预留 6px，滚动或改变尺寸后重新定位。
- 弹窗或下拉菜单的可见宽度不超过 320px 或高度不超过 200px 时，允许提示离开面板。优先在面板右侧显示，与触发项垂直居中，间隔 4px。右侧放不下时换到左侧。两侧可用宽度都小于 120px 时在触发项下方或上方显示，避免遮挡当前字段。允许鼠标穿过同行的其他按钮进入提示并复制文字。独立树分栏仍按自身边界换行。
- 按钮已有清晰文案时避免重复提示。列表「创建」按钮和相邻的下拉箭头都不再提示「创建」，保留禁用原因和额外说明。
- 简短提示文案通常不带末尾标点，保留句中标点、分句和换行。例如「当前时间尚未到达规则的生效时间，或已超过失效时间」。`v-button-tooltip` 只在展示时处理，普通说明型 `el-tooltip` 可复用 `$tooltipText(text)`。数据、标识符、搜索条件和原文预览保持完整，使用 `.verbatim` 或 `.overflow`。
- 所有树的数量提示用一句短语说明统计范围和对象，如「当前节点及子节点的资产数量」。省去标题、冒号、句末标点和手动换行。多个数字分别说明各自的统计范围，通用点击说明只放在「统计数量」分栏标题上。优先单行，空间不足时允许自然折行。
- 树设置中带提示的分栏标题（如「统计数量」）保留点状下划线。悬停时使用普通箭头光标（`cursor: default`），悬停或键盘聚焦时仍显示说明。
- 资产树、用户树和左右分栏等独立区域在容器根元素上标记 `data-tooltip-boundary`，提示优先留在所在区域内，窄树内换行，避免越过分隔线遮住相邻内容。树节点数量悬停时，仅当前数字加粗至 600，并显示 1px 同色下划线，下划线偏移 2px。字号和文字颜色保持不变，括号、分隔符及其余数字保持原样。预留加粗后的宽度，避免相邻内容移动。数字提示沿用全局延迟，提前移出或滚动时取消，移到另一个数字时重新计时。保留键盘焦点和选中行的原有反馈。
- 列表上方的操作按钮、搜索框和筛选入口优先向下显示提示，位于小面板内时优先向侧面展开。空搜索框聚焦前后始终显示相同的“搜索”或原有占位文案，颜色、字号不变。搜索规则只在未聚焦的空框上悬停时提示，聚焦、已输入内容或展开搜索菜单时收起。筛选按钮保留“筛选”和数量，常规与紧凑布局的悬停提示均用 `QuickFilter`（快速过滤）。
- 所有悬浮提示默认在鼠标悬停或键盘聚焦 300ms 后显示，提前移出或失焦时取消。按钮、搜索框、表格、树、设置弹窗和图表共用 `src/utils/const.js` 的 `TOOLTIP_SHOW_DELAY`。`v-button-tooltip` 和 `el-tooltip` 直接使用默认值，悬停说明型 `el-popover` 绑定 `:show-after="$tooltipShowDelay"`。点击展开的菜单和筛选面板无需等待。
- 鼠标可跨过间隙进入提示框，悬停、拖选及复制文字时保持可见。移出触发器和提示框后延迟 150ms 收起，点击外部、激活按钮或按 Esc 立即收起。移动端与触屏点按不弹出悬停提示，操作区域折叠或隐藏后也不残留提示。
- 菜单内多项共有的说明放在分栏标题，各选项只解释自己的行为。检查中英文长文案、四周边界、浅深色、文字选择和触屏，确保当前操作可见、提示不越界。

### 下拉菜单和滚动条

- 一级、二级菜单及表单下拉选项共用 4px 圆角和中性灰背景。悬停用 `--dropdown-hover-bg`（`rgb(128 128 128 / 12%)`），按住用 `--dropdown-pressed-bg`（同色 22%）。深色主题也用这层中性灰，按下时提高与底色的对比度。禁用项和分栏标题不响应按压。
- 二级菜单按最宽一行的实际内容自适应宽度（`width: max-content`），计入图标、选中标记、预览和内边距。子菜单独立计算宽度，清除一级菜单的最小宽度限制，避免按语言预设宽度。最大宽度受视口可用空间限制，长文案换行或省略。树设置、语言、主题和列表搜索的二级选项均遵循此规则。
- Element Plus 菜单和选项复用 `src/styles/index.scss`。自定义下拉行在行元素上使用 `@include mixin.dropdown-item`，交互时用 `var(--dropdown-item-bg)` 绘制背景。需要内缩背景时保留整行点击区域。选中标记与瞬时反馈分开，保留键盘导航。
- 顶部用户、关于和列表操作菜单共用行样式。行高 32px，字号 12px，图标 14px，图文间距 10px，背景左右各留 4px。用户菜单最小宽度 160px，窄屏受视口限制。退出登录悬停时文案用危险色，背景仍为中性灰。
- 触屏点按顶部菜单外部时收起菜单，包括在 WebKit 中点按静态文字和提示条。点按触发按钮仍可切换菜单，操作二级菜单时保留父菜单。
- 树设置二级菜单按内容自适应时，文案与右侧复选框至少间隔 35px，与一级菜单四字选项一致。左侧图标和文案间隔 8px。复选框右对齐。
- 资产树设置中「拖拽按钮」和「更多操作」同组，「移动确认」在「树表联动」正上方单独成组，组间用分隔线分开。前面三项默认开启，按用户、页面和树视图分别记忆。前两项只控制按钮显示，隐藏后仍可拖拽节点名称或右击节点。只读树和不支持对应操作的树不显示相关开关。
- 松手后先加载目标的直接子节点，已展开时复用已有子节点，正在加载时复用请求。只展开新父节点，移入节点按正常行高放在子级首位。预览和等待提交期间保留原选中项与右侧列表。加载失败时保持原位置、选择和展开状态。
- 只有新父节点显示移动操作的灰底，沿用 `--tree-hover-bg`。移入行背景透明，悬停右侧按钮时也一样。两种确认模式下，新父节点、移入节点及其拖动前已展开的所有后代同步淡出再淡入两次，每次 680ms，两个方向各 340ms，使用 `ease-in-out`。折叠分支保持折叠，新父节点原有的其他子节点保持原样。
- 等待确认时，闪烁后新父节点恢复正常亮度，移入节点与已展开后代的箭头、图标、名称和数量统一保持 45% 不透明度，各级深度一致。偏好减少动态效果时直接进入此状态。× 和 ✓ 始终清晰。滚出视口再返回时保留待确认状态。
- 开启「移动确认」后，移入行右侧依次显示中性灰 × 和主题色 ✓，与拖拽、更多按钮对齐。使用 `tree-move-cancel` 与 `tree-move-confirm`，图标 12px，按钮常驻中性灰底 18px，圆角 4px，点击区域 22px，悬停和按下逐级加深。
- ✓ 的确认提示连续两行显示「移动节点 A (79)」和「目标节点 B (307)」，中间不放箭头或空行。左侧标签稍淡，两行名称左对齐。数量按树中当前顺序显示，包含零值，多项用斜杠分隔。括号和内部数量作为一个整体换行，不能拆开。隐藏数量时只显示名称。
- ✓ 的提示到「目标节点」结束，省去分割线和确认快捷键。× 的提示为「取消」和右侧的 Esc 键帽。快捷键提示使用 `v-button-tooltip="{ content: $t('Cancel'), shortcut: 'Esc' }"`。按键用 `kbd` 呈现，与文案间隔 8px，不加方括号。触发器用 `aria-keyshortcuts` 标明实际按键。
- 等待确认时保留原选择和列表数据，暂时隐藏原选中行的灰底、名称和数量高亮。树内允许滚动，只有点击 ✓ 才提交。为防误操作，按钮聚焦或滚动失焦后，按 Enter 或空格都不能提交。点 × 或按 Esc 取消。禁用树头、节点选择、展开折叠、拖拽、右键、分栏调整以及 T、C 和方向键等树快捷键。取消或提交失败时恢复原位置和原选中样式。提交期间防止重复操作，结束后恢复交互。关闭「移动确认」时自动提交。
- 移动提交成功后才自动选中目标父节点，立即刷新其右侧列表一次，目标原本已选中时也一样。同步更新新旧父链和移入分支已加载节点的资产数量，共同祖先只统计一次。以服务端返回的新 key 更新移入分支的层级路径、展开状态和分页链接，保留资源 ID。
- 移动后重新统计数量期间，保留括号，在括号内用一个加载图标代替数字。复用节点展开时的 12px 图标和旋转动画，颜色跟随数量。只在本次刷新中的节点显示，分批返回时逐项恢复数字。其他节点的数量保持不变，关闭数量显示时不显示加载图标。
- 资产树节点的「更多操作」与右键菜单使用同一个无气泡箭头的面板。右击节点或点击按钮时，侧向展开的菜单上边框与节点悬停背景上边缘对齐，底部空间不足时向上避让。点击按钮优先在其右侧展开，间距 4px。窄屏上下展开时也保留 4px 间距，避开顶部导航。
- 单选下拉菜单有功能图标时，图标放在最左侧，文案靠左，对勾放在文案后并沿菜单右侧对齐。适用于树视图切换、节点内容、排序和搜索范围。表头「有效」等纯文字菜单默认把对勾放在左侧，距文字 10px。
- 用户菜单的语言和主题二级菜单从触发项向左展开，对勾统一靠右，贴近父菜单。语言选项即使没有功能图标，也保持文案靠左、对勾靠右。
- 使用对勾的单选菜单每行在同一侧预留 16px 的 `tree-check` 空间，仅选中项显示对勾，切换时图标和文案保持对齐。对勾与文案都用 `--el-text-color-regular`，选中项无常驻底色。所有行共用中性灰悬停和按压反馈。
- 统计数量等多选项以及「树表联动」等独立开关保留复选框。切换树视图时保留当前页面的联动状态。
- 关于菜单的外链在悬停或键盘聚焦时显示右对齐的方框右上角箭头，复用 `src/assets/img/menu-external-link.svg`。
- 带独立搜索框的下拉菜单展开时，自动聚焦首个可见、可用的搜索框，有内容时选中全文。复用 `src/utils/vue/dropdownSearch.js` 的 `focusDropdownSearch`，仅在打开时执行，避免加载选项后抢回焦点。已隐藏的树搜索框保持隐藏。搜索框外框高度通常比选项悬停背景小 2px，按实际着色区域计算，不含行间留白。
- 列表搜索框（`TagSearch`）直接过滤字段，下拉菜单中不再放第二个搜索框。未指定字段时，聚焦空框显示全部可用字段。输入后按字段名称或标识匹配，忽略首尾空白和英文大小写。没有可用字段或没有匹配项时收起菜单，保留输入和焦点。删字后有匹配项时重新展开，清空后恢复全部字段。
- 输入时只在本地过滤字段。直接按回车按原文搜索列表，按 ↓ 进入匹配项后可用方向键和回车选字段。选中字段后清空用于找字段的文字，接下来输入的是条件值。二级菜单首行与对应父项水平对齐，优先向右展开，空间不足时换到左侧或沿视口边缘移动。滚动时跟随父项，父项移出可见区后隐藏。
- 列表搜索的字段菜单和操作符菜单与树设置共用 `src/styles/_dropdown-menu.scss`。面板上下留白 6px、左右 8px，采用同一套浅色和深色文字、边框、阴影。选项高 32px，字号 12px，字重 400。搜索菜单的文案和右侧标记距悬停背景两侧各 8px，分组标题与选项文字左对齐。
- 字段二级菜单从 160px 起按内容加宽，最大 350px，空间不足时按可用宽度收窄。字段名、选项文案靠左，展开箭头、单选圆点和复选框靠右。文案与选择控件之间预留 35px，长文案省略。复选框为 14px，选中时用完整居中的白色 `tree-check` 对勾。
- 列表搜索字段的二级复选项获得键盘焦点后，按回车与鼠标点击一样勾选或取消勾选。两级菜单均保持展开，保留当前焦点、滚动位置和字段搜索词，方便继续用 ↑、↓ 和回车多选。按 ← 返回字段，按 Esc 关闭菜单。
- 列表搜索框内的操作符与 `/` 快捷键共用 `search-shortcut` 样式，字号 11px、圆角 4px。操作符字重 600，符号水平、垂直居中，高度和最小宽度均为 18px，多字符按内容加宽。`/` 快捷键保持 400 字重。可切换的操作符保留 28px 高的点击区域，悬停或展开时底色变灰，按下时再加深。静态操作符无按压反馈。
- 操作符菜单仅显示「单值匹配」「多值匹配」分组标题，使用 11px 次要文字，省去「操作符」总标题。仅在相邻分组之间使用树设置同款 1px 分割线，上下各留 5px，与选项背景等宽。已选项的文案与右对齐的符号一起使用主题色。菜单展开时聚焦已选项并显示悬停灰底。↑、↓ 直接移动焦点，灰底随焦点移动，只标记一行。按 Enter 确认并回到搜索框，Esc 关闭并保留原选项。
- 列表菜单复用 `src/components/Table/actionMenu.js`。默认向下，空间不足向上，距触发器 4px。行操作右对齐，批量操作左对齐，分裂按钮菜单左边框对齐箭头左侧分隔线。
- 下拉面板的竖向滚动条默认宽 3px，Element Plus 保留 6px 拖动区域。列表搜索框的字段菜单和二级选项菜单隐藏竖向滚动条，仍支持滚轮、触屏滑动和键盘导航。原生菜单用透明轨道和圆角滑块，悬停时加深，不支持自定义宽度时用 `thin`。表格和树的内容视口保留各自的滚动条尺寸。

修改交互后在浅色和深色主题检查常态、悬停、按下、松开、选中、禁用和键盘焦点。涉及菜单时同时检查子菜单、窄屏避让和触屏操作。

## i18n

Managed by **x18n** (`x18n.config.ts`; locale files in `src/i18n/langs/{locale}.json`). `en` is `sourceLocale` and runtime `fallbackLocale`; `zh`, `zh_hant`, `ja`, `ko`, `es`, `fr`, `pt_br`, `ru`, `vi` are translations.

```bash
yarn i18n:check           # missing keys, stale/missing translations, placeholder mismatches, unused keys
yarn exec x18n status     # per-locale coverage
yarn exec x18n <command>  # keys | get | usages | search | set | rename | delete | format | review | ui
```

- Route every user-visible string (templates, toasts, confirms, table columns, form labels/placeholders/help, route titles, empty states) through `$t`/`$tc`.
- Ship keys and translations for **every locale** in the same commit via `x18n` (`set`, `rename`, `delete`) — avoid hand-editing JSON or copying English strings as placeholders.
- New meaning → new PascalCase key (namespaced when a screen adds several, e.g. `ScreenLock.IdleWarningTitle`). Use named interpolations (`{seconds}`, `{total}`) matching across all locales, and translate headings concisely and naturally per locale.
- `$tc` (`src/i18n/i18n.js`) keeps Vue 2 numeric choice semantics (`one | many`); write both pipe forms explicitly for counts.
- `yarn i18n:check` must pass with zero errors and no new warnings on touched keys/files.

## Conventions

- **Terminology**: Keep JumpServer concepts distinct across UI copy and translations — **用户 / user** refers to people using the platform; **账号 / account** refers to asset accounts.
- **Vue 3 / Element Plus gotchas**:
  - Prop `default()` factories are not bound to the component instance (`this` is `undefined`) — import singletons like `@/store` directly.
  - `el-link` `underline` takes `'always' | 'hover' | 'never'`, not a boolean.
- **Formatting & commits**: Run `yarn fix` before committing. Use Conventional Commit prefixes (`fix:`, `feat:`, `perf:`, `style:`, `chore:`, `refactor:`).

## Subsystem Guides

Read the relevant guide before changing these subsystems — do not rely on guesswork or duplicate their styling/logic into page views:

- **System Settings UI (`src/components/Settings/`, `src/views/settings/`)** — Read [`src/components/Settings/README.md`](src/components/Settings/README.md) before editing or migrating any settings page, card, form, dialog, list editor, catalog, or notification template editor. Keep shared settings styles scoped to opt-in `Settings*` components, leaving global `DataForm` and unrelated drawers untouched.
- **Detail drawers & direct links** — Read [`docs/drawer-navigation.md`](docs/drawer-navigation.md) when touching detail drawer opening, drawer tab/edit navigation, or shareable detail URLs.
- **Asset/node trees & pagination** — Read [`docs/tree-loading.md`](docs/tree-loading.md) when changing node/mixed trees, virtual scrolling, or tree/list request cancellation.
- **User authorization tree** — Read [`docs/user-authorization-tree.md`](docs/user-authorization-tree.md) when working on user authorization tree behavior or performance.
