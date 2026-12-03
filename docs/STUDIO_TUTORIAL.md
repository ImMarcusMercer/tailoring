# Design Studio guided tutorial

The Studio opens an on-screen guided tour on the first visit for each user in this
browser. **Skip tutorial**, **Close** and **Finish tutorial** remember that it was
seen. The circular **?** button replays the tour at any time, including on phones.
The existing **More → Help & tips** screen also offers **Start guided tutorial**.

The tour highlights actual controls and covers clothing/fit/size, the 3D preview,
artwork tools and cropping, upper/lower editing, the 2D layout, saving/review and
where to find help again. Standalone garments without a lower option omit the
outfit step. Back, Next, Skip and Finish are available throughout the guide.

The tour temporarily opens the customization view and demonstrates the 2D/3D view
switch. Closing it restores the prior stage, view, tool drawer, inspector and
placement state. It never adds artwork, edits the document, saves an account
revision, submits a request or places an order.

## Implementation and accessibility

- `components/studio/StudioTutorial.tsx` renders the spotlight and anchored card in
  a portal outside the editor. Card placement responds to target geometry,
  viewport resize, scrolling and text reflow; each step waits for its measured
  position before appearing.
- The background editor is inert during the tour. The card is an accessible modal
  dialog with a title, description and step counter. Tab/Shift+Tab stay in its
  controls, Escape closes it, and focus returns to the help button/opener.
- `components/DesignStudio.tsx` owns the first-visit preference and open state so
  changing the active garment does not reopen the tour. The preference key is
  versioned and scoped to the user: `salapang-studio-tutorial-v1:<user id>`.
- `components/StudioEditor.tsx` snapshots/restores the view and defers the guide
  while an upload/save or another modal is active. Existing quick tips remain.
- No database migration or account/profile mutation is required. If browser
  preference storage is blocked, replay and dismissal still work for the current
  page; automatic first-visit behavior can repeat after a full reload.

## Visual and workflow evidence

Focused browser tests cover the complete first-visit tour on desktop and phone,
all highlighted steps, back navigation, finishing, skip/close persistence,
question-button replay, keyboard focus trapping, Escape/state restoration, unsaved
artwork and lower-session preservation, storage failure, standalone pants and
resizing an open guide to phone width.

- [Desktop clothing step](../artifacts/studio-tutorial/choose-your-clothing-1440.png)
- [Phone artwork step](../artifacts/studio-tutorial/add-your-artwork-390.png)
- [Phone lower-editing step](../artifacts/studio-tutorial/customize-an-outfit-390.png)
- [Phone 2D step](../artifacts/studio-tutorial/use-the-2d-layout-390.png)
- [Focused tutorial log](../artifacts/studio-tutorial-tests.log)
- [Full browser regression log](../artifacts/studio-tutorial-regression.log)
- [Unit/database log](../artifacts/studio-tutorial-unit-tests.log)

Editing regression fixtures explicitly represent returning users; the separate
tutorial suite uses fresh browser storage to verify the automatic first visit.
Generated screenshots and logs follow the existing ignored-artifact policy.

Final validation: **70 browser checks passed** in Chrome with software WebGL,
including all five tutorial checks; **47 unit/domain/database checks passed**.
ESLint and the production build/TypeScript checks passed.
See [the build log](../artifacts/studio-tutorial-build.log).

The local server is available at `http://127.0.0.1:3000/designs/studio`.
