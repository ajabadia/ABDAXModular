/**
 * Seleccion curada de candidatos externos (la usa scripts/scan_contrib_and_pd.mjs).
 * Cada entrada lleva id, fichero relativo a su raiz y motivo. Sin puntuacion ni tope: lo que no
 * esta aqui no entra, y lo que entra se justifica. El inventario del .md sale del escaneo.
 * FIRST_PORTS es el primer lote en orden de porte; CURATED lo incluye todo.
 */
export const SOURCE_ROOTS = {
  axoloti: 'C:/Users/ajaba/ksoloti/1.1.0/axoloti-contrib',
  ksoloti: 'C:/Users/ajaba/ksoloti/1.1.0/ksoloti-contrib',
  pd: 'D:/desarrollos/ABDSynths/_RESOURCES/puredata/pure-data-master',
};

/** Primer lote: orden de porte, tema y motivo. Cada fichero se comprueba en scripts/curated_candidates.test.mjs. */
export const FIRST_PORTS = [
  { id: 'braidsA', theme: 'braids', file: 'objects/sss/MI/braidsA.axo', motivo: 'banco Braids: el motor de sintesis macro mas completo de las fuentes' },
  { id: 'physical_model_bar', theme: 'fisico', file: 'objects/hug/physical_model_bar.axo', motivo: 'barra modal fisica; cuerpos resonantes que el catalogo no tiene' },
  { id: 'KarplusStrong2', theme: 'cuerda', file: 'objects/sss/delay/KarplusStrong2.axo', motivo: 'cuerda pulsada Karplus-Strong con dos excitadores' },
  { id: 'string', theme: 'cuerda', file: 'objects/sss/delay/string.axo', motivo: 'cuerda con filtro en el lazo; contrasta con KarplusStrong2' },
  { id: 'turing', theme: 'turing', file: 'objects/gao/seq/turing.axo', motivo: 'registro de desplazamiento Turing: melodia que repite y muta' },
  { id: 'euclid', theme: 'euclid', file: 'objects/sptnk/sequencer/euclid.axo', motivo: 'euclideo canonico con notas y silencios por entrada' },
  { id: 'rndEuclidPatt', theme: 'euclid', file: 'objects/sss/patt/rndEuclidPatt.axo', motivo: 'patrones euclideos con anchura y repeticion aleatorias' },
  { id: 'gateSpreaderExp', theme: 'euclid', file: 'objects/sss/patt/gateSpreaderExp.axo', motivo: 'reparte gates con densidad: variacion ritmica sobre un pulso' },
  { id: 'anaKick', theme: 'percusion', file: 'objects/sss/edrum/anaKick.axo', motivo: 'bombo analogico: la fuente de kick mas directa del contrib' },
  { id: 'BD3', theme: 'percusion', file: 'objects/sss/edrum/BD3.axo', motivo: 'bombo 808 de tres parametros; base del banco de percusion' },
  { id: 'DR0', theme: 'percusion', file: 'objects/sss/edrum/DR0.axo', motivo: 'bombo corto de caja de ritmos' },
  { id: 'CY3', theme: 'percusion', file: 'objects/sss/edrum/CY3.axo', motivo: 'platillo: unico metalico de las fuentes' },
  { id: 'reverb', theme: 'reverb', file: 'objects/sss/fx/reverb.axo', motivo: 'reverb .axo con predelay, damping y mezcla: la base de la cola' },
  { id: 'rev2~', theme: 'reverb', file: 'extra/rev2~.pd', motivo: 'reverb de Pure Data; segunda topologia de cola para comparar' },
  { id: 'multiChorusSt', theme: 'chorus', file: 'objects/sss/fx/multiChorusSt.axo', motivo: 'chorus estereo multicapa; el catalogo no tiene chorus' },
  { id: 'phaser_32_mod', theme: 'phaser', file: 'objects/drj/fx/phaser.axo', motivo: 'phaser de 32 etapas modulado' },
];

/** Resto de la seleccion ya revisada, sin orden de porte asignado. */
const REST = [
  { id: '2Dtablemorph', file: 'objects/sss/2Dtablemorph.axo', motivo: 'morphing de tabla en 2D: variante de wavetable que no esta en el catalogo' },
  { id: '1coreModOSC', file: 'objects/sss/osc/1coreModOSC.axo', motivo: 'oscilador modulado de un nucleo; FM interna minima' },
  { id: '2coreModOsc', file: 'objects/sss/osc/2coreModOsc.axo', motivo: 'dos nucleos modulados: mas profundidad que 1coreModOSC' },
  { id: '2DdualOsc', file: 'objects/sss/osc/2DdualOsc.axo', motivo: 'dos osciladores con morphing 2D y detune' },
  { id: 'guitarDualOsc', file: 'objects/sss/osc/guitarDualOsc.axo', motivo: 'doble oscilador afinado para guitarra; referencia de detune' },
  { id: 'guitarDualOscV', file: 'objects/sss/osc/guitarDualOscV.axo', motivo: 'variante con vibrato del doble de guitarra' },
  { id: 'kickCalc2', file: 'objects/sss/math/kickCalc2.axo', motivo: 'calculadora de kick; envolventes reutilizables por otros bombos' },
  { id: 'kick drum', file: 'objects/sptnk/edrum/kick drum.axo', motivo: 'variante de kick con puertos de control; alternativa a DR0 y BD3' },
  { id: 'multiladder', file: 'objects/sss/filter/multiladder.axo', motivo: 'ladder de varias etapas; caracter que el SVF no da' },
  { id: 'trippleComb', file: 'objects/sss/filter/trippleComb.axo', motivo: 'triple comb; color de resonancia que el comb simple no da' },
  { id: '2facedFilter', file: 'objects/sss/filter/2facedFilter.axo', motivo: 'filtro con dos caras LP/HP conmutables' },
  { id: 'combinor', file: 'objects/sss/filter/combinor.axo', motivo: 'comb con mezcla dry/wet; base para resonadores' },
  { id: 'complexDualSVF', file: 'objects/sss/filter/complexDualSVF.axo', motivo: 'SVF dual; variante estereo del SVF simple' },
  { id: 'resonatorP', file: 'objects/sss/filter/resonatorP.axo', motivo: 'resonador de polo; cuerpos resonantes' },
  { id: 'bppSVF', file: 'objects/sss/filter/bppSVF.axo', motivo: 'SVF bandpass/peaking; respuesta que el ladder no cubre' },
  { id: 'delayModPing', file: 'objects/sss/delay/delayModPing.axo', motivo: 'delay modulado ping-pong; el catalogo no tiene delay' },
  { id: 'shaper 8 mod', file: 'objects/rbrt/fx/shaper 8 mod.axo', motivo: 'wave shaper de 8 tramos con curva editable' },
  { id: 'granular player 1', file: 'objects/sptnk/table/granular player 1.axo', motivo: 'granulador basico; unica via granular de las fuentes' },
  { id: 'shimmerDelaySt', file: 'objects/sss/delay/shimmerDelaySt.axo', motivo: 'delay con shimmer (octava arriba en el lazo)' },
  { id: 'tonnetzSeq', file: 'objects/sss/harmony/tonnetzSeq.axo', motivo: 'secuenciador armonico (tonnetz); ningun modulo actual lo cubre' },
  { id: 'gateFiller', file: 'objects/sss/patt/gateFiller.axo', motivo: 'rellena gates por paso; variacion euclidea' },
  { id: 'sRndEuclidPatt', file: 'objects/sss/patt/sRndEuclidPatt.axo', motivo: 'euclideo con semilla; variacion reproducible' },
  { id: '64stp_4ch_Prst_Seq', file: 'objects/sss/seq/64stp_4ch_Prst_Seq.axo', motivo: 'secuenciador de 64 pasos y 4 canales con presets (reserva SDRAM)' },
];

/** Primer lote primero: ese es el orden de porte. */
export const CURATED = [...FIRST_PORTS, ...REST];

/** Revisados a mano y descartados, con el motivo (antes solo caian por no puntuar). */
export const REJECTED = [
  { id: 'smthRotSeq', file: 'objects/sss/mux/smthRotSeq.axo', motivo: 'utilidad de routing: no aporta DSP' },
  { id: 'dirtSVF', file: 'objects/sss/filter/dirtSVF.axo', motivo: 'SVF ya cubierto por el catalogo; antes entraba por empate de puntuacion' },
];
