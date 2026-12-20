# LogStream 50K — Zero-Jank Virtualized Terminal

A vanilla HTML/CSS/JavaScript log inspector designed for 50,000 historical events and a 25-events/second live stream.

## Run locally

1. Extract the ZIP.
2. Open the `LogStream50K` folder in VS Code.
3. Start a local server from this folder:

   ```bash
   python -m http.server 8000
   ```

4. Open `http://localhost:8000` in Chrome.

No build step or package installation is required.

## Features

- 50,000 initial log records generated in memory.
- Live event stream at 25 events/second (40 ms interval).
- Virtualized scrolling with a maximum of **60 `.log-row` elements**.
- Adaptive row height at extreme viewport/zoom sizes to keep the rendered pool under the hard cap.
- Severity filters: INFO, WARN, ERROR, DEBUG.
- Keyword search across message, service, severity and ID, with safe text highlighting.
- Next/Previous Match navigation that maps original log indices into the filtered view using binary search.
- Sticky auto-scroll; manual upward scrolling pauses it and reveals Jump to Latest.
- Pause/Resume, live statistics and a responsive terminal layout.
- Safe DOM construction: untrusted log strings are assigned using `textContent` / text nodes, never interpolated into `innerHTML`.

## Architecture

`generator.js` exposes `window.LogStreamGenerator` with `createInitialLogs(count)` and `startStream(onLog, intervalMs)`. This included generator is a self-contained adapter so the project runs out of the box. If the event organizer supplies an official `generator.js`, replace this adapter while preserving that public API (or adapt the two calls in `app.js` to the official API).

`app.js` stores the full dataset in `allLogs`, and `filteredIndices` stores only source indices that pass the active level and keyword filter. The full-height spacer represents the filtered dataset. The rows layer is translated to the first visible row's pixel offset. Only the visible slice plus overscan is created on each animation frame.

### Hard DOM cap

`MAX_NODES` is 60 and `OVERSCAN` is 4. `calculateRowHeight()` increases the row height if the viewport is unusually tall (including zoomed-out layouts), limiting the visible rows so that visible rows plus overscan cannot exceed 60. `getVisibleRange()` also clamps the capacity to `MAX_NODES`. `render()` replaces the row layer with only that slice. The live DOM count is displayed in the stats bar.

### Scroll and streaming behavior

The scroll handler checks whether the viewport is within 1.5 row heights of the bottom. A user scroll upward changes `pinnedToBottom` to false; new events then extend the spacer without moving the user's viewport. The Jump to Latest button restores the pinned state. Programmatic scrolls are marked separately so they are not mistaken for user scroll intent.

### Search navigation

`matches` stores original dataset indices for matching events. `filteredIndices` stores original dataset indices after both level and keyword filters. Next/Previous Match uses binary search to locate the match in `filteredIndices`, then calculates the target scroll position from its filtered row position and the current row height.

## README checkpoint questions

### Question 01 — How are `.log-row` elements updated on scroll, and how is the 60-node cap guaranteed?

The passive scroll listener schedules `render()` with `requestAnimationFrame`, coalescing rapid scroll events into one render per frame. `getVisibleRange()` computes the start/end indices from `scrollTop`, viewport height, row height and overscan. `render()` creates only that slice and uses `rowsLayer.replaceChildren(fragment)` to replace the currently visible rows.

This implementation re-renders the visible slice rather than maintaining a permanent pool. The cap is enforced in two places: `calculateRowHeight()` adapts the row height so at most 52 rows fit in the viewport, leaving eight slots for overscan; `getVisibleRange()` independently clamps capacity to `MAX_NODES` (60). Thus the `.log-row` count cannot exceed 60, including unusually tall viewports and zoomed-out layouts.

### Question 02 — How does the code distinguish user scrolling from auto-scroll, and how does Next Match calculate `scrollTop` after a level filter?

Programmatic auto-scroll sets `programmaticScroll` before calling `scrollTo()`. The scroll listener ignores user-intent changes while that flag is set. A real scroll event outside that programmatic window checks the distance to the bottom; if the user scrolls upward, `pinnedToBottom` becomes false and the Jump to Latest control appears. New incoming events then update the spacer and filtered index without moving the user's viewport.

For Next/Previous Match, `matches` stores original log-array indices. `filteredIndices` contains the original indices that remain after both the severity and keyword filters. `jumpToMatch()` binary-searches `filteredIndices` for the selected original index, obtains its filtered row position, then computes:

```js
targetScrollTop = position * rowHeight - viewport.clientHeight / 2;
```

This ensures navigation lands on the correct visible row even when a severity filter removes records before it.

## Before submitting

- [ ] Replace `generator.js` with the official starter generator if the organizers provide one, or confirm this adapter matches the expected starter interface.
- [ ] Test the DOM cap in DevTools: `document.querySelectorAll('.log-row').length` must always be `<= 60`.
- [ ] Test all four severity filters while logs are streaming.
- [ ] Test Next/Previous Match after selecting a severity filter.
- [ ] Scroll upward during streaming; confirm the viewport stays still and Jump to Latest appears.
- [ ] Click Jump to Latest; confirm it resumes sticky scrolling.
- [ ] Pause and resume the stream.
- [ ] Check the browser console for errors during an extended run.
- [ ] Add your own real screenshots or a short screen recording below. Do not submit placeholder images.

## Evidence

Add real screenshots/video links here after testing the running application.
