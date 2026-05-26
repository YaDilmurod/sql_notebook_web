import fs from 'fs';
import path from 'path';

const projectsDir = path.resolve(process.cwd(), 'projects');
if (fs.existsSync(projectsDir)) {
  const files = fs.readdirSync(projectsDir).filter(f => f.endsWith('.json'));
  for (const file of files) {
    const filePath = path.join(projectsDir, file);
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(content);
      if (data.cells) {
        let modified = false;
        const cleanedCells = data.cells.map((cell: any) => {
          if (cell && typeof cell === 'object' && '_outputData' in cell) {
            const { _outputData, ...rest } = cell;
            modified = true;
            return rest;
          }
          return cell;
        });
        if (modified) {
          data.cells = cleanedCells;
          fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
          console.log(`Cleaned outputs from ${file}`);
        } else {
          console.log(`No outputs found in ${file}`);
        }
      }
    } catch (err) {
      console.error(`Error cleaning ${file}:`, err);
    }
  }
} else {
  console.log('Projects directory not found');
}
