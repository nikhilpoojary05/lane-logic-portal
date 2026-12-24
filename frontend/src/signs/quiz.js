export const QUESTIONS = 10;
const OPTIONS = 4;

const shuffle = (list, random) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/* QUESTIONS different signs, each with OPTIONS names to choose from. Wrong options come from
   the sign's own group first, so the shape and color alone don't give the answer away. */
export const makeQuiz = (signs, random = Math.random) =>
  shuffle(signs, random).slice(0, QUESTIONS).map((sign) => {
    const others = shuffle(signs.filter((s) => s.id !== sign.id), random);
    const wrong = [...others.filter((s) => s.group === sign.group), ...others.filter((s) => s.group !== sign.group)].slice(0, OPTIONS - 1);
    return { sign, options: shuffle([sign, ...wrong], random) };
  });
