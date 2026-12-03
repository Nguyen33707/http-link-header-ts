import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, serialize } from '../src/index.js';

test('parses a single link with rel and params', () => {
  const links = parse('<https://api.example.org/items?page=2>; rel="next"; title="Page 2"');
  assert.deepEqual(links, [
    { uri: 'https://api.example.org/items?page=2', rel: 'next', params: { title: 'Page 2' } },
  ]);
});

test('parses multiple comma-separated links', () => {
  const links = parse('<a>; rel=prev, <b>; rel=next');
  assert.deepEqual(links, [
    { uri: 'a', rel: 'prev', params: {} },
    { uri: 'b', rel: 'next', params: {} },
  ]);
});

test('handles whitespace around separators', () => {
  const links = parse('  <a> ;  rel = "prev" ,  <b>;rel=next  ');
  assert.deepEqual(links, [
    { uri: 'a', rel: 'prev', params: {} },
    { uri: 'b', rel: 'next', params: {} },
  ]);
});

test('handles quoted strings with escapes', () => {
  const links = parse('<a>; rel="next"; title="say \\"hi\\""');
  assert.deepEqual(links, [
    { uri: 'a', rel: 'next', params: { title: 'say "hi"' } },
  ]);
});

test('bare parameters become empty strings', () => {
  const links = parse('<a>; rel=next; anchor');
  assert.deepEqual(links, [
    { uri: 'a', rel: 'next', params: { anchor: '' } },
  ]);
});

test('parameter names are lowercased', () => {
  const links = parse('<a>; REL=next; TiTlE="x"');
  assert.deepEqual(links, [
    { uri: 'a', rel: 'next', params: { title: 'x' } },
  ]);
});

test('rejects malformed headers', () => {
  assert.throws(() => parse(''), SyntaxError);
  assert.throws(() => parse('<a'), SyntaxError);
  assert.throws(() => parse('<a>; rel="unterminated'), SyntaxError);
  assert.throws(() => parse('<a>, '), SyntaxError);
  assert.throws(() => parse('<a>; =next'), SyntaxError);
});

test('serializes a single link', () => {
  const out = serialize([{ uri: 'a', rel: 'next', params: { title: 'Page 2' } }]);
  assert.equal(out, '<a>; rel=next; title="Page 2"');
});

test('serializes multiple links', () => {
  const out = serialize([
    { uri: 'a', rel: 'prev', params: {} },
    { uri: 'b', rel: 'next', params: {} },
  ]);
  assert.equal(out, '<a>; rel=prev, <b>; rel=next');
});

test('quotes parameter values that are not tokens', () => {
  const out = serialize([{ uri: 'a', params: { title: 'two words' } }]);
  assert.equal(out, '<a>; title="two words"');
});

test('escapes quotes and backslashes when serializing', () => {
  const out = serialize([{ uri: 'a', params: { title: 'a "b" \\ c' } }]);
  assert.equal(out, '<a>; title="a \\"b\\" \\\\ c"');
});

test('round-trips parse and serialize', () => {
  const original = '<a>; rel=next; title="Page 2", <b>; rel=prev';
  const links = parse(original);
  assert.equal(serialize(links), original);
});

test('serialize rejects invalid input', () => {
  assert.throws(() => serialize(null), TypeError);
  assert.throws(() => serialize([null]), TypeError);
  assert.throws(() => serialize([{ uri: 1 }]), TypeError);
  assert.throws(() => serialize([{ uri: 'a', params: { title: 1 } }]), TypeError);
});
