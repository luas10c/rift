export const TOKEN_COLORS = {
  plain: '#EDEDED',
  comment: '#8b949e',
  string: '#c3e88d',
  number: '#f78c6c',
  keyword: '#ff79c6',
  operator: '#EDEDED',
  modifier: '#A7F3D0',
  punctuation: '#EDEDED',
  property: '#ffcb6b',
  constant: '#ffcb6b',
  function: '#82aaff',
  tag: '#f07178'
} as const satisfies Record<string, `#${string}`>

export type TokenType = keyof typeof TOKEN_COLORS

export type Token = {
  type: TokenType
  value: string
}

const toSet = (words: string): ReadonlySet<string> => new Set(words.trim().split(/\s+/))

const KEYWORDS = toSet(`
  SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE ALTER DROP
  TABLE DATABASE INDEX VIEW TRIGGER PROCEDURE FUNCTION LIMIT OFFSET ORDER BY
  GROUP HAVING JOIN LEFT RIGHT INNER OUTER CROSS ON AS AND OR NOT IN EXISTS
  BETWEEN LIKE ILIKE SIMILAR TO IS NULL TRUE FALSE UNION ALL DISTINCT CASE
  WHEN THEN ELSE END ASC DESC PRIMARY KEY FOREIGN REFERENCES REF DEFAULT
  AUTO_INCREMENT UNIQUE CHECK CONSTRAINT IF REPLACE IGNORE CASCADE RESTRICT
  BEGIN COMMIT ROLLBACK TRANSACTION USE SHOW DESCRIBE EXPLAIN WITH RECURSIVE
  OVER PARTITION ROWS RANGE PRECEDING FOLLOWING CURRENT ROW UNBOUNDED
  INT INTEGER BIGINT SMALLINT TINYINT VARCHAR CHAR TEXT BOOLEAN BOOL DATETIME
  TIMESTAMP TIMESTAMPTZ TIME FLOAT DOUBLE DECIMAL NUMERIC JSON JSONB UUID
  BLOB BINARY VARBINARY SERIAL BIGSERIAL BYTEA PROJECT TABLEGROUP ENUM
  INDEXES NOTE
`)

const FUNCTIONS = toSet(`
  COUNT SUM AVG MIN MAX COALESCE IFNULL NULLIF CONCAT SUBSTRING LENGTH LOWER
  UPPER TRIM NOW CURDATE CURTIME DATE YEAR MONTH DAY
`)

const CONSTANTS = toSet('NULL TRUE FALSE UNKNOWN')

const MODIFIERS = toSet('REF DEFAULT NOTE PK CASCADE RESTRICT INCREMENT')

// A ordem define a prioridade. A flag `y` casa a partir de lastIndex, sem copiar a string.
const RULES: ReadonlyArray<readonly [TokenType | 'word', RegExp]> = [
  ['plain', /[ \t\r\n]+/y],
  ['comment', /(?:\/\/|--|#)[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
  ['string', /'(?:[^'\\]+|''|\\[\s\S]?)*'?|"(?:[^"\\]+|\\[\s\S]?)*"?|`(?:[^`\\]+|\\[\s\S]?)*`?/y],
  ['number', /(?=(0x[\da-fA-F]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?))\1(?![\w$])/y],
  ['word', /[A-Za-z_][\w$]*(?:\.[A-Za-z_][\w$]*)*/y],
  ['operator', /<>|!=|<=|>=|:=|::|[=<>+\-*/%&|^~!:]/y],
  ['punctuation', /[,;()[\]{}.]/y],
  ['plain', /[\s\S]/y]
]

const CALL_PAREN = /\s*\(/y

function classifyWord(word: string, code: string, end: number): TokenType {
  const upper = word.toUpperCase()
  CALL_PAREN.lastIndex = end

  if (FUNCTIONS.has(upper) && CALL_PAREN.test(code)) return 'function'
  if (MODIFIERS.has(upper) && code[end] === ':') return 'modifier'
  if (CONSTANTS.has(upper)) return 'constant'
  if (KEYWORDS.has(upper)) return 'keyword'
  return word.includes('.') ? 'property' : 'plain'
}

export function tokenizeSQL(code: string): Token[] {
  const tokens: Token[] = []
  let position = 0

  while (position < code.length) {
    for (const [type, pattern] of RULES) {
      pattern.lastIndex = position
      const value = pattern.exec(code)?.[0]
      if (value === undefined) continue

      position += value.length
      tokens.push({
        type: type === 'word' ? classifyWord(value, code, position) : type,
        value
      })
      break
    }
  }

  return tokens
}
