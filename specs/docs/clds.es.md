# Clds (Clouds)

## Resumen

Portatil (Axoloti fx/clds/clds): procesador granular/texture con mezcla y reverb interna. Implementacion DSP desktop simplificada pero con el mismo contrato de puertos/parametros.

## Flujo de senal

- Entradas: audio L/R, freeze/trig, CVs de position/size/pitch/density/texture/mix/spread/feedback/reverb/mode y gates mono/lofi/silence/bypass.
- Salidas: audio L/R.

## Uso

- Ajusta `position/size/density/texture` para el caracter granular.
- Usa `mix` y `reverb` para balancear senal seca/procesada.
- `bypass` entrega la entrada; `silence` apaga la salida procesada.
