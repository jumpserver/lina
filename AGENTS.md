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
  - **Lina corner radius** defaults to `4px` for controls and surfaces with a border or background. This includes inputs, buttons, icon hover and pressed backgrounds, cards, panels, dialogs, popovers, select controls and dropdown menus. Prefer `var(--list-corner-radius, 4px)` for the default.
  - Adjust the radius locally when a specific toolbar, button or display area needs a different shape. For example, connected buttons can share rounded outer corners and keep their inner edges square.
  - Cards use `IBox` (`src/components/Common/IBox`, wraps `el-card`) with padding inside `el-card__body`/`__header`.
  - Reach Element Plus internals in scoped styles with `:deep()`. Components that teleport to `<body>` (`el-drawer`, popovers, dropdowns) require non-scoped styles or `*-class` props (e.g. `header-class`/`body-class`/`modal-class`).
  - Element Plus icons are registered globally as PascalCase (`src/icons/element-plus-icons.js`) — use `<el-icon><Close /></el-icon>` directly without per-file imports.
  - Mobile taps must never show a button's hover tooltip. Bind `:disabled="$hideButtonTooltips"` on action tooltips, combining it with any existing disable condition. Keep accessible labels, intentional help, menus and confirmation dialogs available. Verify that tapping a button leaves no delayed tooltip after the action, including when its panel closes.
- **State (`src/store/modules`)**: `users`, `app`, `permission`, `settings`, `table`, `tagsView`, `common`, `assets`.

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
