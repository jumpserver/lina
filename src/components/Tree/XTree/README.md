# XTree contract

Use `TreePanel` for tree surfaces in pages, forms and dialogs. Its default
renderer is `XTree`. Both the regular and virtualized Element Plus trees use
the same node slot.

## Loading

While loading the structure, use the same 12px ring as the expand arrow.
Center it horizontally, 40% down the tree body, excluding the toolbar.
Render node names immediately. Show counts, including zeros, as batches
finish. Leave missing or disabled counts blank. Node moves keep their inline ring.

Bind the toolbar indicator to `countStatus`, including when a wrapper owns
the toolbar. When counts are enabled, show it immediately on initial load
and manual refresh. For tree searches, linked list searches, expansions and
subsequent child pages, apply one 300ms delay across the node and count requests.
As soon as the indicator appears, stagger the bottom-up fills on muted tracks.
Keep them moving across the handoff from nodes to counts. Remove the icon
immediately after the last batch. Requests completed during the delay skip the animation.
Show errors immediately.
Use `trackCountRequest(keys, signal, load)` for separate metrics
and child pages that carry counts. The indicator shares the search and settings
icon color while pending. A failed request turns it red and exposes the error
on hover until the affected keys are retried or the tree is refreshed.
Ignore cancelled or superseded requests.

Use `createXTreeSetting` and choose one loading mode:

- `static`: render `initialData` without requesting an API.
- `eager`: request the complete tree from `dataSource.root`.
- `lazy`: request the root first and call `dataSource.children` on expansion.

`dataSource` has one contract for synchronous loaders, asynchronous loaders,
and declarative HTTP operations:

```js
const setting = createXTreeSetting({
  loadMode: X_TREE_LOAD_MODES.LAZY,
  dataSource: createXTreeDataSource(request, {
    root: '/api/tree/',
    children: {
      url: '/api/tree/',
      params: ({ parent }) => ({ key: parent.id })
    },
    search: ({ keyword }) => localSearch(keyword)
  })
})
```

Supported operations are `root`, `children`, `search`, `metrics`, `create`,
`update`, `remove`, and `move`. An HTTP descriptor may configure `method`,
`url`, `params`, `data`, `options`, `when`, `empty`, and `transform`. Each value
may be static or derived from the operation payload.

Use `dataSourceContext` to add reactive business state, such as permission
scope, ordering, or search target, to every data-source call.

## Composition

Configure `XTree` with settings and the `toolbar-prepend`, `tools-menu`,
`node-icon`, `node-actions` and `rMenu` slots. The `TreePanel` header slot
provides the title or view switcher for `TreeToolbar`. Domain wrappers such
as `UserTree` and `NodeAssetTree` use this toolbar for custom controls and
delegate loading and row rendering to `XTree`.

The optional `count-footer` slot receives `{ status }` below the scrollable
tree and replaces the toolbar count indicator. The favorite folder picker
keeps this row mounted even when idle and delays the indicator by 300ms.

The primary asset tree in `AssetTreeTable` sets `nodeIndent` to 80% of the
14px folder width (11.2px per level before preview scaling). With
`isAssetTree` enabled, hovering the leading space or chevron highlights
the 18px square around the chevron. Keep this feedback separate from
hovering the folder, label or trailing actions. Clicking the chevron or
indentation and using Left or Right only change expansion. Preserve the
selection and list filters.

In every tree view, the selected row keeps the neutral hover background
and applies the primary theme color to the name,
counts, parentheses and separators. The controls keep their normal colors.
Leave a 1px gap between adjacent backgrounds without reducing the row's
hit area or changing the virtual list's row height.

Use `TreeContextMenuItem` in the `rMenu` slot for additional node actions.
Set `alignContextMenuToRow` to align the top edge of the menu with the top
edge of the highlighted row for both right-click and the More button.
Shift the menu up as needed to keep it in the viewport.
The menu has no arrow. It opens 4px to the right of the More button, or
above or below it when there is too little horizontal space.
Set `showMenuButton` to reveal the row's menu button on hover or keyboard
focus. Touch devices and phones keep it visible on the selected row.
It uses the same actions and permissions as right-click. Hovering alone
does not select a row or load menu data.
Enable `showDragHandle` to reveal a grip for movable nodes just left of
More at the right end of the row. Keep 4px between their 18px square hover
backgrounds. Use `grab` over the handle, `grabbing` while pressed and
`pointer` over More. The drag target spans the row height. Preserve the
pointer's grab position. Omit both actions from the floating preview and
leave the original row's controls in place. Group Drag handle and Actions
together. Give Confirm moves its own section immediately above Link tree
to list. Drag handle, Actions and Confirm moves default to checked.
Only configured controls appear on editable trees.
`TabTree` stores each preference separately per user, page and tree view.
Right-click and dragging by name still work when the buttons are hidden.
For virtual trees with a `dataSource.move` handler, the grip accepts touch
drags. Swiping elsewhere scrolls the tree. Both pointer and mouse drops
use the same destination checks and confirmation controls.
On drop, wait for the destination's direct children before showing the
moved branch first at its normal row height. Expand the destination
without changing the selection or fetching the list during preview
or submission. Reuse existing children and in-flight loads. Keep the
original position if loading fails. In both modes the destination and
moved row fade out and in together twice, 680ms per cycle.
Skip the effect for reduced motion. Never wait for it before submitting.
While awaiting confirmation, keep the hover background on the destination
parent only. Hide the previous selection highlight. After the pulses, dim the
moved row and all its expanded descendants to 45% opacity. Keep Cancel and
Confirm at full opacity throughout.
Align both 12px icons with Drag and Actions, each on an 18px neutral square with a 4px
radius inside a 22px click target. The check mark's tooltip shows the source
and destination names with their counts. Only clicking or tapping the check
mark submits the move. Enter and Space must never submit it, even after
scrolling remounts the controls. Keep scrolling available while the tree is locked.
Cancel, Escape and failed submissions restore the position and selection.
With confirmation off, submit automatically. Block overlapping moves.
Use `tree-nodes` for the include-descendants count and Confirm moves settings.

Only after a successful write, select the destination parent and refresh
its list once, even if its URL is unchanged.
Refresh counts for the loaded branch and both parent paths once per UUID.
While a move count is pending, keep its parentheses and use the same
12px loading ring as the expand arrow. Restore each count as its batch
finishes. Leave unrelated rows and hidden counts alone.
For asset nodes, fetch the new key by UUID and replace the old prefix in
loaded descendants, expansion state, child views and pagination links.
If that lookup fails, use UUIDs for subsequent child loads. A successful
write must never be rolled back by a failed detail request.
Favorite folders use stable IDs. The workbench sends the source folder
and destination parent to `dataSource.move` and keeps descendant IDs intact.

Dragging an expanded node folds it in place and shows its visible
branch in the preview. Scale the preview uniformly to reduce each row by
2px (28px to 26px by default). Scale the grab offset and use the rendered
width to keep the preview on screen. Keep the source row on `--tree-hover-bg`.
Tint the first preview row with 12% of the theme's primary text color.
Keep its contrast against the panel between that of the original row
and the pressed destination in both themes. Leave preview children on
the panel background. Keep the chevron and other contents
in place, with their usual colors and no extra icon. The move hint shows
the unquoted destination name followed by the same counts as the tree.
Truncate only the name when space is limited.
A node cannot move into itself, a descendant or its
current parent. Use `disableMove(node)` for protected sources such as organization
roots. They can still receive nodes.
`disableUpdate` and `disableDelete` take a node predicate. When availability
depends on counts, `prepareMenu({ node, amount, scope, leaf }, signal)` runs
on opening and when the displayed count changes. The signal aborts pending
work when the menu closes or its target changes.

Use `TreeToolbar` and the shared header, title, icon and search mixins in
`XTree/_toolbar.scss`. The divider spans the full header width.
The header uses 13px titles, 28px buttons
and 14px icons. Menu levels share 12px text, 32px rows, 6px vertical
padding, 8px horizontal padding and 4px corners.

In the view picker and other single-choice menus with icons, keep the
option icons on the left and align `tree-check` to the right. In text-only
menus, place the check on the left. Reserve 16px for it on every row and
show it in the regular text color only on the current row. Use neutral
hover and pressed backgrounds. Keep checkboxes for independent toggles
and multiple choices.

Use `TreeSettingsGroup` for a standalone checkbox and `TreeSettingsSubmenu`
for settings with options. The submenu takes a title and icon. It forwards
the group settings and events and can show a preview below the options.
Size the submenu to its widest row, including the preview, icons and
selection controls. Clear the parent menu’s minimum width and cap the
submenu width at the available viewport space. Leave 8px between an option
icon and its label and at least 35px between the label and a trailing
checkbox, matching the primary menu's four-character Chinese options.
Use `multiple` with an array of selected values for checkboxes. Each option
has a value, short label and icon. Use `option.help` for a single option
and `listHint` on the group title for information shared by all options.
Keep the dotted underline and the default arrow cursor on titles with hints.
These hints open on hover or keyboard focus. Compact menus place them to the right or left.
Selecting a new value emits `change` and
keeps the menu open for further adjustments. In a collapsible sidebar,
`TreeToolbar` places the collapse button at the left of the header,
before the title or view selector. Press C to toggle the sidebar. The
expand button appears before the first table action.

Use Up and Down to preview a menu item or tree row with its hover style.
Enter or Space activates it. Left and Right collapse and expand tree rows.
In tree settings, hover over a row, tap it on a touchscreen or press Right
to open its submenu. Left or Escape returns to its trigger.

Bind `v-model:enabled` on `TreeSettingsGroup` to place a 14px checkbox at the end of its row.
Omit `options` for a standalone checkbox. Use `toggleHint` for help
that applies to the entire row. Both XTree and NodeAssetTree pass the
available node actions and their saved preferences to TreeToolbar.
The list-linking control remains the last item when available.

`TreeCountMenu` uses the name of the resource counted in the list and shows a live
preview. Asset and account nodes support direct counts, subtree totals, or both.
Single-metric trees provide one checkbox. Clearing the selection keeps the preview
and hides its numbers. `TabTree` saves the preference per user, page and view.
Standalone pickers can supply a `countPreferenceKey`. Permission trees store
their choices with their existing settings.

When `amountsEnabled` is false, XTree hides counts and stops requesting
metrics. Counts embedded in type names remain available in memory.
Asset and account scopes still filter the list. Permission trees use
the effective scope when counts are hidden and restore the saved columns
when counts are enabled again. Use `countResource: 'none'` on trees without
a count metric.

For a form that needs native checkbox propagation, use
`<TreePanel component="el-tree" :show-header="false" />` with Element Plus
tree props and events. The role permission and playbook editors use the
default slot of `TreePanel` for the zTree adapter and share `TreeToolbar`.

A virtual node can be expanded while its first child request is pending.
Use the `expanded` slot prop for the folder icon. It becomes true when the
node has visible children. Counts follow the name. Hidden actions take no
space. Leave at least 25px before More. When a grip is visible, keep at
least 8px between the count or name and the grip.
On hover, long names scroll to the end and slow to a stop. Clicking the row
preserves progress. Leaving it or starting a drag restores the beginning.

Keep count hints inside the tree's `data-tooltip-boundary`. Use the shared
`v-button-tooltip` directive with a lazy content function so only the
hovered or focused count resolves its description. Describe the scope and
resource in one short phrase. Omit headings, colons, final punctuation and
manual line breaks. Keep shared instructions on the count menu heading.
Use the default 300ms
delay for each count. Switch just the hovered number to weight 600
without changing its color or underlining it. Reserve its semibold width
so the separators, parentheses and other counts stay in place. Show the hint below the
count first and flip when the tree has too little space. Cancel pending hints
and dismiss visible ones on scroll before a virtual row can be reused.

For search below the title, set `showSearch: true`. The search button toggles
the input and Escape closes it. Press T outside an editable field to open
or focus the active tree's search. The empty node search field shows a
T keycap on desktop. `TabTree` remembers search visibility in browser
storage per user, page, `searchPreferenceScope` and tree view. Standalone
trees can supply a `searchPreferenceKey`. Only visibility is persisted.
Restoring an open field leaves focus in place. Scrolling down adds a subtle
shadow beneath the header or search field. The divider beneath an open
search field appears only while the tree is scrolled down.

Hovering the node area reveals Refresh on the first root row, aligned with
Settings. On that row, More appears to the left of Collapse or Expand and
Refresh. On other rows, align More with Refresh. Keep its 18px square
hover background inside the 22px square button. The row width already
accounts for the scrollbar, so keep the same right inset when scrolling.
The header and search field are outside this area. Keyboard navigation
reveals the actions on the focused row.
Collapse all closes every branch. In a single organization the same button
then opens only the root, leaving deeper branches closed. The global
organization has no shortcut to reopen roots. Touch devices show available
actions without hover. Press C to hide the left sidebar, including while its
settings menu is open. Press C again to restore it. Both C and T leave
text input and shortcuts with modifier keys alone.
XTree handles expansion and collapse. Domain wrappers with
`:show-toolbar="false"` handle its `refresh` event to reset their own state.
The role permission editor sets `actionsInHeader: true` on the zTree
adapter to place the same controls beside its Update button.

Set `showSearch: true` with `searchPlacement: X_TREE_SEARCH_PLACEMENTS.HEADER`
to keep the search input visible in XTree's own in-flow toolbar. When composing
it with `TreePanel`, set `showHeader: false` so only that toolbar is rendered.
The default `X_TREE_SEARCH_PLACEMENTS.PANEL` keeps the search action in the
shared tree header and opens the input above the tree body.

Use `initialExpandedKeys` (an array or a function returning an array) to define
the initial expansion for a business tree. `TreePanel` also proxies XTree's
shared selection and expansion methods: `selectNode`, `clearSelection`,
`getExpandedKeys`, `setExpandedKeys`, `expandAll`, `collapseAll`, and
`expandToNode`. A single collapse action closes all branches, leaving only
root nodes visible. The panel also proxies
`showOnlyNodes(nodeIds, options)` and `restoreAllNodes()` so a composition can
configure a temporary visible scope without replacing the shared renderer.
Configure `countUrl`, `loadNodeAmounts`, or `dataSource.metrics` to load counts
asynchronously; XTree batches those requests progressively for the visible rows.
Use `tree-metrics/` endpoints for these requests. The default `countUrl` contract
posts `resources: [{ type: 'node', id }]` and `metric: 'asset_all' | 'asset_direct'`;
results use `{ type, id, count }`. Account trees use the same typed resource
identities for both nodes and assets, with `include_descendants: false` only
when requesting direct node account counts. For both columns, pass
`include_direct: true` on the totals request. Each node also returns
`direct_count`. Linked lists use `tree_scope=all&tree_include_direct=1` for
both counts. Asset rows still carry just one count.
Type trees request structure with `count_resource=none` and load counts from
`nodes/category/tree-metrics/` independently through `createTypeTreeMetricsLoader`.

NodeAssetTree pages each expanded parent's direct child nodes first, then its
direct assets. Empty pages advance to the next cursor or phase without marking
the parent complete while more children remain.

Use `createNodeAssetListSetting` from `Apps/AssetTreeTable/nodeAssetTree`
for account, discovery, risk and asset permission lists. This preset enables
`showDisplayContent` on the shared `NodeAssetTree` and keeps preference keys,
metrics, filters and asset commands specific to each page. Changing the mode
or order clears selection and its list filters before reloading the tree.
The saved `displayMode` chooses both types, nodes only,
or assets only. It also sets the search target and replaces the per-node and
advanced search controls. In assets-only mode the node data source returns
organization roots, then pages each root's subtree assets with `all=all`.
Search omits ancestors. Other pages keep their own node and search controls.

In both mixed and assets-only modes, the display submenu includes an asset
address checkbox and asset sorting. Hiding addresses leaves only name sorting.
Showing them again restores the saved sort preference. Asset labels show
the sort field first and separate the two fields with a middle dot when both are present.
The tree restarts only when the sort order changes. Searching by address remains available.
Nodes-only mode hides both controls and retains their values. Trees without
the display submenu keep separate controls. Addresses are visible by default.
`TabTree` remembers the choice per user, page and tree view.

Hovering over a count, including zero, highlights just its digits and
shows the metric description. Use `getNodeAmountTitle(node, amount)`
to describe a custom metric. For type-tree APIs that append counts to names,
set `amountInLabel: true`, include `category`, `type`, and `platform` in
`amountTypes`, and set `countResource` to `asset` or `account`.

For several counts per row, set `amountColumns` in display order. Each
column owns its metric key, label, help and optional `helpByType` overrides.
The tooltip uses the type override first, then the shared help and finally
the label. Keep the label in the accessible name of the count button.
Use `getAmountColumns(node)` to override the visible columns for a row.
Clicking a number passes its `amountKey` to the selection handler.
Clicking a node, asset, user group or user name selects the first nonzero
visible count. Rows without positive counts use the first column. See
[tree loading](../../../../docs/tree-loading.md) for the request format.
