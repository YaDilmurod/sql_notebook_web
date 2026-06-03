const SQL_KEYWORDS = ['SELECT', 'FROM', 'WITH', 'AS', 'DISTINCT'];
const KEYWORD_REGEX = new RegExp(`(\\b(?:${SQL_KEYWORDS.join('|')})\\b)`);
const UNIFIED_REGEX = new RegExp([
  /(\/\*[\s\S]*?\*\/)/.source,
  /(--.*)/.source,
  /('[^']*'|"[^"]*")/.source,
  /(\b\d+(?:\.\d+)?\b)/.source,
  KEYWORD_REGEX.source
].join('|'), 'gi');

let code = "WITH invoice_details AS ( SELECT DISTINCT 'g' 123 )";
let match;
while ((match = UNIFIED_REGEX.exec(code)) !== null) {
  console.log(match[0]);
  if (match[1]) console.log('block comment');
  else if (match[2]) console.log('line comment');
  else if (match[3]) console.log('string', match[3]);
  else if (match[4]) console.log('number', match[4]);
  else if (match[5]) console.log('keyword', match[5]);
}
