# Google Play listing for Skate (Android)

The Play Console setup for the Android version (`android/`). The answers match the
App Store ones in `listing.md` wherever Play asks the same thing. Package name
`com.tuesdaygames.skate`; Play App Signing on.

## Dashboard: "Provide game information and create your store listing"

| Task | Answer |
|---|---|
| Privacy policy | `https://cmubick.github.io/skate/privacy.html` (covers iOS and Android) |
| Sign in details (App access) | **All functionality is available without special access.** No accounts. |
| Ads | **No, my app does not contain ads.** |
| Content rating | Email `info@tuesdaygames.com`, category **Game**. **No** to violence, fear, sexuality, language, controlled substances, crude humor and gambling (a bail is a skater falling off the board). Users interact or share content: **No**. Shares location: **No**. **Purchases of digital goods: Yes** (the tips). Web browser or search engine: **No**. News or educational: **No**. Expected: Everyone / PEGI 3, with "In-game purchases". |
| Target audience | **13–15, 16–17, 18+**. Including under-13 puts the app under the Families policy (more forms, stricter review). "Could the listing unintentionally appeal to children?" **No.** iOS is rated 4+; younger groups can be added later. |
| Data safety | Collects or shares required user data: **No.** Google handles tip payments; the app keeps everything on the device. No accounts, so no account deletion. |
| Government apps | **No.** |
| Financial features | **My app doesn't provide any financial features.** |
| Health | **My app doesn't have any health features.** |
| App category and contact details | **Game**, category **Sports**. Email `info@tuesdaygames.com`, website `https://www.tuesdaygames.com`, no phone. |

## Store listing (Grow → Store presence → Main store listing)

- **App name (30 max):** `Skate: Tuesday Games` [20], as on iOS.
- **Short description (80 max):** `One-thumb 8-bit skateboarding. Ollie, grind and clear big gaps across the city.` [79]
- **Full description (4000 max):** the iOS Description in `listing.md`, as it is (nothing in it is iPhone-only).

### Graphics

All in `upload/Google Play/`, made by `make_assets.sh` along with the App Store
art (the screenshots and feature graphic are rendered from the game by
`skate/Marketing.swift`; the Android game draws the same pixels). PNG, no
transparency.

| Slot | File | Size |
|---|---|---|
| App icon | `icon-512.png` | 512 × 512 (the iOS icon, at half size) |
| Feature graphic | `feature-graphic.png` | 1024 × 500: Pat ollieing a bench on the waterfront, no text |
| Phone screenshots | `Screenshots/1-flip.png` … `8-skater.png` | 1920 × 1080 |
| 7-inch tablet screenshots | the same eight | 1920 × 1080 |
| 10-inch tablet screenshots | the same eight | 1920 × 1080 |

The iPhone screenshots can't be used: Play takes nothing wider than 2:1, and
theirs are 2.17:1. The order and captions are the App Store ones (see
"Screenshots and art" in `listing.md`).

## In-app products (Monetize → Products → In-app products)

Created only once a first bundle is uploaded to a testing track. One-time
products, set Active:

| Product ID | Name | Price |
|---|---|---|
| `skate.tip.small` | Small tip | $0.99 |
| `skate.tip.medium` | Generous tip | $2.99 |
| `skate.tip.large` | Big tip | $4.99 |

Not the iOS IDs (`com.tuesdaygames.*tip`); see `android/README.md`, Purchases.
`skate.fullgame` waits until the other cities ship.
