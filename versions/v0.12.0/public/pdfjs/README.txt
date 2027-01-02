PDF.js offline render data for Decklide
=======================================

The PDF renderer (pdfjs-dist 6.5.438, Apache-2.0) is bundled with the
application. This directory contains its local, offline support data:

- cmaps/          Adobe CMap resources (BSD-3-Clause; see
                  licenses/PDFJS-CMAPS-LICENSE.txt)
- standard_fonts/ PDF standard-font data:
                  - Foxit fonts (see licenses/PDFJS-FOXIT-FONTS-LICENSE.txt)
                  - Arimo Regular/Bold/Italic/BoldItalic from the Arimo
                    project, licensed under the SIL Open Font License 1.1
                    (see licenses/ARIMO-OFL-1.1.txt and OFL-Arimo.txt).
                    PDF.js expects these files under the LiberationSans-*.ttf
                    names when rendering non-embedded Helvetica. Decklide ships
                    OFL Arimo (metric-compatible with Arial/Helvetica) in those
                    file slots instead of the GPL-licensed Liberation fonts.

No file here is fetched from the network at runtime; the app serves and
precaches these files locally. The upstream PDF.js notices, including the
optional WebAssembly/image-decoder third-party notices, are in
public/licenses/.
