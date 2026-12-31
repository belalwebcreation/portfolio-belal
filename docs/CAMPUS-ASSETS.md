# Campus assets — sources & licences

All downloaded assets are **CC0** (public domain dedication) from
[Poly Haven](https://polyhaven.com). No attribution required;
recorded here for provenance. Downloaded 2027-01-01, 1K JPG maps
converted to WebP (quality 72–80) to keep total assets < 5 MB.

| Local file | Source asset | Source URL |
|---|---|---|
| `public/textures/concrete/{albedo,normal,roughness}.webp` | Concrete Wall 008 | https://polyhaven.com/a/concrete_wall_008 |
| `public/textures/asphalt/{albedo,normal,roughness}.webp` | Asphalt 02 | https://polyhaven.com/a/asphalt_02 |
| `public/textures/pavers/{albedo,normal,roughness}.webp` | Stone Tiles 02 | https://polyhaven.com/a/stone_tiles_02 |
| `public/env/dusk.hdr` | Venice Sunset (1K HDR) | https://polyhaven.com/a/venice_sunset |

Direct files: `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<asset>/<asset>_{diff,nor_gl,rough}_1k.jpg`
and `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr`.
Licence: https://polyhaven.com/license (CC0).

Total size: textures ~1.21 MB + HDR ~1.44 MB = ~2.65 MB.
If a texture file is missing at runtime, `campusMaterials.js`
swaps in a procedural canvas texture instead of rendering black.
