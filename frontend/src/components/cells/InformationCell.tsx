import React, { useState, useRef, useEffect } from 'react';
import type { CellData } from '../../types';
import { 
  Bold, 
  Heading1, 
  Heading2, 
  Heading3, 
  List, 
  Check
} from 'lucide-react';

interface InformationCellProps {
  cell: CellData;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  isActive?: boolean;
}

interface CommandItem {
  id: string;
  label: string;
  description: string;
  shortcut: string;
  action: () => void;
}

// ─── Markdown <-> HTML Utilities for Information Cell ───

const escapeHtmlEntities = (str: string): string => {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

const applyInlineFormatting = (text: string): string => {
  const escaped = escapeHtmlEntities(text);
  return escaped.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
};

const markdownToHtml = (markdown: string): string => {
  if (!markdown) return '';
  const lines = markdown.split('\n');
  let html = '';
  let inList = false;

  for (const line of lines) {
    const bulletMatch = line.match(/^(\s*)([-*+])\s+(.*)/);
    if (bulletMatch) {
      if (!inList) {
        html += '<ul>';
        inList = true;
      }
      const content = applyInlineFormatting(bulletMatch[3]);
      html += `<li>${content}</li>`;
      continue;
    }

    if (inList) {
      html += '</ul>';
      inList = false;
    }

    const h3Match = line.match(/^###\s+(.*)/);
    if (h3Match) {
      html += `<h3>${applyInlineFormatting(h3Match[1])}</h3>`;
      continue;
    }
    const h2Match = line.match(/^##\s+(.*)/);
    if (h2Match) {
      html += `<h2>${applyInlineFormatting(h2Match[1])}</h2>`;
      continue;
    }
    const h1Match = line.match(/^#\s+(.*)/);
    if (h1Match) {
      html += `<h1>${applyInlineFormatting(h1Match[1])}</h1>`;
      continue;
    }

    if (line.trim() === '') {
      html += '<p><br></p>';
    } else {
      html += `<p>${applyInlineFormatting(line)}</p>`;
    }
  }

  if (inList) {
    html += '</ul>';
  }

  return html;
};

const htmlToMarkdown = (html: string): string => {
  if (!html) return '';
  
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  let markdown = '';
  
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }
    
    const el = node as HTMLElement;
    const tagName = el.tagName.toUpperCase();
    
    let innerContent = '';
    for (const child of Array.from(el.childNodes)) {
      innerContent += walk(child);
    }
    
    switch (tagName) {
      case 'H1':
        return `# ${innerContent}\n\n`;
      case 'H2':
        return `## ${innerContent}\n\n`;
      case 'H3':
        return `### ${innerContent}\n\n`;
      case 'LI':
        return `- ${innerContent}\n`;
      case 'UL':
        return innerContent;
      case 'STRONG':
      case 'B':
        return `**${innerContent}**`;
      case 'P':
      case 'DIV':
        if (el.innerHTML === '<br>' || el.innerText === '') {
          return '\n';
        }
        return `${innerContent}\n\n`;
      case 'BR':
        return '\n';
      default:
        return innerContent;
    }
  };
  
  const body = doc.body;
  for (const child of Array.from(body.childNodes)) {
    markdown += walk(child);
  }
  
  return markdown.trim().replace(/\n{3,}/g, '\n\n');
};

// ─── Caret Helpers ───

const getCaretCoordinates = (): DOMRect | null => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0).cloneRange();
  let rect = range.getBoundingClientRect();
  
  if (rect.left === 0 && rect.top === 0) {
    const span = document.createElement('span');
    span.appendChild(document.createTextNode('\u200b'));
    range.insertNode(span);
    rect = span.getBoundingClientRect();
    const parent = span.parentNode;
    if (parent) {
      parent.removeChild(span);
      parent.normalize();
    }
  }
  return rect;
};

const InformationCell: React.FC<InformationCellProps> = ({ cell, updateCell, isActive }) => {
  const [isEditing, setIsEditing] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const [prevIsActive, setPrevIsActive] = useState<boolean | undefined>(isActive);

  if (isActive !== prevIsActive) {
    setPrevIsActive(isActive);
    if (!isActive && isEditing) {
      setIsEditing(false);
    }
  }
  
  // Slash command menu states
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [triggerRange, setTriggerRange] = useState<Range | null>(null);

  useEffect(() => {
    if (isEditing && editorRef.current) {
      editorRef.current.innerHTML = markdownToHtml(cell.content || '');
      editorRef.current.focus();
      
      // Collapse caret to end
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing]);

  const handleDoubleClick = () => {
    setIsEditing(true);
  };

  const handleInput = () => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      const markdown = htmlToMarkdown(html);
      updateCell(cell.id, c => ({ ...c, content: markdown }));
    }
  };

  // Define commands
  const commands: CommandItem[] = [
    {
      id: 'h1',
      label: 'Heading 1',
      description: 'Big section heading',
      shortcut: '/h1',
      action: () => document.execCommand('formatBlock', false, '<h1>')
    },
    {
      id: 'h2',
      label: 'Heading 2',
      description: 'Medium section heading',
      shortcut: '/h2',
      action: () => document.execCommand('formatBlock', false, '<h2>')
    },
    {
      id: 'h3',
      label: 'Heading 3',
      description: 'Small section heading',
      shortcut: '/h3',
      action: () => document.execCommand('formatBlock', false, '<h3>')
    },
    {
      id: 'list',
      label: 'Bulleted list',
      description: 'Create a simple bulleted list',
      shortcut: '/list',
      action: () => document.execCommand('insertUnorderedList')
    },
    {
      id: 'bold',
      label: 'Bold',
      description: 'Make text bold',
      shortcut: '/bold',
      action: () => document.execCommand('bold')
    }
  ];

  const filteredCommands = commands.filter(cmd => 
    cmd.label.toLowerCase().includes(filterQuery.toLowerCase()) ||
    cmd.shortcut.toLowerCase().includes(filterQuery.toLowerCase())
  );

  const isMenuOpen = menuPos !== null && filteredCommands.length > 0;

  const applyCommand = (cmd: CommandItem) => {
    if (triggerRange) {
      triggerRange.deleteContents();
    }
    cmd.action();
    setMenuPos(null);
    setSelectedIndex(0);
    handleInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isMenuOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % filteredCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + filteredCommands.length) % filteredCommands.length);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCommand(filteredCommands[selectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMenuPos(null);
        return;
      }
    }

    // Ctrl/Cmd + B for Bold
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      document.execCommand('bold');
      handleInput();
    }
    // Ctrl/Cmd + Enter to save
    else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      setIsEditing(false);
    }
    // Escape to save
    else if (e.key === 'Escape') {
      e.preventDefault();
      setIsEditing(false);
    }
    // Space trigger (e.g. "/h1 ")
    else if (e.key === ' ') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const textNode = range.startContainer;
        if (textNode.nodeType === Node.TEXT_NODE) {
          const text = textNode.textContent || '';
          const offset = range.startOffset;
          const textBefore = text.substring(0, offset);
          
          const match = textBefore.match(/\/h1$|\/h2$|\/h3$|\/list$|\/bullet$|\/bold$/i);
          if (match) {
            e.preventDefault();
            const commandLength = match[0].length;
            const tRange = range.cloneRange();
            tRange.setStart(textNode, offset - commandLength);
            tRange.setEnd(textNode, offset);
            tRange.deleteContents();
            
            const cmdType = match[0].toLowerCase();
            if (cmdType === '/h1') document.execCommand('formatBlock', false, '<h1>');
            else if (cmdType === '/h2') document.execCommand('formatBlock', false, '<h2>');
            else if (cmdType === '/h3') document.execCommand('formatBlock', false, '<h3>');
            else if (cmdType === '/list' || cmdType === '/bullet') document.execCommand('insertUnorderedList');
            else if (cmdType === '/bold') document.execCommand('bold');
            
            setMenuPos(null);
            handleInput();
            return;
          }
        }
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(e.key)) {
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      setMenuPos(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const textNode = range.startContainer;
    if (textNode.nodeType !== Node.TEXT_NODE) {
      setMenuPos(null);
      return;
    }
    
    const text = textNode.textContent || '';
    const caretOffset = range.startOffset;
    const textBeforeCaret = text.substring(0, caretOffset);
    const slashIdx = textBeforeCaret.lastIndexOf('/');
    
    if (slashIdx !== -1) {
      const query = textBeforeCaret.substring(slashIdx + 1);
      if (!query.includes(' ')) {
        const rect = getCaretCoordinates();
        if (rect) {
          setMenuPos({ x: rect.left, y: rect.bottom });
          setFilterQuery(query);
          
          const tRange = range.cloneRange();
          tRange.setStart(textNode, slashIdx);
          tRange.setEnd(textNode, caretOffset);
          setTriggerRange(tRange);
          return;
        }
      }
    }
    setMenuPos(null);
  };

  if (isEditing) {
    return (
      <div className="md-editor-container" style={{ position: 'relative' }}>
        <div className="md-editor-header">
          <div className="md-editor-toolbar">
            <button 
              className="md-toolbar-btn" 
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                document.execCommand('bold');
                handleInput();
              }} 
              title="Bold (Ctrl+B)"
            >
              <Bold size={14} />
            </button>
            <div className="md-toolbar-separator" />
            <button 
              className="md-toolbar-btn" 
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                document.execCommand('formatBlock', false, '<h1>');
                handleInput();
              }} 
              title="Heading 1"
            >
              <Heading1 size={14} />
            </button>
            <button 
              className="md-toolbar-btn" 
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                document.execCommand('formatBlock', false, '<h2>');
                handleInput();
              }} 
              title="Heading 2"
            >
              <Heading2 size={14} />
            </button>
            <button 
              className="md-toolbar-btn" 
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                document.execCommand('formatBlock', false, '<h3>');
                handleInput();
              }} 
              title="Heading 3"
            >
              <Heading3 size={14} />
            </button>
            <div className="md-toolbar-separator" />
            <button 
              className="md-toolbar-btn" 
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                document.execCommand('insertUnorderedList');
                handleInput();
              }} 
              title="Bullet List"
            >
              <List size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', marginLeft: 'auto' }}>
            <button 
              className="btn-action md-done-btn"
              onClick={() => setIsEditing(false)}
              title="Close editor (Esc / Ctrl+Enter)"
              style={{ height: 26, padding: '2px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <Check size={12} />
              Done
            </button>
          </div>
        </div>

        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          className="md-editor-contenteditable"
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onBlur={handleInput}
        />

        {isMenuOpen && menuPos && (
          <div 
            className="md-slash-menu"
            style={{
              position: 'fixed',
              left: menuPos.x,
              top: menuPos.y + 4,
              zIndex: 1000,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--border-radius-md)',
              boxShadow: 'var(--shadow-lg)',
              padding: '4px',
              minWidth: '200px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px'
            }}
          >
            {filteredCommands.map((cmd, idx) => (
              <button
                key={cmd.id}
                className={`md-slash-item ${idx === selectedIndex ? 'active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyCommand(cmd);
                }}
                style={{
                  background: idx === selectedIndex ? 'var(--bg-surface-hover)' : 'transparent',
                  border: 'none',
                  color: idx === selectedIndex ? 'var(--text-main)' : 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '6px 8px',
                  textAlign: 'left',
                  borderRadius: 'var(--border-radius-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: '2px',
                  width: '100%'
                }}
              >
                <div style={{ fontWeight: 600, fontSize: '13px', display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                  <span>{cmd.label}</span>
                  <span style={{ fontSize: '10px', opacity: 0.6, fontFamily: 'var(--font-mono)' }}>{cmd.shortcut}</span>
                </div>
                <div style={{ fontSize: '11px', opacity: 0.7, color: 'var(--text-subtle)' }}>
                  {cmd.description}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!cell.content) {
    return (
      <div 
        className="md-preview" 
        onDoubleClick={handleDoubleClick}
        style={{ cursor: 'pointer', minHeight: '60px', display: 'flex', alignItems: 'center' }}
      >
        <em style={{ color: 'var(--text-subtle)' }}>Double-click to edit...</em>
      </div>
    );
  }

  return (
    <div 
      className="md-preview" 
      onDoubleClick={handleDoubleClick}
      style={{ cursor: 'pointer' }}
      title="Double-click to edit"
      dangerouslySetInnerHTML={{ __html: markdownToHtml(cell.content) }}
    />
  );
};

export default React.memo(InformationCell);
