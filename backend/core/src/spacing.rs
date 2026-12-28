//! Equal-temperament spacing, with no fretboard width or neck constraints.
use crate::{fret_position, invalid, Result, API_VERSION};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SpacingRequest {
    pub scale_length: f64,
    pub fret_count: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub fret: u32,
    pub from_nut: f64,
    pub from_previous: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Spacing {
    pub api_version: &'static str,
    pub units: &'static str,
    pub fret12: f64,
    pub rows: Vec<Row>,
}

pub fn spacing(p: SpacingRequest) -> Result<Spacing> {
    if !p.scale_length.is_finite() || p.scale_length < 0.01 || !(1..=36).contains(&p.fret_count) {
        return Err(invalid("Use a scale of at least 0.01 mm and 1–36 frets."));
    }
    let mut previous = 0.0;
    let rows = (1..=p.fret_count)
        .map(|fret| {
            let from_nut = fret_position(p.scale_length, fret);
            let from_previous = from_nut - previous;
            previous = from_nut;
            Row {
                fret,
                from_nut,
                from_previous,
            }
        })
        .collect();
    Ok(Spacing {
        api_version: API_VERSION,
        units: "mm",
        fret12: fret_position(p.scale_length, 12),
        rows,
    })
}
