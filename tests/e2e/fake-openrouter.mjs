// Loaded into the test server. It answers instead of OpenRouter, so that no
// test sends anything out or costs money.
const real = globalThis.fetch;
const person = (line, name, department, email) => ({
  line,
  name,
  department,
  email,
  designation: "",
  status: "registered",
});
const reply = {
  people: [
    person(2, "Shirin Messy", "QA", "shirin@example.com"),
    person(3, "Tidy Person", "Web", ""),
  ],
};

globalThis.fetch = (input, init) =>
  String(input).startsWith("https://openrouter.ai/")
    ? Promise.resolve(
        Response.json({
          choices: [
            {
              finish_reason: "stop",
              message: { content: JSON.stringify(reply) },
            },
          ],
        }),
      )
    : real(input, init);
