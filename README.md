<div align="center">

# 🍔 Odd Wheels

**A burger car, a horse, and a guy in running shoes line up for a race.<br>All three can win.**

![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

![A burger car chasing a horse, a runner, an ice cream truck, a motorbike, and a classic car through the desert](docs/desert.jpg)

</div>

Odd Wheels is a 3D racing game that runs in your browser. You start last on a grid of six, and the other five want to keep you there. Every vehicle has the same top speed and the same handling, so the sports car has no advantage over the skateboard. Only your driving counts.

There isn't a single model, texture, or sound file in this repository. The game builds all of them from code.

## Pick your ride

![The garage screen with fifteen vehicles to choose from, showing a bathtub on wheels](docs/garage.jpg)

| | Vehicle | What you should know |
|---|---|---|
| 🍔 | **Burger Car** | Bun, patty, lettuce, and fries in the trunk |
| 🪵 | **Wooden Car** | Home-built from planks and logs, and it creaks |
| 🎩 | **1900 Classic Car** | Brass lamps, a cloth roof, and a driver in a top hat |
| 🏎️ | **Sports Car** | Low, shiny, and very loud. Still no faster than the horse |
| 🍦 | **Ice Cream Truck** | A giant cone on the roof and a sweet tune all the way |
| 🚙 | **Off-Roader** | Ready for the jungle, even if today is only a race |
| 🛺 | **Bajaj** | Three wheels, and only the driver knows when it will turn |
| 🛁 | **Bathtub** | The water is still warm, so try not to brake hard |
| 🍲 | **Meatball Cart** | The soup is hot. The legs are hotter |
| 🛻 | **Monster Truck** | Wheels taller than a runner. Still the same speed |
| 🐴 | **Horse** | One horsepower, literally |
| 🚲 | **Bicycle** | Pedaled at full force, basket included |
| 🏍️ | **Motorbike** | Leans into corners, tucks in on the straights |
| 🛹 | **Skateboard** | Four small wheels and a lot of courage |
| 🏃 | **Runner** | No engine, no wheels, just a pair of shoes |

## Choose your road

![Racing across a wooden suspension bridge high above a forest and a river](docs/canyon.jpg)

**Canyon Hills** (3.5 km) climbs 45 meters on loose gravel, with a rock wall on your left and a long drop on your right. At the top, a suspension bridge sways more with every racer on it. Then it winds back down to the valley. Rails run the whole way, so you can hit them, but you can't fall.

| | |
|:---:|:---:|
| ![Racing between buildings at sunset](docs/city.jpg) | ![Racing along the sea past palm trees](docs/beach.jpg) |
| **Sunset City**, 2.0 km<br>Narrow streets and right-angle corners | **Tropical Beach**, 2.1 km<br>Sea views and patches of wet sand |
| ![Crossing a wooden bridge in the swamp](docs/swamp.jpg) | ![Racing past snowy peaks and pine trees](docs/mountains.jpg) |
| **Misty Swamp**, 2.5 km<br>Dirt road, slippery mud, tight wooden bridges | **Snowy Mountains**, 5.0 km<br>Hairpin after hairpin, with ice on the road |

**Red Desert** (3.1 km, pictured at the top) is the fastest of them all, with long straights and wide corners that tempt you not to brake. There is also a **Practice Circuit** for warming up.

## Play it

You need [Node.js](https://nodejs.org) 22.12 or newer, a keyboard, and a mouse. Download or clone this repository, open a terminal in its folder, and run:

```bash
npm install
npm run dev
```

Then open the address shown in the terminal, usually `http://localhost:5173`.

> [!TIP]
> The game starts in Indonesian. To switch, open **Setting** and choose **English** under *Bahasa / Language*.

| Key | Action |
|:---:|---|
| <kbd>W</kbd> | Accelerate |
| <kbd>S</kbd> | Brake, then reverse |
| <kbd>A</kbd> <kbd>D</kbd> | Steer |
| Mouse | Turn the camera |
| <kbd>R</kbd> | Back to the road |
| <kbd>Esc</kbd> | Pause |

The small map in the top right shows the whole track. You are the yellow arrow, and each dot has the same color as its driver in the standings list.

**To overtake, use the slipstream.** Tuck in right behind an opponent and the blue bar above your speed fills up. You can now reach about 172 km/h instead of 156. Pull out to the side before it fades, and go past.

You can also change the bot difficulty, graphics quality, sound volume, and mouse sensitivity, or turn off the camera shake. Your best time on each map is saved in your browser.

## Under the hood

- **Bots play by your rules.** They use the same physics and top speed as you. They catch your slipstream too. Difficulty only changes how bravely they corner and how often they misjudge one.
- **They find their own racing line.** The game treats the line like a flexible strip laid between the road edges and lets it straighten itself, steering around mud and ice on the way. Bots then brake for the corners ahead.
- **Every sound is calculated.** Engines, hooves, footsteps, and waves start as formulas, not recordings. They change with your speed and the surface under you.
- **Driving feels the same on any screen.** Physics always runs at 60 steps per second, whether your monitor is 60 Hz or 144 Hz.
- **It adapts to your computer.** On the Auto setting, the game lowers its resolution when the graphics card struggles, aiming to stay near 60 FPS.

### Project structure

```text
src/
├── audio/     Engine sounds, footsteps, and nature
├── core/      Game loop, camera, input, sky, and textures
├── effects/   Dust, spray, and weather particles
├── i18n/      Indonesian and English text
├── race/      Race rules, bots, and the racing line
├── track/     Maps, roads, terrain, and scenery
├── ui/        Menus, race display, and records
└── vehicle/   Physics and the fifteen vehicle models
tests/         Automated tests
```

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game for development |
| `npm test` | Runs the automated tests, including full simulated races |
| `npm run build` | Checks the types and builds the game into `dist/` |
| `npm run preview` | Serves the finished build on your computer |

Code comments are written in Indonesian.
