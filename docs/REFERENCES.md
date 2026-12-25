# Design and engineering references

The project borrows implementation patterns, not another product's identity or page composition.

## Engineering references
- Next.js App Router: https://nextjs.org/docs/app
- Next.js styling: https://nextjs.org/docs/app/getting-started/css
- Motion for React: https://motion.dev/docs/react
- React Three Fiber: https://r3f.docs.pmnd.rs/
- React Bits animated components: https://www.reactbits.dev/
- Tailwind CSS: https://tailwindcss.com/docs

## Visual research
React Bits is a source of individually reviewed motion patterns, text treatments, image transitions and interactive surfaces. Components should be adapted selectively after checking licence and accessibility behaviour. Parallax should support storytelling, keep the page readable and avoid scroll hijacking.

## Selection principles
Prefer source available components that can be audited. Check licence terms before copying source or templates. Avoid importing an entire template when only a small interaction is useful. Measure bundle cost before adopting WebGL or large animation packages. Use original AJSOSA layouts, copy and visual assets.

## Visual direction and pattern research
- Awwwards: https://www.awwwards.com/ — full live sites and interaction craft.
- Godly: https://godly.design/sites/ — curated web, app and interface references.
- Lapa Ninja: https://www.lapa.ninja/ — full landing page captures and responsive section patterns.
- Framer: https://www.framer.com/ — editorial layouts, responsive composition and motion references.
- shadcn/ui: https://ui.shadcn.com/ — accessible dialog and interaction composition.

These sources are used to study hierarchy, pacing, type, transitions and responsive behaviour. AJSOSA uses an original visual system and original layouts rather than reproducing a template.

## Storage and upload references
- Cloudflare R2 S3 compatibility: https://developers.cloudflare.com/r2/get-started/s3/
- Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- Cloudflare R2 browser CORS: https://developers.cloudflare.com/r2/buckets/cors/

Receipt uploads use short lived presigned URLs and a private bucket. The bucket must remain private and its CORS policy must allow only the deployed application origins and the required PUT operation.
