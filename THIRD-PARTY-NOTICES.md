# Third-party notices

Quiz Crown includes the following third-party material in its source. npm dependencies carry their own licences in `node_modules` and are not listed here.

## List of Dirty, Naughty, Obscene, and Otherwise Bad Words

- **Used for:** the server's nickname filter (`apps/web/src/server/nickname/ldnoobw-en.ts`). Never sent to browsers.
- **Source:** the English list from <https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words>, by Shutterstock and contributors.
- **Licence:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Changes:** two entries are left out, because names cannot contain their characters: an emoji and "s&m". Our own additions, the words matched only as whole words, and the phrases we ignore are kept separately in `apps/web/src/server/nickname/additions.ts`.

## Bodoni Moda (font)

- **Used for:** the link-preview images (`apps/web/assets/fonts/bodoni-moda-latin-400-normal.woff` and `bodoni-moda-latin-500-italic.woff`, the Latin subsets of the 400 and italic 500 weights), ADR-0043. The pages load the same font through `next/font`, served from our own domain.
- **Source:** <https://github.com/indestructible-type/Bodoni>, via the Fontsource package `@fontsource/bodoni-moda` 5.3.1. Copyright 2020 The Bodoni Moda Project Authors.
- **Licence:** [SIL Open Font License 1.1](https://openfontlicense.org/). Unchanged.

## The crown room scene (images)

- **Used for:** the crown, cushion, stand and plaque in `apps/web/public/brand/crown-room/` (`scene-phone.webp`, `scene-desk.webp`, `plaque.webp`; sources in `docs/design/assets/crown-room/`), ADR-0043.
- **Source:** made for Quiz Crown by its owner, Havilah Technologies LLC, with Claude (Anthropic). Not third-party artwork; recorded here because ADR-0043 asks that the tool be named.
- **Rights:** the owner confirmed on 24 December 2026 that the images may be used commercially.

## The scenes (images)

- **Used for:** the scenes in `apps/web/public/brand/scenes/` (sources in `docs/design/assets/scenes/`), ADR-0044: each scene's room (`room-phone.webp`, `room-desk.webp`) and, for the Library, the Observatory and the Night Garden, the crown in that room (`scene-phone.webp`).
- **Source:** the Crown Room's room is a soft glow made for Quiz Crown from the colours of the crown room scene (above). Each other room is a photograph from Unsplash, cropped, blurred, darkened and tinted for Quiz Crown; the crown pictures set the crown room's crown, cushion, stand and plaque (above) in front of it:
  - the Library: "Room filled with lots of books and a chandelier" by Anastasia Meraki, https://unsplash.com/photos/HsHybQQHgWo;
  - the Observatory: a wooden observatory dome at night by Vasily Ledovsky, https://unsplash.com/photos/r10ijK1CBpc (mirrored; soft stars added to the sky);
  - the Night Garden: trees hung with lanterns and lights by Maram Alkrdy, https://unsplash.com/photos/3JzuzJ-5Myo (one distant person painted out).
- **Licence:** the Unsplash License (https://unsplash.com/license): free to use, including commercially, without permission or credit. None of the three is an Unsplash+ photo. The credit above is a courtesy.
- **Approved:** by the owner on 25 December 2026.
