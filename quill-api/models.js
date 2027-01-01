export const quillModels = {
  shakespeare: {
    id: 'shakespeare-plays-poems-and-sonnets-5m',
    revision: '92d9c4621848b04fdae6c3326404e384d097a3d5',
    size: 5802696,
    file: 'shakespeare-92d9c46.q8.bin',
  },
  poetry: {
    id: 'public-poetry-50m',
    revision: 'abb8c5a0924f9c59b9b3effde1ebfdb765bb9d26',
    size: 49329560,
    file: 'poetry-abb8c5a.q8.bin',
  },
};

export function poetryPrefix(title, author) {
  // A space after the body marker merges with the newline in this tokenizer,
  // which makes the model predict punctuation instead of a first word.
  return `<|startofpoem|>\n<|title|> ${title.trim()}\n<|author|> ${author.trim()}\n<|body|>\n`;
}
