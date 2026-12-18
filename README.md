# Fitz Mockup Generator

A 3D kit designer for the FITZ Shopify store. Customers design their own team uniform on the product page and order it for the whole squad.

## What customers can do

1. **Style**: jersey only, jersey + shorts, or full kit with socks; Men / Women / Kids fit. The 3D preview uses the licensed *Soccer Outfit Kit 01* model (short-sleeve crew neck).
2. **Colours**: 10 patterns (solid, stripes, pinstripe, hoops, halves, sash, chevron, side panels, shoulders, fade), main / pattern / trim / sleeve / shorts colours, optional tonal print.
3. **Logos**: upload team logo, sponsors and other artwork (PNG, JPG, SVG, WEBP) and place them on 11 zones (chest, front sponsor, back, sleeves, shorts), with size and position sliders and an optional white-background remover.
4. **Names**: 5 lettering styles, colours, outline, and where to print (back name, back number, front number, shorts number).
5. **Order**: team roster (name, number, size per player), notes, download a design proof, add everything to the cart.

The 3D preview rotates by drag, zooms by scroll or pinch, and jumps to front / side / back views. The design is saved in the browser so customers don't lose work.

## What the store receives

Each player becomes a cart line on the **Custom Team Kit** product with line item properties:
`Design ID`, `Style`, `Colours`, `Lettering`, `Graphics`, `Size`, `Player name`, `Player number`, `Notes`,
plus file uploads: `Design proof` (front + back render with the spec) and every original artwork file.
A hidden `_design` property holds the full design as JSON.

## Files

| Path | What it is |
| --- | --- |
| `src/fitz-kit-designer.js` | Source of the designer (3D model, texture painter, UI, cart). |
| `theme/assets/fitz-kit-designer.js` | Minified build of the source (`npm run build`). |
| `theme/assets/fitz-kit-designer.css` | Styles. |
| `theme/sections/fitz-kit-designer.liquid` | Theme section with merchant settings (copy, colours, options, minimum order). |
| `theme/templates/product.kit-designer.json` | Product template that shows the designer. |
| `demo/fitz-kit-model.bin` | The 3D kit in the designer's compact format (FKD1). Upload it to Shopify **Settings > Files**; the section loads it with `file_url`. |
| `tools/build_kit.py` | Rebuilds the `.bin` from the model's OBJ: `python3 tools/build_kit.py kit.obj fitz-kit-model.bin`. Splits the UV islands into panels (front, back, sleeves, cuffs, collar, shorts, socks). |
| `demo/index.html` | Local demo page (run `npm run demo`, open http://localhost:8765/demo/). |

Three.js r170 (`three.module.min.js`) is uploaded to the theme's assets.

## Shopify setup

- Theme: **Ride – Kit Designer (preview)** (unpublished copy of the live theme).
- Product: **Custom Team Kit** (`/products/custom-team-kit`), template `kit-designer`, options `Kit` (Jersey / Jersey + Shorts / Full kit), `Fit` (Men / Women / Kids), `Size`. Prices are placeholders.
- The section matches variants by the option names `Kit`, `Fit` and `Size`.

## Develop

```
npm install
npm run build   # src -> theme/assets (minified)
npm run demo    # local preview
```
