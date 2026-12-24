import { makeQuiz, QUESTIONS } from './quiz';
import { SIGNS } from './signs';

test('every quiz asks different signs, with the answer among 4 different options', () => {
  for (let i = 0; i < 200; i++) {
    const quiz = makeQuiz(SIGNS);
    expect(new Set(quiz.map((q) => q.sign.id)).size).toBe(QUESTIONS);
    for (const { sign, options } of quiz) {
      expect(new Set(options.map((o) => o.id)).size).toBe(4);
      expect(options).toContain(sign);
    }
  }
});

test('wrong options come from the same group when there are enough', () => {
  const question = makeQuiz(SIGNS).find((q) => q.sign.group === 'must');
  expect(question.options.every((o) => o.group === 'must')).toBe(true);
});

test('sign ids and names are unique, so no question has two right answers', () => {
  expect(new Set(SIGNS.map((s) => s.id)).size).toBe(SIGNS.length);
  expect(new Set(SIGNS.map((s) => s.name)).size).toBe(SIGNS.length);
});
