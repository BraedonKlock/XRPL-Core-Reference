import { describe, expect, it } from 'vitest';
import { functionRecord, variableRecord } from '../../../../tests/helpers/public-records.js';
import { fragmentTargetOf, memberAnchorId } from './member-anchors.js';
import { createMemberFilter, memberSearchTexts } from './member-filter.js';

const OWNER = 'xrpl/ApplyContext';

function parameter(typeText) {
  return {
    name: null,
    type: [{ text: typeText }],
    array: null,
    defaultValue: null,
    description: null,
    direction: null,
  };
}

function method(name, hash, { parameters = [], isConst = false, isStatic = false, returns = 'void' } = {}) {
  const record = functionRecord(`${OWNER}/${name}`, hash, {
    role: 'method',
    parameters: parameters.map(parameter),
    returnType: [{ text: returns }],
  });
  return {
    ...record,
    signatureKey: `xrpl::ApplyContext::${name}(${parameters.join(',')})${isConst ? 'const' : ''}`,
    qualifiers: { ...record.qualifiers, isConst, isStatic },
  };
}

const VIEW = method('view', '1cabf7eb', { returns: 'ApplyView&' });
const VIEW_CONST = method('view', '8ca9df3f', { isConst: true, returns: 'ApplyView const&' });
const DELIVER = method('deliver', 'e3badef4', { parameters: ['STAmount const&'] });
const APPLY = method('apply', '5c52698a', { parameters: ['TER'], returns: 'TER' });
const NUMBER = method('number', 'aaaaaaaa', { isStatic: true, returns: 'int' });
const TX = variableRecord(`${OWNER}/tx`, { name: 'tx', type: [{ text: 'STTx const&' }] });
const MEMBERS = Object.freeze([VIEW, VIEW_CONST, DELIVER, APPLY, NUMBER, TX]);

function names(members) {
  return members.map((record) => `${record.name}@${record.path.split('/').at(-1)}`);
}

describe('member anchors', () => {
  it('derives ids from the member path relative to its class', () => {
    expect(memberAnchorId(VIEW_CONST.path, OWNER)).toBe('member-view/8ca9df3f');
    expect(memberAnchorId(TX.path, OWNER)).toBe('member-tx');
  });

  it('keeps ids stable when unrelated members are added or removed', () => {
    const before = MEMBERS.map((record) => memberAnchorId(record.path, OWNER));
    const extended = [method('added', 'bbbbbbbb'), ...MEMBERS].map((record) =>
      memberAnchorId(record.path, OWNER),
    );
    expect(extended.slice(1)).toEqual(before);
    const reduced = MEMBERS.filter((record) => record !== DELIVER).map((record) =>
      memberAnchorId(record.path, OWNER),
    );
    expect(reduced).toEqual(before.filter((id) => id !== 'member-deliver/e3badef4'));
    expect(new Set(before).size).toBe(before.length);
  });

  it('decodes percent-encoded path segments into readable ids', () => {
    expect(memberAnchorId(`${OWNER}/operator-conversion-std%3A%3Astring/12345678`, OWNER)).toBe(
      'member-operator-conversion-std::string/12345678',
    );
    expect(memberAnchorId('other/owner/member', OWNER)).toBe('member-other/owner/member');
    expect(memberAnchorId(`${OWNER}/bad%E0%A4%A`, OWNER)).toBe('member-bad%E0%A4%A');
  });

  it('reads fragment targets from location hashes', () => {
    expect(fragmentTargetOf('#member-view/8ca9df3f')).toBe('member-view/8ca9df3f');
    expect(fragmentTargetOf('#member-operator-conversion-std%3A%3Astring')).toBe(
      'member-operator-conversion-std::string',
    );
    expect(fragmentTargetOf('#methods')).toBe('methods');
    expect(fragmentTargetOf('')).toBeNull();
    expect(fragmentTargetOf('#')).toBeNull();
    expect(fragmentTargetOf('#%E0%A4%A')).toBe('%E0%A4%A');
  });
});

describe('member filtering', () => {
  const filter = createMemberFilter(MEMBERS);

  it('returns every member for an empty or blank query', () => {
    expect(filter('')).toBe(MEMBERS);
    expect(filter('   ')).toBe(MEMBERS);
  });

  it('matches names case-insensitively by substring', () => {
    expect(names(filter('VIEW'))).toEqual(['view@1cabf7eb', 'view@8ca9df3f']);
    expect(names(filter('eliv'))).toEqual(['deliver@e3badef4']);
    expect(names(filter('tx'))).toEqual(['tx@tx']);
  });

  it('matches overloads by full signature and qualifiers', () => {
    expect(names(filter('view() const'))).toEqual(['view@8ca9df3f']);
    expect(names(filter('view()const'))).toEqual(['view@8ca9df3f']);
    expect(names(filter('static'))).toEqual(['number@aaaaaaaa']);
  });

  it('matches parameter, return and field types regardless of spacing', () => {
    expect(names(filter('STAmount const&'))).toEqual(['deliver@e3badef4']);
    expect(names(filter('stamount   CONST &'))).toEqual(['deliver@e3badef4']);
    expect(names(filter('(TER'))).toEqual(['apply@5c52698a']);
    expect(names(filter('ApplyView const'))).toEqual(['view@8ca9df3f']);
    expect(names(filter('STTx const&'))).toEqual(['tx@tx']);
  });

  it('matches the complete signature key', () => {
    expect(names(filter('xrpl::ApplyContext::apply(TER)'))).toEqual(['apply@5c52698a']);
  });

  it('returns nothing when no member matches', () => {
    expect(filter('nothing like this')).toEqual([]);
  });

  it('does not match across separate fields', () => {
    expect(memberSearchTexts(TX)).toEqual(['tx', 'tx', 'sttxconst&']);
    expect(filter('txsttx')).toEqual([]);
  });
});
