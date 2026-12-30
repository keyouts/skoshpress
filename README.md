# Skosh Press

**Version 0.9.30 · Developed by KeyOuts · GPL-3.0-only**

Skosh Press is a free, open-source desktop publishing application for independent publishers, writers, designers, and small presses. Create books, zines, pamphlets, family histories, and other publications in a single workspace, from manuscript editing and page composition to typeface design, proofing, and print preparation.

Skosh Press works locally. No account, subscription, or internet connection is required to create, edit, or export a publication.

![Skosh Press dashboard](SkoshPressDash.png)

## Features

### Page layout and book design

- Custom page sizes, margins, columns, rulers, guides, and precise object positioning.
- Text frames, images, vector shapes, editable tables, layers, and reusable parent pages with running headers, footers, and automatic page numbering.
- Linked manuscripts with text reflow, chapter and section headings, chapter-opening layouts, footnotes, widow and orphan controls, and generated tables of contents.
- Reusable text, paragraph, and character styles, style libraries, publication themes, and custom layout templates.
- Advanced typesetting controls for spacing, alignment, hyphenation, and supported OpenType features.
- Single-page, facing-page, and all-pages views; a Publication Wall for reviewing and rearranging pages; and a distraction-free Focus view.

### Typography Studio

Design and edit typefaces without leaving the publication workspace.

- Draw Bézier outlines using pen and brush tools, edit anchors and curve handles, sculpt contours, and mirror or transform glyphs.
- Import SVG outlines and supported editable font sources, including TrueType fonts and UFO3 archives.
- Reuse linked glyph components, apply batch operations, and adjust glyph metrics, side bearings, kerning pairs and classes.
- Create font families with multiple faces, ligatures and stylistic alternates, and compatible variable-weight masters.
- Review font integrity, proof words and type specimens, and apply designed fonts directly to publication text.
- Save editable font designs in a local library or project; export individual TrueType fonts, complete font families, variable TrueType fonts, editable Skosh font sources, or UFO3 Regular-master archives.

### Artwork and display type

- Place and crop images, compose collages, create masks, and wrap text around artwork.
- Set display text on a curve or use image-filled lettering.
- Prepare monochrome artwork with grayscale, threshold, dot-halftone, and negative treatments in Artwork Lab.
- Simulate two- to four-ink overprinting and export individual monochrome plate PNGs with Risograph Studio.

### Print Studio and Zine Studio

- Prepare standard page PDFs, saddle-stitch booklets, eight-page one-sheet mini-zines, and four-panel accordion and gatefold publications.
- Configure sheet dimensions, printable margins, duplex orientation, binding, signatures, bleed, gutters, trim and fold marks, and paper stock.
- Account for booklet creep using paper caliper; preview sheet sides before exporting a production PDF or individual proof.
- Calculate sheet and print-run requirements and record actual job costs. Save reusable local printer profiles.
- Review publications with page-turning proofs, grayscale previews, and print-production checks.

### Genealogy Studio

Turn local genealogical research into editable publications.

- Import GEDCOM files or local Ancestry export ZIP archives without connecting to an online account.
- Generate individual and family-group registers, timelines, place gazetteers, and source inventories.
- Include source citations, footnotes, research notes, and optional surname, individual, and place indexes with record identifiers.
- Explore ancestor and descendant charts, life timelines, and research-integrity findings; append editable chart and photograph pages.
- Export structured research records as CSV, or generate larger collections as separate editable Skosh Press volumes.
- Filter potentially living people before publishing. The filter is heuristic; always review source notes, photographs, and generated records for private information.

### Editorial workflow and accessibility

- Find and replace, local spellchecking, personal dictionaries, undo and redo, and revision comparison against an older project.
- Document checks for layout, print resolution, image descriptions, readability, publication details, and digital accessibility.
- Project Workspace for command search, pages and objects, reusable assets, and publication packaging.
- Keyboard navigation, screen-reader labels and status announcements, configurable quick tools, high-contrast controls, adjustable interface settings, and reduced-motion options.
- Local crash-recovery snapshots for unsaved work.

## Supported file formats

| Purpose | Formats |
| --- | --- |
| Editable publications | `.skoshpress`, compact `.skoshcompact` |
| Manuscript import | DOCX, TXT, Markdown (`.md`) |
| Image import | PNG, JPEG, WebP, GIF |
| Font import for layout | TTF, OTF, WOFF, WOFF2 |
| Editable typeface import | Supported TTF, `.skoshfont`, UFO3 ZIP; SVG outlines for individual glyphs |
| Family history import | GEDCOM (`.ged`), Ancestry / GEDCOM ZIP |
| Print and page-layout export | PDF, booklet and production PDF, standalone paginated HTML |
| Editable manuscript and e-book export | DOCX, RTF, TXT, reflowable EPUB |
| Layout interchange | Experimental Scribus SLA or ZIP with packaged images |
| Editable publication package | ZIP |
| Typeface export | TTF, variable TTF, font-family ZIP, `.skoshfont`, UFO3 ZIP |
| Specialized export | Genealogy CSV, Risograph plate PNG |

Google Docs manuscripts can be downloaded as DOCX and imported into Skosh Press. Keep the native project file for future layout edits; exported files are intended for distribution, printing, or interchange.

## Installation

### Prebuilt release

Run the Windows setup executable if available for your release. On Linux, use the AppImage if provided. The source includes Windows NSIS and Linux AppImage build scripts.

### Running from source

Skosh Press uses Electron and requires **Node.js 22.12.0 or newer** and npm to install its development dependencies.

Extract the release archive, open a terminal in the application directory (the folder containing `package.json`), and run:

```bash
cd SkoshPressv0.9.30
npm ci
npm start
```

The `cd` command assumes you are in the extracted repository root. Dependency installation requires an internet connection; ordinary application use does not.

### Building

To create a Windows installer:

```bash
npm run build:win
```

To create a Linux AppImage:

```bash
npm run build:linux
```

Build artifacts are written to the application directory's `dist/` folder. Use an appropriate build environment for your target platform. Avoid curly braces in project, temporary, and cache directory paths, as the build scripts reject them.

## Getting started

1. Open **New** or choose a built-in layout under **Templates**.
2. In **Inspector → Document**, set the page size, margins, and layout guides.
3. Use **Create → Text frame** or **Import manuscript** to add text, then place images and other objects as needed.
4. Edit object properties, apply styles, and add or arrange pages.
5. Save an editable `.skoshpress` project with **Ctrl+S**.
6. Run **Check document** and review **Publication proof** before exporting.
7. Choose **Output → Export PDF** for individual pages, or open **Print Studio** or **Zine Studio** to prepare imposed sheets and folded publications.

For a more detailed introduction, see the included [user manual](SkoshPress_UserManual.pdf), written for version 0.9.23, and the in-app Basics & Shortcuts guide.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| New / open project | Ctrl+N / Ctrl+O |
| Save / Save As | Ctrl+S / Ctrl+Shift+S |
| Import manuscript | Ctrl+I |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z |
| Find and replace | Ctrl+F |
| Project Workspace | Ctrl+K |
| Check document | Ctrl+Shift+P |
| Focus view | Ctrl+Shift+L |
| Export PDF | Ctrl+Shift+E |
| Settings | Ctrl+, |
| Edit selected text frame | Enter / F2 |
| Move selected object | Arrow keys (hold Shift for larger steps) |
| Delete selected object | Delete / Backspace |
| Deselect or close a dialog | Esc |

## Privacy and security

Publications, imported assets, exports, and genealogy records are processed on your computer. Skosh Press does not require an account or include advertising, analytics, automatic crash reporting, cloud synchronization, or an automatic update service.

Preferences, local libraries, templates, printer profiles, dictionaries, and recovery data are stored locally. The application uses sandboxed Electron renderers, context isolation, restricted navigation, and validated file operations.

See the [Privacy Policy](PRIVACY_POLICY.md) for details.

## Current limitations

Skosh Press remains in active development.

- Standard and production PDFs are not certified PDF/A or PDF/X files. Full professional CMYK and ICC color-management workflows are not provided. Check specifications with your printer and review a physical proof before production.
- Scribus export is experimental and does not support shape or table objects. RTF, DOCX, and EPUB are manuscript-oriented exports rather than exact replicas of page layouts.
- Font import, OpenType features, and variable-font export have format and master-compatibility requirements. Review generated fonts before external use.
- Genealogy imports support common GEDCOM fields, but vendor-specific extensions, media, and privacy-sensitive content may require manual review.
- Spellchecking depends on local dictionaries. Accessibility checks are guidance, not a certification of exported files.
- Keep independent backups of important documents. Recovery snapshots are not a substitute for saving projects and retaining previous versions.

## Development

The application is written in JavaScript, HTML, and CSS, using Electron. The application source is contained in `SkoshPressv0.9.30/`.

| Path | Purpose |
| --- | --- |
| `main.js` | Electron main process, native file handling, exports, and application lifecycle |
| `preload.js` | Restricted renderer-to-main process interface |
| `src/` | Editor interface, stylesheets, and application orchestration |
| `lib/` | Publication, typography, genealogy, printing, and editor modules |
| `assets/` | Icons and bundled dictionary |
| `scripts/` | Build checks, native smoke tests, and benchmarks |
| `test/` | Automated Node.js test suite and fixtures |

Run these commands from the application directory after installing dependencies:

```bash
npm test
npm run test:security
npm run test:native
npm run verify:dependency-boundary
```

The native smoke suite requires a suitable Electron desktop environment. Additional Python UI test scripts are included in the source tree.

## License

Skosh Press is developed and maintained by **KeyOuts** and distributed under the GNU General Public License, version 3 only (GPL-3.0-only). See [LICENSE](LICENSE) for the full license text.
