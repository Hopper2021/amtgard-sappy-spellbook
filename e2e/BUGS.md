# Bugs found by the test suite

Each bug has tests that fail because of it. Those tests call `knownBug('BUG-nnn')`, or are listed in `expected-failures.json` when they are random sequences, so the suite stays green until the fix lands. When a bug is fixed, set `fixedIn` for it in `helpers/known-bugs.ts`. From then on its tests have to pass.

All of these were found on commit `46f4789` (V8.7, the build on swiftgard.com and Play release 17). `reports/baseline` holds the result of every test on that commit.

Status: BUG-001 and BUG-004 to BUG-010 were fixed in phase 1 (website 3.0.0), BUG-012 in phase 2, and BUG-003 and BUG-011 in phase 4 (the Android work, released on Play as 3.0.1 on December 11, 2026).

## BUG-001: removing a spell can refund its points to the wrong level or drop them

This is the bug in the Play review from March 27, 2026 ("spell slots become incorrect after adding and deleting spells"). It needs a caster list of level 2 or higher, and it shows up once a purchase has been paid from a higher level. It has four visible forms. In the steps below, `a` and `c` are two different level-1 spells that cost 1 and have no purchase limit, and `d` is a level-2 spell that costs 1 (for a Wizard: Shove, Force Barrier, Astral Intervention). The list is level 2 with 5 points per level.

1. Points end up on the wrong level. Buy `a` five times and `c` once, then remove one `a`. The screen shows level 1 with 1 point and level 2 with 4. It should show 0 and 5, because the freed level-1 point should now pay for `c`.
2. A spell the list can pay for is refused. Continue from form 1 and buy `d` five times. The fifth is refused with "You cannot afford this spell at this level."
3. A level can hold more of its own spells than it has points. Buy `d` once and `a` six times, then remove `a` twice. Level 2 shows 5 points with one `d` already held, so five more `d` can be bought, which is six points of level-2 spells on a level that has five.
4. A point is lost. Buy `a` six times and `d` once, remove `a` twice, remove `d`, then remove the other four `a`. The empty list shows level 1 with 4 points and level 2 with 5.

The cause is in `src/components/EditSpells.tsx`. The app stores the remaining points of every level and adjusts them on each click, and each spell carries a `rolledDown` map of which levels paid for it. `removeSpellFromList` and `autoRemoveAndRefundSpell` give `refundPointsToLevels` a copy of that map and then save the original, so the map never shrinks and later refunds go to a level that was already refunded. `refundPointsToLevels` also stops at a level's starting points and drops whatever is left of the refund. Nothing ever moves another spell's payment back down to a lower level that has been freed.

In the random sequences, 34 of 48 with plain spells only and 28 of 40 with archetypes and Experienced break at least one point rule.

Fixed: remaining points are no longer stored and adjusted. `src/points.js` works them out from the spells a list holds every time (each level pays for its own spells first and carries what it cannot pay up to the next level), and `src/casterRules.ts` supplies the prices with archetypes applied. Lists saved with wrong totals are put right when the app starts (`src/savedLists.ts`). A list that holds more than it can pay for is not changed: the editor says how many points it is over and refuses purchases until the player removes something.

Tests: `bugs-points.spec.ts` (16 tests, the four forms for each caster class), the 62 random sequences that failed on the baseline, `points-repair.spec.ts`, and `src/points.test.js`.

## BUG-003: the Android back gesture leaves the app

Swiping back from any screen hides the app instead of going back one screen. `@capacitor/app` is not installed, so nothing handles the back button.

Tests: five in `device/device.spec.ts`, which run only on a phone (`tools/pixel-run.js`). On a Pixel 9 Pro with Android 17 all five fail: after the back button the app is no longer on screen.

Fixed in phase 4: `@capacitor/app` is installed, and `src/nativeApp.ts` makes the back button go back one screen. On the first screen, where there is nothing to go back to, it puts the app in the background (Garnet's choice, 2026-11-29), and a sixth test checks that.

## BUG-004: Look The Part on the modify screen does not change a caster list's points

Long press a caster list, choose Modify, tick Look The Part and press Update. The list is saved with Look The Part on, but its top level still has 5 points instead of 6. Unticking it leaves 6. `ModifySpellList.tsx` only flips the flag. The create screen does it correctly.

Fixed: the modify screen works a caster's points out again when it saves (`ModifySpellList.tsx`).

Tests: two in `flows-lists.spec.ts`.

## BUG-005: the "cannot afford" message never goes away

After the first "You cannot afford this spell at this level." message, every later message on the edit screen repeats it, for example "You cannot afford this spell at this level. Maximum spell purchase amount reached." `cannotAffordSpell` in `EditSpells.tsx` is set to true and never set back. The Experienced message does the same.

Fixed: the editor shows one message at a time.

Tests: one in `flows-caster.spec.ts`.

## BUG-006: pressing the active Add or Remove button switches mode

On the caster edit screen, pressing Add while in Add mode switches to Remove mode, and the same the other way round. Both buttons toggle instead of selecting their own mode.

Fixed: each button selects its own mode.

Tests: one in `flows-caster.spec.ts`.

## BUG-007: Priest and Heal do not keep points and prices in step

Priest makes Heal cost 0. If Heal is bought first (1 point) and Priest is taken afterwards, the edit screen shows Heal at cost 0 but the point stays spent. If Priest is taken first, Heal is bought for 0, and Priest is then removed, the list keeps Heal for free while the screen shows it at cost 1. In `addSpellToList` the refund of Heal is computed and then overwritten by the stale list, and removing Priest does nothing about Heal.

Fixed by the same change as BUG-001. Heal stays on the list and is free while Priest is held, and costs its point again when Priest goes. If the list cannot pay for that, Priest cannot be removed until something else is.

Tests: two in `flows-caster.spec.ts`, one in `bugs-points.spec.ts`.

## BUG-008: a link to a list that no longer exists gives a blank white screen

Opening `#/listDetails/<id>`, `#/modifyList/<id>` or `#/legacyListDetails/<id>` for an id that is not saved crashes the page ("Cannot read properties of undefined"). This can happen from a bookmark or from the back button after deleting a list. `#/editList/<id>` and `#/editMartialList/<id>` do not crash.

Fixed: a list screen opened for a list that is not saved goes to the home screen (`App.js`).

Tests: three in `flows-app.spec.ts`.

## BUG-009: opening a V8.6.4 martial list drops its Look The Part abilities

`updateOldVersionedSpellList` in `Home.tsx` rewrites a V8.6.4 list as V8.7 and leaves out `lookThePartSpells`. For a martial list with Look The Part, the "Look the part" section disappears from the details page, and the choice cannot be made again.

Fixed: the abilities are kept when a V8.6.4 list is opened (`Home.tsx`). A list that already lost them gets the class's Look The Part abilities back when the app starts, with nothing chosen (`savedLists.ts`).

Tests: 17 in `saved-lists.spec.ts`, one per martial list in the V8.6.4 fixture.

## BUG-010: an Enchantment bought before Ranger keeps its old price

Ranger doubles Enchantment costs for a Druid. Buy an Enchantment for 1 point, then take Ranger. The edit screen shows the Enchantment at cost 2, but only 1 point is spent. Taking Ranger removes and refunds Equipment (which becomes free), but does nothing about Enchantments already held.

Fixed by the same change as BUG-001. Spells stay on the list when an archetype changes prices and are charged at the new price. If the list cannot pay, the archetype is refused with a message that names the spells whose cost it raises.

Tests: one in `bugs-points.spec.ts`, four in `points-repair.spec.ts`. Two of the random sequences that failed on the baseline also touched it.

## BUG-011: the top of the header buttons sits under the Android status bar and ignores taps

Found by the device run on a Pixel 9 Pro (Android 17, WebView 149), with the app built the way Play release 17 is (`IS_APK = true`). The figures below are screen pixels on that phone.

The app is drawn from the top edge of the screen, under the status bar, which ends at 153. `HeaderBar.tsx` makes room for it with a fixed `pt-5` (3rem, 108 pixels here). The back arrow, the "Swiftgard" title and the menu button therefore run from 112 to 202, and their top 41 pixels lie under the status bar. The status bar takes the taps in that strip: a tap 8 pixels inside the top of each button does nothing, while a tap at the centre or near the bottom works. The header looks right, with the clock and icons above the buttons. A phone with a taller status bar loses more of each button; one with a shorter status bar may not show the bug.

The cause is that `android/variables.gradle` sets `targetSdkVersion = 35`, and Android 15 draws apps that target 35 edge to edge, under the status and navigation bars. The app allows for the bars with fixed padding (`pt-5` on the header, `mb-5` on the round button) rather than their real size. Capacitor 7.1 added the `android.adjustMarginsForEdgeToEdge` setting in `capacitor.config.ts` (off by default), which places the WebView between the bars instead; the fixed padding would then have to go.

The round + button ends at 2034, clear of the navigation bar (2088 to 2142).

The first phone runs built the app with `IS_APK = false`, the website setting. That build has no room above the header at all: the clock sits on top of the back arrow, and none of the header buttons answers a tap. Players do not get that build.

Tests: two in `device/device.spec.ts` (phone only): the header buttons start below the status bar, and a tap near the top of the back arrow goes back. Both fail with either setting.

Fixed in phase 4, with Capacitor 8 and target API 36 (Android 16 no longer lets such apps opt out of drawing under the bars). The app draws under both bars on purpose: `MainActivity` turns edge to edge on for every Android version, `public/index.html` sets `viewport-fit=cover` in the app only, and `src/index.css` uses `env(safe-area-inset-*)` to start the header's buttons below the status bar, keep a blue strip behind the status bar when the header scrolls away, and lift the round button and the edit screens' bottom buttons above the navigation bar. `src/nativeApp.ts` gives the status bar white icons on the blue and the navigation bar dark ones on the white page. On the website `env()` is 0 and the layout is unchanged. A WebView older than 140 cannot report the bar sizes, so there Capacitor keeps the page between the bars and the bars follow the phone's theme. New tests check the header sits under the status bar, the strip stays blue while scrolling, and the round button ends above the navigation bar.

## BUG-012: Juggernaut does not take away the Warrior's Harden

Found in phase 2, while the V8.08 migration was being tested. Juggernaut reads "Replace Harden with Greater Harden (Self) (ex) at the same frequency", and the app adds Greater Harden, but Harden stays on the list as if nothing replaced it. True Grit and Ancestral Armor, which Juggernaut also takes away, are marked correctly.

The martial edit screen finds the abilities an archetype takes away by name, and two entries are called Harden: the caster entry (#74) and the Warrior's own (#198). The lookup found #74, which no Warrior list holds. Ancestral Armor had the same problem and was already looked up by its Warrior id (#188) first, so Harden now is too (`src/martialRules.ts`).

Saved Warrior lists with Juggernaut get the right marking when the V8.08 migration rebuilds them. Fixed in phase 2. Test: "a Juggernaut keeps the archetype and loses Harden, Ancestral Armor and True Grit" in `src/migrateLists.test.js`.

## Checked and found consistent

Warlock was a suspect, because the pass that removes forbidden spells listed more schools (Protection, Neutral) than the greyed-out list did (Spirit, Sorcery, Command). With the V8.7 tables there was no Wizard Verbal in Protection or Neutral, so the two agreed on every spell. Phase 1 moved both onto `src/casterRules.ts`. V8.08 widened the rule to "Verbals or Magic Balls from any School other than the Death and Flame Schools", and both now use that one check (`isWarlockForbidden`). `archetype-consistency.spec.ts` checks that they agree for every caster archetype.

On the martial edit screen, a choice that an archetype overrides stays saved and is shown as restricted (Artificer replaces an Archer's arrow picks, for example). The details page shows "-" for it and the pick comes back when the archetype is cleared. The code handles this case on purpose, so the random martial test does not flag it.
