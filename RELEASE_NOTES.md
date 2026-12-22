# Waterline

### [wtrline.com](https://wtrline.com)

Find the day you go under. A cash-flow forecaster, budget planner and debt payoff tool that
runs entirely in your browser and never asks for a bank login.

---

# Release notes

## 3.14.1 — 21 December 2026

**Security update for accounts, sync and backups, in Waterline and Waterline Lite.**

- **Sign-in links only work where you asked for them.** A link has to be opened in the same browser that
  requested it. Before, a specially made link could sign you in to someone else's account and sync your plan there.
- **One device, two people, no mixing.** A plan belongs to the account it was saved to and is never uploaded to a
  different one. If the device has a plan that was never in an account, Waterline asks before adding it.
- **Signing out takes your plan off the screen.** It stays in your account, and your backups return when you sign
  in again on that device. Signing out now also works with no connection.
- **Forgot password now lets you choose a new password,** and signs out your other devices.
- **Delete account** checks that the deletion worked before saying so, and clears this device too.
  **Delete all my data** no longer clears the device if the account copy couldn't be deleted.
- **Backup files are cleaned as they load,** so an altered file can't add its own markup or freeze the page.
- Lite's font is served from wtrline.com instead of Google, and sign-in addresses are never kept in the offline cache.
- Offline cache refreshed (v44, Lite v5).

Setup: run `schema.sql` once more in Supabase, so Delete account also removes the sign-in email.

## 3.14.0 — 13 December 2026

**Small motions that show what just changed.**

Each one runs only when something changes, never just because a page loaded. With your device set to reduce
motion, they turn into a short fade.

- **Balances roll in.** When Balance today or Spending money changes, the new amount rises in digit by digit,
  with the cents arriving a beat later, so you can see that it moved.
- **Logging spending confirms itself.** Wherever you log spending (Today, Spending money, or a day in the
  forecast), a toast now shows a check that draws itself in, what you logged, and **Undo**.
- **A missing amount shakes.** Adding spending with no amount, or signing in with an incomplete email or a
  short password, gives the field a short shake and a red edge that fades after a few seconds. Typing clears it.
- **Toasts rise in and drop away faster.** The Undo toast now fades, lifts and sharpens into place, then
  leaves quicker than it came. On phones it's no longer cut short at half the screen width.
- **The theme button changes icon smoothly.** Auto, light and dark cross-fade with a quick scale and blur.
- **"Next 7 days" / "Hide this week"** changes with a soft blur instead of snapping.
- **Full forecast** on the Today card has an arrow that nudges forward and opens up on hover.
- **Sending a sign-in link** shows a soft shimmer across "Sending…" or "Signing in…" while it waits.
- Offline cache refreshed (v43).

Transitions adapted from [Transitions.dev](https://transitions.dev).

## 3.13.0 — 11 December 2026

**Every calculation re-checked, and the debt plan rebuilt on one simpler engine.**

Checked against an independent calculation: recurring payments (240 cases across every frequency, month-end
dates and end dates), monthly totals, 192 loan and card schedules, the payoff order, the monthly payment
needed for each finish line, the forecast's balances and lowest point, and the spending money amount.
They all match, except for the issues fixed below.

- **Debt plan with loans no longer overpays.** The plan used to run a monthly estimate beside the loans'
  real bi-weekly schedules, so after a loan was really paid off the forecast kept paying it (in testing,
  about $558 too much on one loan). The plan now follows the real calendar: each loan's own payments on
  their dates, card and debt minimums on the plan date, and the rest to the highest-rate debt. Interest
  is counted by the day, so each loan stops within a few cents of zero.
- **One engine for the Debt page and the forecast.** "The order they fall", total interest, the payment
  needed for your finish line and the plan in your forecast now come from the same calculation, so they
  always agree.
- **Spending money is spread evenly until your lowest point,** not just until your next pay. Before, if the
  low came after payday, the whole amount was offered in one week and the following weeks got nothing.
  Spending the amount every week now keeps you at or above your buffer.
- **Clearer plan card.** A new line says where each month's payment goes, for example "$822.28 for your
  loans' own payments + $175.00 in minimums + $48.72 extra to Easy financial". The comparison above it is
  now against everything you pay toward debt today, including loans already in your forecast.
- Importing a bank statement: a monthly bill on the 31st now repeats on the last day of shorter months
  (Feb 28), not the 3rd of the next month.
- Offline cache refreshed (v42).

## 3.12.1 — 10 December 2026

**The Debt page leads with the payoff order, and the debt lists fold away.**

- **"The order they fall" is first,** right under the totals: when each debt is cleared, in order. It's open
  on phones too (tap Hide to tuck it away).
- **"What you owe" and "Loans and cards" fold shut** to their header and total. Tap the header or the arrow to
  open one. Each device remembers what you left open; a section with nothing in it stays open so you can add
  to it.
- The debt plan card's note now says loans and cards keep their own payment dates while the plan runs.
- Offline cache refreshed (v41).

## 3.12.0 — 10 December 2026

**A shorter Debt page: loans and cards fold up, and the payoff summary comes first.**

- **Loans and cards fold to one line each:** the name, what's owed, when it's paid off, and the payment.
  Tap a line to open it and edit its details; the arrow at the top right folds it back. A new loan or card
  opens ready to fill in, and one that still needs details stays open.
- **Payoff summary at the top.** "Clear it by" (the payment it takes, total interest, debt-free date) and
  the debt plan card now sit right under the totals, above the lists of debts.
- Offline cache refreshed (v40).

## 3.11.2 — 10 December 2026

**Fixed: loan payments with the debt plan on.**

- Loans and cards set up under "Loans and cards" now keep their real payments on their real dates while
  the debt plan is in the forecast. Before, the plan replaced them with one monthly payment on the plan
  date (for example $296.62 on the 15th instead of $136.90 every two weeks).
- Loan payments due before the plan's start date were missing from the forecast. They're back.
- Any extra the plan adds above a loan's own payment shows separately on the plan date, as
  "Loan name (extra)". Once the plan clears a loan, its payments stop.
- The note under each loan on the Debt page explains this.
- Offline cache refreshed (v39).

## 3.11.1 — 10 December 2026

**More room on phones.**

- The week list under the Today band now uses the band's full width on phones, so names and amounts no
  longer run into each other.
- Each day in the list reads in two lines: the day and the balance on top, what it is and the amount
  underneath. Item names show in full instead of being cut off ("Groceries", not "Groce...").
- The seven-day strip's amounts are slightly smaller with more space around them, so they don't touch the
  edges of their boxes, down to 360px-wide screens.
- Offline cache refreshed (v38).

## 3.11.0 — 10 December 2026

**A new look built around a money forecast: the Today card now works like a weather forecast for your balance.**

- **Conditions band.** On the Overview, the Today card fills with a colour that tells you what's ahead:
  blue when you're clear, amber when your balance dips under your spending buffer, red when it goes below
  zero. One line says it plainly ("Clear for the next 6 months.", "Tight around Sun, Dec 27.",
  "Under on Sat, Dec 26.") with the lowest point and its date.
- **Seven-day strip.** Under it, the next seven days each show that day's lowest balance and what goes out
  or comes in; the lowest day is highlighted. On phones the amounts shorten (for example $1.5k) so all
  seven days fit.
- **Navy top bar** on every page, with the current page underlined.
- **New type.** Inter throughout in a tighter, consistent scale; titles are bolder and the serif is gone.
- **Calmer surfaces.** A cool blue-white background, flat white panels with a thin border and smaller
  corners, and blue as the action colour. Income is green again, below zero is red.
- The Forecast's "You stay above zero" summary is now a tinted panel, without the coloured bar down its
  side.
- The floating "Lowest point" bar stays out of the way while the Today card is on screen.
- Remove and add buttons use drawn icons instead of text characters.
- Every page passes contrast checks in light and dark mode, in all three band colours.
- Smaller download: the serif font is no longer loaded. Offline cache refreshed (v37).

## 3.10.0 — 10 December 2026

**Invest mode on the Debt page, your debt payment invested once the debt is gone, and a Today line on the forecast.**

- **Debt / Invest switch.** The Debt page has a switch at the top. Invest shows what you have invested,
  where money goes after your debt, and what it could grow to. Waterline remembers which one you left open
  on each device.
- **Linked to your Wealth list.** Invest lists the savings, TFSA, RRSP, FHSA, RESP, investment and crypto
  accounts from the Wealth page, with their values and growth rates. Pick which one gets the money; edit
  or add accounts on the Wealth page and they show up here.
- **After you're debt-free.** When your debt plan is in the forecast, the month after its last payment the
  same monthly amount goes to your chosen investment instead. It appears in the forecast as
  "To TFSA" (or whichever account you pick), so your balance and Spending money count it. On by default;
  switch it off on the Invest view.
- **Where it could grow.** A chart of your investments over 1 to 40 years, each account at its own growth
  rate plus the debt payment once it starts, with what you put in and what is growth.
- The Wealth page's projection counts the debt payment as invested once the plan finishes.
- The Forecast's debt plan banner says where the money goes after you're debt-free.
- **Today line on the forecast chart.** A labelled line marks today, with a dot on today's balance.
- Offline cache refreshed (v36).

## 3.9.0 — 10 December 2026

**A new look: calmer, softer and easier to read at a glance.** Nothing about how Waterline works has
changed; your plan, numbers and settings are exactly where you left them.

- **New type.** Page and card titles use Newsreader, a calm serif; everything else, including every
  number, uses Inter with even-width digits so amounts line up.
- **Your lowest point stands out.** On the Overview, the forecast card is now a deep teal panel with
  the lowest point in large type and a white line chart, so it's the first thing you see.
- **Softer cards.** Cards have no outlines and sit on a light blue-grey background with a very soft
  shadow. In dark mode they're flat, with a faint edge instead.
- **One colour family.** Teal throughout, with a muted terracotta only for warnings and going under.
  Income and positive amounts use teal instead of a separate green.
- **Bigger, lighter key numbers** for Balance today and Spending money.
- **Buttons** have softer corners and a gentle press. Selected options are a soft teal instead of black.
- **Calm motion.** Sections fade in and rise slightly, one after another, when a page opens. Turned off
  if your device is set to reduce motion.
- **Phones:** on cards like Today and Spending money, the title and its button share a line, with
  the date underneath.
- **Readability:** every page passes contrast checks in light and dark mode. Fixed the lowest day
  on the Forecast calendar being hard to read in dark mode.
- Fonts are stored on wtrline.com and work offline; Waterline still makes no outside requests.
- Offline cache refreshed (v35).

## 3.8.2 — 10 December 2026

**A cleaner Today card: just your balance, with the week folded away until you want it.**

- Removed the "Expected from your $… on … and the plan since" line under today's balance.
- The 7-day list, calendar and weekly totals now sit in a section that folds up. A button next to the
  balance shows "Next 7 days · −$… out"; tap it to open the week, and "Hide this week" to fold it again.
- Waterline remembers whether you left it open or closed on each device. It starts closed.
- Offline cache refreshed (v34).

## 3.8.1 — 10 December 2026

**The Today card's calendar now covers 3 years, not just 7 days.**

- Calendar view on the Today card is now a month calendar. Use ‹ › to move month by month, from this
  month up to 3 years ahead; "This month" jumps back.
- Each day shows what goes out, what comes in and the balance at the end of the day. Today has an outline;
  past days are faded.
- Tap any day to see its payments with the balance after each one, and **+ Add spending** to log spending
  on that day.
- List view is unchanged: the coming 7 days.
- Offline cache refreshed (v33).

## 3.8.0 — 10 December 2026

**Forecast up to 3 years ahead with a slider, a 3-year calendar, and the Forecast page now works like the Today card.**

- **Look-ahead slider.** The 3 / 6 / 12 month buttons are replaced by a slider from 1 month to 3 years,
  one month at a time. The chart, lowest point and verdict update as you drag. Quick jumps under it:
  1 mo, 6 mo, 1 yr, 2 yr, 3 yr. Waterline remembers your setting on each device.
- **Calendar reaches 3 years.** The Forecast calendar can always be browsed 3 years ahead, whatever the
  slider is set to.
- **Day panel shows the balance after each payment**, not just at the end of the day, and has a new
  **Log spending** button next to Add an expense / Add income. Logged spending can be removed there too.
- **Day-by-day list redesigned to match the Today card:** one row per day, with money in and money out
  combined and the balance on the right. Tap a day, or **Expand all**, to see each payment with the
  balance after it. **+** on any day logs spending for that date. One-offs can still be tapped to edit.
- The Spending money amount now always looks 6 months ahead, so moving the slider doesn't change your
  weekly number.
- Offline cache refreshed (v32, Lite v4).

## 3.7.0 — 10 December 2026

**The Today card gets a full list, a calendar view, and a + on every day to add spending.**

- **Expand all.** One tap opens every day to show each payment on its own line, with the balance after
  each one on the right. Tap again (Collapse all) to go back to one line per day. Tapping a single day
  still opens just that day.
- **List / Calendar toggle.** Calendar shows the 7 days as tiles: the date, what goes out, what comes in
  and the balance at the end of the day. Tap a day to see its payments underneath. Waterline remembers
  which view you picked on that device.
- **Add spending from any day.** Each day has a **+** (in Calendar: "+ Add spending" under the chosen day).
  Enter the amount and an optional note; it's saved as logged spending for that date, so it shows on the
  Spending money card and comes off the balances for that day and every day after it.
- Offline cache refreshed (v31).

## 3.6.1 — 10 December 2026

**The Today card now shows all 7 days, one line per day.**

- Every day from today through the next 6 days gets its own row, including days with nothing due
  ("Nothing due"), so you always see the full week and the balance at the end of each day on the right.
- Everything on the same day is combined into one total: money out in one line, money in (in green) above it.
  The row names what's due (for example "Rent, Phone +1 more"), and repeats show as "×2".
- Tap a day to see the individual payments that make up its total; tap again to fold it away.
- Removed the small "bill" / "debt plan" tags from the list to keep it clean.
- Offline cache refreshed (v30).

## 3.6.0 — 10 December 2026

**Open Waterline and see today first: your balance today and everything due this week.**

- **Today card** at the top of Overview, the page Waterline opens to. It shows your balance today in
  large type, worked out from your starting balance and everything in your plan since (including any
  spending you've logged).
- **The next 7 days, line by line.** Every bill, paycheque, one-off, loan payment and logged spend from
  today through the next week, grouped by day, with the amount and **the balance after it on the right**.
  Balances turn amber below your buffer and red below zero.
- A footer totals what comes in and goes out this week and shows where the balance ends up.
  "Full forecast" jumps to the day-by-day view.
- Offline cache refreshed (v29) so installed apps pick up the update.

## 3.5.0 — 10 December 2026

**A weekly or bi-weekly spending amount, worked out from your forecast, with a place to log what you spend.**

- **Spending money card.** The top of Overview now shows how much you have left to spend this week (or
  these two weeks), on top of the bills already in your plan. It shows how much you've spent so far,
  a bar that turns amber near the limit and red when you go over, and roughly how much that leaves per day.
- **Worked out from your forecast.** The amount is the lowest your balance gets from today on, less a
  buffer, shared across the weeks left until your next pay. If you spend less one week, the rest carries
  into the next. If your forecast already dips below the buffer, the card says so instead of showing money
  you don't have.
- **A buffer you choose.** $0, $50 or $100 with one tap, or any other amount. It starts at $100.
- **Weekly or Bi-Weekly.** Pick under Settings on the card. Periods start on your pay day by default; you
  can pick a different start date.
- **Log spending.** Enter an amount, an optional note and the date. It comes off what's left straight away,
  and it also comes out of your forecast, so the Forecast, lowest point and calendar all reflect it. Remove
  an entry with × (with Undo). Earlier weeks' spending is one tap away.
- Logged spending syncs with your account like the rest of your plan, and Waterline Lite's numbers include it.
- Offline cache refreshed (v28, Lite v3) so installed apps pick up the update.

## 3.4.2 — 3 December 2026

**The Debt page shows how it works before you've added anything.**

- **Example debts for new plans.** If your plan has no debts or loans yet, the Debt page now shows four
  example debts (a Visa card, a store card, a line of credit and a student loan). You can see the
  ordering by rate, the monthly cost, the "Clear it by" slider and the order they fall, all working.
- **Clearly marked, never saved.** Each example row is tagged "Example" and can't be edited. A banner
  explains they aren't part of your plan. They never reach your forecast, net worth, reports or
  Waterline Lite, and "Put this plan into your forecast" stays off until you add real debts.
- **Gone the moment you start.** "Add my first debt" (or adding a loan or card) replaces the examples
  with your own. "Hide examples" turns them off on this device.

## 3.4.1 — 29 November 2026

**A security tune-up from a full checklist review. Nothing changes in how you use Waterline.**

- **The sign-in library is now served from wtrline.com.** It used to load from an outside website
  (esm.sh) on every visit. If that site were ever hacked, it could have taken over sign-ins. It now
  ships with Waterline itself, in Waterline and Waterline Lite.
- **A Content-Security-Policy.** The browser now refuses scripts from anywhere but wtrline.com and only
  lets the app talk to wtrline.com and your Supabase database. The app's code moved out of index.html
  into app.js so this could be strict.
- **Safer backup restores.** A doctored backup file could slip code into the page through item IDs.
  IDs are now cleaned on load, and links between items still work.
- **Database size cap (run once in Supabase).** schema.sql now caps a saved plan at 1 MB and removes
  table access for signed-out visitors. Paste the new lines into the Supabase SQL editor to apply them.
- Offline cache refreshed (v26, Lite v2) so installed apps pick up the update.

## 3.4.0 — 24 November 2026

**Meet Waterline Lite: the same plan with streaks, goals and a droplet named Drip cheering you on. Open it at [wtrline.com/lite](https://wtrline.com/lite/).**

### Waterline Lite

- **A living header.** Your balance sits above animated water. The lower your lowest point, the lower
  the water. In dark mode the sky turns to night with stars and a moon.
- **Drip.** A droplet who floats on the water and reacts to your plan: happy when you're well above
  water, nervous when you're close to your cushion, worried when you'd go under. Tap Drip for a new message.
- **Today's goals.** Three small goals every day (pay your next bill, check this week's calendar, add to
  savings). Finish all three for a Perfect day celebration.
- **Streaks, XP and levels.** Paying a bill, finishing a goal or saving earns XP. Levels run from Puddle
  to Deep, and you keep a streak for every day you check in.
- **Savings goal.** Your first Wealth goal shows as a filling bar with +$25 and +$100 buttons, with a
  celebration at halfway and at the finish line.
- **Debt-free journey** and **8 badges** to earn on the Goals tab.
- **Mark bills paid** with one tap, with a little burst of confetti and Undo.
- **Calendar** coloured by your balance (amber below your cushion, red under zero), and **Insights**
  with a ring chart you can tap into.
- **Add bills and income** with a big number pad, how often and when.
- **Install it** on your home screen from the Settings page in Lite.

### How it fits with Waterline

- Lite uses the same account and the same plan. Anything you add or change in Lite shows up in the full
  app, and the other way round.
- The numbers are identical: Lite uses the same forecast engine as the full app, including your debt plan
  and loan payments.
- Streaks, XP, badges and paid ticks are kept on your phone, not in your plan.
- The full app's menu has a new **Waterline Lite** link.

## 3.3.1 — 21 November 2026

**Waterline feels more like an app on your phone: no more zooming into fields, stuck highlights or a white status bar in dark mode.**

### Better on phones

- **No more zooming in.** Tapping an amount or name field on an iPhone no longer zooms the page in
  (and leaves it zoomed). Fields are now large enough that the phone doesn't need to.
- **No stuck highlights.** Buttons, chips and legend rows no longer stay highlighted after you tap
  them. Hover effects now only appear when you're using a mouse.
- **Buttons respond the moment you touch them.** Buttons, chips and menu items press in slightly
  under your finger, the grey flash on tap is gone, and taps no longer wait to check for a double-tap.
- **Right keypad.** Amounts, rates, targets and limits open the number keypad with a decimal point.
- **Status bar matches.** With the theme on System, the phone's status bar is now dark in dark mode
  instead of white.
- **Sheets fit the screen.** The forecast chart, bank import and backup sheets now size to the part
  of the screen you can actually see, so their bottom edge isn't hidden behind the browser bar.
- Holding a finger on a button no longer selects its text.

### Smoother

- Switching pages and opening menus is quicker and snappier.
- With **Reduce motion** turned on in your phone or computer settings, fades are kept but nothing
  slides or moves.

### Fixed

- "1 months", "1 items" and "1 days" now read "1 month", "1 item" and "1 day".
- A very small negative amount no longer shows as "-$0".
- Large totals in the middle of the pie chart shrink to stay inside the ring.
- Names cut off with "…" in the pie chart legend and the day list show in full when you hover over them.
- Name fields are limited to 80 characters.

## 3.3.0 — 15 November 2026

**Loan and credit card schedules: enter the terms, get the full amortization table, and every payment lands in your forecast.**

### New

**Loans and cards.** On the Debt page, a new **Loans and cards** card sits under What you owe.
- **Add a loan:** the amount borrowed, the rate, the term (years or months), how often you pay
  (monthly, bi-weekly or weekly) and the date of the first payment. Waterline works out the
  payment, the number of payments, the payoff date, the total interest and what you owe today.
- **Add a credit card:** the balance, the rate and the monthly payment you plan to make. Waterline
  shows how many months it takes and what it costs. If the payment doesn't cover the interest, it
  says so and tells you the amount you need to beat.
- **The schedule:** tap **Show the schedule** for every payment, split into interest and principal,
  with the balance after each one. Payments already made are greyed out and the next one is
  highlighted. Switch to **By year** for a summary, or **Download CSV** to open it in a spreadsheet.
- **In your forecast:** every payment goes into the Forecast calendar and list on its date, until
  the loan or card is paid off. Turn the **In forecast** switch off to keep one out. If you have
  more than one account, choose which account pays it.
- **Counted once:** if a bill on Overview looks like the same payment, the loan says so and offers
  to remove the bill, so it isn't counted twice.
- What's still owed on each loan and card counts in the Debt page totals, the payoff planner,
  the Wealth page and the Report. The Overview budget counts their payments as debt payments.
- While the debt payoff plan is in your forecast, it pays your loans and cards, so their own
  schedules pause until it's finished.

### Fixed

- Phones and the Android app now pick up this update straight away, instead of showing the
  previous version until the app is closed and reopened.

## 3.2.0 — 15 November 2026

**Import your bank statement, track more than one account, and get a net worth page in your report.**

### New

**Import a bank CSV.** On Overview, choose **Import a CSV** and pick a statement export. Waterline
finds the income and bills that repeat on a steady rhythm (weekly, bi-weekly, monthly, every
3 months or yearly) and lists them with a suggested name, amount, how often, category and next date.
Tick the ones you want and they're added to your plan, with Undo straight after.
- The file is read on your device only. It isn't uploaded or saved.
- Works with the usual layouts: one amount column or separate money out and in, headers or none,
  extra lines at the top, and the common date formats. If a guess is wrong, change the columns in
  the window.
- Things that look like an item already in your plan, or that seem to have stopped, start unticked.
- The window also shows the statement's monthly average in and out next to your plan's.

**Accounts.** Your plan can now have more than one account: savings, a credit card, or another bank
account, each with its own starting balance (and a limit for cards). Open the starting balance and
choose **Add an account**.
- Each income and bill can be set to an account, and a bill can **move money** to another account.
  A transfer leaves one account and lands in the other, and it isn't counted as spending.
- A new **Accounts** card on the Forecast shows each account's tightest day: when a bank account
  would go under, and when a card would pass its limit.
- Everything else (the chart, the calendar, the lowest point) still shows your main account, so
  plans with one account work exactly as before.
- **Update** on an old starting balance carries every account forward to today.

**Net worth in the report.** When the Wealth page has anything on it, the report gets a third page:
net worth with the change since last month, what you own, what you owe, where it sits, goals, and
where it's heading.

### Fixed

- The starting balance card's fields fit on the smallest phones.

## 3.1.1 — 15 November 2026

**Fixes and clean-up: sync keeps every edit, the forecast tells you when your balance is out of date, and the Report prints at the right size.**

### Fixed

- **Edits made offline could be lost.** If an upload to your account failed, the app still marked
  the device as up to date. When it next caught up with the account, the unsent edit was replaced.
  Failed uploads are now retried, and the edit is kept.
- **A device that was behind could overwrite newer changes.** Saving now only replaces the account
  copy this device last saw. If another device saved in between, the two are reconciled as usual:
  the newest edit wins and the other copy goes to Backups.
- **Report tables were the wrong size.** A general table style made Report table text larger than
  designed, on screen and in the PDF, so fewer rows fit. For example, "Coming up" could stop before
  your lowest-point day. Tables now print at their intended size.
- **Report tables on phones** fit the screen instead of cutting off columns.
- **A goal due today** showed "Date passed".

### Improved

- **Old starting balances are flagged.** Your starting balance is as of its date, so after a few
  weeks the forecast starts in the past. Once it's a week old, the pill shows its age with an
  **Update** button, and the card offers the balance your plan expects today, ready to use with one
  tap.
- **The starting balance pill** shows its date on small phones instead of cutting it off.
- **Keyboard and screen readers:** the account and page menus are now plain open/close buttons,
  without menu roles that promised arrow-key navigation they didn't have. Opening the page menu
  from the keyboard moves focus into it. The "edit there" link on the Wealth page is underlined so
  it stands out from the text around it.
- **Wealth projection** figures have more room on wide screens.

### Under the hood

- The account library is pinned to version 2.118.0, so a new release can't change the live site
  unannounced.
- Removed unused styles left over from earlier versions.
- Offline cache bumped so phones pick up the update.

## 3.1.0 — 12 November 2026

**A first look at Wealth: net worth, assets, liabilities, goals and where it's all heading.**
This is a preview. The layout and basic features are in so you can get a feel for it; nothing in
it changes your forecast or your debt plan.

### New

**Wealth page (preview).** A new **Wealth** tab next to Debt, also in the phone menu.

- **At a glance:** net worth with the change since last month, what you own, what you owe, the
  lowest point ahead from your forecast, your debt-free date from the Debt page, and goal progress.
- **What you own:** chequing, savings, TFSA, RRSP, FHSA, RESP, investments, crypto, home, vehicle,
  business equipment and other. Each has a value and a yearly growth rate. Picking a type fills in
  a sensible rate (for example −15% for a vehicle), which you can change.
- **What you owe:** your cards and loans from the Debt page show up automatically. Mortgages, car
  loans, lines of credit, student loans and money owed to family can be added here.
- **Where it sits:** a bar showing your assets split into cash, registered, investments, property,
  vehicles and other.
- **Net worth over time:** a snapshot is saved for each month you update, and the line fills in.
- **Goals:** a target, what you've saved and a date. Each shows the monthly amount it needs, and
  the total is compared with what your budget leaves over.
- **Where it's heading:** a 1 to 30 year projection. Assets grow at their own rates, debts pay down
  at their payments, and what you put away each month (your budget leftover unless you set it)
  earns the return you choose. It also estimates when everything owed is paid off and when your
  invested money reaches 25 times a year of spending.
- **Contribution room:** room left for each TFSA, RRSP, FHSA and RESP.
- **Ideas, not built yet:** accounts in the forecast, bank CSV import, budget vs. actual, a net worth
  statement, live investment prices, a monthly check-in and shared household plans.

### Also

- **Sample numbers** now include assets, a car loan, goals and six months of net worth history.
- **Backups and sync** include everything on the Wealth page.
- **Offline cache** bumped so phones pick up the new page.

## 3.0.0 — 16 October 2026

**Simpler on phones, the forecast always in view, safer to use, and security front and centre.**
Everything released on 16 October, previously numbered 3.4 to 3.7, plus today's fixes.

### Highlights

- **Simple and Advanced views on phones**, with Simple as the default.
- **A forecast bar and card** keep your lowest point in view on every screen.
- **Undo after a delete**, and in-app confirmations instead of browser pop-ups.
- **A new About page** with a security section and a full **Security page**.
- **A full accessibility review**, with every finding fixed.

### New

**Simple and Advanced views (phones).** A Simple | Advanced switch sits under the Overview title.

- **Simple** is the default. It shows only your starting balance, Money in, Money out, the *Where
  the money goes* chart and *The month in one line*. Each bill shows just its name, how often it's
  paid and the amount, and each table's total is the monthly figure on one line. Tapping a bill
  opens only Name, Amount and How often.
- **Advanced** shows everything: sorting, drag to reorder, categories, first payment and end dates,
  the tiles and your target split.
- **Nothing is lost.** Categories and dates are still saved while hidden. New bills added in Simple
  are filed under *Need* and start on your plan's start date. Each phone remembers your choice.
  Desktop is unchanged.

**The forecast, always in view.**

- **Forecast bar.** A small bar floats at the bottom of Overview and Debt, on phones and desktop.
  It shows your lowest point and its date with a tiny chart, and *Forecast* opens the full
  day-by-day view. If your plan goes below zero, it says *Goes under* in red. It updates as you
  edit. On phones it steps aside while you type. On desktop Overview it waits until the Forecast
  card has scrolled away.
- **Forecast card (desktop).** The top of Overview shows your lowest point, the day it happens and
  a small chart of the next six months, with the low point in red. Click it to open the Forecast.

**Safer editing.**

- **Undo after a delete.** Removing a bill, income, debt or one-off shows *Deleted “Rent” · Undo*
  for a few seconds. One tap puts it back exactly where it was.
- **In-app confirmations.** Starting a blank plan, restoring or deleting a backup, deleting a
  scenario, deleting your account and *Delete all my data* ask in a Waterline sheet instead of a
  plain browser pop-up. Destructive choices are red, and Escape or Cancel always backs out.

**A new About page.**

- Each feature sits beside a small picture of the real screen: your budget split, a week of the
  forecast calendar ending on the lowest day, and a two-debt payoff plan.
- As you scroll, each row waits until the whole card fits on screen, then rises smoothly into
  place with its picture following just behind. Rows taller than the screen, such as Security on a
  phone, start once their top is a third of the way up. Motion is off for anyone whose device asks
  for reduced motion.

**Security, front and centre.**

- **Security page** at [wtrline.com/security.html](https://wtrline.com/security.html). It explains:
  - Why there's no bank connection.
  - What stays on your device.
  - How a signed-in plan is encrypted in transit (HTTPS) and at rest (AES-256).
  - How row-level security locks each plan to its own account.
  - How to delete everything.

  It is also upfront that Waterline is **not** end-to-end encrypted, and that using it without an
  account keeps every copy on your own device.
- **On the About page,** a *Your numbers stay yours* section sets out six protections and links to
  the full page. A trust line under the main buttons reads: *No bank logins · Stays on your device
  unless you sign in · Encrypted when synced*.

### Changed

- **What-if has moved to the account menu**, next to Report. The main tabs are now Overview,
  Forecast and Debt.
- **"Every 2 weeks" is now "Bi-Weekly"** everywhere.
- **One total per table.** The Money in and Money out headers no longer repeat the monthly total,
  because the Total row already shows it.
- **Readable phone calendar.** Each day shows its number, payment dots and a short change
  (*−1.8k*, *+2.1k*, *−150*). Tap a day for every payment and the balance.
- **Shorter Debt page on phones.** The three figures at the top sit in one row, and *The order they
  fall* and the payment breakdown fold behind *Show* buttons.
- **The forecast bar stays off What-if**, which shows its own scenario figures.
- **Clearer text.** Secondary grey text meets the WCAG AA contrast standard on every background,
  including the printable report.
- **Softer dark mode.** The background is a very dark grey instead of pure black.
- **Bigger touch targets** for every small control on touch screens.
- **Balanced headlines.** Lines wrap evenly, so a single word is never left alone.
- **Security everywhere it belongs.** *Security* has been added to the account menu, the footer and
  the privacy policy.
- **Hardened site headers:** no file-type sniffing, no framing by other sites, a stricter referrer
  policy, HTTPS-only (HSTS), and camera, microphone and location access switched off.

### Fixed

- **About page:** cards no longer animate while half below the screen. Each one appears whole.
- **Charts while typing:** typing a new amount didn't update *Where the money goes*, the tiles or
  *The month in one line* until the page redrew. They now update as you type.
- **Small phones (320px wide):** the calendar no longer runs off the side of the screen.
- **Dark mode:** *Add it to the forecast* was white text on light green and hard to read.
- **Screen readers:**
  - The account button has a name.
  - *Saved* and *Restored* messages are read out.
  - Sort headers say how a table is sorted.
  - Card titles follow a proper heading order.
  - The forecast bar and the privacy and security page headers are labelled regions.
- **Keyboard:** tables that scroll sideways can be reached and scrolled with the keyboard.
- **Footer links** are underlined, so they don't rely on colour alone.

---

## 2.10 — 15 October 2026

**An explorable forecast chart, a tidier phone layout, and your debt plan inside the forecast.**
This brings together the four updates released after 2.9 on 15 October (previously numbered 3.0
to 3.3).

### Your debt plan, in your forecast

**Your debt plan, in your forecast.** Plan how you'll pay off your debts, then see exactly what
that plan does to your balance, day by day, before you commit to it.

#### New

**Put this plan into your forecast.** It's a new card on the Debt page. Pick your finish line with
the slider as before, then flip the switch and the plan becomes real payments in your forecast:

- **Debt by debt, month by month.** Each month's payment is split the way the payoff plan spends
  it: minimums on everything, and the rest to the highest-rate debt. When a debt clears, its money
  moves on to the next one. The forecast shows each payment by name (*Credit card*, *Personal
  loan*), and payments stop the month you're debt-free.
- **No double counting.** Your bills marked *Debt payment*, such as card minimums and loan
  instalments, pause while the plan runs, because the plan already pays those debts. Untick the
  option if you'd rather keep both. Paused bills say so on Overview.
- **You choose the first payment date.** Later payments land on the same day each month.
- **A preview before you switch it on.** The card shows what you'd pay each month (and how that
  compares with your current debt bills), your lowest balance with and without the plan, and your
  debt-free date. If the plan would push you under zero, it tells you the date, and suggests a
  longer finish line or a later start.

**On the Forecast,** a bar at the top says the plan is included, with **Adjust** and **Turn off**
buttons. The chart draws a dashed line for *the forecast without the plan*, so you can see the
cost of paying faster. When the plan is off but you have debts, the same bar offers to add it.

**Everywhere else follows the plan too:**

- **Overview:** the *Debt payments* tile counts the plan's monthly payment and links to it, so
  "left over" is honest.
- **Calendar and day details:** plan payments are labelled *debt plan payment*.
- **Chart window:** shows the with-and-without comparison.
- **PDF report:** includes the plan's payments, and still fits on two pages.
- **Syncing:** the plan settings follow your account to other devices.

#### Under the hood

- A new payoff schedule records each month's payment to each debt. The monthly amount is rounded up
  to whole cents so it always finishes on time: 36 payments of $207.48 and a final $207.11 on the
  sample plan, matching the planner to the cent.
- The forecast engine accepts the plan as an input, either from your setting, forced on for
  previews, or forced off for the dashed comparison line.

### A steadier chart window

**The chart window holds still while you explore.**

#### Fixed

- **On desktop the window jumped around as you moved across the chart.** It sized itself to the
  day you'd picked, so a day with four payments made it taller than a day with one, and because it
  sits in the middle of the screen, the whole window shifted. On desktop it's now a fixed size:
  - **Only the payment list scrolls,** inside the window.
  - **The chart, overview strip and summary stay exactly where they are** as you glide.
  - **On shorter screens the chart gives up a little height** so at least two payments always
    show.
  - **Phones are unchanged.**
- **The × wasn't centred** in its circle. It's now drawn as an icon in the true centre, with a soft
  filled background so it reads differently from the outlined − and + zoom buttons.
- **3M and All could both be highlighted** on a three-month forecast. The daylight-saving change on
  Nov 1 made the range an hour longer than three months, so the two never matched exactly. 3M is
  now hidden when it's the whole forecast, and only one range chip is ever lit.

### A tidy top bar on phones

**A tidy top bar on phones.**

#### Changed

- **On phones, the page tabs fold into a ☰ menu.** The tabs (Overview · Forecast · What-if · Debt)
  used to be squeezed into the top bar, and the last one got cut off on narrower screens.
  - **The bar now shows** the logo, the name of the page you're on, the theme switch, your account
    and ☰.
  - **The menu** lists each page with a one-line description, with the current page highlighted.
    It closes when you choose a page, tap outside it, or press Esc.
  - **The account menu and the pages menu** never open on top of each other.
  - **Desktop and tablets in landscape** keep the tabs as before.

### Explore the forecast chart

**The forecast chart is now something you can explore, and Light mode stays light on phones.**

#### New

**Tap the chart to open it in its own window.** This works on the Forecast and What-if pages. The
window opens on your lowest point, and you can:

- **Zoom** by pinching on a phone, scrolling on a computer, using **−** and **+**, or picking a
  quick range: **1M · 3M · 6M · All**. Zoom right in and the axis switches from months to days or
  weeks.
- **Pick any day** by tapping, clicking or dragging across the chart. A card shows the date, the
  balance after it, the net change, and every payment that lands that day with its category.
  **Previous** and **Next** jump between days when money moves. On a computer, ← → step a day at a
  time, and Shift + ← → jumps between payment days.
- **See the whole picture** in the overview strip under the chart, which shows the full forecast
  with the part you're looking at highlighted. Drag the highlight to move along, or tap anywhere on
  the strip to jump there.
- **Read the range at a glance:** a summary line gives the dates shown, the lowest balance in them,
  and what the balance ends at.

On a phone the window slides up from the bottom. A tap that lands near a payment snaps to it, so
spikes are easy to hit with a finger. Esc, × or tapping outside the window closes it.

#### Fixed

- **Light mode didn't work on phones that darken websites.** Chrome's "auto dark" setting and
  Samsung Internet's dark mode were repainting the page dark, and even inverting the logo,
  whatever you chose in Waterline. Choosing Light now tells the browser not to darken the page.
  System still follows your phone, and Dark is unchanged.

---

## 2.9 — 15 October 2026

**No more "Two plans, one account". Your devices now stay in step on their own.**

### Fixed

- **The "Two plans, one account" question kept coming back.** Whenever you reopened a tab, it
  treated any difference between the device and your account as a conflict, even when the device's
  copy was simply older. Each device now remembers what it last exchanged with your account, so it
  can tell an *out-of-date* copy from a *changed* one:

  | What happened | What Waterline does |
  |---|---|
  | You edited on another device | This one quietly loads the newer plan |
  | You edited here | Your edits are saved to your account |
  | You edited both places since they last met | The newer edit wins; the other copy goes to **Backups** |

  The question is gone entirely. Nothing is lost without a copy.
- **An old tab could overwrite newer work.** Reopening a stale tab and just looking around could
  push its old plan back over your account, because every redraw counted as a save. Now only real
  edits are sent, so a stale tab can't overwrite your account.
- **Coming back to a tab** now picks up changes made on your other devices, without a reload.

---

## 2.8 — 15 October 2026

**The balance chart now draws properly on a phone.**

### Fixed

- **The chart was squashed on phones.** It was drawn on a fixed 960 × 300 canvas and then stretched
  to fit. On a phone that squeezed it about three times harder sideways than up and down, so the
  numbers and month names came out tall and narrow, and the months crowded together. The chart is
  now drawn at the size it's actually shown on every screen:
  - **Text keeps its real shape** at every width.
  - **Month labels thin out** when space is tight (every second month on a phone, all twelve on a
    laptop), and January shows its year (*Jan ’27*).
  - **The height suits the screen:** taller on a phone, wider and shorter on a laptop.
  - **The money labels on the left size themselves** to the largest figure, so nothing gets cut off.
- **The chart redraws itself when its width changes** — rotating the phone, resizing the window or
  opening a sidebar — with no reload.
- **The lowest-point label no longer sits on top of the balance line.** It looks for the clearest
  space around the dot. If it has to move away, a thin line connects it to the point.

### Changed

- **The *Add a one-off* button is gone from the Forecast.** Tap any day on the calendar to add an
  expense or income on that date instead.

---

## 2.7 — 15 October 2026

**Your plan can no longer be overwritten by accident, and it's now backed up.**

### Fixed

- **The About page could replace your plan with the sample numbers.** *Get started* at the bottom
  of the page and *Try it with sample numbers* at the top both loaded the sample plan over yours,
  with no warning, and saved it to your account if you were signed in. Both now do something safe
  when you already have a plan:
  - **The page offers *Go to my overview* and *Preview sample numbers*.** The old buttons only
    appear for a brand-new visitor with nothing to lose.
  - **Previewing opens the sample in a separate mode that saves nothing.** A banner says you're
    previewing and offers **Back to my plan**. Your own plan isn't touched, even if you edit the
    sample. Reloading the page also brings your plan back.
  - **Starting a blank plan asks first** and backs up the old one.

### New

**Backups.** Open them from the account menu under **Backups**.

- **Automatic copies:** Waterline saves a copy before anything replaces your plan (starting a blank
  plan, restoring, or choosing between the device and account copies at sign-in) and once a day
  while you use it. It skips a copy that's identical to the last one.
- **Back up now:** saves a copy whenever you like.
- **Download backup file:** saves your whole plan as `waterline-backup-YYYY-MM-DD.json`. Keep it in
  email, a cloud drive, or anywhere else.
- **Restore from file:** loads a downloaded backup. Files that aren't Waterline backups are
  rejected, and nothing is changed.
- **Restore** any saved copy from the list, or download or delete it. Your current plan is backed
  up before every restore, so a restore can always be undone.
- **Storage:** backups stay on the device, up to 20. Older automatic copies make room for new ones
  first.
- **Delete all my data** now says how many backups it will remove, and suggests downloading one
  first.

### Changed

- **"What this is" is now *About*,** in the account menu and the footer.

---

## 2.6 — 15 October 2026

**Your starting balance gets out of the way.**

### Changed

- **The Starting point card folds into a pill once it's set.** After the first time, *Balance
  today* no longer takes up the top of Overview. A small pill under the page title takes its place:

  > 🏛 Starting balance **$200.00** · from Oct 15 · **Edit**

  Click the pill and the card opens with the balance selected, ready to type over. Press Enter or
  **Done** to fold it away, or just move to another page. A negative balance shows in red.
- **The same pill sits on the Forecast page.** That's where the starting balance matters most.
  Clicking it takes you to Overview with the editor open.
- **First visit is unchanged.** A blank plan opens with the card showing, so new users are asked
  for their balance first. Plans saved before this update open folded.

---

## Android app 1.0 — 15 October 2026

**Waterline is now an Android app.**

The app opens [wtrline.com](https://wtrline.com) full-screen, with no browser bar, under its own
icon on your home screen. It runs the live site, so every website update reaches the app
straight away. There's nothing to reinstall.

- **Signing in works as on the web.** That includes Google, because the app runs on Chrome rather
  than a WebView, and Google blocks sign-in inside WebViews.
- **wtrline.com links open in the app,** including sign-in emails and links people share with you.
- **Icon and splash** come from the Waterline mark: an adaptive icon that fits round, squircle and
  square launchers, with a navy splash screen.
- **Small:** 468 KB, Android 5.0 and up, targeting Android 15.
- **Download** it from the repository's
  [Releases](https://github.com/jskrnh/waterline/releases) page. Every signed build is published
  there as `waterline-1.N.apk`.

### How it's built

- `android/` contains the app, built by GitHub Actions. You don't need Android Studio.
- `/.well-known/assetlinks.json` on the site proves the app and the site belong together.
  Google's verifier confirms the link for package `com.wtrline.app`.

---

## 2.5 — 15 October 2026

**Overview opens with your money, not your targets, and the tables finally fit a phone.**

### Changed

**New order on Overview.** The page now runs:

1. Starting point
2. Money in
3. Money out
4. Where the money goes
5. The Needs / Wants / Debt payments / Savings tiles
6. Your target split
7. The month in one line

What you enter comes first. How it measures up against your targets comes after.

**Money in and Money out are colour-coded.** Money in has a light green tint and Money out a light
red one, each with a matching top edge, header, totals bar and *Add* link. You can tell which table
you're in without reading the title. The tints adapt to dark mode.

**Compact tables on phones.** Each payment is now a single line showing the category dot, name,
frequency, next payment date (and end date, if set), and the amount with its period (`/mo`, `/wk`,
`/2 wk`). Tap a line to open its editor and tap again to close it; only one is open at a time. A
new payment opens straight away so you can fill it in. Remove (×) only appears on an open row, so
you can't delete a payment by brushing past it. Drag handles still work on the collapsed lines,
and the totals bar fits on one row.

Desktop is unchanged apart from the colours.

---

## 2.4 — 15 October 2026

**Payments can end, every one shows what it really costs, and you can put them in any order.**

### New

**End dates.** Every recurring payment and income now has an **Ends** column. It defaults to *No
end date*; click it to pick the last payment. The forecast stops the payment after that date, which
suits a loan with a final instalment, a lease, a contract job or a subscription you're cancelling.
Clear it with the ×.

**What each payment adds up to.** A line under every name shows its monthly and yearly cost. Once
a payment has an end date, the line shows how many payments are left and the total still to pay:

> Car loan — ≈ $345/mo · 14 payments left · **$2,226.00** in total

A payment whose end date has passed says *Ended — not counted* and drops out of your totals.

**Totals at the bottom of each table.** Money in and Money out each end with a summary: how many
payments there are, the total **per month**, **per year**, and what actually leaves in the **next
30 days**. Any one-offs on the Forecast are mentioned there too, so nothing is hidden.

**Drag to reorder.** Grab the ⋮⋮ handle at the start of any row and drag it up or down. This works
with a mouse, a finger or a pen. With the keyboard, focus a handle and press ↑ or ↓. The order is
saved.

**Sort the tables.** Click any column heading (Bill, Amount, How often, Category, First payment,
Ends) to sort by it, and click again to reverse. Amount sorts by monthly cost, so a $120 weekly
bill ranks above a $300 monthly one. The sorted order is saved, so you can sort first and then drag
a few rows to fine-tune. On a phone, the headings appear as a scrollable *Sort* strip.

### Changed

- **The total in each table's header now matches its footer.** *Money out* used to quietly include
  one-offs spread over the forecast window, so it read $3,526 above a list that added up to
  $3,449.50. Both now show the recurring figure. The Overview tiles and the donut still include
  one-offs, as before.

### Under the hood

- Recurring items gain an `end` field. It's an empty string for none, and saved plans get it
  automatically.
- Service worker cache bumped to `waterline-v6`.

---

## 2.3 — 15 October 2026

**Budget is now Overview, and the logo moved to the top left.**

### Changed

- **The Budget page is now called Overview.** The tab, page heading, browser title and every
  "fill in the Budget page" hint now say Overview. The address is `#/overview`. Old `#/budget`
  links and bookmarks still open the right page.
- **The Waterline logo sits in the top-left corner**, beside the name, and takes you to Overview
  when clicked. On a phone the logo shows on its own, which frees enough room for all four tabs at
  standard phone width.
- **The account button shows an avatar instead of the logo.** When you're signed in it's your
  initial in a teal circle, followed by your first name. When you're signed out it's a person icon
  labelled *Account*. The menu itself is unchanged.

---

## 2.2 — 15 October 2026

**Everything about your account now lives in one menu, under the Waterline logo.**

### New

**An account menu, top right.** The Waterline logo sits in the top-right corner with your first
name beside it. Click it to see:

- **Signed in:** your name and email, then **Report**, **What this is**, **Privacy** and
  **Sign out**.
- **Signed out:** *Not signed in*, a **Sign in** button, and the same links.
- **Danger zone:** **Delete all my data**, plus **Delete account** when you're signed in.

The menu closes when you press Escape, click outside it, or choose an item. On a phone it shows
just the logo and opens as a sheet under the bar.

### Changed

- **Delete all my data is no longer on every page.** It used to sit in the footer, one click from an
  accident. It's now two clicks deep in the Danger zone, under a label that says what it removes,
  and it still asks you to confirm.
- **Report moved off the main bar** and into the account menu. The bar is back to the four pages
  you use day to day. `#/report` still works as a direct link.
- **Delete account** moved out of the sign-in sheet and into the same Danger zone.

### Fixed

- **Category dropdowns showed every option in the same colour.** When you opened one, Need, Want
  and Debt payment all took the colour of whatever was already selected (this happens on Windows
  and in Chrome), so the colour only changed after you picked. Each option now keeps its own
  colour in the open list.

---

## 2.1 — 15 October 2026

**A report you can hand to someone, a calendar you can work in, and the sign-in prompt that
wouldn't go away is gone.**

---

### New

**A Report page that exports a two-page PDF.** `#/report` builds an overview from everything you
have entered and shows it as two A4 sheets. **Export PDF** opens the print dialog; choose *Save as
PDF*. The file is named `Waterline report YYYY-MM-DD`.

- **Page 1, Where you stand:** the verdict (the day you go under, or your tightest day), four
  headline figures, a category donut against your targets, your split as bars, and your largest
  outgoings.
- **Page 2, Debt and outlook:** total owed, monthly interest, blended rate and minimums; every debt
  ranked by rate; the payment that clears it in your chosen horizon, with the order debts fall; the
  next dated movements; and a short *What stands out* list written from your own numbers.

The report measures itself before it renders. When a plan is long (we tested nine debts and two
dozen bills), it trims the least important rows first and notes what it left out. Totals always
include everything. It never spills onto a third page.

**Calendar days open up.** Click a day and it expands below the grid. You see every payment that
lands that day with its amount, category and frequency, the net movement, and the balance after.
**Add an expense** or **Add income** opens the editor right there with the date and direction
already set. One-offs can be edited or removed in place. Recurring bills link back to Budget.

**A pie chart replaces the duplicate list.** The Budget page listed every bill twice. The second
list is now a donut called **Where the money goes**:

- **By category** shows needs, wants, debt payments and what's left over.
- **By item** shows each bill, shaded by its category.

The centre shows what's left of your income, or the shortfall in red. Hovering a legend row
highlights its slice.

---

### Fixed

- **"You have a plan saved on this device and one in your account" kept coming back.** Supabase
  re-announces the sign-in every time the tab regains focus, and Waterline treated each
  announcement as a fresh sign-in. It now settles the two copies once per session. If they're
  identical it doesn't ask at all. If they differ, a proper dialog shows what each one holds and
  when it was saved. Whichever you keep is written to both places at once, so the question can't
  come back.
- **The Sign out button was invisible in dark mode.** A dark-mode colour rule meant for the filled
  Sign in button was also painting the outlined Sign out button near-black on a black bar.
- **"You go under on…" showed the wrong date.** It named the *lowest* day, not the *first* day
  below zero, and those can be months apart. It now names the first day you go under and says
  separately when and how low the balance bottoms out.
- **Calendar cells had heavy default button borders** on some browsers instead of hairlines.

---

### Under the hood

- Saved plans now carry a `savedAt` stamp. It is used only to describe each copy in the sync dialog.
- The forecast engine records `firstUnder` alongside `low`.
- Service worker cache bumped to `waterline-v3`.
- 136KB. Still one file, no build step, no new dependencies. The PDF uses the browser's own print
  engine, so text stays selectable and nothing extra is downloaded.

---

## 2.0 — 15 October 2026

**Waterline is now a budget app that forecasts, rather than a forecaster that reports a budget.**

Everything you earn and owe is entered in one place. The forecast, the what-if scenarios and
the debt planner all read from it. The app grew from three pages to five, picked up a calendar,
and was rebuilt visually from the ground up.

Saved plans upgrade automatically. Nothing needs re-entering.

---

### New

**A welcome page.** First-time visitors land on `#/welcome` with the thesis, an animated demo of
a balance dipping under zero, and two ways in: *Try it with sample numbers* or *Start from
scratch*. Returning visitors skip it. It stays reachable from the footer.

**A calendar on the Forecast page.** A month grid where every day shows its net movement and the
running balance, carried forward through days when nothing happens. Dots mark what landed — grey
for recurring, teal for a one-off. Days below zero are tinted; the lowest point is filled solid.

**Click any day to add a one-off on that date.** The editor opens with the date already filled in.
This is the closest thing to typing straight into a row, which is what a spreadsheet does well and
most budget apps do badly. A List toggle switches back to the table view.

**A What-if page.** Scenarios moved off the Forecast onto `#/whatif`: duplicate a plan, rename it,
delete it, and pick which one is the baseline. A new **What changed** table diffs the active plan
against the baseline line by line and shows the monthly difference:

| Item | Baseline | This plan | Monthly difference |
|---|---|---|---|
| Rent | $1,700.00 monthly | $1,200.00 monthly | −$500.00 |

**A theme switch.** The nav button cycles **system → light → dark**, and the choice saves with your
plan. System follows your device, as before.

---

### Changed

**Budget drives the forecast.** Recurring income and bills are entered on the Budget page. The
Forecast reads from it and plays it forward, keeping only what is genuinely about dates: the chart,
the calendar, the ledger and one-offs. Editing a bill on Budget updates everything downstream.

**Savings is calculated, not categorised.** There is no savings category any more, because savings
is not a thing you pay — it is what survives:

```
savings = income − needs − wants − debt payments − uncategorised
```

Categories are now **need**, **want** and **debt payment**. The Budget page shows four tiles.
Needs, Wants and Savings carry targets. Debt payments does not, because it is a consequence rather
than a goal, and the summary names what it costs you: *clear the debt and that $175 a month becomes
savings.*

**70 / 20 / 10 is the first preset and the new default**, ahead of 50 / 30 / 20, 60 / 20 / 20 and
65 / 15 / 20. It is the honest starting point when rent takes a large share of your pay; a target
you miss every month teaches you nothing.

**Redesigned around Apple's type and surface discipline.** A 52px translucent nav with 12.5px
links, headings at weight 600 with tracking that tightens as size grows (−0.026em at hero size,
−0.022em at section headings, −0.01em on body), Apple's three greys on white and #f5f5f7, and pill
buttons at 17px.

The accent stays Waterline teal rather than Apple blue — the identity in the icon, the share card
and the launch film is worth more than matching someone else's palette. Typography is the system
font stack, so Apple devices render in real SF and no font files are downloaded.

---

### Fixed

- **Chart labels were unreadable on a phone.** The viewBox is fixed at 960 wide, so axis type
  rendered at roughly four physical pixels on a 390px screen. Type now scales as the box shrinks,
  and the left gutter scales with it so the dollar figures are no longer clipped.
- **Dark-mode hairlines were invisible against black**, which made the calendar grid disappear
  entirely. Lifted from `#1f1f21` to `#28282c`.
- **Debt rows collapsed on mobile.** Inline `grid-template-columns` outranked the media query.
  Moved to a class, with stacked labelled fields below 700px.
- **Editing a debt stole focus mid-keystroke** and left the planner figures stale. Rows and derived
  figures now render separately: typing updates every total without touching the inputs.

---

### Upgrading

Open the site once and your saved plan migrates. Specifically:

| Before | After |
|---|---|
| Category `save` | Category `debt` |
| Recurring items with frequency `once` | Moved into the ledger as one-offs, same date and amount |
| No `theme` | `system` |
| No `split` | `{ need: 70, want: 20, save: 10 }` |

Existing targets are preserved — if you had set 50 / 30 / 20, it stays. Scenarios, debts, one-offs
and the starting balance are untouched.

Nothing is lost and nothing needs re-entering. The migration runs on load, every time, and is safe
to run against a plan that has already been upgraded.

---

### Under the hood

- Routes: `#/welcome`, `#/budget`, `#/forecast`, `#/whatif`, `#/debt`, each setting its own
  `document.title`.
- One file, no build step, no dependencies beyond the Supabase client loaded at runtime when
  accounts are configured.
- Supabase keys still live in `config.js`, so dropping in a new `index.html` never wipes them.
- 102KB.

---

## 1.1 — 15 October 2026

Split into three pages (`#/forecast`, `#/budget`, `#/debt`). One-off payments moved out of the
recurring table and into the day-by-day ledger. Added needs/wants categorisation and a debt payoff
planner that simulates the real avalanche month by month and bisects to find the payment for a
chosen horizon.

Two engine fixes: month-end drift (a bill due on the 31st crept earlier through short months) and
back-filled start dates (an item starting next month still fired this month, which silently broke
every "what if I move this bill" comparison).

## 1.0 — 10 October 2026

Accounts with magic-link, password and Google sign-in; cloud sync with device fallback; scenario
comparison; installable as a PWA; icon set, share card and privacy page.
