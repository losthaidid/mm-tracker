# LingoTweaker 0.2.8

English Coach loads LingoTweaker in a browser worker using the separate
WebAssembly library in `0.2.8/`. LingoTweaker is an independent port of
LanguageTool’s open-source engine and rule data. The library is licensed under
LGPL-2.1-or-later. The English dictionaries and rules carry their upstream
licences.

- [Corresponding release source](https://github.com/fiduswriter/LingoTweaker/tree/819dc354224c9087ff486708adfd413ecb45f466)
- [Library build and release instructions](https://github.com/fiduswriter/LingoTweaker/blob/v0.2.8/scripts/release/README.md)
- [Data sources, attribution and licences](https://github.com/fiduswriter/LingoTweaker/blob/v0.2.8/THIRD_PARTY_NOTICES.md)
- [LanguageTool’s source and license](https://github.com/languagetool-org/languagetool)

The glue module is the unmodified browser build from
`lingotweaker-wasm@0.2.8`. The matching `lt_wasm_bg.wasm` from that package
is stored as gzip to reduce the initial download on GitHub Pages.

`en-GB.pack.gz` uses the `LTPK1` format described in the release source.
The pack retains the English rules, core data and GB and US dictionaries from
`lingotweaker-data-en@0.2.8`. It omits `en/models/` and the AU, CA, NZ and ZA
Hunspell variants. The same pack can be rebuilt from that release’s `data/`
using `pack_data data en en-GB.pack --exclude en/models en/hunspell/en_AU en/hunspell/en_CA en/hunspell/en_NZ en/hunspell/en_ZA`.
