# mattvirgona.com

Static portfolio site — plain HTML/CSS/JS, no build step.

The background is `scene.js`: Sandcraft-style voxel country (red sand, a creek, spinifex, ghost gums, ranges with a gap) and voxel towers, rendered with Three.js (r0.165, loaded from jsDelivr) and painted over MilkDrop-style with feedback trails. If WebGL or the library can't load, the plain CSS background shows instead. With reduced motion on, it paints one still frame.

## Editing

| What | Where |
|---|---|
| Name and links | `content.js` |
| Colors and fonts | top of `style.css` (`:root`) |
| Layout / sections | `index.html` |
| The glitching cursor | `CURSOR` at the top of `script.js`, and the `#cursor` rules in `style.css` |
| The moving picture (voxel country, towers, painted trails) | `LOOK` at the top of `scene.js` |


`airpinchers/` is a built copy of the Air Pinchers headset toy. Do not edit it here: change it in its own project and run `node tools/build_site.mjs <this folder>/airpinchers wss://party.mattvirgona.com`. `play/` and `party/` are short addresses that lead into it.

To preview locally:

```bash
python3 -m http.server 8000
```

then open http://localhost:8000.

## Hosting (GitHub Pages)

1. Push this folder to a GitHub repo.
2. Repo **Settings → Pages** → deploy from branch `main`, folder `/ (root)`.
3. At your domain registrar, add DNS records:
   - `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` record for `www` → `<your-github-username>.github.io`
4. Back in Pages settings, confirm the custom domain `mattvirgona.com` and tick **Enforce HTTPS** once it's available.

The `CNAME` file in this repo already tells GitHub Pages the domain.
