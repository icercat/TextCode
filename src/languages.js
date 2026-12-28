async function languages(site, python = false) {
  const key = "lang:" + site,
    select = document.querySelector("#lang");
  fillLanguages(select);
  select.value =
    (await chrome.storage.local.get(key))[key] ||
    (python ? "python" : "plaintext");
  select.onchange = () => chrome.storage.local.set({ [key]: select.value });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes[key]) select.value = changes[key].newValue;
  });
  return select;
}

function fillLanguages(select) {
  const entries = {
    plaintext: "純文字",
    javascript: "JavaScript",
    typescript: "TypeScript",
    python: "Python",
    html: "HTML",
    css: "CSS",
    json: "JSON",
    markdown: "Markdown",
    sql: "SQL",
    cpp: "C++",
    c: "C",
    csharp: "C#",
    java: "Java",
    go: "Go",
    rust: "Rust",
    php: "PHP",
    ruby: "Ruby",
    shell: "Shell",
    yaml: "YAML",
    xml: "XML",
    swift: "Swift",
    kotlin: "Kotlin",
    lua: "Lua",
    dart: "Dart",
    scss: "SCSS",
    powershell: "PowerShell",
    dockerfile: "Dockerfile",
    r: "R",
  };
  for (const [id, name] of Object.entries(entries))
    select.add(new Option(name, id));
}
