import assert from 'node:assert';
import {
  EDUCATION_SCORE_TYPES,
  EducationScoreType,
  cleanScoreValue,
  composeEducationScore,
  parseEducationScore,
} from '../src/utils/educationScore';
import { formatEducationScore } from '../src/templates/resume/resumeTemplateUtils';

console.log('=== Education Score Utility & Compatibility Test Suite ===\n');

// 1. parseEducationScore tests
console.log('Test 1: parseEducationScore');
{
  assert.deepStrictEqual(parseEducationScore('GPA: 3.8'), { type: 'GPA', value: '3.8' });
  assert.deepStrictEqual(parseEducationScore('CGPA: 8.5'), { type: 'CGPA', value: '8.5' });
  assert.deepStrictEqual(parseEducationScore('85%'), { type: 'Percentage', value: '85' });
  assert.deepStrictEqual(parseEducationScore('Percentage: 72.5%'), { type: 'Percentage', value: '72.5' });
  assert.deepStrictEqual(parseEducationScore('Grade: A+'), { type: 'Grade', value: 'A+' });
  assert.deepStrictEqual(parseEducationScore(''), { type: 'GPA', value: '' });
  assert.deepStrictEqual(parseEducationScore(undefined), { type: 'GPA', value: '' });
  assert.deepStrictEqual(parseEducationScore('5.6'), { type: 'GPA', value: '5.6' });
  assert.deepStrictEqual(parseEducationScore('3.95 GPA'), { type: 'GPA', value: '3.95' });
  assert.deepStrictEqual(parseEducationScore('9.4/10 CGPA'), { type: 'CGPA', value: '9.4/10' });
  assert.deepStrictEqual(parseEducationScore('First Class'), { type: 'Other', value: 'First Class' });
  assert.deepStrictEqual(parseEducationScore("Dean's List"), { type: 'Other', value: "Dean's List" });
  assert.deepStrictEqual(parseEducationScore('Top 5%'), { type: 'Other', value: 'Top 5%' });
  console.log('✓ Passed: All parseEducationScore cases matched.');
}

// 2. composeEducationScore tests
console.log('Test 2: composeEducationScore');
{
  assert.strictEqual(composeEducationScore('GPA', '3.8'), 'GPA: 3.8');
  assert.strictEqual(composeEducationScore('CGPA', '8.5'), 'CGPA: 8.5');
  assert.strictEqual(composeEducationScore('Percentage', '85'), '85%');
  assert.strictEqual(composeEducationScore('Grade', 'A+'), 'Grade: A+');
  assert.strictEqual(composeEducationScore('Other', 'First Class'), 'First Class');
  assert.strictEqual(composeEducationScore('GPA', ''), '');
  assert.strictEqual(composeEducationScore('CGPA', '   '), '');
  assert.strictEqual(composeEducationScore('Percentage', ''), '');
  assert.strictEqual(composeEducationScore('Grade', ''), '');
  assert.strictEqual(composeEducationScore('Other', ''), '');
  // Must NOT strip typed trailing space
  assert.strictEqual(composeEducationScore('Other', 'First '), 'First ');
  assert.strictEqual(composeEducationScore('Grade', 'A+ '), 'Grade: A+ ');
  console.log('✓ Passed: All composeEducationScore cases matched.');
}

// 3. compose -> parse round trip for every type
console.log('Test 3: compose -> parse round trip for all types');
{
  const samples: Record<EducationScoreType, string> = {
    GPA: '3.8',
    CGPA: '8.5',
    Percentage: '85',
    Grade: 'A+',
    Other: 'First Class',
  };
  for (const meta of EDUCATION_SCORE_TYPES) {
    const val = samples[meta.value];
    const composed = composeEducationScore(meta.value, val);
    const parsed = parseEducationScore(composed);
    assert.deepStrictEqual(parsed, { type: meta.value, value: val }, `Round trip failed for ${meta.value}`);
  }
  console.log('✓ Passed: Round trip succeeded for all 5 score types.');
}

// 4. cleanScoreValue tests
console.log('Test 4: cleanScoreValue');
{
  assert.strictEqual(cleanScoreValue('CGPA', '8.5abc'), '8.5');
  assert.strictEqual(cleanScoreValue('GPA', '9.4/10!@#'), '9.4/10');
  assert.strictEqual(cleanScoreValue('Percentage', '85.5%'), '85.5');
  assert.strictEqual(cleanScoreValue('Grade', 'A+ Honours'), 'A+ Honours');
  assert.strictEqual(cleanScoreValue('Other', 'First Class '), 'First Class ');
  console.log('✓ Passed: cleanScoreValue filtered numeric types and preserved text types.');
}

// 5. formatEducationScore compatibility (never doubles labels)
console.log('Test 5: formatEducationScore compatibility');
{
  assert.strictEqual(formatEducationScore(composeEducationScore('GPA', '5.6')), 'GPA: 5.6');
  assert.strictEqual(formatEducationScore(composeEducationScore('CGPA', '8.5')), 'CGPA: 8.5');
  assert.strictEqual(formatEducationScore(composeEducationScore('Percentage', '85')), '85%');
  assert.strictEqual(formatEducationScore(composeEducationScore('Grade', 'A+')), 'Grade: A+');
  assert.strictEqual(formatEducationScore(composeEducationScore('Other', 'First Class')), 'First Class');
  console.log('✓ Passed: formatEducationScore preserves labels without doubling.');
}

console.log('\n🎉 ALL EDUCATION SCORE TESTS PASSED!');
