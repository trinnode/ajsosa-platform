# Design system

## Design intent

AJSOSA should feel like a considered cultural institution with a contemporary digital presence. It should not resemble a generic SaaS dashboard or a crypto product.

## Colour roles

- Aubergine: institutional foundation and deep surfaces.
- Purple: identity, emphasis and selected interactive states.
- Midnight navy: high contrast hover and pressed states.
- Warm ivory: editorial page canvas.
- Lilac: secondary surfaces and subtle depth.
- Muted gold: restrained credential and heritage detail.
- Green: verified and successful states.
- Amber: pending and attention states.
- Red: destructive and failed states.

Colour communicates meaning consistently. Toasts, dialogs, popovers and form feedback must use the same semantic status system.

## Typography

Instrument Serif provides the expressive editorial voice. Manrope is used for interface text and long form reading. DM Mono is reserved for IDs, metadata, labels and timestamps. Typography must retain clear hierarchy and legibility at small sizes.

## Motion

Use Motion for reveal choreography and shared layout transitions. Use GSAP ScrollTrigger only where a timeline needs precise scroll coordination. Use React Three Fiber for a small number of deliberate 3D scenes, not for decorative content that harms mobile performance.

Motion requirements:
- Respect prefers-reduced-motion.
- Avoid scroll hijacking.
- Avoid animating layout heavy properties when transforms or opacity will do.
- Keep interactive controls usable while transitions run.
- Disable or simplify pointer parallax on touch devices.
- Lazy load heavy 3D scenes and below the fold media.
- Provide stable poster or CSS fallbacks.

## Surface and interaction language

Cards use layered borders, subtle depth, tactile hover elevation and restrained perspective. Dialogs use a clear backdrop, focus management and escape handling. Destructive actions require explicit confirmation. Toasts are concise and announced to assistive technology.

## Accessibility

Keyboard navigation, visible focus, semantic landmarks, sufficient contrast, accessible names, form labels, error descriptions and reduced motion are release requirements.
