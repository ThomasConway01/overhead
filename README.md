# Overhead

The year above you: a Wrapped for the sky over your town. Built for [Hackyard Yard #8](https://hackyard.tech/yards/yard-8).

Type any town or postcode and Overhead tells the story of that place’s 2026 sky, one slide at a time: how much of the daylight was actually sun, which full moons the cloud kept, the night worth staying up for, the eclipse as it looked from that exact roof, and the personality of the year. The weather is real, fetched live from a public archive. The Sun, Moon and stars are worked out in the browser. There is no account and nothing is stored. If the network is down, a saved copy of Whitby still plays.

The year is not finished. Every story runs from 1 January 2026 up to the latest day the archive has published, and the cover says so.

**Live:** [overhead.thethomas.tech](https://overhead.thethomas.tech) (the saved Whitby demo is at [overhead.thethomas.tech/?demo](https://overhead.thethomas.tech/?demo)).

## Demo video

<a href="docs/demo.mp4"><img src="docs/demo-poster.png" alt="Poster frame from the Overhead demo video: the share card for Heywood, Rochdale, inside a phone frame." width="720"></a>

A 70-second captioned walkthrough on the live site, recorded at phone size and set in a desktop frame: the landing page, typing Heywood and picking Heywood, Rochdale, tapping through the story slides, the share card, and comparing with London. [Watch docs/demo.mp4](docs/demo.mp4).

## The story

Screenshots of the bundled Whitby demo, photographed with reduced motion so each slide is in its finished state. Phone frames are 390×844; desktop is 1440×900.

### Opening

<img src="docs/mobile-landing.png" alt="Landing page. The headline reads: What did your sky get up to this year? A town or postcode field sits under it, with a link to the saved Whitby demo." width="320">

<img src="docs/desktop-landing.png" alt="The same landing page on a wide screen, with a year-ring of fine lines filling the right half." width="720">

<img src="docs/mobile-cover.png" alt="Cover slide. A strip of 365 vertical lines, one per day, coloured by the sky. Copy: 340 days of it so far, 1 January to 6 December, 25 days still to be written." width="320">

<img src="docs/desktop-cover.png" alt="The cover on desktop. The sky strip runs the full width, from January to December, with the unfinished days still drawn." width="720">

### A year, hour by hour

<img src="docs/desktop-hours.png" alt="Every hour of the year as one woven image. Days run down, hours run across, and the band of daylight swells toward midsummer. The step in the band is the clocks changing." width="720">

<img src="docs/mobile-daylight.png" alt="A ring of 365 spokes. Length is the length of the day, colour is how sunny it was. The centre reads 41 percent. Longest day 21 June, shortest so far 1 January." width="320">

### What you could see

<img src="docs/mobile-moons.png" alt="Thirteen full moons for 2026. Six marked seen, five glimpsed, the Pink Moon clouded out, the Sturgeon Moon glimpsed during an eclipse, and the Cold Moon still to come." width="320">

<img src="docs/desktop-moons.png" alt="The same thirteen moons on desktop, drawn large beside the copy." width="720">

<img src="docs/mobile-night.png" alt="A star chart of the clearest night, 13 April, with Jupiter and the Plough marked. North is up." width="320">

<img src="docs/desktop-night.png" alt="The 13 April star chart on desktop, a full dome with named stars and Jupiter." width="720">

<img src="docs/desktop-eclipse.png" alt="The 12 August solar eclipse drawn to scale: the Moon covering 90 percent of the Sun, 12 degrees up in the west, under 69 percent cloud." width="720">

### Weather, and the ending

<img src="docs/mobile-rain.png" alt="A bar for every day's rain. A bracket marks a 14-day dry spell in April and May, and a tall line marks 20.7 millimetres on 17 November." width="320">

<img src="docs/mobile-personality.png" alt="The closing slide. The sky is The Dramatist, with four scores: brightness 40, dampness 75, drama 79, night life 23." width="320">

<img src="docs/mobile-share.png" alt="The share card for Whitby: a sun ring, the name, The Dramatist, 1765 hours of sun, 62 clear nights, 6 of 12 full moons seen, and a 14-day dry spell. Buttons to save the card or compare with another town." width="320">

<img src="docs/desktop-share.png" alt="The share card on desktop, set beside the save and compare controls." width="720">

## How it works

Everything runs in the browser. A town name goes to the Open-Meteo geocoder. A UK postcode, which that geocoder does not know, goes to postcodes.io instead. The archive then returns the year day by day and the cloud hour by hour, plus the same dates in 2021 to 2025 for comparison.

Astronomy is computed locally with [astronomy-engine](https://github.com/cosinekitty/astronomy): sunrise and sunset, the Moon, the planets, and the solar and lunar eclipses of 2026, each one for the exact latitude and longitude. A compact star catalogue (stars to magnitude 4.6, plus a few named patterns) draws the sky on the clearest night.

Sunshine is estimated rather than taken from the archive. Low and mid cloud block the Sun; high cloud only dims it. Added up over the year, that lands within about 15% of the published 1991–2020 sunshine normals for ten cities. The archive’s own sunshine field overshoots those normals by 20 to 80%, so it is not used.

The famous-place ladder (Cairo, Los Angeles, Sydney and the rest) uses the same estimate, baked in for 1 January to 6 December 2026 so a story does not wait on ten extra downloads. A place is never ranked against itself.

From that, the story is a list of slides. Each one is a sentence and a picture drawn from the numbers: a strip of every day’s sky, a spoke per day, thirteen moons marked seen or clouded, a rain barcode, the eclipse at the right size. Slides with nothing to say are left out. Tromsø in polar night has no sunshine ratio. Sydney sees no solar eclipse this year. If the five-year history fails to load, that one slide goes and the rest of the story plays.

The last slide paints a 1080×1350 card. Save it as a PNG, or hand it to the phone’s share sheet where the browser allows. Comparing with another town fetches that town the same way (without the five-year history) and adds a six-round head-to-head. Fewer wet days counts as a win.

### Loading your own place

Type a town, city or UK postcode on the first screen and press Look up. Nothing else is required: no file, no key, no account.

Links remember a story, so one can be sent to someone:

- `/?demo` is the saved Whitby, and it works with the network off.
- `/?p=om:2634032` is an Open-Meteo place id.
- `/?p=pc:YO21` is a UK postcode.
- `#moons` (or any other slide id) opens on that slide.
- `&vs=om:2638419` keeps a comparison.

The bundled sample is `src/data/demo.json`, a real capture for Whitby, North Yorkshire, from 1 January to 6 December 2026. `npm run data:demo` refreshes it from the live archive.

### Using it

Tap the right side of a slide to go on, the left to go back, and hold to pause. The arrow keys, Page Up and Page Down, Space, Home and End do the same, P pauses, and Escape returns to the search. With reduced motion the story starts paused and the animations stay still. A screen reader hears each slide announced as it arrives.

## Data, and where it is honest

| What | Where it comes from |
| --- | --- |
| Place search | [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api), keyless |
| UK postcodes | [postcodes.io](https://postcodes.io), keyless |
| Daily weather, hourly cloud, five-year history | [Open-Meteo historical weather](https://open-meteo.com/en/docs/historical-weather-api), keyless |
| Sun, Moon, planets, eclipses | astronomy-engine, computed locally |
| Stars and constellation lines | [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause), derived from the Hipparcos catalogue. See `scripts/build-stars.ts` |
| Meteor showers | Peak times, rates and radiants from the [International Meteor Organization](https://www.imo.net/resources/calendar/) calendar for 2026 |
| Full moon names | The long-standing almanac names |

A few things the story is careful about:

- **The year is partial.** Stories cover 1 January 2026 through the last published day, and they say which days are still to come. Extremes that might still be beaten are labelled “so far”.
- **Sunshine is an estimate**, as described above, and the slides call it that where it matters. Meteor rates are estimates too: half the textbook zenithal rate, then cut again for cloud, moonlight and a radiant that is not overhead. A shower whose radiant barely rises is marked unseen.
- **The baseline is five years**, 2021 to 2025, over the same dates, with 29 February left out so leap years line up. It is a comparison with recent years, not a climate normal.
- **Cloud decides what was visible.** A full moon is “seen” from the clearest hour it was up. A golden hour is judged on the cloud in the last hour before sunset. An eclipse reports the cloud at the moment of greatest coverage.
- **Gaps in the archive** are skipped rather than treated as zero.

## Running it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # typecheck, then write dist/
npm run preview      # serve dist/
```

Deploy is a static site on Cloudflare Workers. `wrangler.jsonc` names the worker `overhead` and serves `./dist`, with unknown paths falling back to `index.html` so shared links load. It has not been deployed. A dry run (`npx wrangler deploy --dry-run`) reads the built assets and stops. `npm run deploy` builds and deploys for real.

`npm run screenshots` rewrites `docs/` from the preview server. `npm run data:famous` and `npm run data:stars` rebuild the baked data.

## Tests

GitHub Actions is switched off on this account, so there is no workflow. Both suites were run locally on 7 December 2026, against the bundled Whitby demo and four captured fixtures (Tromsø, A Coruña, Sydney, Singapore). The browser tests mock the geocoder, the archive and postcodes.io, so they never touch the network.

Unit tests, `npm test`:

```
 RUN  v5.1.2 /workspace

 Test Files  6 passed (6)
      Tests  144 passed (144)
   Duration  1.46s
```

The six files cover dates and number formatting, the geocoder and archive client, the astronomy and the sunshine model, the story maths on all five places, the copy (no broken numbers, and the honest wording for a partial year, polar night and totality), and the slide order, comparison, share-card filename and error messages.

Browser smoke tests, `npm run test:e2e`, on a Pixel 7-sized project and at 1440×900:

```
  ✓  search for a town, tap through every slide, save the share card
  ✓  says honestly that the year is not finished
  ✓  a failing weather API gives a clear message, a retry, and the demo town
  ✓  being rate limited is explained without blame
  ✓  the demo town works with the network gone
  ✓  losing only the five-year history drops that one slide, not the story
  ✓  a town that does not exist gets a helpful nudge
  ✓  the whole story can be driven from the keyboard
  ✓  tapping the right of the slide goes forward, the left goes back
  ✓  with reduced motion the story never advances on its own
  ✓  with motion allowed the story advances by itself and can be paused
  ✓  a shared link opens the right place on the right slide
  ✓  a UK postcode is understood
  ✓  comparing with a friend’s town adds a head-to-head

  28 passed (45.6s)
```

Each of those ran twice, once per project: 14 tests × 2.

## Licence

[MIT](LICENSE). The star data keeps its own BSD-3-Clause licence from d3-celestial.
