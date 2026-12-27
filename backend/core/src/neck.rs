//! Bolt-on side profile. Origin at the nut, positive y toward the neck back.
use crate::{fret_position, invalid, Result, API_VERSION};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Point {
    x: f64,
    y: f64,
}
#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Points {
    start: Point,
    control: Point,
    end: Point,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Transition {
    Smooth,
    Straight,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NeckRequest {
    scale: f64,
    joint_fret: u32,
    frets: u32,
    nut: f64,
    overrun: f64,
    board: f64,
    include_board: bool,
    include_nut: bool,
    includes_board: bool,
    t1: f64,
    t10: f64,
    head_length: f64,
    head_angle: f64,
    head_thickness: f64,
    headplate: f64,
    include_headplate: bool,
    transition: Transition,
    points: Option<Points>,
    body_depth: f64,
    heel_foot: f64,
    heel_cap: f64,
    include_heel_cap: bool,
    auto_radius: bool,
    radius: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Neck {
    api_version: &'static str,
    units: &'static str,
    fret_positions: Vec<f64>,
    joint: f64,
    last: f64,
    board_end: f64,
    plane: f64,
    x1: f64,
    x10: f64,
    d0: f64,
    d1: f64,
    d10: f64,
    dj: f64,
    heel_bottom: f64,
    radius: f64,
    heel_arc_end_x: f64,
    arc_start_x: f64,
    arc_start_y: f64,
    arc_end_y: f64,
    break_x: f64,
    top_tip_x: f64,
    top_tip_y: f64,
    bottom_tip_x: f64,
    bottom_tip_y: f64,
    bottom_break_x: f64,
    bottom_break_y: f64,
    transition_start_x: f64,
    transition_start_y: f64,
    transition_end_x: f64,
    transition_end_y: f64,
    points: Points,
    veneer: [Point; 4],
    min_x: f64,
    max_x: f64,
    min_y: f64,
    max_y: f64,
}

pub fn neck(p: NeckRequest) -> Result<Neck> {
    if !matches!(p.joint_fret, 12 | 14) || !(p.joint_fret..=36).contains(&p.frets) {
        return Err(invalid(
            "Select a 12- or 14-fret joint and enough frets to reach it (maximum 36).",
        ));
    }
    if !(0.0..=30.0).contains(&p.head_angle) {
        return Err(invalid("Headstock angle must be 0–30 degrees."));
    }
    if [
        p.scale,
        p.nut,
        p.overrun,
        p.board,
        p.t1,
        p.t10,
        p.head_length,
        p.head_thickness,
        p.headplate,
        p.body_depth,
        p.heel_foot,
        p.heel_cap,
        p.radius,
    ]
    .iter()
    .any(|&v| !v.is_finite() || v <= 0.0 || v > 10000.0)
    {
        return Err(invalid("Dimensions must be positive and at most 10000 mm."));
    }
    let offset = if p.includes_board { p.board } else { 0.0 };
    let heel_bottom = p.body_depth - if p.include_heel_cap { p.heel_cap } else { 0.0 };
    if p.t1 <= offset || p.t10 <= offset {
        return Err(invalid(
            "Finished thickness must exceed the included fretboard thickness.",
        ));
    }
    if heel_bottom <= p.t10 {
        return Err(invalid(
            "Increase body depth or reduce the heel cap or neck thickness.",
        ));
    }
    let fret_positions: Vec<_> = (1..=p.frets).map(|i| fret_position(p.scale, i)).collect();
    let joint = fret_positions[p.joint_fret as usize - 1];
    let last = fret_positions[p.frets as usize - 1];
    let board_end = last + p.overrun;
    let plane = joint + p.nut;
    let (x1, x10) = (fret_positions[0], fret_positions[9]);
    let depth = |x: f64| {
        let finished = if x <= x10 {
            p.t1 + (p.t10 - p.t1) * (x - x1) / (x10 - x1)
        } else {
            p.t10
        };
        finished - offset
    };
    let (d0, d1, d10, dj) = (
        depth(0.0).max(1.0),
        depth(x1).max(1.0),
        depth(x10),
        depth(joint),
    );
    let available = heel_bottom - dj;
    let radius = if p.auto_radius { available } else { p.radius };
    if radius > available + 0.01 {
        return Err(invalid(format!(
            "Heel radius cannot exceed {available:.2} mm."
        )));
    }
    let heel_arc_end_x = joint - p.heel_foot;
    let arc_start_x = heel_arc_end_x - radius;
    if arc_start_x < 0.0 {
        return Err(invalid("Heel radius and heel foot extend past the nut."));
    }
    let arc_start_y = depth(arc_start_x);
    let arc_end_y = arc_start_y + radius;
    if arc_end_y > heel_bottom + 0.05 {
        return Err(invalid("Heel curve extends below the heel bottom."));
    }
    let (sin, cos) = p.head_angle.to_radians().sin_cos();
    let break_x = -p.nut;
    let top_tip_x = break_x - p.head_length * cos;
    let top_tip_y = p.head_length * sin;
    let bottom_tip_x = top_tip_x + sin * p.head_thickness;
    let bottom_tip_y = top_tip_y + cos * p.head_thickness;
    let bottom_break_x = break_x + sin * p.head_thickness;
    let bottom_break_y = cos * p.head_thickness;
    let veneer = [
        Point {
            x: break_x - sin * p.headplate,
            y: -cos * p.headplate,
        },
        Point {
            x: top_tip_x - sin * p.headplate,
            y: top_tip_y - cos * p.headplate,
        },
        Point {
            x: top_tip_x,
            y: top_tip_y,
        },
        Point { x: break_x, y: 0.0 },
    ];
    let straight = p.transition == Transition::Straight;
    let (blend, limit) = if straight {
        ((p.head_length * 0.75).min(44.45), 8.1788)
    } else {
        ((p.head_length * 0.4).min(6.35), 19.05)
    };
    let transition_start_x = bottom_break_x - blend * cos;
    let transition_start_y = bottom_break_y + blend * sin;
    let transition_end_x = (x1 * 0.8).min(limit);
    let transition_end_y = depth(transition_end_x);
    let defaults = Points {
        start: Point {
            x: transition_start_x,
            y: transition_start_y,
        },
        control: Point {
            x: (transition_start_x + transition_end_x) / 2.0,
            y: transition_start_y.min(transition_end_y) - 5.0,
        },
        end: Point {
            x: transition_end_x,
            y: transition_end_y,
        },
    };
    let points = if straight {
        defaults
    } else {
        p.points.unwrap_or(defaults)
    };
    let mut min_x = break_x;
    let mut max_x = board_end.max(joint);
    let mut min_y = if p.include_board || p.include_nut {
        -p.board
    } else {
        0.0
    };
    let mut max_y = p.body_depth;
    for pt in [
        points.start,
        points.control,
        points.end,
        veneer[2],
        Point {
            x: bottom_tip_x,
            y: bottom_tip_y,
        },
    ]
    .into_iter()
    .chain(
        veneer
            .into_iter()
            .take(if p.include_headplate { 2 } else { 0 }),
    ) {
        if !pt.x.is_finite() || !pt.y.is_finite() || pt.x.abs() > 50000.0 || pt.y.abs() > 50000.0 {
            return Err(invalid("Check the transition points."));
        }
        min_x = min_x.min(pt.x);
        max_x = max_x.max(pt.x);
        min_y = min_y.min(pt.y);
        max_y = max_y.max(pt.y);
    }
    Ok(Neck {
        api_version: API_VERSION,
        units: "mm",
        fret_positions,
        joint,
        last,
        board_end,
        plane,
        x1,
        x10,
        d0,
        d1,
        d10,
        dj,
        heel_bottom,
        radius,
        heel_arc_end_x,
        arc_start_x,
        arc_start_y,
        arc_end_y,
        break_x,
        top_tip_x,
        top_tip_y,
        bottom_tip_x,
        bottom_tip_y,
        bottom_break_x,
        bottom_break_y,
        transition_start_x,
        transition_start_y,
        transition_end_x,
        transition_end_y,
        points,
        veneer,
        min_x,
        max_x,
        min_y,
        max_y,
    })
}
