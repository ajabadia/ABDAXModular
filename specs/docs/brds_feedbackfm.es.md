# Brds Feedback FM · Ksoloti Portátil

## Resumen

Portatil: FM de dos operadores con realimentacion propia: la salida desplaza la fase del modulador ademas de la de la portadora. `timbre` fija la profundidad, `color` la relacion de frecuencia (1x en el centro) y `pitch` la nota.

## Flujo de Senal

- CV de pitch al inlet `pitch` (1V/oct, semitonos).
- CV de indice al inlet `timbre` (0-127, profundidad de la FM).
- CV de color al inlet `color` (0-127, ratio del modulador).
- Salida `wave` (audio bipolar).

## Consejos

- `timbre` alto con `color` en el centro da tonos metalicos y ruido; bajalo para senos limpios.
- El indice se reduce solo en notas agudas: la realimentacion no se descontrola.
- `color` a los extremos da ratios inarmonicos y campanas; el centro es 1:1.

## Nota Ksoloti

- `portable`: el objeto `osc/brds/feedbackfm` se exporta desde Ksoloti 1.1.0 con el mismo sonido.
- La realimentacion es fija (1/8 de ciclo sobre el modulador), como en `RenderFeedbackFm`; no hay parametro de cantidad.
