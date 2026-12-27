const test = require('node:test');
const assert = require('node:assert');
const { createApp, sanitize } = require('./server');

test('sharing grants access, keeps formatting, and enforces ownership', async (t) => {
  const server = createApp(':memory:');
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  const call = async (user, path, method = 'GET', body) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${path}`,
      { method, headers: { 'x-user': user }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const { data: { id } } = await call(1, '/docs', 'POST');
  assert.equal((await call(2, `/docs/${id}`)).status, 404);
  await call(1, `/docs/${id}/share`, 'POST', { userId: 2 });
  const edit = { title: 'Untitled document', content: '<h1>Hi</h1><ul><li><b>a</b></li></ul>', version: 1 };
  assert.equal((await call(2, `/docs/${id}`, 'PUT', edit)).status, 200);
  assert.equal((await call(1, `/docs/${id}`)).data.content, edit.content);
  assert.equal((await call(1, `/docs/${id}`, 'PUT', edit)).status, 409);
  assert.equal((await call(2, `/docs/${id}/share`, 'POST', { userId: 3 })).status, 403);
});

test('sanitizer removes scripts and attributes', () => {
  const out = sanitize('<p onclick="x()">ok</p><img src=x onerror=y><script>z</script>');
  assert.equal(out, '<p>ok</p>z');
});
