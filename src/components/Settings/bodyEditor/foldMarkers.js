import { foldedRanges, foldState } from '@codemirror/language'
import { RangeSet } from '@codemirror/state'
import { GutterMarker, gutterLineClass } from '@codemirror/view'

class FoldedLine extends GutterMarker {
  elementClass = 'settings-line-folded'
}

const foldedLine = new FoldedLine()

// Keep the built-in fold gutter's hit target, tooltip and click behavior.
export const foldMarkers = gutterLineClass.compute([foldState, 'doc'], (state) => {
  const markers = []
  for (const it = foldedRanges(state).iter(); it.value; it.next()) {
    const start = state.doc.lineAt(it.from).from
    if (markers.at(-1)?.from !== start) markers.push(foldedLine.range(start))
  }
  return RangeSet.of(markers)
})
