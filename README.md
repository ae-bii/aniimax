# Aniimax — Aniimo Homeland Optimizer

Hello! This is my extended version of [Aniimax](https://github.com/ae-bii/aniimax).

I started with the original project and community versions, reused a lot of their existing code, and kept improving things based on what I wanted in my own Homeland. This isn't a project I made from scratch.

It's a production optimizer and layout planner for Aniimo Homeland, with additional recipe information, RV progression support, seasonal events and experimental electricity planning.

**Repository:** https://github.com/Ikiram27/aniimax

**Website:** https://ikiram27.github.io/aniimax/

*The GitHub Pages site is still being set up. The link may return 404 until deployment succeeds.*

## What's included

### Homeland and production planning

- Homeland layout planning and facility configuration through RV22.
- Facility placement restrictions and environmental coverage.
- Sunlamp, Heat Furnace and Cooling Unit support.
- Regular production optimization and RV level-up planning.
- Aniimo recommendations and worker configuration.
- Planting and crafting commitments.
- Saved configurations and shareable setups.

### Facility Recipes

I've spent quite a bit of time organizing the recipe reference.

- 262 modeled recipes.
- Recipes grouped by facility and progression level.
- Normal and Quick variants organized consistently.
- Cleaner tables, spacing and Aniimo requirements.
- Environmental requirements and seasonal recipe labels.
- Food Energy values for supported items.
- E-mode reference times for compatible recipes.
- Unverified recipes distinguished without unnecessary labels.

The current version includes 71 distinct Food Energy values covering 75 recipes, compared with Shinumino's game-data export, build 3846247.

### Seasonal events and game data

- Magical Wonder Night.
- Historical Harvest Moon Festival data.
- Seasonal production objectives and budgets.
- Updated facility and recipe data through RV22.

Some data still needs additional in-game verification.

## Electricity / E-mode — experimental

I also implemented electricity modeling and an automatic electrical layout planner.

It includes Crackle Generators, Power Poles, Lightning Aniimo, electrical consumption, connectivity and E-mode production rates.

There are options to improve an existing plan using electricity or search for a plan with electricity allowed.

**This is still in progress.** The automatic electricity planner uses heuristic search, and I am not completely satisfied with its results yet. It can miss better layouts, and some mechanics still need testing.

### A small tip from my Homeland

Personally, one of the biggest reasons I use electricity is to free Aniimo rather than just increase production speed.

For example, powering Mines and Wells can free Earth and Water Aniimo. That can let me assign more Aniimo to Wishstar generation instead of keeping them on those jobs.

In my own setup, being able to free around ten Aniimo is potentially more valuable than making a particular recipe slightly faster.

Of course, it depends on your workers, generator output, power coverage and facility setup. The optimizer doesn't fully account for that tradeoff yet.

## Still working on

- Improving the automatic electricity search.
- Verifying additional power and connectivity mechanics.
- Resolving a few conflicting recipe requirements between community sources.
- Further testing of high-RV layouts.
- Storage Unit routing and collection behavior.
- Additional game-data verification.

## Credits

Most of the foundation comes from the original [ae-bii/aniimax](https://github.com/ae-bii/aniimax).

I've also used or referenced community contributions, including:

- [grvl/aniimax](https://github.com/grvl/aniimax)
- [AtheroX1311/aniimax](https://github.com/AtheroX1311/aniimax)
- [pphechii/update-rv22](https://github.com/pphechii/update-rv22)
- [Shinumino's Homeland Planner](https://github.com/Shinumino/aniimo-homeland-planner) for exported game-data comparison

The original copyright and MIT license are preserved.

Thanks to the original author and other contributors whose work this version builds on.
