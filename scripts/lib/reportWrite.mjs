// Escritura y comprobacion de documentos generados (informes con cifras).
// El script escribe el documento; con --check falla si esta desactualizado.
import fs from 'node:fs';
import path from 'node:path';

const relative = (file) => path.relative(process.cwd(), file).split(path.sep).join('/');

export function syncReport(file, markdown, { check = false, command = '' } = {}) {
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (!check) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, markdown, 'utf8');
    console.log(`escrito ${relative(file)}`);
    return true;
  }
  if (current === markdown) {
    console.log(`${relative(file)} al dia`);
    return true;
  }
  console.error(`${relative(file)} esta desactualizado: ejecuta ${command}`);
  return false;
}
