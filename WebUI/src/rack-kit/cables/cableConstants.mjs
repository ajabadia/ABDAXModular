/* =====================================================================
   Constantes de fisica y configuracion de cables.
   Todos los colores de senales usan --sig-* del rack-tokens.css.
   No hay colores literales en este fichero.
   ===================================================================== */

export const CABLE_PHYSICS = {
    BASE_SAG: 30,
    SAG_FACTOR: 0.2,
    MAX_SAG: 120,
    STROKE_WIDTH: 3.5,
    PLUG_RADIUS: 4.5,
};

export const CABLE_TENSION = {
    DEFAULT: 0,
    MIN_SAG_RATIO: 0.25,
};

export const CABLE_INTERACTION = {
    MIN_DRAG_DISTANCE: 6,
    GHOST_RADIUS: 60,
    GHOST_OPACITY: 0.15,
    CURVE_SAMPLES: 20,
    HIDDEN_OPACITY: 0,
    NORMALLED_DASH: '6 5',
    SIGNAL_PULSE: false,
};

export const MAX_CABLES_PER_INPUT = 1;

export const getCableSignalColor = (signalType) => {
    if (signalType === 'audio') return 'var(--sig-audio)';
    if (signalType === 'cv') return 'var(--sig-cv)';
    if (signalType === 'gate') return 'var(--sig-gate)';
    if (signalType === 'trig' || signalType === 'trigg' || signalType === 'trigger') return 'var(--sig-trig)';
    return 'var(--sig-cv)';
};
