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
- 页面提示沿用「访问控制」子菜单的 300ms 缓入缓出，展开和收起时保持不透明，开启「减少动态效果」时直接切换。资产树和左侧菜单展开、折叠均直接切换，不使用滑动、淡入淡出或工具栏位移动画。桌面侧栏在 200px 和 54px 图标栏之间切换，顶栏保持原宽。
- 手机端切换台时只关闭台切换下拉框，保持侧栏展开并显示新台的菜单。展开子菜单时保持侧栏打开，点选具体页面（含当前页）后收起侧栏。
- 资产树和列表保持 14px 间距。收起时在列表工具栏最左侧显示展开按钮，桌面和移动端位置一致。展开后桌面端使用树头的折叠按钮。
- 折叠后的桌面侧栏沿用紧凑的图标排列，组间使用 26px 短横线，二级菜单在浮层中展示。当前菜单项（包括当前二级页面所属的一级菜单）保留主题色图标、浅色选中背景和左侧 4px 竖条。竖条距左边缘和选中背景各 3px。
- 左栏一级菜单与控制台、审计台、工作台等台切换弹窗中的菜单项共用 `NavLeft/Item.vue` 和 `src/styles/menu.scss`。以后调整左侧菜单样式时，同步修改并验证台切换弹窗。左栏一级菜单使用 12px 文字、14px 图标和 4px 选中高亮条。台切换弹窗使用 13px 文字、16px 图标，选中和悬停均不显示左侧高亮条。
- 台切换入口仅在鼠标悬停时高亮双箭头图标，使用菜单主题色。移出立即恢复原色，文字和背景保持不变。图标始终原位显示，不添加位移、旋转或颜色过渡，菜单内不重复显示。
- 两处菜单行高均为 38px，图文间距 10px。未选中项悬停时仅显示中性灰底。选中项使用原主题浅底，图标和名称一起使用主题高亮色，悬停时保留选中样式。切换选中项时，文字、图标、底色和左栏高亮条同帧更新，菜单行不加颜色过渡。浅色主题沿用 `--menu-active-bg` 或 `--menu-hover`，深色主题在菜单底色上混入 22% 的 `--menu-text-active`。
- 侧栏「访问控制」等二级菜单的竖向引导线使用 16% 不透明度的菜单文字色。普通屏保持 1px 宽，2 倍及以上像素密度下显示为 0.5 CSS 像素宽，选中项的 3px 高亮条保持原位。
- 桌面和平板的顶栏 Logo 区域保持侧栏展开时的宽度，间距复用 `--page-inline-padding`。侧栏展开时，组织切换框左边缘与下方第一块内容（树或表格）左边缘对齐。底部折叠按钮只改变侧栏和内容区，顶栏保留完整 Logo，组织切换框和搜索框位置不变。手机端仍保留菜单按钮旁的组织入口。
- 顶部组织选择框与全局搜索框展开时均为 220px × 28px，共用宽度变量 `--expanded-control-width`。组织名称右侧复用「访问控制」一级菜单的 `TreeChevron` 和 `menu-chevron` 样式，7px 线条箭头在 12px 区域内居中，靠右排放，收起时朝下，展开时朝上。空间不足时先将全局搜索收成图标，仍放不下完整组织框时再将其直接收成图标。空间恢复时先展开组织框，再展开全局搜索。组织图标居中显示，背景为 28px × 28px，点击区域为 36px × 40px，桌面端悬停显示组织全名。只有两个图标也放不下时才将组织切换移到侧栏。图标模式和侧栏内均隐藏下拉箭头。列表收起时，箭头默认使用 62% 不透明度的白色，鼠标悬停在可用组织框上时变为纯白。列表展开期间，箭头、组织图标和名称统一为 72% 不透明度，鼠标移入或移出时保持不变。
- 组织下拉框不显示分栏标题。面板在内容原有间距外，上下各留 4px 内边距，短屏时从列表可滚动高度中扣除这部分空间。组织达到 5 个时在顶部固定显示搜索框，占位提示为「搜索组织，点击切换」，下方不加分割线。组织列表随可用高度显示 3 至 7 行，每行 32px，不足 3 条时按实际条数显示。仅列表滚动。控制台有可访问的组织操作时，在底部固定显示「创建组织」「管理组织」两行文字菜单项，分别使用楼宇加号和齿轮图标，右侧常显水平向右箭头。每行最小高度为 32px，常规字重，禁用时图标、文字和箭头一起置灰。操作在当前窗口跳转。仅在组织列表与操作区之间显示 1px 分割线，左右与搜索框和菜单项悬停背景对齐，上下各留 `--org-section-gap` 的间距。
- 鼠标按下组织框时立即切换下拉框，面板、底色和箭头同步变化，不使用过渡动画。快速关开时保持最后一次操作的状态。关闭时清空搜索，移动端点按面板外的空白区域也能关闭。
- 搜索仅匹配组织名称。输入有效关键词后隐藏底部操作项及其分割线，默认高亮第一条可用组织，跳过禁用项。上下键移动，按回车或点击才切换组织。清空搜索后恢复完整列表、当前组织的选中样式和可见操作。
- 组织下拉框与顶栏展开的组织框共用 `--expanded-control-width`，固定为 220px，组织名称、搜索结果和操作项均不影响宽度。顶栏收为图标或移到侧栏时，下拉框保持该宽度，极窄屏时不超过视口宽度减 24px。顶部组织选择框和下拉列表内被截断的组织名使用悬浮提示显示全名。当前普通组织紧跟 DEFAULT。浅色主题下，可用组织名称使用 30% 主文字色与 70% 常规文字色混合。搜索放大镜、各组织及操作的前置图标左边缘距面板内缘 20px，图标宽 14px，图文间距 10px。组织名称、操作文字与搜索框首字符左对齐，距面板内缘 44px。当前组织的 16px 灰色对勾放在行末，与下方操作的右箭头中心垂直对齐，未选中行保留行末位置。滚动条出现时保持列对齐。同组子项之间不加分割线。当前组织仅显示对勾。组织行和操作项悬停时仅显示灰底，不加左侧高亮条。移出时清除该项的悬停样式，保留键盘导航的灰底。
- 页签优先使用与功能相符的线框图标。横排页签和「更多」菜单项的前置图标与名称间距均为 8px。浅色主题下，未选中可用页签的名称比前置图标略深。名称使用 75% 主文字色与 25% 常规文字色混合，前置图标使用 60% 主文字色与 40% 常规文字色混合。未选中的可用横排页签悬停时，前置图标和名称共用高 30px 的灰色圆角背景，与「更多」按钮等高，按下时保持相同底色。整行点击区域不随背景缩小。已选中的横排页签在悬停和按下时背景透明，保留底部高亮条。未选中的页签名称使用 400 常规字重。选中时名称使用 500 中等字重，浅色主题用纯黑（`#000`），深色主题用纯白（`#fff`）。中文名称避免粗体造成笔画拥挤，前置图标保持中性灰色。
- 各台的普通页面标题、仪表盘标题、内联页签标题与左侧台切换行共用 `--page-heading-height`，高 50px（含 1px 底部边框）。上下留白均衡，左右分隔线对齐。页签另起一行时上方标题高 44px。独立详情页标题最小高度为 56px，上下内边距各 8px，工单详情分别为 44px 和 7px。多行标题随内容增高。抽屉标题单独设置。
- 菜单页面有多个可见页签时，标题行直接显示页签，去掉左侧页面标题和对应的竖分割线。页签图文垂直居中，底部高亮条紧贴边框上沿。保留返回按钮和详情页的对象名称，单页签和无页签页面保留标题。页签按原顺序显示能完整放下的项，不显示左右滚动箭头。相邻页签内容之间固定留 40px，宽窄屏一致。页签直接显示在标题行时，始终保留返回按钮，左边缘与下方内容区域对齐。没有上一页时按钮置灰禁用，详情页和抽屉不额外添加返回按钮。返回箭头为 17px，沿用导航图标的 1.6 线宽和圆角端点，在 28px × 28px 的按钮内居中。返回按钮右边缘到首个页签悬停背景左边缘之间留 10px。无论横排能放下几个页签，均保留名称前的功能图标。其余页签收入右对齐的「更多」，「更多」悬停、按下和展开时的背景高 30px，左侧竖分割线宽 1px、高 22px，二者垂直居中。按钮左右内边距各 12px，文字与实心下三角间隔 8px，三角始终使用次要文字灰色。「更多」无论是否选中，悬停、按下和展开时均显示相同的圆角灰底。下拉菜单项按下与悬停时的底色一致。下拉面板与「更多」按钮可见背景之间留 4px，右边缘与按钮背景右边缘对齐，按最长菜单项的单行宽度自适应，计入前置图标和实际显示的说明图标。菜单项内容到两侧边缘各 17px（15px 内边距和 2px 透明边框），在原自适应宽度上共增加 10px，面板不超出屏幕。
- 点击左侧菜单返回多页签页面时，恢复当前用户和组织在该页面上次选中的有效页签，包括「更多」里的页签。仅在当前布局内记忆，不带回筛选条件、详情或抽屉。显式链接及浏览器前进、后退依照目标地址，已隐藏或禁用的页签按页面原有规则回退。
- 异步获取页签数据的页面使用 `useTabPageLoading`。页面在后台收到数据时，等到重新激活后首次挂载 `TabPage`，确保页签与所属路由和标题行对应。已挂载的页签随页面缓存。激活页面的内联页签栏意外丢失或为空时，自动重建页签栏一次，保留页面内容、筛选条件和选中项，避免循环刷新。
- 直接进入或从左侧菜单进入多页签页面后，可用左右方向键按顺序循环切换可用页签，包括「更多」中的页签。方向键切换时保留选中样式和下划线，不显示粗焦点框。用 Tab 键主动导航时保留焦点提示。输入框、树、下拉菜单和弹窗内的方向键保留原有行为。
- 选中「更多」中的页签后，它留在菜单中，横排页签不换位。「更多」文字沿用选中页签的黑白配色，保持 400 字重，收起下拉菜单后仍保留悬停灰底和 2px 主题色下划线。切回横排页签后移除选中样式。实心灰色三角宽 6px、高 4px。「更多」和菜单项名称使用 13px 字号，比横排页签小 1px。菜单文字行高 18px，电脑端和触屏端的菜单项均与「更多」按钮背景等高（30px），相邻菜单项的悬停背景之间留 2px。前置图标与横排页签一致，均为 15px，选中项名称与横排选中页签使用同样的颜色和 500 字重，图标保持原色，左侧显示宽 2px、高 22px 的主题色竖线，垂直居中。菜单内前置图标和名称左对齐，选中项的圆圈 i 紧跟名称。横排选中页签的圆圈 i 浮在已有的 40px 页签间距内，电脑端与触屏端的图标中心均距名称右边缘 14px。横排页签名称按常规和选中两种字重中的较大宽度排版，切换时不移动其他页签。计算可见项数时，仅对末尾有独立说明的页签检查右侧能否容纳圆圈 i。菜单项悬停底色左右各缩进 2px，与高亮竖线留出 2px 间隙，保持整行可点击。点击页签名称或圆圈 i 后保持菜单展开，鼠标移出菜单时关闭。触屏轻点菜单外部关闭。
- 页面说明使用无底色的圆圈 i 按钮（`page-info`，图标 11px，点击区域 24px）。无论横幅展开还是收起，图标默认使用灰色（`--el-text-color-regular`），仅鼠标悬停图标本身时使用横幅文字颜色。触屏端保持灰色。
- 登录后的所有页面共用一个公告弹窗，首次遇到当前用户未确认的有效公告时弹出。使用站内消息连接订阅新公告，按生效和截止时间自动更新。无有效公告时隐藏入口。顶栏入口紧随全局搜索，位于站内消息之前。使用 nav-announcement 镂空喇叭，与相邻图标共用 15px 画布、悬停背景和点击区域，实际轮廓约 12px，悬停提示「查看公告」。
- 顶栏公告喇叭始终与相邻图标保持相同的白色和透明度。未确认时在喇叭右上角显示直径 6px 的黄色圆点，外沿用 1px 顶栏底色隔开。点击 × 保留圆点，本次切换页面不再弹出，刷新后重新提示。点击「已知晓」时，弹窗用 360ms 缩入顶栏喇叭，喇叭轻微放大后复原，随后圆点用 240ms 淡出。当前浏览器按用户和公告版本记忆确认状态，刷新后不再自动弹出，点击喇叭随时重看。系统开启「减弱动态效果」时跳过收拢和淡出动画。其他关闭方式沿用普通弹窗过渡。Esc 自动回焦时不显示边框，主动用 Tab 聚焦时保留焦点提示。
- 公告弹窗和设置预览的标题左侧使用实心黄色喇叭，与文字间隔 8px，整体居中。标题行高 28px，上下内边距各 12px。公告弹窗按内容自适应，最高取 600px 和可视区高度 75% 中的较小值。仅正文超出时显示垂直滚动条，标题、关闭按钮和底部「已知晓」保持可见，重新打开从顶部开始。极长标题最多显示 6 行，屏幕高度不超过 520px 时最多 2 行，电脑端可悬停查看完整标题。弹窗右上角的 × 随标题区域垂直居中，始终使用次要文字灰色，包括悬停、聚焦和按下时。弹窗和设置预览中的「查看更多」紧接正文下一行，与正文左边缘对齐。
- 无页签和单页签时将说明按钮放在页面标题后。未显示页签栏时，电脑端默认隐藏标题旁的圆圈 i，鼠标移入整个页面标题行或键盘聚焦按钮时显示，触屏端常显。表单抽屉复用抽屉标题放置说明按钮。多页签的最终说明文字完全相同且非空时，共用一个说明按钮，放在页签行最右侧。横排和「更多」内仅当前选中且有独立说明的页签提供圆圈 i。电脑端鼠标移入横排页签所在整行的任意位置时，在选中页签名称右侧显示圆圈 i，移出整行后隐藏。范围包括返回按钮、其他页签、空白和「更多」按钮。「更多」下拉菜单打开时，选中项如有独立说明，圆圈 i 立即显示。键盘聚焦按钮时也可见，触屏端选中后直接显示。横排页签的下划线按图标和文字可见边缘平衡左右留白。悬停或键盘聚焦时下划线不伸长，其他页签不移动。触屏端下划线覆盖常显的圆圈 i。未选中或没有独立说明的页签不显示说明图标，也不预留位置。
- 页签说明通过 `submenu[].helpTip` 提供。页面和页签说明只以横幅显示，悬停时不预览正文。横幅与上方标题或页签行、下方内容的间距均使用 `--page-section-gap`（8px）。收起横幅后恢复页面原有的顶部间距。电脑端悬停或键盘聚焦圆圈 i 时，使用 `v-button-tooltip` 显示操作提示。横幅已收起时显示「查看提示」，已展开时显示「关闭提示」。悬停名称时不提示，触屏点击不显示悬浮提示。首次进入默认展开。点击圆圈 i 或横幅右上角的收起按钮收起后，仅点击对应的圆圈 i 可重新展开。当前浏览器按页面和独立页签记住最后一次开关状态，切换页签、重新进入和刷新后仍保持。共用说明的页签共用同一状态。电脑端悬停在横幅上时显示右上角关闭按钮，移动端隐藏该按钮。
- 点击圆圈 i 展开页面提示时，横幅从顶部向下滑入。再次点击或点击右上角的收起按钮时，横幅向上滑出。收起按钮的圆圈直径 14px，内部向上尖角宽 7px，两者都以横幅上边框和右边框的交点为中心。开合时下方内容同步移动，多行提示按实际高度展开。首次进入、刷新或切换页签时直接显示记忆状态。
- 列表搜索框尽量与创建、更多操作同排，空间不足时从右向左将工具按钮收入更多菜单，保留刷新按钮。窄屏分页第一行显示总条数，第二行左侧选择每页条数，右侧紧凑排列上一页、连续页码和下一页。页码保持原宽，按可用空间尽量多显示。
- 右侧抽屉展开时使用 Element Plus 默认遮罩压暗下层页面，抽屉左缘保留 1px 细边和向左渐淡的局部阴影。保留各抽屉原有的外部点击和 Esc 关闭规则。平板上的创建、更新和详情抽屉支持触摸拖动调宽。浅色主题下，创建和更新抽屉内的输入框在编辑前、编辑中和修改后均保持白底。系统设置页沿用其表单样式。
- 右侧抽屉与资产树共用调宽边线样式。竖线与面板等高，宽 3px，圆角 3px，默认透明，悬停使用 `--el-border-color-darker`，拖动使用 `--el-color-primary`，颜色过渡 0.15 秒。抽屉面板左上角和左下角均为 4px 圆角，内容背景沿用外侧圆角。鼠标拖拽区域宽 11px，平板上创建、更新和详情抽屉的触摸区域宽 24px。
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
| 列表工具栏 | 左侧操作、树开关、搜索框外框和右侧按钮（含悬停背景）统一高 30px，图标 14px | `TableAction` 的 `--table-tool-size` 和 `--table-tool-icon-size` |
| 列表行操作 | 常规高 24px，紧凑高 20px，图标 14px | `ActionsFormatter.vue` |
| 树节点行尾操作 | 点击区域 22 × 22px，悬停背景 18 × 18px，圆角 4px | `TreeRootActions.vue` |
| 资产树节点拖拽手柄 | 拖拽区域宽 18px、高度与行高一致，悬停背景 18 × 18px，圆角 4px | `XTree/index.vue` |
| 弹窗和消息确认框的关闭按钮 | × 的笔画加粗，悬停时显示 24 × 24px 的灰色背景，圆角 4px。图标与背景水平、垂直居中，保留原有图标颜色和点击范围 | `src/styles/index.scss` |

- 悬停时显示背景反馈，按住时立即加深一档，松开后按指针位置恢复悬停或常态。按下用 `:active`，选中和展开由组件状态单独控制。保持尺寸和位置稳定，禁用或加载中的操作不显示按压反馈。
- 新增或调整按钮、图标按钮和可点击文字时，检查点击、快捷键触发和 Esc 关闭后自动回焦的样式。自动回焦应保留实际焦点，避免出现粗描边、外圈阴影或残留的悬停底色。仅在本次自动回焦期间抑制这些样式，失焦时清除标记。用 Tab 或 Shift+Tab 导航时仍显示清晰的焦点提示，避免全局移除 `:focus-visible`。Element Plus 下拉菜单按 Esc 关闭后，由 `inputModality` 统一处理触发按钮的回焦描边。
- 普通和实心按钮按下时复用 `--button-pressed-overlay`，默认在当前背景上叠加 6% 黑色，保持原有主题色、文字和边框。自定义悬停色用 `background-color`，避免 `background` 简写清除按压层。纯文字链接按各自交互保留透明背景。危险操作使用当前主题的 `--el-color-danger`。
- 列表普通操作按钮复用 `src/styles/mixin.scss` 的 `table-action-button`。悬停用 `--page-heading-hover-bg`，浅色为 `#f4f4f4`，深色为 `--el-fill-color-light`。首个带语义色的行操作按钮按下时叠加 12% 的当前文字色。
- 折叠和展开列表左侧树时，沿用原有列宽，保持表头和数据单元格对齐。多出的空间留在固定的「操作」列前，允许展示原本需要横向滚动才能看到的列。调整窗口或拖动树的分隔条时，重新适配列宽。
- 列表表头未排序时显示上下双箭头，升序和降序分别显示向上、向下的单个折角箭头，可见尺寸约 7 × 4px。三种状态都在同一位置居中，悬停使用通用提示显示「未排序」「升序」或「降序」。
- 有钉住列时，在最右侧已钉住列的右边缘常显 1px 单元格分隔线，从表头贯穿数据行，水平滚动时保持可见。全部解除后去掉分隔线。悬停已钉住的图钉时只显示灰色背景，图钉保持原位，解除钉住时无拔起动画。
- 列表设置中，已显示且可钉住的字段右侧使用表头同款图钉。悬停字段行或键盘聚焦时显示，已钉住时以主题色常显。支持钉住的触屏设备直接显示。与表头同步，最多钉住 3 列，操作后设置面板保持展开，保留搜索词和原列顺序。「恢复默认」悬停时只显示手形光标，文字颜色不变，不加背景或提示。
- 浅色主题下，列表筛选数量用浅灰胶囊，仅数字用 `--el-text-color-primary` 和 600 字重强调。常规布局胶囊高 16px、最小宽 20px、左右各 6px 内边距，底色为 8% 主文字色。紧凑布局使用 14px 高的不透明中性灰角标。按钮默认透明，悬停或展开用 `--table-tool-hover-bg`，按住时叠加 `--button-pressed-overlay`。松开后按悬停和展开状态恢复，深色主题保留原有配色。
- 「快速过滤」未选中项悬停时，文案使用 `--el-text-color-primary` 并显示同色下划线，移出后恢复。选中项始终保留主题色文案和下划线。两种状态的下划线均为 1px，偏移 4px。
- 左侧树的展开和收起图标始终共用配色，默认使用 `--tree-muted-color`，悬停和键盘聚焦时使用主文字色。列表工具栏的展开按钮与「更多操作」共用 `table-action-button`。默认使用相同的面板底色、1px 边框和 4px 圆角，悬停时同步改变底色和边框颜色，按住时立即叠加 `--button-pressed-overlay`。按 `C` 展开和收起时，关闭已有的快捷键提示。自动回焦或按钮移到静止的鼠标下时不弹提示。鼠标悬停或用 Tab 导航到按钮时才高亮并显示小箭头。展开和折叠按钮的悬停提示在文案右侧显示 `C` 键帽，树内搜索按钮显示 `T` 键帽。
- 列表左侧的资产树每深入一级缩进文件夹图标宽度的 80%（14px × 0.8 = 11.2px），拖拽预览的缩进随图标等比缩放。悬停行左侧缩进空白或展开、折叠箭头时，箭头显示 18 × 18px 的中性灰色背景（`--tree-hover-bg`），圆角 4px。展开和折叠时仅旋转箭头。移到文件夹、名称或行尾按钮时收起箭头背景。叶子节点、加载中和拖拽中不显示该背景。
- 展开或折叠节点与选中节点相互独立。点击箭头、左侧缩进空白或使用左右方向键时，只改变展开状态，保留原有选中项和列表筛选。保留即时悬停和键盘焦点反馈，展开状态本身不加常驻背景或主题色。
- 手动刷新列表时，按当前树的实际选中项和右侧筛选重新查询。树已无选中项时，清除旧的树筛选，保留列表自身的搜索、快速过滤和列筛选。刷新树时保留树内搜索词，清空节点选中状态，右侧列表保持原样。开启「树表联动」时，树结构和数量跟随右侧当前筛选，排除点击树产生的条件。
- 资产授权的树选中范围和列表节点字段分别生效，结果取交集。组织根节点的「授权总数」统计当前范围内所有匹配的规则，包括未绑定资源的规则。每条规则只计一次，点击数字沿用同一范围。
- 所有树的当前选中行与悬停行共用中性灰底 `--tree-hover-bg`，包括资产树、类型树、用户树、标签树、表单树和文件树。选中时名称、数量、括号和分隔符一起使用主题色 `--el-color-primary`，展开箭头和行尾操作图标保持常规颜色。选中行与复选框勾选状态相互独立。列表树相邻行的背景之间留 1px 空隙，行高和鼠标点击范围不变。
- 拖拽预览按行高减少 2px 的比例整体缩放，默认从 28px 到 26px，文字、图标、背景、宽度和缩进一起缩放。按缩放后的尺寸计算抓取位置和视口边界，树内原行和目标行尺寸保持不变。树中原位的源行沿用 `--tree-hover-bg`，文字和图标使用 `--tree-muted-color`。三种状态的背景对比度从低到高依次为树中原行、跟随鼠标的预览首行、可放置的目标行。预览首行在面板底色上叠加 12% 的 `--el-text-color-primary`，在浅色和深色主题下都保持中间灰度。预览子节点保留面板底色。
- 可接收拖放的目标行使用列表工具按钮按下时的灰底，在 `--table-tool-hover-bg`（默认 `--el-fill-color-darker`）上叠加 `--button-pressed-overlay`。保留原有展开箭头，行首不加图标，名称、数量和图标保持原位和原色。提示为「移动到 研发中心 (292) 下」，节点名不加引号。数量按树中可见的顺序显示，包括零值，关闭数量时省略。长名称优先省略，保留数量和结尾。移出或取消时恢复原背景。
- 树节点的「更多操作」与根节点的刷新按钮右对齐。悬停背景保持正方形，默认距行背景右边缘 7px。行宽已为滚动条预留空间，按钮不再扣减滚动条宽度。长名称和数量不能挤压按钮。
- 树设置的「包含子节点」和「移动确认」共用上下排列、左侧连线的 `tree-nodes` 图标。
- 资产树拖拽手柄放在节点行右侧，紧靠「更多操作」左边。悬停拖拽图标时用手掌（`grab`），按住变为握紧的手（`grabbing`）。「更多操作」悬停时用手指（`pointer`）。两个图标的悬停背景均为 18 × 18px，间隔 4px。长名称与数量不能遮挡手柄。触屏选中行保持相同顺序。从手柄或名称拖动时保留抓取位置，跟随鼠标的预览中隐藏手柄和「更多操作」，树中原行的按钮保持原样。
- 鼠标点击打开浮层后，直接按 Esc 或操作后关闭，原触发器都应避免闪现或残留高亮边框。键盘 Tab 导航保留清晰的 `:focus-visible` 反馈。复制成功时原位切换为 `tree-check`，2 秒后恢复复制图标。
- 移动端顶栏左侧菜单按钮在 16px 图标内居中绘制三条水平线，每条线的路径长 11px、线宽 1.5px，两端为圆头。左侧菜单按钮、收起为图标的全局搜索按钮，以及右侧单个图标的悬停和按下背景均为 28px × 28px，圆角 4px，居中显示。组织选择框与展开的搜索框保持 28px 高。菜单按钮保留 40px × 40px 的点按区域，搜索图标保留 36px × 40px 的点按区域。消息、Web 终端、工单、设置等图标之间适当留出间距，方便单独点按。
- 左侧菜单栏底部的折叠和展开按钮共用 4px 圆角。悬停用 `--sidebar-hover-bg`（中性灰 12%），按住时立即加深至 `--dropdown-pressed-bg`（同色 22%）。松开后按指针位置恢复背景，浅深色主题均保留键盘焦点轮廓。

### 悬浮提示

- 按钮和图标操作统一使用 `v-button-tooltip="$t('Refresh')"`，由 `src/directive/buttonTooltip.js` 管理定位、显示和关闭，样式见 `src/styles/index.scss` 的 `.button-tooltip`。同一操作只保留一个提示，清除透传的原生 `title`。图标按钮仍需 `aria-label`，禁用原因可挂在可聚焦的外层元素上。表格内容省略、字段说明和可交互的帮助面板继续使用各自的组件。
- 浅色主题用深灰底 `#252a30` 和白字。深色主题用 `--el-text-color-primary` 作底色、`--el-bg-color` 作文字色。无气泡箭头，统一使用 `var(--list-corner-radius, 4px)` 圆角，字号 12px，行高 18px，内边距上下 5px、左右 8px。宽度随文字变化，最大 360px。保留显式换行，长单词可折行。
- 除下述小面板外，悬浮提示优先在触发项下方显示，包括表格截断文字、树节点数量、字段说明、按钮和菜单项。下方空间不足再自动换向。普通 `el-tooltip` 默认向下，列表自定义 `tooltipOptions` 时保留 `placement: 'bottom'`。
- 按钮提示默认居中，间隔 4px。可用 `v-button-tooltip:bottom-start="hint"` 调整对齐。在常规弹窗、抽屉和下拉菜单内，以最近的面板与视口的可见交集为界，四周预留 6px，滚动或改变尺寸后重新定位。
- 顶栏的提示和一级下拉框统一从顶栏底边下方 4px 开始。完整组织名称的提示以整个组织框定位。组织下拉框以框内的 28px 控件定位，下方留 10px（框底到顶栏底边 6px，另加 4px），收成图标时保持一致。
- 弹窗或下拉菜单的可见宽度不超过 320px 或高度不超过 200px 时，允许提示离开面板。优先在面板右侧显示，与触发项垂直居中，间隔 4px。右侧放不下时换到左侧。两侧可用宽度都小于 120px 时在触发项下方或上方显示，避免遮挡当前字段。允许鼠标穿过同行的其他按钮进入提示并复制文字。独立树分栏仍按自身边界换行。
- 按钮已有清晰文案时避免重复提示。列表「创建」按钮和相邻的下拉箭头都不再提示「创建」，保留禁用原因和额外说明。
- 简短提示文案通常不带末尾标点，保留句中标点、分句和换行。例如「当前时间尚未到达规则的生效时间，或已超过失效时间」。`v-button-tooltip` 只在展示时处理，普通说明型 `el-tooltip` 可复用 `$tooltipText(text)`。数据、标识符、搜索条件和原文预览保持完整，使用 `.verbatim` 或 `.overflow`。
- 所有树的数量提示用一句短语说明统计范围和对象，如「当前节点及子节点的资产数量」。省去标题、冒号、句末标点和手动换行。多个数字分别说明各自的统计范围，通用点击说明只放在「统计数量」分栏标题上。优先单行，空间不足时允许自然折行。
- 树设置中带提示的分栏标题（如「统计数量」）保留点状下划线。悬停时使用普通箭头光标（`cursor: default`），悬停或键盘聚焦时仍显示说明。
- 资产树、用户树和左右分栏等独立区域在容器根元素上标记 `data-tooltip-boundary`，提示优先留在所在区域内，窄树内换行，避免越过分隔线遮住相邻内容。树节点数量悬停时，仅当前数字加粗至 600，并显示 1px 同色下划线，下划线偏移 2px。字号和文字颜色保持不变，括号、分隔符及其余数字保持原样。预留加粗后的宽度，避免相邻内容移动。数字提示沿用全局延迟，提前移出或滚动时取消，移到另一个数字时重新计时。保留键盘焦点和选中行的原有反馈。
- 列表上方的操作按钮、搜索框和筛选入口优先向下显示提示，位于小面板内时优先向侧面展开。空搜索框聚焦前后始终显示相同的“搜索”或原有占位文案，颜色、字号不变。搜索规则只在未聚焦的空框上悬停时提示，聚焦、已输入内容或展开搜索菜单时收起。筛选按钮保留“筛选”和数量，常规与紧凑布局的悬停提示均用 `QuickFilter`（快速过滤）。
- 所有悬浮提示默认在鼠标悬停或键盘聚焦 300ms 后显示，提前移出或失焦时取消。按钮、搜索框、表格、树、设置弹窗和图表共用 `src/utils/const.js` 的 `TOOLTIP_SHOW_DELAY`。`v-button-tooltip` 和 `el-tooltip` 直接使用默认值，悬停说明型 `el-popover` 绑定 `:show-after="$tooltipShowDelay"`。点击展开的菜单和筛选面板无需等待。图表提示在进入有效数据区域后延迟显示，在同一图表内跟随数据点更新。移出时立即取消等待并隐藏，切换图表或打开弹窗时不得残留。
- 鼠标可跨过间隙进入提示框，悬停、拖选及复制文字时保持可见。移出触发器和提示框后延迟 150ms 收起，点击外部、激活按钮或按 Esc 立即收起。触屏点按不弹出悬停提示。操作区域折叠或隐藏后不残留提示。
- 菜单内多项共有的说明放在分栏标题，各选项只解释自己的行为。检查中英文长文案、四周边界、浅深色、文字选择和触屏，确保当前操作可见、提示不越界。

### 下拉菜单和滚动条

- 认证设置将「自动跳转登录」和「自动跳转提示」放在独立的「登录跳转」卡片中。选择框最小宽度为 120px，较长名称按文字宽度展开，窄屏不超过可用宽度。「自动」排在首位，中间按 Core 的跳转优先级列出已启用的第三方认证方式，「内置登录页」排在末尾。选择「内置登录页」时隐藏「自动跳转提示」开关。选定第三方时，在「自动跳转提示」下方使用「更多／收起」展示内置登录页地址，开关状态不影响地址显示。下拉选项和展开说明统一使用「内置登录页」。登录链接由站点地址和登录路径组成，带 `admin=1` 参数，使用蓝色，仅悬停时加下划线。

- 下拉菜单内的搜索框、区域分割线、选项悬停和选中背景等宽，默认距面板左右内边缘各 6px。组织下拉框两侧各内缩 8px。台切换弹窗沿用左栏一级菜单的行内间距。分割线不贯穿面板。复用 `src/styles/_dropdown-menu.scss` 的 `$padding-x` 或 `var(--dropdown-inset)`，在容器或行内只做一次内缩。检查滚动条出现后的左右对齐，保留原有图文对齐和点击区域。
- 一级、二级菜单及表单下拉选项共用 4px 圆角和中性灰背景。悬停用 `--dropdown-hover-bg`（`rgb(128 128 128 / 12%)`），按住用 `--dropdown-pressed-bg`（同色 22%）。深色主题也用这层中性灰，按下时提高与底色的对比度。禁用项和分栏标题不响应按压。
- 二级菜单按最宽一行的实际内容自适应宽度（`width: max-content`），计入图标、选中标记、预览和内边距。子菜单独立计算宽度，清除一级菜单的最小宽度限制，避免按语言预设宽度。最大宽度受视口可用空间限制，长文案换行或省略。树设置、语言、主题和列表搜索的二级选项均遵循此规则。
- Element Plus 菜单和选项复用 `src/styles/index.scss`。自定义下拉行在行元素上使用 `@include mixin.dropdown-item`，交互时用 `var(--dropdown-item-bg)` 绘制背景。需要内缩背景时保留整行点击区域。选中标记与瞬时反馈分开，保留键盘导航。
- 顶部用户、关于和列表操作菜单共用行样式。行高 32px，字号 12px，图标 14px，图文间距 10px，前置图标距面板内缘 20px。用户菜单最小宽度 160px，窄屏受视口限制。退出登录悬停时文案用危险色，背景仍为中性灰。
- 触屏点按顶部菜单外部时收起菜单，包括在 WebKit 中点按静态文字和提示条。点按触发按钮仍可切换菜单，操作二级菜单时保留父菜单。
- 树设置二级菜单按内容自适应时，文案与右侧复选框至少间隔 35px，与一级菜单四字选项一致。左侧图标和文案间隔 8px。复选框右对齐。
- 标签树设置中的「全部标签」单独成组，和上方选项之间使用树设置的标准分割线。
- 资产树设置中「拖拽按钮」和「更多操作」同组，「移动确认」在「树表联动」正上方单独成组，组间用分隔线分开。前面三项默认开启，按用户、页面和树视图分别记忆。前两项只控制按钮显示，隐藏后仍可拖拽节点名称或右击节点。只读树和不支持对应操作的树不显示相关开关。
- 松手后先加载目标的直接子节点，已展开时复用已有子节点，正在加载时复用请求。只展开新父节点，移入节点按正常行高放在子级首位。预览和等待提交期间保留原选中项与右侧列表。加载失败时保持原位置、选择和展开状态。
- 只有新父节点显示移动操作的灰底，沿用 `--tree-hover-bg`。移入行背景透明，悬停右侧按钮时也一样。两种确认模式下，新父节点、移入节点及其拖动前已展开的所有后代同步淡出再淡入两次，每次 680ms，两个方向各 340ms，使用 `ease-in-out`。折叠分支保持折叠，新父节点原有的其他子节点保持原样。
- 等待确认时，闪烁后新父节点恢复正常亮度，移入节点与已展开后代的箭头、图标、名称和数量统一保持 45% 不透明度，各级深度一致。偏好减少动态效果时直接进入此状态。× 和 ✓ 始终清晰。滚出视口再返回时保留待确认状态。
- 开启「移动确认」后，移入行右侧依次显示中性灰 × 和主题色 ✓，与拖拽、更多按钮对齐。使用 `tree-move-cancel` 与 `tree-check`，图标 12px，× 的线条略细、端点内收，使其与 ✓ 的视觉重量相近。按钮常驻中性灰底 18px，圆角 4px，点击区域 22px，悬停和按下逐级加深。
- ✓ 的确认提示连续两行显示「移动节点 A (79)」和「目标节点 B (307)」，中间不放箭头或空行。左侧标签稍淡，两行名称左对齐。数量、括号和分隔符与节点名称同色。数量按树中当前顺序显示，包含零值，多项用斜杠分隔。括号和内部数量作为一个整体换行，不能拆开。隐藏数量时只显示名称。
- ✓ 的提示到「目标节点」结束，省去分割线和确认快捷键。× 的提示为「取消」和右侧的 Esc 键帽。快捷键提示使用 `v-button-tooltip="{ content: $t('Cancel'), shortcut: 'Esc' }"`。按键用 `kbd` 呈现，与文案间隔 8px，不加方括号。触发器用 `aria-keyshortcuts` 标明实际按键。
- 等待确认时保留原选择和列表数据，暂时隐藏原选中行的灰底、名称和数量高亮。树内允许滚动，只有点击 ✓ 才提交。为防误操作，按钮聚焦或滚动失焦后，按 Enter 或空格都不能提交。点 × 或按 Esc 取消。等待确认和提交期间，鼠标移入树区域也不显示刷新、展开收起和更多操作按钮。禁用树头、节点选择、展开折叠、拖拽、右键、分栏调整以及 T、C 和方向键等树快捷键。取消或提交失败时恢复原位置和原选中样式。提交期间防止重复操作，结束后恢复交互。关闭「移动确认」时自动提交。
- 移动提交成功后才自动选中目标父节点，立即刷新其右侧列表一次，目标原本已选中时也一样。同步更新新旧父链和移入分支已加载节点的资产数量，共同祖先只统计一次。以服务端返回的新 key 更新移入分支的层级路径、展开状态和分页链接，保留资源 ID。
- 移动后重新统计数量期间，保留括号，在括号内用一个加载图标代替数字。复用节点展开时的 12px 图标和旋转动画，颜色跟随数量。只在本次刷新中的节点显示，分批返回时逐项恢复数字。其他节点的数量保持不变，关闭数量显示时不显示加载图标。
- 资产树节点的「更多操作」与右键菜单使用同一个无气泡箭头的面板。右击节点或点击按钮时，侧向展开的菜单上边框与节点悬停背景上边缘对齐，底部空间不足时向上避让。点击按钮优先在其右侧展开，间距 4px。窄屏上下展开时也保留 4px 间距，避开顶部导航。
- 单选下拉菜单有功能图标时，图标放在最左侧，文案靠左，对勾放在文案后并沿菜单右侧对齐。适用于树视图切换、节点内容、排序和搜索范围。表头「有效」等纯文字菜单默认把对勾放在左侧，距文字 10px。
- 台切换弹窗遵循左栏一级菜单规范，当前台不用对勾。
- 用户菜单的语言和主题二级菜单从触发项向左展开，对勾统一靠右，贴近父菜单。语言选项即使没有功能图标，也保持文案靠左、对勾靠右。
- 独立对勾使用 `src/icons/svg/tree-check.svg`，16 × 16 画布，1.5px 线宽，两段 45° 斜线，圆头圆角。组件用 `<svg-icon icon-class="tree-check" />` 或 `<Check />`，样式绘制时复用 `mixin.check-mark`。
- 复选框选中时使用主题色底和居中的白色小勾。通过 `mixin.checkbox-mark` 使用专用的 `src/assets/img/checkbox-check.svg`，勾形随框内尺寸等比缩放，16px 框中的勾约 8.5 × 6px。框体保留原尺寸。半选时显示居中的 2px 粗圆头横线，长度为框宽的一半。禁用状态沿用禁用配色。
- 使用对勾的单选菜单每行在同一侧预留 16px 的 `tree-check` 空间，仅选中项显示对勾，切换时图标和文案保持对齐。对勾与文案都用 `--el-text-color-regular`，选中项无常驻底色。所有行共用中性灰悬停和按压反馈。
- 统计数量等多选项以及「树表联动」等独立开关保留复选框。切换树视图时保留当前页面的联动状态。
- 关于菜单的外链在悬停或键盘聚焦时显示右对齐的方框右上角箭头，复用 `src/assets/img/menu-external-link.svg`。
- 带独立搜索框的下拉菜单展开时，自动聚焦首个可见、可用的搜索框，有内容时选中全文。复用 `src/utils/vue/dropdownSearch.js` 的 `focusDropdownSearch`，仅在打开时执行，避免加载选项后抢回焦点。已隐藏的树搜索框保持隐藏。搜索框外框高度通常比选项悬停背景小 2px，按实际着色区域计算，不含行间留白。
- 列表搜索框（`TagSearch`）直接过滤字段，下拉菜单中不再放第二个搜索框。未指定字段时，聚焦空框显示全部可用字段。输入后按字段名称或标识匹配，忽略首尾空白和英文大小写。没有可用字段或没有匹配项时收起菜单，保留输入和焦点。删字后有匹配项时重新展开，清空后恢复全部字段。
- 输入时只在本地过滤字段。直接按回车按原文搜索列表，按 ↓ 进入匹配项后可用方向键和回车选字段。选中字段后清空用于找字段的文字，接下来输入的是条件值。二级菜单首行与对应父项水平对齐，优先向右展开，空间不足时换到左侧或沿视口边缘移动。滚动时跟随父项，父项移出可见区后隐藏。
- 列表搜索的字段菜单和操作符菜单与树设置共用 `src/styles/_dropdown-menu.scss`。面板四周各留 6px，采用同一套浅色和深色文字、边框、阴影。选项高 32px，字号 12px，字重 400。搜索菜单的文案和右侧标记距悬停背景两侧各 8px，分组标题与选项文字左对齐。
- 字段二级菜单从 160px 起按内容加宽，最大 350px，空间不足时按可用宽度收窄。字段名、选项文案靠左，展开箭头、单选圆点和复选框靠右。文案与选择控件之间预留 35px，长文案省略。复选框为 14px，选中时使用专用的白色小勾。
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
