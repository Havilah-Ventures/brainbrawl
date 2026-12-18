# Third-party notices

BrainBrawl includes the following third-party material in its source. npm dependencies carry their own licences in `node_modules` and are not listed here.

## List of Dirty, Naughty, Obscene, and Otherwise Bad Words

- **Used for:** the server's nickname filter (`apps/web/src/server/nickname/ldnoobw-en.ts`). Never sent to browsers.
- **Source:** the English list from <https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words>, by Shutterstock and contributors.
- **Licence:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Changes:** two entries are left out, because names cannot contain their characters: an emoji and "s&m". Our own additions, the words matched only as whole words, and the phrases we ignore are kept separately in `apps/web/src/server/nickname/additions.ts`.
