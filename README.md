# Safety

**What people built to feel safe, from a bronze sword to a Space Station. Each machine is shown at the height it can reach.**

### 👉 [Open the site](https://divine-benevolence.github.io/safety/)

![An F-22 above the clouds, with its story beside it](assets/img/readme-fighter.jpg)

You scroll, and one machine after another comes past in 3D: 74 of them, from the first fighter of 1915 to the submarines of today. The sky is computed for the height each one can reach, so it is blue around a Fokker and nearly black around an SR-71. Submarines lie at their test depth. The helicopters fly through a real valley in the Himalaya.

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

![A Chinook over the Parvati valley, with its numbers](assets/img/readme-helicopter.jpg)

## Run it

```bash
git clone --depth 1 https://github.com/divine-benevolence/safety
cd safety
python3 -m http.server 8125
```

Then open [localhost:8125](http://localhost:8125). There is no build step.

## Where things are

| File | What |
|---|---|
| [`assets/js/data.js`](assets/js/data.js) | Every machine: text, numbers, owners. **Correct a fact here.** |
| [`assets/js/app.js`](assets/js/app.js) | The page, the scrolling and the camera |
| [`assets/js/world.js`](assets/js/world.js) | The places: orbit, night, day, evening, valley, workbench and sea |
| [`assets/js/sky.js`](assets/js/sky.js) | The atmosphere and the clouds |
| [`assets/js/hangar.js`](assets/js/hangar.js) | Loads the models and gives them their paint |
| [`assets/js/cartridges.js`](assets/js/cartridges.js) | Turns the cartridges from their published sizes |
| [`tools/`](tools) | Prepares models, draws the plan views, tests the site |

## Add a machine

1. Find a model with a licence that allows it, and put it in `work/glb/NAME.glb`.
2. Add `NAME` to [`tools/machines.json`](tools/machines.json) with its true length and where the nose points.
3. Run `npm install` and `npm run serve`. In a second terminal run `node tools/prep.js view check NAME`, look at `work/check.png`, and adjust until the landing gear is red and the rotors are blue.
4. Run `node tools/prep.js bake x NAME`, `node tools/pack.mjs NAME` and `node tools/plans.js NAME`.
5. Describe it in `data.js`, credit its author in `credits.js`, and run `npm test`.

## What could come next

Ships and aircraft carriers, tanks, castles and shields, air defence and radar, satellites, and the machines that only rescue.

## Credits

The code is under the [MIT licence](LICENSE). The models, maps, flags and the typeface belong to their authors and keep their own licences, mostly CC BY 4.0. All of them are named under each machine and on the [sources page](https://divine-benevolence.github.io/safety/#sources). `f35-s.glb` is under CC BY-SA 4.0.
