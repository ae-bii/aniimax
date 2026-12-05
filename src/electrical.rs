use crate::models::{FacilityCounts, ProductionItem};
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct ElectricUnit {
    facility: String,
    level: u32,
    number: u32,
    efficiency: f64,
}

pub fn electric_recipes(
    units: &[ElectricUnit], counts: &mut FacilityCounts, items: &[ProductionItem],
    requirements: &crate::models::AniimoRequirements,
) -> Result<Vec<ProductionItem>, String> {
    let mut recipes = Vec::new();
    if units.is_empty() { return Ok(recipes); }
    let seconds = electrical_times();
    let mut remaining = counts.clone();
    let mut identifiers = std::collections::HashSet::new();
    for unit in units {
        if !identifiers.insert((&unit.facility, unit.number)) || unit.number == 0 || unit.level == 0 {
            return Err("Invalid electrical unit identifier or level".into());
        }
        if !items.iter().any(|item| item.facility == unit.facility && seconds.contains_key(item.name.as_str())) {
            return Err(format!("{} has no electrical recipes", unit.facility));
        }
    }
    for (i, unit) in units.iter().enumerate() {
        let mut tiers = remaining.tiers(&unit.facility);
        let tier = tiers.iter_mut().find(|(n, level)| *n > 0 && *level == unit.level)
            .ok_or_else(|| format!("No available {} at level {}", unit.facility, unit.level))?;
        tier.0 -= 1;
        remaining.set_tiers(&unit.facility, tiers);
        if !(0.0..=1.2).contains(&unit.efficiency) { return Err("Invalid grid efficiency".into()); }
        if unit.efficiency == 0.0 { continue; }
        let facility = format!("{} / E{}", unit.facility, unit.number);
        remaining.set(&facility, 1, unit.level);
        for source in items.iter().filter(|item| item.facility == unit.facility && item.facility_level <= unit.level) {
            let mut recipe = source.clone();
            let required = requirements.get(&source.name).map_or(1, |(_, level)| level);
            let base = seconds.get(source.name.as_str()).copied().unwrap_or_else(|| {
                source.workload.map_or(source.production_time, |work|
                    crate::models::Worker::new(required, false).seconds_for_item(source, work, required))
            });
            recipe.production_time = base / unit.efficiency;
            recipe.name = format!("{}__grid{}", source.name, i);
            recipe.facility = facility.clone();
            recipes.push(recipe);
        }
    }
    *counts = remaining;
    Ok(recipes)
}

// Recipe batch seconds at 100% from Shinumino's build 3846247 and the Aniimax E-mode tables.
pub fn electrical_times() -> std::collections::HashMap<&'static str, f64> {
    include_str!("../data/electrical_times.csv").lines().skip(1).map(|row| {
        let (name, seconds) = row.split_once(',').expect("electrical time row");
        (name, seconds.parse().expect("electrical batch seconds"))
    }).collect()
}
