# Money Wrapped

A client-side React MVP that converts text-based Airtel Money Zambia PDF statements into animated recaps. There is no backend, account system or statement upload endpoint. The PDF.js library and worker are bundled with the app. Statement parsing, summaries and video encoding run in browser memory. Umami Cloud measures page views and product events without receiving statement contents. The sample PDF contains only fictional transactions.

## Run locally

Requires Node.js 20.19+ or 22.12+.

1. Run `npm ci`.
2. Run `npm run dev` and open the link printed by Vite.
3. Try the built-in sample or upload public/sample-airtel-statement.pdf. The replay opens full screen. Swipe up or use arrow keys to change scenes. Tap the replay or press Space to pause. Use your browser Back button to return to the upload screen.
4. Run `npm test` for parser and totals tests. Run `npm run build` for the deployable static site in `dist/`.

## Demo

Example recap screens are available in [`public/demo/`](public/demo/):

![Money Wrapped title and statement period](public/demo/name.png)

![Money in, money out, net movement and total moved](public/demo/all%20your%20money.png)

![Top people you sent money to](public/demo/top%20people.png)

The app also includes a step-by-step [Airtel Money statement download guide](public/guide/) with screenshots from the Airtel app. Open [the guide](https://moneywrapped.mainza.dev/guide) from the upload screen. The [privacy policy](https://moneywrapped.mainza.dev/privacy) is linked in the site footer.

## First-version limits

- Supports two Airtel Money Zambia PDF layouts: the separate Credited/Debited columns and the Transaction ID layout with a combined Amount and Credit/Debit column. When the official statement summary balances, the all-money scene uses its totals. Rankings and withdrawal extremes use the amounts printed on successful transaction rows. Other layouts, image-only scans and password-protected documents are not supported. Categorisation is heuristic. Where malformed rows are detected, the app warns and users should compare against their statement.
- The portrait recap includes exact statement dates, account-holder name when available, money in and out, net and total movement, smallest outgoing amount, all money sent, all money withdrawn, your five highest cumulative named recipients and senders, four highest cumulative named withdrawal agents, withdrawal extremes, balance history and your busiest day. Video is silent and exported as MP4. The browser must support MP4 recording; unsupported browsers show an error instead of downloading a different format. Keep the tab open for the capture. Export availability varies by device.
- The statement is processed in the browser and is not uploaded to a Money Wrapped server. The page requests the public GitHub repository’s star count; that request contains no statement information. No account numbers, raw descriptions, statement files or transaction references are included in exports. Tap Share, then turn on Hide names before creating the video if you want the export to hide the account holder, recipients, senders and withdrawal agents. This switch is off by default. A video is shared only if you choose a destination from your device’s share sheet. If your browser cannot share files, download the MP4 instead.

Money Wrapped is independent and is not affiliated with or endorsed by Airtel Money. Its palette is Airtel-inspired and uses the openly licensed rounded Nunito typeface, distributed in public/fonts with its license. Made by [mainza.dev](https://mainza.dev).

The Open Graph and social preview image is in `public/money-wrapped-og.png`. If deploying under another domain, update the absolute social metadata URLs in `index.html`. A private deployment can block external social crawlers even when metadata is present.
