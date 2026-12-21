# XTree contract

Use `TreePanel` for tree surfaces in pages, forms and dialogs. Its default
renderer is `XTree`. Both the regular and virtualized Element Plus trees use
the same node slot.

## Loading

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

Use `TreeContextMenuItem` in the `rMenu` slot for additional node actions.
Set `contextMenuArrow` to point the menu at the row that opened it.
Set `showMenuButton` to reveal the row's menu button on hover or keyboard
focus. Touch devices and phones keep it visible on the selected row.
It uses the same actions and permissions as right-click. Hovering alone
does not select a row or load menu data.
Enable `showDragHandle` to reveal a grip for movable nodes. When either button
is configured, the settings menu lets users hide both. They start visible.
`TabTree` remembers the choice per user, page and tree view. Right-click and
dragging anywhere on a movable row still work with the buttons hidden.
Dragging an expanded node folds it in place and shows its visible
branch in the preview. A node cannot move into itself, a descendant or its
current parent. Use `disableMove(node)` for protected sources such as organization
roots. They can still receive nodes.
`disableUpdate` and `disableDelete` take a node predicate. When availability
depends on counts, `prepareMenu({ node, amount, scope, leaf }, signal)` runs
on opening and when the displayed count changes. The signal aborts pending
work when the menu closes or its target changes.

Use `TreeSettingsGroup` for a single choice in the settings menu. Each option
has a value, short label and icon. Optional help stays visible while the
pointer is over the option or its tooltip. Use `listHint` when the choice
also affects the adjacent list. Selecting a new value emits `change` and
keeps the menu open for further adjustments. If collapsing the sidebar is
the only action, `TreeToolbar` shows it directly in the header. Otherwise
it appears in the settings menu. Press C to toggle the sidebar. The
expand button appears before the first table action.

Use Up and Down to preview a menu item or tree row with its hover style.
Enter or Space activates it. Left and Right collapse and expand tree rows.
Dropdown menus ignore these two keys.

Bind `v-model:enabled` on `TreeSettingsGroup` to make its title a switch.
Omit `options` when only a switch is needed. Use `toggleHint` for help
that applies to the entire switch row. Asset and account counts default
to visible. `TabTree` remembers the switch per user, page and tree view.
Standalone pickers can supply a `countPreferenceKey`. Set `showCountToggle: false`
to keep counts visible regardless of saved preferences. This leaves scope
choices available when `showAssetScope` is enabled. The asset list and
granted asset views use this setting. Permission trees store their switches
with their existing settings.

When `amountsEnabled` is false, XTree hides counts and stops requesting
metrics. Counts embedded in type names remain available in memory.
The selected scope still filters the list. Restoring counts uses that
scope without rebuilding the tree. Use `countResource: 'none'` on trees
without a count metric.

For a form that needs native checkbox propagation, use
`<TreePanel component="el-tree" :show-header="false" />` with Element Plus
tree props and events. The role permission and playbook editors use the
default slot of `TreePanel` for the zTree adapter and share `TreeToolbar`.

A virtual node can be expanded while its first child request is pending.
Use the `expanded` slot prop for the folder icon. It becomes true when the
node has visible children. Counts follow the name. Hidden actions take no
space. Visible actions leave at least 25px after the count or name.
On hover, long names scroll to the end and slow to a stop. Clicking the row
preserves progress. Leaving it or starting a drag restores the beginning.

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
Refresh. On other rows, More sits at the right edge.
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
when requesting direct node account counts. Batches have no 200-resource cap.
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

Node counts have no hover tooltip by default. A tree that opts in with
`showAmountTooltip: true` can use `getNodeAmountTitle(node, amount)` to
describe a custom metric. For type-tree APIs that append counts to names,
set `amountInLabel: true`, include `category`, `type`, and `platform` in
`amountTypes`, and set `countResource` to `asset` or `account`.
