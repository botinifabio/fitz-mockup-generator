# Fitz Mockup Generator

A 3D kit designer for the FITZ Shopify store. Customers design their own team uniform on the product page and order it for the whole squad.

## What customers can do

1. **Style**: sport (Soccer now; AFL, rugby league, rugby union, netball, basketball, cricket, volleyball and touch football show as *Coming soon* until their 3D model URL is set in the section), jersey only, jersey + shorts, or full kit with socks; round neck, V-neck or polo collar (the V reshapes the model's neckline, the polo adds a fold-down collar and a button placket); Men / Women / Kids fit. The 3D preview uses the licensed *Soccer Outfit Kit 01* model.
2. **Colours**: 26 jersey patterns, including 10 all-over textures (zig zag, particles, flakes, grid, pixel fade, honeycomb, dashes, triangles, shatter, halftone) that shorts and socks can use too (solid, stripes, pinstripe, twin stripes, hoops, thin hoops, chest band, halves, quarters, checks, sash, diagonal, chevron, side panels, shoulders, fade), main / pattern / trim / sleeve colours and an optional tonal print. The jersey pattern has strength (opacity), size and up/down, left/right controls; shorts and socks designs have a strength slider. Shorts have their own design (plain, side panel, side stripe, twin stripes, leg band, halves) with colour and trim colour; socks too (plain, two bands, wide band, hoops, contrast foot).
3. **Logos**: every design starts with the FITZ logo high on the right chest at a fixed 7 cm (customer picks its colour only). Customers upload team logo, sponsors and other artwork (PNG, JPG, SVG, WEBP) and place them on 11 zones (chest, front sponsor, back, sleeves, shorts), with size and position sliders an optional white-background remover, and an optional one-colour recolour of each logo.
4. **Names**: 24 Google Fonts (listed in `FONTS`, loaded only when used), colours, outline, where to print (back name, back number, front number, shorts number) and a size slider for each.
5. **Order**: team roster (name, number, size per player), notes, download a design proof, add everything to the cart.

The 3D preview rotates by drag, zooms by scroll or pinch, and jumps to front / side / back views. The design is saved in the browser so customers don't lose work.

## T-shirt designer

A second, separate product page for basic printed T-shirts (`/products/custom-printed-t-shirt`, template `tee-designer`). It reuses the shirt from the kit's 3D model.

Four steps (Style, Images, Text, Check order) with the running price always in view.

1. **Style**: men's or women's, then the colour. Each style has its own colours (`Name #hex` per line), size guide, size chart image, note and garment name in the section settings. The women's 3D shirt is the men's mesh reshaped in code (`womensShape`).
   Quantities are on the same step: sizes across the top with a quantity box under each, for the style on screen. Quantities for the other style are listed underneath, and one order can mix both when the shirt colour comes in both. "View size chart" opens the chart image (`theme/assets/fitz-tee-size-chart.jpg`, or one picked in the section settings). Sizes and prices come from the product's variants (options `Fit`, `Size` and `Print`; `Fit` is `Men` or `Women`).
2. **Images**: left chest, right chest, across the chest, across the back, left sleeve, right sleeve. A notice asks for high-resolution files, and each image gets its own warning when it is too small for its print size. Customers drag an image on the shirt to move it (arrow keys on "Reset position" do the same) and pinch it or use a slider to resize it; prints stay on their own panel. Each image also has a crop tool, background removal (with strength, and Auto / Clear all / Keep all for gaps inside the design), and colour: original, one colour, or swapping individual colours found in the image.
3. **Text**: up to 8 text blocks in any of those areas, 30 Google Fonts, colour, outline and size, dragged into place like images.
4. **Check order**: the order in plain words with a Change link for each part, notes, a preview download and Send order request.

**Order requests, not payments.** The last step shows an estimate, asks for name, email and phone, and sends a request. The theme submits a standard Shopify contact form (in `sections/fitz-tee-designer.liquid`), so the request arrives at the store's contact email with every design, size, price and artwork link. The store creates the order itself. After sending, Shopify returns the customer to the page, which shows a confirmation with the request number.

**Several designs.** "Save and make another design" keeps the artwork, clears the quantities and adds the design to the request. Saved designs live in the browser (`fitz-tee-designer:request`) until sent, and all count towards the quantity discount.

**Uploads.** A theme can only store customer files through a cart line, so the designer adds one line with the files, keeps the links, and removes the line again (`uploadFiles`). This needs the product to stay on the Online Store channel and in stock.

**Pricing.** The `Print` option has six values: `Front or back`, `Front and back`, and each of those with ` + 1 sleeve` or ` + 2 sleeves`. The designer picks the value that matches the design, so change prices on the variants in Shopify. Any number of front prints counts as one side; a sleeve-only design is charged as `Front or back` plus its sleeves. The quantity discount shown on the page comes from the section settings (`bulk_over`, `bulk_percent`) and is part of the estimate.

**Preview mode.** On a product without a `Print` option the page shows sizes and prices from the section settings and refuses add to cart.

Each design in the request lists the garment, design ID, one plain-language line per print area (size in cm, colours, offsets), and links to a design proof, every original upload, and a transparent print-ready PNG for images the customer edited.

Background removal works on plain backgrounds (`src/artwork.js`), not on busy photos.

## What the store receives (team kit)

Each player becomes a cart line on the **Custom Team Kit** product with line item properties:
`Design ID`, `Style`, `Colours`, `Lettering`, `Graphics`, `Size`, `Player name`, `Player number`, `Notes`,
plus file uploads: `Design proof` (front + back render with the spec) and every original artwork file.
A hidden `_design` property holds the full design as JSON.

## Files

| Path | What it is |
| --- | --- |
| `src/fitz-kit-designer.js` | Source of the designer (3D model, texture painter, UI, cart). |
| `src/kit-entry.js` | Starts the kit designer on the page. |
| `src/fitz-tee-designer.js` | Source of the T-shirt designer. Imports the 3D code from the kit designer. |
| `src/artwork.js` | Background removal and recolouring. |
| `theme/assets/fitz-tee-designer.js`, `.css` | Build and extra styles of the T-shirt designer (it also loads `fitz-kit-designer.css`). |
| `theme/sections/fitz-tee-designer.liquid`, `theme/templates/product.tee-designer.json` | T-shirt designer section and product template. |
| `theme/assets/fitz-kit-designer.js` | Minified build of the source (`npm run build`). |
| `theme/assets/fitz-kit-designer.css` | Styles. |
| `theme/sections/fitz-kit-designer.liquid` | Theme section with merchant settings (copy, colours, options, minimum order). |
| `theme/templates/product.kit-designer.json` | Product template that shows the designer. |
| `theme/assets/fitz-kit-logo.png` | FITZ logo placed on every design (white, recoloured in the browser). |
| `demo/fitz-kit-model.bin` | The 3D kit in the designer's compact format (FKD1). Upload it to Shopify **Settings > Files**; the section loads it with `file_url`. |
| `tools/build_kit.py` | Rebuilds the `.bin` from the model's OBJ: `python3 tools/build_kit.py kit.obj fitz-kit-model.bin`. Splits the UV islands into panels (front, back, sleeves, cuffs, collar, shorts, socks). |
| `demo/index.html` | Local demo page (run `npm run demo`, open http://localhost:8765/demo/). The T-shirt designer is at /demo/tee.html. |

Three.js r170 (`three.module.min.js`) is uploaded to the theme's assets.

## Shopify setup

- Theme: **Ride – Kit Designer (preview)** (unpublished copy of the live theme).
- Product: **Custom Team Kit** (`/products/custom-team-kit`), template `kit-designer`, options `Kit` (Jersey / Jersey + Shorts / Full kit), `Fit` (Men / Women / Kids), `Size`. Prices are placeholders.
- The section matches variants by the option names `Kit`, `Fit` and `Size`.

### Live theme (T-shirt designer only)

The live theme has two extra files: `sections/fitz-tee-designer.liquid` and `templates/product.tee-designer.json`. Both are generated into `dist-live/` by `python3 tools/build_live_section.py`. Scripts, styles and size charts load from Settings > Files. To ship a change, upload the new script or style to Files under a new name, update the name in `tools/build_live_section.py`, then put the generated section on the live theme. The kit designer is not on the live theme.

## Develop

```
npm install
npm run build   # src -> theme/assets (minified)
npm run demo    # local preview
```

## Adding patterns

Patterns live in three lists at the top of `src/fitz-kit-designer.js`: `PATTERNS` (jersey), `SHORTS_PATTERNS` and `SOCK_PATTERNS`.
All-over textures are in `TEXTURES` and are added to all three lists automatically; their picker tiles are drawn with the same code. Each entry has an `id`, a `label`, a `preview()` that returns the CSS background for its picker tile, and a `draw()` that paints it in centimetres on the garment (X across the body, Y up from the ground). Add an entry, run `npm run build` and upload `theme/assets/fitz-kit-designer.js`.

## Adding a sport

Convert the sport's 3D model with `tools/build_kit.py` (its panel rules are written for the soccer kit and need adjusting per model), upload the `.bin` to Settings > Files, and paste its URL into that sport's field in the section settings. The sport then becomes selectable.
