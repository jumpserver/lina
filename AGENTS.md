# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## What this is

Lina is the web frontend for **JumpServer** (a bastion/PAM platform). It is a Vue 3 + Element Plus SPA that talks to the JumpServer API server. It cannot run standalone — a JumpServer API backend must be reachable (set `VITE_CORE_HOST` in `.env.development`).

- Node `>=24 <25`, yarn `>=4` (`packageManager: yarn@4.13.0`, Berry with `nodeLinker: node-modules`). Enable via `corepack enable`.
- Build tool is **Vite (rolldown-based)**; lin/format use **oxlint / oxfmt** (not eslint/prettier).

## Commands

```bash
yarn serve            # dev server on :9528 (alias of `yarn dev`)
yarn build:prod       # production build (use this, not bare `yarn build`)
yarn preview          # preview built output on :9526
yarn lint             # oxlint over src + vite.config.js
yarn fix              # lint:fix + oxfmt --write (run before committing)
yarn fmt:check        # formatting check only
```

There is **no unit-test framework** in this repo — do not assume `yarn test`. Verify changes with `yarn lint` and `yarn build:prod`.

i18n tooling (translations live in `src/i18n/langs/*.json`):

```bash
yarn vue-i18n-report      # list missing/unused keys
yarn diff-i18n            # python diff en vs ja/zh_Hant
yarn apply-i18n           # python apply across locales
```

## Dev environment / proxying

`vite.config.js` proxies API/WS traffic to the backend during dev. `base` is `VITE_PUBLIC_PATH` (default `/ui/`). Key proxy prefixes → targets:

- `/api/`, `/core/`, `/static/`, `/media/` → `VITE_CORE_HOST` (the JumpServer API)
- `/ws/` → `VITE_CORE_HOST` (websockets)
- `/koko/` → `VITE_KOKO_HOST` (terminal service), `/luna/`, `/guacamole/`, `/facelive/`, `/chen/` → other JumpServer services

`@` is aliased to `src/`. Env vars must be prefixed `VITE_`.

## Architecture (the parts that span files)

**Bootstrap** (`src/main.js`): registers Vuex `store`, `router`, `vue-i18n`, Element Plus (default `size: 'small'`), global directives, SVG + Element-Plus icons, and exposes `this.$axios` (the configured `src/utils/request.js` client). `$t`/`$tc` are wired as global properties.

**Request layer** (`src/utils/request.js`): single axios instance with `baseURL = BASE_API`. Request interceptor injects `X-CSRFToken` (from cookie), `X-JMS-ORG` (current org id), and `X-TZ`. JumpServer is **multi-org** — most API calls are scoped to the active organization via that header, managed in `store/modules/users` + `store/modules/app`.

**Permission-driven routing** (`src/router/`, `src/guards.js`, `src/utils/jms/index.js`):

- `constantRoutes` are always present; `viewRoutes` (console / pam / audit / workbench / tickets / settings / profile / reports) are gated by backend permissions.
- `router.beforeEach` in `guards.js` lazily generates the routes/menu for the current "view" via `store.dispatch('permission/generateViewRoutes')` after the user profile loads.
- Use `this.$hasPerm(perm)` (global) or the `v-perm` directive (`src/directive/permission`) — render-time permission checks, **not** DOM-removal directives.

**Layout system** (`src/layout/`): the single top-level `Layout` (`layout/index.vue`) renders the fixed navbar (`NavHeader`), side menu (`NavLeft`), and `AppMain` (the `<router-view>` host). The fixed navbar's space is reserved once via `app-wrapper { padding-top: $headerHeight }` (`$headerHeight` in `styles/variables.scss`) — do **not** re-offset `.main-container` with `margin-top`/`top`, that double-counts and was the source of layout gaps. Note: `settings/index.vue` uses `extends: Layout` (a quirk of the settings route).

**`Generic*` page orchestrators** (`src/layout/components/Generic*`): the building blocks every CRUD view composes. `GenericListPage` = `Page` + `GenericListTable`; plus `GenericCreateUpdateForm`, `GenericDetailPage`, `GenericTreeListPage`, `GenericListDrawerPage`, etc. New resource views are almost always assembled from these rather than hand-built. Inside them, `Page` → `PageContent` (`.wrapper-content`) and `TabPage` (`.tab-page-content`) are the scroll containers.

**Config-driven forms & tables** (the highest-leverage abstraction to understand):

- `src/components/Form/DataForm` + `AutoDataForm` render forms from a JS config (`fields`, `fieldsMeta`, `el` props per field) rather than hand-written templates. `AutoDataForm` can derive fields from the API's OPTIONS metadata; nested objects render via `NestedField`. `DataForm/index.vue` owns the canonical form styling (label widths via CSS vars `--label-width`/`--form-column-gap`, 30px control height, input border resets). Custom field widgets live in `src/components/Form/FormFields`.
- `src/components/Table/ListTable` (+ `AutoDataTable`, `DataTable`) render tables from config; cell renderers are in `Table/TableFormatters`.

**Styling conventions** (enforced inconsistently across the app — match the canonical sources):

- Cards: base component is `IBox` (`components/Common/IBox`, wraps `el-card`). All padding lives in `el-card__body`/`__header` (20px, body is `display:flex; flex-direction:column`); the outer card sets none.
- Scoped styles reach Element Plus internals via `:deep()`. Several Element Plus components (`el-drawer`, dropdowns) **teleport to `<body>`**, so their internals must be styled in a **non-scoped** `<style>` block or via the component's `*-class` props (e.g. drawer `header-class`/`body-class`/`modal-class`), not scoped `:deep()`.
- Element Plus icons are globally registered (`src/icons/element-plus-icons.js`) as PascalCase — use `<el-icon><Close /></el-icon>` directly, no per-file import.

**State** (`src/store/modules`): `users` (profile, current org, perms), `app` (device/sidebar, org switching), `permission` (generated routes/menu), `settings`, `table`, `tagsView`, `common`, `assets`, `chat`.

## Conventions

- Reply and write UI text in the user's language; user-facing strings go through i18n (`$t`/`$tc`), with keys in `src/i18n/langs`.
- Keep JumpServer terminology distinct: use “用户” / “user” for people using the platform; “账号” / “account” refers to asset accounts. Apply this distinction to titles, descriptions, labels, and translations without renaming actual asset-account concepts.
- This is a Vue 3 migration branch (`v5_vue3`) off Element UI → Element Plus. Watch for Vue-3-specific gotchas the codebase has already hit: prop `default()` factories are **not** bound to the instance (`this` is undefined — import singletons like `@/store` directly); `el-link` `underline` takes `'always'|'hover'|'never'`, not boolean.
- Run `yarn fix` (lint:fix + fmt) before committing. Commit messages in this repo use Conventional-Commit prefixes (`fix:`, `feat:`, `perf:`, `style:`).

## Settings card layout

- The authentication-security demo has two independent card columns: login protection, user security, and advanced OTP on the left; one MFA card on the right. Within MFA, place the global scope and login-page MFA fields above the common settings, with a divider between these areas. Add a second divider below MFA verification validity and its description, before email verification and allowed methods. Keep the first divider visible when login-page MFA is hidden. Keep one flat form model and save flow across both columns; stack the columns in order on narrow screens.
- Apply this convention to all settings cards as pages are updated: title, one-sentence description without trailing punctuation, then a divider above the configuration fields.
- Size each card to its own content and top-align cards in the same row. Do not stretch adjacent cards to equal heights.
- When a field label and its value control or control group fit on one row, left-align the label and right-align the control. If they do not fit, place the control below the label and left-align it, with the description below the control. Controls may retain a suitable existing width; do not force wrapped controls to fill the row. This positions the control itself, not the text inside inputs.
- Align all labels to the same left edge. Controls sharing a row with their labels align to the same right edge within each card, with at least 5px between label and control; wrapped controls align to the labels' left edge. Do not apply the withdrawn 80/20 description/value width policy.
- Text inputs use `--settings-control-width`, currently 230px. Preserve the original shared numeric-input default of 144px including any unit append (`--settings-number-control-width`); configure exceptions through the `SettingsNumberInput` width prop rather than changing its default. The authentication-security OTP validity-attempts field explicitly passes `el.width: 230` to match the name field. Keep `max-width: 100%`, consistent right alignment, and the existing narrow-card wrapping behavior. The prior all-inputs-at-230px trial was narrowed to this OTP-specific parameter.
- Settings text fields remain directly visible input boxes with their existing length limits. The text-display/edit-icon proposal was withdrawn; do not add a separate read/edit mode. The bottom Save changes action remains the only persistence action.
- Use `SettingsInput` for plain text with a full-value hover title and optional soft character limit. A configured maxlength displays current/maximum inside the input but must not truncate typing or paste; only the current count turns red when over the limit. Keep a matching field validation rule so invalid drafts cannot be submitted. Count Unicode code points consistently with backend validation. Do not expose password values in hover titles.
- Validation errors use a single 1px red input border without an additional inset shadow; avoid visually doubling the error outline.
- Keep field labels on a single line and size their area to the text rather than a fixed percentage. Let the control wrap to a left-aligned next line if the pair does not fit. Only when the label itself exceeds the whole card width may it use ellipsis, retaining the complete text in its tooltip/title and accessible label.
- When a label and control share a row, align their tops, including inputs, switches, radio groups, and checkbox groups. Do not vertically center controls against the combined label and description.
- Put field descriptions on separate, full-width rows below the label and value. Keep multiple help or validation messages in document order without overlapping them. Do not add horizontal dividers between individual fields except the two explicitly requested MFA section dividers described above.
- Allow translated text, options, and controls to adapt on narrow screens. Field descriptions should wrap across the available card content width rather than being constrained to the label column.
- The authentication-security page's global MFA scope is an exception to the horizontal field layout: place its radio options vertically below the field label, with a radio marker, option name, and description beneath each name. Use an open list without option borders, subtle gray hover/selected backgrounds, and a clickable whole option row; the field label itself remains non-interactive.
- On the authentication-security page, switch field labels occupy a clickable left area of roughly 50% of the field row and show a pointer cursor like the switch itself. Use proportional sizing rather than a fixed pixel extension; let long labels expand beyond half the row to preserve their text, with responsive control wrapping when needed. Use native label activation so disabled controls and field dependencies remain intact. Field descriptions and labels for other control types remain non-interactive.
- Migrate pages individually through `src/components/Settings/SettingsForm.vue`; authentication security is the first consumer. Shared settings styles remain scoped to these opt-in components, never to global DataForm or unrelated console, workbench, audit, or create/update drawers.
- Use `src/components/Settings/README.md` for the shared API. Change `SettingsCard.vue` for common card appearance, `SettingsSaveBar.vue` for the floating save bar and its warning animation, `SettingsDataForm.vue` for field layout, and `SettingsFormRenderer.vue` for independent responsive columns. Update shared components as more pages migrate rather than copying their CSS or save flow into views. Keep MFA policy and other domain-specific dependencies in the page or its business controls.
- Declare card descriptions, column placement and compact spacing in the third item of each top-level fields group. Pass numericFields/unorderedFields explicitly; shared code must not hardcode a page’s setting names. Use afterSave or submitSuccess for page-specific successful-save side effects, after the shared draft baseline has advanced.

## Settings save behavior

- Apply the authentication-security page's save strategy as other configuration pages are migrated. This is a future migration convention, not authorization to change every page at once.
- Keep changes as a local draft until the user clicks “保存更改” / “Save changes”. Use a theme-colored save button and a plain-text “重置” / “Reset” button; reset restores the most recent successfully saved values.
- Compare current values against the last confirmed saved baseline and PATCH only genuinely changed fields, including fields actually changed by dependent controls. Skip requests when there is no difference. Normalize numeric representations and unordered selection sets when appropriate, but preserve the meaning of ordered lists.
- Verify that the endpoint supports partial updates. Backend validation must resolve omitted dependencies from existing settings instead of treating them as disabled or requiring unchanged fields to be resubmitted. Retain each page's necessary validation, value cleaning, and successful-save side effects.
- Capture an immutable snapshot of the submitted changes. On success, merge confirmed values only for submitted fields and advance their saved/reset baseline. Do not replace the whole form with the response or overwrite edits made while the request was pending, even for the same field. On failure, retain the draft and do not advance the baseline.
- Keep existing form components, focus, scroll position, and layout stable during and after saving. Disable save/reset while a request is pending to prevent duplicate actions; preserve any continued field edits. Do not flash the entire form into a disabled state or remount it after success.
- Show the bottom save bar only for unsaved changes. Hide it when values are reverted, reset, or successfully saved; keep it visible if changes remain or saving fails. Retain stable layout space when hidden so page height and scrollbar width do not jump, and make the hidden bar inaccessible to pointer, keyboard, and assistive-technology interaction.
- Present the save bar as a wide floating action bar slightly inset from both sides of the settings content, with a small bottom offset, an opaque theme background, and a soft shadow. Keep its hint and both buttons on one row. On narrow screens, prioritize showing both buttons in full and truncate the single-line hint with a trailing ellipsis, exposing its complete text on hover. This replaces footer wrapping only; existing card-text wrapping rules remain unchanged. Both the full-width edge-to-edge variant and the narrow, content-sized centered variant were withdrawn. Hide the whole bar and its controls together so child button transitions cannot leave a visible afterimage; preserve its layout space.
- While the authentication-security page is active and has unsaved changes, block buttons outside the current form and navigation before they act. Give feedback only on the bottom save bar, with one subtle shake, a soft pale-pink background, and a #F46767 border. The earlier dark-red background was withdrawn. Do not show a top warning toast. Hold the warning appearance for one second, then gradually fade the background and border back to normal instead of clearing them abruptly; repeated attempts restart the feedback. Implementation note: #FFF3F3 is the current pale-pink background choice, not a user-specified hex value; retain dark hint and Reset text. Respect reduced-motion preferences, and clear feedback timers/animations when the draft becomes clean or the page is deactivated/unmounted. The feedback timeout must not disable unsaved-changes protection. Keep current-field editing and the page's save/reset actions available under their existing validation and pending-request rules.
- Scope this protection to the active authentication-security page; do not intercept actions on other pages. Release the block when successful saving, resetting, or reverting values leaves no unsaved changes. Keep the protection if saving fails or changes remain, including edits made during a save request.
- Show “更新成功” / the localized update-success toast after a successful save. The left-hand save-bar hint is “注意！已有新的变更，尚未保存。” in Simplified Chinese, with equivalent localized wording. In its normal state, render it in black text at the same 13px font size as Reset; the current user-requested trial uses regular rather than bold weight. Preserve the responsive footer layout without adding persistent “saving” or “saved” status text.
