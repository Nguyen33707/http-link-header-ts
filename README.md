# http-link-header-ts

Parses and serializes the HTTP `Link` header into an array of relation targets with parameters.

```js
import { parse, serialize } from 'http-link-header-ts';

const links = parse('<https://api.example.org/items?page=2>; rel="next"; title="Page 2"');
// [
//   {
//     uri: 'https://api.example.org/items?page=2',
//     rel: 'next',
//     params: { title: 'Page 2' }
//   }
// ]

serialize(links);
// '<https://api.example.org/items?page=2>; rel=next; title="Page 2"'
```

## Why this exists

The `Link` header is deceptively simple. A parser has to deal with quoted strings, escaped quotes, bare parameters, optional whitespace, and the fact that `rel` is just a parameter that happens to be special. Most one-off implementations either ignore quoting or throw away the distinction between a bare token and a quoted string.

This library keeps the parsed shape small and predictable: one object per link with `uri`, `rel`, and a `params` map for everything else. The trade-off is that `rel` is lifted out of `params` rather than left in place. That makes the common case (`rel` is the only thing you care about) trivial, at the cost of a slightly asymmetric shape when you need to inspect the raw parameter list. If you need `rel` as a plain parameter, copy it back in before serializing.

## Edge cases you will hit

- Parameter names are lowercased, because HTTP parameter names are case-insensitive. Values keep their original case.
- A bare parameter such as `; anchor` becomes `{ anchor: '' }`. There is no way to distinguish it from `; anchor=""` after parsing, and that is deliberate: both mean the same thing to a consumer.
- `serialize` does not preserve the original spacing or quoting choices. It emits a canonical form. Round-tripping a header that was already canonical is stable; round-tripping one that was not will normalize it.
- An empty header, a trailing comma, an unterminated URI reference, or an unterminated quoted string all throw `SyntaxError`. There is no lenient mode.

## API

### `parse(header: string): Array<{ uri: string, rel: string, params: Record<string, string> }>`

Parses a raw `Link` header value. Throws `SyntaxError` on malformed input and `TypeError` if `header` is not a string.

### `serialize(links: Array<{ uri: string, rel?: string, params?: Record<string, string> }>): string`

Serializes an array of link objects back into a `Link` header value. Throws `TypeError` if the input is not an array or if any link is missing a string `uri`, or if any parameter value is not a string.

## Design notes

The window stores values eagerly rather than keeping running aggregates. Running
sums drift with floating point over long streams, and recomputing from a small
buffer is cheap enough that the drift is not worth the speed.

