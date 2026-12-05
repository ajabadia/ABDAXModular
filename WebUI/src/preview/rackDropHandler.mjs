/**
 * Drag & Drop sobre el rack: solo aporta el anillo de zona activa y delega el enrutado en
 * el pipeline unico (fileDropPipeline.mjs), compartido con el stage y con "Archivo -> Abrir".
 */
import { createFileDropPipeline, detectDropFormat } from './fileDropPipeline.mjs';

// Se reexporta para no romper a quien ya lo importaba desde aqui.
export { detectDropFormat };

export function createRackDropHandler(options = {}) {
  const pipeline = createFileDropPipeline(options);
  return { bind: (mountEl) => pipeline.bindDropTarget(mountEl), handleFiles: pipeline.handleFiles };
}
