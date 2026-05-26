/**
 * Calculates the X/Y pixel coordinates of the caret in a textarea.
 * This is based on the popular `textarea-caret` library approach.
 */
export function getCaretCoordinates(element: HTMLTextAreaElement, position: number) {
  const isBrowser = typeof window !== 'undefined';
  if (!isBrowser) {
    return { top: 0, left: 0, height: 0 };
  }

  // The properties that we copy into a mirrored div.
  const properties = [
    'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'borderStyle', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize',
    'fontSizeAdjust', 'lineHeight', 'fontFamily', 'textAlign', 'textTransform',
    'textIndent', 'textDecoration', 'letterSpacing', 'wordSpacing', 'tabSize', 'MozTabSize',
    'whiteSpace', 'wordWrap', 'wordBreak', 'overflowWrap'
  ];

  const div = document.createElement('div');
  div.id = 'input-textarea-caret-position-mirror-div';
  document.body.appendChild(div);

  const style = div.style as unknown as Record<string, string>;
  const computed = window.getComputedStyle(element) as unknown as Record<string, string>;

  // Default fallback styling
  style.whiteSpace = 'pre-wrap';
  style.wordWrap = 'break-word';
  style.position = 'absolute';
  style.visibility = 'hidden';
  
  properties.forEach((prop) => {
    style[prop] = computed[prop];
  });

  if (computed.boxSizing === 'border-box') {
    // If it's border-box, then border and padding are included in width/height.
    // The width/height styles copied over above already account for this.
  }

  // Add textarea scroll
  div.scrollTop = element.scrollTop;
  div.scrollLeft = element.scrollLeft;

  const textContent = element.value.substring(0, position);
  div.textContent = textContent;

  const span = document.createElement('span');
  span.textContent = element.value.substring(position) || '.'; // || '.' ensures space for caret
  div.appendChild(span);

  const coordinates = {
    top: span.offsetTop + parseInt(computed.borderTopWidth || '0') - element.scrollTop,
    left: span.offsetLeft + parseInt(computed.borderLeftWidth || '0') - element.scrollLeft,
    height: parseInt(computed.lineHeight) || parseInt(computed.fontSize) || 16
  };

  document.body.removeChild(div);

  return coordinates;
}
