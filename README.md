# Y² Analytics · The Random Draw

A simple random sample of everyone at Y², used to put the whole company in a line. Styled after
[y2analytics.com](https://y2analytics.com) (navy and blue gradients, orange pill buttons, condensed
uppercase headings, a banner of survey "data bars").

## How it works

1. **Sample frame:** everyone starts in. Click the **×** next to anyone who's out (there's an Undo), or type a
   name and press **Add**.
2. **Shuffle:** one press, one time. Everyone is assigned a spot in line, revealed from the back of the line up
   to **#1**. The order is saved the moment the button is pressed, so reloading the page can't re-roll it. The only
   way to shuffle again is the confirmed **Reset** button.
3. **Next:** moves **Now serving** down the line (served spots get a check, the current spot is highlighted, and
   a progress bar fills). Each Next plays a service-bell chime. `→` or `Page Down` also works, so a
   presentation clicker can drive it. The speaker button in the top bar mutes sounds.

Progress is saved in the browser (`localStorage`), so a refresh keeps your place.

## Starting over

Press **Reset** in the top bar and confirm. It clears the saved line, who has been served, and any people you
added or removed, then puts everyone from `js/names.js` back in so you can shuffle again. (The sound on/off
setting is kept.) Opening the page with `?reset` on the end of the URL does the same thing without the prompt.

## Who is in the line

The starting list lives in [`js/names.js`](js/names.js). People can also be added or removed in the page before
shuffling; those edits are saved per browser.

## Randomness

The order comes from `crypto.getRandomValues` with rejection sampling and an unbiased Fisher–Yates shuffle.
`Math.random` is only used for visuals. Nothing leaves the browser.

## One screen, one browser

State lives in each browser. For a meeting, share one screen and have one person press Next. Keeping several
separate devices in sync live would need a small backend, which this static page deliberately doesn't have.

## Run locally

No build step:

```bash
python3 -m http.server 8765
```

then open <http://localhost:8765>.

## Deploy to GitHub Pages

1. Push this folder to a repo's `main` branch.
2. In the repo go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. [`.github/workflows/pages.yml`](.github/workflows/pages.yml) publishes on every push to `main`.

> A GitHub Pages site is public (unless your plan supports private Pages), and `js/names.js` has full
> employee names. Shorten them to first names first if that matters.

## Fonts

Headings use Barlow Condensed and body text uses Cabin (both from Google Fonts), chosen as free stand-ins for
the site's Trade Gothic and Gill Sans. The wordmark is plain text; swap in the official logo file if you'd like.
