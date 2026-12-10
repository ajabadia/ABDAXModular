# Inventario de axoloti-contrib, ksoloti-contrib y Pure Data

Generado por `scripts/scan_contrib_and_pd.mjs` (solo lectura sobre las fuentes externas).

- Objetos .axo escaneados: 2490 (2 arboles de contrib).
- Externos Pure Data en src: 256; abstracciones .pd en extra: 26.
- Descartados: 34 ya en specs/modules; 2409 sin puertos DSP o sin categoria.
- En ksoloti_index.json pero no en specs/modules: 2490 (siguen como candidatos: indexado no es portado).
- Inventario: 303 objetos, todos listados abajo sin recortes, en orden de score descendente.
- Score: 2 x parametro (max 5) + 2 x puerto DSP (max 6) + 3 si no reserva SDRAM; sin BOOST por nombre ni bonus de familia.
- Primer lote: 16 objetos elegidos a mano por tema (braids, fisico, cuerda, turing, euclid, percusion, reverb, chorus, phaser) y ordenados por orden de porte.
- Seleccion curada: 39 objetos de CURATED, cada uno con su fichero y motivo; CURATED sustituye a las garantias por minimos y el score solo ordena la tabla. Sin encontrar en las fuentes: ninguno.

RAM: SRAM = arrays declarados en `code.declaration` (4 bytes por celda); SDRAM = reservas `salloc`/SDRAM o el mayor de ambos. Perfil: `desktop_only` si reserva SDRAM, `puredata` para los externos de PD, `portable` el resto.

## Inventario: Osciladores / Braids / Modelado fisico (69, por score)

| Objeto | Score | Motivo | Fuente | Puertos | Parametros | SRAM / SDRAM | Perfil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1coreModOSC | 25 | oscilador modulado de un nucleo; FM interna minima | axoloti-contrib: objects/sss/osc/1coreModOSC.axo | 14 in / 1 out | pitch:frac32.s.map.pitch, LP:frac32.s.map.pitch, HP:frac32.s.map.pitch, ExtEFM:frac32.s.map, ExtLFM:frac32.s.map (+7) | - / - | portable |
| 2coreModOsc | 25 | dos nucleos modulados: mas profundidad que 1coreModOSC | axoloti-contrib: objects/sss/osc/2coreModOsc.axo | 12 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map.pitch, LP:frac32.s.map.pitch, HP:frac32.s.map.pitch, ExtLFM:frac32.s.map (+7) | - / - | portable |
| 2DdualOsc | 25 | dos osciladores con morphing 2D y detune | axoloti-contrib: objects/sss/osc/2DdualOsc.axo | 12 in / 3 out | pitch1:frac32.s.map.pitch, HS:bool32.tgl, dampHS:int32, SS:bool32.tgl, pitch2:frac32.s.map.pitch (+20) | 40 B / - | portable |
| 2Dtablemorph | 25 | morphing de tabla en 2D: variante de wavetable que no esta en el catalogo | axoloti-contrib: objects/sss/2Dtablemorph.axo | 5 in / 3 out | pitch:frac32.s.map.pitch, FMW:frac32.s.map, waveform:int32, mix1:frac32.u.map, quant1:int32 (+6) | 40 B / - | portable |
| 2Dtablemorph | 25 | - | axoloti-contrib: objects/sss/osc/2Dtablemorph.axo | 6 in / 3 out | pitch:frac32.s.map.pitch, FMW:frac32.s.map, mix1:frac32.u.map, quant1:int32, start1:int32 (+5) | 40 B / - | portable |
| 3FMbandOsc | 25 | - | axoloti-contrib: objects/sss/osc/3FMbandOsc.axo | 8 in / 1 out | pitch1:frac32.s.map.pitch, sideband1:frac32.s.map.pitch, sideband2:frac32.s.map.pitch, FM1:frac32.s.map, FM2:frac32.s.map | - / - | portable |
| 3xModOsc | 25 | - | axoloti-contrib: objects/sss/osc/3xModOsc.axo | 5 in / 1 out | pitch1:frac32.s.map.pitch, Hrm1:frac32.s.map, Hrm2:frac32.s.map, Hrm3:frac32.s.map, lfo:frac32.s.map | - / - | portable |
| atomOSC | 25 | - | axoloti-contrib: objects/sss/osc/atomOSC.axo | 3 in / 4 out | reset:bool32.mom, x1:frac32.s.map, y1:frac32.s.map, x1rate:frac32.s.map, y1rate:frac32.s.map (+10) | - / - | portable |
| bassOsc | 25 | - | axoloti-contrib: objects/sss/osc/bassOsc.axo | 7 in / 1 out | pitch:frac32.s.map.pitch, slope:frac32.u.map, Slope:frac32.s.map, mult:frac32.s.map, Mult:frac32.s.map (+4) | - / - | portable |
| guitarDualOsc | 25 | doble oscilador afinado para guitarra; referencia de detune | axoloti-contrib: objects/sss/osc/guitarDualOsc.axo | 9 in / 1 out | pitch:frac32.s.map.pitch, harm2nd:int32, rateM:int32, rateD:int32, pwm:frac32.u.map (+5) | - / - | portable |
| guitarDualOscV | 25 | variante con vibrato del doble de guitarra | axoloti-contrib: objects/sss/osc/guitarDualOscV.axo | 10 in / 1 out | pitch:frac32.s.map.pitch, harm2nd:int32, rateM:int32, rateD:int32, pwm:frac32.u.map (+5) | - / - | portable |
| guitarTableOsc | 25 | - | axoloti-contrib: objects/sss/osc/guitarTableOsc.axo | 5 in / 1 out | pitch:frac32.s.map.pitch, pwm:frac32.u.map, mod:frac32.u.map, start:frac32.u.map, preset:frac32.u.map | - / - | portable |
| hrmOsc2 | 25 | - | axoloti-contrib: objects/sss/osc/hrmOsc2.axo | 5 in / 1 out | pitch:frac32.s.map.pitch, fm:frac32.s.map, quant:int32, offset:int32, step:int32 (+2) | - / - | portable |
| mod2Karplus | 25 | - | axoloti-contrib: objects/sss/delay/mod2Karplus.axo | 3 in / 8 out | note:frac32.s.map, vel:frac32.s.map, touch:frac32.s.map, select:int32, n2p:frac32.s.map (+23) | - / - | portable |
| pllOSC | 25 | - | axoloti-contrib: objects/sss/osc/pllOSC.axo | 6 in / 1 out | pitch:frac32.s.map.pitch, LP:frac32.s.map.pitch, FM:frac32.s.map, PM:frac32.s.map, PLL:frac32.u.map | - / - | portable |
| polyFMOsc | 25 | - | axoloti-contrib: objects/sss/osc/polyFMOsc.axo | 19 in / 1 out | pitch:frac32.s.map.pitch, detune:frac32.s.map, glide:frac32.u.map, fm:frac32.s.map, extfm:frac32.s.map (+9) | 384 B / - | portable |
| randOsc | 25 | - | axoloti-contrib: objects/sss/osc/randOsc.axo | 8 in / 1 out | pitch:frac32.s.map.pitch, max:int32, smooth:frac32.u.map, randAmp:bool32.mom, randUpd:bool32.mom (+5) | 9.0 KB / - | portable |
| SiTrSaPu_Osc | 25 | - | axoloti-contrib: objects/sss/osc/SiTrSaPu_Osc.axo | 8 in / 1 out | pitch:frac32.s.map.pitch, FM:frac32.s.map, slope:frac32.u.map, shift:frac32.u.map, sine:bool32.tgl (+1) | - / - | portable |
| spectralOscillator | 25 | - | axoloti-contrib: objects/sss/osc/spectralOscillator.axo | 9 in / 1 out | pitch:frac32.s.map.pitch, FM:frac32.s.map, harmonics:int32, start:int32, jump:int32 (+5) | 512 B / - | portable |
| syncModOsc | 25 | - | axoloti-contrib: objects/sss/osc/syncModOsc.axo | 19 in / 1 out | pitch:frac32.s.map.pitch, lin:frac32.s.map, LFM:frac32.s.map, EFM:frac32.s.map, softFM:frac32.s.map (+9) | - / - | portable |
| tableMorph | 25 | - | axoloti-contrib: objects/sss/osc/tableMorph.axo | 10 in / 4 out | pitch:frac32.s.map.pitch, octSine:int32, mixSine:frac32.u.map, waveform:int32, LP:frac32.s.map.pitch (+9) | 40 B / - | portable |
| tablemorph2 | 25 | - | axoloti-contrib: objects/sss/osc/tablemorph2.axo | 16 in / 4 out | root:frac32.s.map.pitch, detune:frac32.s.map, hrm1:int32, hrm2:int32, hrm3:int32 (+14) | 108 B / - | portable |
| tableOsc | 25 | - | axoloti-contrib: objects/sss/osc/tableOsc.axo | 6 in / 1 out | pitch:frac32.s.map.pitch, root:int32, harmonic:int32, fm:frac32.s.map, p2size:frac32.s.map (+4) | - / - | portable |
| tableOsc2 | 25 | - | axoloti-contrib: objects/sss/osc/tableOsc2.axo | 6 in / 1 out | pitch:frac32.s.map.pitch, root:int32, harmonic:int32, fm:frac32.s.map, p2size:frac32.s.map (+4) | - / - | portable |
| 4 self PM oscs | 23 | - | axoloti-contrib: objects/tiar/dev/fourSelfPM.axo | 3 in / 4 out | pitch:frac32.s.map.pitch, fb1:frac32.s.map, fb0:frac32.s.map, detune:int32 | - / - | portable |
| 6xHrmrphOSC | 23 | - | axoloti-contrib: objects/sss/osc/6xHrmrphOSC.axo | 24 in / 2 out | Walk:frac32.s.map.ratio, Pitch1:frac32.s.map.pitch, Detune:frac32.u.map, HP:frac32.s.map.pitch | - / - | portable |
| guitarOsc | 23 | - | axoloti-contrib: objects/sss/osc/guitarOsc.axo | 4 in / 1 out | pitch:frac32.s.map.pitch, pwm:frac32.u.map, mod:frac32.u.map, start:frac32.u.map, damp:int32 (+5) | 8.0 KB / - | portable |
| KarplusStrong | 22 | - | axoloti-contrib: objects/sss/delay/KarplusStrong.axo | 5 in / 1 out | pitch:frac32.s.map.pitch, tailtime:frac32.u.map, damp:frac32.s.map.pitch, strength:frac32.u.map, influence:frac32.s.map | - / 4.0 KB | desktop_only |
| KarplusStrong2 | 22 | cuerda pulsada Karplus-Strong con dos excitadores | axoloti-contrib: objects/sss/delay/KarplusStrong2.axo | 8 in / 1 out | pitch:frac32.s.map.pitch, position:frac32.u.map, tailtime:frac32.u.map, color:frac32.s.map.pitch, mode:frac32.u.map (+2) | - / 4.0 KB | desktop_only |
| chaotic_osc | 21 | - | axoloti-contrib: objects/jls/osc/chaotic_osc.axo | 3 in / 2 out | freq:frac32.u.map, s:frac32.s.map, r:frac32.s.map, err:bool32.mom | - / - | portable |
| microscl | 21 | - | axoloti-contrib: objects/phi/harmony/microscl.axo | 3 in / 1 out | on:bool32.tgl, C:frac32.s.map, Cis:frac32.s.map, D:frac32.s.map, Dis:frac32.s.map (+8) | - / - | portable |
| Osc_Bnk_I_lock | 21 | - | axoloti-contrib: objects/tiar/oscBnk/Osc_Bnk_I_lock.axo | 3 in / 1 out | lfoDepth:frac32.u.map, Attack:frac32.s.map.kdecaytime.exp, Release:frac32.s.map.kdecaytime.exp, Max Key:int32, Min Key:int32 | 2.6 KB / - | portable |
| ringosc | 21 | - | axoloti-contrib: objects/sss/osc/ringosc.axo | 5 in / 1 out | pitch:frac32.s.map.pitch, mod:frac32.s.map, freq:frac32.s.map | - / - | portable |
| string | 20 | cuerda con filtro en el lazo; contrasta con KarplusStrong2 | axoloti-contrib: objects/sss/delay/string.axo | 4 in / 1 out | pitch:frac32.s.map.pitch, cutoff:frac32.s.map.pitch, S2C:frac32.s.map, reso:frac32.u.map, feed:frac32.s.map.klineartime.exp (+9) | - / 4.0 KB | desktop_only |
| BLITstringFilter1 | 19 | - | axoloti-contrib: objects/tiar/oscBnk/BLITstringFilter1.axo | 3 in / 1 out | A:frac32.s.map.kdecaytime.exp, R1:frac32.s.map.kdecaytime.exp, L:frac32.u.map, R2:frac32.s.map.kdecaytime.exp | 1.7 KB / - | portable |
| BLITstringFilter2 | 19 | - | axoloti-contrib: objects/tiar/oscBnk/BLITstringFilter2.axo | 3 in / 1 out | A:frac32.s.map.kdecaytime.exp, R1:frac32.s.map.kdecaytime.exp, L:frac32.u.map, R2:frac32.s.map.kdecaytime.exp | 1.7 KB / - | portable |
| BLITstringFilter3 | 19 | - | axoloti-contrib: objects/tiar/oscBnk/BLITstringFilter3.axo | 3 in / 1 out | A:frac32.s.map.kdecaytime.exp, R1:frac32.s.map.kdecaytime.exp, L:frac32.u.map, R2:frac32.s.map.kdecaytime.exp | 1.7 KB / - | portable |
| gausOsc | 19 | - | axoloti-contrib: objects/sss/osc/gausOsc.axo | 2 in / 1 out | pitch:frac32.s.map.pitch, damp:frac32.s.map.pitch, rate:frac32.s.map.pitch, seed:frac32.s.map, rnd:bool32.mom | 64 B / - | portable |
| hrmOsc | 19 | - | axoloti-contrib: objects/sss/osc/hrmOsc.axo | 2 in / 1 out | pitch:frac32.s.map.pitch, fm:frac32.s.map, quant:int32, offset:int32, step:int32 (+1) | - / - | portable |
| Osc Bnk I | 19 | - | axoloti-contrib: objects/tiar/oscBnk/Osc_Bnk_I.axo | 3 in / 1 out | Attack:frac32.s.map.kdecaytime.exp, Release:frac32.s.map.kdecaytime.exp, Max Key:int32, Min Key:int32 | 2.6 KB / - | portable |
| braidsA | 17 | banco Braids: el motor de sintesis macro mas completo de las fuentes | axoloti-contrib: objects/sss/MI/braidsA.axo | 3 in / 1 out | pitch:frac32.s.map.pitch, timbre:frac32.u.map, color:frac32.u.map | - / - | portable |
| microscl fpb | 17 | - | axoloti-contrib: objects/phi/harmony/microscl fpb.axo | 1 in / 1 out | on:bool32.tgl, C:frac32.s.mapvsl, Cis:frac32.s.mapvsl, D:frac32.s.mapvsl, Dis:frac32.s.mapvsl (+8) | - / - | portable |
| microscl2 | 17 | - | axoloti-contrib: objects/phi/harmony/microscl2.axo | 1 in / 1 out | on:bool32.tgl, C:frac32.s.map, Cis:frac32.s.map, D:frac32.s.map, Dis:frac32.s.map (+8) | - / - | portable |
| nativeSuperSaw | 17 | - | axoloti-contrib: objects/sss/osc/nativeSuperSaw.axo | 4 in / 1 out | pitch:frac32.s.map.pitch, detune:frac32.u.map | 28 B / - | portable |
| O2osc | 17 | - | axoloti-contrib: objects/tiar/PIW/O2osc.axo | 7 in / 2 out | pitch:frac32.s.map.pitch | - / - | portable |
| osc | 17 | - | axoloti-contrib: objects/tiar/PIW/osc.axo | 6 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| osc | 17 | - | axoloti-contrib: objects/tiar/XT/osc.axo | 7 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| wavetable play | 17 | - | axoloti-contrib: objects/tb/wave/wavetable play.axo | 3 in / 1 out | pitch:frac32.s.map.pitch, windex:frac32.u.map, xfade:bool32.tgl | - / - | portable |
| CosCosAM | 15 | - | axoloti-contrib: objects/tiar/osc/CosCosAM.axo | 3 in / 1 out | pitch:frac32.s.map.pitch, pForm:frac32.s.map.pitch | - / - | portable |
| glitchosc | 15 | - | axoloti-contrib: objects/sss/osc/glitchosc.axo | 7 in / 1 out | - | - / - | portable |
| m0n1c multi sc osc | 15 | - | axoloti-contrib: objects/tiar/mv/m0n1c multi sc osc.axo | 3 in / 1 out | pitchM:frac32.s.map.pitch, pitchS:frac32.s.map.pitch | - / - | portable |
| noiseOsc | 15 | - | axoloti-contrib: objects/sss/noise/noiseOsc.axo | 2 in / 1 out | pitch:frac32.s.map.pitch, tone:int32, cut:frac32.s.map | - / - | portable |
| oscLightTri | 15 | - | axoloti-contrib: objects/tiar/PIW/oscLightTri.axo | 4 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| physical_model_bar | 15 | barra modal fisica; cuerpos resonantes que el catalogo no tiene | axoloti-contrib: objects/hug/physical_model_bar.axo | 6 in / 1 out | - | 176 B / - | portable |
| RMtableosc | 15 | - | axoloti-contrib: objects/sss/dist/RMtableosc.axo | 4 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| shapingOsc | 15 | - | axoloti-contrib: objects/sss/osc/shapingOSC.axo | 10 in / 2 out | - | - / - | portable |
| toneburst/osc/sinesync | 15 | - | axoloti-contrib: objects/toneburst/osc/sinesync.axo | 4 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| chua_osc | 13 | - | axoloti-contrib: objects/jls/osc/chua_osc.axo | 2 in / 3 out | - | - / - | portable |
| lorenz_osc | 13 | - | axoloti-contrib: objects/jls/osc/lorenz_osc.axo | 2 in / 3 out | - | - / - | portable |
| m0n1c multi osc | 13 | - | axoloti-contrib: objects/tiar/mv/m0n1C multi osc.axo | 3 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| m0n1c sc osc | 13 | - | axoloti-contrib: objects/tiar/mv/m0n1c sc osc.axo | 2 in / 1 out | pitchM:frac32.s.map.pitch, pitchS:frac32.s.map.pitch | - / - | portable |
| oscLight | 13 | - | axoloti-contrib: objects/tiar/PIW/oscLight.axo | 3 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| rossler_osc | 13 | - | axoloti-contrib: objects/jls/osc/rossler_osc.axo | 2 in / 3 out | - | - / - | portable |
| xorsaw_osc | 13 | - | axoloti-contrib: objects/jls/osc/xorsaw_osc.axo | 2 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map.pitch | - / - | portable |
| EvOsc | 11 | - | axoloti-contrib: objects/tiar/dev/EvOsc.axo | 2 in / 1 out | pitch:frac32.s.map.pitch | 1.0 KB / - | portable |
| m0n1c osc | 11 | - | axoloti-contrib: objects/tiar/mv/m0n1C osc.axo | 2 in / 1 out | pitch:frac32.s.map.pitch | - / - | portable |
| wavetables | 11 | - | axoloti-contrib: objects/azaxo/osc/brds/wavetables.axo | 3 in / 1 out | - | - / - | portable |
| string1 | 9 | - | axoloti-contrib: objects/tiar/filter/string1.axo | 1 in / 1 out | Preset:int32 | 1.0 KB / - | portable |
| wavetable load fn | 6 | - | axoloti-contrib: objects/tb/wave/wavetable load fn.axo | 2 in / 1 out | - | - / 4.0 KB | desktop_only |

## Inventario: Percusion (16, por score)

| Objeto | Score | Motivo | Fuente | Puertos | Parametros | SRAM / SDRAM | Perfil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BD1 | 25 | - | axoloti-contrib: objects/sss/edrum/BD1.axo | 7 in / 2 out | Pitch:frac32.s.map.pitch, EnvPos:frac32.s.map.pitch, Hit:frac32.u.map, d1:frac32.s.map.kdecaytime.exp, d2:frac32.s.map.kdecaytime.exp (+8) | - / - | portable |
| BD3 | 25 | bombo 808 de tres parametros; base del banco de percusion | axoloti-contrib: objects/sss/edrum/BD3.axo | 5 in / 3 out | control:frac32.u.map, next:bool32.tgl, hold:int32, Vdec:frac32.u.map.kdecaytime, Pdec:frac32.u.map.kdecaytime (+17) | 84 B / - | portable |
| DR0 | 25 | bombo corto de caja de ritmos | axoloti-contrib: objects/sss/edrum/DR0.axo | 17 in / 3 out | hold:int32, Vdec:frac32.u.map.kdecaytime, Pdec:frac32.u.map.kdecaytime, Ndec:frac32.u.map.kdecaytime, pitch:frac32.s.map.pitch (+11) | 64 B / - | portable |
| DR2 | 25 | - | axoloti-contrib: objects/sss/edrum/DR2.axo | 20 in / 2 out | hold:int32, Vdec:frac32.u.map.kdecaytime, Pdec:frac32.u.map.kdecaytime, Ndec:frac32.u.map.kdecaytime, Watt:frac32.u.map.kdecaytime (+14) | - / - | portable |
| DR3 | 25 | - | axoloti-contrib: objects/sss/edrum/DR3.axo | 23 in / 3 out | hold:int32, Vdec:frac32.u.map.kdecaytime, Pdec:frac32.u.map.kdecaytime, Ndec:frac32.u.map.kdecaytime, Watt:frac32.u.map.kdecaytime (+18) | 8 B / - | portable |
| DR4 | 25 | - | axoloti-contrib: objects/sss/edrum/DR4.axo | 23 in / 3 out | hold:int32, Vdec:frac32.u.map.kdecaytime, Pdec:frac32.u.map.kdecaytime, Ndec:frac32.u.map.kdecaytime, Watt:frac32.u.map.kdecaytime (+20) | 8 B / - | portable |
| DR5 | 25 | - | axoloti-contrib: objects/sss/edrum/DR5.axo | 5 in / 4 out | bottom:frac32.s.map, hit:frac32.s.map, noise:frac32.s.map, bPunch:frac32.s.map, hPunch:frac32.s.map (+9) | 28 B / - | portable |
| CY3 | 23 | platillo: unico metalico de las fuentes | axoloti-contrib: objects/sss/edrum/CY3.axo | 4 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map, Penv:frac32.u.map, Pdec:frac32.u.map, Vdec:frac32.u.map | - / - | portable |
| DR1 | 23 | - | axoloti-contrib: objects/sss/edrum/DR1.axo | 3 in / 2 out | hold:int32, Vdec:frac32.u.map.kdecaytime, Pdec:frac32.u.map.kdecaytime, Ndec:frac32.u.map.kdecaytime, Watt:frac32.u.map.kdecaytime (+14) | - / - | portable |
| CY4 | 22 | - | axoloti-contrib: objects/sss/edrum/CY4.axo | 7 in / 1 out | size:frac32.u.map, tailC:frac32.u.map, tailO:frac32.u.map, rnd:bool32.tgl, p1:frac32.s.map.pitch (+3) | 180 B / 4.0 KB | desktop_only |
| BD2 | 21 | - | axoloti-contrib: objects/sss/edrum/BD2.axo | 4 in / 1 out | pitch:frac32.s.map.pitch, Penv:frac32.u.map, Pdec:frac32.u.map, Vdec:frac32.u.map | - / - | portable |
| CY2 | 21 | - | axoloti-contrib: objects/sss/edrum/CY2.axo | 3 in / 1 out | decClosed:frac32.u.map.kdecaytime, decOpen:frac32.u.map.kdecaytime, p1:frac32.s.map, p2:frac32.s.map, p3:frac32.s.map (+11) | 32 B / - | portable |
| kickCalc2 | 21 | calculadora de kick; envolventes reutilizables por otros bombos | axoloti-contrib: objects/sss/math/kickCalc2.axo | 7 in / 3 out | pitchHit:frac32.s.map.pitch, pitchSub:frac32.s.map.pitch, pitchTail:frac32.s.map.pitch | - / - | portable |
| kick drum | 19 | variante de kick con puertos de control; alternativa a DR0 y BD3 | axoloti-contrib: objects/sptnk/edrum/kick drum.axo | 2 in / 1 out | decay:frac32.u.map, pitchdecay:frac32.u.map, pitchenvamt:frac32.u.map, basepitch:frac32.s.map.pitch, click:frac32.u.map.gain | - / - | portable |
| CY1 | 17 | - | axoloti-contrib: objects/sss/edrum/CY1.axo | 1 in / 1 out | root:frac32.s.map.pitch, ofs:frac32.s.map.pitch, spread:frac32.s.map, rotate:frac32.s.map, hit:frac32.u.map (+2) | - / - | portable |
| kickCalc | 15 | - | axoloti-contrib: objects/sss/math/kickCalc.axo | 5 in / 1 out | - | - / - | portable |

## Inventario: Filtros (47, por score)

| Objeto | Score | Motivo | Fuente | Puertos | Parametros | SRAM / SDRAM | Perfil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bppSVF | 25 | SVF bandpass/peaking; respuesta que el ladder no cubre | axoloti-contrib: objects/sss/filter/bppSVF.axo | 5 in / 1 out | cutoff:frac32.s.map.pitch, center:frac32.s.map, width:frac32.u.map, resoHP:frac32.u.map.filterq, resoLP:frac32.u.map.filterq (+2) | 48 B / - | portable |
| dirtSVF | 25 | - | axoloti-contrib: objects/sss/filter/dirtSVF.axo | 8 in / 1 out | cut:frac32.s.map.pitch, spread:frac32.s.map, reso:frac32.u.map.filterq, gain:frac32.u.map, mode:frac32.u.map (+1) | - / - | portable |
| dualMorphSVF | 25 | - | axoloti-contrib: objects/sss/filter/dualMorphSVF.axo | 14 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map.pitch, reso1:frac32.u.map.filterq, reso2:frac32.u.map.filterq, mode1:frac32.u.map (+5) | 56 B / - | portable |
| filterMix | 25 | - | axoloti-contrib: objects/sss/filter/filterMix.axo | 9 in / 4 out | HiCut:frac32.u.map.freq, LoCut:frac32.u.map.freq, ResHP:frac32.s.map, ResBP:frac32.s.map, ResLP:frac32.s.map (+1) | - / - | portable |
| mostFilter2 | 25 | - | axoloti-contrib: objects/sss/filter/mostFilter2.axo | 8 in / 1 out | freq:frac32.s.map, resonance:frac32.u.map, mode:frac32.u.map, Mod:frac32.u.map, env:frac32.s.map | - / - | portable |
| mostSVFOS | 25 | - | axoloti-contrib: objects/sss/filter/mostSVFOS.axo | 5 in / 4 out | freq:frac32.s.map.pitch, BW:frac32.s.map, resM:frac32.u.map, resBP:frac32.u.map, resHP:frac32.u.map (+3) | - / - | portable |
| trippleComb | 25 | triple comb; color de resonancia que el comb simple no da | axoloti-contrib: objects/sss/filter/trippleComb.axo | 7 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map.pitch, pitch3:frac32.s.map.pitch, resonance:frac32.s.map, wet:frac32.s.map | 8.0 KB / - | portable |
| twinMorphSVF | 25 | - | axoloti-contrib: objects/sss/filter/twinMorphSVF.axo | 11 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map.pitch, reso1:frac32.u.map.filterq, reso2:frac32.u.map.filterq, mode1:frac32.u.map (+4) | 56 B / - | portable |
| chamSVF | 23 | - | axoloti-contrib: objects/sss/filter/chamSVF.axo | 5 in / 6 out | pitch:frac32.s.map.pitch, reso:frac32.u.map.filterq, drop:frac32.u.map, spread:frac32.s.map | - / - | portable |
| filterSLAVE | 23 | - | axoloti-contrib: objects/sss/filter/filterSLAVE.axo | 4 in / 1 out | cut:frac32.s.map.pitch, res:frac32.u.map.filterq, mode:int32.hradio, type:int32.hradio, allpass:bool32.tgl (+1) | 32 B / - | portable |
| mostFilter | 23 | - | axoloti-contrib: objects/sss/filter/mostFilter.axo | 5 in / 1 out | freq:frac32.u.map, resonance:frac32.u.map, mode:frac32.u.map, mod:frac32.u.map | - / - | portable |
| mostfilter2nd | 23 | - | axoloti-contrib: objects/sss/filter/mostfilter2nd.axo | 5 in / 1 out | freq:frac32.s.map.pitch, damp:frac32.s.map, mode:frac32.u.map, tame:frac32.u.map | - / - | portable |
| mostFilter3 | 23 | - | axoloti-contrib: objects/sss/filter/mostfilter3.axo | 3 in / 2 out | cut:frac32.s.map.pitch, res:frac32.u.map, Fdrive:frac32.u.map.gain, Rdrive:frac32.u.map, Ftreshold:frac32.u.map (+3) | - / - | portable |
| 2facedFilter | 22 | filtro con dos caras LP/HP conmutables | axoloti-contrib: objects/sss/filter/2facedFilter.axo | 11 in / 3 out | time1:frac32.s.map.pitch, feed1:frac32.u.map.gain, filter1:int32.hradio, cutoff1:frac32.s.map.pitch, resonance1:frac32.u.map.filterq (+9) | 16 B / 4.0 KB | desktop_only |
| combinor | 22 | comb con mezcla dry/wet; base para resonadores | axoloti-contrib: objects/sss/filter/combinor.axo | 7 in / 1 out | pitch1:frac32.s.map.pitch, pitch2:frac32.s.map.pitch, cut:frac32.s.map.pitch, feed1:frac32.s.map, feed2:frac32.s.map (+2) | - / 4.0 KB | desktop_only |
| complexDualSVF | 22 | SVF dual; variante estereo del SVF simple | axoloti-contrib: objects/sss/filter/complexDualSVF.axo | 10 in / 1 out | center:frac32.s.map.pitch, width:frac32.s.map.pitch, reso1:frac32.u.map.filterq, reso2:frac32.u.map.filterq, link:bool32.tgl (+36) | 48 B / 4.0 KB | desktop_only |
| morphModeFilter | 21 | - | axoloti-contrib: objects/sss/filter/morphModeFilter.axo | 4 in / 1 out | cutoff:frac32.s.map, res:frac32.u.map, mode:frac32.s.map, BW:frac32.u.map | - / - | portable |
| resonatorP | 21 | resonador de polo; cuerpos resonantes | axoloti-contrib: objects/sss/filter/resonatorP.axo | 3 in / 1 out | pitch:frac32.s.map, resonance:frac32.u.map, gain:frac32.u.map, max:frac32.u.map, mode:bool32.tgl | - / - | portable |
| formantFilter | 19 | - | axoloti-contrib: objects/sss/filter/formantFilter.axo | 17 in / 1 out | resonance:frac32.u.map, mode:int32.hradio | 320 B / - | portable |
| notchDuck | 19 | - | axoloti-contrib: objects/sss/filter/notchDuck.axo | 5 in / 1 out | pitch:frac32.s.map.pitch, reso:frac32.u.map.filterq | - / - | portable |
| O2 multimode svf m | 19 | - | axoloti-contrib: objects/tiar/dev/O2 multimode svf m.axo | 4 in / 6 out | pitch:frac32.s.map.pitch, reso:frac32.u.map.filterq | - / - | portable |
| O2ZDF SVF 1 | 19 | - | axoloti-contrib: objects/tiar/filter/O2ZDF SVF 1.axo | 4 in / 6 out | pitch:frac32.s.map.pitch, Q:frac32.u.map | - / - | portable |
| ZDF SVF 1 | 19 | - | axoloti-contrib: objects/tiar/filter/ZDF SVF 1.axo | 3 in / 3 out | pitch:frac32.s.map.pitch, Q:frac32.u.map | - / - | portable |
| ZDF SVF 2 | 19 | - | axoloti-contrib: objects/tiar/filter/ZDF SVF 2.axo | 4 in / 3 out | pitch:frac32.s.map.pitch, Q:frac32.u.map | - / - | portable |
| armBPsvf | 17 | - | axoloti-contrib: objects/sss/filter/armBPsvf.axo | 3 in / 1 out | pitch:frac32.s.map.pitch, reso:frac32.u.map.filterq, mode:int32 | - / - | portable |
| combinator | 17 | - | axoloti-contrib: objects/sptnk/math/combinator.axo | 2 in / 1 out | shift1:int32, shift2:int32, operation:int32.hradio, shift3:int32 | - / - | portable |
| combinator s | 17 | - | axoloti-contrib: objects/sptnk/math/combinator s.axo | 2 in / 1 out | shift1:int32, shift2:int32, operation:int32.hradio, shift3:int32 | - / - | portable |
| basicformantcontrol | 15 | - | axoloti-contrib: objects/sss/filter/basicformantcontrol.axo | 3 in / 18 out | - | 1.5 KB / - | portable |
| diracFilter | 15 | - | axoloti-contrib: objects/sss/filter/diracFilter.axo | 1 in / 1 out | cut:frac32.s.map.pitch, gain:frac32.u.map.gain, smooth:frac32.s.map.pitch, mode:int32.hradio | - / - | portable |
| dualvcf3 | 15 | - | axoloti-contrib: objects/sss/filter/dualvcf3.axo | 3 in / 1 out | pitch:frac32.s.map, reso:frac32.u.map.filterq | 8 B / - | portable |
| filter range | 15 | - | axoloti-contrib: objects/rbrt/fx/filter range.axo | 3 in / 1 out | basefreq:frac32.u.map, width:frac32.u.map | - / - | portable |
| formantshaper | 15 | - | axoloti-contrib: objects/sss/shape/formantshaper.axo | 17 in / 1 out | - | 100 B / - | portable |
| ladder1 | 15 | - | axoloti-contrib: objects/jaffa/filt/ladder1.axo | 3 in / 1 out | Cut:frac32.u.map, Res:frac32.u.map | - / - | portable |
| notefilter | 15 | - | axoloti-contrib: objects/rbrt/poly/notefilter.axo | 4 in / 2 out | - | - / - | portable |
| vcf x2 | 15 | - | axoloti-contrib: objects/jho/filter/vcf x2.axo | 4 in / 2 out | - | - / - | portable |
| vcf4pole | 15 | - | axoloti-contrib: objects/jt/filter/vcf4pole.axo | 3 in / 1 out | pitch:frac32.s.map.pitch, reso:frac32.u.map | 296 B / - | portable |
| vcf4pole2x | 15 | - | axoloti-contrib: objects/jt/filter/vcf4pole2x.axo | 3 in / 1 out | pitch:frac32.s.map.pitch, reso:frac32.u.map | 296 B / - | portable |
| filter f | 13 | - | axoloti-contrib: objects/rbrt/control/filter f.axo | 2 in / 2 out | filter:frac32.s.map | - / - | portable |
| filter i | 13 | - | axoloti-contrib: objects/rbrt/control/filter i.axo | 2 in / 2 out | filter:int32 | - / - | portable |
| comb | 11 | - | axoloti-contrib: objects/tiar/filter/comb.axo | 3 in / 1 out | - | 1.0 KB / - | portable |
| lpfbcomb filter | 11 | - | axoloti-contrib: objects/janifr/lpfbcomb filter.axo | 3 in / 1 out | - | - / - | portable |
| notch | 11 | - | axoloti-contrib: objects/jho/filter/notch.axo | 1 in / 1 out | pitch:frac32.s.map.pitch, reso:frac32.u.map.filterq | - / - | portable |
| filter i | 9 | - | axoloti-contrib: objects/rbrt/old/filter i.axo | 1 in / 1 out | c:int32 | - / - | portable |
| inverseFilter | 9 | - | axoloti-contrib: objects/sss/filter/inverseFilter.axo | 1 in / 1 out | rate:frac32.u.map | - / - | portable |
| lpfbcomb filter sdram | 8 | - | axoloti-contrib: objects/janifr/lpfbcomb filter sdram.axo | 3 in / 1 out | - | - / 4.0 KB | desktop_only |
| 0 filteri | 7 | - | axoloti-contrib: objects/phi/logic/0 filteri.axo | 1 in / 1 out | - | - / - | portable |
| tablecombo2 | 4 | - | axoloti-contrib: objects/jaffa/table/tablecombo2.axo | 1 in / 1 out | - | 256 B / 4.0 KB | desktop_only |

## Inventario: FX / Reverb / Delay (87, por score)

| Objeto | Score | Motivo | Fuente | Puertos | Parametros | SRAM / SDRAM | Perfil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3StageShaper | 25 | - | axoloti-contrib: objects/sss/dist/3StageShaper.axo | 7 in / 1 out | gainIn:frac32.s.map, Mode1:int32, mod1:frac32.s.map, ofs1:frac32.s.map, Mode2:int32 (+5) | - / - | portable |
| delayModPing | 25 | delay modulado ping-pong; el catalogo no tiene delay | axoloti-contrib: objects/sss/delay/delayModPing.axo | 8 in / 5 out | timeTotal:frac32.u.map, timeDivide:frac32.s.map, rate:frac32.s.map, timewidth:frac32.s.map, divwidth:frac32.s.map (+2) | - / - | portable |
| granular player 1 | 25 | granulador basico; unica via granular de las fuentes | axoloti-contrib: objects/sptnk/table/granular player 1.axo | 6 in / 2 out | attack:frac32.s.map.klineartime.exp, decay:frac32.s.map.klineartime.exp, density:frac32.u.map, playback:frac32.s.map.ratio, pos:frac32.u.map (+1) | - / - | portable |
| granular player 2 | 25 | - | axoloti-contrib: objects/sptnk/table/granular player 2.axo | 6 in / 2 out | attack:frac32.s.map.klineartime.exp, decay:frac32.s.map.klineartime.exp, density:frac32.u.map, playback:frac32.s.map.ratio, pos:frac32.u.map (+1) | - / - | portable |
| granular player 2 stereo | 25 | - | axoloti-contrib: objects/sptnk/table/granular player 2 stereo.axo | 6 in / 3 out | attack:frac32.s.map.klineartime.exp, decay:frac32.s.map.klineartime.exp, density:frac32.u.map, playback:frac32.s.map.ratio, pos:frac32.u.map (+1) | - / - | portable |
| granular player 4 | 25 | - | axoloti-contrib: objects/sptnk/table/granular player 4.axo | 5 in / 2 out | hold:frac32.s.map.klineartime.exp, density:frac32.u.map, playback:frac32.s.map.ratio, pos:frac32.u.map, gainreduction:int32 | - / - | portable |
| granular player 4 stereo | 25 | - | axoloti-contrib: objects/sptnk/table/granular player 4 stereo.axo | 5 in / 3 out | hold:frac32.s.map.klineartime.exp, density:frac32.u.map, playback:frac32.s.map.ratio, pos:frac32.u.map, gainreduction:int32 | - / - | portable |
| math shaper | 25 | - | axoloti-contrib: objects/sptnk/math/math shaper.axo | 9 in / 1 out | z0:frac32.s.map, z1:frac32.s.map, z2:frac32.s.map, z3:frac32.s.map, p0:frac32.s.map (+3) | 32 B / - | portable |
| phaser_32_mod | 25 | phaser de 32 etapas modulado | axoloti-contrib: objects/drj/fx/phaser.axo | 5 in / 2 out | manual:frac32.s.map, lfoamt:frac32.u.map.squaregain, lfofreq:frac32.s.map.lfopitch, lfopw:frac32.u.map.ratio, lfowave:int32 (+5) | - / - | portable |
| play pitch mod | 25 | - | axoloti-contrib: objects/jaffa/table/play pitch mod.axo | 7 in / 1 out | NrOfSlices:int32, Slicelength:int32, SelectSlice:int32, Pitch:frac32.s.map.pitch, Reverse:bool32.tgl (+1) | - / - | portable |
| rndTapDelaySt_m | 25 | - | axoloti-contrib: objects/sss/delay/rndTapDelaySt_m.axo | 4 in / 4 out | length:int32, random:bool32.mom, maximum:frac32.u.map, minimum:frac32.u.map, feed:frac32.u.map | 384 B / - | portable |
| sat ur hate 2 | 25 | - | axoloti-contrib: objects/sptnk/effect/sat ur hate 2.axo | 4 in / 2 out | shape:frac32.s.map, feed:frac32.s.map, tame:bool32.tgl, filter type:int32.hradio, pitch:frac32.s.map.pitch | - / - | portable |
| shaper 8 mod | 25 | wave shaper de 8 tramos con curva editable | axoloti-contrib: objects/rbrt/fx/shaper 8 mod.axo | 9 in / 1 out | p1:frac32.s.map, p2:frac32.s.map, p3:frac32.s.map, p4:frac32.s.map, p5:frac32.s.map (+3) | 32 B / - | portable |
| stChorus | 25 | - | axoloti-contrib: objects/sss/fx/stChorus.axo | 7 in / 4 out | rate:frac32.u.map, depth:frac32.u.map, pre:frac32.u.map, wet:frac32.s.map, dry:frac32.s.map (+1) | - / - | portable |
| distMix4 | 23 | - | axoloti-contrib: objects/sss/mix/distMix4.axo | 4 in / 1 out | gain1:frac32.u.map.squaregain, gain2:frac32.u.map.squaregain, gain3:frac32.u.map.squaregain, gain4:frac32.u.map.squaregain, center:frac32.s.map.pitch (+7) | - / - | portable |
| folderBip | 23 | - | axoloti-contrib: objects/sss/dist/folderBip.axo | 4 in / 1 out | clip:frac32.u.map, above:frac32.s.map, under:frac32.s.map, offset:frac32.s.map, rate:frac32.s.map.lfopitch (+1) | - / - | portable |
| wf_12Chorus | 23 | - | axoloti-contrib: objects/tiar/osc/wf12/wf_12Chorus.axo | 5 in / 1 out | rateA:frac32.s.map.lfopitch, depthA:frac32.u.map, rateB:frac32.s.map.lfopitch, depthB:frac32.u.map | 96 B / - | portable |
| compDelay | 22 | - | axoloti-contrib: objects/sss/delay/compDelay.axo | 10 in / 1 out | gainIn:frac32.u.map, tresh:frac32.u.map, ratio:frac32.u.map, expand:frac32.u.map, slope:frac32.u.map (+3) | - / 4.0 KB | desktop_only |
| crossDelay | 22 | - | axoloti-contrib: objects/sss/delay/crossDelay.axo | 11 in / 2 out | overwrite:int32.hradio, time1:frac32.u.map, read1:frac32.u.map, time2:frac32.u.map, read2:frac32.u.map (+6) | - / 4.0 KB | desktop_only |
| MSPPdelay | 22 | - | axoloti-contrib: objects/sss/delay/MSPPdelay.axo | 6 in / 3 out | predelay:frac32.u.map, diffPre:frac32.s.map, feedtime:frac32.u.map, diffFeed:frac32.s.map, AttMod:int32 (+2) | - / 4.0 KB | desktop_only |
| phaserST | 22 | - | axoloti-contrib: objects/sss/fx/phaserST.axo | 5 in / 2 out | rate:frac32.s.map.kpitch, depth:frac32.u.map, wet:frac32.u.map.gain, dry:frac32.u.map.gain, stages:int32 (+2) | - / 4.0 KB | desktop_only |
| roomdelay | 22 | - | axoloti-contrib: objects/sss/fx/roomdelay.axo | 9 in / 2 out | Cmix:frac32.u.map, Pmix:frac32.u.map, Emix:frac32.u.map, Rmix:frac32.u.map, order:int32 (+16) | 144 B / 4.0 KB | desktop_only |
| roomdelay | 22 | - | axoloti-contrib: objects/sss/MI/FX/roomdelay.axo | 9 in / 2 out | Cmix:frac32.u.map, Pmix:frac32.u.map, Emix:frac32.u.map, Rmix:frac32.u.map, order:int32 (+16) | 144 B / 4.0 KB | desktop_only |
| tappedDelay2 | 22 | - | axoloti-contrib: objects/sss/delay/tappedDelay2.axo | 8 in / 1 out | rst:bool32.mom, lp:frac32.s.map.pitch, hp:frac32.s.map.pitch, feed:frac32.s.map, res:frac32.s.map (+1) | 448 B / 4.0 KB | desktop_only |
| distmix3 | 21 | - | axoloti-contrib: objects/sss/mix/distmix3.axo | 3 in / 1 out | gain1:frac32.u.map.gain16, gain2:frac32.u.map.gain16, gain3:frac32.u.map.gain16, symmetry:frac32.u.map.gain, overall:frac32.u.map.gain (+1) | 44 B / - | portable |
| distribute4 | 21 | - | axoloti-contrib: objects/sss/math/distribute4.axo | 2 in / 4 out | select:frac32.u.map, width:frac32.u.map, slope:frac32.u.map | 16 B / - | portable |
| vocoderCombiner | 21 | - | axoloti-contrib: objects/sss/fx/vocoderCombiner.axo | 40 in / 1 out | rise:frac32.u.map, fall:frac32.u.map, volume:frac32.u.map | - / - | portable |
| waveshaper 16p f | 21 | - | axoloti-contrib: objects/sptnk/effect/waveshaper 16p f.axo | 5 in / 1 out | feed:frac32.s.map, pitch:frac32.s.map.pitch, chain:frac32.s.map | 136 B / - | portable |
| multiChorusSt | 20 | chorus estereo multicapa; el catalogo no tiene chorus | axoloti-contrib: objects/sss/fx/multiChorusSt.axo | 3 in / 2 out | rate:frac32.s.map.kpitch, mod:frac32.s.map.kpitch, FMW:frac32.s.map, drift:frac32.s.map, reset:bool32.mom (+10) | 512 B / 4.0 KB | desktop_only |
| swelldelay | 20 | - | axoloti-contrib: objects/sss/delay/swelldelay.axo | 4 in / 1 out | time:frac32.u.map, tailtime1:frac32.u.map, tailtime2:frac32.u.map, peak:frac32.u.map, x2:bool32.tgl (+1) | - / 4.0 KB | desktop_only |
| fold 1 | 19 | - | axoloti-contrib: objects/sptnk/effect/fold 1.axo | 4 in / 1 out | m:frac32.u.map, chain:frac32.s.map, feed:frac32.s.map | - / - | portable |
| fold 2 | 19 | - | axoloti-contrib: objects/sptnk/effect/fold 2.axo | 4 in / 1 out | m:frac32.u.map, chain:frac32.s.map, feed:frac32.s.map | - / - | portable |
| rndTapDelaySt2 | 19 | - | axoloti-contrib: objects/sss/delay/rndTapDelaySt2.axo | 2 in / 2 out | length:int32, random:bool32.mom, maximum:frac32.u.map, minimum:frac32.u.map | 512 B / - | portable |
| rndTapDelayStereoOut | 19 | - | axoloti-contrib: objects/sss/delay/rndTapDelayStereoOut.axo | 2 in / 2 out | length:int32, random:bool32.mom, maximum:frac32.u.map, minimum:frac32.u.map | 384 B / - | portable |
| multiChorus | 18 | - | axoloti-contrib: objects/sss/fx/multiChorus.axo | 3 in / 1 out | rate:frac32.s.map.kpitch, mod:frac32.s.map.kpitch, FMW:frac32.s.map, drift:frac32.s.map, reset:bool32.mom (+7) | 384 B / 4.0 KB | desktop_only |
| phaser1 | 18 | - | axoloti-contrib: objects/jaffa/fx/phaser1.axo | 3 in / 1 out | on:bool32.tgl, mix:frac32.u.map, feedback:frac32.u.map, freqa:frac32.u.map, freqb:frac32.u.map (+6) | - / 4.0 KB | desktop_only |
| reverb | 18 | reverb .axo con predelay, damping y mezcla: la base de la cola | axoloti-contrib: objects/sss/fx/reverb.axo | 2 in / 2 out | predelay:frac32.u.map, feed:frac32.s.map, damp:frac32.s.map.pitch, wet:frac32.s.map, stackwrite:int32 (+1) | 128 B / 4.0 KB | desktop_only |
| shimmerDelaySt | 18 | delay con shimmer (octava arriba en el lazo) | axoloti-contrib: objects/sss/delay/shimmerDelaySt.axo | 2 in / 2 out | rate:frac32.s.map.pitch, feed:frac32.u.map, slope:frac32.u.map, depth:frac32.u.map, spread:frac32.u.map (+4) | - / 4.0 KB | desktop_only |
| tappedDelay | 18 | - | axoloti-contrib: objects/sss/delay/tappedDelay.axo | 6 in / 1 out | rst:bool32.mom, cutoff:frac32.s.map.pitch, feed:frac32.s.map | 320 B / 4.0 KB | desktop_only |
| HQ_PitchedDelay | 17 | - | axoloti-contrib: objects/sss/delay/HQ_PitchedDelay.axo | 6 in / 1 out | MinimumLength:int32 | - / - | portable |
| pitchshifterHQ | 17 | - | axoloti-contrib: objects/sss/fx/pitchshifterHQ.axo | 5 in / 1 out | MinimumLength:int32 | - / - | portable |
| quadist | 17 | - | axoloti-contrib: objects/sss/dist/quadist.axo | 1 in / 1 out | gain:frac32.u.map.squaregain, shape:frac32.u.map.gain, tube:frac32.u.map.gain, soft:frac32.u.map.gain, attenuate:frac32.u.map.gain | - / - | portable |
| saturatorSt | 17 | - | axoloti-contrib: objects/sss/dist/saturatorSt.axo | 2 in / 2 out | amp:frac32.u.map.gain16, strength:frac32.u.map, max:frac32.u.map | - / - | portable |
| shaper 16 | 17 | - | axoloti-contrib: objects/rbrt/fx/shaper 16.axo | 1 in / 1 out | b0:frac32.s.mapvsl, b1:frac32.s.mapvsl, b2:frac32.s.mapvsl, b3:frac32.s.mapvsl, b4:frac32.s.mapvsl (+11) | 64 B / - | portable |
| shaper 16 sin | 17 | - | axoloti-contrib: objects/rbrt/testing/shaper 16 sin.axo | 1 in / 1 out | b0:frac32.s.mapvsl, b1:frac32.s.mapvsl, b2:frac32.s.mapvsl, b3:frac32.s.mapvsl, b4:frac32.s.mapvsl (+11) | 64 B / - | portable |
| shaper 8 | 17 | - | axoloti-contrib: objects/rbrt/fx/shaper 8.axo | 1 in / 1 out | p1:frac32.s.map, p2:frac32.s.map, p3:frac32.s.map, p4:frac32.s.map, p5:frac32.s.map (+3) | 32 B / - | portable |
| stepseq_4_pitch | 17 | - | axoloti-contrib: objects/drj/seq/stepseq_16_pitch.axo | 1 in / 2 out | p1:frac32.s.map.pitch, p2:frac32.s.map.pitch, p3:frac32.s.map.pitch, p4:frac32.s.map.pitch | - / - | portable |
| hrmDelay | 16 | - | axoloti-contrib: objects/sss/delay/hrmDelay.axo | 2 in / 1 out | mult:frac32.u.map, div:frac32.u.map, hrm:frac32.s.map, feed:frac32.u.map, damp:frac32.s.map.pitch (+1) | - / 4.0 KB | desktop_only |
| 11XShaper | 15 | - | axoloti-contrib: objects/sss/osc/11XShaper.axo | 21 in / 1 out | - | - / - | portable |
| audio2pitchfreq | 15 | - | axoloti-contrib: objects/sss/conv/audio2pitchfreq.axo | 1 in / 3 out | damp:frac32.s.map.pitch, avg:int32 | 4.0 KB / - | portable |
| pitchshifter2 | 15 | - | axoloti-contrib: objects/sss/fx/pitchshifter2.axo | 5 in / 2 out | - | - / - | portable |
| pitchshifterAA | 15 | - | axoloti-contrib: objects/sss/fx/pitchshifterAA.axo | 4 in / 1 out | freq:frac32.s.map.pitch | - / - | portable |
| sat fat | 15 | - | axoloti-contrib: objects/rbrt/fx/sat fat.axo | 2 in / 1 out | drive:frac32.u.map, fat:int32.hradio, smooth:bool32.tgl | - / - | portable |
| sat ur hate | 15 | - | axoloti-contrib: objects/sptnk/effect/sat ur hate.axo | 1 in / 1 out | feed:frac32.u.map, filter:frac32.s.map.pitch, postfilter:bool32.tgl, highpass:bool32.tgl | - / - | portable |
| scaleChord7 | 15 | - | axoloti-contrib: objects/sss/harmony/scaleChord7.axo | 8 in / 4 out | - | 268 B / - | portable |
| vocoderAudio | 15 | - | axoloti-contrib: objects/sss/fx/vocoderAudio.axo | 1 in / 20 out | - | 400 B / - | portable |
| vocoderFollow | 15 | - | axoloti-contrib: objects/sss/fx/vocoderFollow.axo | 1 in / 20 out | - | 400 B / - | portable |
| vosimShaper | 15 | - | axoloti-contrib: objects/sss/osc/vosimShaper.axo | 11 in / 1 out | - | - / - | portable |
| graindelay | 14 | - | axoloti-contrib: objects/jt/granular/graindelay.axo | 3 in / 2 out | delay:frac32.u.map, spread:frac32.u.map | - / 4.0 KB | desktop_only |
| rottenDelay | 14 | - | axoloti-contrib: objects/sss/delay/rottenDelay.axo | 1 in / 1 out | time:frac32.u.map, feedback:frac32.s.map, damp:frac32.s.map.pitch, rate:int32, bits:int32 (+2) | - / 4.0 KB | desktop_only |
| audio2pitch | 13 | - | axoloti-contrib: objects/sss/conv/audio2pitch.axo | 1 in / 3 out | base:int32 | - / - | portable |
| phaser_HQ | 13 | - | axoloti-contrib: objects/sss/fx/phaser_HQ.axo | 2 in / 2 out | rate:frac32.s.map.kpitch | - / - | portable |
| pitch-randomizer | 13 | - | axoloti-contrib: objects/jv/conv/pitch-randomizer.axo | 2 in / 1 out | mode:int32.hradio, chance:int32 | - / - | portable |
| saturator | 13 | - | axoloti-contrib: objects/sss/dist/saturator.axo | 1 in / 1 out | amp:frac32.u.map.gain16, strength:frac32.u.map, max:frac32.u.map | - / - | portable |
| waveshaper 16p | 13 | - | axoloti-contrib: objects/sptnk/effect/waveshaper 16p.axo | 3 in / 1 out | feed:frac32.s.map | 136 B / - | portable |
| rev2~ | 12 | reverb de Pure Data; segunda topologia de cola para comparar | pure-data: extra/rev2~.pd | 6 senal | - | - / 640.0 KB | puredata |
| rev3~ | 12 | - | pure-data: extra/rev3~.pd | 18 senal | - | - / 1280.0 KB | puredata |
| taildelay | 12 | - | axoloti-contrib: objects/sss/delay/taildelay.axo | 3 in / 1 out | time:frac32.u.map, tailtime:frac32.u.map | - / 4.0 KB | desktop_only |
| sat | 11 | - | axoloti-contrib: objects/rbrt/fx/sat.axo | 2 in / 1 out | drive:frac32.u.map | - / - | portable |
| RanDelay | 10 | - | axoloti-contrib: objects/tiar/fx/RanDelay.axo | 1 in / 2 out | minRate:frac32.u.map, maxRate:frac32.u.map | - / 4.0 KB | desktop_only |
| fold | 9 | - | axoloti-contrib: objects/tiar/dist/fold.axo | 1 in / 1 out | gain:frac32.u.map | - / - | portable |
| freq2pitch | 9 | - | axoloti-contrib: objects/sss/conv/freq2pitch.axo | 1 in / 1 out | lfo:bool32.tgl | - / - | portable |
| pulse delay | 9 | - | axoloti-contrib: objects/rbrt/control/pulse delay.axo | 2 in / 1 out | - | - / - | portable |
| rev1~ | 9 | - | pure-data: extra/rev1~.pd | 3 senal | - | - / - | puredata |
| sine dist window | 9 | - | axoloti-contrib: objects/sptnk/math/sine dist window.axo | 1 in / 1 out | size:frac32.u.map | - / - | portable |
| kdelay | 7 | - | axoloti-contrib: objects/rbrt/control/kdelay.axo | 1 in / 1 out | - | - / - | portable |
| pitch2khz | 7 | - | axoloti-contrib: objects/sss/conv/pitch2khz.axo | 1 in / 1 out | - | - / - | portable |
| SRfold | 7 | - | axoloti-contrib: objects/sss/dist/SRfold.axo | 1 in / 1 out | - | - / - | portable |
| delay write kt ms | 6 | - | axoloti-contrib: objects/oscar/delay/delay write kt ms.axo | 1 in / 2 out | - | - / 4.0 KB | desktop_only |
| delay write kt sec | 6 | - | axoloti-contrib: objects/phi/delay/delay write kt sec.axo | 1 in / 2 out | - | - / 4.0 KB | desktop_only |
| delay write ms out | 4 | - | axoloti-contrib: objects/phi/delay/delay write ms out.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |
| delay write pow out | 4 | - | axoloti-contrib: objects/phi/delay/delay write pow out.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |
| delay write sdram kticks | 4 | - | axoloti-contrib: objects/phi/delay/delay write sdram kticks.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |
| fixedDelay | 4 | - | axoloti-contrib: objects/tiar/delay/fixedDelay.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |
| pitchfifth | 4 | - | axoloti-contrib: objects/tiar/fx/PitchFifth.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |
| pitchoct | 4 | - | axoloti-contrib: objects/tiar/fx/PitchOct.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |
| pitchX3 | 4 | - | axoloti-contrib: objects/tiar/fx/PitchX3.axo | 1 in / 1 out | - | - / 4.0 KB | desktop_only |

## Inventario: Secuenciadores / Euclideos / Logica (84, por score)

| Objeto | Score | Motivo | Fuente | Puertos | Parametros | SRAM / SDRAM | Perfil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 4chanceSeq | 25 | - | axoloti-contrib: objects/sss/sel/4chanceSeq.axo | 6 in / 6 out | 1:int2x16, 2:int2x16, 3:int2x16, 4:int2x16, white:frac32.u.map (+3) | 32 B / - | portable |
| gateSpreaderExp | 25 | reparte gates con densidad: variacion ritmica sobre un pulso | axoloti-contrib: objects/sss/patt/gateSpreaderExp.axo | 5 in / 9 out | generate:bool32.mom, gates:int32, qnt:int32, start:int32, div:int32 (+10) | 284 B / - | portable |
| polymodeGateGenerator | 25 | - | axoloti-contrib: objects/sss/seq/polymodeGateGenerator.axo | 13 in / 2 out | i0:int32.mini, i1:int32.mini, i2:int32.mini, i3:int32.mini, i4:int32.mini (+27) | 32 B / - | portable |
| seq_clk_sync | 25 | - | axoloti-contrib: objects/drj/seq/seq_clk_sync.axo | 13 in / 5 out | clockdiv:int32, miditransport:bool32.tgl, tempo:frac32.s.map.lfopitch, gatelength:frac32.u.map.ratio, seqlength:int32 | - / - | portable |
| smthRotSeq | 25 | - | axoloti-contrib: objects/sss/mux/smthRotSeq.axo | 9 in / 8 out | output:int32.vradio, i0:bool32.mom, i1:bool32.mom, i2:bool32.mom, i3:bool32.mom (+4) | 200 B / - | portable |
| tonnetzSeq | 25 | secuenciador armonico (tonnetz); ningun modulo actual lo cubre | axoloti-contrib: objects/sss/harmony/tonnetzSeq.axo | 14 in / 8 out | P:bool32.tgl, L:bool32.tgl, R:bool32.tgl, N:bool32.tgl, S:bool32.tgl (+13) | 36 B / - | portable |
| clock auto | 23 | - | axoloti-contrib: objects/matroe/midi/clock auto.axo | 3 in / 3 out | onA:bool32.tgl, onB:bool32.tgl, onC:bool32.tgl, onD:bool32.tgl | - / - | portable |
| gateFiller | 23 | rellena gates por paso; variacion euclidea | axoloti-contrib: objects/sss/patt/gateFiller.axo | 4 in / 1 out | filled:frac32.u.map, quant1:int32, fit:frac32.u.map, start:frac32.u.map, step:frac32.u.map (+2) | - / - | portable |
| seq_sync_slave | 23 | - | axoloti-contrib: objects/drj/seq/seq_sync_slave.axo | 6 in / 5 out | clockdiv:int32, steps:int32, swing:int32, gate:int32 | - / - | portable |
| stepseq_4_switch | 23 | - | axoloti-contrib: objects/drj/seq/stepseq_16_switch.axo | 5 in / 6 out | s1:bool32.tgl, s2:bool32.tgl, s3:bool32.tgl, s4:bool32.tgl | - / - | portable |
| 64stp_4ch_Prst_Seq | 22 | secuenciador de 64 pasos y 4 canales con presets (reserva SDRAM) | axoloti-contrib: objects/sss/seq/64stp_4ch_Prst_Seq.axo | 5 in / 6 out | channel:int32.hradio, preset:int32, barlength:int32, selectbar:int32.hradio, bars:int32 | - / 4.0 KB | desktop_only |
| 8chanceSeq | 22 | - | axoloti-contrib: objects/sss/sel/8chanceSeq.axo | 5 in / 8 out | 1:int2x16, 2:int2x16, 3:int2x16, 4:int2x16, 5:int2x16 (+10) | 48 B / 4.0 KB | desktop_only |
| rndWeightSeq | 22 | - | axoloti-contrib: objects/sss/patt/rndWeightSeq.axo | 4 in / 5 out | b0:frac32.u.mapvsl, b1:frac32.u.mapvsl, b2:frac32.u.mapvsl, b3:frac32.u.mapvsl, b4:frac32.u.mapvsl (+29) | 1.1 KB / 4.5 KB | desktop_only |
| shufflingGateSequencer | 22 | - | axoloti-contrib: objects/sss/seq/shufflingGateSequencer.axo | 16 in / 8 out | b1:int2x16, b2:int2x16, b3:int2x16, b4:int2x16, chance0:frac32.s.map (+21) | 4.3 KB / 17.0 KB | desktop_only |
| weightedSeqQuneo | 22 | - | axoloti-contrib: objects/sss/patt/weightedSeqQuneo.axo | 4 in / 7 out | o1:bool32.tgl, o2:bool32.tgl, p1:bool32.tgl, p2:bool32.tgl, save:bool32.tgl (+9) | 176 B / 4.0 KB | desktop_only |
| Dynamic Counter 1 | 21 | - | axoloti-contrib: objects/gav/Logic/Dynamic Counter 1.axo | 3 in / 1 out | numstage:int32.hradio, p0:int32, p1:int32, p2:int32, p3:int32 (+6) | 32 B / - | portable |
| gateSpreader | 21 | - | axoloti-contrib: objects/sss/patt/gateSpreader.axo | 4 in / 2 out | generate:bool32.mom, gates:int32, qnt:int32 | 136 B / - | portable |
| rndEuclidPatt | 21 | patrones euclideos con anchura y repeticion aleatorias | axoloti-contrib: objects/sss/patt/rndEuclidPatt.axo | 3 in / 1 out | rand:bool32.mom, width:frac32.s.map, repeat1:frac32.u.map, Rwidth1:frac32.s.map, repeat2:frac32.u.map (+5) | 512 B / - | portable |
| seq_clk | 21 | - | axoloti-contrib: objects/drj/seq/seq_clk.axo | 8 in / 4 out | tempo:frac32.s.map.lfopitch, gatelength:frac32.u.map.ratio, seqlength:int32 | - / - | portable |
| sequencer tb303 | 21 | - | axoloti-contrib: objects/phi/seq/sequencer tb303.axo | 5 in / 5 out | o:int2x16, g:int2x16, s:bin16 | - / - | portable |
| clockswing3 | 19 | - | axoloti-contrib: objects/sss/seq/clockswing3.axo | 3 in / 1 out | swing:int32, repeat:int32, range:int32, in:frac32.u.map | 256 B / - | portable |
| euclid | 19 | - | axoloti-contrib: objects/sss/seq/euclid.axo | 2 in / 1 out | start1:int32, step1:frac32.u.map, ratio1:frac32.u.map, steps:frac32.u.map, countmax:int32 (+1) | 4.0 KB / - | portable |
| gateburst | 19 | - | axoloti-contrib: objects/sss/patt/gateburst.axo | 3 in / 1 out | length:int32, chance:frac32.u.map, max:int32, min:int32 | 256 B / - | portable |
| sRndEuclidPatt | 19 | euclideo con semilla; variacion reproducible | axoloti-contrib: objects/sss/patt/sRndEuclidPatt.axo | 3 in / 1 out | rand:bool32.mom, width1:frac32.s.map, repeat:frac32.u.map, width2:frac32.s.map | 512 B / - | portable |
| TESeq | 19 | - | axoloti-contrib: objects/gao/seq/TESeq.axo | 1 in / 3 out | random:frac32.u.map, rotation:int32, length:int32, hits:int32 | - / - | portable |
| clock out dual | 17 | - | axoloti-contrib: objects/sptnk/sequencer/clock out dual.axo | 2 in / 3 out | bpm:frac32.u.map, secondary:bool32.tgl | - / - | portable |
| counter2_init_start | 17 | - | axoloti-contrib: objects/djrm/logic/counter2_init_start.axo | 3 in / 2 out | maximum:int32, init:int32 | - / - | portable |
| euclid length out | 17 | - | axoloti-contrib: objects/sptnk/sequencer/euclid length out.axo | 2 in / 3 out | notes:int32, length:int32 | 248 B / - | portable |
| GateRndPattern | 17 | - | axoloti-contrib: objects/sss/patt/GateRndPattern.axo | 3 in / 1 out | rand:bool32.mom, chance:frac32.u.map, repeat:frac32.u.map | 512 B / - | portable |
| stepseq_4_b | 17 | - | axoloti-contrib: objects/drj/seq/stepseq_16_b.axo | 1 in / 2 out | v1:frac32.s.map, v2:frac32.s.map, v3:frac32.s.map, v4:frac32.s.map | - / - | portable |
| stepseq_4_u | 17 | - | axoloti-contrib: objects/drj/seq/stepseq_16_u.axo | 1 in / 2 out | v1:frac32.u.map, v2:frac32.u.map, v3:frac32.u.map, v4:frac32.u.map | - / - | portable |
| triggerindex 16 | 17 | - | axoloti-contrib: objects/lokki/math/triggerindex 16.axo | 16 in / 1 out | indexlatch:bool32.tgl | - / - | portable |
| triggerindex 4 | 17 | - | axoloti-contrib: objects/lokki/math/triggerindex 4.axo | 4 in / 2 out | indexlatch:bool32.tgl | - / - | portable |
| triggerindex 8 | 17 | - | axoloti-contrib: objects/lokki/math/triggerindex 8.axo | 8 in / 1 out | indexlatch:bool32.tgl | - / - | portable |
| clock receive | 15 | - | axoloti-contrib: objects/matroe/midi looper/clock receive.axo | 1 in / 10 out | - | - / - | portable |
| Clock2Timing | 15 | - | axoloti-contrib: objects/sss/timers/Clock2Timing.axo | 2 in / 7 out | - | - / - | portable |
| Clock2Timing2 | 15 | - | axoloti-contrib: objects/sss/timers/Clock2Timing2.axo | 3 in / 4 out | - | 20 B / - | portable |
| clockswing2 | 15 | - | axoloti-contrib: objects/sss/seq/clockswing2.axo | 3 in / 1 out | swing:int32, repeat:int32 | 256 B / - | portable |
| counter maxshift | 15 | - | axoloti-contrib: objects/phi/logic/counter maxshift.axo | 4 in / 2 out | - | - / - | portable |
| counter minmax | 15 | - | axoloti-contrib: objects/phi/logic/counter minmax.axo | 4 in / 3 out | - | - / - | portable |
| counter r2i | 15 | - | axoloti-contrib: objects/rbrt/control/counter r2i.axo | 3 in / 2 out | maximum:int32 | - / - | portable |
| counter3 | 15 | - | axoloti-contrib: objects/phi/logic/counter3.axo | 3 in / 2 out | maximum:int32 | - / - | portable |
| counter3 max | 15 | - | axoloti-contrib: objects/phi/logic/counter3 max.axo | 4 in / 2 out | - | - / - | portable |
| counter3 minmax | 15 | - | axoloti-contrib: objects/phi/logic/counter3 minmax.axo | 5 in / 3 out | - | - / - | portable |
| divremcGates | 15 | - | axoloti-contrib: objects/sss/math/divremcGates.axo | 4 in / 4 out | - | - / - | portable |
| euclid | 15 | euclideo canonico con notas y silencios por entrada | axoloti-contrib: objects/sptnk/sequencer/euclid.axo | 2 in / 2 out | notes:int32, rests:int32 | 512 B / - | portable |
| euclid length | 15 | - | axoloti-contrib: objects/sptnk/sequencer/euclid length.axo | 2 in / 2 out | notes:int32, length:int32 | 512 B / - | portable |
| euclid live | 15 | - | axoloti-contrib: objects/sptnk/beta/euclid live.axo | 4 in / 2 out | - | 512 B / - | portable |
| gateEuclid | 15 | - | axoloti-contrib: objects/sss/patt/gateEuclid.axo | 8 in / 8 out | - | - / - | portable |
| seqrec32 | 15 | - | axoloti-contrib: objects/ptttr/seq/seqrec32.axo | 5 in / 1 out | - | 128 B / - | portable |
| seqrec64 | 15 | - | axoloti-contrib: objects/ptttr/seq/seqrec64.axo | 5 in / 1 out | - | 256 B / - | portable |
| turing | 15 | registro de desplazamiento Turing: melodia que repite y muta | axoloti-contrib: objects/gao/seq/turing.axo | 4 in / 4 out | - | - / - | portable |
| wolfram_seq | 15 | - | axoloti-contrib: objects/jls/seq/wolfram_seq.axo | 3 in / 9 out | - | 32 B / - | portable |
| clockswing | 13 | - | axoloti-contrib: objects/sss/seq/clockswing.axo | 3 in / 1 out | swing:int32 | 256 B / - | portable |
| counter i | 13 | - | axoloti-contrib: objects/phi/logic/counter i.axo | 3 in / 2 out | - | - / - | portable |
| counter2 | 13 | - | axoloti-contrib: objects/sss/logic/counter2.axo | 2 in / 2 out | maximum:int32 | - / - | portable |
| counter3 | 13 | - | axoloti-contrib: objects/sss/logic/counter3.axo | 3 in / 2 out | - | - / - | portable |
| euclidSeq | 13 | - | axoloti-contrib: objects/gao/seq/euclidSeq.axo | 1 in / 1 out | rotation:int32, length:int32, hits:int32 | - / - | portable |
| euclidToggle | 13 | - | axoloti-contrib: objects/sss/patt/euclidToggle.axo | 1 in / 1 out | denom1:int32, denom2:int32, denom3:int32 | - / - | portable |
| gatePart2 | 13 | - | axoloti-contrib: objects/sss/math/gatePart2.axo | 2 in / 1 out | length:frac32.u.map, start:frac32.u.map | - / - | portable |
| lorenz_gate | 13 | - | axoloti-contrib: objects/jls/logic/lorenz_gate.axo | 2 in / 3 out | - | - / - | portable |
| peuclid_seq | 13 | - | axoloti-contrib: objects/jls/seq/peuclid_seq.axo | 3 in / 2 out | - | - / - | portable |
| sample_hold_gate | 13 | - | axoloti-contrib: objects/jls/logic/sample_hold_gate.axo | 2 in / 3 out | - | - / - | portable |
| trigger 4 | 13 | - | axoloti-contrib: objects/rbrt/control/trigger 4.axo | 1 in / 4 out | - | - / - | portable |
| baseq | 12 | - | axoloti-contrib: objects/sss/seq/baseq.axo | 28 in / 9 out | - | 36 B / 4.0 KB | desktop_only |
| dualEuclid | 11 | - | axoloti-contrib: objects/sss/patt/dualEuclid.axo | 1 in / 1 out | denom1:int32, denom2:int32 | - / - | portable |
| gatePart | 11 | - | axoloti-contrib: objects/sss/math/gatePart.axo | 2 in / 1 out | length:frac32.u.map | - / - | portable |
| structure_seq | 11 | - | axoloti-contrib: objects/jls/seq/structure_seq.axo | 3 in / 1 out | - | 1.0 KB / - | portable |
| TM185Seq | 11 | - | axoloti-contrib: objects/gao/seq/TM185Seq.axo | 1 in / 2 out | random:frac32.u.map | - / - | portable |
| %gate | 9 | - | axoloti-contrib: objects/phi/prob/%gate.axo | 1 in / 1 out | prob:frac32.s.map | - / - | portable |
| %gate d | 9 | - | axoloti-contrib: objects/phi/prob/%gate d.axo | 1 in / 1 out | prob:frac32.s.map | - / - | portable |
| Basic Counter | 9 | - | axoloti-contrib: objects/phi/logic/Basic Counter.axo | 1 in / 1 out | maximum:int32 | - / - | portable |
| gate a | 9 | - | axoloti-contrib: objects/rbrt/control/gate a.axo | 2 in / 1 out | - | - / - | portable |
| gate f | 9 | - | axoloti-contrib: objects/rbrt/control/gate f.axo | 2 in / 1 out | - | - / - | portable |
| gate i | 9 | - | axoloti-contrib: objects/rbrt/control/gate i.axo | 2 in / 1 out | - | - / - | portable |
| gate_hold | 9 | - | axoloti-contrib: objects/rbrt/control/gate_hold.axo | 2 in / 1 out | - | - / - | portable |
| gate_hold_i | 9 | - | axoloti-contrib: objects/rbrt/control/gate_hold_i.axo | 2 in / 1 out | - | - / - | portable |
| lfsrburstMod | 9 | - | axoloti-contrib: objects/sss/pulse/lfsrburstMod.axo | 1 in / 1 out | p1:frac32.u.map | - / - | portable |
| neuron_gate | 9 | - | axoloti-contrib: objects/jls/logic/neuron_gate.axo | 2 in / 1 out | - | 64 B / - | portable |
| sinseq | 9 | - | axoloti-contrib: objects/tiar/noise/sinseq1.axo | 1 in / 1 out | pitch:frac32.s.map.pitch | 72 B / - | portable |
| trigger 2 | 9 | - | axoloti-contrib: objects/rbrt/control/trigger 2.axo | 1 in / 2 out | - | - / - | portable |
| clocker | 7 | - | axoloti-contrib: objects/rbrt/control/clocker.axo | 1 in / 1 out | - | - / - | portable |
| divider | 7 | - | axoloti-contrib: objects/lokki/octaver/divider.axo | 1 in / 1 out | - | - / - | portable |
| logistic_gate | 7 | - | axoloti-contrib: objects/jls/logic/logistic_gate.axo | 1 in / 1 out | - | - / - | portable |

## Primer lote (orden de porte)

Elegidos a mano por tema; la tabla va en el orden en que se portarian. El fichero ancla cada entrada y el motivo dice por que esta.

| # | Objeto | Tema | Fuente | Motivo |
| --- | --- | --- | --- | --- |
| 1 | braidsA | braids | axoloti-contrib: objects/sss/MI/braidsA.axo | banco Braids: el motor de sintesis macro mas completo de las fuentes |
| 2 | physical_model_bar | fisico | axoloti-contrib: objects/hug/physical_model_bar.axo | barra modal fisica; cuerpos resonantes que el catalogo no tiene |
| 3 | KarplusStrong2 | cuerda | axoloti-contrib: objects/sss/delay/KarplusStrong2.axo | cuerda pulsada Karplus-Strong con dos excitadores |
| 4 | string | cuerda | axoloti-contrib: objects/sss/delay/string.axo | cuerda con filtro en el lazo; contrasta con KarplusStrong2 |
| 5 | turing | turing | axoloti-contrib: objects/gao/seq/turing.axo | registro de desplazamiento Turing: melodia que repite y muta |
| 6 | euclid | euclid | axoloti-contrib: objects/sptnk/sequencer/euclid.axo | euclideo canonico con notas y silencios por entrada |
| 7 | rndEuclidPatt | euclid | axoloti-contrib: objects/sss/patt/rndEuclidPatt.axo | patrones euclideos con anchura y repeticion aleatorias |
| 8 | gateSpreaderExp | euclid | axoloti-contrib: objects/sss/patt/gateSpreaderExp.axo | reparte gates con densidad: variacion ritmica sobre un pulso |
| 9 | anaKick | percusion | axoloti-contrib: objects/sss/edrum/anaKick.axo | bombo analogico: la fuente de kick mas directa del contrib |
| 10 | BD3 | percusion | axoloti-contrib: objects/sss/edrum/BD3.axo | bombo 808 de tres parametros; base del banco de percusion |
| 11 | DR0 | percusion | axoloti-contrib: objects/sss/edrum/DR0.axo | bombo corto de caja de ritmos |
| 12 | CY3 | percusion | axoloti-contrib: objects/sss/edrum/CY3.axo | platillo: unico metalico de las fuentes |
| 13 | reverb | reverb | axoloti-contrib: objects/sss/fx/reverb.axo | reverb .axo con predelay, damping y mezcla: la base de la cola |
| 14 | rev2~ | reverb | pure-data: extra/rev2~.pd | reverb de Pure Data; segunda topologia de cola para comparar |
| 15 | multiChorusSt | chorus | axoloti-contrib: objects/sss/fx/multiChorusSt.axo | chorus estereo multicapa; el catalogo no tiene chorus |
| 16 | phaser_32_mod | phaser | axoloti-contrib: objects/drj/fx/phaser.axo | phaser de 32 etapas modulado |

## Seleccion curada

Sale de `CURATED` en `scripts/curated_candidates.mjs`: cada objeto esta por su motivo, no por puntuacion. El score no elige la seleccion, solo ordena la tabla de inventario, que no recorta nada.

| Objeto | Categoria | Fuente | Motivo |
| --- | --- | --- | --- |
| braidsA | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/MI/braidsA.axo | banco Braids: el motor de sintesis macro mas completo de las fuentes |
| physical_model_bar | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/hug/physical_model_bar.axo | barra modal fisica; cuerpos resonantes que el catalogo no tiene |
| KarplusStrong2 | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/delay/KarplusStrong2.axo | cuerda pulsada Karplus-Strong con dos excitadores |
| string | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/delay/string.axo | cuerda con filtro en el lazo; contrasta con KarplusStrong2 |
| turing | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/gao/seq/turing.axo | registro de desplazamiento Turing: melodia que repite y muta |
| euclid | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sptnk/sequencer/euclid.axo | euclideo canonico con notas y silencios por entrada |
| rndEuclidPatt | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sss/patt/rndEuclidPatt.axo | patrones euclideos con anchura y repeticion aleatorias |
| gateSpreaderExp | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sss/patt/gateSpreaderExp.axo | reparte gates con densidad: variacion ritmica sobre un pulso |
| anaKick | Percusion | axoloti-contrib: objects/sss/edrum/anaKick.axo | bombo analogico: la fuente de kick mas directa del contrib |
| BD3 | Percusion | axoloti-contrib: objects/sss/edrum/BD3.axo | bombo 808 de tres parametros; base del banco de percusion |
| DR0 | Percusion | axoloti-contrib: objects/sss/edrum/DR0.axo | bombo corto de caja de ritmos |
| CY3 | Percusion | axoloti-contrib: objects/sss/edrum/CY3.axo | platillo: unico metalico de las fuentes |
| reverb | FX / Reverb / Delay | axoloti-contrib: objects/sss/fx/reverb.axo | reverb .axo con predelay, damping y mezcla: la base de la cola |
| rev2~ | FX / Reverb / Delay | pure-data: extra/rev2~.pd | reverb de Pure Data; segunda topologia de cola para comparar |
| multiChorusSt | FX / Reverb / Delay | axoloti-contrib: objects/sss/fx/multiChorusSt.axo | chorus estereo multicapa; el catalogo no tiene chorus |
| phaser_32_mod | FX / Reverb / Delay | axoloti-contrib: objects/drj/fx/phaser.axo | phaser de 32 etapas modulado |
| 2Dtablemorph | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/2Dtablemorph.axo | morphing de tabla en 2D: variante de wavetable que no esta en el catalogo |
| 1coreModOSC | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/osc/1coreModOSC.axo | oscilador modulado de un nucleo; FM interna minima |
| 2coreModOsc | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/osc/2coreModOsc.axo | dos nucleos modulados: mas profundidad que 1coreModOSC |
| 2DdualOsc | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/osc/2DdualOsc.axo | dos osciladores con morphing 2D y detune |
| guitarDualOsc | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/osc/guitarDualOsc.axo | doble oscilador afinado para guitarra; referencia de detune |
| guitarDualOscV | Osciladores / Braids / Modelado fisico | axoloti-contrib: objects/sss/osc/guitarDualOscV.axo | variante con vibrato del doble de guitarra |
| kickCalc2 | Percusion | axoloti-contrib: objects/sss/math/kickCalc2.axo | calculadora de kick; envolventes reutilizables por otros bombos |
| kick drum | Percusion | axoloti-contrib: objects/sptnk/edrum/kick drum.axo | variante de kick con puertos de control; alternativa a DR0 y BD3 |
| multiladder | Filtros | axoloti-contrib: objects/sss/filter/multiladder.axo | ladder de varias etapas; caracter que el SVF no da |
| trippleComb | Filtros | axoloti-contrib: objects/sss/filter/trippleComb.axo | triple comb; color de resonancia que el comb simple no da |
| 2facedFilter | Filtros | axoloti-contrib: objects/sss/filter/2facedFilter.axo | filtro con dos caras LP/HP conmutables |
| combinor | Filtros | axoloti-contrib: objects/sss/filter/combinor.axo | comb con mezcla dry/wet; base para resonadores |
| complexDualSVF | Filtros | axoloti-contrib: objects/sss/filter/complexDualSVF.axo | SVF dual; variante estereo del SVF simple |
| resonatorP | Filtros | axoloti-contrib: objects/sss/filter/resonatorP.axo | resonador de polo; cuerpos resonantes |
| bppSVF | Filtros | axoloti-contrib: objects/sss/filter/bppSVF.axo | SVF bandpass/peaking; respuesta que el ladder no cubre |
| delayModPing | FX / Reverb / Delay | axoloti-contrib: objects/sss/delay/delayModPing.axo | delay modulado ping-pong; el catalogo no tiene delay |
| shaper 8 mod | FX / Reverb / Delay | axoloti-contrib: objects/rbrt/fx/shaper 8 mod.axo | wave shaper de 8 tramos con curva editable |
| granular player 1 | FX / Reverb / Delay | axoloti-contrib: objects/sptnk/table/granular player 1.axo | granulador basico; unica via granular de las fuentes |
| shimmerDelaySt | FX / Reverb / Delay | axoloti-contrib: objects/sss/delay/shimmerDelaySt.axo | delay con shimmer (octava arriba en el lazo) |
| tonnetzSeq | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sss/harmony/tonnetzSeq.axo | secuenciador armonico (tonnetz); ningun modulo actual lo cubre |
| gateFiller | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sss/patt/gateFiller.axo | rellena gates por paso; variacion euclidea |
| sRndEuclidPatt | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sss/patt/sRndEuclidPatt.axo | euclideo con semilla; variacion reproducible |
| 64stp_4ch_Prst_Seq | Secuenciadores / Euclideos / Logica | axoloti-contrib: objects/sss/seq/64stp_4ch_Prst_Seq.axo | secuenciador de 64 pasos y 4 canales con presets (reserva SDRAM) |

## Revisados y descartados a mano

| Objeto | Motivo |
| --- | --- |
| smthRotSeq | utilidad de routing: no aporta DSP |
| dirtSVF | SVF ya cubierto por el catalogo; antes entraba por empate de puntuacion |

## Como leer la tabla

- Los .axo son objetos de Ksoloti: se pueden portar reescribiendo su DSP en C++ del motor compartido.
- Los externos y abstracciones de Pure Data marcan ideas de algoritmo (rev1-3, hilbert, bonk, sigmund), no codigo reutilizable directo.
- Un `desktop_only` reserva memoria dinamica: en WebAssembly hay que acotar el buffer antes de portarlo.
- Percusion: en las fuentes solo hay bombos, DR0/CY3 y calculadores de kick; no existen snare ni clap dedicados.
