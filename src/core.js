const TOKEN_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/**
 * Parse a single Link header value into an array of link objects.
 *
 * The parser follows RFC 8288's ABNF for Link headers closely enough to
 * handle real-world values, including:
 *   - comma-separated link-values
 *   - quoted strings with backslash escapes
 *   - parameters with or without values (bare params get the empty string)
 *   - whitespace around separators
 *
 * We keep the raw parameter names as given (lowercased) because HTTP
 * parameter names are case-insensitive and callers almost always want a
 * predictable key. Parameter values keep their original case.
 *
 * @param {string} header - The raw Link header value.
 * @returns {Array<{uri: string, rel: string, params: Record<string, string>}>}
 */
export function parse(header) {
  if (typeof header !== 'string') {
    throw new TypeError('header must be a string');
  }

  const links = [];
  let i = 0;
  const n = header.length;

  function skipOWS() {
    while (i < n && (header[i] === ' ' || header[i] === '\t')) i++;
  }

  function consumeChar(ch) {
    if (i >= n || header[i] !== ch) {
      throw new SyntaxError(`expected '${ch}' at position ${i}`);
    }
    i++;
  }

  function parseQuotedString() {
    consumeChar('"');
    let out = '';
    while (i < n) {
      const c = header[i];
      if (c === '\\') {
        i++;
        if (i >= n) throw new SyntaxError('unterminated escape in quoted string');
        out += header[i];
        i++;
      } else if (c === '"') {
        i++;
        return out;
      } else {
        out += c;
        i++;
      }
    }
    throw new SyntaxError('unterminated quoted string');
  }

  function parseToken() {
    const start = i;
    while (i < n && TOKEN_RE.test(header[i])) i++;
    if (i === start) throw new SyntaxError(`expected token at position ${i}`);
    return header.slice(start, i);
  }

  function parseParamName() {
    return parseToken().toLowerCase();
  }

  function parseParamValue() {
    if (header[i] === '"') {
      return parseQuotedString();
    }
    return parseToken();
  }

  function parseLinkValue() {
    skipOWS();
    consumeChar('<');
    const start = i;
    while (i < n && header[i] !== '>') i++;
    if (i >= n) throw new SyntaxError('unterminated URI reference');
    const uri = header.slice(start, i);
    i++; // consume '>'

    const params = {};
    let rel = '';

    for (;;) {
      skipOWS();
      if (i >= n) break;
      const c = header[i];
      if (c === ',' || c === ';') break;
      throw new SyntaxError(`unexpected character '${c}' at position ${i}`);
    }

    while (i < n && header[i] === ';') {
      i++;
      skipOWS();
      const name = parseParamName();
      skipOWS();
      let value = '';
      if (i < n && header[i] === '=') {
        i++;
        skipOWS();
        value = parseParamValue();
        skipOWS();
      }
      if (name === 'rel') {
        rel = value;
      } else {
        params[name] = value;
      }
    }

    skipOWS();
    return { uri, rel, params };
  }

  skipOWS();
  if (i >= n) throw new SyntaxError('empty Link header');

  for (;;) {
    links.push(parseLinkValue());
    if (i >= n) break;
    if (header[i] !== ',') {
      throw new SyntaxError(`expected ',' at position ${i}`);
    }
    i++;
    skipOWS();
    if (i >= n) throw new SyntaxError('trailing comma in Link header');
  }

  return links;
}

/**
 * Serialize an array of link objects back into a Link header value.
 *
 * The output is canonical: no space after commas, one space after semicolons,
 * and only the parameters that were present are emitted. The `rel` field is
 * emitted as the `rel` parameter, matching how it was parsed.
 *
 * Quoting decisions follow the same rule as the parser: a value is quoted
 * only when it contains characters that are not valid in a token. This keeps
 * round-tripping stable for values that were originally bare tokens.
 *
 * @param {Array<{uri: string, rel?: string, params?: Record<string, string>}>} links
 * @returns {string}
 */
export function serialize(links) {
  if (!Array.isArray(links)) {
    throw new TypeError('links must be an array');
  }

  return links.map(serializeLink).join(', ');
}

function serializeLink(link) {
  if (link === null || typeof link !== 'object') {
    throw new TypeError('each link must be an object');
  }
  if (typeof link.uri !== 'string') {
    throw new TypeError('link.uri must be a string');
  }

  let out = `<${link.uri}>`;
  const params = link.params || {};

  if (typeof link.rel === 'string') {
    out += `; rel=${formatParamValue(link.rel)}`;
  }

  for (const name of Object.keys(params)) {
    const value = params[name];
    if (typeof value !== 'string') {
      throw new TypeError(`parameter '${name}' must be a string`);
    }
    out += `; ${name}=${formatParamValue(value)}`;
  }

  return out;
}

function formatParamValue(value) {
  if (value.length > 0 && TOKEN_RE.test(value)) {
    return value;
  }
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}
