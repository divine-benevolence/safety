# Safety

**What people built to feel safe, from a bronze sword to a Space Station. Each machine is shown at the height it can reach.**

### 👉 [Open the site](https://divine-benevolence.github.io/safety/)

![An F-22 above the clouds, with its story beside it](assets/img/readme-fighter.jpg)

You scroll, and one machine after another comes past in 3D: 74 of them, from the first fighter of 1915 to the submarines of today. The sky is computed for the height each one can reach, so it is blue around a Fokker and nearly black around an SR-71. The clouds below it, the Earth and the valley in the Himalaya are real: they were photographed by satellites. Submarines lie at their test depth.

| Height | What is there |
|---|---|
| 408,000 m | The Space Station, the treaties, and the question whether any of this kept the peace |
| 15,200 m | Stealth bombers |
| 12,000 m | Fighter jets, one or two for every decade |
| 11,000 m | Airliners |
| 3,000 m | Helicopters |
| 1 m | Swords |
| 0 m | Bullets, cut open |
| −240 m | Submarines |

**Every machine has three screens:** its story, its numbers next to a person for scale, and who has it today.

**Four ways to look:** fly past them, see them as a family tree, put them side by side at one scale, or choose a country and see what it has. The order can be changed: evolution first, best first, oldest, newest, fastest, longest range, heaviest load or largest.

![A Chinook over the Parvati valley, seen through the window](assets/img/readme-helicopter.jpg)

## See in 3D

Press **See in 3D** and allow the camera. The page is pressed flat into a print, and then it opens into a window: the world behind the glass is drawn from where your eyes are, so it moves the way things behind a real window do.

| You do | It does |
|---|---|
| Move your head, lean in | You look around the machine, and past the frame |
| Pinch the air and move or twist your hand | The machine turns with it |
| Pinch with both hands and pull them apart | It comes closer |
| Swipe up or down with an open hand | The page scrolls by one screen, and at the end to the next height |
| Swipe across | The next machine, or the one before |

Mouse, touch and keys keep working. With Ctrl and the wheel you bring a machine closer. Without a camera, the mouse is your head.

**The picture of the camera never leaves your device.** A small model in the page finds your eyes and hands and throws each picture away. About 25 MB are loaded, and only when you press the button.

## Run it

```bash
git clone --depth 1 https://github.com/divine-benevolence/safety
cd safety
python3 -m http.server 8125
```

Then open [localhost:8125](http://localhost:8125). There is no build step. After a change in `assets/js` or `assets/css`, run `node tools/stamp.mjs`, so that no browser mixes old files with new ones.

## Where things are

| File | What |
|---|---|
| [`assets/js/data.js`](assets/js/data.js) | Every machine: text, numbers, owners. **Correct a fact here.** |
| [`assets/js/app.js`](assets/js/app.js) | The page, the scrolling and the camera |
| [`assets/js/world.js`](assets/js/world.js) | The places: orbit, night, day, evening, valley, table and sea, and the camera behind the glass |
| [`assets/js/sky.js`](assets/js/sky.js) | The atmosphere, and the relief of the photographed clouds |
| [`assets/js/post.js`](assets/js/post.js) | The lens, the print, and the frame of the window |
| [`assets/js/window.js`](assets/js/window.js) | *See in 3D*: the camera, the change from print to window, what to do next |
| [`assets/js/hands.js`](assets/js/hands.js) | From points on a face and a hand to what you mean by it |
| [`assets/js/track.js`](assets/js/track.js) | The worker that finds those points |
| [`assets/js/hangar.js`](assets/js/hangar.js) | Loads the models and gives them their paint |
| [`assets/js/cartridges.js`](assets/js/cartridges.js) | Turns the cartridges from their published sizes |
| [`tools/`](tools) | Prepares models and [satellite pictures](tools/skies.py), draws the plan views, tests the site |

## Add a machine

1. Find a model with a licence that allows it, and put it in `work/glb/NAME.glb`.
2. Add `NAME` to [`tools/machines.json`](tools/machines.json) with its true length and where the nose points.
3. Run `npm install` and `npm run serve`. In a second terminal run `node tools/prep.js view check NAME`, look at `work/check.png`, and adjust until the landing gear is red and the rotors are blue.
4. Run `node tools/prep.js bake x NAME`, `node tools/pack.mjs NAME` and `node tools/plans.js NAME`.
5. Describe it in `data.js`, credit its author in `credits.js`, and run `npm test`.

## What could come next

Ships and aircraft carriers, tanks, castles and shields, air defence and radar, satellites, and the machines that only rescue.

## Credits

The code is under the [MIT licence](LICENSE). The models, maps, flags, the typeface and MediaPipe belong to their authors and keep their own licences, mostly CC BY 4.0. All of them are named under each machine and on the [sources page](https://divine-benevolence.github.io/safety/#sources). `f35-s.glb` is under CC BY-SA 4.0.
