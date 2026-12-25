# Design system

## Design intent
AJSOSA should feel like a considered cultural institution with a contemporary digital presence, not a generic SaaS dashboard or crypto product.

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

Colour communicates meaning consistently. Toasts, dialogs, popovers and form feedback use the same semantic status system.

## Typography
Instrument Serif provides the expressive editorial voice. Manrope is used for interface text and long form reading. DM Mono is reserved for IDs, metadata, labels and timestamps.

## Motion
Use Motion for reveal choreography and shared layout transitions. Use GSAP ScrollTrigger only where a timeline needs precise scroll coordination. Use React Three Fiber for a small number of deliberate 3D scenes, not decorative content that harms mobile performance.

Respect reduced motion, avoid scroll hijacking, animate transforms and opacity, keep controls usable during transitions, simplify pointer parallax on touch devices, lazy load heavy 3D scenes and provide poster fallbacks.

## Accessibility
Keyboard navigation, visible focus, semantic landmarks, sufficient contrast, accessible names, form labels, error descriptions and reduced motion are release requirements.
