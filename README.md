# Aniimax — Aniimo Homeland Optimizer

Hello! This is my extended version of [Aniimax](https://github.com/ae-bii/aniimax).

I started with the original project and community versions, used a lot of their existing code, and kept changing things based on what I needed in my own Homeland. **This isn't something I built from scratch.** Most of the foundation belongs to the original author and other contributors; my work is mainly extending, combining, correcting, and organizing it.

Aniimax is a browser-based production optimizer and Homeland layout planner for **Aniimo**. You can configure your facilities and Aniimo, compare production plans, check recipes, and plan around RV upgrades or seasonal events.

**[Open the web app](https://ikiram27.github.io/aniimax/)** · **[Source code](https://github.com/Ikiram27/aniimax)** · **[Original Aniimax](https://github.com/ae-bii/aniimax)**

## What I've worked on

### Homeland and production planning

- Updated facility configuration and progression through **RV22**.
- Homeland layout planning, placement restrictions, and environmental coverage with **Sunlamps, Heat Furnaces, and Cooling Units**.
- Regular production optimization for Home Coins, RV level-up requirements, and other priorities.
- Aniimo ability, personality, and worker recommendations, with support for personal Aniimo setups.
- Advanced **Planting and Crafting** commitments when you want to reserve plots or production for specific items.
- Saved setups, shareable configurations, and smaller usability improvements.

The regular optimizer remains available without electricity. Its solver may prove a result optimal *for the model and constraints used*; that does not guarantee every in-game mechanic or piece of data is perfect.

### Facility Recipes and game data

This is probably the part I've spent the most time cleaning up recently.

- **262 modeled recipes**, organized by facility and recipe level, with normal and upgraded variants grouped together.
- Cleaner tables, spacing, ingredient displays, Aniimo requirements, and environmental indicators.
- Seasonal and **Special** badges below recipe names, without extra verification labels.
- **71 distinct Food Energy values**, covering **75 recipes**, imported where items could be matched from [Shinumino's game-data export](https://github.com/Shinumino/aniimo-homeland-planner) (build **3846247**). Unknown values remain unknown.
- **206 electrical batch-time entries** compared with the same exported game-data reference.
- Three entries are still marked **unverified** in the community reference: **Star, Scales, and Quick Scales**. This does *not* mean every other recipe has been individually confirmed in the live game.

The recipe tables have been checked locally on desktop and mobile. Some source values and actual in-game requirements may still differ, so I'm leaving uncertain data open for correction instead of guessing.

### Seasonal events

- **Magical Wonder Night** recipes and event planning.
- **Harvest Moon Festival** historical recipes and reference data.
- Event-specific production goals, seed budgets, and related planning options.

Ended events are retained for reference; their availability for live optimization depends on the event settings.

## Electricity / E-mode — experimental

I also worked on the Crackle electricity system:

- Crackle Generators, Lightning Aniimo assignments, and generator output.
- Power Poles, electrical coverage, connected grids, and facility power consumption.
- Electrical production comparisons with regular Aniimo work.
- Automatic placement and limited relocation attempts, including options to improve an existing plan or search with electricity allowed.

**This is still in progress.** The automatic electricity planner uses heuristic search. It can miss better configurations and **does not guarantee the globally best electrical layout**. Some electrical mechanics and edge cases also need more direct in-game testing.

### A small note from my own Homeland

One reason I use electricity is to free up Aniimo rather than just make a recipe faster. Putting Mines and Wells into E-mode can release Earth and Water Aniimo for other work, including **Wishstar generation**. In my setup, freeing around **10 Aniimo** can be more useful than a small production-speed increase.

That's a personal gameplay observation, not a universal profitability rule. It depends on your levels, personalities, generator staffing, power coverage, and available facilities. The automatic optimizer doesn't fully account for the value of freed Aniimo yet.

## Still missing or being checked

- Better automatic electricity search, particularly with many facilities at higher RV levels.
- Exact connection boundaries, idle power behavior, and some higher-level generator mechanics.
- A few conflicting recipe workloads, required Aniimo ability levels, and unlock requirements from community sources.
- Multiple Storage Unit routing, output-storage limits, and collection timing.
- Additional in-game checks for high-RV layouts, recipe data, and special cases.

If you find a wrong value or an electrical behavior that doesn't match the game, feel free to open an [issue](https://github.com/Ikiram27/aniimax/issues) with the recipe or facility and, ideally, an in-game example.

## Running it locally

The site runs entirely in the browser once its WebAssembly module is built. You'll need Rust, a recent Python 3 installation for the local server, and [`wasm-pack`](https://rustwasm.github.io/wasm-pack/installer/).

```bash
git clone https://github.com/Ikiram27/aniimax.git
cd aniimax
cargo install wasm-pack
wasm-pack build --target web --out-dir web/pkg
cd web
python -m http.server 8080
```

Then open **http://localhost:8080**. On Windows, the included `Start Aniimax.bat` can launch the locally built app.

For focused development checks, this project includes JavaScript tests in `tests/*.mjs` and Rust tests under `src/` and `tests/`:

```bash
node --test
cargo test --release --locked
```

The Rust suite can take longer because some optimizer tests are computationally expensive. The web version is built and deployed through [GitHub Actions](.github/workflows/deploy.yml); `web/pkg/` is generated during deployment rather than committed.

The Rust CLI/library is still included, but some advanced Homeland features are available only in the web application.

## Credits

This version builds on existing work, particularly:

- [ae-bii/aniimax](https://github.com/ae-bii/aniimax) — original project and optimizer.
- [grvl/aniimax](https://github.com/grvl/aniimax) — community recipe and interface work used as a reference/foundation.
- [AtheroX1311/aniimax](https://github.com/AtheroX1311/aniimax) — community seasonal-event and other improvements.
- [pphechii/update-rv22](https://github.com/pphechii/update-rv22) — RV progression and data work.
- [Shinumino/aniimo-homeland-planner](https://github.com/Shinumino/aniimo-homeland-planner) — exported game-data reference for comparing values and electrical times.

Thanks to the original author and everyone who contributed. I don't claim the original code as mine. The original copyright notice and **MIT license** are preserved in [LICENSE](LICENSE); third-party dependencies retain their own licenses.

## License

MIT — see [LICENSE](LICENSE).
