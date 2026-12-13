# Bond Ledger

A checklist app for the game **007 First Light**. It helps you keep track of what you have finished: story chapters, collectibles, trophies and DLC. It is a fan-made project and is not affiliated with or endorsed by IO Interactive.

## What it does

- **Chapters:** the story is split into the Prologue and 10 chapters, following the IGN guide. Each chapter lists its missions. Tick a mission and its smaller sub-missions and trophies are ticked for you.
- **Chapter locks:** chapters open in order, so you can't skip ahead by accident. If you want to jump ahead, use "Unlock early". "Lock" closes it again.
- **Items:** every collectible, grouped by chapter, with a search box and a "Hide done" switch.
- **Trophies:** the full trophy list, including the Platinum.
- **DLC:** its own page, with search and expand/collapse.
- **About:** sign in or out, back up and restore your progress, reset everything, and see links to the two sibling guides.

Collectibles are never ticked automatically. You tick them yourself.

## Using it

- Tap a **title** to tick it. Tapping empty space or the small grey text does nothing, so you can't tick things by mistake.
- Tap a **card** to open or close it.
- Swipe left or right to switch pages, or use the menu at the bottom.
- The search box finds chapters, items, trophies and DLC.

## Saving your progress

- **Without an account:** progress is saved on your device and also synced using a private key stored in the browser. Clearing browser data can lose it, so use **Backup** now and then. It downloads a file you can load later with **Restore**.
- **With an account:** sign in from the About page and your progress follows you to any phone or computer. "Skip for now" works too if you don't want an account.

Restore and Reset replace everything you currently have, so back up first if unsure.

## Sibling guides

- Frontier Ledger (Red Dead Redemption 2): https://rdr2-fullguide.vercel.app/
- Leonida Ledger (GTA VI): https://gta6-fullguide.vercel.app/

All three guides share the same database, so one account works in each.

## For whoever sets it up

The project has two parts, each deployed as its own Vercel project:

- `server/` stores progress and accounts in MongoDB.
- `client/` is the app you see. It can be installed on a phone like a normal app.

Settings to add in Vercel:

| Project | Setting | Purpose |
| --- | --- | --- |
| server | `MONGODB_URI` | Link to the database (required) |
| server | `MONGODB_DB` | Database name (optional) |
| server | `CORS_ORIGIN` | Address of the client site |
| server | `JWT_SECRET` | Secret used for sign-in |
| client | `VITE_API_URL` | Address of the server |

If `VITE_API_URL` is not set, the app still works, but it keeps progress on the device only and hides sign-in.

To run it on your own computer, run `npm install` and then `npm run dev` inside each of the `client` and `server` folders.

The version number lives in `client/package.json` and `server/package.json`.

## Credits

Designed and cared by Basil Melepat. Chapter order, collectible locations and trophy lists come from public walkthroughs and guides, so they may contain mistakes.
