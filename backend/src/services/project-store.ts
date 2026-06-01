import fs from 'fs';
import path from 'path';

export interface ProjectMetadata {
  id: string;
  name: string;
  updatedAt: number;
}

export interface ProjectData extends ProjectMetadata {
  cells: any[];
  history?: any[];
}

export class ProjectStore {
  private projectsDir: string;

  constructor(baseDir: string = 'projects') {
    this.projectsDir = path.resolve(process.cwd(), baseDir);
    if (!fs.existsSync(this.projectsDir)) {
      fs.mkdirSync(this.projectsDir, { recursive: true });
    }
  }

  private validateId(id: string): string {
    // Only allow alphanumeric, hyphens, underscores
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error(`Invalid project ID: ${id}`);
    }
    const filePath = path.join(this.projectsDir, `${id}.json`);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(this.projectsDir))) {
      throw new Error('Invalid project path');
    }
    return filePath;
  }

  public listProjects(): ProjectMetadata[] {
    const files = fs.readdirSync(this.projectsDir).filter(f => f.endsWith('.json'));
    const projects: ProjectMetadata[] = [];

    for (const file of files) {
      try {
        const fullPath = path.join(this.projectsDir, file);
        const content = fs.readFileSync(fullPath, 'utf-8');
        const data = JSON.parse(content) as ProjectData;
        
        projects.push({
          id: data.id || file.replace('.json', ''),
          name: data.name || 'Untitled Project',
          updatedAt: fs.statSync(fullPath).mtimeMs,
        });
      } catch (err) {
        console.error(`Error reading project file ${file}:`, err);
      }
    }

    return projects.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public getProject(id: string): ProjectData | null {
    const filePath = this.validateId(id);
    if (!fs.existsSync(filePath)) return null;

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(content) as ProjectData;
      data.updatedAt = fs.statSync(filePath).mtimeMs;
      return data;
    } catch (err) {
      console.error(`Error reading project ${id}:`, err);
      return null;
    }
  }

  public saveProject(id: string, name: string, cells: any[], history?: any[]): ProjectData {
    const filePath = this.validateId(id);
    
    // Omit SQL execution outputs (_outputData) to reduce JSON file bloat on disk
    const cleanedCells = cells.map(cell => {
      if (cell && typeof cell === 'object') {
        const { _outputData, ...rest } = cell;
        return rest;
      }
      return cell;
    });

    const projectData: ProjectData = {
      id,
      name,
      cells: cleanedCells,
      history: history || [],
      updatedAt: Date.now()
    };

    fs.writeFileSync(filePath, JSON.stringify(projectData, null, 2), 'utf-8');
    
    projectData.updatedAt = fs.statSync(filePath).mtimeMs;
    return projectData;
  }

  public deleteProject(id: string): boolean {
    const filePath = this.validateId(id);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
    return false;
  }
}

export const projectStore = new ProjectStore();
