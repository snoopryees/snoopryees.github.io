# How the room works

The room is WebGL through [Three.js](https://threejs.org), with its own geometry, lighting, movement and sound. There are no model files. Everything is built from code when the page loads, in a little over a second on a desktop PC.

I made it with an AI coding agent, Claude Code. It's my bedroom, my dog and my direction; the agent wrote most of the code.

## One mesh

[`kit.js`](kit.js) makes boxes, turned shapes, sheets, tubes and lumps of clay, and adds them all to a single mesh. The furniture, bedding and attractions come to about 270,000 corners and one draw call. The things that move, the fur and the effects bring a frame to around 50.

Anything solid also registers a simple collider as it is made, so the walls you see and the walls you bump into can't drift apart.

## Light

[`light.js`](light.js) stores light at each corner instead of in textures.

- **Light from all round** is worked out on the graphics card as the room loads. It draws the room's depth from about a hundred points overhead and counts how many of them each corner can see, which is what darkens the space under the desk.
- **The sun** has a shadow map drawn once, because the furniture never moves. The hero has a small one that follows along.
- **The time of night** is the progress bar. It opens at dusk, and [`clock.js`](clock.js) moves the sun, sky and fog together as signs are switched on, until the galaxy lamp comes on with the last of them.

The first screen is a photograph of the live room, taken by [`render/stills.mjs`](render/stills.mjs). The real one takes over from the same camera at the same moment, so the page never waits for 3D and you can't see the swap. The picture behind the contact section is path traced: [`render/`](render/) exports the room from the browser and lights it in Blender.

## Walking

[`walk.js`](walk.js) is arithmetic on a list of turned boxes, posts and one bumpy blanket. It knows nothing about drawing, so [`walk.test.mjs`](walk.test.mjs) can test it without a screen. That includes walking to every sign from the start.

A few details make it feel better to play:

- You can still jump just after leaving a ledge, or press jump just before landing.
- Holding jump goes higher, and holding it in the air opens the cloak.
- The bed is a trampoline, and the steam from the hotpot carries you up.
- The cloak changes to the colours of whichever place you are in.
- The camera looks for walls and furniture between it and you. With no room behind you it tips up to look over your head, and right against a wall the hero steps out of the picture so you don't stare into a hood. It swings round behind you once you stop steering it, sooner without a mouse, and on the coaster.
- The cloak is real cloth. Its rates are per 1/120 s and not per frame, so it hangs the same on a 60 Hz and a 240 Hz screen (`cloth()` in `hero.js`).

## Everything else

- [`piper.js`](piper.js): Piper is clay with 22 thin shells of fur over her, each with more of it missing.
- [`life.js`](life.js): the rollercoaster, fans, steam, vacuum and paper plane, and the marbles on the bed, which play real games of Abalone with the engine from the page.
- [`screens.js`](screens.js): what is on the monitors and handhelds, drawn live.
- [`sound.js`](sound.js): every sound is synthesised, and it is off until you turn it on. It all stops when you leave the room or hide the tab.
- [`input.js`](input.js), [`hud.js`](hud.js): keyboard, touch and gamepad, and the cards. The cards copy their words from the page, so there is one version of the text.
- [`pace.js`](pace.js): on a slow computer the room gives up sharpness before smoothness, and takes it back when it can. A screen that only shows 30 frames a second isn't mistaken for a slow one.
- [`slow.js`](slow.js): a browser that isn't using the graphics card makes the room crawl, and most people have never heard of the setting. This says so before the room opens, and where the switch is in that browser.

## Testing

```
node --test "room/*.test.mjs"
```
