const hosted = location.origin === 'https://wildfellhall.github.io';
const endpoint = hosted ? 'https://wildfellhall-quill.vercel.app/api/write' : '/api/write';
const note = hosted ? 'Your text goes to Vercel when you write.' : 'The local preview server processes your text.';

// A network chunk can contain part of a UTF-8 character or several snapshots.
async function readVerse(response, display) {
  if (!response.ok || !response.body) throw new Error('Unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) throw new Error('Incomplete response');
    pending += decoder.decode(value, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop();
    for (const line of lines) {
      const update = JSON.parse(line);
      if (typeof update.text !== 'string') throw new Error('Invalid response');
      display(update.text);
      if (update.done) return;
    }
  }
}

export function connectQuill() {
  const dialog = document.querySelector('#quill-info');
  const get = name => dialog.querySelector('#quill-' + name);
  const form = get('form'), prompt = get('prompt'), write = get('write'), status = get('status');
  const title = get('title'), author = get('author'), output = get('continuation');
  const drafts = {
    shakespeare: { prompt: prompt.value, beginning: '', continuation: '' },
    poetry: { prompt: 'When the last light', beginning: '', continuation: '' },
  };
  let key = 'shakespeare', active = null;

  function showResult() {
    const draft = drafts[key];
    get('beginning').textContent = draft.beginning;
    output.textContent = draft.continuation;
    const hasText = Boolean(draft.beginning || draft.continuation);
    get('empty').hidden = hasText;
    get('result').hidden = !hasText;
    get('result').scrollTop = 0;
  }
  function setBusy(busy, message) {
    write.textContent = busy ? 'Stop' : key === 'poetry' ? 'Write a poem' : 'Continue writing';
    status.textContent = message;
    for (const field of [prompt, title, author]) field.readOnly = busy;
    get('leaf').setAttribute('aria-busy', String(busy));
  }
  function stop(message = note) {
    active?.abort();
    active = null;
    setBusy(false, message);
  }
  function select(radio) {
    drafts[key].prompt = prompt.value;
    stop();
    key = radio.value;
    const poetry = key === 'poetry';
    get('poem').hidden = !poetry;
    title.disabled = author.disabled = !poetry;
    get('guide').textContent = poetry
      ? 'Choose a title and a poet. Start a line or let the model begin.'
      : 'Begin a scene, a poem or a sonnet. The model will pick up where you leave off.';
    get('prompt-label').textContent = poetry ? 'First line (optional)' : 'Opening lines';
    prompt.value = drafts[key].prompt;
    prompt.rows = poetry ? 2 : 4;
    prompt.required = !poetry;
    const model = 'wildfellhall/' + radio.dataset.source;
    get('source').href = 'https://huggingface.co/' + model;
    get('source').title = model;
    setBusy(false, note);
    showResult();
  }

  dialog.querySelector('.quill-models').addEventListener('change', event => select(event.target));
  dialog.addEventListener('close', () => stop());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (active) return stop('Stopped.');
    const opening = prompt.value.trim() ? prompt.value : '';
    const poetry = key === 'poetry';
    if (poetry ? !title.value.trim() || !author.value.trim() : !opening) {
      status.textContent = poetry ? 'Enter a title and author.' : 'Enter a few opening words.';
      return;
    }
    const input = { model: key, prompt: opening };
    if (poetry) Object.assign(input, { title: title.value.trim(), author: author.value.trim() });
    const draft = drafts[key];
    const request = new AbortController();
    active = request;
    const timeout = setTimeout(() => request.abort(), 65000);
    setBusy(true, 'Writing…');
    let first = true;
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        body: JSON.stringify(input), signal: request.signal,
      });
      if (active !== request) return;
      if (response.status === 429) return stop('The quill is busy. Please try again in a minute.');
      if (response.status === 422) return stop('Please use a shorter opening.');
      await readVerse(response, text => {
        if (active !== request) return;
        draft.continuation = text;
        if (first) {
          draft.beginning = opening;
          showResult();
          first = false;
        } else output.textContent = text;
      });
      if (active !== request) return;
      active = null;
      setBusy(false, 'Your verse is ready.');
      get('leaf').scrollIntoView({ block: 'nearest' });
    } catch {
      if (active === request) stop('The quill lost its connection. Please try again.');
    } finally {
      clearTimeout(timeout);
    }
  });
  select(dialog.querySelector('.quill-models input:checked'));
}
