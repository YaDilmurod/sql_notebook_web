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
  private historyDir: string;

  constructor(baseDir: string = 'projects', historyDirName: string = 'history') {
    this.projectsDir = path.resolve(process.cwd(), baseDir);
    if (!fs.existsSync(this.projectsDir)) {
      fs.mkdirSync(this.projectsDir, { recursive: true });
    }
    this.historyDir = path.resolve(process.cwd(), historyDirName);
    if (!fs.existsSync(this.historyDir)) {
      fs.mkdirSync(this.historyDir, { recursive: true });
    }
  }

  private getFilename(id: string, name: string): string {
    const safeName = (name || 'Untitled').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `project_${safeName}_${id}.json`;
  }

  private validateId(id: string): void {
    // Only allow alphanumeric, hyphens, underscores
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error(`Invalid project ID: ${id}`);
    }
  }

  private getProjectFilePath(id: string): string | null {
    this.validateId(id);
    const files = fs.readdirSync(this.projectsDir);
    const file = files.find(f => f === `${id}.json` || f.endsWith(`_${id}.json`));
    if (file) {
      return path.join(this.projectsDir, file);
    }
    return null;
  }

  private getHistoryFilePath(id: string): string | null {
    this.validateId(id);
    const files = fs.readdirSync(this.historyDir);
    const file = files.find(f => f === `${id}.json` || f.endsWith(`_${id}.json`));
    if (file) {
      return path.join(this.historyDir, file);
    }
    return null;
  }

  public listProjects(): ProjectMetadata[] {
    const files = fs.readdirSync(this.projectsDir).filter(f => f.endsWith('.json'));
    const projects: ProjectMetadata[] = [];

    for (const file of files) {
      try {
        const fullPath = path.join(this.projectsDir, file);
        const content = fs.readFileSync(fullPath, 'utf-8');
        const data = JSON.parse(content) as ProjectData;
        
        const idMatch = file.match(/_([a-zA-Z0-9-]+)\.json$/);
        const fallbackId = idMatch ? idMatch[1] : file.replace('.json', '');
        
        projects.push({
          id: data.id || fallbackId,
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
    const filePath = this.getProjectFilePath(id);
    if (!filePath || !fs.existsSync(filePath)) return null;

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(content) as ProjectData;
      data.updatedAt = fs.statSync(filePath).mtimeMs;

      // Reset any stuck "running" status when loading project
      if (data.cells && Array.isArray(data.cells)) {
        data.cells = data.cells.map(cell => {
          if (cell && cell._lastStatus && cell._lastStatus.type === 'running') {
            const { _lastStatus, ...rest } = cell;
            return rest;
          }
          return cell;
        });
      }

      // Load history from the separate history directory
      const historyPath = this.getHistoryFilePath(id);
      if (historyPath && fs.existsSync(historyPath)) {
        try {
          const historyContent = fs.readFileSync(historyPath, 'utf-8');
          data.history = JSON.parse(historyContent);
        } catch (hErr) {
          console.error(`Error reading history for project ${id}:`, hErr);
          data.history = [];
        }
      } else if (data.history && data.history.length > 0) {
        // Self-migration: Save history to separate file, and clean the main project file
        try {
          const newHistoryPath = path.join(this.historyDir, this.getFilename(id, data.name));
          fs.writeFileSync(newHistoryPath, JSON.stringify(data.history, null, 2), 'utf-8');
          
          const dataWithoutHistory = { ...data };
          delete dataWithoutHistory.history;
          fs.writeFileSync(filePath, JSON.stringify(dataWithoutHistory, null, 2), 'utf-8');
        } catch (mErr) {
          console.error(`Migration error for project ${id}:`, mErr);
        }
      } else {
        data.history = [];
      }

      return data;
    } catch (err) {
      console.error(`Error reading project ${id}:`, err);
      return null;
    }
  }

  public saveProject(id: string, name: string, cells: any[], history?: any[]): ProjectData {
    this.validateId(id);
    
    const newFileName = this.getFilename(id, name);
    const newFilePath = path.join(this.projectsDir, newFileName);
    const newHistoryPath = path.join(this.historyDir, newFileName);

    // Check if old files exist and rename/delete them if they differ from the new ones
    const oldFilePath = this.getProjectFilePath(id);
    if (oldFilePath && oldFilePath !== newFilePath && fs.existsSync(oldFilePath)) {
      fs.unlinkSync(oldFilePath);
    }

    const oldHistoryPath = this.getHistoryFilePath(id);
    if (oldHistoryPath && oldHistoryPath !== newHistoryPath && fs.existsSync(oldHistoryPath)) {
      fs.unlinkSync(oldHistoryPath);
    }
    
    // Omit SQL execution outputs (_outputData) and reset "running" status to reduce JSON bloat
    const cleanedCells = cells.map(cell => {
      if (cell && typeof cell === 'object') {
        const { _outputData, ...rest } = cell;
        if (rest._lastStatus && rest._lastStatus.type === 'running') {
          const { _lastStatus, ...cellWithoutStatus } = rest;
          return cellWithoutStatus;
        }
        return rest;
      }
      return cell;
    });

    const projectData: ProjectData = {
      id,
      name,
      cells: cleanedCells,
      updatedAt: Date.now()
    };

    // Save project without history
    fs.writeFileSync(newFilePath, JSON.stringify(projectData, null, 2), 'utf-8');

    // Save history separately
    fs.writeFileSync(newHistoryPath, JSON.stringify(history || [], null, 2), 'utf-8');
    
    projectData.updatedAt = fs.statSync(newFilePath).mtimeMs;
    return {
      ...projectData,
      history: history || []
    };
  }

  public deleteProject(id: string): boolean {
    this.validateId(id);
    let deleted = false;
    const filePath = this.getProjectFilePath(id);
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      deleted = true;
    }
    const historyPath = this.getHistoryFilePath(id);
    if (historyPath && fs.existsSync(historyPath)) {
      fs.unlinkSync(historyPath);
    }
    return deleted;
  }
}

export const projectStore = new ProjectStore();
