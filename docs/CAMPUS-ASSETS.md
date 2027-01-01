# Environment asset — source & licence

The one downloaded asset still in use is **CC0** (public domain
dedication) from [Poly Haven](https://polyhaven.com). No attribution
required; recorded here for provenance. Downloaded 2027-01-01.

| Local file | Source asset | Source URL |
|---|---|---|
| `public/env/dusk.hdr` | Venice Sunset (1K HDR) | https://polyhaven.com/a/venice_sunset |

Direct file:
`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr`.
Licence: https://polyhaven.com/license (CC0).

Size: HDR ~1.44 MB. It is loaded only in dark mode above Low quality
(`StudioEnvironment` in `src/game/World3D.jsx`); Low quality uses a
locally baked Lightformer cubemap instead, so keep this file.

The former corporate-campus scene (`src/game/campus/`) and its PBR
textures (`public/textures/{concrete,asphalt,pavers}/`, ~1.21 MB) were
removed as dead code when the sci-fi showroom replaced the campus;
nothing imported them. They remain recoverable from git history
(`backup/pre-showroom` and earlier) if the campus is ever revived.
