export type LabModuleId = 'runoff' | 'infiltration' | 'unithydrograph' | 'scs' | 'routing' | 'hydraulics';

export interface StorySceneSpec {
  id: string;
  indexLabel: string;
  railLabel: string;
  kicker: string;
  titleRegular: string;
  titleItalic: string;
  description: string;
  equationPreview: string;
  targetModule: LabModuleId;
  moduleCtaLabel: string;
  defaultImageUrl: string;
  defaultVideoUrl: string;
  accentHex: string;
  constellationStrength: number;
}

const BASE = import.meta.env.BASE_URL;

export const STORY_SCENES: StorySceneSpec[] = [
  {
    id: 'source',
    indexLabel: '01',
    railLabel: 'THE SOURCE',
    kicker: 'CHAPTER I · DIRECT RUNOFF & φ-INDEX',
    titleRegular: 'Where every watershed',
    titleItalic: 'remembers its rain.',
    description:
      'Trace storm hyetographs from cloudburst to stream gauge. Separate baseflow across five analytical models and converge the exact φ-index abstraction rate.',
    equationPreview: 'Σ max(0, Pₘ − φ·Δt) = r_d  |  V_d = Σ Q_d·Δt',
    targetModule: 'runoff',
    moduleCtaLabel: 'Open Direct Runoff Lab',
    defaultImageUrl: `${BASE}assets/aistudio/Water_sphere_hovering_over_river_6d967e61_c8ce6f64.jpg`,
    defaultVideoUrl: `${BASE}assets/aistudio/Camera_moving_toward_water_sphere_a79a738e_1080p_1ef2dd9b.mp4`,
    accentHex: '#1E2A78',
    constellationStrength: 0.05,
  },
  {
    id: 'infiltration',
    indexLabel: '02',
    railLabel: 'INFILTRATION',
    kicker: 'CHAPTER II · SUBSURFACE DYNAMICS',
    titleRegular: 'Beneath sunlit stone,',
    titleItalic: 'earth drinks the storm.',
    description:
      'Compare Horton exponential decay, Green-Ampt wetting-front suction, and Philip sorptivity across alluvial soils to pinpoint exact surface ponding onset.',
    equationPreview: 'F − ψΔθ·ln(1 + F / ψΔθ) = K·t',
    targetModule: 'infiltration',
    moduleCtaLabel: 'Open Infiltration Dynamics',
    defaultImageUrl: `${BASE}assets/aistudio/Rain_gauge_in_botanical_garden_40aa1723_ca864235.jpg`,
    defaultVideoUrl: `${BASE}assets/aistudio/Dolly_across_limestone_garden_te__f1d3a225_1080p_c99b08e4.mp4`,
    accentHex: '#0F766E',
    constellationStrength: 0.05,
  },
  {
    id: 'watershed',
    indexLabel: '03',
    railLabel: 'CONVOLUTION',
    kicker: 'CHAPTER III · SCS-CN & UNIT HYDROGRAPH',
    titleRegular: 'Each pulse of excess',
    titleItalic: 'gathers into flood.',
    description:
      'Weight composite watershed curve numbers across antecedent moisture regimes and convolve multi-pulse storms through synthetic NRCS unit hydrographs.',
    equationPreview: 'Qₙ = Σ (P_e,m / 10) · U_{n−m}',
    targetModule: 'unithydrograph',
    moduleCtaLabel: 'Open Unit Hydrograph Lab',
    defaultImageUrl: `${BASE}assets/aistudio/Alpine_river_valley_landscape_oi__035d03e4_bd951eac.jpg`,
    defaultVideoUrl: `${BASE}assets/aistudio/Crane_rise_over_river_basin_58bc4754_1080p_4d0a9ce2.mp4`,
    accentHex: '#0369A1',
    constellationStrength: 0.06,
  },
  {
    id: 'hydraulics',
    indexLabel: '04',
    railLabel: 'HYDRAULICS',
    kicker: 'CHAPTER IV · ROUTING & OPEN CHANNELS',
    titleRegular: 'Momentum meets stone,',
    titleItalic: 'geometry shapes flow.',
    description:
      'Route flood waves with Muskingum attenuation and solve Manning normal depth, critical energy, Froude regimes, and Belanger hydraulic jumps.',
    equationPreview: 'Q = (1/n)·A·R^(2/3)·√S₀  |  E = y + V² / 2g',
    targetModule: 'hydraulics',
    moduleCtaLabel: 'Open Channel & Routing Lab',
    defaultImageUrl: `${BASE}assets/aistudio/Water_flowing_over_stone_bridge_2629bb09_d6e53660.jpg`,
    defaultVideoUrl: `${BASE}assets/aistudio/Water_flowing_over_weir_arches_9da1e24a_1080p_ea4e3abe.mp4`,
    accentHex: '#1D4ED8',
    constellationStrength: 0.06,
  },
  {
    id: 'constellation',
    indexLabel: '05',
    railLabel: 'CONSTELLATION',
    kicker: 'CHAPTER V · K. N. TOOSI UNIVERSITY OF TECHNOLOGY',
    titleRegular: 'Water engineering,',
    titleItalic: 'charted like the stars.',
    description:
      'Five interconnected scientific workspaces — unified with exportable publication figures, CSV/JSON datasets, and rigorous hydraulic verification.',
    equationPreview: 'KNTU · Est. 1928 · Applied Water Resources Suite',
    targetModule: 'routing',
    moduleCtaLabel: 'Enter Full Engineering Lab',
    defaultImageUrl: `${BASE}assets/aistudio/Celestial_fresco_oil_painting_sky_c9c94d82_55ca93d5.jpg`,
    defaultVideoUrl: `${BASE}assets/aistudio/Tilt_upward_into_twilight_sky_bb1e0a4c_1080p_17593002.mp4`,
    accentHex: '#1E2A78',
    constellationStrength: 1.0,
  },
];
